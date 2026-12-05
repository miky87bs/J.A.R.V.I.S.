// Entrate e uscite periodiche (stipendio, affitto, mutuo, abbonamenti, bollette): vivono dentro «finanze» come f.periodiche.
// Alla scadenza diventano movimenti veri (fonte "periodica"); quelle a importo variabile (es. bollette) generano solo un promemoria.
import { CATEGORIE_USCITA, CATEGORIE_ENTRATA, conEuro as euro, numero, nomeMese } from "./vita.js";
import { adesso } from "./agenda.js";

export const FREQUENZE = { settimanale: 0, mensile: 1, bimestrale: 2, trimestrale: 3, semestrale: 6, annuale: 12 };
const PER_MESE = { settimanale: 52 / 12, mensile: 1, bimestrale: 1 / 2, trimestrale: 1 / 3, semestrale: 1 / 6, annuale: 1 / 12 };
const GIORNO = /^\d{4}-\d{2}-\d{2}$/;
const oggi = () => adesso().data;

const ultimoDelMese = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();     // m = 1..12
function conGiorno(a, m, g) { return `${a}-${String(m).padStart(2, "0")}-${String(Math.min(g, ultimoDelMese(a, m))).padStart(2, "0")}`; }
function piuGiorni(d, n) { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }

// Scadenza successiva a "data" (il giorno del mese resta quello scelto: il 31 diventa il 30 o il 28 quando serve)
export function dopo(r, data) {
  if (r.frequenza === "settimanale") return piuGiorni(data, 7);
  let [a, m] = data.split("-").map(Number);
  m += FREQUENZE[r.frequenza] || 1; while (m > 12) { m -= 12; a++; }
  return conGiorno(a, m, r.giorno);
}
// Prima scadenza a partire da "dal" (compreso)
function prima(r, dal) {
  if (r.frequenza === "settimanale") return dal;
  const [a, m] = dal.split("-").map(Number), d = conGiorno(a, m, r.giorno);
  return d >= dal ? d : dopo(r, d);
}

