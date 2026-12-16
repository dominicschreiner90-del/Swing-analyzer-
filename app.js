import { PoseLandmarker, FilesetResolver } from './vendor/vision_bundle.mjs';
import { smoothFrames, detectPhases, computeMetrics, coachHints, PHASES, LM } from './analysis.js';

const $ = (id) => document.getElementById(id);
const video = $('video'), canvas = $('overlay'), ctx = canvas.getContext('2d');
const state = { file: null, url: null, frames: [], sf: null, ph: null, cancel: false, landmarker: null, modelKey: null, step: 1 / 60 };

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32], [15, 19], [16, 20]];

function status(t) { $('status').textContent = t; }
function ready() { $('go').disabled = !(state.file && $('view').value && $('hand').value); }
for (const id of ['view', 'hand']) $(id).addEventListener('change', () => { ready(); if (state.sf) recompute(); });

$('file').addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  if (state.url) URL.revokeObjectURL(state.url);
  state.file = f; state.url = URL.createObjectURL(f); state.frames = []; state.sf = null; state.ph = null;
  video.src = state.url;
  await once(video, 'loadedmetadata');
  canvas.width = video.videoWidth; canvas.height = video.videoHeight;
  $('stage').style.display = 'block';
  $('player').classList.remove('hidden');
  for (const id of ['results', 'coach', 'metricsSec']) $(id).classList.add('hidden');
  status(`Video geladen: ${video.duration.toFixed(1)} s, ${video.videoWidth}×${video.videoHeight}.`);
  draw(); ready();
});

function once(el, ev) { return new Promise((r) => el.addEventListener(ev, r, { once: true })); }

// Modelle liegen unter ./models. Ein Host kann sie per model-urls.json woanders ablegen.
let urlMap;
async function modelUrl(key) {
  if (urlMap === undefined) {
    try { const r = await fetch(new URL('./model-urls.json', import.meta.url)); urlMap = r.ok ? await r.json() : null; } catch { urlMap = null; }
  }
  return new URL(urlMap?.[key] ?? `./models/pose_landmarker_${key}.task`, import.meta.url).href;
}

async function getLandmarker() {
  const key = $('model').value;
  if (state.landmarker && state.modelKey === key) return state.landmarker;
  state.landmarker?.close();
  status('Lade Modell …');
  const fs = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', import.meta.url).href);
  const opts = async (delegate) => ({
    baseOptions: { modelAssetPath: await modelUrl(key), delegate },
    runningMode: 'VIDEO', numPoses: 1,
  });
  try { state.landmarker = await PoseLandmarker.createFromOptions(fs, await opts('GPU')); }
  catch (err) { console.warn('GPU nicht verfügbar, nutze CPU', err); state.landmarker = await PoseLandmarker.createFromOptions(fs, await opts('CPU')); }
  state.modelKey = key;
  return state.landmarker;
}

async function seekTo(t) {
  if (Math.abs(video.currentTime - t) < 1e-4) return;
  const p = once(video, 'seeked');
  video.currentTime = t;
  await p;
  if (video.requestVideoFrameCallback) {
    await Promise.race([new Promise((r) => video.requestVideoFrameCallback(() => r())), new Promise((r) => setTimeout(r, 120))]);
  }
}

