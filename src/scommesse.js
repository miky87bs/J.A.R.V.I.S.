// Team Scommesse: il match analyst studia le partite della settimana, il bet analyst legge il suo rapporto e propone le schedine,
// il giorno prima della partita le ricontrolla e chiede conferma al titolare; poi Jarvis segna esiti e bilancio.
// Jarvis non gioca: le schedine le fa il titolare sul suo sito o in ricevitoria (solo operatori autorizzati ADM, 18+).

export const SCOMMESSE_BASE = () => ({
  conf: { attivo: true, campionati: ["Serie A", "Champions League"], giorno: 1, ora: "10:00", oraConferma: "18:00", budget: 20, limiteMese: 80 },
  rapporti: [], schedine: [], ultimoRapporto: "", ultimoControlloEsiti: "",
});
const STATI_APERTI = ["proposta", "da_confermare"];
const num = v => { const n = Number(String(v ?? "").replace(",", ".")); return isFinite(n) ? Math.round(n * 100) / 100 : null; };
const piu = (data, giorni) => { const d = new Date(data + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + giorni); return d.toISOString().slice(0, 10); };
const it = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "";

// --------------------------------------------------------------------------------------- bilancio ---
export function bilancio(s, daData = "") {
  const g = s.schedine.filter(x => ["giocata", "vinta", "persa", "annullata"].includes(x.stato) && (!daData || (x.giocata || x.creata) >= daData));
  const chiuse = g.filter(x => ["vinta", "persa"].includes(x.stato));
  const giocato = g.reduce((t, x) => t + (x.puntata || 0), 0), vinto = g.filter(x => x.stato === "vinta").reduce((t, x) => t + (x.vincita || 0), 0);
  const resi = g.filter(x => x.stato === "annullata").reduce((t, x) => t + (x.puntata || 0), 0);
  return { giocate: g.length, vinte: chiuse.filter(x => x.stato === "vinta").length, perse: chiuse.filter(x => x.stato === "persa").length, inCorso: g.filter(x => x.stato === "giocata").length,
    giocato: Math.round(giocato * 100) / 100, vinto: Math.round((vinto + resi) * 100) / 100, saldo: Math.round((vinto + resi - giocato) * 100) / 100 };
}
const euro = n => (n < 0 ? "-" : "") + Math.abs(n).toFixed(2).replace(".", ",") + " €";
export function testoBilancio(s, ora) {
  const m = bilancio(s, ora.data.slice(0, 8) + "01"), t = bilancio(s);
  if (!t.giocate) return "Nessuna schedina giocata finora.";
  return `Questo mese: ${m.giocate} schedine, giocati ${euro(m.giocato)}, rientrati ${euro(m.vinto)}, saldo ${euro(m.saldo)}${m.inCorso ? ` (${m.inCorso} in corso)` : ""}. ` +
    `Da sempre: ${t.vinte} vinte e ${t.perse} perse, saldo ${euro(t.saldo)}.`;
}
// regola di gioco responsabile: superato il limite di perdita del mese, niente nuove schedine fino al mese dopo
export function sopraIlLimite(s, ora) { const m = bilancio(s, ora.data.slice(0, 8) + "01"); return s.conf.limiteMese > 0 && -m.saldo >= s.conf.limiteMese; }