export function pulisciPeriodica(x, idNuovo, vecchia = null) {
  const importo = Math.round(Math.abs(numero(x.importo) || 0) * 100) / 100;
  const variabile = !!x.variabile;
  if ((!importo && !variabile) || importo > 1e6) return { errore: "Manca l'importo (o segni l'importo come variabile)." };
  const tipo = x.tipo === "entrata" ? "entrata" : "uscita", elenco = tipo === "entrata" ? CATEGORIE_ENTRATA : CATEGORIE_USCITA;
  const descrizione = String(x.descrizione || "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!descrizione) return { errore: "Manca la descrizione (es. affitto, stipendio, Netflix)." };
  const frequenza = Object.hasOwn(FREQUENZE, x.frequenza) ? x.frequenza : "mensile";
  const dal = GIORNO.test(x.dal || "") ? x.dal : oggi();
  const giorno = Math.min(31, Math.max(1, Math.round(Number(x.giorno) || Number(dal.slice(8)))));
  const r = {
    id: vecchia?.id || idNuovo(), tipo, importo, variabile, descrizione, frequenza, giorno,
    categoria: elenco.find(c => c.toLowerCase() === String(x.categoria || "").toLowerCase()) || (tipo === "entrata" ? "Altro" : /abbonament|netflix|spotify|palestra|amazon prime|disney|dazn|sky/i.test(descrizione) ? "Abbonamenti" : /bollett|luce|gas|acqua|internet|telefon/i.test(descrizione) ? "Bollette" : /affitto|mutuo|condomin/i.test(descrizione) ? "Casa" : "Altro"),
    fine: GIORNO.test(x.fine || "") ? x.fine : null, attiva: x.attiva !== false, creato: vecchia?.creato || Date.now(),
  };
  const cambiaData = !vecchia || vecchia.giorno !== r.giorno || vecchia.frequenza !== r.frequenza || GIORNO.test(x.dal || "");
  r.prossima = cambiaData ? prima(r, GIORNO.test(x.dal || "") ? dal : (vecchia ? oggi() : dal)) : vecchia.prossima;
  return { periodica: r };
}

// Chiamata ogni giorno dal Regista: registra le scadenze arrivate, prepara promemoria e preavvisi.
export function scadenzePeriodiche(f, data = oggi()) {
  const movimenti = [], avvisi = [];
  for (const r of f.periodiche || []) {
    if (!r.attiva) continue;
    let giri = 0;
    while (r.prossima <= data && giri++ < 24) {
      if (r.fine && r.prossima > r.fine) break;
      if (r.variabile) avvisi.push(`📅 Oggi c'è «${r.descrizione}»${r.importo ? ` (di solito circa ${euro(r.importo)})` : ""}: quando ha l'importo esatto me lo dica, per esempio «${r.tipo === "entrata" ? "ho ricevuto" : "ho pagato"} ${r.importo ? Math.round(r.importo) : 80} euro di ${r.descrizione.toLowerCase()}».`);
      else movimenti.push({ importo: r.importo, tipo: r.tipo, categoria: r.categoria, descrizione: r.descrizione, data: r.prossima, periodica: r.id, fonte: "periodica" });
      r.ultima = r.prossima; r.prossima = dopo(r, r.prossima);
    }
    if (r.fine && r.prossima > r.fine) r.attiva = false;
    const domani = piuGiorni(data, 1);
    if (r.attiva && r.tipo === "uscita" && r.prossima === domani && r.avvisata !== domani && (r.importo >= 100 || r.variabile)) {
      r.avvisata = domani;
      avvisi.push(`🔔 Domani: «${r.descrizione}»${r.importo ? ` ${r.variabile ? "circa " : ""}${euro(r.importo)}` : ""}. Controlli di avere il saldo sul conto.`);
    }
  }
  return { movimenti, avvisi };
}

// Le scadenze che cadono nel mese, partendo dalla prossima (quelle già passate sono tra i movimenti)
function scadenzeNelMese(r, mese) {
  const out = []; let d = r.prossima, giri = 0;
  while (d && d.slice(0, 7) <= mese && giri++ < 60) { if (d.slice(0, 7) === mese && (!r.fine || d <= r.fine)) out.push(d); d = dopo(r, d); }
  return out;
}

export function previsione(f, riepilogoMese) {
  const mese = riepilogoMese.mese, attive = (f.periodiche || []).filter(r => r.attiva);
  const daArrivare = [], daPagare = [];
  for (const r of attive) for (const d of scadenzeNelMese(r, mese)) (r.tipo === "entrata" ? daArrivare : daPagare).push({ data: d, descrizione: r.descrizione, importo: r.importo, variabile: r.variabile });
  const somma = l => Math.round(l.reduce((s, x) => s + (x.importo || 0), 0) * 100) / 100;
  const mensile = t => Math.round(attive.filter(r => r.tipo === t).reduce((s, r) => s + (r.importo || 0) * PER_MESE[r.frequenza], 0) * 100) / 100;
  const ordina = l => l.sort((a, b) => a.data < b.data ? -1 : 1);
  return {
    mese, daArrivare: ordina(daArrivare), daPagare: ordina(daPagare), entrateInArrivo: somma(daArrivare), uscitePreviste: somma(daPagare),
    saldoPrevisto: Math.round((riepilogoMese.saldo + somma(daArrivare) - somma(daPagare)) * 100) / 100,
    fisseMensili: { entrate: mensile("entrata"), uscite: mensile("uscita"), margine: Math.round((mensile("entrata") - mensile("uscita")) * 100) / 100 },
  };
}

const quando = r => r.frequenza === "settimanale" ? "ogni settimana" : r.frequenza === "mensile" ? `il ${r.giorno} di ogni mese` : `${r.frequenza}, il ${r.giorno} (prossima ${r.prossima})`;
export function descriviPeriodica(r) {
  return `${r.tipo === "entrata" ? "+" : "-"}${r.importo ? (r.variabile ? "circa " : "") + euro(r.importo) : "importo variabile"} ${r.descrizione} (${r.categoria}), ${quando(r)}${r.fine ? `, fino al ${r.fine}` : ""}${r.attiva ? "" : " [sospesa]"}`;
}

export function testoPeriodiche(f, riepilogoMese) {
  const l = f.periodiche || [];
  if (!l.length) return "";
  const p = previsione(f, riepilogoMese);
  return `Entrate e uscite periodiche: ${l.map(descriviPeriodica).join("; ")}. ` +
    `In media al mese: entrate fisse ${euro(p.fisseMensili.entrate)}, uscite fisse ${euro(p.fisseMensili.uscite)}, margine ${euro(p.fisseMensili.margine)}. ` +
    `Previsione per ${nomeMese(p.mese)}: da incassare ${euro(p.entrateInArrivo)}, da pagare ${euro(p.uscitePreviste)}, saldo previsto a fine mese ${euro(p.saldoPrevisto)}.`;
}

export async function estraiPeriodiche(env, testo, k) {
  const r = await k.pensaJson(env, "Sei il modulo di controllo finanziario di Jarvis. Estrai le entrate e uscite PERIODICHE che il titolare vuole registrare. Non inventare importi né date. Rispondi solo con JSON.",
    `Oggi è ${oggi()}. FRASE: ${testo}\n\nCATEGORIE USCITA: ${CATEGORIE_USCITA.join(", ")}\nCATEGORIE ENTRATA: ${CATEGORIE_ENTRATA.join(", ")}\nFREQUENZE: ${Object.keys(FREQUENZE).join(", ")}\n\n` +
    'JSON: {"periodiche":[{"tipo":"uscita|entrata","importo":numero in euro o null se variabile,"variabile":true se l\'importo cambia ogni volta (bollette),"descrizione":"breve, es. Affitto, Stipendio, Netflix","categoria":"una delle categorie","frequenza":"una delle frequenze","giorno":giorno del mese 1-31 o null,"dal":"YYYY-MM-DD prima scadenza se detta, altrimenti null","fine":"YYYY-MM-DD se ha una fine, altrimenti null"}]}');
  return Array.isArray(r?.dati?.periodiche) ? r.dati.periodiche : [];
}

export const RE_PERIODICHE = {
  aggiungi: /\b(ogni (?:mese|settimana|anno|due mesi|tre mesi|sei mesi|bimestre|trimestre|semestre)|tutti i mesi|al mese|mensil[ei]|settimanal[ei]|annual[ei]|bimestral[ei]|trimestral[ei]|semestral[ei]|periodic[ah]?[ei]?|ricorrent[ei]|fiss[ao] (?:mensile|ogni)|addebito|accredito)(?![\wàèéìòù])/i,
  soldi: /\d+(?:[.,]\d+)?\s*(?:€|euro)|€\s*\d|\bvariabil[ei]\b/i,
  elenco: /\b(entrate|uscite|spese|pagamenti|voci|costi) (?:fiss[ei]|periodic[hea]+|ricorrent[ei]|mensili)\b|\b(?:quali|che) abbonamenti\b|\babbonamenti attivi\b|\bprevisione (?:di|del|a) fine mese\b|\bsaldo previsto\b/i,
  togli: /\b(togli|elimina|cancella|disdici|sospendi|ferma|metti in pausa)\b.*\b(periodic[ahe]*|fiss[ae]|ricorrent[ei]|abbonamento)\b/i,
};
