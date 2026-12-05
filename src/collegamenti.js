// I collegamenti di Jarvis con il mondo esterno: ricerca su internet, Google (Gmail e Calendar), casa (Shelly), Telegram.
// Ogni collegamento si attiva aggiungendo i suoi segreti su Cloudflare; se mancano, Jarvis lo dice invece di inventare.

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/";

export const stato = env => ({
  ricerca: !!(env.GEMINI_API_KEY || env.TAVILY_API_KEY),
  tavily: !!env.TAVILY_API_KEY,
  google: !!(env.GOOGLE_SCRIPT_URL && env.GOOGLE_SCRIPT_TOKEN),
  shelly: !!(env.SHELLY_SERVER && env.SHELLY_KEY),
  telegram: !!env.TELEGRAM_BOT_TOKEN,
});

// ------------------------------------------------------------------------------------- ricerca web ---
async function conGemini(env, domanda) {
  if (!env.GEMINI_API_KEY) return null;
  for (const modello of ["gemini-flash-latest", "gemini-flash-lite-latest"]) {
    try {
      const r = await fetch(GEMINI_URL + modello + ":generateContent", {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ parts: [{ text: "Cerca su Google e riassumi in italiano, in modo fattuale e con le date, le informazioni aggiornate su: " + domanda +
            "\nRiporta solo ciò che trovi nelle fonti; se le fonti non bastano, dillo." }] }],
          tools: [{ google_search: {} }],
        }),
      });
      if (!r.ok) { console.log("Ricerca Gemini", modello, r.status); continue; }
      const d = await r.json(), c = d.candidates?.[0];
      const testo = (c?.content?.parts || []).map(p => p.text || "").join("").trim();
      const fonti = (c?.groundingMetadata?.groundingChunks || []).map(g => g.web).filter(w => w?.uri)
        .map(w => ({ titolo: String(w.title || w.uri).slice(0, 120), url: w.uri })).slice(0, 6);
      if (testo) return { testo: testo.slice(0, 4000), fonti, motore: "Google (Gemini)" };
    } catch (e) { console.log("Ricerca Gemini errore", e.message); }
  }
  return null;
}

async function conTavily(env, domanda) {
  if (!env.TAVILY_API_KEY) return null;
  try {
    const r = await fetch("https://api.tavily.com/search", {
      method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + env.TAVILY_API_KEY },
      body: JSON.stringify({ query: domanda.slice(0, 380), max_results: 5, include_answer: true, search_depth: "basic" }),
    });
    if (!r.ok) { console.log("Tavily", r.status); return null; }
    const d = await r.json();
    const risultati = (d.results || []).slice(0, 5);
    const testo = [d.answer, ...risultati.map(x => `- ${x.title}: ${String(x.content || "").slice(0, 500)}`)].filter(Boolean).join("\n");
    if (!testo) return null;
    return { testo: testo.slice(0, 4000), fonti: risultati.filter(x => /^https:\/\//.test(x.url || "")).map(x => ({ titolo: String(x.title || x.url).slice(0, 120), url: x.url })), motore: "Tavily" };
  } catch (e) { console.log("Tavily errore", e.message); return null; }
}

export async function cercaWeb(env, domanda) {
  domanda = String(domanda || "").trim().slice(0, 500);
  if (!domanda) return null;
  return (await conGemini(env, domanda)) || (await conTavily(env, domanda));
}

// ----------------------------------------------------------------------------- Google (Apps Script) ---
// Lo script gratuito sul tuo account Google (file google/Codice.gs) legge la posta e il calendario per Jarvis.
// Posta e calendario: lettura, eventi confermati e BOZZE di email (mai inviate). Nessuna azione di invio o cancellazione esiste o può partire da qui.
const AZIONI_GOOGLE = ["prova", "posta", "eventi", "crea_evento", "bozza", "allegati"];
export async function google(env, azione, parametri = {}) {
  if (!AZIONI_GOOGLE.includes(azione)) return { errore: "Azione non consentita su Google." };
  if (!env.GOOGLE_SCRIPT_URL || !env.GOOGLE_SCRIPT_TOKEN) return { errore: "Google non è collegato." };
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(env.GOOGLE_SCRIPT_URL)) return { errore: "L'indirizzo dello script Google non è valido." };
  const q = new URLSearchParams({ token: env.GOOGLE_SCRIPT_TOKEN, azione });
  for (const [k, v] of Object.entries(parametri)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  try {
    const r = azione === "bozza"                                   // testo lungo: va nel corpo della richiesta
      ? await fetch(env.GOOGLE_SCRIPT_URL, { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify(Object.fromEntries(q)), redirect: "follow" })
      : await fetch(env.GOOGLE_SCRIPT_URL + "?" + q.toString(), { redirect: "follow" });
    const testo = await r.text();
    let d; try { d = JSON.parse(testo); } catch { d = { errore: "Lo script Google non ha risposto correttamente (controlla che sia distribuito come applicazione web)." }; }
    if (d.errore) globalThis.__registra?.(env, "Google", d.errore + " (" + azione + ")");
    return d;
  } catch (e) { globalThis.__registra?.(env, "Google", "non risponde: " + e.message); return { errore: "Google non risponde: " + e.message }; }
}

// --------------------------------------------------------------------------------------- casa: Shelly ---
// I dispositivi li elenchi tu nella pagina Collegamenti (nome, id dell'app Shelly, canale, tipo).
export async function shelly(env, dispositivo, azione, valore) {
  if (!env.SHELLY_SERVER || !env.SHELLY_KEY) return { errore: "Shelly non è collegato." };
  const server = String(env.SHELLY_SERVER).replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!/^[\w.-]+\.shelly\.cloud(:\d+)?$/.test(server)) return { errore: "L'indirizzo del server Shelly non è valido." };
  const corpo = new URLSearchParams({ id: dispositivo.id, auth_key: env.SHELLY_KEY });
  let percorso;
  if (azione === "stato") percorso = "/device/status";
  else if (dispositivo.tipo === "tapparella") {
    percorso = "/device/relay/roller/control";
    if (azione === "posizione") corpo.set("pos", String(Math.max(0, Math.min(100, Math.round(Number(valore) || 0)))));
    else corpo.set("direction", azione === "accendi" || azione === "apri" ? "open" : azione === "ferma" ? "stop" : "close");
  } else {
    percorso = dispositivo.tipo === "luce rgbw" ? "/device/light/control" : "/device/relay/control";
    corpo.set("channel", String(dispositivo.canale || 0));
    corpo.set("turn", azione === "accendi" || azione === "apri" ? "on" : "off");
  }
  try {
    const r = await fetch("https://" + server + percorso, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: corpo.toString() });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.isok === false) return { errore: "Shelly ha rifiutato il comando" + (d.errors ? ": " + JSON.stringify(d.errors).slice(0, 200) : ".") };
    return { ok: true, dati: d.data || null };
  } catch (e) { return { errore: "Shelly non risponde: " + e.message }; }
}

