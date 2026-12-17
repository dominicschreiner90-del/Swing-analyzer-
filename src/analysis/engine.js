// Analyse eines Schwungvideos im Browser.
// - Körperpunkte: MediaPipe Pose Landmarker (Google, Apache-2.0)
// - Schwungphasen: SwingNet aus GolfDB (McNally et al., CC BY-NC 4.0), nach ONNX umgewandelt
// - Messwerte und Hinweise: ./metrics.js
import { PoseLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import * as ort from 'onnxruntime-web/wasm';
import { smoothFrames, detectPhases, computeMetrics, coachHints, takeawayBefore, PHASES } from './metrics.js';
import { compareWithPros, swingscanHints } from './swingscan.js';
import { estimateClub } from './club.js';

const BASE = import.meta.env.BASE_URL;
const abs = (p) => new URL(BASE + p, window.location.href).href;

let swingnet = null;

// Pro Durchlauf eine frische Instanz: MediaPipe verlangt aufsteigende Zeitstempel je Instanz.
async function makeLandmarker(modelKey, forceCpu = false) {
  const fs = await FilesetResolver.forVisionTasks(abs('mediapipe'));
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: abs(`models/pose_landmarker_${modelKey}.task`), delegate },
    runningMode: 'VIDEO', numPoses: 1,
  });
  if (forceCpu) return PoseLandmarker.createFromOptions(fs, opts('CPU'));
  try { return await PoseLandmarker.createFromOptions(fs, opts('GPU')); }
  catch (err) { console.warn('GPU nicht verfügbar, nutze CPU', err); return PoseLandmarker.createFromOptions(fs, opts('CPU')); }
}

class NoPersonError extends Error {}

// Jedes Bild wird auf höchstens 640 px verkleinert auf eine Zeichenfläche kopiert und von dort ausgewertet.
// Das ist schneller und läuft auch auf Handys zuverlässig (Video-Elemente im Hintergrund liefern dort teils leere Bilder).
let cv = null, cvx = null;
function frameCanvas(video) {
  const r = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.round(video.videoWidth * r), h = Math.round(video.videoHeight * r);
  if (!cv) { cv = document.createElement('canvas'); cvx = cv.getContext('2d', { willReadFrequently: false }); }
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  cvx.drawImage(video, 0, 0, w, h);
  return cv;
}

async function getSwingNet() {
  if (swingnet) return swingnet;
  ort.env.wasm.wasmPaths = abs('ort/');
  // Mehrere Threads lieferten im Test falsche Ergebnisse (Sicherheit ~0), darum bewusst nur ein Thread.
  ort.env.wasm.numThreads = 1;
  swingnet = await ort.InferenceSession.create(abs('models/swingnet.onnx'), { executionProviders: ['wasm'] });
  return swingnet;
}

// SwingNet-Eingabe wie im GolfDB-Skript test_video.py: auf 160 px skalieren,
// mit ImageNet-Mittelwert auffüllen, mit ImageNet-Mittelwert/Std normalisieren.
const SN = 160, MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
// GolfDB-Videos sind auf den Golfer zugeschnitten (preprocess_videos.py, Feld bbox). Darum wird hier
// auf den Golfer zugeschnitten, sonst sieht SwingNet in Hochformat-Videos nur einen winzigen Golfer.
let snCrop = null;
function grab160(video, ctx) {
  const c = snCrop || { x: 0, y: 0, w: video.videoWidth, h: video.videoHeight };
  const r = SN / Math.max(c.w, c.h);
  const w = Math.trunc(c.w * r), h = Math.trunc(c.h * r);
  ctx.fillStyle = `rgb(${MEAN.map((m) => Math.round(m * 255)).join(',')})`;
  ctx.fillRect(0, 0, SN, SN);
  ctx.drawImage(video, c.x, c.y, c.w, c.h, Math.floor((SN - w) / 2), Math.floor((SN - h) / 2), w, h);
  return ctx.getImageData(0, 0, SN, SN).data;
}

