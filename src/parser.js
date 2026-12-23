/* Lecture des conversations : export WhatsApp, export Instagram, sauvegarde SMS Android, texte collé.
   Résultat : [{ name, messages: [{ sender, text, at }] }], une entrée par conversation trouvée. */

const DATE = String.raw`(\d{1,4}[\/.-]\d{1,2}[\/.-]\d{1,4}),?\s+(?:à\s+)?(\d{1,2})[:.h](\d{2})(?:[:.](\d{2}))?\s*([AaPp])?\.?[Mm]?\.?`;
const IOS = new RegExp(String.raw`^\[${DATE}\]\s+([^:]{1,60}):\s?(.*)$`);
const ANDROID = new RegExp(String.raw`^${DATE}\s+[-–]\s+([^:]{1,60}):\s?(.*)$`);
const SYSTEM = new RegExp(String.raw`^\[?${DATE}\]?\s+(?:[-–]\s+)?`);
const PLAIN = /^([\p{L}\d][\p{L}\d _.'-]{0,24}?)\s?:\s+(.+)$/u;
const NOISE = /^(<.{3,40}>|(image|vidéo|video|audio|gif|sticker|autocollant|document|photo|contact)[^.]{0,20}(absente?|omise?|omitted|supprimée?)|(ce message a été supprimé|vous avez supprimé ce message|this message was deleted|null)\.?|.*(chiffrés de bout en bout|end-to-end encrypted).*)$/i;

function when(date, h, m, s, half, monthFirst) {
  const p = date.split(/[/.-]/).map(Number);
  let [d, mo, y] = p[0] > 31 ? [p[2], p[1], p[0]] : monthFirst ? [p[1], p[0], p[2]] : p;
  if (y < 100) y += 2000;
  if (half) h = (+h % 12) + (/p/i.test(half) ? 12 : 0);
  return new Date(y, mo - 1, d, +h, +m, +(s || 0)).getTime();
}

function readText(raw) {
  const lines = raw.replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '').replace(/[\u202f\u00a0]/g, ' ').split(/\r?\n/);
  // Un deuxième nombre supérieur à 12 trahit une date à l'américaine
  const monthFirst = lines.some(l => { const m = l.match(SYSTEM); const p = m && m[1].split(/[/.-]/).map(Number); return p && p[0] <= 12 && p[1] > 12; });
  const out = [];
  let last = null;
  const dated = lines.some(l => IOS.test(l) || ANDROID.test(l));
  for (const line of lines) {
    const m = line.match(IOS) || line.match(ANDROID);
    if (m) { last = { sender: m[6].trim(), text: m[7], at: when(m[1], m[2], m[3], m[4], m[5], monthFirst) }; out.push(last); continue; }
    if (dated && SYSTEM.test(line)) { last = null; continue; }        // « Untel a changé de numéro »
    const p = !dated && line.trim().match(PLAIN);
    if (p) { last = { sender: p[1].trim(), text: p[2], at: null }; out.push(last); continue; }
    if (last && line.trim()) last.text += '\n' + line.trim();
  }
  return out;
}

// Instagram écrit l'UTF-8 octet par octet dans son JSON
const mend = s => { if (!/[\u00c2-\u00f4][\u0080-\u00bf]/.test(s) || /[^\u0000-\u00ff]/.test(s)) return s; try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(s, c => c.charCodeAt(0))); } catch { return s; } };
function readInstagram(data) {
  return data.messages.filter(m => typeof m?.sender_name === 'string' && typeof m.content === 'string')
    .map(m => ({ sender: mend(m.sender_name).trim(), text: mend(m.content), at: Math.abs(m.timestamp_ms) < 8e15 ? m.timestamp_ms : null }));
}

const entity = s => s.replace(/&#(x?)([\da-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&(lt|gt|quot|apos|amp);/g, (_, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e]));
function readSmsXml(raw) {
  const talks = new Map();
  for (const [tag] of raw.matchAll(/<sms\s[^>]*>/g)) {
    const a = Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], entity(m[2])]));
    const known = a.contact_name && !/^\(?unknown\)?$/i.test(a.contact_name), who = known ? a.contact_name : a.address;
    if (!who || !a.body || a.body === 'null') continue;
    if (!talks.has(who)) talks.set(who, []);
    talks.get(who).push({ sender: a.type === '2' ? 'Moi' : who, text: a.body, at: +a.date || null });
  }
  return [...talks].map(([name, messages]) => ({ name, messages }));
}

const finish = talks => {
  const byName = new Map();
  for (const t of talks) byName.set(t.name, [...(byName.get(t.name) || []), ...t.messages]);   // message_1.json, message_2.json...
  return [...byName].map(([name, messages]) => ({
    name, messages: messages.map(m => ({ ...m, text: m.text.trim() })).filter(m => m.sender && m.text && !NOISE.test(m.text)).map((m, i) => ({ m, i }))
      .sort((a, b) => (a.m.at && b.m.at ? a.m.at - b.m.at : 0) || a.i - b.i).map(x => x.m)
  })).filter(t => new Set(t.messages.map(m => m.sender)).size > 1)
    .sort((a, b) => (b.messages.at(-1).at || 0) - (a.messages.at(-1).at || 0));
};

export const parseText = (raw, name) => finish(readAny(raw, name));
function readAny(raw, name = 'Conversation') {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  const t = raw.trimStart();
  if (t[0] === '{') {
    try { const d = JSON.parse(raw); return Array.isArray(d.messages) ? [{ name: mend(d.title || name), messages: readInstagram(d) }] : []; } catch { return []; }
  }
  if (/<smses|<sms\s/.test(t.slice(0, 4000))) return readSmsXml(raw);
  return [{ name, messages: readText(raw) }];
}

/* --- Archives ZIP : WhatsApp sur iPhone et Instagram en envoient --------------------------------- */
async function* unzip(buf, wanted) {
  const v = new DataView(buf), b = new Uint8Array(buf);
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Archive illisible');
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n--;) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (!wanted(name)) continue;
    const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), data = b.subarray(start, start + size);
    const text = method ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(data);
    yield { name, text };
  }
}

export async function parseFile(buf, filename = '') {
  const b = new Uint8Array(buf);
  const title = filename.replace(/^.*[\\/]/, '').replace(/\.\w+$/, '').replace(/^(Discussion|Conversation|Chat) WhatsApp avec |^WhatsApp Chat (with|-) /i, '').replace(/^_chat$/, '') || 'Conversation';
  if (b[0] !== 0x50 || b[1] !== 0x4b) return parseText(new TextDecoder().decode(b), title);
  const talks = [];
  for await (const f of unzip(buf, n => /(\.txt|message_\d+\.json|\.xml)$/i.test(n) && !/__MACOSX/.test(n)))
    talks.push(...readAny(f.text, /\.json$/.test(f.name) ? f.name.split('/').at(-2) : title));
  return finish(talks);
}
