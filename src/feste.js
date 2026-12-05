// Feste e compleanni: persone a cui fare un regalo (gusti, budget, compleanno), regali con il loro stato, idee dell'agente regali,
// promemoria prima dei compleanni e conto alla rovescia per Natale.

export const FESTE_VUOTE = () => ({ persone: [], regali: [], avvisati: {} });
export const STATI_REGALO = ["idea", "scelto", "comprato", "incartato", "consegnato"];
const num = v => { const n = Number(String(v ?? "").replace(",", ".")); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; };
const mmdd = v => { const m = String(v || "").match(/^(?:\d{4}-)?(\d{2})-(\d{2})$/) || String(v || "").match(/^(\d{1,2})\/(\d{1,2})/);
  if (!m) return null; const a = m[0].includes("/") ? [m[2], m[1]] : [m[1], m[2]]; return a[0].padStart(2, "0") + "-" + a[1].padStart(2, "0"); };

export function pulisciPersona(p, k, vecchia = {}) {
  return { id: vecchia.id || k.idNuovo(), nome: k.pulisci(p.nome ?? vecchia.nome ?? "", 60).trim(), relazione: k.pulisci(p.relazione ?? vecchia.relazione ?? "", 40),
    compleanno: p.compleanno !== undefined ? mmdd(p.compleanno) : vecchia.compleanno || null, gusti: k.pulisci(p.gusti ?? vecchia.gusti ?? "", 500),
    budget: p.budget !== undefined ? num(p.budget) : vecchia.budget ?? null, note: k.pulisci(p.note ?? vecchia.note ?? "", 300) };
}
export const occasioneNatale = ora => "Natale " + (ora.data.slice(5) > "12-26" ? Number(ora.data.slice(0, 4)) + 1 : ora.data.slice(0, 4));
export function giorniA(ora, md) {                    // giorni da oggi alla prossima ricorrenza MM-DD
  const anno = Number(ora.data.slice(0, 4)), oggi = Date.UTC(anno, Number(ora.data.slice(5, 7)) - 1, Number(ora.data.slice(8, 10)));
  let d = Date.UTC(anno, Number(md.slice(0, 2)) - 1, Number(md.slice(3, 5))); if (d < oggi) d = Date.UTC(anno + 1, Number(md.slice(0, 2)) - 1, Number(md.slice(3, 5)));
  return Math.round((d - oggi) / 864e5);
}
export function riepilogoNatale(f, ora) {
  const occ = occasioneNatale(ora), reg = f.regali.filter(r => r.occasione === occ);
  const senza = f.persone.filter(p => !reg.some(r => r.persona === p.id && r.stato !== "idea"));
  const speso = reg.filter(r => ["comprato", "incartato", "consegnato"].includes(r.stato)).reduce((t, r) => t + (r.prezzo || 0), 0);
  const previsto = f.persone.reduce((t, p) => t + (p.budget || 0), 0);
  return { occasione: occ, giorni: giorniA(ora, "12-25"), persone: f.persone.length, senzaRegalo: senza.map(p => p.nome), comprati: reg.filter(r => ["comprato", "incartato", "consegnato"].includes(r.stato)).length,
    speso: Math.round(speso * 100) / 100, previsto: Math.round(previsto * 100) / 100 };
}
export function testoFeste(f, ora) {
  if (!f.persone.length) return "Non ho ancora l'elenco delle persone a cui fare i regali: le aggiunga in Feste (nome, chi è, gusti, budget, compleanno).";
  const n = riepilogoNatale(f, ora), righe = [`${n.occasione}: mancano ${n.giorni} giorni. Regali comprati ${n.comprati} su ${n.persone} persone, spesi ${n.speso.toFixed(2).replace(".", ",")} € su ${n.previsto.toFixed(2).replace(".", ",")} € previsti.`];
  if (n.senzaRegalo.length) righe.push("Ancora senza regalo: " + n.senzaRegalo.join(", ") + ".");
  const prossimi = f.persone.filter(p => p.compleanno).map(p => ({ p, g: giorniA(ora, p.compleanno) })).filter(x => x.g <= 30).sort((a, b) => a.g - b.g);
  if (prossimi.length) righe.push("Compleanni nei prossimi 30 giorni: " + prossimi.map(x => `${x.p.nome} tra ${x.g} giorni`).join(", ") + ".");
  return righe.join(" ");
}
export function contestoFeste(f, ora) {
  if (!f.persone.length) return "PERSONE E REGALI: elenco non ancora compilato.";
  return "PERSONE E REGALI:\n" + f.persone.map(p => { const r = f.regali.filter(x => x.persona === p.id).slice(-3);
    return `- ${p.nome} (${p.relazione || "?"})${p.compleanno ? `, compleanno ${p.compleanno.slice(3)}/${p.compleanno.slice(0, 2)}` : ""}${p.budget ? `, budget ${p.budget} €` : ""}; gusti: ${p.gusti || "non noti"}` +
      (r.length ? "; regali: " + r.map(x => `${x.idea} [${x.stato}, ${x.occasione}]`).join("; ") : ""); }).join("\n") + "\n" + testoFeste(f, ora);
}