function flipImage(d) {
  const o = new Uint8ClampedArray(d.length);
  for (let y = 0; y < SN; y++) for (let x = 0; x < SN; x++) {
    const i = (y * SN + x) * 4, j = (y * SN + (SN - 1 - x)) * 4;
    o[i] = d[j]; o[i + 1] = d[j + 1]; o[i + 2] = d[j + 2]; o[i + 3] = 255;
  }
  return o;
}

async function swingNetProbs(images) {
  const s = await getSwingNet();
  const T = images.length, px = SN * SN, probs = [];
  // Wie im Original in Blöcken zu 64 Bildern.
  for (let b = 0; b < T; b += 64) {
    const n = Math.min(64, T - b), x = new Float32Array(n * 3 * px);
    for (let t = 0; t < n; t++) {
      const d = images[b + t];
      for (let c = 0; c < 3; c++) {
        const off = (t * 3 + c) * px;
        for (let i = 0; i < px; i++) x[off + i] = (d[i * 4 + c] / 255 - MEAN[c]) / STD[c];
      }
    }
    const out = await s.run({ frames: new ort.Tensor('float32', x, [n, 3, SN, SN]) });
    const p = out.probs.data;
    for (let t = 0; t < n; t++) probs.push(Array.from(p.subarray(t * 9, t * 9 + 9)));
  }
  return probs;
}

// Die 8 Ereignisse kommen im Schwung immer in dieser Reihenfolge. Darum wird die beste ZEITLICH AUFSTEIGENDE
// Folge gesucht (Summe der Log-Wahrscheinlichkeiten maximal) statt für jedes Ereignis einzeln das Maximum zu nehmen.
// Das ist eine eigene Ergänzung zum GolfDB-Skript (dort Einzel-Maximum), ohne Quelle.
function bestOrdered(probs) {
  const T = probs.length, K = PHASES.length, L = (t, k) => Math.log(probs[t][k] + 1e-6);
  const score = Array.from({ length: K }, () => new Float64Array(T).fill(-Infinity)), from = Array.from({ length: K }, () => new Int32Array(T));
  for (let t = 0; t < T; t++) score[0][t] = L(t, 0);
  for (let k = 1; k < K; k++) {
    let bestV = -Infinity, bestI = -1;
    for (let t = 0; t < T; t++) {
      if (t > 0 && score[k - 1][t - 1] > bestV) { bestV = score[k - 1][t - 1]; bestI = t - 1; }
      if (bestI >= 0) { score[k][t] = bestV + L(t, k); from[k][t] = bestI; }
    }
  }
  let t = 0; for (let i = 1; i < T; i++) if (score[K - 1][i] > score[K - 1][t]) t = i;
  const idx = new Array(K);
  for (let k = K - 1; k >= 0; k--) { idx[k] = t; t = from[k][t]; }
  return { idx, total: score[K - 1][idx[K - 1]] };
}

async function runSwingNet(images, hand) {
  // GolfDB besteht überwiegend aus Rechtshändern: Linkshänder zuerst gespiegelt auswerten.
  // Nur wenn SwingNet dabei unsicher ist (mittlere Sicherheit der Schwungmitte < 50 %), zusätzlich die andere Seite probieren.
  const order = hand === 'left' ? [true, false] : [false, true];
  let best = null;
  for (const mirrored of order) {
    const probs = await swingNetProbs(mirrored ? images.map(flipImage) : images);
    const { idx, total } = bestOrdered(probs);
    const res = idx.map((t, k) => ({ index: t, confidence: probs[t][k] }));
    const mid = res.slice(1, 7).reduce((a, r) => a + r.confidence, 0) / 6;
    if (!best || total > best.total) best = { mirrored, total, res };
    if (mid >= 0.5) break;
  }
  best.res.mirrored = best.mirrored;
  return best.res;
}

function once(el, ev) { return new Promise((r) => el.addEventListener(ev, r, { once: true })); }

