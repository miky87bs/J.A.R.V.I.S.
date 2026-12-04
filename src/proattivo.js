// Jarvis proattivo: avvisa da solo, senza che glielo si chieda.
// - partenza: ora di uscire per un appuntamento con un luogo (percorso in auto con OpenStreetMap, più un margine)
// - pioggia: pioggia in arrivo nelle prossime ore dove si trova il titolare
// - scadenze: scadenze lette nei documenti (contratti, bollette, garanzie…), 7 giorni, 1 giorno e il giorno stesso
// - compleanni: dal calendario (anche quello dei compleanni dei contatti), il giorno prima e la mattina stessa
// Tutto gratuito e senza chiavi: Nominatim e OSRM (OpenStreetMap) e Open-Meteo.
import { adesso, guarda } from "./agenda.js";

export const PROATTIVO_BASE = () => ({ partenza: true, pioggia: true, scadenze: true, compleanni: true });
const UA = { "user-agent": "JARVIS-assistente-personale/1.0 (uso privato)", "accept-language": "it" };
const ora2 = iso => new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const minuti = ms => Math.round(ms / 60000);

async function geocodifica(stato, luogo) {
  const chiave = luogo.toLowerCase().trim();
  if (stato.geo[chiave] !== undefined) return stato.geo[chiave];
  let punto = null;
  try {
    const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=it&q=" + encodeURIComponent(luogo), { headers: UA });
    const j = r.ok ? await r.json() : [];
    if (j[0]) punto = { lat: +(+j[0].lat).toFixed(5), lon: +(+j[0].lon).toFixed(5) };
  } catch { /* luogo non trovato: si avvisa con un margine fisso */ }
  stato.geo[chiave] = punto;
  const chiavi = Object.keys(stato.geo); for (const c of chiavi.slice(0, -80)) delete stato.geo[c];
  return punto;
}
async function percorso(da, a) {
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${da.lon},${da.lat};${a.lon},${a.lat}?overview=false`, { headers: UA });
    const j = r.ok ? await r.json() : null;
    const s = j?.routes?.[0]?.duration; return typeof s === "number" ? s : null;
  } catch { return null; }
}

// Partenze: ogni 10 minuti guarda gli impegni delle prossime 3 ore
async function partenze(env, a, stato, k, ora, avvisi) {
  const r = await k.google(env, "eventi", { da: new Date(ora.ms).toISOString(), a: new Date(ora.ms + 3 * 3600e3).toISOString() });
  for (const e of r.eventi || []) {
    if (e.tutto_il_giorno) continue;
    const inizio = new Date(e.inizio).getTime(), chiave = "partenza|" + e.titolo + "|" + e.inizio;
    if (stato.avvisati[chiave] || inizio <= ora.ms) continue;
    let viaggioMin = null, punto = null;
    if (e.luogo && a.posizione) { punto = await geocodifica(stato, e.luogo); if (punto) { const s = await percorso(a.posizione, punto); if (s !== null) viaggioMin = Math.ceil(s / 60 * 1.25) + 5; } }
    // con il percorso: avviso 10 minuti prima dell'ora di uscire; senza luogo noto: un'ora prima (45 minuti se non c'è un luogo)
    const anticipo = viaggioMin !== null ? viaggioMin + 10 : e.luogo ? 60 : 45;
    const avvisoAlle = inizio - (anticipo + 10) * 60000;
    if (ora.ms < avvisoAlle) continue;
    stato.avvisati[chiave] = ora.ms;
    if (viaggioMin !== null) {
      const uscita = new Date(inizio - anticipo * 60000).toISOString();
      avvisi.push(viaggioMin < 8 ? `📍 «${e.titolo}» alle ${ora2(e.inizio)}${e.luogo ? " (" + e.luogo + ")" : ""}: è vicino, bastano pochi minuti.`
        : `🚗 «${e.titolo}» alle ${ora2(e.inizio)}, ${e.luogo}: in auto servono circa ${viaggioMin} minuti. Le consiglio di uscire entro le ${ora2(uscita)}.`);
    } else avvisi.push(`⏰ Tra ${Math.max(5, minuti(inizio - ora.ms))} minuti: «${e.titolo}»${e.luogo ? " (" + e.luogo + ")" : ""}.`);
  }
}

// Pioggia: ogni 30 minuti tra le 7 e le 21, al massimo due avvisi al giorno a 4 ore di distanza
async function pioggia(a, stato, ora, avvisi) {
  if (!a.posizione) return;
  const ultimo = stato.avvisati["pioggia|" + ora.data] || 0, quanti = stato.avvisati["pioggiaN|" + ora.data] || 0;
  if (quanti >= 2 || ora.ms - ultimo < 4 * 3600e3) return;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${a.posizione.lat}&longitude=${a.posizione.lon}&hourly=precipitation_probability,precipitation&current=precipitation&forecast_hours=4&timezone=Europe%2FRome`;
    const j = await (await fetch(u)).json();
    if ((j.current?.precipitation || 0) > 0.1) return;                    // piove già: non serve dirlo
    const h = j.hourly || {}, i = (h.precipitation_probability || []).findIndex((p, n) => n >= 1 && n <= 3 && p >= 60 && (h.precipitation?.[n] || 0) >= 0.3);
    if (i < 0) return;
    stato.avvisati["pioggia|" + ora.data] = ora.ms; stato.avvisati["pioggiaN|" + ora.data] = quanti + 1;
    avvisi.push(`☔ Verso le ${String(h.time[i]).slice(11, 16)} è prevista pioggia (${h.precipitation_probability[i]}%). Se esce, prenda l'ombrello.`);
  } catch { /* meteo non raggiungibile: si riprova al prossimo giro */ }
}

