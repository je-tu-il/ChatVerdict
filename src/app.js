import { parseText, parseFile } from './parser.js';
import { analyze, since } from './analyzer.js';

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
  sms: { title: 'Importe tes SMS',
    iphone: { paste: 'L\'iPhone n\'exporte pas les SMS. Copie les messages importants ici, un par ligne, avec le prénom devant.' },
    android: [['app', 'SMS Backup & Restore', 'Application gratuite du Play Store'], ['chat', 'Sauvegarde une discussion', 'Messages seulement'], ['export', 'Partage le fichier XML', 'Vers ChatVerdict']], file: true }
};
GUIDES.instagram.android = GUIDES.instagram.iphone;

function guide(id) {
  const g = GUIDES[id], steps = g[phone], paste = steps.paste;
  $('guide').innerHTML = `<button class="back" data-home>← Retour</button><h2>${g.title}</h2>
    <div class="phones" role="group" aria-label="Ton téléphone">${[['iphone', 'iPhone'], ['android', 'Android']].map(([k, l]) => `<button data-phone="${k}" data-id="${id}" aria-pressed="${phone === k}">${l}</button>`).join('')}</div>
    ${paste ? `<p>${paste}</p><textarea id="text" aria-label="Conversation" placeholder="Moi : tu rentres quand ?\nLéa : laisse tomber"></textarea><p id="paste-error" role="alert" hidden></p><button class="main" data-paste>Voir le verdict</button>`
    : `<ol>${steps.map(([p, t, d]) => `<li><svg viewBox="0 0 72 72" aria-hidden="true">${PIC[p]}</svg><div><b>${esc(t)}</b>${d ? `<small>${esc(d)}</small>` : ''}</div></li>`).join('')}</ol>${g.note ? `<p class="note">${g.note}</p>` : ''}
      ${id === 'whatsapp' ? `<button class="main" data-whatsapp>Ouvrir WhatsApp</button><button class="link" data-file>J'ai déjà le fichier</button>` : `<button class="main" data-file>J'ai le fichier</button>`}`}`;
  show('guide');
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

function open(t) { talk = t; days = since(t.messages, 7).length >= 6 ? 7 : 0; result(); }

/* --- Verdict ------------------------------------------------------------------------------------- */
const wait = ms => ms == null ? '–' : ms < 6e4 ? '1 min' : ms < 36e5 ? Math.round(ms / 6e4) + ' min' : Math.round(ms / 36e5) + ' h';
const cut = s => s.length > 180 ? s.slice(0, 180).trimEnd() + '…' : s;
function result() {
  const r = analyze(since(talk.messages, days)) || analyze(talk.messages);
  const [a, b] = r.sides, cls = n => n === a.name ? 'a' : 'b';
  const title = { calm: 'Personne n\'a tort', even: 'Vous avez tort tous les deux', one: `C'est plutôt ${r.worst.name}` }[r.verdict];
  const bubble = p => `<p class="said ${cls(p.who)}">${esc(cut(p.text))}</p><p class="why ${cls(p.who)}">${esc(p.who)}, ${p.why.toLowerCase()}</p>`;
  const dated = talk.messages.some(m => m.at);
  $('verdict').innerHTML = `<div class="duel" role="img" aria-label="${esc(a.name)} ${a.fault} %, ${esc(b.name)} ${b.fault} %"><div style="flex-grow:${a.fault}"><span>${esc(a.name)}</span><b>${a.fault}%</b></div><div style="flex-grow:${b.fault}"><span>${esc(b.name)}</span><b>${b.fault}%</b></div></div>
    <h2>${esc(title)}</h2>
    ${dated ? `<div class="range" role="group" aria-label="Période">${[[1, 'Dernier jour'], [7, '7 jours'], [0, 'Tout']].map(([d, l]) => `<button data-days="${d}" aria-pressed="${days === d}">${l}</button>`).join('')}</div>` : ''}
    ${r.spark ? `<section><h3>Ce qui a mis le feu</h3>${bubble(r.spark)}</section>` : '<p>Aucun mot blessant repéré sur cette période.</p>'}
    ${r.proofs.filter(p => p !== r.spark).length ? `<section><h3>Et aussi</h3>${r.proofs.filter(p => p !== r.spark).slice(0, 4).map(bubble).join('')}</section>` : ''}
    <table><thead><tr><th>${r.count} messages</th><th scope="col">${esc(a.name)}</th><th scope="col">${esc(b.name)}</th></tr></thead><tbody>
      <tr><th scope="row">Messages envoyés</th><td>${a.messages}</td><td>${b.messages}</td></tr>
      ${dated ? `<tr><th scope="row">Répond en</th><td>${wait(a.delay)}</td><td>${wait(b.delay)}</td></tr><tr><th scope="row">Relance la discussion</th><td>${a.starts}</td><td>${b.starts}</td></tr>` : ''}
      <tr><th scope="row">Mots doux ou excuses</th><td>${a.kind}</td><td>${b.kind}</td></tr></tbody></table>
    ${r.others > 0 ? `<p class="note">Groupe : seules les deux personnes les plus actives sont comparées.</p>` : ''}
    <p class="note">Calculé à partir des mots écrits. L'ironie et ce qui s'est passé en dehors des messages lui échappent.</p>
    <button class="main" data-share>Partager le verdict</button><button class="link" data-home>Autre conversation</button>`;
  $('verdict').querySelector('[data-share]').onclick = () => share(`ChatVerdict : ${title}. ${a.name} ${a.fault} %, ${b.name} ${b.fault} %.`);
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
  else if ('home' in d) show('home');
  else if ('file' in d) $('file').click();
  else if ('whatsapp' in d) location.href = 'whatsapp://';
  else if ('days' in d) { days = +d.days; const y = scrollY; result(); scrollTo(0, y); }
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
