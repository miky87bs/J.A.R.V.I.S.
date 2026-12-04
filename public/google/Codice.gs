/**
 * J.A.R.V.I.S. – ponte gratuito tra Jarvis e il tuo account Google (Gmail e Google Calendar).
 *
 * 1. Vai su https://script.google.com → "Nuovo progetto", cancella tutto e incolla questo file.
 * 2. Qui sotto, in PAROLA_SEGRETA, scrivi una parola lunga a caso (la stessa che metterai su Cloudflare).
 * 3. "Esegui il deployment" → "Nuovo deployment" → tipo "Applicazione web":
 *      - Esegui come: "Io"
 *      - Chi ha accesso: "Chiunque"
 *    Premi "Esegui il deployment", autorizza l'accesso (è il tuo script, sul tuo account) e copia l'URL che finisce con /exec.
 * 4. Su Cloudflare, nel Worker j-a-r-v-i-s, aggiungi due Secret:
 *      GOOGLE_SCRIPT_URL   = l'URL /exec
 *      GOOGLE_SCRIPT_TOKEN = la parola segreta
 *
 * Lo script legge la posta e il calendario, può creare eventi e preparare BOZZE di email.
 * Non invia email e NON CANCELLA, archivia o modifica niente: le bozze le rilegge e le invia lei da Gmail.
 * Le sole azioni possibili sono quelle in AZIONI_CONSENTITE: qualunque altra richiesta viene rifiutata.
 *
 * Aggiornamento: quando Jarvis dice che lo script è vecchio, incolli di nuovo tutto il file (tenendo la sua PAROLA_SEGRETA),
 * salvi, poi "Esegui il deployment" → "Gestisci deployment" → matita → Versione: "Nuova versione" → "Esegui il deployment".
 */

const VERSIONE = 3;

const PAROLA_SEGRETA = 'SCRIVI-QUI-UNA-PAROLA-LUNGA-E-SEGRETA';

const AZIONI_CONSENTITE = ['prova', 'posta', 'eventi', 'crea_evento', 'bozza', 'allegati'];

// Le bozze arrivano con POST (il testo può essere lungo); tutto il resto con GET
function doPost(e) {
  let corpo = {};
  try { corpo = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return risposta({ errore: 'Richiesta non valida.' }); }
  return gestisci(corpo);
}

function doGet(e) { return gestisci((e && e.parameter) || {}); }

function gestisci(p) {
  if (PAROLA_SEGRETA.indexOf('SCRIVI-QUI') === 0 || p.token !== PAROLA_SEGRETA) return risposta({ errore: 'Parola segreta non valida.' });
  if (AZIONI_CONSENTITE.indexOf(p.azione) < 0) return risposta({ errore: 'Azione non consentita: lo script non cancella né modifica nulla.' });
  try {
    if (p.azione === 'prova') return risposta({ ok: true, versione: VERSIONE, account: Session.getActiveUser().getEmail() });
    if (p.azione === 'posta') return risposta(posta(p));
    if (p.azione === 'eventi') return risposta(eventi(p));
    if (p.azione === 'crea_evento') return risposta(creaEvento(p));
    if (p.azione === 'bozza') return risposta(bozza(p));
    if (p.azione === 'allegati') return risposta(allegati(p));
    return risposta({ errore: 'Azione sconosciuta.' });
  } catch (err) {
    return risposta({ errore: String(err) });
  }
}

function risposta(oggetto) {
  return ContentService.createTextOutput(JSON.stringify(oggetto)).setMimeType(ContentService.MimeType.JSON);
}

function posta(p) {
  const ricerca = p.q || 'in:inbox newer_than:3d -category:promotions -category:social';
  const quante = Math.min(Number(p.max) || 15, 30);
  const discussioni = GmailApp.search(ricerca, 0, quante);
  return {
    email: discussioni.map(function (t) {
      const m = t.getMessages().pop();
      return {
        id: t.getId(),
        da: m.getFrom(),
        oggetto: t.getFirstMessageSubject(),
        data: m.getDate().toISOString(),
        non_letta: t.isUnread(),
        importante: t.isImportant(),
        anteprima: m.getPlainBody().replace(/\s+/g, ' ').slice(0, 600)
      };
    })
  };
}

