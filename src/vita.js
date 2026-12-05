import { PRODOTTI_SCONTRINO } from "./cucina.js";
// Vita quotidiana di Jarvis: controllo finanziario (spese, entrate, budget, scontrini), dati di Apple Salute e diario serale.
// Tutto vive nell'archivio del Regista. "k" è il kit di funzioni del cervello passato da worker.js.
import { adesso } from "./agenda.js";

export const CATEGORIE_USCITA = ["Spesa alimentare", "Casa", "Bollette", "Ristoranti e bar", "Trasporti", "Auto e carburante", "Salute", "Sport",
  "Svago", "Abbigliamento", "Viaggi", "Abbonamenti", "Regali", "Tecnologia", "Animali", "Tasse", "Altro"];
export const CATEGORIE_ENTRATA = ["Stipendio", "Rimborsi", "Vendite", "Regali ricevuti", "Altro"];

const NUM = "\\d+(?:[.,]\\d+)?";
export const RE_VITA = {
  movimento: new RegExp(`\\b(ho speso|ho pagato|ho comprato|ho preso|ho fatto benzina|pagato|spesi|uscita di|ho incassato|ho ricevuto|mi hanno (?:pagato|dato|rimborsato|accreditato)|entrata di|accredit|stipendio di)\\b[^?]*?${NUM}|${NUM}\\s*(?:€|euro)[^?]*\\b(spes[oi]|pagat[oi]|comprat[oi]|incassat[oi]|ricevut[oi])\\b`, "i"),
  budget: /\bbudget\b/i,
  riepilogo: /\b(quanto ho speso|quanto spendo|le mie (?:spese|finanze)|spese (?:del|di questo|dello scorso) mese|spese di \w+|come sto (?:messo )?(?:con|a) (?:i )?soldi|situazione (?:finanziaria|economica)|bilancio|resoconto (?:delle )?spese|riepilogo (?:delle )?spese|controllo finanziario|finanze)(?![\wàèéìòù])/i,
  annullaUltimo: /\b(cancella|elimina|togli|annulla)\b.*\b(ultim[ao] (?:spesa|movimento|uscita|entrata|scontrino))/i,
  diario: /^\s*(?:jarvis[,\s]+)?(?:caro diario[,:\s]*|diario\s*[:,]\s*|(?:scrivi|annota|aggiungi|metti)\s+(?:nel|al)\s+diario(?: che)?[,:\s]*)/i,
  leggiDiario: /\b(leggimi|mostrami|cosa ho scritto|rileggi|com'è andata|come sono stato|il mio umore)\b.*\b(diario|settimana|umore)\b/i,
  salute: /\b(dormit[oi]|sonno|passi|battito|frequenza cardiaca|peso|pesavo|calorie|salute|attività fisica|camminat[oa]|allenament)/i,
};

const oggi = () => adesso().data;
const euro = n => (Math.round(n * 100) / 100).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
const meseDi = d => String(d).slice(0, 7);
export const nomeMese = m => new Date(m + "-15T12:00:00Z").toLocaleDateString("it-IT", { month: "long", year: "numeric", timeZone: "Europe/Rome" });

// Numeri come li scrivono i Comandi Rapidi e gli italiani: "8.432", "6,5", "1.234,50"
export function numero(v) {
  if (typeof v === "number") return isFinite(v) ? v : null;
  let s = String(v ?? "").trim().replace(/[^\d.,-]/g, "");
  if (!s) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  else s = s.replace(",", ".");
  const n = parseFloat(s); return isFinite(n) ? n : null;
}

// ========================================================================================= FINANZE ===
export const FINANZE_VUOTE = () => ({ movimenti: [], budget: {}, avvisati: {}, ultimoReport: "", periodiche: [], ultimePeriodiche: "" });

function pulito(m, idNuovo) {
  const importo = Math.round(Math.abs(numero(m.importo) || 0) * 100) / 100;
  if (!importo || importo > 1e6) return null;
  const tipo = m.tipo === "entrata" ? "entrata" : "uscita", elenco = tipo === "entrata" ? CATEGORIE_ENTRATA : CATEGORIE_USCITA;
  const categoria = elenco.find(c => c.toLowerCase() === String(m.categoria || "").toLowerCase()) || "Altro";
  const data = /^\d{4}-\d{2}-\d{2}$/.test(m.data || "") && m.data <= oggi() ? m.data : oggi();
  return { id: idNuovo(), data, importo, tipo, categoria, descrizione: String(m.descrizione || "").replace(/\s+/g, " ").trim().slice(0, 120), fonte: m.fonte || "chat", creato: Date.now(), ...(m.periodica ? { periodica: String(m.periodica).slice(0, 40) } : {}) };
}

export async function estraiMovimenti(env, testo, k) {
  const r = await k.pensaJson(env, "Sei il modulo di controllo finanziario di Jarvis. Estrai solo i movimenti di denaro che il titolare dichiara di aver fatto. Non inventare importi. Rispondi solo con JSON.",
    `Oggi è ${oggi()}. FRASE: ${testo}\n\nCATEGORIE USCITA: ${CATEGORIE_USCITA.join(", ")}\nCATEGORIE ENTRATA: ${CATEGORIE_ENTRATA.join(", ")}\n\n` +
    'JSON: {"movimenti":[{"importo":numero in euro,"tipo":"uscita|entrata","categoria":"una delle categorie","descrizione":"breve, es. Esselunga o benzina","data":"YYYY-MM-DD (ieri, lunedì... calcolati da oggi)"}]} — lista vuota se non c\'è un importo preciso.');
  return Array.isArray(r?.dati?.movimenti) ? r.dati.movimenti : [];
}

export async function leggiScontrino(env, base64, mime, k, guarda) {
  const t = await guarda(env, base64, mime, "È uno scontrino, una ricevuta, una fattura o una bolletta? Rispondi solo con JSON: " +
    '{"scontrino":true|false,"importo":totale pagato in euro (numero) o null,"esercente":"nome","data":"YYYY-MM-DD" o null,' +
    `"categoria":"una tra ${CATEGORIE_USCITA.join(", ")}","descrizione":"breve"${PRODOTTI_SCONTRINO}}. Usa solo ciò che si legge, non inventare.`,
    "Leggi documenti di spesa con precisione. Rispondi solo con un oggetto JSON valido.");
  try { const j = JSON.parse(String(t || "").match(/\{[\s\S]*\}/)?.[0] || "null"); return j && j.scontrino && numero(j.importo) ? j : null; } catch { return null; }
}

export function aggiungiMovimenti(f, lista, idNuovo) {
  const aggiunti = lista.map(m => pulito(m, idNuovo)).filter(Boolean);
  f.movimenti.push(...aggiunti);
  f.movimenti.sort((a, b) => a.data < b.data ? -1 : a.data > b.data ? 1 : a.creato - b.creato);
  f.movimenti = f.movimenti.slice(-3000);
  const avvisi = [];
  for (const m of new Set(aggiunti.filter(x => x.tipo === "uscita").map(x => meseDi(x.data) + "|" + x.categoria))) {
    const [mese, cat] = m.split("|"), limite = f.budget[cat];
    if (!limite) continue;
    const speso = f.movimenti.filter(x => x.tipo === "uscita" && x.categoria === cat && meseDi(x.data) === mese).reduce((s, x) => s + x.importo, 0);
    for (const soglia of [100, 80]) {
      if (speso >= limite * soglia / 100 && !f.avvisati[m + "|" + soglia]) {
        f.avvisati[m + "|" + soglia] = true; if (soglia === 100) f.avvisati[m + "|80"] = true;
        avvisi.push(soglia === 100 ? `💸 Budget «${cat}» superato: ${euro(speso)} su ${euro(limite)} a ${nomeMese(mese)}.` : `💶 Budget «${cat}» all'80%: ${euro(speso)} su ${euro(limite)}.`);
        break;
      }
    }
  }
  return { aggiunti, avvisi };
}

export function riepilogo(f, mese = meseDi(oggi())) {
  const del = f.movimenti.filter(x => meseDi(x.data) === mese);
  const uscite = del.filter(x => x.tipo === "uscita").reduce((s, x) => s + x.importo, 0), entrate = del.filter(x => x.tipo === "entrata").reduce((s, x) => s + x.importo, 0);
  const cat = {};
  for (const x of del.filter(x => x.tipo === "uscita")) cat[x.categoria] = (cat[x.categoria] || 0) + x.importo;
  for (const c of Object.keys(f.budget)) cat[c] = cat[c] || 0;
  const perCategoria = Object.entries(cat).map(([categoria, totale]) => ({ categoria, totale: Math.round(totale * 100) / 100, budget: f.budget[categoria] || null })).sort((a, b) => b.totale - a.totale);
  return { mese, uscite: Math.round(uscite * 100) / 100, entrate: Math.round(entrate * 100) / 100, saldo: Math.round((entrate - uscite) * 100) / 100, perCategoria, movimenti: del.slice().reverse() };
}

export function testoFinanze(f, mese) {
  const r = riepilogo(f, mese);
  if (!r.movimenti.length && !Object.keys(f.budget).length) return "";
  const sforati = r.perCategoria.filter(c => c.budget && c.totale > c.budget);
  return `${nomeMese(r.mese)}: uscite ${euro(r.uscite)}, entrate ${euro(r.entrate)}, saldo ${euro(r.saldo)}. ` +
    "Per categoria: " + r.perCategoria.filter(c => c.totale).slice(0, 6).map(c => `${c.categoria} ${euro(c.totale)}${c.budget ? " su budget " + euro(c.budget) : ""}`).join("; ") + "." +
    (sforati.length ? ` Budget superati: ${sforati.map(c => c.categoria).join(", ")}.` : "") +
    (r.movimenti.length ? ` Ultimi movimenti: ${r.movimenti.slice(0, 5).map(x => `${x.data} ${x.tipo === "entrata" ? "+" : "-"}${euro(x.importo)} ${x.descrizione || x.categoria}`).join("; ")}.` : "");
}

export function reportMese(f, mese) {
  const r = riepilogo(f, mese);
  if (!r.movimenti.length) return null;
  return `📊 Resoconto di ${nomeMese(mese)}\nUscite ${euro(r.uscite)} · Entrate ${euro(r.entrate)} · Saldo ${euro(r.saldo)}\n` +
    r.perCategoria.filter(c => c.totale).slice(0, 8).map(c => `• ${c.categoria}: ${euro(c.totale)}${c.budget ? ` (budget ${euro(c.budget)}${c.totale > c.budget ? " ⚠️ superato" : ""})` : ""}`).join("\n");
}

export const conEuro = euro;

// ========================================================================================== SALUTE ===
// Arriva dai Comandi Rapidi (Apple Salute): campi singoli oppure un testo libero tipo "Passi: 8.432 Sonno: 6 h 40 min".
function ore(v) {
  if (v === undefined || v === null || v === "") return null;
  const s = String(v).toLowerCase();
  const hm = s.match(/(\d+)\s*(?:h|ore|ora)\s*(?:e\s*)?(\d+)?\s*(?:m|min)?/) || s.match(/^(\d+):(\d{2})/);
  if (hm) return +(Number(hm[1]) + Number(hm[2] || 0) / 60).toFixed(2);
  const n = numero(v); return n === null ? null : n;
}
export function normalizzaSalute(c) {
  const t = String(c.testo || "");
  const daTesto = (re) => { const m = t.match(re); return m ? m[1] : null; };
  let sonno = ore(c.sonno_ore ?? c.sonno ?? daTesto(/sonno\D{0,12}([\d.,:]+\s*(?:h|ore)?\s*(?:e\s*)?\d*\s*(?:m|min)?)/i));
  if (sonno === null && c.sonno_minuti !== undefined) sonno = numero(c.sonno_minuti) / 60;
  if (sonno === null && c.sonno_secondi !== undefined) sonno = numero(c.sonno_secondi) / 3600;
  if (sonno !== null && sonno > 24) sonno = sonno > 1440 ? sonno / 3600 : sonno / 60;     // minuti o secondi passati come ore
  const v = {
    passi: numero(c.passi ?? daTesto(/passi\D{0,12}([\d.,]+)/i)),
    sonno_ore: sonno,
    battito_riposo: numero(c.battito_riposo ?? c.battito ?? daTesto(/(?:battito|frequenza)\D{0,25}([\d.,]+)/i)),
    peso: numero(c.peso ?? daTesto(/peso\D{0,12}([\d.,]+)/i)),
    calorie_attive: numero(c.calorie_attive ?? c.calorie ?? daTesto(/calorie\D{0,20}([\d.,]+)/i)),
    esercizio_min: numero(c.esercizio_min ?? c.esercizio ?? daTesto(/esercizio\D{0,12}([\d.,]+)/i)),
  };
  const lim = { passi: [0, 200000], sonno_ore: [0, 24], battito_riposo: [25, 220], peso: [20, 400], calorie_attive: [0, 20000], esercizio_min: [0, 1440] };
  for (const [kk, [a, b]] of Object.entries(lim)) if (v[kk] === null || !(v[kk] >= a && v[kk] <= b)) delete v[kk]; else v[kk] = Math.round(v[kk] * 100) / 100;
  if (v.passi !== undefined) v.passi = Math.round(v.passi);
  return v;
}
export function salvaSalute(s, corpo) {
  const v = normalizzaSalute(corpo);
  if (!Object.keys(v).length) return { errore: "Nessun dato riconosciuto: mandi per esempio passi, sonno_ore, battito_riposo, peso." };
  // il sonno è di stanotte (oggi); passi, calorie ed esercizio di solito sono di ieri se mandati al risveglio
  const giorno = /^\d{4}-\d{2}-\d{2}$/.test(corpo.data || "") ? corpo.data : oggi();
  const ieri = adesso(Date.now() - 864e5).data, perGiorno = {};
  const attivitaIeri = corpo.attivita_di === "ieri" || (!corpo.attivita_di && Number(adesso().hhmm.slice(0, 2)) < 11);   // mandati al risveglio: passi di ieri
  for (const [kk, val] of Object.entries(v)) {
    const g = !corpo.data && attivitaIeri && ["passi", "calorie_attive", "esercizio_min"].includes(kk) ? ieri : giorno;
    (perGiorno[g] = perGiorno[g] || {})[kk] = val;
  }
  for (const [g, val] of Object.entries(perGiorno)) s.giorni[g] = { ...(s.giorni[g] || {}), ...val, aggiornato: Date.now() };
  const chiavi = Object.keys(s.giorni).sort(); for (const c of chiavi.slice(0, -180)) delete s.giorni[c];
  return { salvati: v, giorni: Object.keys(perGiorno) };
}
export function testoSalute(s, giorni = 7) {
  const g = Object.entries(s.giorni || {}).sort(([a], [b]) => a < b ? 1 : -1).slice(0, giorni);
  if (!g.length) return "";
  const media = kk => { const x = g.map(([, v]) => v[kk]).filter(n => typeof n === "number"); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };
  const fmt = (n, d = 1) => n === null ? null : n.toLocaleString("it-IT", { maximumFractionDigits: d });
  const righe = g.map(([d, v]) => `${d}: ` + [v.sonno_ore !== undefined && `sonno ${fmt(v.sonno_ore)} h`, v.passi !== undefined && `${fmt(v.passi, 0)} passi`,
    v.battito_riposo !== undefined && `battito a riposo ${v.battito_riposo}`, v.peso !== undefined && `peso ${fmt(v.peso)} kg`, v.calorie_attive !== undefined && `${fmt(v.calorie_attive, 0)} kcal attive`,
    v.esercizio_min !== undefined && `${v.esercizio_min} min di esercizio`].filter(Boolean).join(", "));
  const m = [media("sonno_ore") !== null && `sonno medio ${fmt(media("sonno_ore"))} h`, media("passi") !== null && `passi medi ${fmt(media("passi"), 0)}`].filter(Boolean).join(", ");
  return `Dati di Apple Salute (ultimi ${g.length} giorni${m ? "; " + m : ""}):\n` + righe.join("\n");
}

// ========================================================================================== DIARIO ===
export const DIARIO_BASE = () => ({ attivo: true, ora: "21:30", ultimo: "", aperto: 0 });

export async function scriviDiario(env, voci, testo, k) {
  const r = await k.pensaJson(env, k.personalita(env, null).replace(/Le risposte vengono lette.*$/s, "") +
    "\n\nSei anche il custode del diario del titolare. Leggi la sua annotazione della giornata. Rispondi solo con JSON.",
    `ANNOTAZIONE DI OGGI: ${testo}\n\nJSON: {"umore":numero da 1 (pessimo) a 5 (ottimo) dedotto con prudenza,"riassunto":"una frase in terza persona",` +
    '"risposta":"due frasi al massimo: un riscontro sincero e caldo, con il tuo umorismo solo se la giornata è andata bene; niente consigli non richiesti",' +
    '"preoccupante":true se esprime idee di farsi del male o di non voler vivere, altrimenti false}');
  const d = r?.dati || {};
  const voce = { id: k.idNuovo(), data: oggi(), ora: adesso().hhmm, testo: String(testo).slice(0, 4000), umore: Math.max(1, Math.min(5, Math.round(numero(d.umore) || 3))), riassunto: String(d.riassunto || "").slice(0, 300) };
  voci.push(voce);
  let risposta = String(d.risposta || "Annotato nel suo diario.").slice(0, 600);
  if (d.preoccupante) risposta += " Non deve affrontarlo da solo: se è in pericolo chiami subito il 112; per parlare con qualcuno c'è Telefono Amico allo 02 2327 2327. E, se vuole, ne parliamo con Sofia.";
  return { voce, risposta };
}
export function testoDiario(voci, n = 7, completo = false) {
  const ultime = voci.slice(-n);
  if (!ultime.length) return "";
  const media = ultime.reduce((s, v) => s + v.umore, 0) / ultime.length;
  return `Diario (ultime ${ultime.length} annotazioni, umore medio ${media.toFixed(1)} su 5):\n` + ultime.map(v => `${v.data}: umore ${v.umore}/5 — ${completo ? v.testo : v.riassunto || v.testo.slice(0, 200)}`).join("\n");
}
