/* Un petit réseau de neurones (BERT, 8 bits) qui tourne dans l'application, sans réseau ni bibliothèque.
   Il lit une phrase et donne la probabilité qu'elle soit agressive, de 0 à 1. */
const gelu = x => { // approximation d'erf, erreur < 2e-7
  const z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + .3275911 * z);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-z * z);
  return x * .5 * (1 + (x < 0 ? -erf : erf));
};

export function createBrain(buffer, vocabText) {
  const size = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const base = 4 + size, H = head.size, T = {};
  for (const [name, rows, cols, at] of head.tensors) {
    const scale = new Float32Array(buffer, base + at, rows), raw = new Int8Array(buffer, base + at + rows * 4, rows * cols);
    if (name === 'word') { T.word = (id, out) => { for (let j = 0; j < cols; j++) out[j] += raw[id * cols + j] * scale[id]; }; continue; }
    const f = T[name] = new Float32Array(rows * cols);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) f[i * cols + j] = raw[i * cols + j] * scale[i];
  }
  const vocab = new Map(vocabText.trimEnd().split(/\r?\n/).map((w, i) => [w, i]));

  // Même découpage que BERT : minuscules, sans accents, ponctuation à part, puis morceaux de mots
  const tokens = text => {
    const clean = text.replace(/œ/gi, 'oe').replace(/[❤♥💕💖😍😘🥰💋😊☺🙏]/gu, ' love ').replace(/[😂🤣😹😅😜]/gu, ' lol ').toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[’‘]/g, "'");
    const ids = [101];
    for (const word of clean.match(/[\p{P}\p{S}]|[^\s\p{P}\p{S}]+/gu) || []) {
      const parts = []; let from = 0;
      while (from < word.length) {
        let to = word.length, id;
        while (to > from && (id = vocab.get((from ? '##' : '') + word.slice(from, to))) === undefined) to--;
        if (to === from) { parts.length = 0; parts.push(100); break; }
        parts.push(id); from = to;
      }
      ids.push(...parts);
      if (ids.length > 126) break;
    }
    return [...ids.slice(0, 127), 102];
  };
  const dense = (x, n, w, b, out) => {
    const inn = x.length / n, y = new Float32Array(n * out);
    for (let r = 0; r < n; r++) for (let i = 0; i < out; i++) {
      let s = b[i], a = r * inn, c = i * inn;
      for (const end = a + inn; a < end; a += 4, c += 4) s += x[a] * w[c] + x[a + 1] * w[c + 1] + x[a + 2] * w[c + 2] + x[a + 3] * w[c + 3];
      y[r * out + i] = s;
    }
    return y;
  };
  const norm = (x, n, w, b) => {
    for (let r = 0; r < n; r++) {
      let m = 0, v = 0; const at = r * H;
      for (let j = 0; j < H; j++) m += x[at + j]; m /= H;
      for (let j = 0; j < H; j++) v += (x[at + j] - m) ** 2; v = Math.sqrt(v / H + 1e-12);
      for (let j = 0; j < H; j++) x[at + j] = (x[at + j] - m) / v * w[j] + b[j];
    }
    return x;
  };
  return function harshness(text) {
    const ids = tokens(text), n = ids.length, D = H / head.heads;
    let x = new Float32Array(n * H);
    ids.forEach((id, r) => { const row = x.subarray(r * H, (r + 1) * H); T.word(id, row); for (let j = 0; j < H; j++) row[j] += T.pos[r * H + j]; });
    norm(x, n, T.en, T.eb);
    for (let l = 0; l < head.layers; l++) {
      // La réponse se lit sur le premier jeton : la dernière couche ne calcule que lui
      const m = l === head.layers - 1 ? 1 : n;
      const q = dense(x.subarray(0, m * H), m, T[l + 'qw'], T[l + 'qb'], H), k = dense(x, n, T[l + 'kw'], T[l + 'kb'], H), v = dense(x, n, T[l + 'vw'], T[l + 'vb'], H), mix = new Float32Array(m * H);
      for (let h = 0; h < head.heads; h++) for (let r = 0; r < m; r++) {
        const p = new Float32Array(n); let top = -Infinity, sum = 0;
        for (let c = 0; c < n; c++) { let s = 0; for (let j = h * D; j < (h + 1) * D; j++) s += q[r * H + j] * k[c * H + j]; top = Math.max(top, p[c] = s / Math.sqrt(D)); }
        for (let c = 0; c < n; c++) sum += p[c] = Math.exp(p[c] - top);
        for (let c = 0; c < n; c++) for (let j = h * D, a = p[c] / sum; j < (h + 1) * D; j++) mix[r * H + j] += a * v[c * H + j];
      }
      const att = dense(mix, m, T[l + 'ow'], T[l + 'ob'], H);
      for (let j = 0; j < att.length; j++) att[j] += x[j];
      norm(att, m, T[l + 'aw'], T[l + 'ab']);
      const mid = dense(att, m, T[l + 'iw'], T[l + 'ib'], T[l + 'ib'].length);
      for (let j = 0; j < mid.length; j++) mid[j] = gelu(mid[j]);
      x = dense(mid, m, T[l + 'dw'], T[l + 'db'], H);
      for (let j = 0; j < x.length; j++) x[j] += att[j];
      norm(x, m, T[l + 'nw'], T[l + 'nb']);
    }
    const pooled = dense(x.subarray(0, H), 1, T.pw, T.pb, H).map(Math.tanh), [no, yes] = dense(pooled, 1, T.cw, T.cb, 2);
    return 1 / (1 + Math.exp(no - yes));
  };
}
