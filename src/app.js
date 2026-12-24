import { parseText, parseFile } from './parser.js';
import { analyze, since, LABEL } from './analyzer.js';
import { readTone } from './tone.js';
import { readCapture, joinCaptures } from './captures.js';

const $ = id => document.getElementById(id);
const native = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins : null;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const show = id => { for (const m of ['home', 'guide', 'verdict']) $(m).hidden = m !== id; scrollTo(0, 0); };
let phone = /android/i.test(navigator.userAgent) ? 'android' : 'iphone', talk = null, days = 7;

/* --- Tutoriels : un dessin par étape, aucun texte à deviner ------------------------------------- */
const S = 'fill="none" stroke="#14110f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';
const PIC = {
  chat: `<g ${S}><path d="M14 20h44M14 20v34h44V20"/><circle cx="23" cy="29" r="4"/><path d="M32 29h15"/></g><rect x="29" y="24" width="22" height="10" rx="5" fill="#ff5a3c" opacity=".45"/>`,
  dots: `<g ${S}><rect x="18" y="12" width="36" height="48" rx="5"/></g><g fill="#ff5a3c"><circle cx="46" cy="20" r="2.6"/><circle cx="46" cy="28" r="2.6"/><circle cx="46" cy="36" r="2.6"/></g>`,
  export: `<g ${S}><path d="M25 32h-6v26h34V32h-6"/></g><path d="M36 46V14m-9 9 9-9 9 9" fill="none" stroke="#ff5a3c" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  nomedia: `<g ${S}><rect x="14" y="20" width="44" height="32" rx="4"/><path d="m18 46 12-12 9 9 6-6 10 9"/></g><path d="m16 58 40-44" stroke="#ff5a3c" stroke-width="3.4" stroke-linecap="round"/>`,
  app: `<rect x="17" y="17" width="19" height="38" fill="#ff5a3c"/><rect x="36" y="17" width="19" height="38" fill="#0f4c45"/><rect x="17" y="17" width="38" height="38" rx="9" ${S}/>`,
  user: `<g ${S}><circle cx="36" cy="27" r="9"/><path d="M18 57c2-12 9-17 18-17s16 5 18 17"/></g>`,
  json: `<g ${S}><path d="M20 12h22l10 10v38H20z"/></g><text x="36" y="46" font-size="12" font-weight="800" text-anchor="middle" fill="#ff5a3c" font-family="Arial">JSON</text>`,
  mail: `<g ${S}><rect x="13" y="20" width="46" height="32" rx="4"/><path d="m14 23 22 17 22-17"/></g>`,
  copy: `<g ${S}><rect x="16" y="14" width="28" height="34" rx="4"/></g><rect x="28" y="24" width="28" height="34" rx="4" fill="#fff" stroke="#ff5a3c" stroke-width="3"/>`
};
const GUIDES = {
  whatsapp: { title: 'Envoie-nous la discussion', file: true,
    iphone: [['chat', 'Ouvre la discussion', 'Dans WhatsApp, touche le nom en haut'], ['export', 'Exporter la discussion', 'Tout en bas de la page'], ['nomedia', 'Sans les médias', ''], ['app', 'Choisis ChatVerdict', 'Dans la liste des applications']],
    android: [['dots', 'Ouvre la discussion', 'Touche les trois points, puis Plus'], ['export', 'Exporter la discussion', ''], ['nomedia', 'Sans les médias', ''], ['app', 'Choisis ChatVerdict', 'Dans la liste des applications']] },
  instagram: { title: 'Récupère tes messages', file: true, note: 'Instagram prépare le fichier, cela peut prendre quelques heures.',
    iphone: [['user', 'Espace Comptes', 'Instagram, Paramètres, tout en haut'], ['export', 'Exporter vos informations', 'Dans Vos informations et autorisations'], ['json', 'Messages, format JSON', 'Coche seulement Messages'], ['mail', 'Ouvre le fichier reçu', 'Partage-le vers ChatVerdict']] },
  sms: { title: 'Importe tes SMS', file: true,
    iphone: { shots: true },
    android: [['app', 'SMS Backup & Restore', 'Application gratuite du Play Store'], ['chat', 'Sauvegarde une discussion', 'Messages seulement'], ['export', 'Partage le fichier XML', 'Vers ChatVerdict']] },
  shots: { title: 'Choisis tes captures', iphone: { shots: true }, android: { shots: true } },
  paste: { title: 'Colle la conversation', iphone: { paste: 'Un message par ligne, avec le prénom devant.' }, android: { paste: 'Un message par ligne, avec le prénom devant.' } }
};
GUIDES.instagram.android = GUIDES.instagram.iphone;

const SHOTS = [['chat', 'Ouvre la discussion', 'Remonte au début de la dispute'], ['nomedia', 'Fais des captures en descendant', 'Garde les bulles entières, avec le prénom en haut'], ['app', 'Sélectionne-les toutes ici', 'Dans l\'ordre, vingt au maximum']];
SHOTS[1][0] = 'shot';
PIC.shot = `<g ${S}><rect x="20" y="10" width="32" height="52" rx="6"/></g><path d="M26 24h13M33 33h13M26 42h10" stroke="#ff5a3c" stroke-width="4" stroke-linecap="round"/>`;
function guide(id) {
  const g = GUIDES[id], steps = g[phone], list = steps.shots ? SHOTS : steps;
  const end = steps.paste ? `<textarea id="text" aria-label="Conversation" placeholder="Moi : tu rentres quand ?\nLéa : laisse tomber"></textarea><p id="paste-error" role="alert" hidden></p><button class="main" data-paste>Voir le verdict</button>`
    : steps.shots ? `<p class="note">Tout est lu sur ton téléphone. Tes bulles sont à droite, celles de l'autre à gauche.</p><button class="main" data-shots>Choisir les captures</button><button class="link" data-guide="paste">Coller du texte à la place</button>`
    : id === 'whatsapp' ? `<button class="main" data-whatsapp>Ouvrir WhatsApp</button><button class="link" data-file>J'ai déjà le fichier</button>` : `<button class="main" data-file>J'ai le fichier</button><button class="link" data-guide="shots">Utiliser des captures d'écran</button>`;
  $('guide').innerHTML = `<button class="back" data-home>← Retour</button><h2>${g.title}</h2>
    ${id === 'shots' || id === 'paste' ? '' : `<div class="phones" role="group" aria-label="Ton téléphone">${[['iphone', 'iPhone'], ['android', 'Android']].map(([k, l]) => `<button data-phone="${k}" data-id="${id}" aria-pressed="${phone === k}">${l}</button>`).join('')}</div>`}
    ${steps.paste ? `<p>${steps.paste}</p>` : `<ol>${list.map(([p, t, d]) => `<li><svg viewBox="0 0 72 72" aria-hidden="true">${PIC[p]}</svg><div><b>${esc(t)}</b>${d ? `<small>${esc(d)}</small>` : ''}</div></li>`).join('')}</ol>${g.note ? `<p class="note">${g.note}</p>` : ''}`}${end}`;
  show('guide');
}

