// Un incarico completo con IA simulata: domande iniziali, lavoro, relazione con controllo di copertura, PDF,
// giudizio che diventa lezione, approfondimento, allegati e avvisi Telegram.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { ambiente, rete } from "./aiuti.mjs";
import { registraWebhook } from "../src/collegamenti.js";

const passi = [];
let relazioni = 0, controlli = 0;
const { telegram, gemini } = rete(t => {
  if (t.includes("archivista di Jarvis")) { passi.push("lettura allegato");
    return { titolo: "Preventivo palestra", riassunto: "Abbonamento FitGym 49 euro al mese.", scadenze: [], testo: "PREVENTIVO FitGym: abbonamento open 49 euro al mese, corsi inclusi." }; }
  if (t.includes("agisci come CEO")) { passi.push("convocazione");
    return { titolo: "Programma di allenamento", apertura: "Signori, nuovo incarico.", compiti: [{ agente: "life-trainer", compito: "Prepara un programma di 4 settimane" }],
      domande_iniziali: ["Quanti giorni a settimana può allenarsi? (es. 3 giorni da 45 minuti)"], mancano: [] }; }
  if (t.includes("IL TUO COMPITO")) { passi.push("lavoro" + (t.includes("PREVENTIVO FitGym") ? " [allegato]" : "") + (t.includes("Non gli è piaciuto") ? " [lezione]" : ""));
    return { esito: "fatto", risultato: "Lunedì panca 3x10 a 40 kg, mercoledì squat 3x10, venerdì stacchi 3x8. Palestra FitGym a 49 euro al mese.", sintesi: "Programma pronto." }; }
  if (t.includes("controllo qualità di Jarvis")) { controlli++; passi.push("controllo " + controlli);
    return controlli === 1 ? { parti: [{ parte: "programma settimanale", coperta: true }, { parte: "costo della palestra", coperta: false }] }
      : { parti: [{ parte: "programma settimanale", coperta: true }, { parte: "costo della palestra", coperta: true }] }; }
  if (t.includes("relazione per il titolare")) { relazioni++; passi.push("relazione " + relazioni + (t.includes("non risponde a queste parti") ? " [riscrittura]" : ""));
    return relazioni === 1 ? { titolo: "Programma", risposta: "Si alleni lunedì, mercoledì e venerdì.", sintesi: "Programma di 4 settimane.", prossimi_passi: ["Inizi lunedì"], chiusura: "Fine." }
      : { titolo: "Programma di allenamento", risposta: "Si alleni lunedì, mercoledì e venerdì:\n- A: panca 3x10 a 40 kg\n- Palestra FitGym: 49 euro al mese", sintesi: "Programma di 4 settimane, 3 sedute.", prossimi_passi: ["Iscriversi a FitGym entro venerdì"], chiusura: "Ottimo lavoro." }; }
  if (t.includes("domanda di approfondimento")) { passi.push("approfondimento"); return { risposta: "Con 4 sedute aggiunga il giovedì: trazioni 4x6 e addominali." }; }
  return {};
});

const amb = ambiente({ env: { GEMINI_API_KEY: "g", TELEGRAM_BOT_TOKEN: "t" } });
after(() => amb.ferma());
let id;

test("incarico con allegato: domande iniziali, poi lavoro con il documento", async () => {
  amb.store.set("telegram", { chatId: 42 });
  const r = await amb.go("/api/progetti", { richiesta: "Preparami un programma di allenamento e dimmi quanto costa la palestra", allegati: [{ nome: "preventivo.pdf", tipo: "application/pdf", dati: btoa("%PDF-1.4 finto") }] });
  assert.equal(r.stato, 200, JSON.stringify(r)); id = r.progetto.id;
  assert.equal(r.progetto.allegati.length, 1); assert.match(r.progetto.allegati[0].testo, /FitGym/);
  const p = await amb.attendi(p => p.stato === "attesa_risposte");
  assert.equal(p.domande.length, 1);
  await amb.go("/api/progetti/risposta?id=" + id, { id, domanda: p.domande[0].id, risposta: "3 giorni da 45 minuti" });
});

test("relazione: il controllo trova una parte scoperta e Jarvis la riscrive", async () => {
  const p = await amb.attendi(p => p.stato === "completato");
  assert.deepEqual(passi.slice(0, 7), ["lettura allegato", "convocazione", "lavoro [allegato]", "relazione 1", "controllo 1", "relazione 2 [riscrittura]", "controllo 2"]);
  assert.match(p.relazione.risposta, /49 euro/);
  assert.ok(p.relazione.copertura.every(x => x.coperta));
  assert.ok(p.pdf);
  const pdf = atob(amb.store.get("pdf:" + id));
  const i = s => pdf.indexOf(s);
  assert.ok(i("Richiesta del titolare") < i("Allegati: preventivo.pdf") && i("Allegati") < i("Risposta alla sua domanda") && i("Risposta alla sua domanda") < i("Controllo di Jarvis") && i("Controllo di Jarvis") < i("Squadra"));
  assert.ok(i("copre tutte le 2 parti") > 0);
});

