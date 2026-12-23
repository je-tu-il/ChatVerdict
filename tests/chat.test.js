import test from 'node:test'; import assert from 'node:assert'; import zlib from 'node:zlib';
import { parseText, parseFile } from '../src/parser.js'; import { analyze, since } from '../src/analyzer.js';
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
