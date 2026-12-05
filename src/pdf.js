// Generatore della relazione in PDF, senza librerie: testo Helvetica standard, A4, impaginazione automatica.
// Restituisce il file già codificato in base64, pronto da archiviare.

const LARG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,
  667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,
  556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];

export const latino = t => String(t || "").replace(/[‘’]/g, "'").replace(/[“”«»]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...")
  .replace(/[•·]/g, "-").replace(/€/g, "EUR").replace(/\t/g, "  ").replace(/\r/g, "").replace(/[^\x0A\x20-\x7E\xA0-\xFF]/g, "");

function larghezza(t, size, grassetto) {
  let w = 0;
  for (const ch of t) { const b = ch.normalize("NFD").charCodeAt(0); w += (b >= 32 && b <= 126) ? LARG[b - 32] : 556; }
  return w * size / 1000 * (grassetto ? 1.07 : 1);
}

function avvolgi(t, size, grassetto, max) {
  const righe = [];
  for (const par of latino(t).split("\n")) {
    let r = "";
    for (let parola of par.split(/ +/)) {
      while (larghezza(parola, size, grassetto) > max) {
        let k = parola.length;
        while (k > 1 && larghezza(parola.slice(0, k), size, grassetto) > max) k--;
        if (r) { righe.push(r); r = ""; }
        righe.push(parola.slice(0, k)); parola = parola.slice(k);
      }
      const prova = r ? r + " " + parola : parola;
      if (larghezza(prova, size, grassetto) > max && r) { righe.push(r); r = parola; } else r = prova;
    }
    righe.push(r);
  }
  return righe;
}

export function creaPDF(p, az, titolare) {
  const PW = 595.28, PH = 841.89, M = 51, L = PW - 2 * M, pagine = [];
  const agente = id => az.agenti.find(x => x.id === id);
  const nome = id => id === "jarvis" ? "Jarvis" : (agente(id)?.nome || id);
  let c, y;
  const esc = t => t.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const col = rgb => rgb.map(v => (v / 255).toFixed(3)).join(" ");
  const nuova = () => { c = []; pagine.push(c); y = PH - 56; };
  const riga = (t, x, yy, size, font, rgb) => c.push(`BT /${font} ${size} Tf ${col(rgb)} rg ${x.toFixed(2)} ${yy.toFixed(2)} Td (${esc(t)}) Tj ET`);
  const scrivi = (t, size = 11, font = "F1", rgb = [25, 30, 40], dopo = 6) => {
    for (const r of avvolgi(t, size, font === "F2", L)) { if (y < 60) nuova(); riga(r, M, y, size, font, rgb); y -= size * 1.38; }
    y -= dopo;
  };
  const titolo = t => { if (y < 110) nuova(); y -= 8; c.push(`${col([27, 134, 217])} rg ${M} ${(y + 16).toFixed(2)} 40 2 re f`); scrivi(t, 13, "F2", [11, 60, 110], 4); };

  nuova();
  c.push(`${col([4, 17, 32])} rg 0 ${PH - 96} ${PW} 96 re f`);
  riga("J.A.R.V.I.S.  -  RELAZIONE", M, PH - 46, 20, "F2", [46, 168, 255]);
  riga(latino("Azienda di " + (titolare || "Titolare") + "  -  " + (p.relazione?.data || p.aggiornato || "")), M, PH - 72, 10, "F1", [200, 225, 245]);
  y = PH - 132;
  scrivi(p.relazione?.titolo || p.titolo, 18, "F2", [10, 20, 35], 10);
  titolo("Richiesta del titolare"); scrivi(p.richiesta);
  if (p.allegati?.length) scrivi("Allegati: " + p.allegati.map(a => a.nome).join(", "), 10, "F3", [70, 80, 95], 4);
  if (p.relazione?.risposta) { titolo("Risposta alla sua domanda"); scrivi(p.relazione.risposta, 12, "F1", [10, 20, 35], 8); }
  const cop = p.relazione?.copertura;
  if (cop?.length) {
    const mancano = cop.filter(x => !x.coperta);
    scrivi(mancano.length ? `Controllo di Jarvis: coperte ${cop.length - mancano.length} parti su ${cop.length} della richiesta. Senza risposta completa: ${mancano.map(x => x.parte).join("; ")}.`
      : `Controllo di Jarvis: la risposta copre tutte le ${cop.length} parti della richiesta (${cop.map(x => x.parte).join("; ")}).`, 9, "F3", mancano.length ? [150, 80, 0] : [40, 110, 60], 6);
  }
  for (const x of p.approfondimenti || []) { titolo("Approfondimento: " + x.domanda.slice(0, 90)); if (x.domanda.length > 90) scrivi(x.domanda, 10, "F3", [70, 80, 95], 2); scrivi(x.risposta);
    if (x.fonti?.length) scrivi("Fonti: " + x.fonti.map(f => f.titolo + " " + f.url).join("; "), 9, "F3", [70, 80, 95], 4); }
  titolo("Squadra"); scrivi(p.partecipanti.map(id => { const a = agente(id); return a ? `${a.nome} (${a.ruolo})` : id; }).join(", "));
  if (p.relazione?.sintesi) { titolo("Sintesi di Jarvis"); scrivi(p.relazione.sintesi); }
  for (const k of p.compiti) {
    const a = agente(k.agente) || { nome: k.agente, ruolo: "" };
    titolo(`${a.nome} - ${a.ruolo}`); scrivi("Compito: " + k.compito, 10, "F3", [70, 80, 95], 4); scrivi(k.risultato || "Nessun risultato.");
  }
  for (const r of p.revisioni || []) { titolo("Revisione di " + nome(r.capo)); scrivi(r.testo); }
  const qa = p.domande.filter(q => q.stato === "risposta");
  if (qa.length) { titolo("Domande e risposte del titolare"); for (const q of qa) { scrivi(nome(q.agente) + ": " + q.testo, 10, "F2", [40, 50, 65], 1); scrivi(q.risposta, 10); } }
  if (p.relazione?.prossimiPassi?.length) { titolo("Prossimi passi"); p.relazione.prossimiPassi.forEach((x, i) => scrivi(`${i + 1}. ${x}`, 11, "F1", [25, 30, 40], 2)); }
  titolo("Verbale delle riunioni");
  for (const v of p.verbale.filter(v => v.tipo !== "sistema")) scrivi(`${v.ora}  ${v.chi === "Titolare" ? (titolare || "Titolare") : v.chi}: ${v.testo}`, 9, "F1", [60, 70, 85], 2);
  pagine.forEach((pg, i) => pg.push(`BT /F1 8 Tf ${col([140, 150, 160])} rg ${(PW - M - 60).toFixed(2)} 28 Td (Pagina ${i + 1} di ${pagine.length}) Tj ET`));

  // assemblaggio del file
  const ogg = [], base = 6;
  ogg[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  ogg[2] = `<< /Type /Pages /Count ${pagine.length} /Kids [${pagine.map((_, i) => (base + i * 2) + " 0 R").join(" ")}] >>`;
  ogg[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  ogg[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  ogg[5] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>";
  pagine.forEach((pg, i) => {
    const flusso = pg.join("\n");
    ogg[base + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${base + i * 2 + 1} 0 R >>`;
    ogg[base + i * 2 + 1] = `<< /Length ${flusso.length} >>\nstream\n${flusso}\nendstream`;
  });
  let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const pos = [];
  for (let i = 1; i < ogg.length; i++) { pos[i] = out.length; out += `${i} 0 obj\n${ogg[i]}\nendobj\n`; }
  const xref = out.length;
  out += `xref\n0 ${ogg.length}\n0000000000 65535 f \n` + pos.slice(1).map(x => String(x).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<< /Size ${ogg.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return btoa(out);
}
