// I team preparati sono coerenti: nomi unici, un capo per team, regole e istruzioni presenti, id compatibili con il contesto dei dati.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PROPOSTE_PRONTE } from "../src/proposte-pronte.js";
import { TEAM, AGENTI } from "../src/azienda.js";
import { puntiAperti as puntiApertiPerTest } from "../src/qualita.js";

test("team preparati validi e senza doppioni", () => {
  const nomi = [...AGENTI.map(a => a.nome)], semi = new Set(), team = new Set(TEAM.map(t => t.id));
  for (const p of PROPOSTE_PRONTE) {
    assert.ok(p.seme && !semi.has(p.seme), "seme doppio " + p.seme); semi.add(p.seme);
    assert.ok(!team.has(p.team.id), "team doppio " + p.team.id); team.add(p.team.id);
    assert.ok(p.motivo && p.richiesta && p.team.nome && p.team.descrizione);
    assert.equal(p.agenti.filter(a => a.capo).length, 1, "un solo capo in " + p.team.id);
    for (const a of p.agenti) {
      assert.ok(!nomi.includes(a.nome), "nome già usato: " + a.nome); nomi.push(a.nome);
      assert.ok(a.istruzioni.length > 300 && /REGOLE DEL TEAM/.test(a.istruzioni), "istruzioni incomplete: " + a.nome);
    }
  }
  for (const id of ["immagine", "salute", "acquisti", "garage", "formazione", "sicurezza", "tribunale", "mercato", "finanza", "pratiche", "domotica", "tempo", "casa", "scommesse", "feste", "stile", "ia"]) assert.ok(team.has(id), "manca il team " + id);
});

test("le consegne con punti aperti vengono riconosciute", () => {
  assert.ok(puntiApertiPerTest("Il budget è da definire con il titolare."));
  assert.ok(puntiApertiPerTest("Ci faccia sapere le date."));
  assert.equal(puntiApertiPerTest("Programma completo: lunedì panca 3x10 a 40 kg. Ipotesi: carichi al 60%."), null);
});