// ------------------------------------------------------------------------------------------ Telegram ---
export async function tg(env, metodo, corpo) {
  if (!env.TELEGRAM_BOT_TOKEN) return null;
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${metodo}`, corpo instanceof FormData
      ? { method: "POST", body: corpo } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo || {}) });
    const d = await r.json().catch(() => ({}));
    if (!d.ok) { console.log("Telegram", metodo, JSON.stringify(d).slice(0, 200)); globalThis.__registra?.(env, "Telegram", (d.description || "errore") + " (" + metodo + ")"); }
    return d.ok ? d.result : null;
  } catch (e) { console.log("Telegram errore", e.message); return null; }
}

// Firma che Telegram rimanda a ogni messaggio (così nessun altro può fingersi Telegram).
// È casuale e salvata in memoria (KV «tgWebhook»): non dipende dalla password, quindi cambiarla non rompe Telegram.
// È legata all'impronta del token del bot: se cambia il token, la firma vecchia non vale più e viene rifatta.
const esa = b => [...b].map(x => x.toString(16).padStart(2, "0")).join("");
async function impronta(env) { return esa(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("tg|" + env.TELEGRAM_BOT_TOKEN)))).slice(0, 16); }
export async function segretoTelegram(env) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.MEMORIA) return null;
  const s = await env.MEMORIA.get("tgWebhook", "json").catch(() => null);
  return s?.segreto && s.token === await impronta(env) ? s.segreto : null;
}
export async function registraWebhook(env, origine, azzera = false) {   // (ri)collega il bot a Jarvis con una firma nuova
  const segreto = esa(crypto.getRandomValues(new Uint8Array(24)));
  const ok = await tg(env, "setWebhook", { url: origine + "/telegram/webhook", secret_token: segreto, allowed_updates: ["message", "callback_query"], drop_pending_updates: azzera });
  if (ok) await env.MEMORIA.put("tgWebhook", JSON.stringify({ segreto, token: await impronta(env), quando: Date.now() }));
  return !!ok;
}

export async function trascrivi(env, audio, mime = "audio/ogg") {   // vocali di Telegram → testo, con Gemini
  if (!env.GEMINI_API_KEY) return null;
  let bin = ""; const b = new Uint8Array(audio);
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  for (const modello of ["gemini-flash-lite-latest", "gemini-flash-latest"]) {
    try {
      const r = await fetch(GEMINI_URL + modello + ":generateContent", {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({ contents: [{ parts: [{ inline_data: { mime_type: mime, data: btoa(bin) } },
          { text: "Trascrivi esattamente questo messaggio vocale in italiano. Rispondi solo con la trascrizione." }] }] }),
      });
      if (!r.ok) continue;
      const t = ((await r.json()).candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim();
      if (t) return t;
    } catch (e) { console.log("Trascrizione", e.message); }
  }
  return null;
}
