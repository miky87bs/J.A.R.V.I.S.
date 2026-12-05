// Notizie IA del mattino: ogni giorno cerca le novità sull'intelligenza artificiale (modelli, prodotti, aziende, regole, automotive),
// scrive un notiziario breve con le fonti e prepara bozze di post LinkedIn per il titolare (Referente IA). Solo fonti pubbliche:
// i post non parlano mai di dati o fatti interni dell'azienda. Jarvis non pubblica nulla: i post si copiano e si pubblicano a mano.

export const NOTIZIE_BASE = () => ({ attivo: true, ora: "07:30", weekend: true, linkedin: true, stile: "", ultimo: "" });

const TEMI = [
  "notizie intelligenza artificiale delle ultime 24 ore: nuovi modelli, prodotti e funzioni (OpenAI, Google, Anthropic, Meta, Microsoft, Apple, Mistral, DeepSeek)",
  "intelligenza artificiale nel lavoro e nelle aziende: notizie, ricerche e casi delle ultime 24 ore in Italia ed Europa",
  "AI Act, regole e Garante privacy sull'intelligenza artificiale: notizie delle ultime 24-48 ore",
  "intelligenza artificiale nel settore automotive, concessionarie e mobilità: notizie delle ultime 48 ore",
];

const oraBreve = s => { const [h, m] = String(s).split(":").map(Number); return h * 60 + m; };
export function eOraDelleNotizie(conf, ora) {
  if (!conf?.attivo || conf.ultimo === ora.data) return false;
  if (!conf.weekend && (ora.giorno === 0 || ora.giorno === 6)) return false;
  const adesso = oraBreve(ora.hhmm);
  return adesso >= oraBreve(conf.ora) && adesso < oraBreve(conf.ora) + 180;
}

const REGOLE_POST = `Regole dei post LinkedIn:
- Scrivi in prima persona come il titolare: Referente IA in un'azienda del settore automotive. Non nominare l'azienda, colleghi o clienti e non citare fatti, numeri o progetti interni: solo la notizia pubblica e il suo punto di vista.
- Usa solo i fatti presenti nelle notizie, con i numeri giusti. Niente promesse esagerate, niente «rivoluzione» a ogni riga.
- Struttura: prima riga che aggancia (una frase, senza clickbait), paragrafi brevi, un'opinione chiara o una lezione pratica, una domanda finale per i commenti, 3-5 hashtag pertinenti, poi «Fonte:» con il link.
- Italiano naturale e professionale, al massimo 2 emoji. Niente markdown (LinkedIn non lo mostra).`;

// Cerca, scrive il notiziario e (se attivo) i post. k = kit del Worker.
export async function scriviNotizie(env, k, conf = NOTIZIE_BASE(), autori = {}) {
  const esiti = [];
  for (const tema of TEMI) { const r = await k.cercaWeb(env, tema).catch(() => null); if (r?.testo) esiti.push({ tema, ...r }); }
  if (!esiti.length) return { errore: "Nessuna ricerca è riuscita (ricerca web non disponibile o quota finita): riprovo più tardi." };
  const fonti = [], numero = new Map();
  for (const e of esiti) e.numeri = (e.fonti || []).map(f => { if (!numero.has(f.url)) { fonti.push(f); numero.set(f.url, fonti.length); } return numero.get(f.url); });
  const materiale = esiti.map((e, i) => `RICERCA ${i + 1} — ${e.tema}\nFonti: ${e.numeri.map(n => "[" + n + "]").join(" ") || "nessuna"}\n${e.testo}`).join("\n\n").slice(0, 14000);
  const elencoFonti = fonti.slice(0, 12).map((f, i) => `[${i + 1}] ${f.titolo} — ${f.url}`).join("\n");
  const quando = k.oraItalia().breve.slice(0, 10);

  const r = await k.pensa(env, `Sei ${autori.notizie || "Jarvis"}. Scrivi in italiano le «Notizie IA del mattino» per il titolare, Referente IA in azienda.
Formato per Telegram, testo semplice, al massimo 1.800 caratteri:
📰 Notizie IA — ${quando}
• da 4 a 7 notizie, le più importanti prima: una o due frasi ciascuna, con perché conta e la fonte tra parentesi quadre, es. [2]
💡 In una frase: la cosa da tenere a mente oggi.
Usa SOLO i fatti delle ricerche qui sotto, con le loro date; se una notizia è vecchia di giorni non presentarla come di oggi. Non inventare nulla.`,
    [{ role: "user", content: materiale }]);
  if (!r?.testo) return { errore: "Nessun cervello disponibile per scrivere le notizie: riprovo più tardi." };
  const notizia = { id: Date.now(), data: quando, testo: k.pulisci(r.testo, 2200).trim(), fonti: fonti.slice(0, 12), post: [], motore: r.motore };

  if (conf.linkedin !== false) {
    const p = await k.pensaJson(env, `Sei ${autori.post || "il ghostwriter del titolare"}, esperto di personal branding su LinkedIn. ${REGOLE_POST}` +
      (conf.stile ? `\nStile che il titolare preferisce: ${conf.stile}` : "") + "\nRispondi solo con JSON.",
      `NOTIZIE DI OGGI:\n${notizia.testo}\n\nFONTI:\n${elencoFonti}\n\nMATERIALE DELLE RICERCHE:\n${materiale.slice(0, 8000)}\n\n` +
      "Scegli le 2 notizie migliori per un Referente IA e scrivi 2 post diversi: uno breve (massimo 700 caratteri) di commento a caldo, " +
      "uno più ricco (massimo 1.300 caratteri) con una lezione pratica per manager e colleghi. " +
      'JSON: {"post":[{"titolo":"di cosa parla, in poche parole","testo":"il post completo, pronto da incollare"}]}');
    notizia.post = (Array.isArray(p?.dati?.post) ? p.dati.post : []).filter(x => x?.testo).slice(0, 3)
      .map((x, i) => ({ id: i + 1, titolo: k.pulisci(x.titolo || "Post " + (i + 1), 120), testo: k.pulisci(x.testo, 3000).trim() }));
  }
  notizia.testo += elencoFonti ? "\n\nFonti:\n" + elencoFonti : "";
  return { notizia };
}

// Riscrive un post secondo un'indicazione del titolare («più corto», «più ironico», «parla del tema X»)
export async function riscriviPost(env, k, notizia, post, istruzione, conf = NOTIZIE_BASE()) {
  const r = await k.pensaJson(env, `Sei il ghostwriter LinkedIn del titolare. ${REGOLE_POST}` + (conf.stile ? `\nStile preferito: ${conf.stile}` : "") + "\nRispondi solo con JSON.",
    `NOTIZIE DI RIFERIMENTO:\n${notizia.testo.slice(0, 5000)}\n\nPOST ATTUALE:\n${post.testo}\n\nINDICAZIONE DEL TITOLARE: ${istruzione}\n\n` +
    'Riscrivi il post seguendo l\'indicazione e le regole. JSON: {"titolo":"di cosa parla","testo":"il post completo"}');
  if (!r?.dati?.testo) return { errore: "Non sono riuscito a riscrivere il post: riprovi tra poco." };
  return { post: { ...post, titolo: k.pulisci(r.dati.titolo || post.titolo, 120), testo: k.pulisci(r.dati.testo, 3000).trim(), versione: (post.versione || 1) + 1 } };
}