// idee dell'agente regali per una persona
export async function ideeRegalo(env, f, persona, occasione, k, richiesta = "") {
  const gia = f.regali.filter(r => r.persona === persona.id).map(r => `${r.idea} (${r.occasione})`).join("; ") || "nessuno";
  const r = await k.pensaJson(env, "Sei Viola, l'agente regali del Team Feste: idee originali, adatte alla persona e al budget, mai banali. Rispondi solo con JSON.",
    `PERSONA: ${persona.nome}, ${persona.relazione || "relazione non indicata"}. GUSTI E INTERESSI: ${persona.gusti || "non indicati"}. NOTE: ${persona.note || "-"}\n` +
    `BUDGET: ${persona.budget ? persona.budget + " €" : "non indicato: resta su cifre ragionevoli e indica il prezzo"}\nOCCASIONE: ${occasione}\nREGALI GIÀ FATTI O PENSATI: ${gia}\n${richiesta ? "RICHIESTA DEL TITOLARE: " + richiesta + "\n" : ""}\n` +
    "Proponi 3 idee diverse tra loro (un oggetto, un'esperienza, una cosa personalizzata), dentro il budget, senza ripetere regali già fatti. " +
    'JSON: {"idee":[{"idea":"cosa regalare, preciso","prezzo":numero indicativo in euro,"dove":"dove trovarlo (tipo di negozio o sito)","perche":"una frase legata ai suoi gusti"}]}');
  const idee = (Array.isArray(r?.dati?.idee) ? r.dati.idee : []).slice(0, 3).map(x => ({ idea: k.pulisci(x.idea, 120), prezzo: num(x.prezzo), dove: k.pulisci(x.dove || "", 100), perche: k.pulisci(x.perche || "", 200) })).filter(x => x.idea);
  return idee.length ? { idee } : { errore: r ? "Non mi vengono idee convincenti: mi dica qualcosa in più sui suoi gusti." : "Nessun cervello disponibile adesso." };
}

// promemoria: compleanni tra 14 e 3 giorni senza regalo comprato, e da dicembre chi è ancora senza regalo di Natale (una volta a settimana)
export function promemoriaFeste(f, ora) {
  const avvisi = [];
  for (const p of f.persone.filter(x => x.compleanno)) {
    const g = giorniA(ora, p.compleanno), occ = "Compleanno " + (ora.data.slice(5) > p.compleanno ? Number(ora.data.slice(0, 4)) + 1 : ora.data.slice(0, 4));
    const ok = f.regali.some(r => r.persona === p.id && r.occasione === occ && ["comprato", "incartato", "consegnato"].includes(r.stato));
    for (const soglia of [14, 3, 0]) { const chiave = `${p.id}:${occ}:${soglia}`;
      if (g === soglia && !f.avvisati[chiave] && (!ok || soglia === 0)) { f.avvisati[chiave] = ora.data;
        avvisi.push(soglia === 0 ? `🎂 Oggi è il compleanno di ${p.nome}!` : `🎁 Tra ${g} giorni è il compleanno di ${p.nome} e il regalo non è ancora comprato.` + (p.gusti ? ` Le preparo qualche idea? (gusti: ${p.gusti.slice(0, 80)})` : " Mi dica i suoi gusti e le preparo qualche idea.")); } }
  }
  if (ora.data.slice(5, 7) === "12" && ora.data.slice(5) <= "12-24" && ora.giorno === 6) {
    const n = riepilogoNatale(f, ora), chiave = "natale:" + ora.data;
    if (n.senzaRegalo.length && !f.avvisati[chiave]) { f.avvisati[chiave] = ora.data; avvisi.push(`🎄 Mancano ${n.giorni} giorni a Natale: ancora senza regalo ${n.senzaRegalo.join(", ")}.`); }
  }
  for (const [c, d] of Object.entries(f.avvisati)) if (d < ora.data.slice(0, 4) - 1 + ora.data.slice(4)) delete f.avvisati[c];
  return avvisi;
}
