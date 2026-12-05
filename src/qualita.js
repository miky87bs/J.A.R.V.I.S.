// Controlli di qualità sulle consegne dell'Azienda
// Una consegna è «aperta» se chiude con domande o rimandi invece che con un risultato (serve un'altra passata)
export function puntiAperti(t) {
  const s = String(t || "");
  const m = s.match(/\b(da (definire|verificare|confermare|decidere|stabilire)|chiedere al titolare|(il titolare|lei) (dovrebbe|deve|dovrà) (indicare|fornire|specificare|comunicare|farci sapere)|mi (serve|servono|servirebbe(ro)?) sapere|ci (faccia|fa) sapere|mi faccia sapere|fornisca|ci indichi|mi indichi|ci dica|mi dica|in attesa di (sue|vostre) (informazioni|indicazioni)|non (abbiamo|ho) (ancora )?(le )?informazioni)/i);
  if (m) return "«" + m[0] + "»";
  const domande = s.split(/\n/).filter(r => /\?\s*$/.test(r.trim())).length;
  return domande >= 2 ? "domande al titolare" : null;
}
