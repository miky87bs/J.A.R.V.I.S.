// Rassegna IA settimanale del Team IA: novità normative e scadenze sull'intelligenza artificiale, SOLO da fonti pubbliche.
// Non usa e non chiede dati aziendali: Jarvis non è nel Registro aziendale dei sistemi di IA (procedura n. 12, par. 3.g e 4.6).
// Ogni settimana (giorno e ora configurabili) cerca sul web, scrive la rassegna con le fonti, la manda su Telegram e la archivia.

export const RASSEGNA_BASE = () => ({ attivo: true, giorno: 1, ora: "08:30", ultimo: "" });   // lunedì alle 8:30

// Le ricerche: ognuna è una domanda a Google (tramite Gemini) che restituisce un riassunto con le fonti.
const TEMI = [
  "AI Act regolamento UE 2024/1689 novità degli ultimi 7 giorni: linee guida della Commissione europea, AI Office, codici di condotta, rinvii o modifiche (Digital Omnibus)",
  "intelligenza artificiale Italia novità degli ultimi 7 giorni: legge 132/2025, decreti attuativi, AgID, ACN, D.Lgs. 160/2026, responsabilità 231",
  "Garante privacy e intelligenza artificiale: provvedimenti, sanzioni e linee guida degli ultimi 7 giorni (Italia ed EDPB)",
  "AI Act prossime scadenze per le aziende che usano sistemi di IA (deployer): obblighi in vigore e in arrivo nel 2026 e 2027, alfabetizzazione articolo 4",
  "intelligenza artificiale nel settore automotive e nelle concessionarie: novità normative e casi degli ultimi 7 giorni in Italia ed Europa",
];

const REGOLE = `Regole ferme:
- Usa SOLO i fatti presenti nei risultati delle ricerche qui sotto, con le date. Non inventare norme, numeri, scadenze o nomi.
- Se una ricerca non ha trovato nulla di nuovo, non riempire: scrivi che in settimana non ci sono novità rilevanti su quel tema.
- Indica la fonte di ogni novità con il suo numero tra parentesi quadre, per esempio [2].
- Non parlare dell'azienda del titolare e non chiedere dati aziendali: è materiale pubblico, generale.
- Testo semplice per Telegram: niente tabelle né markdown elaborato; elenchi con «•». Al massimo 3.000 caratteri.`;

// Esegue le ricerche e scrive la rassegna. k = kit del Worker (pensa, cercaWeb, organigramma, oraItalia...).
export async function scriviRassegna(env, k) {
  const esiti = [];
  for (const tema of TEMI) {                     // una alla volta: la ricerca gratuita non ama le richieste in parallelo
    const r = await k.cercaWeb(env, tema).catch(() => null);
    if (r?.testo) esiti.push({ tema, ...r });
  }
  if (!esiti.length) return { errore: "Nessuna ricerca è riuscita (ricerca web non disponibile o quota finita): riprovo più tardi." };

  // fonti numerate senza doppioni
  const fonti = [], numero = new Map();
  for (const e of esiti) e.numeri = (e.fonti || []).map(f => {
    if (!numero.has(f.url)) { fonti.push(f); numero.set(f.url, fonti.length); }
    return numero.get(f.url);
  });
  const materiale = esiti.map((e, i) => `RICERCA ${i + 1} — ${e.tema}\nFonti: ${e.numeri.map(n => "[" + n + "]").join(" ") || "nessuna"}\n${e.testo}`).join("\n\n");

  const az = await k.organigramma(env).catch(() => ({ agenti: [] }));
  const lorenzo = az.agenti?.find(a => /lorenzo/i.test(a.nome)), elena = az.agenti?.find(a => /elena/i.test(a.nome));
  const autore = lorenzo ? `${lorenzo.nome} (${lorenzo.ruolo}) per il Team IA` : "Jarvis";
  const quando = k.oraItalia().breve.slice(0, 10);
  const sistema = `Sei ${autore}. Scrivi in italiano la «Rassegna IA della settimana» per il titolare, che in azienda è Referente IA.
Struttura:
🗞️ Rassegna IA — ${quando}
1) NOVITÀ DELLA SETTIMANA: al massimo 6 punti, i più importanti prima, ognuno con data e fonte.
2) SCADENZE IN ARRIVO: obblighi e date dei prossimi mesi (solo se presenti nelle ricerche).
3) COSA PUÒ FARE UN REFERENTE IA: 2 o 3 spunti pratici e generali legati alle novità.
4) ${elena ? elena.nome + " (formazione)" : "SPUNTO PER LA FORMAZIONE"}: una frase utile da girare ai colleghi.
${REGOLE}`;
  const r = await k.pensa(env, sistema, [{ role: "user", content: materiale.slice(0, 14000) }]);
  if (!r?.testo) return { errore: "Nessun cervello disponibile per scrivere la rassegna: riprovo più tardi." };
  const elenco = fonti.slice(0, 10).map((f, i) => `[${i + 1}] ${f.titolo} — ${f.url}`).join("\n");
  const testo = (k.pulisci ? k.pulisci(r.testo, 3200) : r.testo.slice(0, 3200)).trim() + (elenco ? "\n\nFonti:\n" + elenco : "");
  return { rassegna: { id: Date.now(), data: quando, autore, testo, fonti: fonti.slice(0, 10), motore: r.motore } };
}

// È il momento della rassegna? (giorno della settimana 0=domenica … 6=sabato, entro 3 ore dall'ora scelta, una volta al giorno)
export function eOraDellaRassegna(conf, ora) {
  if (!conf?.attivo || conf.ultimo === ora.data || Number(conf.giorno) !== ora.giorno) return false;
  const min = m => { const [h, mm] = String(m).split(":").map(Number); return h * 60 + mm; };
  const adesso = min(ora.hhmm);
  return adesso >= min(conf.ora) && adesso < min(conf.ora) + 180;
}