/* --- Captures d'écran, lues sur le téléphone ----------------------------------------------------- */
async function shrink(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 2400 / img.height), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img.close();
  return c.toDataURL('image/jpeg', .92).split(',')[1];
}
$('shots').onchange = async e => {
  const files = [...e.target.files].slice(0, 20); e.target.value = '';
  if (!files.length) return;
  if (!native?.Ocr) return fail('La lecture des captures marche dans l\'application iPhone ou Android.');
  const all = [];
  show('guide');
  try {
    for (const [i, f] of files.entries()) {
      $('guide').innerHTML = `<h2>Lecture ${i + 1} sur ${files.length}</h2><progress max="${files.length}" value="${i + 1}"></progress>`;
      all.push(readCapture((await native.Ocr.read({ base64: await shrink(f) })).lines));
    }
  } catch { return fail('Une des captures est illisible.'); }
  check(joinCaptures(all));
};
/* La lecture d'image peut se tromper de côté : on montre, un toucher corrige */
function check(t) {
  const other = t.name;
  if (t.messages.length < 2) return fail('Pas assez de messages lisibles sur ces captures.');
  const draw = () => {
    $('guide').innerHTML = `<button class="back" data-home>← Retour</button><h2>C'est bien ça ?</h2><p>Touche une bulle si elle est du mauvais côté.</p>
      <label class="who">L'autre s'appelle <input id="who" maxlength="30" value="${esc(t.name)}"></label>
      <div class="bubbles">${t.messages.map((m, i) => `<button class="said ${m.sender === 'Moi' ? 'b' : 'a'}" data-flip="${i}">${esc(cut(m.text))}</button>`).join('')}</div><button class="main" data-go>Voir le verdict</button>`;
    $('who').onchange = e => { t.name = e.target.value.trim() || other; for (const m of t.messages) if (m.sender !== 'Moi') m.sender = t.name; };
    $('guide').querySelectorAll('[data-flip]').forEach(b => b.onclick = () => { const m = t.messages[b.dataset.flip]; m.sender = m.sender === 'Moi' ? t.name : 'Moi'; b.classList.toggle('a'); b.classList.toggle('b'); });
    $('guide').querySelector('[data-go]').onclick = () => new Set(t.messages.map(m => m.sender)).size > 1 ? open(t) : fail('Il faut des messages des deux personnes.');
  };
  draw(); show('guide');
}

