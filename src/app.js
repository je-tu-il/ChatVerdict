import { parseText, parseFile } from './parser.js';
import { analyze, since, LABEL } from './analyzer.js';
import { readTone } from './tone.js';
import { readCapture, joinCaptures } from './captures.js';
import { detectLang, saveLang, t } from './i18n.js';
import { getDemoConversation } from './demo.js';
import { createMonetization } from './monetization.js';
import { renderStoryCardCanvas } from './story-card.js';

const $ = id => document.getElementById(id);
const native = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins : null;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const monetization = createMonetization();

let lang = detectLang();
let currentView = 'home';
let currentGuide = null;
let phone = /android/i.test(navigator.userAgent) ? 'android' : 'iphone';
let talk = null;
let days = 7;
let lastResult = null;

function show(id) {
  currentView = id;
  for (const m of ['home', 'guide', 'verdict']) $(m).hidden = m !== id;
  scrollTo(0, 0);
}

/* --- Internationalization & Header Sync --------------------------------------------------------- */
function syncChrome() {
  const L = t(lang);
  document.documentElement.lang = lang;
  $('btn-lang').textContent = L.switchFlag;
  $('btn-lang').setAttribute('aria-label', L.switchAria);
  $('btn-history').textContent = L.btnHistory;
  const pro = monetization.isPro();
  $('btn-pro').textContent = pro ? L.btnProActive : L.btnPro;
  $('btn-pro').classList.toggle('active', pro);

  $('split-a').textContent = L.splitA;
  $('split-b').textContent = L.splitB;
  $('hero-title').innerHTML = L.heroTitle;
  $('demo-label').textContent = L.btnDemo;
  $('demo-sub').textContent = L.demoBadge;
  $('nav-wa').textContent = L.btnWhatsapp;
  $('nav-ig').textContent = L.btnInstagram;
  $('nav-sms').textContent = L.btnSms;
  $('nav-shots').textContent = L.btnShots;
  $('privacy-small').textContent = L.privacySmall;
  $('btn-legal').textContent = L.legalLink;

  // Ad banner visibility (ad-free for Pro)
  const banner = $('ad-banner');
  if (pro) {
    banner.hidden = true;
    monetization.hideBannerAd();
  } else {
    banner.hidden = false;
    $('ad-banner-text').textContent = lang === 'en' ? 'Ad · Free tier (Non-personalized)' : 'Pub · Version gratuite (non personnalisée)';
    $('ad-remove-btn').textContent = lang === 'en' ? 'Remove ads' : 'Sans pub';
  }
}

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
  copy: `<g ${S}><rect x="16" y="14" width="28" height="34" rx="4"/></g><rect x="28" y="24" width="28" height="34" rx="4" fill="#fff" stroke="#ff5a3c" stroke-width="3"/>`,
  shot: `<g ${S}><rect x="20" y="10" width="32" height="52" rx="6"/></g><path d="M26 24h13M33 33h13M26 42h10" stroke="#ff5a3c" stroke-width="4" stroke-linecap="round"/>`
};

function getGuideData(id) {
  const L = t(lang);
  return {
    whatsapp: { title: L.guideWhatsappTitle, iphone: L.steps.whatsapp.iphone, android: L.steps.whatsapp.android },
    instagram: { title: L.guideInstagramTitle, note: L.guideInstagramNote, iphone: L.steps.instagram, android: L.steps.instagram },
    sms: { title: L.guideSmsTitle, iphone: { shots: true }, android: L.steps.smsAndroid },
    shots: { title: L.guideShotsTitle, iphone: { shots: true }, android: { shots: true } },
    paste: { title: L.guidePasteTitle, iphone: { paste: L.pasteHint }, android: { paste: L.pasteHint } }
  }[id];
}

