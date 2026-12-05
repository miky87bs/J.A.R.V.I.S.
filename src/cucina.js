// La Cucina di Jarvis: dieta della nutrizionista, frigo virtuale, lista della spesa che si compila da sola e piatti consigliati.
// Il frigo si riempie con gli scontrini della spesa e si svuota quando il titolare conferma un pasto preparato.

export const CUCINA_VUOTA = () => ({ dieta: null, frigo: [], pasti: [], proposte: null });
export const ZONE = ["frigo", "freezer", "dispensa"];
export const CATEGORIE = ["verdura", "frutta", "carne", "pesce", "latticini", "uova", "cereali", "legumi", "condimenti", "bevande", "surgelati", "dolci", "altro"];
const PASTI = ["colazione", "spuntino", "pranzo", "merenda", "cena"];

export const norm = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const num = v => { const n = Number(String(v ?? "").replace(",", ".")); return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null; };
const unitaPulita = u => { const x = norm(u); if (/^(g|gr|grammi?)$/.test(x)) return "g"; if (/^(kg|chili|chilo)$/.test(x)) return "kg"; if (/^(ml|millilitri)$/.test(x)) return "ml";
  if (/^(l|lt|litri?)$/.test(x)) return "l"; if (/^(pz|pezz[io]|n|nr|unita)$/.test(x) || !x) return "pz"; return x.slice(0, 12); };
// porta kg→g e l→ml, così le quantità si possono sommare e sottrarre
function base(q, u) { u = unitaPulita(u); if (q == null) return { q: null, u }; if (u === "kg") return { q: q * 1000, u: "g" }; if (u === "l") return { q: q * 1000, u: "ml" }; return { q, u }; }

