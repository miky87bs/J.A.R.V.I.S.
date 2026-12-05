# J.A.R.V.I.S. – il mio assistente personale

Un assistente personale in italiano ispirato al maggiordomo digitale dei film, **gratuito** e **senza niente da installare**:
vive su Cloudflare e si apre da qualsiasi browser, sul computer o sul telefono.

Al suo interno c'è l'**Azienda**: una torre a più piani con una squadra di agenti specializzati, guidata da Jarvis come CEO.

## Cosa sa fare

- **Nucleo animato** stile film che cambia colore quando ascolta, pensa e parla.
- **Chat e voce**: scrivi, oppure premi *Parla*. Con *Ascolto* attivo basta dire «Jarvis…» seguito dalla domanda
  (microfono: Chrome, Edge o Safari).
- **Cervello a più motori, tutti gratuiti**: prova Gemini, poi gli altri cervelli configurati, infine l'intelligenza artificiale di Cloudflare.
- **Appunti**: «Appunta: chiamare il commercialista» e poi «Cosa ho scritto sul commercialista?».
- **Protetto da password**: solo tu puoi usarlo, anche se il sito è su internet.

## Memoria e voce

- **Ricorda le conversazioni**: la chat con Jarvis e con ogni agente resta salvata, anche se ricarichi o cambi dispositivo.
- **Impara cose su di te**: ogni tanto rilegge la conversazione e annota i fatti importanti che hai detto (mai indovinati).
  Puoi anche dire «Ricorda che…». Questa memoria la usano anche gli agenti dell'Azienda.
