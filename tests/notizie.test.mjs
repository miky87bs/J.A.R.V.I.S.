// Notizie IA del mattino con i post LinkedIn: preparazione, Telegram (ogni post da solo), riscrittura da pagina, chat e Telegram.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { ambiente, rete } from "./aiuti.mjs";
import { eOraDelleNotizie, NOTIZIE_BASE } from "../src/notizie.js";
import { registraWebhook } from "../src/collegamenti.js";

const { telegram } = rete(t => {
  if (t.includes("Cerca su Google e riassumi")) return "Il 4 dicembre 2026 è uscito un nuovo modello di IA open source per le aziende.";
  if (t.includes("Notizie IA del mattino")) return "📰 Notizie IA — oggi\n• Nuovo modello open source per le aziende [1]\n💡 In una frase: provatelo in sicurezza.";
  if (t.includes("ghostwriter") && t.includes("INDICAZIONE DEL TITOLARE")) return { titolo: "Open source, versione corta", testo: "Versione più corta del post. #IA" };
  if (t.includes("ghostwriter")) return { post: [{ titolo: "Open source in azienda", testo: "Un nuovo modello open source cambia le regole. Voi lo provereste? #IA #AIAct" }, { titolo: "Lezione per i manager", testo: "Tre cose da sapere prima di adottare un modello open source. #IA" }] };
  return "Risposta di Jarvis.";
});
const amb = ambiente({ env: { GEMINI_API_KEY: "g", TELEGRAM_BOT_TOKEN: "t" } });
after(() => amb.ferma());

test("orario: ogni mattina, una volta al giorno, weekend facoltativo", () => {
  const c = NOTIZIE_BASE();
  assert.ok(eOraDelleNotizie(c, { data: "2026-12-07", hhmm: "07:45", giorno: 1 }));
  assert.ok(!eOraDelleNotizie(c, { data: "2026-12-07", hhmm: "07:00", giorno: 1 }));
  assert.ok(!eOraDelleNotizie({ ...c, ultimo: "2026-12-07" }, { data: "2026-12-07", hhmm: "08:00", giorno: 1 }));
  assert.ok(!eOraDelleNotizie({ ...c, weekend: false }, { data: "2026-12-06", hhmm: "08:00", giorno: 0 }));
});

test("prepara notizie e post e li manda su Telegram, un post per messaggio", async () => {
  amb.store.set("telegram", { chatId: 42 });
  const r = await amb.go("/api/notizie/genera", {});
  assert.equal(r.stato, 200, JSON.stringify(r));
  assert.equal(r.notizia.post.length, 2);
  assert.ok(telegram.some(m => m.metodo === "sendMessage" && m.text.startsWith("📰")));
  assert.ok(telegram.some(m => m.metodo === "sendMessage" && m.text === r.notizia.post[0].testo), "il post va mandato da solo, pronto da copiare");
  const mappa = amb.store.get("tgmappa");
  assert.equal(Object.values(mappa).filter(v => v.post).length, 2);
});

test("riscrittura dalla pagina, dalla chat e rispondendo al post su Telegram", async () => {
  const { ultime } = await amb.go("/api/notizie"), n = ultime[0];
  let r = await amb.go("/api/notizie/riscrivi", { nid: n.id, pid: 1, istruzione: "più corto" });
  assert.equal(r.post.versione, 2); assert.match(r.post.testo, /più corta/);
  r = await amb.go("/api/notizie/riscrivi", { nid: n.id, pid: 1, istruzione: " " }); assert.equal(r.stato, 400);
  r = await amb.go("/api/chat", { messaggio: "post linkedin di oggi" });
  assert.match(r.risposta, /POST 1/); assert.match(r.risposta, /POST 2/);
  r = await amb.go("/api/chat", { messaggio: "riscrivi il post 2 più corto" });
  assert.match(r.risposta, /POST 2/);
  await registraWebhook(amb.env, "https://j.dev");
  const segreto = JSON.parse(amb.env.MEMORIA.m.get("tgWebhook")).segreto;
  const [mid] = Object.entries(amb.store.get("tgmappa")).find(([, v]) => v.post === 1);
  const prima = telegram.length;
  await amb.go("/telegram/webhook", { message: { message_id: 500, chat: { id: 42, type: "private" }, text: "più personale", reply_to_message: { message_id: Number(mid) } } }, { "x-telegram-bot-api-secret-token": segreto });
  await amb.finisci();
  const nuovi = telegram.slice(prima).filter(m => m.metodo === "sendMessage");
  assert.ok(nuovi.some(m => m.text === "Versione più corta del post. #IA"), "la nuova versione arriva da sola, da copiare");
  assert.ok(nuovi.some(m => m.text.startsWith("✍️ Ecco la nuova versione")));
});

test("impostazioni salvate", async () => {
  const r = await amb.go("/api/notizie/conf", { attivo: true, ora: "08:15", weekend: false, linkedin: true, stile: "diretto, niente emoji" });
  assert.equal(r.conf.ora, "08:15"); assert.equal(r.conf.weekend, false); assert.equal(r.conf.stile, "diretto, niente emoji");
});
