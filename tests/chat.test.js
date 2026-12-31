import test from 'node:test'; import assert from 'node:assert'; import zlib from 'node:zlib';
import { parseText, parseFile } from '../src/parser.js'; import { analyze, since } from '../src/analyzer.js'; import { secondOpinion } from '../src/analyzer.js'; import { readCapture, joinCaptures } from '../src/captures.js';
const IOS = '[21/11/2026, 14:30:15] Léa: \u200eLes messages sont chiffrés de bout en bout.\n[21/11/2026 14:31:00] Léa: Tu réponds jamais\nvraiment\n\u200e[21/11/2026 14:32:00] Karim B.: \u200eimage absente\n[21/11/2026, 14:35:00] Karim B.: Tu te fais des films : encore';
const AND = '21/11/2026 à 14:30 - Les messages sont chiffrés\n21/11/2026 à 14:31 - Léa: Coucou\n21/11/2026 à 14:32 - Léa a changé de numéro\n21/11/2026 à 14:33 - Karim: <Médias omis>\n22/11/2026 à 09:00 - Karim: Salut';
test('WhatsApp iPhone et Android', () => {
  const [i] = parseText(IOS); assert.deepEqual(i.messages.map(m => [m.sender, m.text]), [['Léa', 'Tu réponds jamais\nvraiment'], ['Karim B.', 'Tu te fais des films : encore']]);
  assert.equal(new Date(i.messages[0].at).getMonth(), 10);
  const [a] = parseText(AND); assert.deepEqual(a.messages.map(m => m.text), ['Coucou', 'Salut']);
  const [us] = parseText('[11/21/26, 2:30:15\u202fPM] A: hi\n[11/21/26, 2:31:15\u202fPM] B: yo'); assert.equal(new Date(us.messages[0].at).getHours(), 14);
});
test('Instagram : ordre, accents réparés', () => {
  const bad = s => Buffer.from(s, 'utf8').toString('latin1');
  const [t] = parseText(JSON.stringify({ title: bad('Zoé'), messages: [{ sender_name: bad('Zoé'), content: bad('été ❤️'), timestamp_ms: 2000 }, { sender_name: 'Max', content: 'a', timestamp_ms: 1000 }, { sender_name: 'Max', share: {} }] }));
  assert.equal(t.name, 'Zoé'); assert.deepEqual(t.messages.map(m => m.text), ['a', 'été ❤️']);
});
test('SMS Android et texte collé', () => {
  const r = parseText('<?xml version="1.0"?><smses count="3"><sms address="+336" date="1000" type="1" body="&#233;t&amp;" contact_name="Ana" /><sms address="+336" date="2000" type="2" body="ok" contact_name="Ana" /><sms address="999" date="1" type="1" body="pub" contact_name="(Unknown)" /></smses>');
  assert.equal(r.length, 1); assert.deepEqual(r[0].messages.map(m => [m.sender, m.text]), [['Ana', 'ét&'], ['Moi', 'ok']]);
  assert.equal(parseText('Moi : salut\nLui : yo')[0].messages.length, 2);
  for (const x of ['', '   ', '{', '{"a":1}', 'rien']) assert.deepEqual(parseText(x), []);
});
function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [n, c, m] of files) { const name = Buffer.from(n), raw = Buffer.from(c), d = m ? zlib.deflateRawSync(raw) : raw;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50); h.writeUInt16LE(m ? 8 : 0, 8); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(name.length, 26);
    const e = Buffer.alloc(46); e.writeUInt32LE(0x02014b50); e.writeUInt16LE(m ? 8 : 0, 10); e.writeUInt32LE(d.length, 20); e.writeUInt32LE(raw.length, 24); e.writeUInt16LE(name.length, 28); e.writeUInt32LE(at, 42);
    parts.push(h, name, d); dir.push(e, name); at += 30 + name.length + d.length; }
  const cd = Buffer.concat(dir), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(at, 16);
  const z = Buffer.concat([...parts, cd, end]); return z.buffer.slice(z.byteOffset, z.byteOffset + z.length);
}
test('archives : WhatsApp iPhone, Instagram en plusieurs morceaux', async () => {
  assert.equal((await parseFile(zip([['_chat.txt', IOS, 1], ['photo.jpg', 'x', 0]]), 'WhatsApp Chat - Karim.zip'))[0].name, 'Karim');
  const j = (t, s) => JSON.stringify({ title: 'Zo', messages: [{ sender_name: s, content: 'm' + t, timestamp_ms: t }] });
  const r = await parseFile(zip([['messages/inbox/zo_1/message_1.json', j(2, 'A'), 1], ['messages/inbox/zo_1/message_2.json', j(1, 'B'), 0]]), 'instagram.zip');
  assert.deepEqual(r.map(t => t.messages.map(m => m.text)), [['m1', 'm2']]);
});
test('verdict', () => {
  const m = (sender, text, at) => ({ sender, text, at });
  const r = analyze([m('L', 'Tu fais jamais attention', 1e3), m('K', "T'es folle, dégage", 61e3), m('L', 'Pardon', 90e3)]);
  assert.equal(r.verdict, 'one'); assert.equal(r.worst.name, 'K'); assert.equal(r.spark.who, 'L'); assert.equal(r.sides[0].fault + r.sides[1].fault, 100);
  assert.equal(analyze([m('A', 'Je suis contente', 1), m('B', 'Le concert est super', 2)]).verdict, 'calm');
  assert.equal(analyze([m('A', 'seul', 1)]), null);
  assert.equal(since([m('A', 'x', 0 + 1), m('B', 'y', 9e9)], 7).length, 1);
});

