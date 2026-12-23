/* Verdict. Repose uniquement sur ce qui est écrit : mots blessants, gestes d'apaisement, temps de réponse. */

// Bornes de mots compatibles avec les accents français
const re = s => new RegExp(String.raw`(?<![\p{L}])(?:${s})(?![\p{L}])`, 'iu');
export const HARSH = [
  ['Insulte', 30, re("ferme[- ]la|ta gueule|t'?es (?:vraiment )?(?:nul|nulle|con|conne|débile|ridicule|pathétique)|connard|connasse|abruti|abrutie|dégage|casse[- ]toi|tu me dégoûtes")],
  ['Fait douter l\'autre', 25, re("tu te fais des films|t'?es (?:fou|folle|parano|malade)|j'?ai jamais dit (?:ça|ca)|tu inventes|tu exagères|t'?exagères|dans ta tête")],
  ['Culpabilise', 20, re("si tu m'?aimais|après tout ce que j'?ai fait|tu (?:ne )?penses qu'?à toi|tu t'?en fous|je sers à rien")],
  ['Accuse en bloc', 12, re("tu (?:fais|dis|oublies|écoutes|réponds) (?:toujours|jamais)|(?:c'?est )?toujours pareil|comme d'?habitude")],
  ['Ferme la discussion', 12, re("pas mon problème|laisse tomber|fais ce que tu veux|comme tu veux|peu importe|parler à un mur|j'?ai pas le temps pour")]
];
const KIND = re("je suis désolée?|désolée?|pardon|excuse[- ]moi|t'?as raison|tu as raison|je comprends|on en parle calmement|je t'?aime|merci|prends soin|je suis là");
const HOUR = 3600e3;

const median = a => a.length ? a.sort((x, y) => x - y)[a.length >> 1] : null;

export function analyze(messages) {
  const count = {};
  for (const m of messages) count[m.sender] = (count[m.sender] || 0) + 1;
  const pair = Object.keys(count).sort((a, b) => count[b] - count[a]).slice(0, 2);
  if (pair.length < 2) return null;
  const list = messages.filter(m => pair.includes(m.sender));
  const side = Object.fromEntries(pair.map(n => [n, { name: n, messages: 0, words: 0, harsh: 0, kind: 0, starts: 0, delays: [] }]));
  const proofs = [];
  let spark = null;
  list.forEach((m, i) => {
    const s = side[m.sender], prev = list[i - 1];
    s.messages++; s.words += m.text.split(/\s+/).length;
    if (m.at && prev?.at) {
      const gap = m.at - prev.at;
      if (gap > 6 * HOUR) s.starts++;
      else if (prev.sender !== m.sender) s.delays.push(gap);
    } else if (m.at && !prev) s.starts++;
    // Un même message ne compte qu'une fois, pour sa phrase la plus dure
    const hit = HARSH.find(([, , r]) => r.test(m.text));
    if (hit) { s.harsh += hit[1]; const p = { who: m.sender, why: hit[0], weight: hit[1], text: m.text, at: m.at }; proofs.push(p); spark ||= p; }
    if (KIND.test(m.text)) s.kind++;
  });
  const [a, b] = pair.map(n => side[n]);
  // S'excuser réduit sa part, dans la limite de la moitié
  const load = s => s.harsh * (1 - Math.min(.5, s.kind * .1)) + (spark?.who === s.name ? 8 : 0);
  const la = load(a), lb = load(b), total = la + lb;
  // Peu d'indices : le verdict reste proche de l'égalité
  const share = Math.round(50 + 45 * (la - lb) / (total + 25));
  a.fault = share; b.fault = 100 - share;
  for (const s of [a, b]) s.delay = median(s.delays);
  const [worst, best] = a.fault >= b.fault ? [a, b] : [b, a];
  const verdict = !total ? 'calm' : worst.fault < 56 ? 'even' : 'one';
  return { sides: [a, b], worst, best, verdict, spark, count: list.length, others: Object.keys(count).length - 2,
    proofs: proofs.sort((x, y) => y.weight - x.weight).slice(0, 6) };
}

/* Derniers échanges, comptés depuis le dernier message */
export function since(messages, days) {
  const end = messages.at(-1)?.at;
  return !days || !end ? messages : messages.filter(m => m.at && m.at > end - days * 24 * HOUR);
}