function eventi(p) {
  const inizio = p.da ? new Date(p.da) : new Date();
  const fine = p.a ? new Date(p.a) : new Date(inizio.getTime() + (Number(p.giorni) || 7) * 86400000);
  // tutti=1: anche gli altri calendari (compleanni, festività, calendari condivisi)
  const calendari = p.tutti ? CalendarApp.getAllCalendars() : [CalendarApp.getDefaultCalendar()];
  let lista = [];
  calendari.forEach(function (cal) {
    try { lista = lista.concat(cal.getEvents(inizio, fine).map(function (ev) { return { ev: ev, calendario: cal.getName() }; })); } catch (err) {}
  });
  lista.sort(function (a, b) { return a.ev.getStartTime() - b.ev.getStartTime(); });
  return {
    eventi: lista.slice(0, 100).map(function (x) {
      const ev = x.ev;
      return {
        calendario: x.calendario,
        titolo: ev.getTitle(),
        inizio: ev.getStartTime().toISOString(),
        fine: ev.getEndTime().toISOString(),
        tutto_il_giorno: ev.isAllDayEvent(),
        luogo: ev.getLocation()
      };
    })
  };
}

function creaEvento(p) {
  if (!p.titolo || !p.inizio) return { errore: 'Mancano titolo o data.' };
  const inizio = new Date(p.inizio);
  const fine = p.fine ? new Date(p.fine) : new Date(inizio.getTime() + 3600000);
  const ev = CalendarApp.getDefaultCalendar().createEvent(p.titolo, inizio, fine, { location: p.luogo || '', description: p.descrizione || '' });
  return { ok: true, id: ev.getId(), inizio: ev.getStartTime().toISOString() };
}

// Prepara una bozza (risposta a una discussione o nuova email). Non la invia mai.
function bozza(p) {
  const testo = String(p.testo || '').slice(0, 20000);
  if (!testo) return { errore: 'Manca il testo della bozza.' };
  if (p.thread) {
    const t = GmailApp.getThreadById(String(p.thread));
    if (!t) return { errore: 'Discussione non trovata.' };
    const d = t.createDraftReply(testo);
    return { ok: true, id: d.getId(), risposta_a: t.getFirstMessageSubject() };
  }
  if (!p.a || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(p.a))) return { errore: 'Manca un indirizzo email valido.' };
  const d = GmailApp.createDraft(String(p.a), String(p.oggetto || '(senza oggetto)').slice(0, 200), testo);
  return { ok: true, id: d.getId() };
}

// Legge (senza toccarla) l'ultima email che corrisponde alla ricerca, con le immagini e i PDF allegati o incorporati:
// serve per i report che arrivano via email (per esempio gli abbonamenti di Power BI).
function allegati(p) {
  const discussioni = GmailApp.search(p.q || 'from:no-reply-powerbi@microsoft.com newer_than:1d', 0, 1);
  if (!discussioni.length) return { trovata: false };
  const m = discussioni[0].getMessages().pop();
  const file = m.getAttachments({ includeInlineImages: true, includeAttachments: true })
    .filter(function (a) { return /^image\/|pdf$/.test(a.getContentType()) && a.getSize() < 4000000; })
    .sort(function (a, b) { return b.getSize() - a.getSize(); })
    .slice(0, 3)
    .map(function (a) { return { nome: a.getName(), tipo: a.getContentType(), dati: Utilities.base64Encode(a.getBytes()) }; });
  return { trovata: true, id: m.getId(), oggetto: m.getSubject(), da: m.getFrom(), data: m.getDate().toISOString(), testo: m.getPlainBody().replace(/\s+/g, ' ').slice(0, 2000), allegati: file };
}