const say = t => parseText(t)[0].messages;
test('le contexte change le poids', () => {
  const joke = analyze(say("Léa : t'es nul\nTom : mdr toi même\nLéa : on mange quoi ce soir")); assert.equal(joke.doubts.length, 1); assert.ok(joke.sides.every(s => s.toxicity < 20));
  const quoted = analyze(say("Léa : hier tu m'as traitée de connasse\nTom : ta gueule")); assert.equal(quoted.worst.name, 'Tom'); assert.ok(quoted.worst.fault > 80);
  const fake = analyze(say("Léa : je suis triste\nTom : désolé mais tu exagères\nLéa : ok")); assert.equal(fake.worst.name, 'Tom'); assert.equal(fake.worst.sorry, 0); assert.equal(fake.worst.fakeSorry, 1);
  assert.equal(analyze(say("Léa : tu écoutes jamais\nTom : t'écoutes jamais non plus")).proofs.length, 2);
});
test('les verdicts sont variés', () => {
  const talks = ["A : t'es con\nB : arrête s'il te plaît", "A : t'es con\nB : tg", "A : laisse tomber\nB : tu te fais des films", "A : tu réponds jamais\nB : pardon, je comprends", "A : tu vas le regretter\nB : comme tu veux", "A : comme d'hab\nB : dégage\nB : tu fais pitié"];
  const shares = talks.map(t => analyze(say(t)).sides.find(s => s.name === 'A').fault);
  assert.ok(new Set(shares).size >= 5, shares.join()); assert.ok(shares.filter(s => Math.abs(s - 50) < 4).length <= 1, shares.join());
  assert.ok(Math.max(...shares) > 85 && Math.min(...shares) < 35, shares.join());
});
test('second avis : court et sans identité', () => {
  const m = say("Léa : Tom t'es nul\nTom : mdr\nLéa : appelle le 06 12 34 56 78 https://x.fr"), o = secondOpinion(m, analyze(m));
  assert.ok(!/Tom|Léa|06 12|https/.test(JSON.stringify(o))); assert.ok(o.messages.length <= 40);
});
test('captures : côtés, bulles, prénom, répétitions', () => {
  const l = (text, x, y, w = .4, h = .02) => ({ text, x, y, w, h });
  const one = readCapture([l('9:41', .06, .02), l('Léa', .2, .07), l("Aujourd'hui", .42, .14, .16), l('Tu rentres', .06, .2), l('quand ? 14:32', .06, .222), l('Laisse tomber 14:33 ✓✓', .5, .3, .45), l('Message', .15, .95)]);
  assert.equal(one.name, 'Léa'); assert.deepEqual(one.messages, [{ me: false, text: 'Tu rentres quand ?' }, { me: true, text: 'Laisse tomber' }]);
  const two = readCapture([l('Laisse tomber', .5, .15), l('Sympa', .06, .25)]);
  assert.deepEqual(joinCaptures([one, two]).messages.map(m => [m.sender, m.text]), [['Léa', 'Tu rentres quand ?'], ['Moi', 'Laisse tomber'], ['Léa', 'Sympa']]);
});
import fs from 'node:fs'; import { createBrain } from '../src/brain.js'; import { aimed, readTone } from '../src/tone.js';
const file = f => fs.readFileSync(new URL('../src/model/' + f, import.meta.url));
const bin = file('tone.bin'), judge = createBrain(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length), file('vocab.txt').toString('utf8'));
test('modèle local : agressif ou pas', () => {
  for (const t of ["t'es une ordure", 'sans moi tu serais rien', 'tu me répugnes']) assert.ok(judge(t) > .7, `${t} ${judge(t)}`);
  for (const t of ["je t'aime mon cœur ❤️", 'tu fais quoi', 'ok', 'tu rentres à quelle heure ce soir ?', 'merci pour hier', "tu peux acheter du pain s'il te plaît"]) assert.ok(judge(t) < .5, `${t} ${judge(t)}`);
  assert.ok(judge('a'.repeat(5000)) >= 0 && judge('') >= 0);
});
test('le ton ne juge que ce qui vise l\'autre, et change le verdict', async () => {
  assert.ok(aimed('tu me fatigues') && aimed('quel boulet') && !aimed('mon chef est un abruti fini vraiment') && !aimed('je me sens nul'));
  const talk = [['A', 'coucou ça va ?'], ['B', "t'es une ordure"], ['A', "pourquoi tu dis ça, j'ai rien fait"], ['B', 'tu me répugnes'], ['A', 'on peut en parler ?'], ['B', 'sans moi tu serais rien']].map(([sender, text]) => ({ sender, text }));
  const scores = new Map(); assert.ok(await readTone(talk, scores, () => {}, judge));
  assert.ok(!scores.has("t'es con"));
  const before = analyze(talk), after = analyze(talk, scores);
  const b = r => r.sides.find(s => s.name === 'B');
  assert.ok(b(after).harsh > b(before).harsh); assert.equal(after.worst.name, 'B'); assert.equal(after.sides.find(s => s.name === 'A').harsh, 0);
});
test('sans le modèle, le verdict marche comme avant', async () => {
  const m = [{ sender: 'A', text: 'tu as mangé ?' }, { sender: 'B', text: 'dégage' }];
  assert.equal(await readTone(m, new Map()), false); assert.equal(analyze(m, new Map()).worst.name, 'B');
});
test('une insulte sur quelqu\'un d\'autre ne compte pas', () => {
  const harsh = text => analyze([{ sender: 'A', text }, { sender: 'B', text: 'ah' }]).sides.find(s => s.name === 'A').harsh;
  assert.equal(harsh('le prof est un connard'), 0); assert.ok(harsh('connard') > 0); assert.ok(harsh("la vérité est que t'es un connard") > 0);
});