// ------------------------------------------------------------------------------ rapporto del match analyst ---
export async function scriviRapporto(env, s, ora, k) {
  const fine = piu(ora.data, 7), esiti = [];
  for (const c of s.conf.campionati.slice(0, 4)) {
    const r = await k.cercaWeb(env, `${c}: partite in programma dal ${it(ora.data)} al ${it(fine)} ${ora.data.slice(0, 4)} con data e ora, classifica, forma recente delle squadre, infortunati e squalificati, quote principali dei bookmaker`).catch(() => null);
    if (r?.testo) esiti.push({ c, ...r });
  }
  if (!esiti.length) return { errore: "La ricerca web non ha risposto: riprovo più tardi." };
  const fonti = [...new Map(esiti.flatMap(e => e.fonti || []).map(f => [f.url, f])).values()].slice(0, 12);
  const r = await k.pensaJson(env, "Sei Riccardo, il match analyst del Team Scommesse: analisi sportive oneste, basate solo sui dati. Rispondi solo con JSON.",
    `OGGI: ${ora.data}. SETTIMANA: fino al ${fine}.\n\n` + esiti.map(e => `RICERCA — ${e.c}:\n${e.testo}`).join("\n\n").slice(0, 16000) + "\n\n" +
    "Elenca solo le partite che si giocano davvero in questa settimana (date e orari presi dalle ricerche, mai inventati). Per ognuna: forma, assenze, motivazioni, " +
    "cosa dicono le quote, il pronostico più sensato e quanto ci credi (fiducia da 1 a 5). Se un dato non c'è, scrivi che non è noto. " +
    'JSON: {"sintesi":"3-4 frasi sulla settimana","partite":[{"data":"YYYY-MM-DD","ora":"HH:MM o null","campionato":"","casa":"","ospite":"","analisi":"2-3 frasi","pronostico":"es. 1, X2, Over 2.5, Gol","quotaIndicativa":numero o null,"fiducia":1-5}]}');
  const d = r?.dati;
  if (!d || !Array.isArray(d.partite)) return { errore: "Nessun cervello disponibile per scrivere il rapporto adesso." };
  const partite = d.partite.filter(p => /^\d{4}-\d{2}-\d{2}$/.test(p.data || "") && p.data >= ora.data && p.data <= fine && p.casa && p.ospite).slice(0, 20)
    .map((p, i) => ({ id: "p" + (i + 1), data: p.data, ora: /^\d{2}:\d{2}$/.test(p.ora || "") ? p.ora : null, campionato: k.pulisci(p.campionato || "", 40), casa: k.pulisci(p.casa, 40), ospite: k.pulisci(p.ospite, 40),
      analisi: k.pulisci(p.analisi || "", 400), pronostico: k.pulisci(p.pronostico || "", 40), quota: num(p.quotaIndicativa), fiducia: Math.max(1, Math.min(5, Math.round(Number(p.fiducia) || 3))) }));
  if (!partite.length) return { errore: "Non ho trovato partite con date certe per questa settimana." };
  return { rapporto: { id: k.idNuovo(), data: ora.data, fino: fine, sintesi: k.pulisci(d.sintesi || "", 800), partite, fonti } };
}
export function testoRapporto(rp) {
  return `⚽ Rapporto del match analyst — settimana ${it(rp.data)}–${it(rp.fino)}\n${rp.sintesi}\n\n` +
    rp.partite.map(p => `• ${it(p.data)}${p.ora ? " " + p.ora : ""} ${p.casa}–${p.ospite} (${p.campionato}): ${p.pronostico}${p.quota ? " @" + p.quota : ""} ${"★".repeat(p.fiducia)}${"☆".repeat(5 - p.fiducia)}\n  ${p.analisi}`).join("\n");
}

// ------------------------------------------------------------------------------ schedine del bet analyst ---
export async function scriviSchedine(env, s, rp, ora, k) {
  if (sopraIlLimite(s, ora)) return { errore: `Questo mese ha già perso ${s.conf.limiteMese} € o più, il limite che si è dato: niente schedine nuove fino al mese prossimo.` };
  const elenco = rp.partite.map(p => `${p.id} | ${p.data} ${p.ora || ""} | ${p.casa}–${p.ospite} | ${p.campionato} | pronostico ${p.pronostico} | quota ${p.quota ?? "?"} | fiducia ${p.fiducia}/5 | ${p.analisi}`).join("\n");
  const r = await k.pensaJson(env, "Sei Giulia, la bet analyst del Team Scommesse: prudente, onesta sul rischio, mai promesse di vincita. Rispondi solo con JSON.",
    `RAPPORTO DEL MATCH ANALYST (${rp.sintesi}):\n${elenco}\n\nBUDGET DELLA SETTIMANA: ${s.conf.budget} € (la somma delle puntate non deve superarlo).\n` +
    `BILANCIO: ${testoBilancio(s, ora)}\n\n` +
    "Proponi da 1 a 3 schedine: una «Prudente» (2-3 eventi con fiducia alta e quote basse), una «Equilibrata» e, solo se ha senso, una «Coraggiosa» con puntata piccola. " +
    "Usa solo partite del rapporto (con il loro id) e mercati semplici: 1X2, doppia chance, under/over 2.5, gol/no gol. Se la settimana non offre nulla di convincente, proponine meno o nessuna. " +
    'JSON: {"schedine":[{"nome":"Prudente","selezioni":[{"partita":"id","mercato":"","scelta":"","quota":numero,"motivo":"una frase"}],"puntata":numero,"motivo":"perché questa schedina, rischio compreso"}]}');
  const lista = (Array.isArray(r?.dati?.schedine) ? r.dati.schedine : []).slice(0, 3);
  let resto = s.conf.budget;
  const schedine = [];
  for (const x of lista) {
    const sel = (Array.isArray(x.selezioni) ? x.selezioni : []).map(z => { const p = rp.partite.find(q => q.id === z.partita); return p && { partitaId: p.id, partita: `${p.casa}–${p.ospite}`, data: p.data, ora: p.ora,
      mercato: k.pulisci(z.mercato || "", 30), scelta: k.pulisci(z.scelta || "", 30), quota: num(z.quota) || p.quota, motivo: k.pulisci(z.motivo || "", 200), esito: null }; }).filter(Boolean).slice(0, 8);
    if (!sel.length) continue;
    const puntata = Math.max(0, Math.min(num(x.puntata) || 0, resto)); if (puntata < 1) continue; resto -= puntata;
    const quotaTotale = Math.round(sel.reduce((t, z) => t * (z.quota || 1), 1) * 100) / 100, prima = sel.map(z => z.data).sort()[0];
    schedine.push({ id: k.idNuovo(), rapporto: rp.id, creata: ora.data, nome: k.pulisci(x.nome || "Schedina", 30), selezioni: sel, quotaTotale, puntataSuggerita: Math.round(puntata * 100) / 100,
      motivo: k.pulisci(x.motivo || "", 300), stato: "proposta", dataConferma: piu(prima, -1) < ora.data ? ora.data : piu(prima, -1), primaPartita: prima,
      ultimaPartita: sel.map(z => z.data).sort().slice(-1)[0], verifica: null, puntata: null, quota: null, vincita: null });
  }
  if (!schedine.length) return { errore: r ? "Questa settimana il bet analyst non vede schedine convincenti: meglio non giocare." : "Nessun cervello disponibile adesso." };
  return { schedine };
}
export const testoSchedina = x => `🎫 ${x.nome} — quota ${x.quotaTotale}, puntata suggerita ${euro(x.puntataSuggerita)} (possibile vincita ${euro(x.puntataSuggerita * x.quotaTotale)})\n` +
  x.selezioni.map(z => `  • ${it(z.data)} ${z.partita}: ${z.mercato} ${z.scelta}${z.quota ? " @" + z.quota : ""} — ${z.motivo}`).join("\n") + (x.motivo ? `\n  ${x.motivo}` : "");