$('go').addEventListener('click', async () => {
  try {
    $('go').disabled = true; $('cancel').classList.remove('hidden'); state.cancel = false;
    video.pause();
    const lmk = await getLandmarker();
    const rate = +$('rate').value; state.step = 1 / rate;
    const dur = video.duration, n = Math.floor(dur * rate) + 1;
    const frames = [];
    let lastTs = -1;
    const t0 = performance.now();
    for (let i = 0; i < n && !state.cancel; i++) {
      const t = Math.min(dur - 0.001, i / rate);
      await seekTo(t);
      const ts = Math.max(lastTs + 1, Math.round(t * 1000)); lastTs = ts;
      const r = lmk.detectForVideo(video, ts);
      frames.push({ t, lm: r.landmarks?.[0]?.map((p) => [p.x, p.y, p.visibility ?? 1]) ?? null, wl: r.worldLandmarks?.[0]?.map((p) => [p.x, p.y, p.z]) ?? null });
      if (i % 3 === 0) {
        $('bar').style.width = `${((i + 1) / n) * 100}%`;
        const left = ((performance.now() - t0) / (i + 1)) * (n - i - 1) / 1000;
        status(`Analysiere Bild ${i + 1} von ${n} … noch ca. ${Math.ceil(left)} s`);
      }
    }
    if (state.cancel) { status('Abgebrochen.'); return; }
    $('bar').style.width = '100%';
    state.frames = frames;
    const found = frames.filter((f) => f.lm).length;
    if (found < 10) { status(`Nur in ${found} Bildern eine Person erkannt. Bitte ganzen Körper filmen.`); return; }
    state.sf = smoothFrames(frames);
    state.ph = detectPhases(state.sf, video.videoWidth, video.videoHeight, $('hand').value);
    recompute();
    status(`Fertig. Person in ${found} von ${frames.length} Bildern erkannt.`);
    await seekTo(state.sf[state.ph.address].t); draw();
  } catch (err) {
    console.error(err); status(`Fehler: ${err.message || err}`);
  } finally {
    $('cancel').classList.add('hidden'); ready();
  }
});
$('cancel').addEventListener('click', () => { state.cancel = true; });

function fmt(v, unit) {
  if (!Number.isFinite(v)) return '–';
  const d = unit === 's' ? 2 : unit === ': 1' ? 1 : 0;
  if (Math.abs(v) < 0.5 && d === 0) v = 0;
  return `${v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d })} ${unit}`.replace(' : 1', ' : 1');
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const srcLink = (s) => (s ? ` <a href="${esc(s.url)}" target="_blank" rel="noopener">Quelle: ${esc(s.label)}</a>` : '');

function recompute() {
  const W = video.videoWidth, H = video.videoHeight, view = $('view').value, hand = $('hand').value;
  const m = computeMetrics(state.sf, state.ph, W, H, hand, view);
  const hints = coachHints(m, view);
  $('phases').innerHTML = PHASES.map((p) => `<button data-k="${p.key}">${esc(p.name)}</button>`).join('');
  $('phaseSel').innerHTML = PHASES.map((p) => `<option value="${p.key}">${esc(p.name)}</option>`).join('');
  $('metrics').innerHTML = m.map((x) => `<tr><td>${esc(x.label)}${x.note || x.src ? `<div class="note">${esc(x.note || '')}${srcLink(x.src)}</div>` : ''}</td><td class="num">${esc(fmt(x.value, x.unit))}</td></tr>`).join('');
  $('hints').innerHTML = hints.length
    ? hints.map((h) => `<div class="hint ${h.level}"><b>${esc(h.title)}</b>${esc(h.text)}<div class="note">${srcLink(h.src)}</div></div>`).join('')
    : '<p class="note">Keine Auffälligkeiten nach den aktuellen Regeln. Es gibt bisher nur wenige, belegte Regeln.</p>';
  for (const id of ['results', 'coach', 'metricsSec']) $(id).classList.remove('hidden');
  markPhase();
}

$('phases').addEventListener('click', async (e) => {
  const k = e.target.dataset?.k; if (!k) return;
  video.pause(); await seekTo(state.sf[state.ph[k]].t); $('phaseSel').value = k; draw();
});
$('setPhase').addEventListener('click', () => {
  if (!state.sf) return;
  state.ph[$('phaseSel').value] = nearest(video.currentTime);
  recompute();
});

// ---------- Player ----------
$('play').addEventListener('click', () => { video.paused ? video.play() : video.pause(); });
video.addEventListener('play', () => { $('play').textContent = 'Pause'; loop(); });
video.addEventListener('pause', () => { $('play').textContent = 'Abspielen'; draw(); });
video.addEventListener('ended', () => { $('play').textContent = 'Abspielen'; });
$('speed').addEventListener('change', () => { video.playbackRate = +$('speed').value; });
$('seek').addEventListener('input', async () => { video.pause(); await seekTo((+$('seek').value / 1000) * video.duration); draw(); });
const step = async (d) => { video.pause(); await seekTo(Math.max(0, Math.min(video.duration - 0.001, video.currentTime + d * state.step))); draw(); };
$('prev').addEventListener('click', () => step(-1));
$('next').addEventListener('click', () => step(1));
video.addEventListener('seeked', () => { if (video.paused) draw(); });

function loop() { draw(); if (!video.paused && !video.ended) requestAnimationFrame(loop); }

function nearest(t) {
  const a = state.sf; if (!a?.length) return -1;
  let lo = 0, hi = a.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m].t < t) lo = m; else hi = m; }
  return Math.abs(a[lo].t - t) <= Math.abs(a[hi].t - t) ? lo : hi;
}