const giorniTra = (da, a) => Math.round((new Date(a + "T12:00:00Z") - new Date(da + "T12:00:00Z")) / 864e5);

// Scadenze dai documenti; ai documenti vecchi le estraggo una volta dal riassunto
export async function scadenzeDaTesto(env, testo, k) {
  const r = await k.pensaJson(env, "Sei l'archivista di Jarvis. Estrai solo scadenze e date future scritte nel testo (rinnovi, pagamenti, garanzie, disdette). Non inventare. Rispondi solo con JSON.",
    `Oggi è ${adesso().data}.\nTESTO:\n${String(testo).slice(0, 6000)}\n\nJSON: {"scadenze":[{"data":"YYYY-MM-DD","cosa":"breve descrizione"}]}`);
  return (r?.dati?.scadenze || []).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s.data || "") && s.cosa).slice(0, 10).map(s => ({ data: s.data, cosa: String(s.cosa).slice(0, 160) }));
}
async function scadenze(env, db, stato, k, ora, avvisi) {
  const docs = (await db.get("documenti")) || [];
  let cambiati = false, estratti = 0;
  for (const d of docs) {
    if (!Array.isArray(d.scadenze) && estratti < 3) { d.scadenze = await scadenzeDaTesto(env, d.riassunto + "\n" + (d.testo || "").slice(0, 4000), k); estratti++; cambiati = true; }
    for (const s of d.scadenze || []) {
      const g = giorniTra(ora.data, s.data);
      if (![7, 1, 0].includes(g)) continue;
      const chiave = "scad|" + d.id + "|" + s.data + "|" + g;
      if (stato.avvisati[chiave]) continue;
      stato.avvisati[chiave] = ora.ms;
      avvisi.push(`📄 ${g === 0 ? "Oggi" : g === 1 ? "Domani" : "Tra una settimana"} scade: ${s.cosa} (documento «${d.titolo || d.nome}»).`);
    }
  }
  if (cambiati) await db.put("documenti", docs);
}

async function compleanni(env, stato, k, ora, avvisi) {
  const mezzanotte = new Date(ora.data + "T00:00:00").getTime() - 3600e3;            // margine per il fuso
  const r = await k.google(env, "eventi", { da: new Date(mezzanotte).toISOString(), a: new Date(mezzanotte + 2.2 * 864e5).toISOString(), tutti: 1 });
  const domani = adesso(ora.ms + 864e5).data;
  for (const e of r.eventi || []) {
    if (!/compleann|birthday|onomastic/i.test(e.titolo + " " + (e.calendario || ""))) continue;
    const giorno = adesso(new Date(e.inizio).getTime() + (e.tutto_il_giorno ? 12 * 3600e3 : 0)).data;
    const quando = giorno === ora.data ? "Oggi" : giorno === domani ? "Domani" : null;
    if (!quando) continue;
    const chiave = "compl|" + e.titolo + "|" + giorno + "|" + quando;
    if (stato.avvisati[chiave]) continue;
    stato.avvisati[chiave] = ora.ms;
    avvisi.push(`🎂 ${quando}: ${e.titolo.replace(/^(compleanno( di)?|birthday)[:\s-]*/i, "Compleanno di ")}. Vuole che le prepari un messaggio di auguri?`);
  }
}