- **Pagina Memoria**: vedi, correggi, aggiungi o cancelli tutto; puoi spegnere l'apprendimento automatico.
- **Incarichi passati**: Jarvis e gli agenti consultano le relazioni archiviate per non rifare lo stesso lavoro.
- **Voce**: con la chiave Gemini Jarvis parla con una voce naturale: dal tasto *Voce* scegli tra 6 timbri e attivi l'effetto olografico (default con la variabile `VOCE_GEMINI`,
  predefinita `Charon`, oppure per esempio `Algieba`); senza, usa la voce del browser. Su iPhone e iPad la voce si attiva al primo tocco.
  Quando finisce la quota gratuita di Google (circa 10 risposte al giorno per modello) Jarvis passa a: **Azure** (gratis, 500.000
  caratteri al mese: segreti `AZURE_SPEECH_KEY` e `AZURE_SPEECH_REGION`, timbro `VOCE_AZURE`, predefinito `it-IT-DiegoNeural`),
  poi **OpenAI** (se c'è la chiave), infine la voce del telefono: sceglie da sola la migliore voce italiana maschile installata.
  Su iPhone scarica gratis «Luca (Premium)»: Impostazioni → Accessibilità → Contenuto letto ad alta voce → Voci → Italiano.
- **Conversazione continua**: tocchi *Parla* una volta; Jarvis ascolta, risponde e si rimette ad ascoltare da solo.
  Si chiude con «grazie Jarvis», «basta così», «a dopo», con tre pause di silenzio o toccando *Stop*.
- **Protocollo sveglia**: dica «Sveglia Jarvis» (oppure «stato dei sistemi»): parte il brano scelto e Jarvis fa il rapporto
  sullo stato di tutti i sistemi, poi meteo, impegni, posta, promemoria e Azienda. Brano e comando rapido si impostano dal tasto *Voce*.
  Su iPhone/iPad il brano parte con un comando rapido (default «Jarvis Sveglia») che apre Spotify e torna su Jarvis.
  Solo dai Comandi Rapidi (anche con Siri o all'arresto della sveglia del telefono): `GET /api/sveglia` dà il testo,
  `GET /api/sveglia/audio` lo stesso rapporto con la voce di Jarvis (intestazione `x-jarvis-chiave` con la password).
- **Posta e calendario in sola lettura**: Jarvis legge e, dopo la sua conferma, aggiunge eventi. Non cancella, archivia o modifica mai nulla:
  né il Worker né lo script Google hanno un'azione per farlo, e qualsiasi altra richiesta viene rifiutata.

## Agenda (tasto *Agenda*)

Tutto si fa anche a voce o da Telegram:
- **Promemoria**: «ricordami alle 18 di chiamare la mamma», «ricordami ogni lunedì alle 9 di…». Arrivano su Telegram e, se la pagina è aperta, Jarvis li dice ad alta voce.
- **Briefing**: del mattino (attivo alle 7:30), della sera e della settimana, con meteo, impegni, email importanti, promemoria, Azienda e notizie sui temi che scegli. «Fammi il briefing» lo prepara subito.
- **Liste**: «aggiungi latte e pane alla spesa», «leggimi la lista della spesa», con le spunte nella pagina.
- **Sentinelle**: «avvisami se il volo per Lisbona scende sotto i 100 euro»: due controlli al giorno su internet, avviso quando succede.
- **Incarichi ricorrenti**: «ogni lunedì alle 8 Rocco aggiorna il mio programma di allenamento».
- **Documenti e foto**: carichi un PDF o una foto (anche da Telegram) e poi chiedi «quando scade il contratto?». Una foto con una domanda riceve una risposta; con «archivia» viene salvata.

Un orologio di Cloudflare (cron ogni minuto, gratuito) sveglia Jarvis per promemoria, briefing, sentinelle e incarichi ricorrenti.
Nell'Azienda c'è anche **Parla con la squadra**: entri in sala riunioni e Jarvis chiama gli agenti giusti.

## Jarvis proattivo, protocolli, bozze e plancia

- **Jarvis proattivo** (in *Agenda*, ognuno si spegne a parte): ora di partire per gli appuntamenti con un luogo (tragitto in auto
  da dove si trova, con OpenStreetMap), pioggia in arrivo, scadenze lette nei documenti (7 giorni, il giorno prima e il giorno stesso),
  compleanni del calendario. Gli avvisi arrivano su Telegram e nella pagina.
- **Protocolli** (tasto *Voce*): «Buonanotte Jarvis», «Sono a casa», «Modalità festa», «Protocollo viaggio» e quelli che crea lei:
  frasi che li avviano, rapporto di Jarvis, musica (link Spotify di brano, album o playlist) e un comando rapido della casa.
  Dai Comandi Rapidi o dalle automazioni: `GET /api/protocollo/<id>` (testo) e `/api/protocollo/<id>/audio` (voce di Jarvis).
- **Bozze email**: «rispondi alla mail di Mario dicendo che va bene», «scrivi una mail a …». Jarvis mostra la bozza, si può
  chiedere di cambiarla («accorciala»), e con «sì» la mette nelle Bozze di Gmail. Non invia mai e non cancella nulla.
  Serve lo script Google versione 2 (Collegamenti → Gmail → «Prova il collegamento» dice se va aggiornato).
- **Plancia**: sequenza di avvio con lo stato reale dei sistemi, suoni di sistema (si spengono da *Voce*), pannelli *Prossimo* e
  *Vita* (sonno, passi, spese, quota della voce); sul telefono una striscia di riepilogo sotto i tasti.

## Leggere un report (Power BI o altre schermate)

`POST /api/guarda` riceve uno screenshot (modulo con un file, file così com'è o JSON `{dati, tipo}`) e Jarvis lo legge:
titolo, filtri, KPI con i valori, tendenze e anomalie, senza inventare. `?formato=audio` risponde con la voce di Jarvis,
`?domanda=` aggiunge una domanda, `?nome=vendite` dà un nome al report: Jarvis tiene lo storico delle letture e dice cosa è cambiato
rispetto alla precedente. Il riassunto arriva anche su Telegram (`?telegram=0` per non mandarlo) ed entra nei briefing. Comando rapido tipo:
Power BI «apri report» (scorciatoia Siri dell'app) → Attendi 8 s → Fai screenshot → Ottieni contenuti URL (POST, modulo, campo `file`) → Riproduci suono.

## Report via email (Power BI)

In *Agenda* → «Report via email»: dall'ora scelta Jarvis cerca ogni 15 minuti l'email del report nella Gmail (ricerca predefinita
`from:no-reply-powerbi@microsoft.com`), legge l'immagine di anteprima o il PDF, manda il riassunto su Telegram e lo usa nel briefing.
In chat: «leggimi il report». Serve lo script Google versione 3 (azione `allegati`, solo lettura).

## Finanze, Salute e Diario

- **Controllo finanziario (tasto *Finanze*)**: dica o scriva «ho speso 23,40 euro da Esselunga», «stipendio di 1.800 euro»,
  «budget di 300 euro al mese per i ristoranti», «quanto ho speso questo mese?», «cancella l'ultima spesa».
  Le foto degli scontrini mandate su Telegram (senza didascalia o con «scontrino») vengono lette e registrate da sole.
  Avvisi all'80% e al superamento di ogni budget, resoconto del mese il giorno 1, esportazione CSV. Telegram: `/spese`.
- **Entrate e uscite periodiche** (stipendio, affitto, mutuo, rate, abbonamenti, bollette): in *Finanze* a parole o con il modulo,
  oppure in chat: «affitto 650 euro ogni mese il 5», «stipendio 1800 euro il 27 di ogni mese», «assicurazione auto 480 euro ogni anno
  il 15 marzo», «bolletta della luce ogni due mesi, importo variabile». Frequenze: settimanale, mensile, ogni 2, 3, 6 mesi, annuale;
  data di fine facoltativa (es. le rate). Ogni mattina dalle 7 Jarvis registra da solo tra i movimenti (🔁) quelle scadute; per quelle
  a importo variabile le ricorda di dirgli la cifra; il giorno prima avvisa delle uscite da almeno 100 €. *Finanze* mostra la media
  mensile (entrate fisse, uscite fisse, margine) e la previsione: quanto deve ancora entrare e uscire e il saldo previsto a fine mese.
  «quali sono le mie spese fisse?», «togli l'abbonamento Netflix», «sospendi la palestra». Si possono sospendere e riattivare.
- **Apple Salute**: i Comandi Rapidi mandano a `POST /api/salute` (intestazione `x-jarvis-chiave`) campi come `passi`, `sonno`
  (ore, minuti o «6 h 40 min»), `battito_riposo`, `peso`, `calorie_attive`, oppure un `testo` libero. Mandati prima delle 11,
  passi e calorie valgono per il giorno prima. Jarvis li usa nel briefing e nel protocollo sveglia; Nina, Rocco e Aurora li vedono.
- **Diario serale**: ogni sera (21:30, si cambia in *Agenda*) Jarvis chiede com'è andata; la prima risposta su Telegram o in chat
  (anche vocale) finisce nel diario con l'umore della giornata. In ogni momento: «diario: …». Telegram: `/diario`.
  Sofia e Leo ne tengono conto; il riepilogo della settimana riporta l'umore medio.

## Collegamenti (tasto *Collegamenti*, tutti gratuiti)

| Collegamento | Cosa fa | Cosa serve su Cloudflare |
|---|---|---|
| **Telegram** | Parli con Jarvis dal telefono, anche a vocali; ricevi gli avvisi delle domande (rispondi al messaggio), delle proposte di assunzione (tasti Approva/Rifiuta) e le relazioni in PDF | `TELEGRAM_BOT_TOKEN` (da @BotFather), poi «Collega Telegram» nella pagina |
| **Ricerca su internet** | Jarvis e gli agenti cercano notizie, prezzi, orari e citano le fonti | funziona con `GEMINI_API_KEY`; consigliata anche `TAVILY_API_KEY` (app.tavily.com) |
| **Gmail e Calendar** | Riassume la posta, legge gli impegni, aggiunge eventi chiedendo conferma | lo script `public/google/Codice.gs` sul tuo account Google, poi `GOOGLE_SCRIPT_URL` e `GOOGLE_SCRIPT_TOKEN` |
| **Casa (Comandi Rapidi di Apple)** | «Accendi l'albero di Natale», «accendi il clima»: Jarvis sceglie il comando rapido e l'iPhone/iPad lo esegue (TV LG, SmartThings, Meross, app Casa) | niente: si abbinano frasi e comandi rapidi nella pagina Collegamenti |
| **Casa (Shelly)** | per chi ha dispositivi Shelly | `SHELLY_KEY` e `SHELLY_SERVER` |

Le istruzioni passo passo sono nella pagina Collegamenti. SmartThings richiede ora un piano sviluppatore a pagamento e Meross
non ha un accesso ufficiale aperto: per questo la casa passa dai Comandi Rapidi di Apple.

In fondo alla pagina Collegamenti ci sono due pannelli:
- **Da completare**: le cose lasciate a metà (Telegram, script Google v3, posizione, chiave dei comandi, sveglia
  provata…). Il numero sul tasto *Collegamenti* conta quelle necessarie; le «facoltative» migliorano Jarvis ma non servono.
- **Registro di sistema**: gli ultimi problemi (Telegram che non risponde, Google che dà errore, cervelli esauriti,
  tentativi di accesso sbagliati). «Copia» li mette negli appunti, pronti da incollare a chi ti aiuta.

### Sicurezza
- Dopo **8 password sbagliate in 15 minuti** dalla stessa connessione, Jarvis la blocca per un'ora e ti avvisa su Telegram.
- **Chiave separata per i Comandi Rapidi**: aggiungi il segreto `CHIAVE_COMANDI` (una parola lunga) e usala nei comandi
  rapidi al posto della password. Apre solo sveglia, lettura report, protocolli e Salute: se finisce in uno screenshot,
  la plancia resta chiusa. Per cambiarla basta modificare il segreto e i comandi rapidi.

## Cucina e Team Casa

Il tasto **Cucina** apre la stanza con il **frigo virtuale** (freezer, frigo con ripiani e cassetto, dispensa): le ante si aprono e si vede cosa è rimasto.
- **Dieta**: «Carica dieta» (foto o PDF della nutrizionista) oppure su Telegram con la didascalia «dieta». Jarvis la trascrive giorno per giorno.
- **Spesa**: la foto dello scontrino (in Cucina, in Finanze o su Telegram) registra la spesa e mette i prodotti nel frigo, con scadenze stimate.
- **Lista della spesa**: si compila da sola (dieta dei prossimi 7 giorni meno quello che c'è) dentro la lista «spesa» di sempre; le voci calcolate
  hanno l'etichetta AUTO, quelle aggiunte a mano restano. Si ricalcola dopo ogni scontrino, pasto o dieta nuova.
- **Cosa cucino?**: la chef propone fino a 3 piatti con quello che c'è e che rispetta la dieta. «L'ho preparato» (o a voce «ho preparato il primo»,
  «ho cucinato la pasta al pomodoro») toglie gli ingredienti dal frigo.
- A voce o su Telegram: «cosa c'è in frigo?», «cosa cucino per cena?», «aggiorna la lista della spesa», `/frigo`, `/cucino`.
- Il **Team Casa** (Martina, Gino agente spesa, Chiara chef) arriva come proposta nell'Azienda: vede dieta, frigo e lista e si coordina con Nina, la nutrizionista del Life team.

## Armadio (Team Stile)

Tasto **Armadio**: «Carica vestiti» (anche tante foto insieme, anche più capi per foto) oppure su Telegram una foto con la didascalia «armadio»:
Jarvis riconosce tipo, colori, tessuto, stile e stagione e conserva una miniatura. «Come mi vesto?» con l'occasione (riunione, cena elegante,
calcetto, matrimonio…) e il giorno: due outfit fatti solo con i suoi capi, scelti in base a meteo, impegni del calendario e a cosa ha indossato
di recente, più i consigli d'acquisto se manca qualcosa. «✓ Lo indosso» lo segna; «Lavaggio» toglie un capo dalle proposte finché è pulito.
In chat: «come mi vesto domani per una riunione con il direttore?». Il **Team Stile** (Bianca consulente d'immagine, Dario personal shopper)
arriva come proposta nell'Azienda.

## Feste e compleanni (Team Feste)

Tasto **Feste**: conto alla rovescia per Natale, elenco delle persone (chi è, gusti, budget, compleanno) e i loro regali con lo stato
(idea → scelto → comprato → incartato → consegnato). «💡 Idee regalo» chiede a Viola tre idee su misura. Jarvis avvisa 14 e 3 giorni prima
di un compleanno senza regalo comprato, il giorno stesso, e i sabati di dicembre di chi è ancora senza regalo di Natale.
In chat: «idee regalo per Laura», «a che punto sono i regali di Natale?». Il **Team Feste** (Noemi, Stella arredamento, Pino albero, Viola regali)
arriva come proposta nell'Azienda.

## Scommesse (Team Scommesse)

Tasto **Scommesse**. Ogni lunedì alle 10 (giorno, ora e campionati nelle impostazioni) il **match analyst** cerca sul web le partite della settimana
(calendario, forma, assenze, quote) e scrive il rapporto; il **bet analyst** lo legge e propone fino a 3 schedine dentro il **budget settimanale**.
Il **giorno prima** della prima partita di ogni schedina (alle 18) la ricontrolla con le ultime notizie e chiede su Telegram «✅ La gioco / ❌ La salto».
Dopo le partite Jarvis cerca i risultati, segna vinta o persa e aggiorna il **bilancio** (puntata e quota reali si correggono nella pagina).
Superato il **limite di perdita del mese** non propone più schedine fino al mese dopo. In chat: «rapporto delle partite», «le mie schedine»,
«bilancio delle scommesse», `/partite`, `/schedine`. Jarvis non gioca: solo operatori autorizzati ADM, vietato ai minori.

## Notizie IA del mattino e post LinkedIn (Team Immagine professionale)

Ogni mattina alle 7:30 (ora, weekend, post e stile in Agenda → «Notizie IA del mattino e post LinkedIn») Jarvis cerca le novità
sull'intelligenza artificiale: nuovi modelli e prodotti, IA nel lavoro e nelle aziende, regole e Garante, automotive. Su Telegram arrivano
il notiziario con le fonti e **2 bozze di post LinkedIn** scritte con la sua voce da Referente IA (una breve di commento, una più ricca con una
lezione pratica), ognuna in un messaggio da sola, da tenere premuta e copiare. Per cambiarne una basta **rispondere al post** con
un'indicazione («più corto», «più personale», «aggiungi un esempio»): arriva la nuova versione. In Agenda ogni post ha *Copia* e *Riscrivi*.
In chat: «notizie IA di oggi», «post LinkedIn», «riscrivi il post 1 più ironico»; su Telegram `/notizie` e `/linkedin`.
I post non nominano l'azienda e non usano fatti interni; Jarvis non pubblica nulla: si pubblica a mano su LinkedIn.
Se il Team Immagine professionale è approvato, i post li firma Beatrice (ghostwriter LinkedIn).

## Rassegna IA settimanale (Team IA)

Ogni lunedì alle 8:30 (giorno e ora in Agenda → «Rassegna IA settimanale») il Team IA cerca sul web le novità su AI Act,
legge italiana sull'IA, Garante privacy, scadenze per le aziende e IA nell'automotive, e manda su Telegram una rassegna con
novità, scadenze, spunti per il Referente IA, una frase per la formazione e l'elenco delle fonti. Resta in Agenda (ultime 12).
In chat o su Telegram: «leggimi la rassegna», «nuova rassegna», `/rassegna`. **Solo fonti pubbliche**: non usa e non chiede
dati aziendali, perché Jarvis non è nel Registro aziendale dei sistemi di IA. Il lavoro sull'azienda resta nel progetto Claude
«Responsabile AI».

## L'Azienda

**Come lavora.** Alla riunione iniziale Jarvis raccoglie subito, in un'unica volta, tutte le informazioni che servono
(al massimo 6 domande, con esempi): la squadra parte solo dopo le risposte. Durante il lavoro un agente può chiedere ancora, ma tutto insieme
e prima di scrivere. Ogni consegna passa un controllo di qualità: se contiene domande, «da definire» o «da verificare» senza soluzione, l'agente
la riscrive. I capi decidono loro sui conflitti. La relazione finale è definitiva: risultato, decisioni, numeri e azioni concrete da fare subito;
se un dato non c'era, la squadra usa un'ipotesi ragionevole e la dichiara. Tutti gli agenti hanno istruzioni riscritte con lo stesso schema
(competenza, metodo, cosa chiedere subito, cosa consegnare); quelli creati su misura vengono riscritti da Jarvis, uno al minuto.
Gli agenti dei team vedono, mentre lavorano, i dati veri che li riguardano (Finanza i movimenti e le periodiche, Casa dieta e frigo,
Stile l'armadio, Pratiche documenti e garanzie, Domotica i dispositivi…).

**Lavoro a fasi.** Di norma gli agenti lavorano insieme; quando un compito deve partire dal lavoro di altri, Jarvis gli dà una fase
successiva (es. nel Team Tribunale la giuria delibera dopo difesa e accusa e il giudice decide per ultimo).

**Allegati.** Nel modulo del nuovo incarico si allegano fino a 3 foto o PDF (preventivi, offerte, contratti): Jarvis li legge e gli
agenti li usano come fonte. Da Telegram: foto o PDF con didascalia «incarico: …»; per aggiungerne altri si risponde al messaggio di conferma.

**Controllo finale.** Prima del PDF Jarvis divide la richiesta nelle sue parti e verifica che la risposta copra ognuna; se ne manca una
la fa riscrivere. Nel PDF, sotto la risposta, c'è l'esito del controllo.

**Giudizio e lezioni.** A fine incarico (pannello o tasti 👍/👎 su Telegram) può dare un giudizio con una nota («troppo generico»,
«prezzi non aggiornati»): diventa una **lezione** che gli agenti di quell'incarico e Jarvis rispettano nei lavori successivi.
Le lezioni si vedono e si tolgono in *Memoria*.

**Approfondimenti.** Su una relazione chiusa si possono fare altre domande («e se il budget fosse 500 €?»): dal pannello dell'incarico
o rispondendo su Telegram al messaggio della relazione. Jarvis risponde dal lavoro della squadra (con una ricerca se servono dati
aggiornati) e aggiunge la risposta al PDF.

La torre, dall'alto in basso:

| Piano | Chi c'è |
|---|---|
| Attico | tu, il titolare |
| Direzione | Jarvis, il CEO |
| Sala riunioni | dove la squadra si incontra |
| Life team | Aurora (capo), Nina nutrizionista, Rocco personal trainer, Carla career coach, Leo life coach, Sofia psicologa |
| Job team | Victor (capo), Diana data analyst Power BI e DAX, Ettore data engineer, Paola project manager |
| Travel team | Marco (capo), Alì voli, Ivo hotel, Greta programma, Bruno ristoranti, Lia attrazioni |
| Team proposti (attivi solo se li approva) | IA, Casa, Scommesse, Feste, Stile e, dal 5/12 sera: |
| Team Finanza | Franco (capo) finanza personale, Elisa spese/abbonamenti/bollette, Tommaso fisco di casa (730, detrazioni) |
| Team Pratiche | Gianni (capo) documenti e scadenze (auto, identità, contratti), Rosa garanzie, resi, reclami e disdette |
| Team Domotica | Ugo (capo) automazioni e Comandi Rapidi, Irene energia e consumi |
| Team Tempo libero | Matteo (capo) eventi e serate, Sara gite e weekend fuori porta |
| Team Tribunale | Ottavio giudice (capo), Leone difensore, Vera accusa, Ruggero portavoce di una giuria di 7: processo a un'idea o a un fatto, con verdetto motivato |
| Team Mercato | Edoardo (capo) verdetto GO/PIVOT/NO-GO, Ludovica ricerca di mercato, Simone simula 12 clienti diversi che provano l'idea, Nora prezzo e piano di verifica reale |
| Team Immagine professionale | Beatrice (capo) ghostwriter LinkedIn e post del mattino, Tiziano interventi e presentazioni |
| Team Salute e prevenzione | Marta (capo) controlli, screening, prenotazioni e farmaci, Fabio andamento dei dati di Apple Salute (niente diagnosi) |
| Team Acquisti e trattative | Giorgio (capo) confronti e momento giusto per comprare, Livia preparazione delle trattative |
| Team Garage | Renato (capo) manutenzione di auto e moto e gomme, Elio costi reali, acquisto, leasing o noleggio |
| Team Formazione | Ilaria (capo) piani di studio con esercizi, Piero tutor di inglese, Anna schede dei libri |
| Team Sicurezza digitale | Max (capo) account, password, verifica in due passaggi, backup, Nadia verdetto sui messaggi sospetti (truffa o no) |
| Piano terra | l'Archivio |

**Come funziona un incarico**
1. Lo dai a Jarvis: dal pannello dell'Azienda, oppure in chat con «Nuovo incarico: …».
2. Jarvis entra in sala riunioni, convoca gli agenti utili (più i capi dei loro team) e assegna i compiti.
3. Ognuno torna alla sua scrivania a lavorare. A ogni progresso la squadra torna in sala riunioni e lo condivide,
   così tutti sono aggiornati.
4. **Nessuno inventa.** Se a un agente manca un'informazione, prima guarda le risposte che hai già dato a un collega,
   poi può consultare un collega, e solo se serve sale all'attico a chiederla a te. La domanda compare in
   «Domande per lei»: rispondi in una riga, oppure premi «Non lo so». Le tue risposte restano nella memoria
   dell'Azienda, così nessuno ti fa due volte la stessa domanda.
5. I capi rivedono il lavoro del loro team, Jarvis scrive la relazione finale e la squadra chiude la riunione.
6. Viene creato il **PDF** della relazione e l'incarico finisce nell'**Archivio** (tasto in alto o piano terra),
   con la richiesta originale e il PDF da scaricare. Il PDF si apre con la **risposta diretta alla sua domanda**
   (cosa fare, cosa scegliere, quanto costa, quando); seguono sintesi, lavoro di ogni agente, revisioni e verbale.
   La stessa risposta arriva su Telegram insieme al PDF.

**Lavora anche a pagina chiusa.** Gli incarichi li porta avanti il *Regista*, un piccolo servizio gratuito di
Cloudflare (Durable Object) che si sveglia da solo. Puoi dare l'incarico e chiudere tutto: la squadra si ferma solo
quando serve una tua risposta, segnalata dal numero sul tasto *Azienda*. Quando riapri la pagina vedi gli omini
riprendere da dove erano, e a fine lavoro il PDF è già in archivio.

**Assunzioni e nuovi team li progetta Jarvis.** Tu chiedi («Jarvis, assumi un esperto di contabilità», «crea un team
Finanza», oppure «+ Assumi» su un piano e «Nuovo team»), Jarvis decide nome, ruolo, piano e istruzioni e ti presenta
una proposta: *Approva*, *Rifiuta* o *Chiedi modifiche* (anche a voce: «approvo», «no»). Se durante un incarico
manca una competenza, Jarvis si ferma e ti propone lui l'assunzione. Per cambiare un agente apri la sua scheda e dì
a Jarvis cosa vuoi diverso: ti prepara la nuova versione da approvare.

Clicca un omino per parlargli direttamente o leggerne le istruzioni.
Il tasto «Velocità» accelera le animazioni.

## Messa online (una volta sola, circa 15 minuti)

### 1. Metti il codice su GitHub
1. Su [github.com](https://github.com) premi **+** in alto a destra → **New repository**.
2. Nome: `J.A.R.V.I.S.` (o quello che preferisci). Scegli **Private**. Premi **Create repository**.
3. Nella pagina che si apre clicca **uploading an existing file**.
4. Trascina **tutto il contenuto** della cartella `jarvis` (le cartelle `public` e `src` e i file `wrangler.jsonc`,
   `package.json`, `README.md`, `.gitignore`). Premi **Commit changes**.

### 2. Collega GitHub a Cloudflare
1. Su [dash.cloudflare.com](https://dash.cloudflare.com) apri **Workers & Pages** (menu *Compute*) → **Create**.
2. Scegli **Import a repository** → **Connect GitHub** e autorizza l'accesso al repository `jarvis`.
3. Seleziona `jarvis`, lascia le impostazioni proposte (comando di deploy `npx wrangler deploy`) e premi **Deploy**.
4. Al termine Cloudflare ti mostra l'indirizzo, tipo `https://jarvis.tuonome.workers.dev`.

La memoria (KV) e il cervello di Cloudflare vengono collegati da soli al primo deploy.

### 3. Imposta la password (obbligatoria)
1. Nel Worker `jarvis` apri **Settings** → **Variables and Secrets** → **Add**.
2. Tipo **Secret**, nome `JARVIS_PASSWORD`, valore: una password lunga che sai solo tu. Salva.
3. Apri l'indirizzo del sito, inserisci la password: ecco Jarvis.

### 4. Chiavi gratuite per un cervello più bravo (consigliate)
Aggiungile come **Secret** nello stesso punto:

| Nome | Dove si prende |
|---|---|
| `GEMINI_API_KEY` | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| `MISTRAL_API_KEY` | [console.mistral.ai](https://console.mistral.ai) → piano gratuito *Experiment* (serve solo il numero di telefono, niente carta) → API Keys |
| `OPENAI_API_KEY` | solo con **ChatGPT Pro**, che include crediti API mensili: [platform.openai.com](https://platform.openai.com) → collega l'organizzazione al piano Pro → API keys. Lascia **spento** l'*Auto recharge*: finiti i crediti si ferma, non addebita nulla. Dà anche la voce di riserva quando finisce quella di Google |

| `NVIDIA_API_KEY` | [build.nvidia.com](https://build.nvidia.com) → accedi (programma sviluppatori NVIDIA, gratuito, verifica col telefono) → *Get API Key*. Modelli aperti (Nemotron, DeepSeek…), 40 richieste al minuto |
| `OPENROUTER_API_KEY` | [openrouter.ai/keys](https://openrouter.ai/keys): usa il «router gratuito», circa 50 richieste al giorno. Riserva di emergenza |

Ordine dei cervelli: Gemini → OpenAI → Mistral → NVIDIA → OpenRouter → Cloudflare. (GitHub Models è stato chiuso da GitHub il 30/7/2026.) Se uno è esaurito passa al successivo.
**Privacy dei cervelli.** Jarvis manda ai cervelli anche ciò che sa di te (memoria, agenda, finanze, salute, diario).
Mistral gratuito, NVIDIA e i modelli gratuiti di OpenRouter possono usare i dati per addestrare i modelli: per questo
sono **esclusi finché non li spunti** in Collegamenti → Cervelli. Per Mistral puoi prima spegnere l'addestramento
(console.mistral.ai → Admin Console → Privacy) e poi spuntarlo. Gemini (in Europa), OpenAI e
Cloudflare non addestrano sui tuoi dati. In ogni caso: niente dati di lavoro riservati in Jarvis.

### 5. Come ti chiama Jarvis
Su GitHub apri `wrangler.jsonc`, premi la matita ✏️, scrivi il tuo nome in `"NOME": ""` (e se vuoi cambia `"TITOLO"`),
poi **Commit changes**. Cloudflare aggiorna il sito da solo in un minuto.

## Come si aggiorna
Ogni modifica salvata su GitHub viene pubblicata automaticamente da Cloudflare. Per le fasi successive basta
sostituire i file indicati.

**Prove automatiche.** `npm test` (o la GitHub Action «Prove», a ogni modifica) fa girare le prove in `tests/` con Cloudflare,
Gemini e Telegram simulati: un incarico completo (domande, allegati, controllo finale, PDF, giudizio, lezioni, approfondimenti, Telegram),
il lavoro a fasi del Team Tribunale, le entrate e uscite periodiche e la coerenza dei team preparati. Non servono chiavi.

## Limiti del piano gratuito
- Cloudflare AI: 10.000 "neuroni" al giorno (alcune decine di risposte). Un incarico dell'Azienda usa da 5 a 20
  chiamate al cervello: per l'Azienda **la chiave gratuita di Gemini è praticamente indispensabile, meglio se affiancata da Mistral**.
- Memoria KV: 1.000 scritture al giorno, più che sufficienti per appunti e agenti.

## Come è fatto
| File | Cosa fa |
|---|---|
| `public/index.html` | la pagina: nucleo animato, chat, voce, Azienda, appunti |
| `src/worker.js` | il cervello: password, motori AI, chat e il Regista che porta avanti gli incarichi |
| `src/pdf.js` | crea la relazione in PDF |
| `src/qualita.js` | il controllo dei punti aperti nelle consegne |
| `src/periodiche.js` | entrate e uscite periodiche, previsione di fine mese |
| `src/proposte-pronte.js` | i team preparati da approvare |
| `tests/` | le prove automatiche (`npm test`) |
| `src/collegamenti.js` | ricerca web, Google, Shelly, Telegram |
| `src/agenda.js` | promemoria, briefing, liste, sentinelle, incarichi ricorrenti, documenti |
| `public/google/Codice.gs` | lo script da incollare su script.google.com |
| `src/azienda.js` | l'organigramma di partenza: team, agenti e le loro istruzioni |
| `wrangler.jsonc` | la configurazione per Cloudflare |

## Crediti
Ispirato al progetto [jarvis-base](https://github.com/AndreaBuzzatti/jarvis-base) di Andrea Buzzatti (licenza MIT),
da cui riprende lo stile del nucleo animato, le icone e l'idea del cervello a più motori.
Font [Orbitron](https://fonts.google.com/specimen/Orbitron) e [Rajdhani](https://fonts.google.com/specimen/Rajdhani) (OFL).
Progetto amatoriale non collegato a Marvel o Disney.