function guide(id) {
  currentGuide = id;
  const L = t(lang);
  const g = getGuideData(id), steps = g[phone], list = steps.shots ? L.steps.shots : steps;
  const end = steps.paste
    ? `<textarea id="text" aria-label="Conversation" placeholder="${esc(L.pastePlaceholder)}"></textarea><p id="paste-error" role="alert" hidden></p><button class="main" data-paste>${esc(L.seeVerdict)}</button>`
    : steps.shots
      ? `<p class="note">${esc(L.shotsNote)}</p><button class="main" data-shots>${esc(L.chooseShots)}</button><button class="link" data-guide="paste">${esc(L.pasteInstead)}</button>`
      : id === 'whatsapp'
        ? `<button class="main" data-whatsapp>${esc(L.openWhatsapp)}</button><button class="link" data-file>${esc(L.alreadyFile)}</button>`
        : `<button class="main" data-file>${esc(L.haveFile)}</button><button class="link" data-guide="shots">${esc(L.useShots)}</button>`;
  $('guide').innerHTML = `<button class="back" data-home>${esc(L.back)}</button><h2>${esc(g.title)}</h2>
    ${id === 'shots' || id === 'paste' ? '' : `<div class="phones" role="group" aria-label="${esc(L.phoneAria)}">${[['iphone', 'iPhone'], ['android', 'Android']].map(([k, l]) => `<button data-phone="${k}" data-id="${id}" aria-pressed="${phone === k}">${l}</button>`).join('')}</div>`}
    ${steps.paste ? `<p>${esc(steps.paste)}</p>` : `<ol>${list.map(([p, title, d]) => `<li><svg viewBox="0 0 72 72" aria-hidden="true">${PIC[p]}</svg><div><b>${esc(title)}</b>${d ? `<small>${esc(d)}</small>` : ''}</div></li>`).join('')}</ol>${g.note ? `<p class="note">${esc(g.note)}</p>` : ''}`}${end}`;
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
  const L = t(lang);
  const files = [...e.target.files].slice(0, 20); e.target.value = '';
  if (!files.length) return;
  if (!native?.Ocr) return fail(L.shotsNativeOnly);
  const all = [];
  show('guide');
  try {
    for (const [i, f] of files.entries()) {
      $('guide').innerHTML = `<h2>${esc(L.readingShots(i + 1, files.length))}</h2><progress max="${files.length}" value="${i + 1}"></progress>`;
      all.push(readCapture((await native.Ocr.read({ base64: await shrink(f) })).lines));
    }
  } catch { return fail(L.shotsUnreadable); }
  check(joinCaptures(all));
};

function check(conv) {
  const L = t(lang);
  const other = conv.name;
  if (conv.messages.length < 2) return fail(L.shotsTooFew);
  const draw = () => {
    $('guide').innerHTML = `<button class="back" data-home>${esc(L.back)}</button><h2>${esc(L.checkTitle)}</h2><p>${esc(L.checkSub)}</p>
      <label class="who">${esc(L.otherName)} <input id="who" maxlength="30" value="${esc(conv.name)}"></label>
      <div class="bubbles">${conv.messages.map((m, i) => `<button class="said ${m.sender === 'Moi' ? 'b' : 'a'}" data-flip="${i}">${esc(cut(m.text))}</button>`).join('')}</div><button class="main" data-go>${esc(L.seeVerdict)}</button>`;
    $('who').onchange = e => { conv.name = e.target.value.trim() || other; for (const m of conv.messages) if (m.sender !== 'Moi') m.sender = conv.name; };
    $('guide').querySelectorAll('[data-flip]').forEach(b => b.onclick = () => { const m = conv.messages[b.dataset.flip]; m.sender = m.sender === 'Moi' ? conv.name : 'Moi'; b.classList.toggle('a'); b.classList.toggle('b'); });
    $('guide').querySelector('[data-go]').onclick = () => new Set(conv.messages.map(m => m.sender)).size > 1 ? open(conv) : fail(L.needTwo);
  };
  draw(); show('guide');
}