async function seek(video, t) {
  const p = once(video, 'seeked');
  video.currentTime = t;
  await p;
  if (video.requestVideoFrameCallback) {
    await Promise.race([new Promise((r) => video.requestVideoFrameCallback(() => r())), new Promise((r) => setTimeout(r, 120))]);
  }
}

// Video läuft langsam durch, jedes gezeigte Bild wird ausgewertet (schneller als Bild für Bild suchen).
// Die Geschwindigkeit passt sich an, damit mindestens `rate` Bilder pro Videosekunde ausgewertet werden.
function playThrough(video, opt, rate, snStep, lmk, frames, snImages, snFrameIdx, ctx160, onProgress, token, t0) {
  return new Promise((resolve, reject) => {
    const dur = Math.min(video.duration, opt.end ?? Infinity);
    const t1 = video.currentTime;
    let lastT = -1, nextSn = 0, lastTs = -1, count = 0, winStart = performance.now(), winMedia = t1;
    const maxPb = opt.maxPlayback ?? 1;
    video.playbackRate = opt.startPlayback ?? 0.5;
    const finish = () => { video.pause(); resolve(); };
    const onFrame = (now, meta) => {
      try {
        if (token.cancelled) { video.pause(); reject(new Error('Abgebrochen')); return; }
        const t = meta.mediaTime;
        if (t - lastT >= 0.9 / rate) {
          lastT = t;
          const ts = Math.max(lastTs + 1, Math.round(t * 1000)); lastTs = ts;
          const r = lmk.detectForVideo(frameCanvas(video), ts);
          frames.push({ t, lm: r.landmarks?.[0]?.map((p) => [p.x, p.y, p.visibility ?? 1]) ?? null, wl: r.worldLandmarks?.[0]?.map((p) => [p.x, p.y, p.z]) ?? null });
          if (t >= nextSn) { snImages.push(grab160(video, ctx160)); snFrameIdx.push(frames.length - 1); nextSn = t + snStep * 0.95; }
          count++;
          if (frames.length >= 40 && !frames.some((f) => f.lm)) { video.pause(); reject(new NoPersonError()); return; }
        }
        // Alle ~0,5 s Geschwindigkeit anpassen.
        const el = (performance.now() - winStart) / 1000;
        if (el > 0.5) {
          const mediaFps = count / Math.max(1e-3, t - winMedia);
          if (mediaFps < rate * 0.85) video.playbackRate = Math.max(0.0625, video.playbackRate * 0.7);
          else if (mediaFps > rate * 1.3 && video.playbackRate < maxPb) video.playbackRate = Math.min(maxPb, video.playbackRate * 1.25);
          winStart = performance.now(); winMedia = t; count = 0;
          const left = ((performance.now() - t0) / 1000) * (dur - t) / Math.max(0.01, t - t1);
          onProgress({ done: t - t1, total: dur - t1, text: `${t.toFixed(1)} von ${dur.toFixed(1)} s, noch ca. ${Math.ceil(left)} s` });
        }
        if (video.ended || t >= dur - 0.02) { finish(); return; }
        video.requestVideoFrameCallback(onFrame);
      } catch (e) { video.pause(); reject(e); }
    };
    video.addEventListener('ended', finish, { once: true });
    video.requestVideoFrameCallback(onFrame);
    video.play().catch(reject);
  });
}

