// Synthetischer Schwung: prüft, ob die Phasen-Heuristik plausible Zeitpunkte findet.
import assert from 'node:assert/strict';
import { smoothFrames, detectPhases, computeMetrics, coachHints } from '../src/analysis/metrics.js';

const fps = 60, frames = [];
const lerp = (a, b, u) => a + (b - a) * Math.max(0, Math.min(1, u));
for (let i = 0; i <= 3 * fps; i++) {
  const t = i / fps;
  let wy = 0.7, wx = 0.5;
  if (t > 0.5 && t <= 1.4) { const u = (t - 0.5) / 0.9; wy = lerp(0.7, 0.2, u); wx = lerp(0.5, 0.35, u); }
  else if (t > 1.4 && t <= 1.65) { const u = (t - 1.4) / 0.25; wy = lerp(0.2, 0.72, u); wx = lerp(0.35, 0.5, u); }
  else if (t > 1.65 && t <= 2.0) { const u = (t - 1.65) / 0.35; wy = lerp(0.72, 0.25, u); wx = lerp(0.5, 0.65, u); }
  else if (t > 2.0) { wy = 0.25; wx = 0.65; }
  const lm = Array.from({ length: 33 }, () => [0.5, 0.5, 1]);
  lm[0] = [0.5, 0.25, 1]; lm[11] = [0.55, 0.35, 1]; lm[12] = [0.45, 0.35, 1];
  lm[23] = [0.53, 0.6, 1]; lm[24] = [0.47, 0.6, 1]; lm[25] = [0.54, 0.75, 1]; lm[26] = [0.46, 0.75, 1];
  lm[27] = [0.54, 0.9, 1]; lm[28] = [0.46, 0.9, 1];
  lm[13] = [(0.55 + wx) / 2, (0.35 + wy) / 2, 1]; lm[14] = [(0.45 + wx) / 2, (0.35 + wy) / 2, 1];
  lm[15] = [wx + 0.01, wy, 1]; lm[16] = [wx - 0.01, wy, 1];
  const wl = lm.map(([x, y]) => [x - 0.5, y - 0.6, 0]);
  frames.push({ t, lm, wl });
}
const sf = smoothFrames(frames);
const ph = detectPhases(sf, 1000, 1000, 'right');
const at = (k) => sf[ph[k]].t;
console.log(Object.fromEntries(Object.keys(ph).map((k) => [k, at(k).toFixed(2)])));
assert.ok(Math.abs(at('address') - 0.5) < 0.1, 'address');
assert.ok(Math.abs(at('top') - 1.4) < 0.06, 'top');
assert.ok(Math.abs(at('impact') - 1.65) < 0.06, 'impact');
assert.ok(at('finish') >= 1.95 && at('finish') < 2.3, 'finish');
const m = computeMetrics(sf, ph, 1000, 1000, 'right', 'face');
const tempo = m.find((x) => x.key === 'tempo').value;
console.log('tempo', tempo.toFixed(2));
assert.ok(tempo > 3 && tempo < 4.2, 'tempo');
console.log(coachHints(m, 'face').map((h) => h.title));
console.log('OK');