/* --- Arrivée d'une conversation ------------------------------------------------------------------ */
function fail(msg) { $('error').textContent = msg; $('error').hidden = false; show('home'); }
function receive(talks) {
  const L = t(lang);
  $('error').hidden = true;
  if (!talks.length) return fail(L.noTalks);
  if (talks.length === 1) return open(talks[0]);
  $('guide').innerHTML = `<button class="back" data-home>${esc(L.back)}</button><h2>${esc(L.whichTalk)}</h2><div class="talks">${talks.slice(0, 200).map((conv, i) => `<button data-talk="${i}">${esc(conv.name)}<span>${conv.messages.length}</span></button>`).join('')}</div>`;
  $('guide').querySelectorAll('[data-talk]').forEach(b => b.onclick = () => open(talks[b.dataset.talk]));
  show('guide');
}
async function readBuffer(buf, name) { try { receive(await parseFile(buf, name)); } catch { fail(t(lang).badFile); } }
$('file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) readBuffer(await f.arrayBuffer(), f.name); };

async function open(conv) {
  talk = conv;
  talk.tone = new Map();
  days = since(conv.messages, 7).length >= 6 ? 7 : 0;
  await judge();
}

async function judge() {
  const L = t(lang);
  const mine = talk, bar = (n, all) => {
    if (talk !== mine) return;
    if (!$('reading')) {
      $('guide').innerHTML = `<h2>${esc(L.readingTone)}</h2><progress id="reading"></progress><p class="note">${esc(L.readingToneNote)}</p>`;
      show('guide');
    }
    $('reading').max = all; $('reading').value = n;
  };
  await readTone(since(mine.messages, days), mine.tone, bar);
  if (talk === mine) result();
}

/* --- Verdict ------------------------------------------------------------------------------------- */
const wait = ms => ms == null ? '–' : ms < 6e4 ? '1 min' : ms < 36e5 ? Math.round(ms / 6e4) + ' min' : Math.round(ms / 36e5) + ' h';
const cut = s => s.length > 180 ? s.slice(0, 180).trimEnd() + '…' : s;
const day = at => at ? new Date(at).toLocaleDateString(lang === 'en' ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short' }) : '';

function headline(r) {
  const L = t(lang);
  const w = r.worst, x = r.best.name, top = Object.entries(w.byKind).sort((p, q) => q[1] - p[1])[0]?.[0];
  const how = L.howVerb[top] || L.howVerb.fallback;
  if (r.verdict === 'calm') return L.headlines.calm();
  if (r.verdict === 'even') return L.headlines.even(w.name, x, how);
  if (r.verdict === 'lean') return L.headlines.lean(w.name, x, how);
  if (r.verdict === 'one') return L.headlines.one(w.name, x, how, w.firstBlood > r.best.firstBlood);
  return L.headlines.clear(w.name, x, how, r.best.harsh);
}

function localizedAdvice(s) {
  const L = t(lang);
  const top = Object.entries(s.byKind).sort((x, y) => y[1] - x[1])[0];
  if (top && L.adviceMap[top[0]]) return L.adviceMap[top[0]];
  if (s.fakeSorry) return L.adviceMap.fakeSorry;
  if (s.ignored + s.dry >= 2) return L.adviceMap.ignored;
  return s.warmth < 15 ? L.adviceMap.cold : L.adviceMap.ok;
}

function localizedRole(roleObj, s, o) {
  if (!roleObj) return null;
  const L = t(lang);
  const entry = L.rolesMap[roleObj.name];
  if (!entry) return roleObj;
  const [name, fmt] = entry;
  let why = roleObj.why;
  if (roleObj.name === "L'allumette") why = fmt(s.firstBlood, s.firstBlood + o.firstBlood);
  else if (roleObj.name === 'Le pompier') why = fmt(s.sorry + s.repair);
  else if (roleObj.name === 'Le mur') why = fmt(s.ignored + s.dry);
  else if (roleObj.name === 'Le romancier') why = fmt(Math.round(s.words / Math.max(1, s.messages)));
  else if (roleObj.name === 'Le moteur') why = fmt(s.starts);
  else if (roleObj.name === 'Le cœur tendre') why = fmt(s.love);
  else why = fmt();
  return { name, why };
}

function result() {
  const L = t(lang);
  const r = analyze(since(talk.messages, days), talk.tone) || analyze(talk.messages, talk.tone);
  const [a, b] = r.sides, cls = n => n === a.name ? 'a' : 'b', calm = r.verdict === 'calm';
  const [title, why] = headline(r), left = calm ? a.effort : a.fault, right = 100 - left;
  const healthLabel = L.healthLabels.find(h => r.health < h[0])[1];
  lastResult = { r, title, why, left, right, healthLabel };

  const bubble = p => {
    const kindLabel = (L.kinds[p.kind] || p.why).toLowerCase();
    return `<p class="said ${cls(p.who)}">${esc(cut(p.text))}</p><p class="why ${cls(p.who)}">${esc(p.who)}, ${esc(kindLabel)}${p.first ? esc(L.firstHitTag) : ''}</p>`;
  };
  const dated = talk.messages.some(m => m.at), rest = r.proofs.filter(p => p !== r.spark);
  const versus = ([label, hint], x, y, unit = '') => x == null || y == null ? '' : `<div class="vs"><div><b>${x}${unit}</b><span>${esc(label)}</span><b>${y}${unit}</b></div><div class="bars" aria-hidden="true"><i style="width:${x / 2}%"></i><i style="width:${y / 2}%"></i></div>${hint ? `<small>${esc(hint)}</small>` : ''}</div>`;
  const kinds = Object.keys(LABEL).map(k => [L.kinds[k] || LABEL[k], a.byKind[k] || 0, b.byKind[k] || 0]).filter(([, x, y]) => x + y).sort((p, q) => q[1] + q[2] - p[1] - p[2]);
  const most = Math.max(1, ...kinds.map(k => Math.max(k[1], k[2]))), peak = Math.max(1, ...r.timeline.map(x => Math.max(x.a, x.b)));
  const locRoles = [localizedRole(r.roles[0], a, b), localizedRole(r.roles[1], b, a)];
  const pro = monetization.isPro(), credits = monetization.getCredits();
  const storyBtnLabel = pro ? L.btnStoryCard : L.btnStoryCardLocked(credits);

  $('verdict').innerHTML = `${talk.isDemo ? `<div class="demo-pill">${esc(L.demoBanner)}</div>` : ''}
    <div class="duel" role="img" aria-label="${esc(a.name)} ${left} %, ${esc(b.name)} ${right} %"><div style="flex-grow:${left}"><span>${esc(a.name)}</span><b>${left}%</b></div><div style="flex-grow:${right}"><span>${esc(b.name)}</span><b>${right}%</b></div></div>
    <p class="note">${esc(calm ? L.sharePartCalm : L.sharePartFault(L.confidence[r.confidence] || r.confidence, r.count))}</p>
    <h2>${esc(title)}</h2><p>${esc(why)}</p>
    ${dated ? `<div class="range" role="group" aria-label="${esc(L.rangeAria)}">${L.ranges.map(([d, l]) => `<button data-days="${d}" aria-pressed="${days === d}">${esc(l)}</button>`).join('')}</div>` : ''}
    ${r.spark ? `<section><h3>${esc(L.sparkTitle)}</h3>${bubble(r.spark)}</section>` : ''}
    <section class="health"><h3>${esc(L.healthTitle(healthLabel))}</h3><div class="meter" role="img" aria-label="${r.health} / 100"><i style="left:${r.health}%"></i></div></section>
    <section><h3>${esc(L.faceToFace)}</h3>
      ${versus(L.toxicity, a.toxicity, b.toxicity)}
      ${versus(L.listening, a.listening, b.listening)}
      ${versus(L.warmth, a.warmth, b.warmth)}
      ${versus(L.effort, a.effort, b.effort, '%')}</section>
    ${kinds.length ? `<section><h3>${esc(L.whoDoesWhat)}</h3><div class="kinds">${kinds.map(([l, x, y]) => `<div><i class="a" style="width:${x / most * 100}%"></i><span>${esc(l)}</span><i class="b" style="width:${y / most * 100}%"></i></div>`).join('')}</div></section>` : ''}
    ${r.timeline.length && r.proofs.length > 1 ? `<section><h3>${esc(L.whenHeats)}</h3><div class="time" role="img" aria-label="${esc(L.whenHeats)}">${r.timeline.map(x => `<div><i class="a" style="height:${x.a / peak * 100}%"></i><i class="b" style="height:${x.b / peak * 100}%"></i></div>`).join('')}</div><div class="ends"><span>${esc(day(r.timeline[0].at) || L.startLabel)}</span><span>${esc(day(talk.messages.at(-1).at) || L.endLabel)}</span></div></section>` : ''}
    ${locRoles.some(Boolean) ? `<section><h3>${esc(L.rolesTitle)}</h3><div class="roles">${locRoles.map((x, i) => x ? `<div class="${'ab'[i]}"><small>${esc(r.sides[i].name)}</small><b>${esc(x.name)}</b><p>${esc(x.why)}</p></div>` : '').join('')}</div></section>` : ''}
    ${r.fights.length ? `<section><h3>${esc(r.fights.length > 1 ? L.fightsMany(r.fights.length) : L.fightsOne)}</h3>${r.fights.slice(0, 3).map(f => `<div class="fight">${f.at ? `<b>${esc(day(f.at))}</b>` : ''}<p>${esc(L.fightLine(f.start.who, f.harder === f.start.who, f.harder, f.calmedBy))}</p></div>`).join('')}</section>` : ''}
    ${rest.length ? `<details><summary>${esc(L.allProofs(rest.length))}</summary>${rest.map(bubble).join('')}</details>` : ''}
    <section><h3>${esc(L.andNow)}</h3><p class="tip a"><b>${esc(a.name)}</b> ${esc(localizedAdvice(a))}</p><p class="tip b"><b>${esc(b.name)}</b> ${esc(localizedAdvice(b))}</p></section>
    <table><thead><tr><th>${esc(L.inNumbers)}</th><th scope="col">${esc(a.name)}</th><th scope="col">${esc(b.name)}</th></tr></thead><tbody>
      ${[[L.rowMessages, a.messages, b.messages], [L.rowWordsPerMsg, Math.round(a.words / a.messages), Math.round(b.words / b.messages)],
        ...(dated ? [[L.rowReplyTime, wait(a.delay), wait(b.delay)], [L.rowStarts, a.starts, b.starts]] : []),
        [L.rowFirstBlood, a.firstBlood, b.firstBlood], [L.rowSorry, a.sorry, b.sorry], [L.rowFakeSorry, a.fakeSorry, b.fakeSorry], [L.rowIgnored, a.ignored, b.ignored]]
        .map(([l, x, y]) => `<tr><th scope="row">${esc(l)}</th><td>${x}</td><td>${y}</td></tr>`).join('')}</tbody></table>
    ${r.others > 0 ? `<p class="note">${esc(L.groupNote)}</p>` : ''}
    ${r.doubts.length ? `<p class="note">${esc(L.doubtsNote(r.doubts.length))}</p>` : ''}
    <p class="note">${esc(L.disclaimerNote)} <button class="legal-link" data-legal>${esc(L.legalLink)}</button></p>
    <div class="verdict-actions">
      <button class="main" data-story-card>${esc(storyBtnLabel)}</button>
      <button class="secondary" data-save-history>${esc(L.btnSaveHistory)}</button>
      <button class="secondary" data-share>${esc(L.btnShare)}</button>
      <button class="link" data-home>${esc(L.btnAnother)}</button>
    </div>`;

  $('verdict').querySelector('[data-share]').onclick = () => share(`ChatVerdict: ${title}. ${calm ? '' : `${a.name} ${a.fault}%, ${b.name} ${b.fault}%. `}${L.healthTitle(healthLabel)} (${r.health}/100).`);
  $('verdict').querySelector('[data-story-card]').onclick = exportStoryCard;
  $('verdict').querySelector('[data-save-history]').onclick = e => {
    const res = monetization.saveVerdictToHistory({
      title, sideA: a.name, sideB: b.name, faultA: left, faultB: right, health: r.health, count: r.count
    });
    e.currentTarget.textContent = L.savedHistoryDone;
    if (res.limited) openPaywall();
  };
  show('verdict');
}

async function exportStoryCard() {
  if (!lastResult) return;
  if (!monetization.canExportStoryCard()) return openPaywall();
  const use = monetization.consumeStoryCredit();
  if (!use.ok) return openPaywall();

  const { r, title, why, left, right, healthLabel } = lastResult;
  const [a, b] = r.sides;
  const canvas = renderStoryCardCanvas({
    sideA: a.name, sideB: b.name, leftPct: left, rightPct: right, title, why,
    health: r.health, healthLabel, sparkText: r.spark?.text || '', sparkWho: r.spark?.who || '', lang
  });
  const dataUrl = canvas.toDataURL('image/png');
  const fileName = 'ChatVerdict-Story.png';
  try {
    if (native?.Filesystem && native?.Share) {
      const b64 = dataUrl.split(',')[1];
      const { uri } = await native.Filesystem.writeFile({ path: fileName, data: b64, directory: 'CACHE' });
      await native.Share.share({ files: [uri], title: 'ChatVerdict Story Card' });
      await native.Filesystem.deleteFile({ path: fileName, directory: 'CACHE' }).catch(() => {});
    } else {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = fileName;
      link.click();
    }
  } catch { /* user cancelled share */ }
  result(); // refresh remaining credits count on button
}

async function share(text) {
  try {
    if (native?.Share) await native.Share.share({ text });
    else if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); alert(t(lang).copiedVerdict); }
  } catch { /* annulé */ }
}