test("Telegram: la relazione arriva con i tasti 👍/👎 e il PDF", async () => {
  await new Promise(r => setTimeout(r, 300));
  const avviso = telegram.find(m => m.metodo === "sendMessage" && String(m.text).includes("relazione"));
  assert.ok(avviso, "manca l'avviso della relazione");
  assert.match(avviso.text, /49 euro/);
  assert.deepEqual(avviso.reply_markup.inline_keyboard[0].map(b => b.callback_data), [`v:${id}:1`, `v:${id}:0`]);
  assert.ok(telegram.some(m => m.metodo === "sendDocument"));
});

test("giudizio con nota: diventa una lezione che l'agente legge nel lavoro successivo", async () => {
  const r = await amb.go("/api/progetti/voto", { id, voto: -1, nota: "Troppo generico sui carichi: voglio i chili per ogni esercizio" });
  assert.equal(r.progetto.voto.valore, -1);
  const l = await amb.go("/api/lezioni");
  assert.equal(l.lezioni.length, 1); assert.deepEqual(l.lezioni[0].agenti.includes("life-trainer"), true);
  const indice = await amb.go("/api/progetti"); assert.equal(indice.progetti[0].voto, -1);
});

test("approfondimento: risposta salvata nel progetto e aggiunta al PDF", async () => {
  const r = await amb.go("/api/progetti/approfondisci", { id, domanda: "E se volessi allenarmi 4 giorni?" });
  assert.equal(r.stato, 200, JSON.stringify(r));
  assert.match(r.approfondimento.risposta, /giovedì/);
  const pdf = atob(amb.store.get("pdf:" + id));
  assert.ok(pdf.includes("Approfondimento: E se volessi allenarmi 4 giorni?"));
  const vuota = await amb.go("/api/progetti/approfondisci", { id, domanda: " " }); assert.equal(vuota.stato, 400);
});

test("Telegram: tasto 👎, nota in risposta e domanda di approfondimento in risposta alla relazione", async () => {
  await registraWebhook(amb.env, "https://j.dev");
  const segreto = JSON.parse(amb.env.MEMORIA.m.get("tgWebhook")).segreto;
  const manda = async update => { await amb.go("/telegram/webhook", update, { "x-telegram-bot-api-secret-token": segreto }); await amb.finisci(); };
  const prima = telegram.length;
  await manda({ callback_query: { id: "c1", data: `v:${id}:0`, message: { message_id: 999, chat: { id: 42 } } } });
  const chiede = telegram.slice(prima).find(m => m.metodo === "sendMessage");
  assert.match(chiede.text, /cosa non andava/);
  // la mappa dei messaggi collega la risposta alla nota
  const mappa = amb.store.get("tgmappa");
  const [midNota] = Object.entries(mappa).find(([, v]) => v.nota) || [];
  await manda({ message: { message_id: 1000, chat: { id: 42, type: "private" }, text: "Mancano i tempi di recupero", reply_to_message: { message_id: Number(midNota) } } });
  const l = await amb.go("/api/lezioni"); assert.equal(l.lezioni[0].testo, "Mancano i tempi di recupero");
  const [midRel] = Object.entries(amb.store.get("tgmappa")).find(([, v]) => v.relazione) || [];
  assert.ok(midRel, "la relazione non è nella mappa dei messaggi");
  await manda({ message: { message_id: 1001, chat: { id: 42, type: "private" }, text: "E con 4 giorni?", reply_to_message: { message_id: Number(midRel) } } });
  assert.ok(telegram.some(m => m.metodo === "sendMessage" && String(m.text).startsWith("🔎")));
  assert.equal(amb.store.get("progetto:" + id).approfondimenti.length, 2);
});

test("la lezione arriva al lavoro di un nuovo incarico", async () => {
  const r = await amb.go("/api/progetti", { richiesta: "Programma per la prossima settimana" });
  assert.equal(r.stato, 200, JSON.stringify(r));
  // la domanda iniziale è già stata risposta nel primo incarico: Jarvis non la ripete e la squadra parte subito
  const p = await amb.attendi(x => x.id === r.progetto.id && x.stato === "completato");
  assert.equal(p.domande.length, 0);
  assert.ok(passi.includes("lavoro [lezione]"), passi.join(" → "));
  assert.ok(gemini.length > 0);
});
