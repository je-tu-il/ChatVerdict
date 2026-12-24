/* Captures d'écran : le téléphone lit le texte et sa position, on en déduit qui parle.
   Une ligne lue : { text, x, y, w, h }, en fractions de l'image, origine en haut à gauche. */
const TIME = /(?:^|\s)\d{1,2}\s?[:h.]\s?\d{2}(?:\s?[ap]m)?\s*(?:[✓✔vV\/]{0,3})?\s*$/i;
const LABEL = /^(?:lu|vu|distribué|envoyé|modifié|remis|read|seen|delivered|en ligne|online|aujourd['’]hui|hier|today|yesterday|imessage|sms|message|écrire un message|messages? non lus?|\d+ messages? non lus?|répondre|transféré|(?:lun|mar|mer|jeu|ven|sam|dim)\w*\.?(?:\s.*\d.*)?|\d{1,2}\s\p{L}+\.?(?:\s\d{4})?(?:\sà.*)?|vu (?:à|il y a|aujourd|hier).*|[^\p{L}\p{N}?!]+)$/iu;

export function readCapture(lines) {
  const all = lines.filter(l => l.text?.trim()).sort((a, b) => a.y - b.y || a.x - b.x);
  // L'en-tête porte le prénom ; l'heure et la batterie du téléphone sont au-dessus
  const name = all.filter(l => l.y > .035 && l.y < .125 && l.x < .75 && /\p{L}{2}/u.test(l.text) && !TIME.test(l.text) && !LABEL.test(l.text.trim()))
    .sort((a, b) => b.h - a.h)[0]?.text.replace(/^[<‹←\d\s]+|[>›\s]+$/g, '').trim() || null;
  const body = all.filter(l => l.y >= .125 && l.y + l.h <= .915).map(l => ({ ...l, text: l.text.replace(TIME, '').trim() })).filter(l => l.text && !LABEL.test(l.text));
  const edge = Math.min(.2, ...body.map(l => l.x));
  const out = [];
  let last = null;
  for (const l of body) {
    const me = l.x > edge + .07;
    // Deux lignes de la même bulle se touchent presque
    if (last && last.me === me && l.y - last.bottom < l.h * .75) { last.text += ' ' + l.text; last.bottom = l.y + l.h; continue; }
    last = { me, text: l.text, bottom: l.y + l.h };
    out.push(last);
  }
  return { name, messages: out.map(({ me, text }) => ({ me, text })) };
}

/* Assemble les captures dans l'ordre et retire la partie répétée entre deux images */
export function joinCaptures(captures) {
  const key = m => m.me + m.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  let all = [];
  for (const { messages } of captures) {
    let same = Math.min(all.length, messages.length);
    while (same && !all.slice(-same).every((m, i) => key(m) === key(messages[i]))) same--;
    all = all.concat(messages.slice(same));
  }
  const name = captures.find(c => c.name)?.name?.slice(0, 30) || 'L\'autre';
  return { name, messages: all.map(m => ({ sender: m.me ? 'Moi' : name === 'Moi' ? 'L\'autre' : name, text: m.text, at: null })) };
}
