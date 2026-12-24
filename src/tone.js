/* Le ton des messages que les phrases connues n'ont pas attrapés, jugé par le petit modèle local (brain.js).
   Rien ne quitte le téléphone : le modèle (4,7 Mo) est livré avec l'application. */
import { createBrain } from './brain.js';
import { HARSH } from './analyzer.js';

const YOU = /(?<![\p{L}])(?:tu|toi|te|ta|ton|tes|t['’]\p{L}+|vous|votre)(?![\p{L}])/iu;
const ELSE = /(?<![\p{L}])(?:je|j['’]\p{L}+|il|elle|le|la|les|mon|ma|on|c['’]est|ce)(?![\p{L}])/iu;
/* « Mon chef est nul » n'est pas un reproche à l'autre : on ne juge que ce qui s'adresse à lui */
export const aimed = s => YOU.test(s) || ((s.match(/[\p{L}\p{N}'’]+/gu) || []).length <= 4 && !ELSE.test(s));
const known = s => HARSH.some(([, , , r]) => r.test(s));
export const LIMIT = 400;

let brain = null;
async function load() {
  const get = async f => { const r = await fetch(`model/${f}`); if (!r.ok) throw new Error(f); return r; };
  const [bin, vocab] = await Promise.all([get('tone.bin').then(r => r.arrayBuffer()), get('vocab.txt').then(r => r.text())]);
  return createBrain(bin, vocab);
}

/* Complète `scores` (texte → 0 à 1), en partant des messages les plus récents. Rend false si le modèle manque. */
export async function readTone(messages, scores, progress = () => {}, model = null) {
  const todo = [...new Set(messages.map(m => m.text).reverse())].filter(t => t.length > 1 && aimed(t) && !known(t)).slice(0, LIMIT).filter(t => !scores.has(t));
  if (!todo.length) return true;
  let judge = model;
  try { judge ||= await (brain ||= load()); } catch { brain = null; return false; }
  let pause = performance.now();
  for (const [i, text] of todo.entries()) {
    scores.set(text, judge(text));
    if (performance.now() - pause > 60) { progress(i + 1, todo.length); await new Promise(r => setTimeout(r)); pause = performance.now(); }
  }
  return true;
}
