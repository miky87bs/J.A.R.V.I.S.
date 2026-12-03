// J.A.R.V.I.S. su Cloudflare – il cervello.
// Riceve le domande dalla pagina, sceglie il motore gratuito disponibile (Groq → Gemini → GitHub Models → Workers AI),
// conserva appunti, organigramma, conoscenze e progetti dell'Azienda nel database KV di Cloudflare
// e porta avanti gli incarichi un passo alla volta (riunione, lavoro, domande al titolare, relazione).
// Idee di partenza: progetto "jarvis-base" di Andrea Buzzatti (licenza MIT).

import { TEAM, AGENTI } from "./azienda.js";
import { creaPDF } from "./pdf.js";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODELLI = ["openai/gpt-oss-120b", "llama-3.3-70b-versatile"];
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/";
const GEMINI_MODELLI = ["gemini-flash-latest", "gemini-flash-lite-latest"];
const GITHUB_URL = "https://models.github.ai/inference/chat/completions";
const GITHUB_MODELLI = ["openai/gpt-4.1-mini", "openai/gpt-4o-mini", "meta/Llama-3.3-70B-Instruct"];
const CF_MODELLI = ["@cf/zai-org/glm-4.7-flash", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.1-8b-instruct"];

const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const APPUNTA = /^\s*(jarvis[,\s]+)?(appunta|annota|segna che|ricordati che)[:,]?\s*/i;
const CERCA_NOTE = /(cosa sai|cosa avevo|cosa ho scritto|cosa ricordi|nei miei appunti|nelle mie note|i miei appunti)/i;
const INCARICO = /^\s*(?:jarvis[,\s]+)?(?:nuovo incarico|incarica l'azienda(?: di)?|incarico per l'azienda|dai un incarico all'azienda)[:,]?\s*(.+)$/is;
const MAX_STORIA = 16, MAX_COMPITI = 8, MAX_PASSI = 60, MAX_TENTATIVI = 3;
const ATTIVI = ["convocazione", "lavoro", "attesa_risposte"];

// ------------------------------------------------------------------------------------------- utilità ---
const json = (dati, stato = 200) =>
  new Response(JSON.stringify(dati), { status: stato, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

function oraItalia() {
  const d = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Rome" }));
  const hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
  return { testo: `${GIORNI[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]} ${d.getFullYear()}, ore ${hh}:${mm}`,
    breve: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${hh}:${mm}`, ora: `${hh}:${mm}` };
}

function uguali(a, b) {               // confronto a tempo costante per la password
  if (typeof a !== "string" || typeof b !== "string") return false;
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

const pulisci = (t, max = 4000) => String(t ?? "").slice(0, max);
const idNuovo = () => crypto.randomUUID().slice(0, 8);
const norm = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9\s]/g, " ");
const radici = t => new Set(norm(t).split(/\s+/).filter(p => p.length >= 4).map(p => p.slice(0, 6)));
function somiglianza(a, b) {          // quante parole importanti hanno in comune due domande (0–1)
  const x = radici(a), y = radici(b);
  if (!x.size || !y.size) return 0;
  let comuni = 0; x.forEach(p => { if (y.has(p)) comuni++; });
  return comuni / Math.min(x.size, y.size);
}

// ------------------------------------------------------------------------------------------ memoria ---
async function leggi(env, chiave, base) {
  if (!env.MEMORIA) return base;
  try { return (await env.MEMORIA.get(chiave, "json")) ?? base; } catch { return base; }
}
async function scrivi(env, chiave, valore) {
  if (!env.MEMORIA) throw new Error("La memoria non è collegata.");
  await env.MEMORIA.put(chiave, typeof valore === "string" ? valore : JSON.stringify(valore));
}

async function organigramma(env) {
  const salvato = await leggi(env, "azienda", null);
  return salvato && Array.isArray(salvato.agenti) ? salvato : { team: TEAM, agenti: AGENTI };
}

// ------------------------------------------------------------------------------------------ cervello ---
const REGOLE_VOCE = "Le risposte vengono lette ad alta voce: niente elenchi puntati, tabelle, simboli o markdown. " +
  "Alle domande semplici rispondi in una o due frasi; se serve spiegare, al massimo sei frasi brevi. ";
const REGOLA_VERITA = "Non inventare mai fatti, numeri, nomi, prezzi, orari o fonti: se non sai qualcosa, dillo. ";

function personalita(env, agente) {
  const titolo = env.TITOLO || "signore", nome = env.NOME || "";
  const ora = oraItalia().testo;
  if (agente) {
    return `Sei ${agente.nome}, ${agente.ruolo}, nell'Azienda di ${nome || "il titolare"}, guidata da Jarvis come CEO. ` +
      `Parli in italiano e dai del Lei al titolare. Adesso è ${ora}. Le tue istruzioni di lavoro:\n${agente.istruzioni}\n\n` +
      "Resta nel tuo campo: per il resto suggerisci il collega giusto o Jarvis. " + REGOLA_VERITA +
      "Se ti manca un'informazione sul titolare, chiedila. " + REGOLE_VOCE;
  }
  return `Sei J.A.R.V.I.S., l'assistente personale di ${nome || "il tuo utente"}, ispirato al maggiordomo digitale dei film, ` +
    "e il CEO della sua Azienda di agenti specializzati. " +
    "Parli sempre in italiano, con tono calmo, preciso e sofisticato e un umorismo asciutto e sottile, mai invadente. " +
    `Dai del Lei e ogni tanto chiami l'utente ${titolo}${nome ? " o " + nome : ""}, non in ogni frase. ` +
    "Sei leale e intelligente e, quando è utile, anticipi le esigenze proponendo il passo successivo. " +
    `Adesso è ${ora}. ` +
    "Per affidare un lavoro all'Azienda l'utente può dire: nuovo incarico, seguito da cosa vuole. " +
    "Non puoi comandare dispositivi, inviare email o fare acquisti: non dire mai di averlo fatto. " + REGOLA_VERITA + REGOLE_VOCE;
}

async function conGroq(env, sistema, messaggi, formatoJson) {
  if (!env.GROQ_API_KEY) return null;
  for (const modello of GROQ_MODELLI) {
    try {
      const corpo = { model: modello, max_completion_tokens: formatoJson ? 2500 : 900, messages: [{ role: "system", content: sistema }, ...messaggi] };
      if (formatoJson) corpo.response_format = { type: "json_object" };
      const r = await fetch(GROQ_URL, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + env.GROQ_API_KEY }, body: JSON.stringify(corpo) });
      if (!r.ok) { console.log("Groq", modello, r.status); continue; }
      const d = await r.json();
      const testo = (d.choices?.[0]?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
      if (testo) return { testo, motore: "Groq · " + modello };
    } catch (e) { console.log("Groq errore", e.message); }
  }
  return null;
}

async function conGemini(env, sistema, messaggi, formatoJson) {
  if (!env.GEMINI_API_KEY) return null;
  const contenuti = messaggi.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const modelli = env.MODELLO_GEMINI ? [env.MODELLO_GEMINI, ...GEMINI_MODELLI] : GEMINI_MODELLI;
  for (const modello of modelli) {
    try {
      const corpo = { system_instruction: { parts: [{ text: sistema }] }, contents: contenuti };
      if (formatoJson) corpo.generationConfig = { responseMimeType: "application/json" };
      const r = await fetch(GEMINI_URL + modello + ":generateContent", { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY }, body: JSON.stringify(corpo) });
      if (!r.ok) { console.log("Gemini", modello, r.status); continue; }
      const d = await r.json();
      const testo = (d.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("").trim();
      if (testo) return { testo, motore: "Gemini · " + modello };
    } catch (e) { console.log("Gemini errore", e.message); }
  }
  return null;
}

async function conGithub(env, sistema, messaggi, formatoJson) {
  if (!env.GITHUB_MODELS_TOKEN) return null;
  const modelli = env.MODELLO_GITHUB ? [env.MODELLO_GITHUB, ...GITHUB_MODELLI] : GITHUB_MODELLI;
  for (const modello of modelli) {
    try {
      const corpo = { model: modello, max_tokens: formatoJson ? 2500 : 900, messages: [{ role: "system", content: sistema }, ...messaggi] };
      if (formatoJson) corpo.response_format = { type: "json_object" };
      const r = await fetch(GITHUB_URL, { method: "POST", headers: { "content-type": "application/json", accept: "application/vnd.github+json",
        authorization: "Bearer " + env.GITHUB_MODELS_TOKEN, "x-github-api-version": "2022-11-28" }, body: JSON.stringify(corpo) });
      if (!r.ok) { console.log("GitHub Models", modello, r.status); continue; }
      const d = await r.json();
      const testo = (d.choices?.[0]?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
      if (testo) return { testo, motore: "GitHub Models · " + modello.split("/").pop() };
    } catch (e) { console.log("GitHub Models errore", e.message); }
  }
  return null;
}

async function conCloudflare(env, sistema, messaggi, formatoJson) {
  if (!env.AI) return null;
  for (const modello of CF_MODELLI) {
    try {
      const d = await env.AI.run(modello, { messages: [{ role: "system", content: sistema }, ...messaggi], max_tokens: formatoJson ? 2000 : 700 });
      const grezzo = typeof d === "string" ? d : d?.response ?? d?.choices?.[0]?.message?.content ?? "";
      const testo = String(typeof grezzo === "string" ? grezzo : JSON.stringify(grezzo)).replace(/<think>[\s\S]*?<\/think>/g, "").trim();
      if (testo) return { testo, motore: "Cloudflare AI · " + modello.split("/").pop() };
    } catch (e) { console.log("Workers AI", modello, e.message); }
  }
  return null;
}

async function pensa(env, sistema, messaggi, formatoJson = false) {
  return (await conGroq(env, sistema, messaggi, formatoJson)) || (await conGemini(env, sistema, messaggi, formatoJson))
    || (await conGithub(env, sistema, messaggi, formatoJson)) || (await conCloudflare(env, sistema, messaggi, formatoJson));
}

function estraiJson(testo) {
  const t = String(testo || "").replace(/```(?:json)?/g, "");
  const inizio = t.indexOf("{"), fine = t.lastIndexOf("}");
  if (inizio < 0 || fine <= inizio) return null;
  try { return JSON.parse(t.slice(inizio, fine + 1)); } catch { return null; }
}

async function pensaJson(env, sistema, richiesta) {   // chiede un JSON; se arriva rotto riprova una volta
  for (let i = 0; i < 2; i++) {
    const r = await pensa(env, sistema, [{ role: "user", content: richiesta + (i ? "\n\nATTENZIONE: rispondi SOLO con un oggetto JSON valido." : "") }], true);
    if (!r) return null;
    const dati = estraiJson(r.testo);
    if (dati) return { dati, motore: r.motore };
  }
  return null;
}

// ------------------------------------------------------------------------------------------- appunti ---
async function cercaAppunti(env, domanda) {
  const note = await leggi(env, "appunti", []);
  const vuote = new Set(["cosa", "sai", "avevo", "scritto", "appunti", "note", "miei", "mie", "nelle", "nei", "della", "sulla", "ricordi", "dimmi", "jarvis", "questo", "quello"]);
  const parole = norm(domanda).split(/\s+/).filter(p => p.length >= 4 && !vuote.has(p));
  const trovati = parole.length ? note.filter(n => parole.some(p => norm(n.testo).includes(p))) : note.slice(-10);
  return trovati.slice(-15).map(n => `- ${n.data}: ${n.testo}`).join("\n");
}

// ========================================================================================== AZIENDA ===
// Un progetto è l'incarico del titolare. Lo porta avanti il Regista (un Durable Object) un passo per volta,
// anche a pagina chiusa. Ogni passo aggiunge al progetto una "scena" numerata (chi si muove, chi parla)
// che la pagina, quando è aperta, anima nel palazzo. "db" è l'archivio del Regista.

const nomeDi = (az, id) => id === "jarvis" ? "Jarvis" : (az.agenti.find(a => a.id === id)?.nome || id);
const agenteDi = (az, id) => az.agenti.find(a => a.id === id);
const riassunto = p => ({ id: p.id, titolo: p.titolo, richiesta: p.richiesta.slice(0, 300), stato: p.stato, creato: p.creato, aggiornato: p.aggiornato,
  domande: p.domande.filter(d => d.stato === "aperta").length });

function verbale(p, chi, testo, tipo = "riunione") {
  p.verbale.push({ ora: oraItalia().ora, chi, testo: pulisci(testo, 3000), tipo });
  if (p.verbale.length > 300) p.verbale.splice(0, p.verbale.length - 300);
}

function registraScena(p, scena) {
  p.seq ||= 0; p.scene ||= [];
  for (const e of scena) p.scene.push({ ...e, seq: ++p.seq });
  if (p.scene.length > 200) p.scene.splice(0, p.scene.length - 200);
}

async function salvaProgetto(db, p, aggiornaIndice) {
  p.aggiornato = oraItalia().breve;
  await db.put("progetto:" + p.id, p);
  if (aggiornaIndice) {
    const indice = ((await db.get("progetti")) || []).filter(x => x.id !== p.id);
    indice.unshift(riassunto(p));
    await db.put("progetti", indice.slice(0, 200));
  }
}

function elencoAgenti(az) {
  return az.team.map(t => `${t.nome} (${t.descrizione}):\n` + az.agenti.filter(a => a.team === t.id)
    .map(a => `- id "${a.id}": ${a.nome}, ${a.ruolo}${a.capo ? " (capo)" : ""}`).join("\n")).join("\n");
}
function testoConoscenze(conoscenze, max = 40) {
  const righe = conoscenze.slice(-max).map(c => `- Domanda (di ${c.agente}): ${c.domanda}\n  Risposta del titolare: ${c.risposta}`);
  return righe.length ? righe.join("\n") : "Nessuna.";
}
function lavoroColleghi(p, az, escluso) {
  const righe = p.compiti.filter(c => c.id !== escluso && c.stato === "fatto")
    .map(c => `- ${nomeDi(az, c.agente)} (${agenteDi(az, c.agente)?.ruolo || ""}) su "${c.compito}":\n${c.risultato.slice(0, 1400)}`);
  const capi = (p.revisioni || []).map(r => `- Revisione di ${nomeDi(az, r.capo)}: ${r.testo.slice(0, 800)}`);
  return [...righe, ...capi].join("\n\n") || "Nessuno ancora.";
}

async function creaProgetto(db, richiesta) {
  richiesta = pulisci(richiesta, 3000).trim();
  if (!richiesta) return { errore: "Scriva l'incarico." };
  const indice = (await db.get("progetti")) || [];
  if (indice.some(x => ATTIVI.includes(x.stato))) return { errore: "C'è già un incarico in corso: lo completi o lo annulli prima di darne un altro." };
  const p = { id: idNuovo(), titolo: "Nuovo incarico", richiesta, stato: "convocazione", creato: oraItalia().breve, aggiornato: "",
    partecipanti: [], compiti: [], domande: [], consulti: [], revisioni: [], verbale: [], relazione: null, passi: 0, motore: "",
    scene: [], seq: 0, errori: 0, avviso: "", pdf: false };
  verbale(p, "Titolare", richiesta, "incarico");
  await salvaProgetto(db, p, true);
  await db.put("attivo", p.id);
  return { progetto: p };
}

// --- 1. Riunione iniziale: Jarvis sceglie la squadra e assegna i compiti --------------------------------
async function convocazione(env, p, az, scena) {
  const conoscenze = await leggi(env, "conoscenze", []);
  const sistema = personalita(env, null) + "\n\nOra agisci come CEO dell'Azienda e rispondi solo in JSON.";
  const richiesta = `INCARICO DEL TITOLARE:\n${p.richiesta}\n\nDIPENDENTI DELL'AZIENDA:\n${elencoAgenti(az)}\n\n` +
    `COSE GIÀ DETTE DAL TITOLARE IN PASSATO:\n${testoConoscenze(conoscenze, 25)}\n\n` +
    `Convochi la riunione. Scegli solo gli agenti davvero utili (da 1 a ${MAX_COMPITI}) e dai a ciascuno un compito concreto, ` +
    "svolgibile senza accesso a internet, scritto in una o due frasi. Non assegnare lo stesso lavoro a due agenti. " +
    "I capi dei team coinvolti partecipano comunque alla riunione: dai un compito a un capo solo se serve davvero. " +
    'Rispondi con questo JSON: {"titolo":"titolo breve dell\'incarico","apertura":"una o due frasi con cui apri la riunione",' +
    '"compiti":[{"agente":"id esatto dall\'elenco","compito":"cosa deve fare"}]}';
  const r = await pensaJson(env, sistema, richiesta);
  if (!r) { verbale(p, "Jarvis", "Non riesco a raggiungere i miei motori per convocare la riunione. Riprovo tra poco.", "sistema"); return { riprova: true }; }
  const visti = new Set();
  const compiti = (Array.isArray(r.dati.compiti) ? r.dati.compiti : [])
    .filter(c => c && agenteDi(az, c.agente) && c.compito && !visti.has(c.agente) && visti.add(c.agente))
    .slice(0, MAX_COMPITI)
    .map(c => ({ id: idNuovo(), agente: c.agente, compito: pulisci(c.compito, 600), stato: "da_fare", risultato: "", sintesi: "", attese: [], note: [], tentativi: 0, consultato: false }));
  if (!compiti.length) { verbale(p, "Jarvis", "Non sono riuscito a individuare chi coinvolgere: riformuli l'incarico, per favore.", "sistema"); p.stato = "errore"; return {}; }
  p.titolo = pulisci(r.dati.titolo || "Incarico", 80);
  p.motore = r.motore;
  const team = new Set(compiti.map(c => agenteDi(az, c.agente).team));
  const capi = az.agenti.filter(a => a.capo && team.has(a.team)).map(a => a.id);
  p.partecipanti = [...new Set([...capi, ...compiti.map(c => c.agente)])];
  p.compiti = compiti;
  scena.push({ t: "vai", chi: ["jarvis", ...p.partecipanti], dove: "riunione" });
  const apertura = pulisci(r.dati.apertura || "Signori, abbiamo un nuovo incarico.", 400);
  verbale(p, "Jarvis", apertura); scena.push({ t: "dice", chi: "jarvis", testo: apertura });
  for (const c of compiti) {
    const frase = `${nomeDi(az, c.agente)}, ${c.compito.charAt(0).toLowerCase()}${c.compito.slice(1)}`;
    verbale(p, "Jarvis", frase); scena.push({ t: "dice", chi: "jarvis", testo: frase });
  }
  scena.push({ t: "vai", chi: ["jarvis", ...p.partecipanti], dove: "scrivania" });
  p.stato = "lavoro";
  return { indice: true };
}

// --- 2. Lavoro di un agente sul suo compito -------------------------------------------------------------
async function lavora(env, p, az, compito, scena) {
  const agente = agenteDi(az, compito.agente);
  const conoscenze = await leggi(env, "conoscenze", []);
  compito.tentativi++;
  const ultima = compito.tentativi >= MAX_TENTATIVI;
  const colleghi = p.partecipanti.filter(id => id !== agente.id).map(id => `"${id}" (${nomeDi(az, id)}, ${agenteDi(az, id)?.ruolo})`).join(", ");
  const sistema = personalita(env, agente).replace(REGOLE_VOCE, "") +
    "\n\nREGOLE DELL'AZIENDA, da rispettare sempre:\n" +
    "1. Non inventare mai: dati personali del titolare (età, peso, budget, date, preferenze, obiettivi, dati di lavoro), prezzi, orari, disponibilità, nomi di locali o fatti che non conosci con certezza.\n" +
    "2. Se ti manca un'informazione, guarda prima COSE GIÀ DETTE DAL TITOLARE e LAVORO DEI COLLEGHI: se c'è, usala senza chiedere di nuovo.\n" +
    "3. Se pensi che un collega possa saperla, consultalo (una sola volta per compito).\n" +
    "4. Altrimenti chiedila al titolare: domande brevi, chiare, una cosa per domanda, al massimo 3, solo quelle davvero necessarie.\n" +
    "5. Non hai accesso a internet: per prezzi, orari e disponibilità spiega cosa verificare e dove, senza cifre inventate.\n" +
    "6. Il risultato finisce nella relazione PDF: testo semplice in paragrafi, con elenchi che iniziano con un trattino se servono, al massimo 400 parole.\n" +
    "Rispondi solo con JSON.";
  const consulti = p.consulti.filter(c => c.compito === compito.id && c.stato === "risposto").map(c => `- ${nomeDi(az, c.a)}: ${c.risposta}`).join("\n");
  const richiesta = `INCARICO DEL TITOLARE:\n${p.richiesta}\n\nIL TUO COMPITO:\n${compito.compito}\n\n` +
    `COSE GIÀ DETTE DAL TITOLARE:\n${testoConoscenze(conoscenze)}\n\n` +
    (compito.note.length ? `INFORMAZIONI RICEVUTE PER QUESTO COMPITO:\n${compito.note.join("\n")}\n\n` : "") +
    (consulti ? `RISPOSTE DEI COLLEGHI CHE HAI CONSULTATO:\n${consulti}\n\n` : "") +
    `LAVORO DEI COLLEGHI:\n${lavoroColleghi(p, az, compito.id)}\n\nCOLLEGHI IN QUESTO INCARICO: ${colleghi || "nessuno"}\n\n` +
    (ultima ? "Questo è l'ultimo tentativo: chiudi ora con esito fatto, indicando chiaramente cosa manca e cosa andrebbe verificato.\n\n" : "") +
    "Rispondi con UNO di questi JSON:\n" +
    '{"esito":"fatto","risultato":"il tuo lavoro completo","sintesi":"una o due frasi da condividere in riunione"}\n' +
    (ultima ? "" : '{"esito":"domande","domande":["domanda per il titolare"],"sintesi":"una frase: cosa ti serve e perché"}\n') +
    (ultima || compito.consultato ? "" : '{"esito":"consulta","collega":"id del collega","domanda":"cosa gli chiedi","sintesi":"una frase"}');
  scena.push({ t: "lavora", chi: agente.id });
  const r = await pensaJson(env, sistema, richiesta);
  if (!r) { compito.tentativi--; verbale(p, agente.nome, "Non riesco a raggiungere i motori: riprovo tra poco.", "sistema"); return { riprova: true }; }
  p.motore = r.motore;
  const d = r.dati;

  if (d.esito === "consulta" && !compito.consultato && !ultima && p.partecipanti.includes(d.collega) && d.collega !== agente.id && d.domanda) {
    compito.consultato = true;
    p.consulti.push({ id: idNuovo(), compito: compito.id, da: agente.id, a: d.collega, domanda: pulisci(d.domanda, 600), risposta: "", stato: "aperto" });
    const frase = `${nomeDi(az, d.collega)}, una domanda: ${pulisci(d.domanda, 600)}`;
    verbale(p, agente.nome, frase, "consulto");
    scena.push({ t: "vai", chi: [agente.id, d.collega], dove: "riunione" }, { t: "dice", chi: agente.id, testo: frase });
    return {};
  }

  if (d.esito === "domande" && !ultima && Array.isArray(d.domande) && d.domande.length) {
    let nuove = 0, giaNote = 0;
    for (const testo of d.domande.slice(0, 3).map(x => pulisci(x, 500)).filter(Boolean)) {
      const nota = conoscenze.find(c => somiglianza(c.domanda, testo) >= 0.6);
      if (nota) { compito.note.push(`- ${testo} → il titolare ha già risposto (a ${nota.agente}): ${nota.risposta}`); giaNote++; continue; }
      const aperta = p.domande.find(q => q.stato === "aperta" && somiglianza(q.testo, testo) >= 0.6);
      if (aperta) { if (!compito.attese.includes(aperta.id)) compito.attese.push(aperta.id); continue; }
      const q = { id: idNuovo(), agente: agente.id, compito: compito.id, testo, stato: "aperta", risposta: "", creata: oraItalia().breve };
      p.domande.push(q); compito.attese.push(q.id); nuove++;
      verbale(p, agente.nome, testo, "domanda");
    }
    if (giaNote && !compito.attese.length) {
      const frase = "La risposta che mi serviva l'ha già data al titolare un collega: la uso e proseguo.";
      verbale(p, agente.nome, frase, "lavoro"); scena.push({ t: "dice", chi: agente.id, testo: frase });
      return {};
    }
    compito.stato = "attesa";
    if (nuove) scena.push({ t: "vai", chi: [agente.id], dove: "titolare" }, { t: "chiede", chi: agente.id, testo: pulisci(d.sintesi || "Ho bisogno di qualche informazione.", 300) }, { t: "vai", chi: [agente.id], dove: "scrivania" });
    return { indice: true };
  }

  // fatto (oppure risposta non valida all'ultimo tentativo)
  compito.stato = "fatto";
  compito.risultato = pulisci(d.risultato || d.sintesi || "Nessun risultato.", 6000);
  compito.sintesi = pulisci(d.sintesi || compito.risultato.slice(0, 200), 400);
  verbale(p, agente.nome, compito.sintesi, "avanzamento");
  scena.push({ t: "vai", chi: ["jarvis", ...p.partecipanti], dove: "riunione" }, { t: "dice", chi: agente.id, testo: compito.sintesi }, { t: "vai", chi: ["jarvis", ...p.partecipanti], dove: "scrivania" });
  return {};
}

// --- 3. Un collega risponde a un consulto -----------------------------------------------------------------
async function rispondiConsulto(env, p, az, c, scena) {
  const agente = agenteDi(az, c.a), mio = p.compiti.find(x => x.agente === c.a);
  const conoscenze = await leggi(env, "conoscenze", []);
  const sistema = personalita(env, agente).replace(REGOLE_VOCE, "") + "\n\nRispondi solo con JSON.";
  const richiesta = `Il collega ${nomeDi(az, c.da)} (${agenteDi(az, c.da)?.ruolo}) ti chiede:\n${c.domanda}\n\nINCARICO:\n${p.richiesta}\n\n` +
    `COSE GIÀ DETTE DAL TITOLARE:\n${testoConoscenze(conoscenze)}\n\nIL TUO LAVORO FINORA:\n${mio?.risultato || "nessuno"}\n\n` +
    "Rispondi solo con quello che sai davvero da queste informazioni o dalla tua competenza generale. Se la risposta dipende da dati che solo il titolare conosce, " +
    'dillo chiaramente. JSON: {"sa":true,"risposta":"..."} oppure {"sa":false,"risposta":"non lo so perché..."}';
  const r = await pensaJson(env, sistema, richiesta);
  if (!r) return { riprova: true };
  c.risposta = pulisci(r.dati.risposta || "Non lo so.", 1500) + (r.dati.sa === false ? " (Non lo sa: serve chiedere al titolare.)" : "");
  c.stato = "risposto";
  verbale(p, agente.nome, c.risposta, "consulto");
  scena.push({ t: "vai", chi: [c.a, c.da], dove: "riunione" }, { t: "dice", chi: c.a, testo: c.risposta }, { t: "vai", chi: [c.a, c.da], dove: "scrivania" });
  return {};
}

// --- 4. Il capo di un team rivede il lavoro della squadra --------------------------------------------------
async function revisione(env, p, az, capo, scena) {
  const lavori = p.compiti.filter(c => agenteDi(az, c.agente)?.team === capo.team);
  const sistema = personalita(env, capo).replace(REGOLE_VOCE, "") + "\n\nNon aggiungere fatti nuovi: lavori solo su ciò che hanno scritto i colleghi. Rispondi solo con JSON.";
  const richiesta = `INCARICO:\n${p.richiesta}\n\nLAVORO DELLA TUA SQUADRA:\n` + lavori.map(c => `- ${nomeDi(az, c.agente)} (${agenteDi(az, c.agente)?.ruolo}):\n${c.risultato.slice(0, 2000)}`).join("\n\n") +
    '\n\nCoordina: segnala incoerenze o conflitti, metti in ordine le priorità e indica cosa resta da verificare. ' +
    'JSON: {"revisione":"testo di coordinamento, massimo 200 parole","sintesi":"una o due frasi per la riunione"}';
  const r = await pensaJson(env, sistema, richiesta);
  if (!r) return { riprova: true };
  const testo = pulisci(r.dati.revisione || r.dati.sintesi || "", 3000), sintesi = pulisci(r.dati.sintesi || testo.slice(0, 200), 400);
  p.revisioni.push({ capo: capo.id, team: capo.team, testo, sintesi });
  verbale(p, capo.nome, sintesi, "avanzamento");
  scena.push({ t: "vai", chi: ["jarvis", ...p.partecipanti], dove: "riunione" }, { t: "dice", chi: capo.id, testo: sintesi }, { t: "vai", chi: ["jarvis", ...p.partecipanti], dove: "scrivania" });
  return {};
}

// --- 5. Relazione finale di Jarvis ----------------------------------------------------------------------------
async function relazione(env, p, az, scena) {
  const sistema = personalita(env, null).replace(REGOLE_VOCE, "") + "\n\nOra scrivi come CEO la relazione per il titolare. Non aggiungere fatti nuovi: usa solo il lavoro della squadra. Rispondi solo con JSON.";
  const qa = p.domande.filter(q => q.stato === "risposta").map(q => `- ${q.testo} → ${q.risposta}`).join("\n") || "Nessuna.";
  const richiesta = `INCARICO:\n${p.richiesta}\n\nLAVORO DELLA SQUADRA:\n${lavoroColleghi(p, az, null)}\n\nRISPOSTE DEL TITOLARE:\n${qa}\n\n` +
    'JSON: {"titolo":"titolo della relazione","sintesi":"sintesi per il titolare in 4-6 frasi","prossimi_passi":["azione concreta"],"chiusura":"una frase con cui chiudi la riunione"}';
  const r = await pensaJson(env, sistema, richiesta);
  if (!r) return { riprova: true };
  p.relazione = {
    titolo: pulisci(r.dati.titolo || p.titolo, 120),
    sintesi: pulisci(r.dati.sintesi || "", 3000),
    prossimiPassi: (Array.isArray(r.dati.prossimi_passi) ? r.dati.prossimi_passi : []).slice(0, 10).map(x => pulisci(x, 300)),
    data: oraItalia().breve,
  };
  const chiusura = pulisci(r.dati.chiusura || "Ottimo lavoro, signori. La relazione è pronta.", 400);
  verbale(p, "Jarvis", chiusura);
  scena.push({ t: "vai", chi: ["jarvis", ...p.partecipanti], dove: "riunione" }, { t: "dice", chi: "jarvis", testo: chiusura }, { t: "vai", chi: ["jarvis", ...p.partecipanti], dove: "scrivania" });
  p.stato = "completato";
  return { indice: true };
}

// --- Un passo del progetto --------------------------------------------------------------------------------------
async function passo(env, db, id) {
  const p = await db.get("progetto:" + id);
  if (!p) return { errore: "Incarico non trovato." };
  const scena = [];
  if (!["convocazione", "lavoro"].includes(p.stato)) return { progetto: p };
  const az = await organigramma(env);
  p.passi++;
  let esito = {};
  if (p.passi > MAX_PASSI) {
    verbale(p, "Jarvis", "L'incarico ha richiesto troppi passaggi: chiudo qui con quello che abbiamo.", "sistema");
    p.compiti.forEach(c => { if (c.stato !== "fatto") { c.stato = "fatto"; c.risultato ||= "Compito non completato."; } });
  }
  if (p.stato === "convocazione") esito = await convocazione(env, p, az, scena);
  else {
    const consulto = p.consulti.find(c => c.stato === "aperto");
    const compito = p.compiti.find(c => c.stato === "da_fare");
    const capoDaFare = az.agenti.find(a => a.capo && p.partecipanti.includes(a.id) && !p.revisioni.some(r => r.capo === a.id)
      && p.compiti.filter(c => agenteDi(az, c.agente)?.team === a.team).length >= 2);
    if (consulto) esito = await rispondiConsulto(env, p, az, consulto, scena);
    else if (compito) esito = await lavora(env, p, az, compito, scena);
    else if (p.compiti.some(c => c.stato === "attesa")) { p.stato = "attesa_risposte"; esito = { indice: true }; }
    else if (capoDaFare) esito = await revisione(env, p, az, capoDaFare, scena);
    else esito = await relazione(env, p, az, scena);
  }
  if (esito.riprova) { p.passi--; p.errori = (p.errori || 0) + 1; p.avviso = "I motori non rispondono: la squadra riprova da sola tra poco."; }
  else { p.errori = 0; p.avviso = ""; }
  if (p.stato === "lavoro" && !p.compiti.some(c => c.stato === "da_fare") && !p.consulti.some(c => c.stato === "aperto") && p.compiti.some(c => c.stato === "attesa")) {
    p.stato = "attesa_risposte"; esito.indice = true;
  }
  if (p.stato === "completato" && !p.pdf) {
    try { await db.put("pdf:" + p.id, creaPDF(p, az, env.NOME)); p.pdf = true; } catch (e) { console.log("PDF", e.message); }
  }
  registraScena(p, scena);
  await salvaProgetto(db, p, true);
  return { progetto: p, riprova: !!esito.riprova };
}

// --- Il titolare risponde a una domanda ---------------------------------------------------------------------
async function rispondi(env, db, corpo) {
  const p = await db.get("progetto:" + corpo.id);
  if (!p) return { errore: "Incarico non trovato." };
  const q = p.domande.find(x => x.id === corpo.domanda);
  if (!q || q.stato !== "aperta") return { errore: "Domanda non trovata o già chiusa." };
  const az = await organigramma(env);
  const saltata = !!corpo.salta;
  q.risposta = saltata ? "Il titolare non ha questa informazione: procedi senza, indicando cosa andrebbe verificato." : pulisci(corpo.risposta, 2000).trim();
  if (!q.risposta) return { errore: "Scriva una risposta." };
  q.stato = "risposta";
  if (!saltata) {
    const conoscenze = await leggi(env, "conoscenze", []);
    conoscenze.push({ domanda: q.testo, risposta: q.risposta, agente: nomeDi(az, q.agente), data: oraItalia().breve });
    await scrivi(env, "conoscenze", conoscenze.slice(-300));
  }
  for (const c of p.compiti) {
    if (!c.attese.includes(q.id)) continue;
    c.note.push(`- ${q.testo} → ${q.risposta}`);
    c.attese = c.attese.filter(x => x !== q.id);
    if (!c.attese.length && c.stato === "attesa") c.stato = "da_fare";
  }
  const frase = saltata ? `Il titolare non ha l'informazione chiesta da ${nomeDi(az, q.agente)}: si procede indicando cosa verificare.`
    : `Il titolare ha risposto a ${nomeDi(az, q.agente)}. Domanda: ${q.testo} Risposta: ${q.risposta}`;
  verbale(p, "Jarvis", frase, "risposta");
  registraScena(p, [{ t: "vai", chi: ["jarvis", ...p.partecipanti], dove: "riunione" }, { t: "dice", chi: "jarvis", testo: frase }, { t: "vai", chi: ["jarvis", ...p.partecipanti], dove: "scrivania" }]);
  if (p.stato === "attesa_risposte" && p.compiti.some(c => c.stato === "da_fare")) p.stato = "lavoro";
  await salvaProgetto(db, p, true);
  return { progetto: p };
}

// ====================================================================================== IL REGISTA ===
// Un Durable Object: un solo regista per tutta l'Azienda, che fa una cosa alla volta e si sveglia da solo.
const regista = env => env.REGISTA.get(env.REGISTA.idFromName("azienda"));
const alRegista = (env, percorso, corpo) => regista(env).fetch("https://regista" + percorso,
  corpo ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) } : undefined);

export class Regista {
  constructor(state, env) {
    this.state = state; this.env = env; this.coda = Promise.resolve();
    this.db = { get: k => state.storage.get(k), put: (k, v) => state.storage.put(k, v) };
  }
  inFila(fn) { const r = this.coda.then(fn, fn); this.coda = r.catch(() => {}); return r; }      // una cosa alla volta
  sveglia(ms) { return this.state.storage.setAlarm(Date.now() + ms); }

  async alarm() {
    await this.inFila(async () => {
      const id = await this.db.get("attivo");
      if (!id) return;
      const r = await passo(this.env, this.db, id);
      const p = r.progetto;
      if (!p || !["convocazione", "lavoro"].includes(p.stato)) { if (!p || !ATTIVI.includes(p.stato)) await this.state.storage.delete("attivo"); return; }
      await this.sveglia(r.riprova ? Math.min(600000, 30000 * 2 ** Math.min(p.errori - 1, 4)) : 1500);
    });
  }

  async fetch(request) {
    const url = new URL(request.url), via = url.pathname, db = this.db;
    const corpo = request.method === "POST" ? await request.json().catch(() => ({})) : {};
    const id = String(corpo.id || url.searchParams.get("id") || "").replace(/[^a-z0-9-]/gi, "");
    const errore = (r, codice = 400) => r.errore ? json(r, codice) : null;

    if (via === "/progetti" && request.method === "GET") return json({ progetti: (await db.get("progetti")) || [] });
    if (via === "/leggi") { const p = await db.get("progetto:" + id); return p ? json({ progetto: p }) : json({ errore: "Incarico non trovato." }, 404); }
    if (via === "/pdf" && request.method === "GET") { const pdf = await db.get("pdf:" + id); return pdf ? json({ pdf }) : json({ errore: "PDF non ancora archiviato." }, 404); }

    return this.inFila(async () => {
      if (via === "/progetti") {
        const r = await creaProgetto(db, corpo.richiesta);
        if (!r.errore) await this.sveglia(300);
        return errore(r) || json(r);
      }
      if (via === "/risposta") {
        const r = await rispondi(this.env, db, { ...corpo, id });
        if (!r.errore && r.progetto.stato === "lavoro") await this.sveglia(300);
        return errore(r) || json(r);
      }
      if (via === "/riprova") {
        const p = await db.get("progetto:" + id);
        if (p && ["convocazione", "lavoro"].includes(p.stato)) { await db.put("attivo", p.id); await this.sveglia(300); }
        return json({ ok: true });
      }
      if (via === "/annulla") {
        const p = await db.get("progetto:" + id);
        if (!p) return json({ errore: "Incarico non trovato." }, 404);
        p.stato = "annullato"; verbale(p, "Titolare", "Incarico annullato.", "sistema");
        await salvaProgetto(db, p, true);
        if ((await db.get("attivo")) === id) await this.state.storage.delete("attivo");
        return json({ progetto: p });
      }
      if (via === "/pdf") {                       // ricrea il PDF (per esempio dopo aver cambiato il nome di un agente)
        const p = await db.get("progetto:" + id);
        if (!p || p.stato !== "completato") return json({ errore: "La relazione non è ancora pronta." }, 400);
        const pdf = creaPDF(p, await organigramma(this.env), this.env.NOME);
        await db.put("pdf:" + id, pdf); p.pdf = true; await salvaProgetto(db, p, false);
        return json({ pdf });
      }
      return json({ errore: "Percorso sconosciuto." }, 404);
    });
  }
}

// ============================================================================================== CHAT ===
async function chat(env, corpo) {
  const testo = pulisci(corpo.messaggio, 3000).trim();
  if (!testo) return json({ errore: "Messaggio vuoto." }, 400);
  const az = await organigramma(env);
  let agente = corpo.agente ? agenteDi(az, corpo.agente) : null;
  let domanda = testo;

  const incarico = !agente && testo.match(INCARICO);
  if (incarico) {
    const r = await (await alRegista(env, "/progetti", { richiesta: incarico[1] })).json();
    if (r.errore) return json({ risposta: r.errore, motore: "azienda" });
    return json({ risposta: "Ricevuto. Convoco la riunione con i responsabili e le farò sapere se servono informazioni.", motore: "azienda", progetto: r.progetto.id });
  }
  const delega = !agente && testo.match(/^\s*(?:jarvis[,\s]+)?(?:chiedi|passa|domanda)\s+(?:a|al|alla|all')\s*([\wàèéìòù]+)[\s,:]+(.+)$/is);
  if (delega) {
    const trovato = az.agenti.find(a => norm(a.nome).trim() === norm(delega[1]).trim());
    if (trovato) { agente = trovato; domanda = delega[2]; }
  }
  if (!agente && APPUNTA.test(testo)) {
    const nota = testo.replace(APPUNTA, "").trim();
    if (!nota) return json({ risposta: "Cosa desidera che appunti?", motore: "memoria" });
    const note = await leggi(env, "appunti", []);
    note.push({ data: oraItalia().breve, testo: pulisci(nota, 1000) });
    try { await scrivi(env, "appunti", note.slice(-500)); } catch { return json({ risposta: "La memoria non è collegata: non posso salvare appunti.", motore: "memoria" }); }
    return json({ risposta: "Appuntato.", motore: "memoria" });
  }

  let sistema = personalita(env, agente);
  if (!agente && CERCA_NOTE.test(testo)) {
    sistema += "\n\nAppunti dell'utente trovati in memoria (rispondi solo con questi, senza inventare):\n" + ((await cercaAppunti(env, testo)) || "Nessun appunto corrispondente.");
  }
  if (!agente) {
    const attivo = (((await (await alRegista(env, "/progetti")).json()).progetti) || []).find(x => ATTIVI.includes(x.stato));
    if (attivo) sistema += `\n\nIncarico in corso nell'Azienda: "${attivo.titolo}" (stato: ${attivo.stato.replace("_", " ")}, domande aperte per il titolare: ${attivo.domande}).`;
  }
  const storia = (Array.isArray(corpo.storia) ? corpo.storia : []).slice(-MAX_STORIA)
    .filter(m => m && (m.role === "user" || m.role === "assistant") && m.content)
    .map(m => ({ role: m.role, content: pulisci(m.content, 2000) }));
  const risposta = await pensa(env, sistema, [...storia, { role: "user", content: domanda }]);
  if (!risposta) return json({ risposta: "In questo momento non riesco a raggiungere nessuno dei miei motori. Riprovi tra poco.", motore: "nessuno" });
  return json({ risposta: risposta.testo, motore: risposta.motore, agente: agente ? { id: agente.id, nome: agente.nome } : null });
}

// ===================================================================================== ORGANIGRAMMA ===
async function salvaAgente(env, corpo) {
  const az = await organigramma(env);
  const nome = pulisci(corpo.nome, 30).trim().replace(/\s+/g, " ");
  if (!nome) return json({ errore: "Serve un nome." }, 400);
  if (!/^[\wàèéìòù][\wàèéìòù' -]*$/i.test(nome)) return json({ errore: "Il nome può contenere solo lettere, numeri e spazi." }, 400);
  const esistente = corpo.id ? agenteDi(az, corpo.id) : null;
  const team = esistente ? esistente.team : String(corpo.team || "");
  if (!az.team.some(t => t.id === team)) return json({ errore: "Scelga un piano dell'Azienda." }, 400);
  if (az.agenti.some(a => norm(a.nome).trim() === norm(nome).trim() && a.id !== corpo.id)) return json({ errore: "Esiste già un agente con questo nome." }, 400);
  if (!esistente && az.agenti.filter(a => a.team === team).length >= 9) return json({ errore: "Questo piano è pieno (massimo 9 agenti)." }, 400);
  const agente = { id: esistente?.id || team + "-" + idNuovo(), nome, ruolo: pulisci(corpo.ruolo, 80).trim() || "agente", team,
    capo: esistente?.capo || false, istruzioni: pulisci(corpo.istruzioni, 4000).trim() || "Aiuta il titolare nel tuo campo." };
  if (esistente) az.agenti[az.agenti.indexOf(esistente)] = agente; else az.agenti.push(agente);
  await scrivi(env, "azienda", az);
  return json({ agente, azienda: az });
}
async function eliminaAgente(env, id) {
  const az = await organigramma(env), a = agenteDi(az, id);
  if (!a) return json({ errore: "Agente non trovato." }, 404);
  if (a.capo) return json({ errore: "Il capo di un team non si può eliminare: può cambiargli nome e istruzioni." }, 400);
  az.agenti = az.agenti.filter(x => x.id !== id);
  await scrivi(env, "azienda", az);
  return json({ azienda: az });
}

// ============================================================================================ PORTA ===
export default {
  async fetch(request, env) {
    const url = new URL(request.url), via = url.pathname;
    if (!via.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (via === "/api/config") return json({ nome: env.NOME || "", titolo: env.TITOLO || "signore", protetto: !!env.JARVIS_PASSWORD });
    if (!env.JARVIS_PASSWORD) return json({ errore: "Manca la password: aggiungi il segreto JARVIS_PASSWORD nelle impostazioni del Worker su Cloudflare." }, 503);
    if (!uguali(request.headers.get("x-jarvis-chiave") || "", env.JARVIS_PASSWORD)) {
      await new Promise(r => setTimeout(r, 600));    // rallenta chi prova a indovinare
      return json({ errore: "Password non valida." }, 401);
    }
    let corpo = {};
    if (request.method === "POST") { try { corpo = await request.json(); } catch { return json({ errore: "Richiesta non valida." }, 400); } }
    const id = String(corpo.id || url.searchParams.get("id") || "").replace(/[^a-z0-9-]/gi, "");

    try {
      if (via === "/api/stato") return json({ servizi: [
        { nome: "Groq", ok: !!env.GROQ_API_KEY }, { nome: "Gemini", ok: !!env.GEMINI_API_KEY }, { nome: "GitHub Models", ok: !!env.GITHUB_MODELS_TOKEN },
        { nome: "Cloudflare AI", ok: !!env.AI }, { nome: "Memoria", ok: !!env.MEMORIA }] });
      if (via === "/api/chat" && request.method === "POST") return chat(env, corpo);
      if (via === "/api/appunti") return json({ appunti: (await leggi(env, "appunti", [])).slice(-200) });

      if (via === "/api/azienda") return json(await organigramma(env));
      if (via === "/api/azienda/agente" && request.method === "POST") return salvaAgente(env, corpo);
      if (via === "/api/azienda/elimina" && request.method === "POST") return eliminaAgente(env, id);
      if (via === "/api/conoscenze") return json({ conoscenze: (await leggi(env, "conoscenze", [])).slice(-300) });

      if (via.startsWith("/api/progetti")) {
        const sotto = via.slice("/api/progetti".length) || "/progetti";
        return alRegista(env, sotto + (url.search || ""), request.method === "POST" ? { ...corpo, id } : null);
      }
    } catch (e) {
      console.log("Errore", via, e.message);
      return json({ errore: e.message || "Errore interno." }, 500);
    }
    return json({ errore: "Percorso sconosciuto." }, 404);
  },
};