// Ersatz für Browser ohne requestVideoFrameCallback: Bild für Bild suchen.
async function seekThrough(video, opt, rate, snStep, lmk, frames, snImages, snFrameIdx, ctx160, onProgress, token, t0) {
  const t1 = opt.start ?? 0, dur = Math.min(video.duration, opt.end ?? Infinity), n = Math.floor((dur - t1) * rate) + 1, snEvery = Math.max(1, Math.round(snStep * rate));
  let lastTs = -1;
  for (let i = 0; i < n; i++) {
    if (token.cancelled) throw new Error('Abgebrochen');
    const t = Math.min(dur - 0.001, t1 + i / rate);
    await seek(video, t);
    const ts = Math.max(lastTs + 1, Math.round(t * 1000)); lastTs = ts;
    const r = lmk.detectForVideo(frameCanvas(video), ts);
    frames.push({ t, lm: r.landmarks?.[0]?.map((p) => [p.x, p.y, p.visibility ?? 1]) ?? null, wl: r.worldLandmarks?.[0]?.map((p) => [p.x, p.y, p.z]) ?? null });
    if (i % snEvery === 0) { snImages.push(grab160(video, ctx160)); snFrameIdx.push(i); }
    if (frames.length >= 40 && !frames.some((f) => f.lm)) throw new NoPersonError();
    if (i % 3 === 0) {
      const left = ((performance.now() - t0) / (i + 1)) * (n - i - 1) / 1000;
      onProgress({ done: i + 1, total: n, text: `Bild ${i + 1} von ${n}, noch ca. ${Math.ceil(left)} s` });
    }
  }
}

// Findet im groben Durchlauf den Zeitraum mit viel Handbewegung (eigene Regel, ohne Quelle):
// von 1,5 s vor der ersten bis 1,5 s nach der letzten schnellen Bewegung.
function findSwingWindow(frames, W, H) {
  const ok = frames.filter((f) => f.lm);
  if (ok.length < 8) return null;
  const P = (f, j) => [f.lm[j][0] * W, f.lm[j][1] * H];
  const wr = ok.map((f) => [(P(f, 15)[0] + P(f, 16)[0]) / 2, (P(f, 15)[1] + P(f, 16)[1]) / 2]);
  const tl = ok.map((f) => Math.hypot(P(f, 11)[0] - P(f, 23)[0], P(f, 11)[1] - P(f, 23)[1])).sort((a, b) => a - b)[Math.floor(ok.length / 2)] || 1;
  const fast = [];
  for (let i = 1; i < ok.length; i++) {
    const v = Math.hypot(wr[i][0] - wr[i - 1][0], wr[i][1] - wr[i - 1][1]) / tl / Math.max(1e-3, ok[i].t - ok[i - 1].t);
    if (v > 1.5) fast.push(ok[i].t);
  }
  if (fast.length < 2) return null;
  const dur = ok[ok.length - 1].t;
  return { start: Math.max(0, fast[0] - 1.5), end: Math.min(dur, fast[fast.length - 1] + 1.5) };
}

async function estimateCrop(video, opt, W, H) {
  const t0 = opt.start ?? 0, t1 = Math.min(video.duration, opt.end ?? video.duration);
  let lmk;
  try {
    lmk = await makeLandmarker('lite', true);
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0, n = 0;
    for (let i = 0; i < 9; i++) {
      await seek(video, t0 + (t1 - t0) * (i + 0.5) / 9);
      const r = lmk.detectForVideo(frameCanvas(video), 1000 + i * 100);
      const lm = r.landmarks?.[0]; if (!lm) continue;
      const vis = lm.filter((p) => (p.visibility ?? 1) > 0.3);
      if (vis.length < 8) continue;
      n++;
      for (const p of vis) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    }
    if (!n) return null;
    // Rand: der Schläger und die Arme ragen über die Körperpunkte hinaus (eigene Annahme, ohne Quelle).
    const bw = (x1 - x0) * W, bh = (y1 - y0) * H, cx = (x0 + x1) / 2 * W, cy = (y0 + y1) / 2 * H;
    let w = Math.max(bw * 1.6, bh * 0.9), h = bh * 1.35;
    w = Math.min(W, w); h = Math.min(H, h);
    const x = Math.max(0, Math.min(W - w, cx - w / 2)), y = Math.max(0, Math.min(H - h, cy - h / 2));
    if (w > W * 0.9 && h > H * 0.9) return null;
    return { x, y, w, h };
  } catch (e) { console.warn('Zuschnitt nicht möglich', e); return null; }
  finally { lmk?.close(); }
}