function jsonDa(testo) {
  const t = String(testo || "").replace(/```(?:json)?/g, ""), i = t.indexOf("{"), f = t.lastIndexOf("}");
  try { return JSON.parse(t.slice(i, f + 1)); } catch { return null; }
}

// ---------------------------------------------------------------------------------------------- dieta ---
const SPIEGA_DIETA = 'JSON: {"nome":"titolo breve (es. Dieta dott.ssa Rossi)","note":"regole generali, condimenti, acqua, sostituzioni, in poche frasi",' +
  '"giorni":[{"giorno":"lunedì … domenica, oppure «ogni giorno» se lo schema è uguale per tutti","pasti":[{"pasto":"colazione|spuntino|pranzo|merenda|cena",' +
  '"descrizione":"cosa si mangia, con le alternative se ci sono","alimenti":[{"nome":"alimento generico (es. petto di pollo)","quantita":numero o null,"unita":"g|ml|pz"}]}]}]}. ' +
  "Trascrivi fedelmente quantità e alimenti, non inventare nulla. Se ci sono alternative («oppure»), mettile nella descrizione e negli alimenti la prima scelta.";

export async function leggiDieta(env, { base64, mime, testo }, k, guarda) {
  let d = null;
  if (base64) d = jsonDa(await guarda(env, base64, mime, "Questa è una dieta preparata da una nutrizionista. Leggila tutta. " + SPIEGA_DIETA,
    "Trascrivi diete con precisione. Rispondi solo con un oggetto JSON valido."));
  else if (testo) d = (await k.pensaJson(env, "Trascrivi diete con precisione. Rispondi solo con JSON.", "DIETA:\n" + String(testo).slice(0, 20000) + "\n\n" + SPIEGA_DIETA))?.dati;
  if (!d || !Array.isArray(d.giorni) || !d.giorni.length) return { errore: "Non riesco a leggere la dieta: provi con una foto più nitida o con il PDF." };
  const giorni = d.giorni.slice(0, 14).map(g => ({ giorno: k.pulisci(g.giorno || "ogni giorno", 30).toLowerCase(),
    pasti: (Array.isArray(g.pasti) ? g.pasti : []).slice(0, 8).map(p => ({ pasto: PASTI.includes(norm(p.pasto)) ? norm(p.pasto) : k.pulisci(p.pasto || "pasto", 20).toLowerCase(),
      descrizione: k.pulisci(p.descrizione || "", 400),
      alimenti: (Array.isArray(p.alimenti) ? p.alimenti : []).slice(0, 15).map(a => ({ nome: k.pulisci(a.nome, 60).toLowerCase(), quantita: num(a.quantita), unita: unitaPulita(a.unita) })).filter(a => a.nome) })) }));
  return { dieta: { nome: k.pulisci(d.nome || "Dieta", 80), note: k.pulisci(d.note || "", 800), giorni, caricata: k.oraItalia().breve } };
}

const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
export function pastiDelGiorno(dieta, giornoSettimana) {          // 0 = domenica
  if (!dieta?.giorni?.length) return [];
  const nome = GIORNI[giornoSettimana];
  const g = dieta.giorni.find(x => norm(x.giorno) === norm(nome)) || dieta.giorni.find(x => /ogni|tutti|sempre/.test(x.giorno)) || dieta.giorni[giornoSettimana % dieta.giorni.length];
  return g?.pasti || [];
}
export const pastoDellOra = hhmm => { const h = Number(String(hhmm).slice(0, 2)); return h < 10 ? "colazione" : h < 15 ? "pranzo" : h < 17 ? "merenda" : "cena"; };

// ---------------------------------------------------------------------------------------------- frigo ---
export function pulisciProdotto(p, k) {
  const b = base(num(p.quantita), p.unita);
  return { nome: k.pulisci(p.nome, 60).toLowerCase().trim(), quantita: b.q, unita: b.u,
    zona: ZONE.includes(p.zona) ? p.zona : "frigo", categoria: CATEGORIE.includes(p.categoria) ? p.categoria : "altro",
    scadenza: /^\d{4}-\d{2}-\d{2}$/.test(p.scadenza || "") ? p.scadenza : null };
}
// mette in frigo: stesso alimento e stessa unità → somma, altrimenti una riga nuova
export function carica(cucina, prodotti, k, oggi) {
  const aggiunti = [];
  for (const grezzo of prodotti || []) {
    const p = pulisciProdotto(grezzo, k); if (!p.nome) continue;
    const c = cucina.frigo.find(x => norm(x.nome) === norm(p.nome) && x.unita === p.unita && x.zona === p.zona);
    if (c) { c.quantita = c.quantita != null && p.quantita != null ? Math.round((c.quantita + p.quantita) * 100) / 100 : (c.quantita ?? p.quantita); if (p.scadenza && (!c.scadenza || p.scadenza < c.scadenza)) c.scadenza = p.scadenza; }
    else cucina.frigo.push({ id: k.idNuovo(), ...p, aggiunto: oggi });
    aggiunti.push(p);
  }
  cucina.frigo = cucina.frigo.slice(-300);
  return aggiunti;
}
// toglie dal frigo ciò che è stato usato (per id, o per nome se l'id manca)
export function scala(cucina, usati) {
  const fatti = [];
  for (const u of usati || []) {
    const i = cucina.frigo.findIndex(x => (u.id && x.id === u.id) || (!u.id && norm(x.nome) === norm(u.nome))) ;
    const j = i >= 0 ? i : cucina.frigo.findIndex(x => norm(x.nome).includes(norm(u.nome)) || norm(u.nome).includes(norm(x.nome)));
    if (j < 0) continue;
    const c = cucina.frigo[j], b = base(num(u.quantita), u.unita || c.unita);
    if (c.quantita == null || b.q == null || b.u !== c.unita || b.q >= c.quantita - 1e-9) { cucina.frigo.splice(j, 1); fatti.push({ nome: c.nome, finito: true }); }
    else { c.quantita = Math.round((c.quantita - b.q) * 100) / 100; fatti.push({ nome: c.nome, resta: c.quantita, unita: c.unita }); }
  }
  return fatti;
}
export const quanto = x => x.quantita == null ? "" : x.unita === "g" && x.quantita >= 1000 ? `${Math.round(x.quantita / 100) / 10} kg` : x.unita === "ml" && x.quantita >= 1000 ? `${Math.round(x.quantita / 100) / 10} l` : `${x.quantita} ${x.unita}`;
export function testoFrigo(cucina, breve = false) {
  if (!cucina.frigo.length) return "Il frigo virtuale è vuoto: carichi lo scontrino della spesa e lo riempio io.";
  const per = ZONE.map(z => [z, cucina.frigo.filter(x => x.zona === z)]).filter(([, v]) => v.length);
  return per.map(([z, v]) => `${z.toUpperCase()}: ` + v.slice(0, breve ? 12 : 80).map(x => x.nome + (quanto(x) ? " " + quanto(x) : "") + (x.scadenza ? ` (scade ${x.scadenza})` : "")).join(", ")).join("\n");
}

// ---------------------------------------------------------------------------------- lista della spesa ---
// Quello che serve per i prossimi giorni di dieta, meno quello che c'è già nel frigo. Il cervello fa i conti, Jarvis controlla il formato.
export async function calcolaSpesa(env, cucina, ora, k, giorni = 7) {
  if (!cucina.dieta) return { errore: "Prima mi serve la dieta della nutrizionista." };
  const prossimi = Array.from({ length: giorni }, (_, i) => { const g = (ora.giorno + i) % 7; return `${GIORNI[g]}: ` + pastiDelGiorno(cucina.dieta, g).map(p => `${p.pasto} — ${p.descrizione || p.alimenti.map(a => `${a.nome} ${a.quantita ?? ""}${a.quantita ? a.unita : ""}`).join(", ")}`).join(" | "); }).join("\n");
  const r = await k.pensaJson(env, "Sei Gino, l'agente spesa del Team Casa. Calcoli con precisione la lista della spesa. Rispondi solo con JSON.",
    `DIETA (${cucina.dieta.nome}) PER I PROSSIMI ${giorni} GIORNI:\n${prossimi}\n\nNOTE DELLA NUTRIZIONISTA: ${cucina.dieta.note || "nessuna"}\n\nNEL FRIGO VIRTUALE ORA:\n${testoFrigo(cucina)}\n\n` +
    "Somma le quantità di ogni alimento per tutti i giorni, togli quello che c'è già e arrotonda alle confezioni normali del supermercato. " +
    "Niente alimenti che non sono nella dieta. Condimenti di base (sale, olio, aceto, spezie) solo se mancano dal frigo. " +
    'JSON: {"voci":[{"nome":"alimento","quantita":numero o null,"unita":"g|ml|pz|conf","reparto":"frutta e verdura|carne e pesce|latticini|dispensa|surgelati|altro"}]}');
  const voci = (Array.isArray(r?.dati?.voci) ? r.dati.voci : []).slice(0, 60).map(v => ({ nome: k.pulisci(v.nome, 60).toLowerCase().trim(), quantita: num(v.quantita), unita: unitaPulita(v.unita), reparto: k.pulisci(v.reparto || "altro", 30) })).filter(v => v.nome);
  if (!voci.length && !r) return { errore: "Nessun cervello disponibile per calcolare la lista adesso." };
  return { voci };
}
// scrive la lista calcolata nella lista «spesa» di sempre: le voci automatiche vengono rifatte, quelle aggiunte a mano restano
export function scriviSpesa(liste, voci, idNuovo) {
  const manuali = (liste.spesa || []).filter(x => !x.auto || x.fatto);
  const nuove = voci.filter(v => !manuali.some(m => !m.fatto && norm(m.testo).startsWith(norm(v.nome))))
    .map(v => ({ id: idNuovo(), testo: v.nome + (v.quantita ? ` — ${quanto(v)}` : ""), fatto: false, auto: true, reparto: v.reparto }));
  liste.spesa = [...manuali.filter(x => !x.fatto), ...nuove, ...manuali.filter(x => x.fatto).slice(-20)];
  return nuove.length;
}
// dopo la spesa: spunta le voci della lista che sono arrivate in frigo
export function spuntaComprati(liste, prodotti) {
  let n = 0;
  for (const x of liste.spesa || []) if (!x.fatto && prodotti.some(p => norm(x.testo).includes(norm(p.nome)) || norm(p.nome).includes(norm(x.testo).split(" ")[0]))) { x.fatto = true; n++; }
  return n;
}

// ----------------------------------------------------------------------------------------- piatti ---
export async function proponiPiatti(env, cucina, ora, pasto, k, richiesta = "") {
  const pasti = pastiDelGiorno(cucina.dieta, ora.giorno), previsto = pasti.find(p => p.pasto === pasto);
  const frigo = cucina.frigo.map(x => `${x.id} | ${x.nome} | ${quanto(x) || "quantità non nota"} | ${x.zona}${x.scadenza ? " | scade " + x.scadenza : ""}`).join("\n") || "vuoto";
  const r = await k.pensaJson(env, "Sei Chiara, la chef del Team Casa: proponi piatti buoni, semplici e fedeli alla dieta. Rispondi solo con JSON.",
    `PASTO: ${pasto} di ${GIORNI[ora.giorno]}\nCOSA PREVEDE LA DIETA: ${previsto ? (previsto.descrizione || previsto.alimenti.map(a => a.nome + " " + (a.quantita ?? "") + (a.quantita ? a.unita : "")).join(", ")) : cucina.dieta ? "non specificato per questo pasto" : "nessuna dieta caricata: proponi piatti equilibrati"}\n` +
    `NOTE DELLA NUTRIZIONISTA: ${cucina.dieta?.note || "nessuna"}\n${richiesta ? "DESIDERIO DEL TITOLARE: " + richiesta + "\n" : ""}\nFRIGO VIRTUALE (id | alimento | quantità | zona):\n${frigo}\n\n` +
    "Proponi fino a 3 piatti per una persona, rispettando grammature e alimenti della dieta e usando prima ciò che scade. Usa gli id del frigo per gli ingredienti che ci sono; " +
    "metti in «mancano» ciò che servirebbe e non c'è. Ricetta in 3-5 passaggi brevi. " +
    'JSON: {"piatti":[{"nome":"","perche":"una frase","minuti":numero,"ingredienti":[{"id":"id del frigo o null","nome":"","quantita":numero o null,"unita":"g|ml|pz"}],"mancano":["…"],"ricetta":["passaggio 1","…"]}]}');
  const piatti = (Array.isArray(r?.dati?.piatti) ? r.dati.piatti : []).slice(0, 3).map(p => ({ nome: k.pulisci(p.nome, 80), perche: k.pulisci(p.perche || "", 200), minuti: num(p.minuti),
    ingredienti: (Array.isArray(p.ingredienti) ? p.ingredienti : []).slice(0, 15).map(i => ({ id: cucina.frigo.some(x => x.id === i.id) ? i.id : null, nome: k.pulisci(i.nome, 60).toLowerCase(), quantita: num(i.quantita), unita: unitaPulita(i.unita) })).filter(i => i.nome),
    mancano: (Array.isArray(p.mancano) ? p.mancano : []).slice(0, 8).map(m => k.pulisci(m, 60)), ricetta: (Array.isArray(p.ricetta) ? p.ricetta : []).slice(0, 6).map(s => k.pulisci(s, 200)) })).filter(p => p.nome);
  if (!piatti.length) return { errore: r ? "Non trovo piatti adatti con quello che c'è: carichi la spesa o mi dica cosa ha." : "Nessun cervello disponibile adesso." };
  return { proposte: { data: ora.data, pasto, piatti } };
}
// «ho preparato il secondo», «ho cucinato la pasta al pomodoro»: trova il piatto tra le proposte
export function trovaPiatto(proposte, testo) {
  if (!proposte?.piatti?.length) return null;
  const n = norm(testo), ord = [/\b(primo|prima|1)\b/, /\b(secondo|seconda|2)\b/, /\b(terzo|terza|3)\b/];
  const nome = proposte.piatti.find(p => n.includes(norm(p.nome)) || norm(p.nome).split(" ").filter(w => w.length > 4).some(w => n.includes(w)));
  if (nome) return nome;
  const i = ord.findIndex(r => r.test(n)); return i >= 0 ? proposte.piatti[i] || null : null;
}
// pasto descritto a parole e non tra le proposte: il cervello capisce cosa è stato usato
export async function ingredientiDaTesto(env, cucina, testo, k) {
  const frigo = cucina.frigo.map(x => `${x.id} | ${x.nome} | ${quanto(x) || "?"}`).join("\n");
  const r = await k.pensaJson(env, "Capisci quali alimenti del frigo sono stati usati. Rispondi solo con JSON.",
    `FRIGO (id | alimento | quantità):\n${frigo}\n\nIL TITOLARE DICE: ${testo}\n\nStima porzioni normali per una persona se non dice le quantità. ` +
    'JSON: {"piatto":"nome breve","ingredienti":[{"id":"id del frigo","nome":"","quantita":numero o null,"unita":"g|ml|pz"}]}');
  const d = r?.dati; if (!d) return null;
  return { nome: k.pulisci(d.piatto || "pasto", 80), ingredienti: (Array.isArray(d.ingredienti) ? d.ingredienti : []).filter(i => cucina.frigo.some(x => x.id === i.id)).map(i => ({ id: i.id, nome: k.pulisci(i.nome, 60), quantita: num(i.quantita), unita: unitaPulita(i.unita) })) };
}

// contesto per gli agenti (Team Casa e nutrizionista) e per Jarvis
export function contestoCucina(cucina, ora, liste) {
  const parti = [];
  if (cucina.dieta) { const oggi = pastiDelGiorno(cucina.dieta, ora.giorno);
    parti.push(`DIETA DELLA NUTRIZIONISTA («${cucina.dieta.nome}», caricata il ${cucina.dieta.caricata}). Note: ${cucina.dieta.note || "nessuna"}\nOGGI (${GIORNI[ora.giorno]}): ` + oggi.map(p => `${p.pasto}: ${p.descrizione}`).join(" | ")); }
  else parti.push("DIETA: non ancora caricata.");
  parti.push("FRIGO VIRTUALE:\n" + testoFrigo(cucina, true));
  const spesa = (liste?.spesa || []).filter(x => !x.fatto);
  if (spesa.length) parti.push("LISTA DELLA SPESA: " + spesa.map(x => x.testo).join(", "));
  const ultimi = cucina.pasti.slice(-3).map(p => `${p.data} ${p.pasto}: ${p.piatto}`); if (ultimi.length) parti.push("ULTIMI PASTI: " + ultimi.join(" | "));
  return parti.join("\n");
}

// le istruzioni in più per leggere gli scontrini della spesa (stessa lettura del controllo finanziario: una sola chiamata)
export const PRODOTTI_SCONTRINO = ',"prodotti":[solo se è una spesa di alimentari: ogni prodotto da mangiare o bere, con {"nome":"nome generico e chiaro, es. petto di pollo, yogurt greco, zucchine",' +
  '"quantita":numero (peso o volume della confezione se scritto, altrimenti il numero di pezzi),"unita":"g|ml|pz","zona":"frigo|freezer|dispensa","categoria":"' + CATEGORIE.join("|") + '",' +
  '"scadenza":"YYYY-MM-DD stimata dalla data dello scontrino per i freschi, altrimenti null"}; niente detersivi, sacchetti o prodotti per la casa]';