/* --- Arrivée d'une conversation ------------------------------------------------------------------ */
function fail(t) { $('error').textContent = t; $('error').hidden = false; show('home'); }
function receive(talks) {
  $('error').hidden = true;
  if (!talks.length) return fail('Aucune conversation lisible dans ce fichier. Il faut des messages de deux personnes.');
  if (talks.length === 1) return open(talks[0]);
  $('guide').innerHTML = `<button class="back" data-home>← Retour</button><h2>Quelle conversation ?</h2><div class="talks">${talks.slice(0, 200).map((t, i) => `<button data-talk="${i}">${esc(t.name)}<span>${t.messages.length}</span></button>`).join('')}</div>`;
  $('guide').querySelectorAll('[data-talk]').forEach(b => b.onclick = () => open(talks[b.dataset.talk]));
  show('guide');
}
async function readBuffer(buf, name) { try { receive(await parseFile(buf, name)); } catch { fail('Ce fichier est illisible. Réessaie l\'export.'); } }
$('file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) readBuffer(await f.arrayBuffer(), f.name); };

async function open(t) { talk = t; talk.tone = new Map(); days = since(t.messages, 7).length >= 6 ? 7 : 0; await judge(); }
/* Lit le ton des messages de la période, puis affiche le verdict */
async function judge() {
  const mine = talk, bar = (n, all) => {
    if (talk !== mine) return;
    if (!$('reading')) { $('guide').innerHTML = `<h2>Lecture du ton</h2><progress id="reading"></progress><p class="note">Un petit modèle lit les messages sur ton téléphone. Rien n'est envoyé.</p>`; show('guide'); }
    $('reading').max = all; $('reading').value = n;
  };
  await readTone(since(mine.messages, days), mine.tone, bar);
  if (talk === mine) result();
}

/* --- Verdict ------------------------------------------------------------------------------------- */
const wait = ms => ms == null ? '–' : ms < 6e4 ? '1 min' : ms < 36e5 ? Math.round(ms / 6e4) + ' min' : Math.round(ms / 36e5) + ' h';
const cut = s => s.length > 180 ? s.slice(0, 180).trimEnd() + '…' : s;
const day = at => at ? new Date(at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '';
const HEALTH = [[25, 'Explosif'], [45, 'Tendu'], [65, 'Fragile'], [82, 'Plutôt sain'], [101, 'Très sain']];
function headline(r) {
  const w = r.worst, x = r.best.name, top = Object.entries(w.byKind).sort((p, q) => q[1] - p[1])[0]?.[0];
  const how = { threat: 'menace', insult: 'insulte', contempt: 'rabaisse', doubt: 'fait douter l\'autre', guilt: 'culpabilise', control: 'cherche à contrôler', blame: 'accuse en bloc', wall: 'ferme la discussion', tone: 'parle mal à l\'autre' }[top] || 'laisse l\'autre sans réponse';
  return {
    calm: ['Personne n\'a tort', 'Aucun mot blessant sur cette période. Voici quand même qui porte la conversation.'],
    even: ['Match nul', `Vous vous êtes rendu coup pour coup. ${w.name} ${how}, ${x} ne laisse rien passer.`],
    lean: [`Léger avantage à ${x}`, `Vous avez tous les deux dérapé, mais ${w.name} un peu plus : ${w.name} ${how}.`],
    one: [`C'est plutôt ${w.name}`, `${w.name} ${how}${w.firstBlood > r.best.firstBlood ? ' et porte le plus souvent le premier coup' : ''}.`],
    clear: [`${w.name}, sans hésiter`, `${w.name} ${how}. ${r.best.harsh ? `${x} a surtout répondu.` : `${x} n'a eu aucun mot blessant.`}`]
  }[r.verdict];
}
function result() {
  const r = analyze(since(talk.messages, days), talk.tone) || analyze(talk.messages, talk.tone);
  const [a, b] = r.sides, cls = n => n === a.name ? 'a' : 'b', calm = r.verdict === 'calm';
  const [title, why] = headline(r), left = calm ? a.effort : a.fault, right = 100 - left;
  const bubble = p => `<p class="said ${cls(p.who)}">${esc(cut(p.text))}</p><p class="why ${cls(p.who)}">${esc(p.who)}, ${p.why.toLowerCase()}${p.first ? ', premier coup' : ''}</p>`;
  const dated = talk.messages.some(m => m.at), rest = r.proofs.filter(p => p !== r.spark);
  const versus = (label, x, y, unit = '', hint = '') => x == null || y == null ? '' : `<div class="vs"><div><b>${x}${unit}</b><span>${label}</span><b>${y}${unit}</b></div><div class="bars" aria-hidden="true"><i style="width:${x / 2}%"></i><i style="width:${y / 2}%"></i></div>${hint ? `<small>${hint}</small>` : ''}</div>`;
  const kinds = Object.keys(LABEL).map(k => [LABEL[k], a.byKind[k] || 0, b.byKind[k] || 0]).filter(([, x, y]) => x + y).sort((p, q) => q[1] + q[2] - p[1] - p[2]);
  const most = Math.max(1, ...kinds.map(k => Math.max(k[1], k[2]))), peak = Math.max(1, ...r.timeline.map(t => Math.max(t.a, t.b)));
  $('verdict').innerHTML = `<div class="duel" role="img" aria-label="${esc(a.name)} ${left} %, ${esc(b.name)} ${right} %"><div style="flex-grow:${left}"><span>${esc(a.name)}</span><b>${left}%</b></div><div style="flex-grow:${right}"><span>${esc(b.name)}</span><b>${right}%</b></div></div>
    <p class="note">${calm ? 'Part de chacun dans la conversation' : `Part de tort de chacun. Fiabilité ${r.confidence}, sur ${r.count} messages.`}</p>
    <h2>${esc(title)}</h2><p>${esc(why)}</p>
    ${dated ? `<div class="range" role="group" aria-label="Période">${[[1, 'Dernier jour'], [7, '7 jours'], [30, '30 jours'], [0, 'Tout']].map(([d, l]) => `<button data-days="${d}" aria-pressed="${days === d}">${l}</button>`).join('')}</div>` : ''}
    ${r.spark ? `<section><h3>Ce qui a mis le feu</h3>${bubble(r.spark)}</section>` : ''}
    <section class="health"><h3>État de la relation : ${HEALTH.find(h => r.health < h[0])[1]}</h3><div class="meter" role="img" aria-label="${r.health} sur 100"><i style="left:${r.health}%"></i></div></section>
    <section><h3>Face à face</h3>
      ${versus('Toxicité', a.toxicity, b.toxicity, '', 'Mots durs, rapportés au nombre de messages')}
      ${versus('Écoute', a.listening, b.listening, '', 'Répond aux questions et aux longs messages')}
      ${versus('Tendresse', a.warmth, b.warmth, '', 'Mots doux, excuses et gestes d\'apaisement')}
      ${versus('Effort', a.effort, b.effort, '%', 'Qui écrit et relance le plus')}</section>
    ${kinds.length ? `<section><h3>Qui fait quoi</h3><div class="kinds">${kinds.map(([l, x, y]) => `<div><i class="a" style="width:${x / most * 100}%"></i><span>${l}</span><i class="b" style="width:${y / most * 100}%"></i></div>`).join('')}</div></section>` : ''}
    ${r.timeline.length && r.proofs.length > 1 ? `<section><h3>Quand ça chauffe</h3><div class="time" role="img" aria-label="Tension dans le temps">${r.timeline.map(t => `<div><i class="a" style="height:${t.a / peak * 100}%"></i><i class="b" style="height:${t.b / peak * 100}%"></i></div>`).join('')}</div><div class="ends"><span>${day(r.timeline[0].at) || 'Début'}</span><span>${day(talk.messages.at(-1).at) || 'Fin'}</span></div></section>` : ''}
    ${r.roles.some(Boolean) ? `<section><h3>Vos rôles</h3><div class="roles">${r.roles.map((x, i) => x ? `<div class="${'ab'[i]}"><small>${esc(r.sides[i].name)}</small><b>${x.name}</b><p>${esc(x.why)}</p></div>` : '').join('')}</div></section>` : ''}
    ${r.fights.length ? `<section><h3>${r.fights.length > 1 ? `${r.fights.length} disputes` : 'La dispute'}</h3>${r.fights.slice(0, 3).map(f => `<div class="fight">${f.at ? `<b>${day(f.at)}</b>` : ''}<p>${esc(f.start.who)} commence, ${f.harder === f.start.who ? 'et va le plus loin' : `${esc(f.harder)} va plus loin`}. ${f.calmedBy ? `${esc(f.calmedBy)} calme le jeu.` : 'Personne ne calme le jeu.'}</p></div>`).join('')}</section>` : ''}
    ${rest.length ? `<details><summary>Toutes les preuves (${rest.length})</summary>${rest.map(bubble).join('')}</details>` : ''}
    <section><h3>Et maintenant</h3><p class="tip a"><b>${esc(a.name)}</b> ${esc(r.advice[0])}</p><p class="tip b"><b>${esc(b.name)}</b> ${esc(r.advice[1])}</p></section>
    <table><thead><tr><th>En chiffres</th><th scope="col">${esc(a.name)}</th><th scope="col">${esc(b.name)}</th></tr></thead><tbody>
      ${[['Messages', a.messages, b.messages], ['Mots par message', Math.round(a.words / a.messages), Math.round(b.words / b.messages)],
        ...(dated ? [['Répond en', wait(a.delay), wait(b.delay)], ['Relance la discussion', a.starts, b.starts]] : []),
        ['Premiers coups', a.firstBlood, b.firstBlood], ['Excuses sincères', a.sorry, b.sorry], ['« Désolé, mais »', a.fakeSorry, b.fakeSorry], ['Questions ignorées', a.ignored, b.ignored]]
        .map(([l, x, y]) => `<tr><th scope="row">${l}</th><td>${x}</td><td>${y}</td></tr>`).join('')}</tbody></table>
    ${r.others > 0 ? `<p class="note">Groupe : seules les deux personnes les plus actives sont comparées.</p>` : ''}
    ${r.doubts.length ? `<p class="note">${r.doubts.length} phrase${r.doubts.length > 1 ? 's' : ''} dure${r.doubts.length > 1 ? 's' : ''} prise${r.doubts.length > 1 ? 's' : ''} pour une blague ou une citation, donc peu comptée${r.doubts.length > 1 ? 's' : ''}.</p>` : ''}
    <p class="note">Calculé sur ton téléphone à partir des mots écrits. L'ironie et ce qui s'est passé en dehors des messages lui échappent.</p>
    <button class="main" data-share>Partager le verdict</button><button class="link" data-home>Autre conversation</button>`;
  $('verdict').querySelector('[data-share]').onclick = () => share(`ChatVerdict : ${title}. ${calm ? '' : `${a.name} ${a.fault} %, ${b.name} ${b.fault} %. `}État de la relation : ${r.health}/100.`);
  show('verdict');
}
async function share(text) {
  try { if (native?.Share) await native.Share.share({ text }); else if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); alert('Verdict copié.'); } } catch { /* annulé */ }
}

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.guide) guide(d.guide);
  else if (d.phone) { phone = d.phone; guide(d.id); }
  else if ('home' in d) { talk = null; show('home'); }
  else if ('file' in d) $('file').click();
  else if ('shots' in d) $('shots').click();
  else if ('whatsapp' in d) location.href = 'whatsapp://';
  else if ('days' in d) { days = +d.days; const y = scrollY; judge().then(() => scrollTo(0, y)); }
  else if ('paste' in d) { const t = parseText($('text').value); if (t.length) receive(t); else { $('paste-error').textContent = 'Il faut deux prénoms différents, un message par ligne.'; $('paste-error').hidden = false; } }
});

/* --- Fichier partagé depuis une autre application ------------------------------------------------ */
const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer;
async function fromUrl(url) {            // iPhone : « Ouvrir dans ChatVerdict »
  if (!url?.startsWith('file:')) return;
  try { const { data } = await native.Filesystem.readFile({ path: url }); await readBuffer(bytes(data), decodeURIComponent(url)); } catch { fail('Fichier reçu illisible. Réessaie l\'export.'); }
}
async function fromInbox() {              // Android : MainActivity dépose le fichier ici
  try {
    const { data } = await native.Filesystem.readFile({ path: 'shared.bin', directory: 'CACHE' });
    await native.Filesystem.deleteFile({ path: 'shared.bin', directory: 'CACHE' });
    await readBuffer(bytes(data), '');
  } catch { /* rien à lire */ }
}
if (native) {
  native.App.addListener('appUrlOpen', e => fromUrl(e.url));
  native.App.getLaunchUrl().then(r => fromUrl(r?.url));
  window.addEventListener('sharedFile', fromInbox);
  if (window.Capacitor.getPlatform() === 'android') fromInbox();
}
