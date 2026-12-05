// Armadio virtuale del Team Stile: i capi riconosciuti dalle foto, gli outfit per ogni occasione (con meteo e impegni del giorno)
// e cosa è stato indossato di recente, per non ripetersi.

export const ARMADIO_VUOTO = () => ({ capi: [], outfit: [] });
export const TIPI = ["giacca", "blazer", "cappotto", "giubbotto", "camicia", "polo", "t-shirt", "maglione", "felpa", "gilet", "pantaloni", "jeans", "chino",
  "bermuda", "tuta", "abito", "completo", "gonna", "scarpe", "sneakers", "stivali", "cintura", "cravatta", "sciarpa", "cappello", "orologio", "borsa", "accessorio", "altro"];
export const STILI = ["formale", "business", "smart casual", "casual", "sportivo", "elegante"];
export const STAGIONI = ["primavera", "estate", "autunno", "inverno"];
const pick = (v, lista, base) => { const x = String(v || "").toLowerCase().trim(); return lista.includes(x) ? x : base; };

export async function riconosciCapi(env, base64, mime, k, guarda) {
  const t = await guarda(env, base64, mime,
    "Guarda la foto: ci sono uno o più capi d'abbigliamento, scarpe o accessori. Per ognuno rispondi con JSON: " +
    `{"capi":[{"nome":"descrizione breve e riconoscibile, es. camicia bianca Oxford, blazer blu navy","tipo":"uno tra ${TIPI.join(", ")}","colore":"colore principale",` +
    `"colori":["eventuali altri colori"],"fantasia":"tinta unita|righe|quadri|fantasia|stampa","materiale":"se riconoscibile","stile":"uno tra ${STILI.join(", ")}",` +
    `"stagioni":["tra ${STAGIONI.join(", ")}"],"note":"marca se visibile, vestibilità, dettagli utili per abbinarlo"}]}. Se non vedi vestiti rispondi {"capi":[]}.`,
    "Sei un consulente d'immagine esperto: riconosci capi, tessuti e stili con precisione. Rispondi solo con un oggetto JSON valido.");
  const s = String(t || "").replace(/```(?:json)?/g, ""), i = s.indexOf("{"), f = s.lastIndexOf("}");
  let d = null; try { d = JSON.parse(s.slice(i, f + 1)); } catch { return { errore: "Non riesco a riconoscere il capo: provi con una foto più luminosa, su sfondo semplice." }; }
  const capi = (Array.isArray(d?.capi) ? d.capi : []).slice(0, 8).map(c => pulisciCapo(c, k)).filter(c => c.nome);
  return capi.length ? { capi } : { errore: "Nella foto non vedo capi d'abbigliamento." };
}
export function pulisciCapo(c, k, vecchio = {}) {
  return { id: vecchio.id || k.idNuovo(), nome: k.pulisci(c.nome ?? vecchio.nome ?? "", 80), tipo: pick(c.tipo ?? vecchio.tipo, TIPI, "altro"),
    colore: k.pulisci(c.colore ?? vecchio.colore ?? "", 30).toLowerCase(), colori: (Array.isArray(c.colori) ? c.colori : vecchio.colori || []).slice(0, 4).map(x => k.pulisci(x, 20).toLowerCase()),
    fantasia: k.pulisci(c.fantasia ?? vecchio.fantasia ?? "", 20), materiale: k.pulisci(c.materiale ?? vecchio.materiale ?? "", 40), stile: pick(c.stile ?? vecchio.stile, STILI, "casual"),
    stagioni: (Array.isArray(c.stagioni) ? c.stagioni : vecchio.stagioni || []).map(x => pick(x, STAGIONI, null)).filter(Boolean),
    note: k.pulisci(c.note ?? vecchio.note ?? "", 200), indossato: vecchio.indossato || null, volte: vecchio.volte || 0, inLavaggio: c.inLavaggio ?? vecchio.inLavaggio ?? false,
    aggiunto: vecchio.aggiunto || k.oraItalia().breve.slice(0, 10) };
}
const descrivi = c => `${c.id} | ${c.tipo} | ${c.nome} | ${c.colore}${c.colori.length ? " + " + c.colori.join("/") : ""} | ${c.fantasia || "-"} | ${c.stile} | ${c.stagioni.join("/") || "tutte"}${c.indossato ? " | indossato il " + c.indossato : ""}`;

// outfit per un'occasione: il cervello sceglie solo tra i capi veri (per id)
export async function proponiOutfit(env, armadio, { occasione, quando, meteo, impegni, profilo }, k) {
  const disponibili = armadio.capi.filter(c => !c.inLavaggio);
  if (disponibili.length < 2) return { errore: "Nell'armadio ci sono troppo pochi capi: carichi le foto dei suoi vestiti (anche più capi per foto)." };
  const r = await k.pensaJson(env, "Sei Bianca, consulente d'immagine e stylist del Team Stile: abbinamenti impeccabili, adatti all'occasione e al dress code. Rispondi solo con JSON.",
    `OCCASIONE: ${occasione || "giornata normale"}\nQUANDO: ${quando}\nMETEO: ${meteo || "non noto"}\nIMPEGNI DEL GIORNO: ${impegni || "non noti"}\nCHI È IL TITOLARE: ${profilo || "uomo, lavora nel settore automotive (concessionaria)"}\n\n` +
    `ARMADIO (id | tipo | capo | colori | fantasia | stile | stagioni | ultimo uso):\n${disponibili.map(descrivi).join("\n")}\n\n` +
    "Componi 2 outfit completi (capospalla se serve per il meteo, sopra, sotto, scarpe, accessori) usando SOLO i capi dell'elenco, con i loro id. " +
    "Rispetta il dress code dell'occasione, il meteo e la stagione; evita i capi indossati negli ultimi 2 giorni se possibile; spiega in breve perché funziona. " +
    "Se per l'occasione manca qualcosa di importante, dillo in «manca» (es. scarpe eleganti marroni). " +
    'JSON: {"outfit":[{"nome":"titolo breve","capi":["id",…],"perche":"1-2 frasi su abbinamento e dress code","consiglio":"un dettaglio (risvolto, cintura abbinata alle scarpe…)"}],"manca":["…"]}');
  const outfit = (Array.isArray(r?.dati?.outfit) ? r.dati.outfit : []).slice(0, 3).map(o => ({ nome: k.pulisci(o.nome || "Outfit", 60),
    capi: (Array.isArray(o.capi) ? o.capi : []).filter(id => disponibili.some(c => c.id === id)).slice(0, 8), perche: k.pulisci(o.perche || "", 300), consiglio: k.pulisci(o.consiglio || "", 200) })).filter(o => o.capi.length >= 2);
  if (!outfit.length) return { errore: r ? "Non riesco a comporre un outfit adatto con i capi caricati." : "Nessun cervello disponibile adesso." };
  return { proposta: { id: k.idNuovo(), occasione: k.pulisci(occasione || "giornata normale", 120), quando, outfit, manca: (Array.isArray(r.dati.manca) ? r.dati.manca : []).slice(0, 5).map(x => k.pulisci(x, 80)), creata: k.oraItalia().breve } };
}
export function testoOutfit(p, armadio) {
  const nome = id => armadio.capi.find(c => c.id === id)?.nome || "capo";
  return `Per «${p.occasione}» (${p.quando}):\n` + p.outfit.map((o, i) => `${i + 1}. ${o.nome}: ${o.capi.map(nome).join(", ")}. ${o.perche}${o.consiglio ? " Consiglio: " + o.consiglio : ""}`).join("\n") +
    (p.manca.length ? `\nDa valutare per il futuro: ${p.manca.join(", ")}.` : "");
}
export function contestoArmadio(a) {
  if (!a.capi.length) return "ARMADIO VIRTUALE: vuoto (il titolare deve ancora caricare le foto dei vestiti).";
  const per = {}; for (const c of a.capi) (per[c.tipo] ||= []).push(c.nome + (c.inLavaggio ? " (in lavaggio)" : ""));
  return "ARMADIO VIRTUALE:\n" + Object.entries(per).map(([t, v]) => `${t}: ${v.join(", ")}`).join("\n") +
    (a.outfit[0] ? `\nULTIMO OUTFIT PROPOSTO: ${a.outfit[0].occasione} — ${a.outfit[0].outfit.map(o => o.nome).join(" / ")}` : "");
}
// meteo semplice per il giorno (0 = oggi, 1 = domani) dalla posizione salvata
export async function meteoGiorno(pos, giorno) {
  if (!pos) return null;
  try {
    const d = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${pos.lat}&longitude=${pos.lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=Europe%2FRome&forecast_days=3`)).json();
    const i = Math.min(2, giorno), x = d.daily;
    return `min ${Math.round(x.temperature_2m_min[i])}°, max ${Math.round(x.temperature_2m_max[i])}°, pioggia ${x.precipitation_probability_max[i]}%, vento fino a ${Math.round(x.wind_speed_10m_max[i])} km/h`;
  } catch { return null; }
}
