/* Verdict calculé sur le téléphone, sans rien envoyer.
   1. Chaque message est comparé à des familles de phrases blessantes, pondérées ; un petit modèle local
      (tone.js) juge le ton des autres.
   2. Le contexte corrige le poids : blague, citation, riposte, premier coup.
   3. Le comportement compte aussi : questions ignorées, réponses sèches, silences, excuses, relances.
   4. Ce qui reste ambigu part dans « doubts », la seule chose qu'une IA aurait à relire. */

const re = s => new RegExp(String.raw`(?<![\p{L}])(?:${s})(?![\p{L}])`, 'iu');
const T = "t'?(?:es|est|as été)|tu es|tes";
export const HARSH = [
  ['threat', 'Menace', 40, re("je vais te (?:tuer|frapper|démolir|détruire|faire payer)|tu vas (?:le )?(?:regretter|payer|voir)|je sais où tu (?:habites|es)|(?:sinon|ou) je (?:te quitte|pars|balance|publie|dis tout)|gare à toi|you(?:'ll| will) regret (?:this|it)|watch yourself")],
  ['insult', 'Insulte', 30, re(`(?:ferme|ferm)[- ]?la|(?:ta|tg) ?gueule|tg|ntm|fdp|(?:${T}) (?:vraiment |trop |juste |qu'?une? )*(?:nul|nulle|con|conne|débile|ridicule|pathétique|bête|stupide|minable|merde|pauvre type)|connard|connasse|conn?asse|abruti|abrutie|salope|salaud|pute|enfoiré|enflure|crétin|crétine|idiot|idiote|dégage|casse[- ]toi|va te faire|tu me dégoûtes|pauvre (?:con|conne|fille|type|mec)|shut up|you(?:'re| are) (?:so )?(?:stupid|pathetic|an idiot|a jerk|useless|ridiculous)|get lost`)],
  ['contempt', 'Méprise', 24, re("tu fais pitié|tu me fais pitié|t'?as rien compris|tu comprends (?:jamais )?rien|grandis un peu|t'?es pas capable|tu sers à rien|personne (?:ne )?(?:t'?aime|te supporte)|heureusement que je suis là|qui voudrait de toi|bravo champion|cause toujours|grow up|you never understand anything|who would put up with you")],
  ['doubt', 'Fait douter l\'autre', 25, re(`tu te fais des films|(?:${T}) (?:fou|folle|parano|malade|hystérique|trop sensible)|j'?ai jamais (?:dit|fait) (?:ça|ca)|tu inventes|t'?inventes|t'?exagères|tu exagères|dans ta tête|tu délires|ça s'?est pas passé comme ça|c'?était une blague|tu prends tout mal|you(?:'re| are) (?:overreacting|making (?:this|it) up|imagining things|crazy|paranoid|too sensitive)|i never said that|it was just a joke`)],
  ['guilt', 'Culpabilise', 20, re("si tu m'?aimais|après tout ce que j'?ai fait|tu (?:ne )?penses qu'?à (?:toi|ta gueule)|tu t'?en (?:fous|fiches)|je sers à rien|c'?est (?:de )?ta faute|à cause de toi|tu me rends (?:fou|folle|malade)|tu gâches tout|merci pour rien|j'?espère que t'?es content(?:e)?|if you really loved me|after everything i(?:'ve| have) done|you only think about yourself|you don'?t even care|it(?:'s| is) all your fault|you ruin everything")],
  ['control', 'Contrôle', 20, re("t'?es avec qui|avec qui (?:t'?es|tu es|tu parles)|c'?est qui (?:lui|elle|ce mec|cette fille|ce gars)|montre(?:[- ]moi)? ton (?:tel|téléphone)|envoie(?:[- ]moi)? ta (?:loc|localisation|position)|je t'?interdis|t'?as pas le droit|tu (?:sors|iras|vas) pas|pourquoi t'?es en ligne|je t'?ai vue? en ligne|supprime[- ](?:le|la)|bloque[- ](?:le|la)|who are you with|show me your phone|send me your location|why are you online|i forbid you")],
  ['blame', 'Accuse en bloc', 12, re("tu (?:me |m'?|te |t'?)?(?:fais|dis|oublies|écoutes|écoute|réponds|comprends|penses|aides|demandes)(?: \\p{L}+)? (?:toujours|jamais)|t'?(?:es|as|oublies|écoutes) (?:toujours|jamais)|(?:c'?est )?toujours pareil|toujours la même chose|comme d'?hab(?:itude)?|une fois de plus|encore une fois tu|you (?:never|always) (?:listen|answer|reply|care|forget|help|ask|nag)|it(?:'s| is) always the same|as usual|once again you")],
  ['wall', 'Ferme la discussion', 12, re("pas mon problème|laisse[- ]?(?:tomber|moi)|fais ce que tu veux|comme tu veux|fais comme tu veux|peu importe|parler à un mur|j'?ai pas (?:le temps|envie) (?:pour|de)|m'?en (?:fous|fiche|bats les couilles)|osef|balec|j'?ai rien à te dire|fin de (?:la )?discussion|c'?est bon (?:stop|arrête|lâche)|lâche[- ]moi|arrête de me parler|on en reparlera pas|not my problem|forget it|do whatever you want|like talking to a wall|i don'?t care anymore|end of discussion|leave me alone")]
];
/* Repéré par le modèle local (tone.js), pas par une phrase connue : on est moins sûr, donc plus léger */
const TONE = ['tone', 'Ton agressif', 15], SURE = .7;
export const LABEL = Object.fromEntries([...HARSH, TONE].map(([k, l]) => [k, l]));