/* --- Modals: Legal/License, Paywall, Local History ---------------------------------------------- */
function openLegal() {
  const L = t(lang).legal;
  const d = $('legal-dialog');
  d.innerHTML = `<div class="modal-head"><h2>${esc(L.title)}</h2><button class="modal-close" data-close-modal aria-label="${esc(L.close)}">✕</button></div>
    <h3>${esc(L.entertainmentTitle)}</h3><p>${esc(L.entertainmentBody)}</p>
    <h3>${esc(L.privacyTitle)}</h3><p>${esc(L.privacyBody)}</p>
    <h3>${esc(L.licenseTitle)}</h3><p>${esc(L.licenseBody)}</p>
    <h3>${esc(L.termsTitle)}</h3><p>${esc(L.termsBody)}</p>
    <button class="main" style="margin-top:16px" data-close-modal>${esc(L.close)}</button>`;
  d.showModal();
}

function openPaywall(statusMsg = '') {
  const L = t(lang).paywall;
  const pro = monetization.isPro(), credits = monetization.getCredits();
  const d = $('paywall-dialog');
  d.innerHTML = `<div class="modal-head"><h2>${esc(L.title)}</h2><button class="modal-close" data-close-modal aria-label="${esc(L.close)}">✕</button></div>
    <p>${esc(L.subtitle)}</p>
    ${statusMsg ? `<div class="status-msg">${esc(statusMsg)}</div>` : ''}
    ${pro ? `<div class="status-msg">${esc(L.activeStatus)}</div>` : ''}
    <p class="note" style="margin-top:8px"><b>${esc(L.creditsLabel(credits))}</b></p>
    <ul class="perk-list">${L.perks.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
    <button class="plan-card best" data-buy="PRO_ANNUAL"><b>${esc(L.annualLabel)}</b><span>${esc(L.annualPrice)}</span></button>
    <button class="plan-card" data-buy="PRO_MONTHLY"><b>${esc(L.monthlyLabel)}</b><span>${esc(L.monthlyPrice)}</span></button>
    <p class="note" style="margin:10px 0 6px">${esc(L.packTitle)}</p>
    <button class="secondary" data-buy="CREDITS_5" style="margin-bottom:8px">${esc(L.packBtn)}</button>
    <button class="secondary" data-reward-ad style="margin-bottom:8px">${esc(L.rewardBtn)}</button>
    <button class="link" style="width:100%" data-restore>${esc(L.restoreBtn)}</button>
    <p class="disclosure">${esc(L.disclosure)}</p>
    <p class="disclosure">${esc(L.adNotice)}</p>
    <button class="legal-link" style="width:100%" data-legal>${esc(t(lang).legalLink)}</button>`;
  if (!d.open) d.showModal();
}