function markPhase() {
  const i = nearest(video.currentTime);
  for (const b of $('phases').querySelectorAll('button')) b.classList.toggle('on', state.ph && state.ph[b.dataset.k] === i);
}

function draw() {
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  $('time').textContent = `${video.currentTime.toFixed(2)} s`;
  if (document.activeElement !== $('seek') && video.duration) $('seek').value = Math.round((video.currentTime / video.duration) * 1000);
  if (!state.sf) return;
  const i = nearest(video.currentTime), f = state.sf[i];
  const p = (fr, j) => [fr.lm[j][0] * W, fr.lm[j][1] * H];
  const lw = Math.max(2, W / 300);
  const A = state.sf[state.ph.address];

  // Referenzlinien von der Ansprache (gestrichelt): Kopf und Hüftmitte.
  ctx.setLineDash([lw * 3, lw * 3]); ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(255,210,31,.9)';
  const hipA = [(p(A, LM.lHip)[0] + p(A, LM.rHip)[0]) / 2, (p(A, LM.lHip)[1] + p(A, LM.rHip)[1]) / 2];
  const noseA = p(A, LM.nose);
  ctx.beginPath(); ctx.moveTo(hipA[0], 0); ctx.lineTo(hipA[0], H); ctx.stroke();
  const torso = Math.hypot(p(A, 11)[0] - p(A, 23)[0], p(A, 11)[1] - p(A, 23)[1]);
  ctx.beginPath(); ctx.arc(noseA[0], noseA[1], torso * 0.22, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);

  // Handspur von der Ansprache bis jetzt.
  ctx.strokeStyle = 'rgba(80,200,255,.9)'; ctx.lineWidth = lw; ctx.beginPath();
  for (let k = state.ph.address; k <= i; k++) {
    const w = [(p(state.sf[k], 15)[0] + p(state.sf[k], 16)[0]) / 2, (p(state.sf[k], 15)[1] + p(state.sf[k], 16)[1]) / 2];
    k === state.ph.address ? ctx.moveTo(...w) : ctx.lineTo(...w);
  }
  ctx.stroke();

  // Skelett.
  ctx.strokeStyle = f.detected ? '#ffffff' : 'rgba(255,255,255,.45)'; ctx.lineWidth = lw * 1.4;
  for (const [a, b] of BONES) { ctx.beginPath(); ctx.moveTo(...p(f, a)); ctx.lineTo(...p(f, b)); ctx.stroke(); }
  ctx.fillStyle = '#ffd21f';
  for (const j of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) { ctx.beginPath(); ctx.arc(...p(f, j), lw * 1.8, 0, Math.PI * 2); ctx.fill(); }

  const ph = PHASES.find((x) => state.ph[x.key] === i);
  if (ph) {
    const fs = Math.max(16, W / 28);
    ctx.font = `600 ${fs}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(15,77,44,.85)'; ctx.fillRect(0, 0, ctx.measureText(ph.name).width + fs, fs * 1.8);
    ctx.fillStyle = '#fff'; ctx.fillText(ph.name, fs / 2, fs * 1.25);
  }
  markPhase();
}