const REAL_SORRY = re("je suis (?:vraiment |tellement )?désolée?|désolée?|dsl|pardon|excuse[- ]moi|je m'?excuse|c'?est (?:de )?ma faute|j'?ai eu tort|t'?as raison|tu as raison|i(?:'m| am) (?:really |so )?sorry|sorry for|my bad|i apologize|you(?:'re| are) right|i was wrong");
const FAKE_SORRY = re("(?:désolée?|dsl|pardon|je m'?excuse|sorry|apologize)[^.!?\\n]{0,24}(?:mais|but|si tu (?:l'?as|t'?es|prends|le prends)|que tu (?:le )?prennes|if you (?:took|felt))");
const LOVE = re("je t'?aime|jtm|tu me manques|mon (?:amour|coeur|cœur|bébé)|ma (?:chérie|puce|belle)|chérie?|prends soin|je suis là|bisous?|merci|fière? de toi|bonne nuit|hâte de te voir|bravo|i love you|love you|miss you|thank you|thanks|sweetheart|good night|proud of you");
const REPAIR = re("je comprends|on en parle|on peut (?:en )?parler|je t'?écoute|explique[- ]moi|dis[- ]moi ce qui|on se calme|je veux pas qu'?on se (?:dispute|prenne)|qu'?est[- ]ce que je peux faire|on trouve une solution|t'?es d'?accord|tu en penses quoi|i understand|let(?:'s| us) (?:talk|calm down)|i(?:'m| am) listening|can we talk|how can we fix|what do you think");
const JOKE = /mdr+|ptdr+|\blol\b|haha|hihi|xptdr|😂|🤣|😜|😅|😹|je (?:rigole|plaisante|blague)|just kidding|\bjk\b/i;
const QUOTE = /(?:tu m'?(?:as|avais)|il m'?a|elle m'?a|tu me|quand tu|on m'?a) (?:dit|traitée?|dis|traites|appelée?|écrit)|(?:you|he|she) (?:called me|told me)|[«"“]/i;
/* « Le prof est un connard » : on parle de quelqu'un d'autre */
const THIRD = re("(?:ils?|elles?|(?:le|la|mon|ma|ce|cette|son|sa) \\p{L}+) (?:est|était|sont|étaient)"), YOU = re("tu|toi|te|ta|ton|tes|t['’]\\p{L}+|you|your|you're");
const DRY = /^(?:ok(?:ay)?|oui|non|ouais|mouais|nn|k+|bref|super|cool|bah|rien|si tu veux|d'accord|dac|hm+|fine|whatever|sure|yep|nope|👍|🙄|😒)[ .!]*$/iu;
const HOUR = 3600e3;

const median = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null;
const words = s => (s.match(/[\p{L}\p{N}']+/gu) || []).length;
const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(n)));
const shouts = s => { const l = s.replace(/[^\p{L}]/gu, ''); return l.length >= 8 && l === l.toUpperCase() && l !== l.toLowerCase(); };

const blank = name => ({ name, messages: 0, words: 0, harsh: 0, hits: 0, byKind: {}, sorry: 0, fakeSorry: 0, love: 0, repair: 0,
  starts: 0, delays: [], asked: 0, ignored: 0, dry: 0, ghosts: 0, shouts: 0, doubles: 0, firstBlood: 0, longest: '' });

/* `tone` : note d'agressivité par texte (0 à 1), facultative */
export function analyze(messages, tone = null) {
  const count = {};
  for (const m of messages) count[m.sender] = (count[m.sender] || 0) + 1;
  const pair = Object.keys(count).sort((a, b) => count[b] - count[a]).slice(0, 2);
  if (pair.length < 2) return null;
  const list = messages.filter(m => pair.includes(m.sender));
  const side = Object.fromEntries(pair.map(n => [n, blank(n)]));
  const other = n => side[n === pair[0] ? pair[1] : pair[0]];
  const proofs = [], doubts = [], talks = [];
  let spark = null, talk = null;

  list.forEach((m, i) => {
    const s = side[m.sender], prev = list[i - 1], next = list[i + 1], n = words(m.text);
    const gap = m.at && prev?.at ? m.at - prev.at : 0;
    if (!talk || gap > 6 * HOUR) { talk = { from: i, at: m.at, hits: [], calmedBy: null }; talks.push(talk); if (m.at) s.starts++; }
    s.messages++; s.words += n;
    if (n > words(s.longest)) s.longest = m.text;
    if (m.at && prev?.at && prev.sender !== m.sender && gap <= 6 * HOUR) s.delays.push(gap);
    if (prev?.sender === m.sender && list[i - 2]?.sender === m.sender) s.doubles++;
    if (shouts(m.text)) s.shouts++;

    // L'autre a posé une question : y répond-on vraiment ?
    if (prev && prev.sender !== m.sender) {
      if (/\?\s*$/.test(prev.text)) {
        side[prev.sender].asked++;
        if (gap > 12 * HOUR) { s.ghosts++; s.ignored++; }
        else if (words(prev.text) >= 6 && DRY.test(m.text) && !/^(?:oui|non|ouais|nn)/i.test(m.text)) s.ignored++;
      }
      if (words(prev.text) >= 10 && DRY.test(m.text)) s.dry++;
    }

    const fake = FAKE_SORRY.test(m.text);
    if (fake) s.fakeSorry++; else if (REAL_SORRY.test(m.text)) { s.sorry++; if (talk.hits.length) talk.calmedBy ||= m.sender; }
    if (LOVE.test(m.text)) s.love++;
    if (REPAIR.test(m.text)) { s.repair++; if (talk.hits.length) talk.calmedBy ||= m.sender; }

    // Un même message ne compte qu'une fois, pour sa phrase la plus dure
    const hit = HARSH.find(([, , , r]) => r.test(m.text)) || (tone?.get(m.text) >= SURE ? TONE : null);
    if (!hit || (THIRD.test(m.text) && !YOU.test(m.text))) return;
    let weight = hit[2];
    const joke = JOKE.test(m.text) || (next && next.sender !== m.sender && JOKE.test(next.text));
    const quoted = QUOTE.test(m.text);
    if (joke || quoted) {
      weight *= quoted ? .1 : .25;
      doubts.push({ i, who: m.sender, text: m.text, why: joke ? 'blague ?' : 'citation ?', kind: hit[0] });
    }
    // Riposter reste blessant, mais moins que porter le premier coup
    const before = talk.hits.at(-1);
    if (before && before.who !== m.sender && i - before.i <= 6 && before.weight >= weight * .6) weight *= .7;
    if (shouts(m.text)) weight *= 1.25;
    if (weight < 4) return;
    const p = { i, who: m.sender, kind: hit[0], why: hit[1], weight, text: m.text, at: m.at };
    if (!talk.hits.length) { s.firstBlood++; p.first = true; spark ||= p; }
    talk.hits.push(p); proofs.push(p);
    s.harsh += weight; s.hits++; s.byKind[hit[0]] = (s.byKind[hit[0]] || 0) + weight;
  });

  const [a, b] = pair.map(n => side[n]);
  for (const s of [a, b]) {
    const o = other(s.name), per100 = 100 / Math.max(80, s.messages);
    s.delay = median(s.delays);
    s.toxicity = clamp(100 * (1 - Math.exp(-s.harsh * per100 / 110)));
    s.listening = o.asked >= 3 ? clamp(100 - 100 * s.ignored / o.asked - 40 * s.dry / Math.max(1, s.messages) - (s.byKind.wall || 0) / 4) : null;
    s.warmth = clamp(100 * (1 - Math.exp(-(s.love + s.repair * 1.5 + s.sorry) * per100 / 7)));
    // Part de tort : mots durs, coups portés en premier, indifférence. Une excuse sincère allège, « désolé mais » alourdit.
    const soft = s.ignored * 5 + s.dry * 3 + s.ghosts * 6 + s.shouts * 4 + s.fakeSorry * 8;
    s.load = (s.harsh + s.firstBlood * 7) * (1 - Math.min(.45, s.sorry * .12 + s.repair * .05)) + Math.min(soft, 40 + s.harsh);
    s.effort = 0;
  }
  const effort = s => s.words + s.starts * 25 + s.repair * 15;
  a.effort = clamp(100 * effort(a) / Math.max(1, effort(a) + effort(b))); b.effort = 100 - a.effort;

  const total = a.load + b.load, calm = !proofs.length && total < 12;
  const raw = total ? (a.load - b.load) / (total + 5) : 0;
  a.fault = calm ? 50 : clamp(50 + 47 * Math.sign(raw) * Math.abs(raw) ** .8, 4, 96); b.fault = 100 - a.fault;
  const [worst, best] = a.fault >= b.fault ? [a, b] : [b, a];
  const verdict = calm ? 'calm' : worst.fault <= 53 ? 'even' : worst.fault < 66 ? 'lean' : worst.fault < 82 ? 'one' : 'clear';
  const evidence = proofs.length + Math.min(3, a.ignored + b.ignored);
  const fights = talks.filter(t => t.hits.length >= 2 && new Set(t.hits.map(h => h.i)).size >= 2).map(t => {
    const by = n => t.hits.filter(h => h.who === n).reduce((x, h) => x + h.weight, 0);
    return { at: t.at, start: t.hits[0], peak: t.hits.reduce((x, h) => h.weight > x.weight ? h : x), harder: by(a.name) >= by(b.name) ? a.name : b.name, calmedBy: t.calmedBy, size: by(a.name) + by(b.name) };
  });
  const health = clamp(70 + (a.warmth + b.warmth) / 5 - (a.toxicity + b.toxicity) / 1.7 - fights.length * 2, 3, 97);
  return { sides: [a, b], worst, best, verdict, spark, health, fights: fights.sort((x, y) => y.size - x.size), timeline: timeline(list, proofs, pair),
    confidence: evidence >= 7 && list.length >= 40 ? 'solide' : evidence >= 3 ? 'moyenne' : 'faible',
    roles: roles(a, b), advice: [a, b].map(advise), doubts: doubts.slice(0, 12), count: list.length, others: Object.keys(count).length - 2,
    proofs: [...proofs].sort((x, y) => y.weight - x.weight).slice(0, 12) };
}

/* Tension dans le temps, en douze tranches au plus */
function timeline(list, proofs, pair) {
  const n = Math.min(12, Math.floor(list.length / 3));
  if (n < 4) return [];
  const first = list[0].at, last = list.at(-1).at, dated = first && last && last - first > HOUR;
  const slot = i => Math.min(n - 1, Math.floor(dated && list[i].at ? (list[i].at - first) / (last - first) * n : i / list.length * n));
  const out = Array.from({ length: n }, (_, k) => ({ at: dated ? first + (last - first) * k / n : null, a: 0, b: 0 }));
  for (const p of proofs) out[slot(p.i)][p.who === pair[0] ? 'a' : 'b'] += p.weight;
  return out;
}

/* Un rôle par personne, choisi là où l'écart avec l'autre est le plus net */
function roles(a, b) {
  const all = (s, o) => [
    [s.firstBlood - o.firstBlood, 'L\'allumette', `Porte le premier coup ${s.firstBlood} fois sur ${s.firstBlood + o.firstBlood}.`],
    [(s.sorry + s.repair) - (o.sorry + o.repair), 'Le pompier', `${s.sorry + s.repair} excuses ou gestes d'apaisement.`],
    [s.ignored + s.dry - o.ignored - o.dry, 'Le mur', `${s.ignored + s.dry} questions ou longs messages restés sans vraie réponse.`],
    [(s.words / Math.max(1, s.messages) - o.words / Math.max(1, o.messages)) / 4, 'Le romancier', `${Math.round(s.words / Math.max(1, s.messages))} mots par message en moyenne.`],
    [((s.delay || 0) - (o.delay || 0)) / (HOUR / 2), 'Le fantôme', 'Met nettement plus de temps à répondre.'],
    [(s.starts - o.starts) / 2, 'Le moteur', `Relance la discussion ${s.starts} fois.`],
    [(s.love - o.love) / 2, 'Le cœur tendre', `${s.love} mots doux ou mercis.`],
    [(s.doubles - o.doubles) / 5, 'La mitraillette', 'Envoie souvent plusieurs messages d\'affilée.']
  ].sort((x, y) => y[0] - x[0]);
  const ra = all(a, b)[0], rb = all(b, a).find(r => r[1] !== ra[1]);
  return [ra, rb].map(r => r[0] > .5 ? { name: r[1], why: r[2] } : null);
}

const ADVICE = {
  threat: 'Retire la menace. Aucune discussion ne tient tant qu\'elle est là.', insult: 'Excuse-toi pour le mot, sans ajouter « mais ».',
  contempt: 'Parle de ce qui s\'est passé, pas de la valeur de l\'autre.', doubt: 'Remplace « tu te fais des films » par « raconte-moi comment tu l\'as vécu ».',
  guilt: 'Demande clairement ce dont tu as besoin.', control: 'Dis ce qui t\'inquiète au lieu de demander des comptes.',
  blame: 'Oublie « toujours » et « jamais » : cite un seul fait, daté.', wall: 'Si tu as besoin d\'une pause, donne l\'heure à laquelle tu reviens en parler.',
  tone: 'Relis tes messages à voix haute : dirais-tu ça en face ?'
};
function advise(s) {
  const top = Object.entries(s.byKind).sort((x, y) => y[1] - x[1])[0];
  if (top) return ADVICE[top[0]];
  if (s.fakeSorry) return 'Une excuse suivie de « mais » n\'en est pas une.';
  if (s.ignored + s.dry >= 2) return 'Réponds aux questions posées, même par une phrase.';
  return s.warmth < 15 ? 'Rien à te reprocher, mais un mot gentil ne ferait pas de mal.' : 'Continue comme ça.';
}

/* Le minimum à faire relire par une IA : prénoms remplacés, quelques phrases douteuses avec leur contexte */
export function secondOpinion(messages, result) {
  const [a, b] = result.sides.map(s => s.name), list = messages.filter(m => m.sender === a || m.sender === b);
  const hide = s => [[a, 'A'], [b, 'B']].reduce((t, [n, l]) => t.split(n).join(l), s)
    .replace(/https?:\/\/\S+/g, '[lien]').replace(/\S+@\S+/g, '[mail]').replace(/\+?\d[\d .-]{7,}\d/g, '[numéro]').slice(0, 240);
  const picked = [...new Set([...result.doubts, ...result.proofs.slice(0, 6)].flatMap(p => [p.i - 1, p.i, p.i + 1]))].filter(i => list[i]).sort((x, y) => x - y).slice(0, 40);
  return { stats: result.sides.map(s => ({ tort: s.fault, toxicite: s.toxicity, excuses: s.sorry, ignorees: s.ignored })), messages: picked.map(i => `${list[i].sender === a ? 'A' : 'B'}: ${hide(list[i].text)}`) };
}

/* Derniers échanges, comptés depuis le dernier message */
export function since(messages, days) {
  const end = messages.at(-1)?.at;
  return !days || !end ? messages : messages.filter(m => m.at && m.at > end - days * 24 * HOUR);
}