function openHistory() {
  const L = t(lang).history;
  const list = monetization.getHistory();
  const d = $('history-dialog');
  d.innerHTML = `<div class="modal-head"><h2>${esc(L.title)}</h2><button class="modal-close" data-close-modal aria-label="${esc(L.close)}">✕</button></div>
    ${!monetization.isPro() ? `<p class="note" style="margin-bottom:8px">${esc(L.proLimit)}</p>` : ''}
    ${list.length
      ? list.map(item => `<div class="history-item"><b>${esc(item.title)}</b><small>${esc(item.sideA)} ${item.faultA}% · ${esc(item.sideB)} ${item.faultB}% · ❤️ ${item.health}/100 · ${esc(day(item.savedAt))}</small></div>`).join('')
      : `<p class="note">${esc(L.empty)}</p>`}
    <div style="display:flex;gap:10px;margin-top:16px">
      ${list.length ? `<button class="secondary" data-clear-history>${esc(L.clear)}</button>` : ''}
      <button class="main" data-close-modal>${esc(L.close)}</button>
    </div>`;
  d.showModal();
}

/* --- Global Click Handler ----------------------------------------------------------------------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if ('lang' in d) {
    lang = saveLang(lang === 'fr' ? 'en' : 'fr');
    syncChrome();
    if (currentView === 'guide' && currentGuide) guide(currentGuide);
    else if (currentView === 'verdict' && talk) result();
  } else if ('demo' in d) {
    $('error').hidden = true;
    await open(getDemoConversation(lang));
  } else if ('legal' in d) {
    openLegal();
  } else if ('paywall' in d) {
    openPaywall();
  } else if ('history' in d) {
    openHistory();
  } else if ('closeModal' in d) {
    b.closest('dialog')?.close();
  } else if (d.buy) {
    const res = await monetization.purchase(d.buy);
    syncChrome();
    if (currentView === 'verdict' && talk) result();
    openPaywall(res.ok ? (lang === 'en' ? 'Purchase unlocked!' : 'Achat débloqué !') : (res.error || 'Error'));
  } else if ('rewardAd' in d) {
    const res = await monetization.watchRewardedAd();
    if (currentView === 'verdict' && talk) result();
    openPaywall(res.ok ? (lang === 'en' ? '+1 Story credit added!' : '+1 crédit Story ajouté !') : '');
  } else if ('restore' in d) {
    const res = await monetization.restorePurchases();
    syncChrome();
    if (currentView === 'verdict' && talk) result();
    openPaywall(res.restored
      ? (lang === 'en' ? 'Pro subscription restored!' : 'Abonnement Pro restauré !')
      : (lang === 'en' ? 'No previous Pro purchase found.' : 'Aucun achat Pro précédent trouvé.'));
  } else if ('clearHistory' in d) {
    monetization.clearHistory();
    openHistory();
  } else if (d.guide) guide(d.guide);
  else if (d.phone) { phone = d.phone; guide(d.id); }
  else if ('home' in d) { talk = null; currentGuide = null; show('home'); }
  else if ('file' in d) $('file').click();
  else if ('shots' in d) $('shots').click();
  else if ('whatsapp' in d) location.href = 'whatsapp://';
  else if ('days' in d) { days = +d.days; const y = scrollY; judge().then(() => scrollTo(0, y)); }
  else if ('paste' in d) {
    const parsed = parseText($('text').value);
    if (parsed.length) receive(parsed);
    else { $('paste-error').textContent = t(lang).pasteErr; $('paste-error').hidden = false; }
  }
});

/* --- Fichier partagé depuis une autre application ------------------------------------------------ */
const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer;
async function fromUrl(url) {
  if (!url?.startsWith('file:')) return;
  try { const { data } = await native.Filesystem.readFile({ path: url }); await readBuffer(bytes(data), decodeURIComponent(url)); } catch { fail(t(lang).badShared); }
}
async function fromInbox() {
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

syncChrome();
if (!monetization.isPro()) monetization.showBannerAd();