// ------------------------------------------------------------------------- verifica del giorno prima ---
export async function verificaSchedina(env, x, k) {
  const r = await k.cercaWeb(env, "Ultime notizie: " + x.selezioni.map(z => `${z.partita} del ${it(z.data)}`).join("; ") + ": probabili formazioni, infortuni dell'ultima ora, squalifiche, quote aggiornate").catch(() => null);
  const g = await k.pensaJson(env, "Sei Giulia, la bet analyst: ricontrolli le schedine il giorno prima con le ultime notizie. Rispondi solo con JSON.",
    `SCHEDINA:\n${testoSchedina(x)}\n\nULTIME NOTIZIE:\n${r?.testo || "nessuna notizia trovata"}\n\n` +
    'JSON: {"giudizio":"confermo|modificherei|sconsiglio","nota":"2-3 frasi: cosa è cambiato e cosa consigli (es. togliere una partita)"}');
  const giudizio = ["confermo", "modificherei", "sconsiglio"].includes(g?.dati?.giudizio) ? g.dati.giudizio : "confermo";
  return { giudizio, nota: k.pulisci(g?.dati?.nota || (r ? "Nessuna novità rilevante." : "Non ho trovato notizie aggiornate."), 500), fonti: (r?.fonti || []).slice(0, 4) };
}

// ------------------------------------------------------------------------------------------ esiti ---
export async function controllaEsiti(env, x, k) {
  const r = await k.cercaWeb(env, "Risultati finali: " + x.selezioni.map(z => `${z.partita} del ${it(z.data)}`).join("; ")).catch(() => null);
  if (!r?.testo) return null;
  const g = await k.pensaJson(env, "Controlli gli esiti delle scommesse con i risultati ufficiali. Rispondi solo con JSON.",
    `SELEZIONI:\n${x.selezioni.map((z, i) => `${i} | ${z.partita} | ${z.mercato} ${z.scelta}`).join("\n")}\n\nRISULTATI TROVATI:\n${r.testo}\n\n` +
    'Per ogni selezione: "vinta", "persa", "annullata" (partita rinviata o sospesa) oppure "ignoto" se il risultato non c\'è. JSON: {"esiti":[{"i":0,"risultato":"2-1","esito":"vinta"}]}');
  const es = Array.isArray(g?.dati?.esiti) ? g.dati.esiti : [];
  const sel = x.selezioni.map((z, i) => { const e = es.find(q => Number(q.i) === i); return { ...z, risultato: e?.risultato ? k.pulisci(e.risultato, 12) : z.risultato || null, esito: ["vinta", "persa", "annullata"].includes(e?.esito) ? e.esito : null }; });
  if (sel.some(z => z.esito === "persa")) return { selezioni: sel, stato: "persa" };
  if (sel.some(z => !z.esito)) return { selezioni: sel, stato: null };          // non ancora tutti i risultati
  const valide = sel.filter(z => z.esito === "vinta");
  if (!valide.length) return { selezioni: sel, stato: "annullata" };
  const quota = Math.round(valide.reduce((t, z) => t * (z.quota || 1), 1) * 100) / 100;   // le annullate valgono 1
  return { selezioni: sel, stato: "vinta", quota };
}
export { STATI_APERTI, euro, it };
