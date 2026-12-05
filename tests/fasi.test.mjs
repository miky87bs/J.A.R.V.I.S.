// Lavoro a fasi con il Team Tribunale: difesa e accusa insieme, poi la giuria, poi il verdetto del giudice (senza revisione doppia).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { ambiente, rete } from "./aiuti.mjs";

const ordine = [];
rete(t => {
  if (t.includes("agisci come CEO")) {
    const id = nome => (t.match(new RegExp(`id \\\\"(tribunale-[a-z0-9]+)\\\\": ${nome}`)) || [])[1];
    return { titolo: "Processo alla settimana corta", apertura: "Si apra il processo.", domande_iniziali: [], mancano: [], compiti: [
      { agente: id("Ottavio"), compito: "Emetti il verdetto", fase: 3 }, { agente: id("Ruggero"), compito: "La giuria delibera", fase: 2 },
      { agente: id("Leone"), compito: "Difendi l'idea", fase: 1 }, { agente: id("Vera"), compito: "Accusa l'idea", fase: 1 }] };
  }
  if (t.includes("IL TUO COMPITO")) {
    const chi = (t.match(/Sei (Ottavio|Ruggero|Leone|Vera)/) || [])[1];
    ordine.push(chi + (chi === "Ruggero" && t.includes("ARRINGA") && t.includes("REQUISITORIA") ? " [ha letto difesa e accusa]" : "") + (chi === "Ottavio" && t.includes("VOTO 5 a 2") ? " [ha letto la giuria]" : ""));
    const testo = { Leone: "ARRINGA: la settimana corta aumenta la produttività.", Vera: "REQUISITORIA: costi e turni scoperti.", Ruggero: "VOTO 5 a 2 per accogliere.", Ottavio: "DISPOSITIVO: ACCOLTA CON CONDIZIONI (5 a 2)." }[chi];
    return { esito: "fatto", risultato: testo, sintesi: testo };
  }
  if (t.includes("LAVORO DELLA TUA SQUADRA")) { ordine.push("revisione"); return { revisione: "Rivisto.", sintesi: "Rivisto." }; }
  if (t.includes("controllo qualità di Jarvis")) return { parti: [{ parte: "verdetto", coperta: true }] };
  if (t.includes("relazione per il titolare")) return { titolo: "Sentenza", risposta: "ACCOLTA CON CONDIZIONI, 5 a 2.", sintesi: "La corte accoglie.", prossimi_passi: ["Prova di 3 mesi"], chiusura: "L'udienza è tolta." };
  return {};
});
const amb = ambiente({ env: { GEMINI_API_KEY: "g" } });
after(() => amb.ferma());

test("il team proposto si approva e il processo segue le fasi", async () => {
  await amb.regista.tick();
  const prop = (await amb.go("/api/azienda/proposte")).proposte.find(p => p.team?.id === "tribunale");
  assert.ok(prop, "proposta del Team Tribunale assente");
  const d = await amb.go("/api/azienda/decidi", { pid: prop.id, approva: true });
  assert.equal(d.stato, 200, JSON.stringify(d));
  const r = await amb.go("/api/progetti", { richiesta: "Processate la mia idea di proporre in azienda la settimana corta di 4 giorni" });
  assert.equal(r.stato, 200, JSON.stringify(r));
  const p = await amb.attendi(x => x.id === r.progetto.id && x.stato === "completato");
  assert.deepEqual(ordine.slice(0, 2).sort(), ["Leone", "Vera"]);
  assert.equal(ordine[2], "Ruggero [ha letto difesa e accusa]");
  assert.equal(ordine[3], "Ottavio [ha letto la giuria]");
  assert.ok(!ordine.includes("revisione"), "il giudice ha già chiuso: niente revisione doppia");
  assert.match(p.relazione.risposta, /ACCOLTA CON CONDIZIONI/);
});
