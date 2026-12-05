import { test } from "node:test";
import assert from "node:assert/strict";
import { pulisciPeriodica, scadenzePeriodiche, previsione, dopo, RE_PERIODICHE } from "../src/periodiche.js";
import { FINANZE_VUOTE, aggiungiMovimenti, riepilogo } from "../src/vita.js";

let n = 0; const id = () => "x" + (++n);

test("il 31 diventa l'ultimo giorno dei mesi corti", () => {
  const r = { frequenza: "mensile", giorno: 31 };
  assert.equal(dopo(r, "2027-01-31"), "2027-02-28");
  assert.equal(dopo(r, "2027-02-28"), "2027-03-31");
  assert.equal(dopo({ frequenza: "bimestrale", giorno: 10 }, "2026-12-10"), "2027-02-10");
  assert.equal(dopo({ frequenza: "settimanale", giorno: 1 }, "2026-12-28"), "2027-01-04");
});

test("prima scadenza, registrazione automatica e voce variabile", () => {
  const f = FINANZE_VUOTE();
  const affitto = pulisciPeriodica({ tipo: "uscita", importo: 650, descrizione: "Affitto", giorno: 5, dal: "2026-12-01" }, id).periodica;
  const stipendio = pulisciPeriodica({ tipo: "entrata", importo: "1.800", descrizione: "Stipendio", categoria: "Stipendio", giorno: 27, dal: "2026-12-01" }, id).periodica;
  const luce = pulisciPeriodica({ tipo: "uscita", variabile: true, importo: 90, descrizione: "Bolletta luce", frequenza: "bimestrale", giorno: 3, dal: "2026-12-01" }, id).periodica;
  assert.equal(affitto.prossima, "2026-12-05"); assert.equal(affitto.categoria, "Casa"); assert.equal(stipendio.importo, 1800); assert.equal(luce.categoria, "Bollette");
  f.periodiche.push(affitto, stipendio, luce);

  let s = scadenzePeriodiche(f, "2026-12-02");
  assert.equal(s.movimenti.length, 0);
  assert.equal(s.avvisi.length, 1); assert.match(s.avvisi[0], /Bolletta luce/);           // preavviso del giorno prima (variabile)

  s = scadenzePeriodiche(f, "2026-12-05");                                                    // la luce del 3 e l'affitto del 5
  assert.deepEqual(s.movimenti.map(m => m.descrizione), ["Affitto"]);
  assert.ok(s.avvisi.some(a => /Oggi c'è «Bolletta luce»/.test(a)));
  aggiungiMovimenti(f, s.movimenti, id);
  assert.equal(f.movimenti[0].periodica, affitto.id); assert.equal(f.movimenti[0].data, "2026-12-05");
  assert.equal(affitto.prossima, "2027-01-05"); assert.equal(luce.prossima, "2027-02-03");
  assert.equal(scadenzePeriodiche(f, "2026-12-05").movimenti.length, 0);                    // non registra due volte
});

test("previsione di fine mese e media mensile", () => {
  const f = FINANZE_VUOTE();
  const r = x => pulisciPeriodica({ ...x, dal: "2026-12-01" }, id).periodica;
  f.periodiche.push(r({ tipo: "entrata", importo: 1800, descrizione: "Stipendio", giorno: 27 }), r({ tipo: "uscita", importo: 650, descrizione: "Affitto", giorno: 5 }),
    r({ tipo: "uscita", importo: 120, descrizione: "Assicurazione auto", frequenza: "annuale", giorno: 15 }));
  aggiungiMovimenti(f, scadenzePeriodiche(f, "2026-12-06").movimenti, id);
  const p = previsione(f, riepilogo(f, "2026-12"));
  assert.equal(p.entrateInArrivo, 1800); assert.equal(p.uscitePreviste, 120);
  assert.equal(p.saldoPrevisto, -650 + 1800 - 120);
  assert.equal(p.fisseMensili.uscite, 660); assert.equal(p.fisseMensili.margine, 1140);
});

test("la fine chiude la voce", () => {
  const f = FINANZE_VUOTE();
  const rata = pulisciPeriodica({ tipo: "uscita", importo: 200, descrizione: "Rata telefono", giorno: 10, dal: "2026-12-10", fine: "2027-01-31" }, id).periodica;
  f.periodiche.push(rata);
  assert.equal(scadenzePeriodiche(f, "2027-03-01").movimenti.length, 2);
  assert.equal(rata.attiva, false);
});

test("riconosce le frasi in chat", () => {
  const agg = t => RE_PERIODICHE.aggiungi.test(t) && RE_PERIODICHE.soldi.test(t);
  assert.ok(agg("stipendio di 1800 euro il 27 di ogni mese"));
  assert.ok(agg("bolletta della luce ogni due mesi, importo variabile"));
  assert.ok(!agg("ho speso 20 euro di pranzo"));
  assert.ok(RE_PERIODICHE.elenco.test("quali sono le mie spese fisse?"));
  assert.ok(RE_PERIODICHE.togli.test("togli l'abbonamento Netflix"));
});
