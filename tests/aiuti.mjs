// Cloudflare simulato per i test: KV, Durable Object «Regista» con archivio e sveglia che scatta davvero (accelerata),
// Gemini e Telegram finti. Nessuna rete: ogni chiamata esterna passa da qui.
import w, { Regista } from "../src/worker.js";

export function kvFinto() {
  return { m: new Map(), async get(k, t) { const v = this.m.get(k); return v == null ? null : t === "json" ? JSON.parse(v) : v; }, async put(k, v) { this.m.set(k, v); }, async delete(k) { this.m.delete(k); } };
}

export function ambiente({ env = {}, acceleratore = 50 } = {}) {
  const store = new Map(); let timer = null;
  const state = { storage: {
    get: async k => Array.isArray(k) ? new Map(k.filter(x => store.has(x)).map(x => [x, structuredClone(store.get(x))])) : structuredClone(store.get(k)),
    put: async (k, v) => { store.set(k, structuredClone(v)); }, delete: async k => store.delete(k),
    setAlarm: async t => { clearTimeout(timer); timer = setTimeout(() => obj.alarm().catch(e => console.log("ALLARME", e)), Math.max(0, t - Date.now()) / acceleratore); },
    getAlarm: async () => null, deleteAlarm: async () => clearTimeout(timer),
  } };
  const e = { JARVIS_PASSWORD: "p", NOME: "Michele", AI: { run: async () => { throw new Error("Cloudflare AI non usato nei test"); } }, MEMORIA: kvFinto(), ...env };
  const obj = new Regista(state, e);
  e.REGISTA = { idFromName: () => "azienda", get: () => ({ fetch: (u, i) => obj.fetch(new Request(u, i)) }) };
  const attese = [];
  const ctx = { waitUntil: p => attese.push(p), passThroughOnException() {} };
  const go = async (percorso, corpo, headers = {}) => {
    const r = await w.fetch(new Request("https://j.dev" + percorso, { method: corpo ? "POST" : "GET", headers: { "x-jarvis-chiave": "p", "content-type": "application/json", ...headers }, body: corpo ? JSON.stringify(corpo) : undefined }), e, ctx);
    const t = await r.text(); try { return { stato: r.status, ...JSON.parse(t) }; } catch { return { stato: r.status, testo: t }; }
  };
  const attendi = async (cond, ms = 15000) => {          // aspetta che un progetto qualsiasi soddisfi la condizione
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const p = [...store.entries()].filter(([k]) => k.startsWith("progetto:")).map(([, v]) => v).find(cond); if (p) return structuredClone(p); await new Promise(r => setTimeout(r, 40)); }
    throw new Error("Tempo scaduto in attesa del progetto");
  };
  const finisci = async () => { while (attese.length) await Promise.allSettled(attese.splice(0)); };
  return { env: e, store, go, attendi, finisci, ctx, ferma: () => clearTimeout(timer), regista: obj };
}

// Gemini finto: "risponde(testoDellaRichiesta)" restituisce un oggetto (diventa JSON) o una stringa. Telegram finto: registra i messaggi.
export function rete(risponde) {
  const telegram = [], gemini = []; let mid = 100;
  globalThis.fetch = async (url, o = {}) => {
    const u = String(url);
    if (u.includes("generativelanguage")) {
      const corpo = String(o.body || ""); gemini.push(corpo);
      const x = await risponde(corpo);
      if (x === null) return new Response("{}", { status: 503 });
      return Response.json({ candidates: [{ content: { parts: [{ text: typeof x === "string" ? x : JSON.stringify(x) }] } }] });
    }
    if (u.includes("api.telegram.org")) {
      const metodo = u.split("/").pop(); let dati = {};
      try { dati = o.body instanceof FormData ? Object.fromEntries(o.body) : JSON.parse(o.body || "{}"); } catch {}
      telegram.push({ metodo, ...dati });
      return Response.json({ ok: true, result: metodo === "sendMessage" || metodo === "sendDocument" ? { message_id: ++mid } : true });
    }
    return new Response("rete non disponibile nei test", { status: 599 });
  };
  return { telegram, gemini };
}
