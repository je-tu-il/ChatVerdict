/* Story-Ready Visual Verdict Card Generator (9:16 PNG via HTML5 Canvas) */

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = String(text || '').split(/\s+/);
  let line = '', lines = 0;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines++;
      if (lines >= maxLines) {
        ctx.fillText(line.slice(0, -1) + '…', x, y);
        return y + lineHeight;
      }
      ctx.fillText(line, x, y);
      line = w;
      y += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) { ctx.fillText(line, x, y); y += lineHeight; }
  return y;
}

export function renderStoryCardCanvas({ sideA, sideB, leftPct, rightPct, title, why, health, healthLabel, sparkText, sparkWho, lang = 'fr' }) {
  const W = 1080, H = 1920;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  // Background
  ctx.fillStyle = '#14110f';
  ctx.fillRect(0, 0, W, H);

  // Top duel split banner
  const splitY = 120, splitH = 620;
  const wA = Math.round(W * Math.max(0.22, Math.min(0.78, leftPct / 100)));
  ctx.fillStyle = '#ff5a3c';
  ctx.fillRect(0, splitY, wA, splitH);
  ctx.fillStyle = '#0f4c45';
  ctx.fillRect(wA, splitY, W - wA, splitH);

  // Brand header
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 40px -apple-system, system-ui, Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ChatVerdict', 64, 78);
  ctx.fillStyle = '#b7ada6';
  ctx.font = '600 28px -apple-system, system-ui, Helvetica, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(lang === 'en' ? '100% On-Device AI' : 'IA 100 % hors-ligne', W - 64, 78);

  // Duel names & percentages
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = '700 46px -apple-system, system-ui, Helvetica, Arial, sans-serif';
  ctx.fillText(String(sideA).slice(0, 14), 56, splitY + 90);
  ctx.font = '900 132px -apple-system, system-ui, Helvetica, Arial, sans-serif';
  ctx.fillText(`${leftPct}%`, 56, splitY + splitH - 54);

  ctx.textAlign = 'right';
  ctx.font = '700 46px -apple-system, system-ui, Helvetica, Arial, sans-serif';
  ctx.fillText(String(sideB).slice(0, 14), W - 56, splitY + 90);
  ctx.font = '900 132px -apple-system, system-ui, Helvetica, Arial, sans-serif';
  ctx.fillText(`${rightPct}%`, W - 56, splitY + splitH - 54);

  // Verdict card body
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(48, 790, W - 96, 980, 44);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#14110f';
  ctx.font = '900 66px -apple-system, system-ui, Helvetica, Arial, sans-serif';
  let y = wrapText(ctx, title, 96, 892, W - 192, 76, 2);

  ctx.fillStyle = '#4e4641';
  ctx.font = '500 38px -apple-system, system-ui, Helvetica, Arial, sans-serif';
  y = wrapText(ctx, why, 96, y + 24, W - 192, 52, 3);

  // Health bar
  y += 38;
  ctx.fillStyle = '#14110f';
  ctx.font = '700 34px -apple-system, system-ui, Helvetica, Arial, sans-serif';
  ctx.fillText(`${lang === 'en' ? 'Relationship Health' : 'État de la relation'} : ${healthLabel} (${health}/100)`, 96, y);
  y += 28;
  const barW = W - 192, barH = 34;
  const grad = ctx.createLinearGradient(96, y, 96 + barW, y);
  grad.addColorStop(0, '#c9291c');
  grad.addColorStop(0.4, '#ff9d42');
  grad.addColorStop(0.6, '#ffd95e');
  grad.addColorStop(1, '#2f9e6b');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(96, y, barW, barH, 17);
  ctx.fill();
  const markerX = 96 + Math.round(barW * Math.max(0, Math.min(100, health)) / 100);
  ctx.fillStyle = '#14110f';
  ctx.fillRect(markerX - 8, y - 10, 16, barH + 20);

  // Spark quote box
  if (sparkText) {
    y += 100;
    ctx.fillStyle = '#f6f1ed';
    ctx.beginPath();
    ctx.roundRect(96, y, W - 192, 260, 28);
    ctx.fill();
    ctx.fillStyle = '#ff5a3c';
    ctx.font = '800 30px -apple-system, system-ui, Helvetica, Arial, sans-serif';
    ctx.fillText(lang === 'en' ? `⚡ WHAT LIT THE FUSE — ${sparkWho}` : `⚡ CE QUI A MIS LE FEU — ${sparkWho}`, 132, y + 60);
    ctx.fillStyle = '#14110f';
    ctx.font = '600 36px -apple-system, system-ui, Helvetica, Arial, sans-serif';
    wrapText(ctx, `“${sparkText}”`, 132, y + 122, W - 264, 48, 3);
  }

  // Footer disclaimer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9b918a';
  ctx.font = '500 26px -apple-system, system-ui, Helvetica, Arial, sans-serif';
  ctx.fillText(
    lang === 'en'
      ? 'ChatVerdict · For entertainment only · Computed offline'
      : 'ChatVerdict · Divertissement uniquement · Calculé hors-ligne',
    W / 2,
    H - 64
  );

  return c;
}
