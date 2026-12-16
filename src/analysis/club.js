// Schlägerkopf-Schätzung aus den Handpunkten.
// Portiert aus SwingScan, HeuristicClubDetector (MIT, https://github.com/ckirby04/SwingScan,
// src/swingscan/club/detector.py). Unterschied: Rechnung in Pixeln statt in [0,1],
// damit Hochkant-Videos nicht verzerrt werden.
const LW = 15, RW = 16, LE = 13, RE = 14, LS = 11, RS = 12;
const FINGERS = [[15, 19], [15, 17], [15, 21], [16, 20], [16, 18], [16, 22]];

export function estimateClub(lm, W, H, { ratio = 3.8, minWrist = 0.3, minFinger = 0.2 } = {}) {
  const P = (j) => [lm[j][0] * W, lm[j][1] * H];
  if (lm[LW][2] < minWrist || lm[RW][2] < minWrist) return null;
  const g = [(P(LW)[0] + P(RW)[0]) / 2, (P(LW)[1] + P(RW)[1]) / 2];
  let dx = 0, dy = 0, ws = 0;
  for (const [w, f] of FINGERS) {
    const vis = lm[f][2];
    if (vis < minFinger) continue;
    dx += (P(f)[0] - P(w)[0]) * vis; dy += (P(f)[1] - P(w)[1]) * vis; ws += vis;
  }
  if (ws < 1e-6) {
    const s = [(P(LS)[0] + P(RS)[0]) / 2, (P(LS)[1] + P(RS)[1]) / 2];
    dx = g[0] - s[0]; dy = g[1] - s[1];
  }
  const n = Math.hypot(dx, dy);
  const [ux, uy] = n < 1e-6 ? [0, 1] : [dx / n, dy / n];
  const fl = [[LE, LW], [RE, RW]].filter(([e]) => lm[e][2] >= minWrist).map(([e, w]) => Math.hypot(P(w)[0] - P(e)[0], P(w)[1] - P(e)[1]));
  let scale = fl.length ? fl.reduce((a, b) => a + b) / fl.length : 0.5 * Math.hypot(P(LS)[0] - P(RS)[0], P(LS)[1] - P(RS)[1]);
  if (scale < 1e-6) scale = 0.1 * Math.min(W, H);
  const len = ratio * scale;
  return { grip: g, head: [Math.max(0, Math.min(W, g[0] + ux * len)), Math.max(0, Math.min(H, g[1] + uy * len))] };
}
