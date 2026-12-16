// Zeichnet Skelett, Handspur und Referenzlinien der Analyse über das Video.
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32], [15, 19], [16, 20]];

export function nearestFrame(sf, t) {
  if (!sf?.length) return -1;
  let lo = 0, hi = sf.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (sf[m].t < t) lo = m; else hi = m; }
  return Math.abs(sf[lo].t - t) <= Math.abs(sf[hi].t - t) ? lo : hi;
}

export function drawAnalysis(ctx, result, { time, videoRect: r, mirrored, zoomLevel = 1, show }) {
  if (!result?.sf) return;
  const { sf, phases } = result;
  const i = nearestFrame(sf, time), f = sf[i], A = sf[phases.address];
  const p = (fr, j) => [r.x + (mirrored ? 1 - fr.lm[j][0] : fr.lm[j][0]) * r.w, r.y + fr.lm[j][1] * r.h];
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const lw = Math.max(1.5, r.w / 320) / zoomLevel;
  ctx.save();
  ctx.lineCap = 'round';

  if (show.reference) {
    ctx.setLineDash([lw * 4, lw * 4]); ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(255,210,31,.95)';
    const hip = mid(p(A, 23), p(A, 24)), nose = p(A, 0);
    ctx.beginPath(); ctx.moveTo(hip[0], r.y); ctx.lineTo(hip[0], r.y + r.h); ctx.stroke();
    const torso = Math.hypot(...[0, 1].map((k) => mid(p(A, 11), p(A, 12))[k] - hip[k]));
    ctx.beginPath(); ctx.arc(nose[0], nose[1], torso * 0.22, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (show.trail && i > phases.address) {
    ctx.strokeStyle = 'rgba(80,200,255,.95)'; ctx.lineWidth = lw * 1.2; ctx.beginPath();
    for (let k = phases.address; k <= i; k++) {
      const w = mid(p(sf[k], 15), p(sf[k], 16));
      if (k === phases.address) ctx.moveTo(...w); else ctx.lineTo(...w);
    }
    ctx.stroke();
  }
  if (show.club && result.club) {
    // Schlägerkopf geschätzt nach SwingScan (siehe club.js). Spur ab Ansprache.
    const q = ([x, y]) => [r.x + (mirrored ? 1 - x / result.W : x / result.W) * r.w, r.y + (y / result.H) * r.h];
    ctx.strokeStyle = 'rgba(255,120,60,.9)'; ctx.lineWidth = lw; ctx.beginPath();
    let started = false;
    for (let k = phases.address; k <= i; k++) {
      const c = result.club[k]; if (!c) continue;
      if (!started) { ctx.moveTo(...q(c.head)); started = true; } else ctx.lineTo(...q(c.head));
    }
    ctx.stroke();
    const c = result.club[i];
    if (c) { ctx.lineWidth = lw * 2; ctx.beginPath(); ctx.moveTo(...q(c.grip)); ctx.lineTo(...q(c.head)); ctx.stroke(); }
  }
  if (show.skeleton) {
    ctx.strokeStyle = f.detected ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.4)'; ctx.lineWidth = lw * 1.6;
    for (const [a, b] of BONES) { ctx.beginPath(); ctx.moveTo(...p(f, a)); ctx.lineTo(...p(f, b)); ctx.stroke(); }
    ctx.fillStyle = '#ffd21f';
    for (const j of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) { ctx.beginPath(); ctx.arc(...p(f, j), lw * 2, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}