// Report che arrivano via email (per esempio l'abbonamento serale di Power BI): Jarvis legge l'immagine o il PDF e lo riassume
export const REPORT_BASE = () => ({ attivo: false, query: "from:no-reply-powerbi@microsoft.com", ora: "19:00", ultimoId: "", ultimo: null });
export async function leggiReportEmail(env, db, k, forza = false) {
  const conf = { ...REPORT_BASE(), ...((await db.get("reportEmail")) || {}) };
  const r = await k.google(env, "allegati", { q: `(${conf.query}) newer_than:${forza ? 3 : 1}d` });
  if (r.errore) return { errore: /non consentita|sconosciuta/i.test(r.errore) ? "Lo script Google va aggiornato (versione 3) per leggere i report via email." : r.errore };
  if (!r.trovata) return { nessuna: true };
  if (r.id === conf.ultimoId && conf.ultimo && !forza) return { gia: true, ...conf.ultimo };
  if (r.id === conf.ultimoId && conf.ultimo) return { ...conf.ultimo };
  const file = (r.allegati || []).find(a => /pdf$/.test(a.tipo)) || (r.allegati || [])[0];
  const domanda = "È un report (spesso Power BI) arrivato via email al titolare. Leggi con precisione titolo e pagina, periodo o filtri, i KPI con i valori esatti, " +
    "le tendenze e le anomalie. Rispondi in italiano in 4-7 frasi da leggere ad alta voce, senza elenchi né simboli. Usa solo ciò che si legge: se un valore non è leggibile dillo.";
  const prec = conf.ultimo ? `\n\nREPORT PRECEDENTE (${conf.ultimo.data.slice(0, 10)}): ${conf.ultimo.testo}\nDopo il riassunto, di' in una o due frasi cosa è cambiato rispetto al report precedente.` : "";
  let testo = file ? await guarda(env, file.dati, file.tipo, domanda + `\n\nOggetto dell'email: ${r.oggetto}` + prec, "Sei Jarvis, analista preciso e sintetico. Non inventare nulla.") : null;
  if (!testo) testo = `È arrivata l'email «${r.oggetto}», ma senza un'immagine o un PDF da leggere: nell'abbonamento di Power BI attivi l'opzione «Immagine di anteprima».`;
  conf.ultimoId = r.id; conf.ultimo = { data: r.data, oggetto: r.oggetto, testo: String(testo).slice(0, 3000) };
  await db.put("reportEmail", conf);
  return { nuovo: true, ...conf.ultimo };
}

// Chiamata dall'orologio del Regista ogni minuto: decide da sola cosa controllare e quando
export async function controllaProattivo(env, db, k) {
  const ora = adesso(), [h, m] = ora.hhmm.split(":").map(Number), min = h * 60 + m;
  const conf = { ...PROATTIVO_BASE(), ...((await db.get("proattivoConf")) || {}) };
  const stato = { avvisati: {}, geo: {}, ultimi: {}, ...((await db.get("proattivo")) || {}) };
  const a = (await db.get("agenda")) || {}, col = k.statoCollegamenti(env), avvisi = [];
  const tocca = (nome, ogniMin) => { if (ora.ms - (stato.ultimi[nome] || 0) < ogniMin * 60000 - 20000) return false; stato.ultimi[nome] = ora.ms; return true; };
  try {
    if (conf.partenza && col.google && min >= 6 * 60 && min < 22 * 60 && tocca("partenza", 10)) await partenze(env, a, stato, k, ora, avvisi);
    if (conf.pioggia && min >= 7 * 60 && min < 21 * 60 && tocca("pioggia", 30)) await pioggia(a, stato, ora, avvisi);
    const rep = { ...REPORT_BASE(), ...((await db.get("reportEmail")) || {}) }, [rh, rm] = rep.ora.split(":").map(Number), daMin = rh * 60 + rm;
    if (rep.attivo && col.google && stato.ultimi.report !== ora.data && min >= daMin && min < daMin + 240 && tocca("reportGiro", 15)) {
      const x = await leggiReportEmail(env, db, k);
      if (x.nuovo) { stato.ultimi.report = ora.data; avvisi.push(`📊 ${x.oggetto}: ${x.testo}`); }
    }
    if (min >= 9 * 60 && stato.ultimi.giornaliero !== ora.data) {
      stato.ultimi.giornaliero = ora.data;
      if (conf.scadenze) await scadenze(env, db, stato, k, ora, avvisi);
      if (conf.compleanni && col.google) await compleanni(env, stato, k, ora, avvisi);
    }
  } catch (e) { console.log("proattivo", e.message); }
  for (const [c, t] of Object.entries(stato.avvisati)) if (ora.ms - t > 3 * 864e5) delete stato.avvisati[c];   // memoria corta: 3 giorni
  await db.put("proattivo", stato);
  return avvisi;
}