/**
 * @param {string} src  Video-URL
 * @param {{view:'face'|'dtl', hand:'right'|'left', model:'full'|'heavy', rate:number, swingnetRate:number}} opt
 * @param {(p:{done:number,total:number,text:string})=>void} onProgress
 * @param {{cancelled:boolean}} token
 */
export async function analyzeVideo(src, opt, onProgress, token) {
  onProgress({ done: 0, total: 1, text: 'Lade Modelle …' });
  await getSwingNet();

  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto'; video.crossOrigin = 'anonymous';
  video.style.cssText = 'position:fixed;right:0;bottom:0;width:90px;height:auto;opacity:1;pointer-events:none;z-index:100000';
  document.body.appendChild(video);
  video.src = src;
  await once(video, 'loadedmetadata');
  if (video.readyState < 2) await once(video, 'loadeddata');
  const W = video.videoWidth, H = video.videoHeight;
  await seek(video, Math.min(video.duration * 0.5, video.duration - 0.1));
  { const c = document.createElement('canvas'); c.width = 32; c.height = 32; const g = c.getContext('2d'); g.drawImage(video, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data; let m = 0; for (let i = 0; i < d.length; i += 4) m = Math.max(m, d[i], d[i + 1], d[i + 2]);
    if (m === 0) { video.remove(); throw new Error('Der Browser liefert nur schwarze Bilder (vermutlich Schutz vor Fingerabdrücken, z. B. in Firefox). Bitte Chrome nutzen oder den Schutz für diese Seite ausschalten.'); } }

  const c160 = document.createElement('canvas'); c160.width = SN; c160.height = SN;
  const ctx160 = c160.getContext('2d', { willReadFrequently: true });
  const timing = { delegate: 'GPU', video: `${W}x${H}`, durationS: Math.round(video.duration * 10) / 10 };
  const run = async (o, rate, key, label) => {
    for (const cpu of [false, true]) {
      const lmk = await makeLandmarker(key, cpu);
      const fr = [], imgs = [], idx = [];
      const t0 = performance.now();
      const prog = (p) => onProgress({ ...p, text: `${label}: ${p.text}` });
      try {
        if (video.requestVideoFrameCallback) {
          await seek(video, o.start ?? 0);
          await playThrough(video, o, rate, 1 / opt.swingnetRate, lmk, fr, imgs, idx, ctx160, prog, token, t0);
        } else {
          await seekThrough(video, o, rate, 1 / opt.swingnetRate, lmk, fr, imgs, idx, ctx160, prog, token, t0);
        }
        return { frames: fr, snImages: imgs, snFrameIdx: idx };
      } catch (e) {
        // GPU liefert auf manchen Handys nichts: einmal mit CPU neu versuchen.
        if (e instanceof NoPersonError && !cpu) { console.warn('Keine Person mit GPU, versuche CPU'); timing.delegate = 'CPU (GPU ohne Ergebnis)'; continue; }
        if (e instanceof NoPersonError) throw new Error('In den ersten 40 Bildern wurde keine Person erkannt. Bitte den ganzen Körper filmen oder unter „Anfang/Ende wählen“ den Bereich auf den Schwung eingrenzen.');
        throw e;
      } finally { lmk.close(); }
    }
  };

  // Golfer-Ausschnitt für SwingNet: Körperpunkte an einigen Stellen messen, Rahmen mit Rand darum legen.
  onProgress({ done: 0, total: 1, text: 'Suche den Golfer im Bild …' });
  snCrop = opt.noCrop ? null : await estimateCrop(video, opt, W, H);
  timing.crop = snCrop ? `${Math.round(snCrop.w)}x${Math.round(snCrop.h)} von ${W}x${H}` : 'kein Zuschnitt';

  // Durchlauf 1 (nur ohne eigenen Schnitt): schnell und grob mit dem kleinen Modell, um den Schwung im Video zu finden.
  let range = { start: opt.start, end: opt.end };
  if (opt.start == null && opt.end == null && video.duration > 6) {
    const tScan = performance.now();
    const scan = await run({ startPlayback: 2, maxPlayback: 4 }, 8, 'lite', 'Suche den Schwung');
    timing.scanS = Math.round((performance.now() - tScan) / 100) / 10; timing.scanFrames = scan.frames.length;
    const w = findSwingWindow(scan.frames, W, H);
    if (w) range = w;
  }
  const tMain = performance.now();
  const { frames, snImages, snFrameIdx } = await run(range, opt.rate, opt.model, 'Analyse');
  timing.mainS = Math.round((performance.now() - tMain) / 100) / 10; timing.mainFrames = frames.length; timing.range = range.start == null ? 'ganzes Video' : `${range.start.toFixed(1)}–${range.end.toFixed(1)} s`;
  video.remove();
  const found = frames.filter((f) => f.lm).length;
  if (found < 10) throw new Error(`Nur in ${found} Bildern eine Person erkannt. Bitte den ganzen Körper filmen.`);

  onProgress({ done: 1, total: 1, text: 'SwingNet sucht die Schwungphasen …' });
  const tSn = performance.now();
  const sf = smoothFrames(frames);
  const heuristic = detectPhases(sf, W, H, opt.hand);
  const sn = await runSwingNet(snImages, opt.hand);
  const phases = {}, confidence = {};
  PHASES.forEach((p, k) => { phases[p.key] = snFrameIdx[sn[k].index]; confidence[p.key] = sn[k].confidence; });

  const t2 = performance.now();
  const res = buildResult({ sf, W, H, opt, phases, heuristic, confidence, found, total: frames.length });
  timing.mirrored = !!sn.mirrored;
  timing.swingnetS = Math.round((t2 - tSn) / 100) / 10;
  return { ...res, timing };
}

export function buildResult({ sf, W, H, opt, phases, heuristic, confidence, found, total }) {
  // Phasen müssen zeitlich aufsteigen; sonst bleiben sie, wie sie sind (Nutzer sieht die Zeiten).
  const metrics = computeMetrics(sf, phases, W, H, opt.hand, opt.view, takeawayBefore(sf, W, H, phases.toeUp));
  // Profi-Werte und Tempo-Bereich gelten nur für den Driver (Quelle der Bereiche: Männer, Driver).
  const driver = (opt.club || 'driver') === 'driver';
  const pros = driver ? compareWithPros(sf, phases, W, H, opt.hand, opt.view) : null;
  const hints = driver ? [...swingscanHints(pros, opt.view), ...coachHints(metrics, opt.view)] : coachHints(metrics, opt.view, { noTempo: true });
  const club = sf.map((f) => estimateClub(f.lm, W, H));
  return { sf, W, H, opt, phases, heuristic, confidence, found, total, metrics, hints, pros, club };
}

// GolfDB-Ereignisse -> Swingstr-Marker (P-System, Index 0 = P1).
export const PHASE_TO_P = { address: 0, toeUp: 1, midBack: 2, top: 3, midDown: 4, impact: 6, midFollow: 7, finish: 9 };

// Erkennungs-Test: prüft an 3 Einzelbildern, was das Handy erkennt (CPU/GPU, Bildgröße).
export async function probeDetection(src, modelKey = 'full') {
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto'; video.crossOrigin = 'anonymous';
  video.style.cssText = 'position:fixed;left:0;top:0;width:160px;height:auto;opacity:0.01;pointer-events:none;z-index:-1';
  document.body.appendChild(video);
  video.src = src;
  const lines = []; let best = null, thumb = null;
  try {
    await once(video, 'loadedmetadata');
    if (video.readyState < 2) await once(video, 'loadeddata');
    const W = video.videoWidth, H = video.videoHeight, D = video.duration;
    lines.push(`Video: ${W}x${H}, ${D.toFixed(1)} s`);
    // Bildquellen-Test: welche Methode liefert ein nicht-schwarzes Bild?
    const bright = (srcEl) => { const c = document.createElement('canvas'); c.width = 48; c.height = 85; const g = c.getContext('2d'); g.drawImage(srcEl, 0, 0, 48, 85); const d = g.getImageData(0, 0, 48, 85).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]; return Math.round(sum / (d.length / 4) / 3); };
    const tryB = async (label, fn) => { try { lines.push(`Bildquelle ${label}: Helligkeit ${await fn()}`); } catch (e) { lines.push(`Bildquelle ${label}: Fehler ${e.message || e}`); } };
    await seek(video, D * 0.5);
    await tryB('Video unsichtbar', async () => bright(video));
    video.style.cssText = 'position:fixed;right:0;bottom:0;width:90px;height:auto;opacity:1;z-index:100000;pointer-events:none';
    await new Promise((r) => setTimeout(r, 300));
    await seek(video, D * 0.4);
    await tryB('Video sichtbar', async () => bright(video));
    await tryB('ImageBitmap', async () => bright(await createImageBitmap(video)));
    await tryB('nach Abspielen', async () => { await video.play(); await new Promise((r) => setTimeout(r, 600)); const b = bright(video); video.pause(); return b; });
    await tryB('WebCodecs', async () => ('VideoDecoder' in window ? 'vorhanden' : 'fehlt'));
    const fs = await FilesetResolver.forVisionTasks(abs('mediapipe'));
    for (const delegate of ['CPU', 'GPU']) {
      let lmk;
      try {
        lmk = await PoseLandmarker.createFromOptions(fs, {
          baseOptions: { modelAssetPath: abs(`models/pose_landmarker_${modelKey}.task`), delegate },
          runningMode: 'IMAGE', numPoses: 1, minPoseDetectionConfidence: 0.3, minPosePresenceConfidence: 0.3,
        });
      } catch (e) { lines.push(`${delegate}: startet nicht (${e.message || e})`); continue; }
      for (const maxSide of [640, 1280]) {
        let hits = 0, n = 0;
        for (const f of [0.25, 0.5, 0.75]) {
          await seek(video, D * f);
          const r = Math.min(1, maxSide / Math.max(W, H));
          const c = document.createElement('canvas'); c.width = Math.round(W * r); c.height = Math.round(H * r);
          c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
          n++;
          if (!thumb) {
            thumb = (() => { const t = document.createElement('canvas'); t.width = 270; t.height = Math.round(270 * H / W); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.6); })();
            const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let sum = 0, cnt = 0;
            for (let i = 0; i < d.length; i += 4000) { sum += d[i] + d[i + 1] + d[i + 2]; cnt += 3; }
            lines.push(`Bildhelligkeit (0–255): ${(sum / cnt).toFixed(0)} ${sum / cnt < 3 ? '→ Bild ist schwarz!' : ''}`);
          }
          let res = lmk.detect(c);
          if (!res.landmarks?.[0] && maxSide === 1280) { try { const v = lmk.detect(video); if (v.landmarks?.[0]) { lines.push(`${delegate}: direkt aus dem Video erkannt`); res = v; } } catch { /* egal */ } }
          if (res.landmarks?.[0]) {
            hits++;
            if (!best) {
              const g = c.getContext('2d'); g.fillStyle = '#22c55e';
              for (const p of res.landmarks[0]) { g.beginPath(); g.arc(p.x * c.width, p.y * c.height, Math.max(3, c.width / 120), 0, 7); g.fill(); }
              best = c.toDataURL('image/jpeg', 0.7);
            }
          }
        }
        lines.push(`${delegate}, ${maxSide} px: Person in ${hits} von ${n} Bildern`);
      }
      lmk.close();
    }
  } catch (e) { lines.push(`Fehler: ${e.message || e}`); }
  finally { video.remove(); }
  return { lines, image: best || thumb };
}