import { getDemoConversation } from '../src/demo.js';
import { createMonetization, PRODUCTS } from '../src/monetization.js';
import { t, detectLang, saveLang } from '../src/i18n.js';

test('démo 1-clic FR et EN : étincelle, chronologie, rôles et disputes complets', () => {
  for (const lang of ['fr', 'en']) {
    const demo = getDemoConversation(lang, 1770000000000);
    assert.equal(demo.isDemo, true);
    assert.ok(demo.messages.length >= 20);
    const r = analyze(demo.messages);
    assert.ok(r && r.verdict !== 'calm', `${lang} verdict should not be calm`);
    assert.ok(r.spark, `${lang} should detect spark`);
    assert.ok(r.proofs.length >= 3, `${lang} should have multiple proofs`);
    assert.ok(r.timeline.length >= 4, `${lang} should render timeline`);
    assert.ok(r.fights.length >= 1, `${lang} should detect fight`);
    assert.ok(r.roles.some(Boolean), `${lang} should assign roles`);
    assert.ok(r.doubts.length >= 1, `${lang} should detect humorous doubt`);
  }
});

test('monétisation hybride : crédits, Pro, restauration, historique et mentions légales', async () => {
  const m = createMonetization({ platform: 'web', plugins: null });
  assert.equal(m.isPro(), false);
  assert.equal(m.getCredits(), 1);
  assert.equal(m.canExportStoryCard(), true);
  assert.equal(m.consumeStoryCredit().via, 'credit');
  assert.equal(m.getCredits(), 0);
  assert.equal(m.canExportStoryCard(), false);

  // Rewarded ad fallback grants +1 credit
  const rw = await m.watchRewardedAd();
  assert.equal(rw.ok, true);
  assert.equal(m.getCredits(), 1);

  // Consumable 5-pack
  const pack = await m.purchase('CREDITS_5');
  assert.equal(pack.ok, true);
  assert.equal(pack.product.id, PRODUCTS.CREDITS_5.id);
  assert.equal(m.getCredits(), 6);

  // Free history limited to 1 item
  m.saveVerdictToHistory({ title: 'First', sideA: 'A', sideB: 'B', faultA: 70, faultB: 30, health: 45, count: 20 });
  const second = m.saveVerdictToHistory({ title: 'Second', sideA: 'A', sideB: 'B', faultA: 60, faultB: 40, health: 55, count: 18 });
  assert.equal(second.limited, true);
  assert.equal(m.getHistory().length, 1);

  // Banner ad shown on free tier, blocked on Pro
  assert.equal((await m.showBannerAd()).shown, true);
  const sub = await m.purchase('PRO_ANNUAL');
  assert.equal(sub.ok, true);
  assert.equal(m.isPro(), true);
  assert.equal((await m.showBannerAd()).shown, false);
  assert.equal(m.consumeStoryCredit().via, 'pro');

  // Pro allows unlimited history & restore purchases works
  m.saveVerdictToHistory({ title: 'Third', sideA: 'A', sideB: 'B', faultA: 55, faultB: 45, health: 65, count: 30 });
  assert.equal(m.getHistory().length, 2);
  const restored = await m.restorePurchases();
  assert.equal(restored.ok, true);
  assert.equal(restored.restored, true);
  assert.match(m.getAutoRenewalDisclosure('fr'), /24 h|24 heures/);
  assert.match(m.getAutoRenewalDisclosure('en'), /24 hours/);

  // i18n helper sanity
  const mem = new Map();
  const fakeStore = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  saveLang('en', fakeStore);
  assert.equal(detectLang(fakeStore), 'en');
  assert.ok(t('en').legal.licenseBody.includes('Open RAIL++-M'));
  assert.ok(t('fr').legal.licenseBody.includes('Open RAIL++-M'));
});
