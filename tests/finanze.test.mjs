// Entrate e uscite periodiche dalla pagina, dalla chat e dal controllo del mattino; garanzie e contesto per i team.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { ambiente, rete } from "./aiuti.mjs";
import { adesso } from "../src/agenda.js";

const oggi = adesso().data;
rete(t => {
  if (t.includes("PERIODICHE che il titolare vuole registrare")) {
    if (t.includes("affitto")) return { periodiche: [{ tipo: "uscita", importo: 650, descrizione: "Affitto", categoria: "Casa", frequenza: "mensile", giorno: 5 }] };
    if (t.includes("luce")) return { periodiche: [{ tipo: "uscita", importo: null, variabile: true, descrizione: "Bolletta luce", frequenza: "bimestrale", giorno: 3 }] };
    return { periodiche: [] };
  }
  return "Risposta di Jarvis.";
});
const amb = ambiente({ env: { GEMINI_API_KEY: "g" } });
after(() => amb.ferma());

test("dalla pagina: aggiungo, modifico, sospendo ed elimino una voce", async () => {
  let r = await amb.go("/api/finanze/periodica", { periodica: { tipo: "entrata", descrizione: "Stipendio", importo: 1800, categoria: "Stipendio", giorno: 27 } });
  assert.equal(r.stato, 200, JSON.stringify(r));
  const id = r.periodica.id;
  assert.ok(r.periodica.prossima >= oggi);
  r = await amb.go("/api/finanze/periodica", { pid: id, periodica: { ...r.periodica, importo: 1850 } });
  assert.equal(r.periodica.importo, 1850); assert.equal(r.periodica.id, id);
  r = await amb.go("/api/finanze/periodica", { pid: id, attiva: false }); assert.equal(r.periodica.attiva, false);
  const f = await amb.go("/api/finanze");
  assert.equal(f.periodiche.length, 1); assert.ok(f.previsione); assert.equal(f.previsione.fisseMensili.entrate, 0);   // sospesa: non conta
  r = await amb.go("/api/finanze/periodica", { pid: id, elimina: true }); assert.equal(r.eliminata.id, id);
  r = await amb.go("/api/finanze/periodica", { periodica: { descrizione: "", importo: 5 } }); assert.equal(r.stato, 400);
});

test("una voce con scadenza oggi viene registrata subito tra i movimenti", async () => {
  const r = await amb.go("/api/finanze/periodica", { periodica: { tipo: "uscita", descrizione: "Netflix", importo: 12.99, dal: oggi } });
  assert.equal(r.registrati.length, 1);
  const f = await amb.go("/api/finanze");
  assert.ok(f.movimenti.some(m => m.fonte === "periodica" && m.descrizione === "Netflix"));
  assert.equal(f.periodiche.find(x => x.descrizione === "Netflix").categoria, "Abbonamenti");
});

test("dalla chat: aggiungo a parole, elenco e tolgo", async () => {
  let r = await amb.go("/api/chat", { messaggio: "affitto 650 euro ogni mese il 5" });
  assert.match(r.risposta, /Affitto/); assert.match(r.risposta, /650/);
  r = await amb.go("/api/finanze/periodica-testo", { testo: "bolletta della luce ogni due mesi, importo variabile" });
  assert.equal(r.periodiche[0].variabile, true);
  r = await amb.go("/api/chat", { messaggio: "quali sono le mie spese fisse?" });
  assert.match(r.risposta, /Affitto/); assert.match(r.risposta, /saldo previsto/);
  r = await amb.go("/api/chat", { messaggio: "togli l'abbonamento Netflix" });
  assert.match(r.risposta, /Tolta la voce periodica «Netflix»/);
  const f = await amb.go("/api/finanze");
  assert.ok(!f.periodiche.some(x => x.descrizione === "Netflix"));
});

test("il controllo del mattino registra le scadenze arrivate una sola volta", async () => {
  const f = amb.store.get("finanze");
  f.periodiche.push({ id: "p-test", tipo: "uscita", importo: 30, variabile: false, descrizione: "Palestra", categoria: "Sport", frequenza: "mensile", giorno: Number(oggi.slice(8)), prossima: oggi, fine: null, attiva: true, creato: Date.now() });
  f.ultimePeriodiche = ""; amb.store.set("finanze", f);
  await amb.regista.tick(); await amb.regista.tick();
  const dopo = amb.store.get("finanze"), registrate = dopo.movimenti.filter(m => m.periodica === "p-test");
  if (Number(adesso().hhmm.slice(0, 2)) >= 7) { assert.equal(registrate.length, 1); assert.ok(dopo.periodiche.find(x => x.id === "p-test").prossima > oggi); }
  else assert.equal(registrate.length, 0);                               // prima delle 7 il controllo aspetta
});

test("il Team Pratiche vede le garanzie dagli scontrini", async () => {
  const f = amb.store.get("finanze");
  f.movimenti.push({ id: "m-tv", data: oggi, importo: 899, tipo: "uscita", categoria: "Tecnologia", descrizione: "TV OLED", fonte: "scontrino", creato: Date.now() });
  amb.store.set("finanze", f);
  const c = await (await amb.regista.fetch(new Request("https://regista/contesto?con=pratiche-x1&q=" + encodeURIComponent("quando scade la garanzia della tv?")))).json();
  assert.match(c.vita, /GARANZIE DAGLI SCONTRINI/); assert.match(c.vita, /TV OLED/);
  const anno = String(Number(oggi.slice(0, 4)) + 2);
  assert.ok(c.vita.includes("garanzia fino al " + anno + oggi.slice(4)));
  const fin = await (await amb.regista.fetch(new Request("https://regista/contesto?con=finanza-x2&q=budget"))).json();
  assert.match(fin.vita, /Entrate e uscite periodiche/);
});
