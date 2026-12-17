// Schwung-Auswertung: reine Funktionen ohne DOM, damit sie testbar sind.
// Alle Bildkoordinaten werden in Pixel umgerechnet (MediaPipe liefert x/Breite, y/Höhe).
// Weltkoordinaten (wl) sind laut MediaPipe in Metern, Ursprung Hüftmitte.

export const LM = {
  nose: 0, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14, lWrist: 15, rWrist: 16,
  lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnkle: 27, rAnkle: 28,
};

// Die 8 Ereignisse aus GolfDB (McNally et al. 2019), deutsch benannt.
export const PHASES = [
  { key: 'address', name: 'Ansprache' },
  { key: 'toeUp', name: 'Schaft waagerecht (Rückschwung)' },
  { key: 'midBack', name: 'Lead-Arm waagerecht (Rückschwung)' },
  { key: 'top', name: 'Top' },
  { key: 'midDown', name: 'Lead-Arm waagerecht (Abschwung)' },
  { key: 'impact', name: 'Treffmoment' },
  { key: 'midFollow', name: 'Schaft waagerecht (Durchschwung)' },
  { key: 'finish', name: 'Finish' },
];

export const SRC = {
  tempo: { label: 'MyGolfSpy, Daten Sportsbox AI', url: 'https://mygolfspy.com/news-opinion/the-ideal-tempo-is-3-to-1-myth-or-fact-heres-what-tour-players-do/' },
  sway: { label: 'MyGolfSpy, Daten Sportsbox AI', url: 'https://mygolfspy.com/news-opinion/dont-sway-off-the-ball-myth-or-fact-heres-what-tour-players-do/' },
  turn: { label: 'GOLF.com, Nick Clearwater (GOLFTEC)', url: 'https://golf.com/instruction/numbers-golfers-backswing-checkpoints/' },
  ee: { label: 'TPI: Early Extension', url: 'https://www.mytpi.com/articles/swing/early-extension-swing-characteristic' },
  swayDef: { label: 'TPI: Sway', url: 'https://cdn.site.mytpi.com/improve-my-game/swing-characteristics/sway' },
};

const INCH = 2.54;

// ---------- Vorverarbeitung ----------

// Füllt Lücken (Bilder ohne erkannte Person) linear und glättet mit gleitendem Mittel.
export function smoothFrames(frames, win = 5) {
  const n = frames.length;
  const ok = frames.map((f) => !!f.lm);
  if (!ok.some(Boolean)) return null;
  const fill = (key, dim) => {
    const out = new Array(n);
    for (let j = 0; j < 33; j++) {
      for (let d = 0; d < dim; d++) {
        const v = new Array(n).fill(NaN);
        for (let i = 0; i < n; i++) if (ok[i] && frames[i][key]) v[i] = frames[i][key][j][d];
        interpolate(v);
        const s = movingAvg(v, win);
        for (let i = 0; i < n; i++) {
          out[i] ??= Array.from({ length: 33 }, () => new Array(dim));
          out[i][j][d] = s[i];
        }
      }
    }
    return out;
  };
  const lm = fill('lm', 3);
  const wl = frames.some((f) => f.wl) ? fill('wl', 3) : null;
  return frames.map((f, i) => ({ t: f.t, lm: lm[i], wl: wl ? wl[i] : null, detected: ok[i] }));
}

function interpolate(v) {
  const n = v.length;
  let first = v.findIndex((x) => !Number.isNaN(x));
  if (first < 0) return v.fill(0);
  for (let i = 0; i < first; i++) v[i] = v[first];
  let last = first;
  for (let i = first + 1; i < n; i++) {
    if (!Number.isNaN(v[i])) {
      for (let k = last + 1; k < i; k++) v[k] = v[last] + ((v[i] - v[last]) * (k - last)) / (i - last);
      last = i;
    }
  }
  for (let i = last + 1; i < n; i++) v[i] = v[last];
  return v;
}

function movingAvg(v, win) {
  const h = Math.floor(win / 2);
  return v.map((_, i) => {
    let s = 0, c = 0;
    for (let k = Math.max(0, i - h); k <= Math.min(v.length - 1, i + h); k++) { s += v[k]; c++; }
    return s / c;
  });
}

// ---------- Geometrie ----------

const P = (f, j, W, H) => [f.lm[j][0] * W, f.lm[j][1] * H];
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const deg = (r) => (r * 180) / Math.PI;

function angleAt(a, b, c) {
  const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]];
  const n = Math.hypot(...v1) * Math.hypot(...v2);
  if (n < 1e-9) return NaN;
  return deg(Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / n))));
}

// Winkel der Linie Hüftmitte -> Schultermitte zur Senkrechten (Grad, Vorzeichen = Richtung x).
function spineFromVertical(f, W, H) {
  const sh = mid(P(f, LM.lShoulder, W, H), P(f, LM.rShoulder, W, H));
  const hp = mid(P(f, LM.lHip, W, H), P(f, LM.rHip, W, H));
  return deg(Math.atan2(sh[0] - hp[0], hp[1] - sh[1]));
}

export function sides(hand) {
  const L = hand === 'left';
  return {
    leadShoulder: L ? LM.rShoulder : LM.lShoulder, leadElbow: L ? LM.rElbow : LM.lElbow,
    leadWrist: L ? LM.rWrist : LM.lWrist, leadHip: L ? LM.rHip : LM.lHip,
    leadKnee: L ? LM.rKnee : LM.lKnee, leadAnkle: L ? LM.rAnkle : LM.lAnkle,
    trailHip: L ? LM.lHip : LM.rHip,
  };
}

// ---------- Schwungphasen (eigene Heuristik, ohne Quelle) ----------

export function detectPhases(sf, W, H, hand) {
  const n = sf.length;
  const s = sides(hand);
  const wr = sf.map((f) => mid(P(f, LM.lWrist, W, H), P(f, LM.rWrist, W, H)));
  const hipY = sf.map((f) => mid(P(f, LM.lHip, W, H), P(f, LM.rHip, W, H))[1]);
  const torso = median(sf.map((f) => dist(
    mid(P(f, LM.lShoulder, W, H), P(f, LM.rShoulder, W, H)),
    mid(P(f, LM.lHip, W, H), P(f, LM.rHip, W, H)))));
  const speed = wr.map((w, i) => (i === 0 ? 0 : dist(w, wr[i - 1]) / torso / Math.max(1e-6, sf[i].t - sf[i - 1].t)));
  const fps = (n - 1) / Math.max(1e-6, sf[n - 1].t - sf[0].t);
  const fr = (sec) => Math.max(1, Math.round(sec * fps));

  const peak = argmax(speed, 1, n);
  const top = argmin(wr.map((w) => w[1]), 0, Math.max(1, peak));
  let impact = argmax(wr.map((w) => w[1]), top + 1, Math.min(n, peak + fr(0.1) + 1));
  if (impact <= top) impact = Math.min(n - 1, top + 1);

  const still = 0.4; // Torsolängen pro Sekunde
  let address = 0;
  for (let i = top - 1; i > 0; i--) if (speed[i] < still) { address = i; break; }

  let finish = n - 1;
  const hold = fr(0.15);
  for (let i = impact + fr(0.2); i < n - hold; i++) {
    let ok = true;
    for (let k = 0; k < hold; k++) if (speed[i + k] >= still) { ok = false; break; }
    if (ok) { finish = i; break; }
  }

  const firstWhere = (a, b, fn) => { for (let i = a; i <= b; i++) if (fn(i)) return i; return -1; };
  let toeUp = firstWhere(address, top, (i) => wr[i][1] <= hipY[i]);
  if (toeUp < 0) toeUp = Math.round((address + top) / 2);
  const armFlat = (i) => {
    const a = P(sf[i], s.leadShoulder, W, H), b = P(sf[i], s.leadWrist, W, H);
    return Math.abs(b[1] - a[1]) / Math.max(1e-6, dist(a, b));
  };
  const midBack = argmin(sf.map((_, i) => armFlat(i)), toeUp, Math.max(toeUp + 1, top));
  const midDown = argmin(sf.map((_, i) => armFlat(i)), top + 1, Math.max(top + 2, impact));
  let midFollow = firstWhere(impact + 1, finish, (i) => wr[i][1] <= hipY[i]);
  if (midFollow < 0) midFollow = Math.round((impact + finish) / 2);

  const raw = { address, toeUp, midBack, top, midDown, impact, midFollow, finish };
  let prev = -1;
  for (const { key } of PHASES) {
    raw[key] = Math.min(n - 1, Math.max(raw[key], prev + 1));
    prev = raw[key];
  }
  return raw;
}

// ---------- Messwerte ----------

// Start der Handbewegung: von "Schaft waagerecht" rückwärts das letzte Bild, in dem die Hände ruhig sind (eigene Regel, ohne Quelle).
export function takeawayBefore(sf, W, H, top) {
  const wr = sf.map((f) => mid(P(f, LM.lWrist, W, H), P(f, LM.rWrist, W, H)));
  const torso = median(sf.map((f) => dist(mid(P(f, LM.lShoulder, W, H), P(f, LM.rShoulder, W, H)), mid(P(f, LM.lHip, W, H), P(f, LM.rHip, W, H)))));
  for (let i = top - 1; i > 0; i--) {
    const v = dist(wr[i], wr[i - 1]) / torso / Math.max(1e-6, sf[i].t - sf[i - 1].t);
    if (v < 0.4) return i;
  }
  return 0;
}

export function computeMetrics(sf, ph, W, H, hand, view, takeaway = ph.address) {
  const s = sides(hand);
  const A = sf[ph.address], T = sf[ph.top], I = sf[ph.impact];
  const hipMid = (f) => mid(P(f, LM.lHip, W, H), P(f, LM.rHip, W, H));
  const shMid = (f) => mid(P(f, LM.lShoulder, W, H), P(f, LM.rShoulder, W, H));

  // cm pro Pixel: Torso in Weltkoordinaten (m) / Torso im Bild (px), bei der Ansprache.
  let cmPerPx = NaN;
  if (A.wl) {
    const w = A.wl;
    const wt = dist3(
      [(w[11][0] + w[12][0]) / 2, (w[11][1] + w[12][1]) / 2, (w[11][2] + w[12][2]) / 2],
      [(w[23][0] + w[24][0]) / 2, (w[23][1] + w[24][1]) / 2, (w[23][2] + w[24][2]) / 2]);
    cmPerPx = (wt * 100) / dist(shMid(A), hipMid(A));
  }

  const m = [];
  const add = (key, label, value, unit, phase, note, src) => m.push({ key, label, value, unit, phase, note, src });

  // Tempo ab Start der Handbewegung (eigene Regel, ohne Quelle), nicht ab dem Ansprache-Ereignis.
  const bs = T.t - sf[Math.min(takeaway, ph.top - 1)].t, ds = I.t - T.t;
  // Ungültige Reihenfolge (Top nicht vor Treffmoment, Zeiten <= 0): kein Tempo-Wert statt Unsinn.
  const tempoOk = bs > 0 && ds > 0;
  add('tempo', 'Tempo (Rückschwung : Abschwung)', tempoOk ? bs / ds : NaN, ': 1', 'top', 'Verhältnis bleibt auch bei Zeitlupe gleich.', SRC.tempo);
  add('backTime', 'Dauer Rückschwung (Videozeit)', bs, 's', 'top', 'Bei Zeitlupen-Video ist die echte Zeit kürzer.');
  add('downTime', 'Dauer Abschwung (Videozeit)', ds, 's', 'impact', 'Bei Zeitlupen-Video ist die echte Zeit kürzer.');

  if (view === 'face') {
    // Drehung aus der Verkürzung der Schulter-/Hüftbreite im Bild: Winkel = arccos(Breite Top / Breite Ansprache).
    // Eigene Näherung (ohne Quelle). Setzt voraus, dass die Linien bei der Ansprache parallel zur Kamera sind.
    const width = (f, a, b) => dist(P(f, a, W, H), P(f, b, W, H));
    const foreshort = (a, b) => deg(Math.acos(Math.max(0, Math.min(1, width(T, a, b) / width(A, a, b)))));
    const sh = foreshort(LM.lShoulder, LM.rShoulder), hp = foreshort(LM.lHip, LM.rHip);
    add('shoulderTurn', 'Schulterdrehung am Top (Schätzung)', sh, '°', 'top', 'Aus der Verkürzung der Schulterbreite im Bild. Eigene Näherung, ohne Quelle.', SRC.turn);
    add('hipTurn', 'Hüftdrehung am Top (Schätzung)', hp, '°', 'top', 'Aus der Verkürzung der Hüftbreite im Bild. Eigene Näherung, ohne Quelle.', SRC.turn);
    add('xFactor', 'X-Faktor am Top (Schätzung)', sh - hp, '°', 'top', 'Schulter- minus Hüftdrehung.');
  }

  add('leadArmTop', 'Lead-Arm-Winkel am Top (180° = gestreckt)', angleAt(P(T, s.leadShoulder, W, H), P(T, s.leadElbow, W, H), P(T, s.leadWrist, W, H)), '°', 'top');
  const knee = (f) => angleAt(P(f, s.leadHip, W, H), P(f, s.leadKnee, W, H), P(f, s.leadAnkle, W, H));
  add('leadKneeAddr', 'Lead-Knie bei Ansprache (180° = gestreckt)', knee(A), '°', 'address');
  add('leadKneeTop', 'Lead-Knie am Top', knee(T), '°', 'top');

  if (view === 'face') {
    // Zielrichtung im Bild: vom hinteren zum vorderen Hüftgelenk.
    const dir = Math.sign(P(A, s.leadHip, W, H)[0] - P(A, s.trailHip, W, H)[0]) || 1;
    const toward = (f, g) => ((g(f)[0] - g(A)[0]) * dir) * cmPerPx;
    const nose = (f) => P(f, LM.nose, W, H);
    let deepest = 0;
    for (let i = ph.address; i <= ph.top; i++) deepest = Math.min(deepest, toward(sf[i], hipMid));
    add('pelvisDeep', 'Becken seitlich, tiefster Punkt im Rückschwung', deepest, 'cm', 'top', '+ = zum Ziel, − = vom Ziel weg. cm sind geschätzt.', SRC.sway);
    add('pelvisTop', 'Becken seitlich am Top', toward(T, hipMid), 'cm', 'top', '+ = zum Ziel, − = vom Ziel weg.', SRC.sway);
    add('pelvisImpact', 'Becken seitlich am Treffmoment', toward(I, hipMid), 'cm', 'impact', '+ = zum Ziel, − = vom Ziel weg.', SRC.sway);
    add('headTop', 'Kopf seitlich am Top', toward(T, nose), 'cm', 'top', '+ = zum Ziel, − = vom Ziel weg.');
    add('headImpact', 'Kopf seitlich am Treffmoment', toward(I, nose), 'cm', 'impact', '+ = zum Ziel, − = vom Ziel weg.');
    add('tiltAddr', 'Seitneigung Oberkörper bei Ansprache', -spineFromVertical(A, W, H) * dir, '°', 'address', '+ = vom Ziel weg geneigt.');
    add('tiltImpact', 'Seitneigung Oberkörper am Treffmoment', -spineFromVertical(I, W, H) * dir, '°', 'impact', '+ = vom Ziel weg geneigt.');
  } else {
    // Richtung zum Ball: Hände hängen bei der Ansprache vor der Hüfte.
    const wr = mid(P(A, LM.lWrist, W, H), P(A, LM.rWrist, W, H));
    const dir = Math.sign(wr[0] - hipMid(A)[0]) || 1;
    const bend = (f) => Math.abs(spineFromVertical(f, W, H));
    add('spineAddr', 'Vorbeuge Oberkörper bei Ansprache', bend(A), '°', 'address');
    add('spineImpact', 'Vorbeuge Oberkörper am Treffmoment', bend(I), '°', 'impact');
    add('spineLoss', 'Verlust Vorbeuge bis Treffmoment', bend(A) - bend(I), '°', 'impact', '+ = aufgerichtet.', SRC.ee);
    add('pelvisToBall', 'Becken Richtung Ball am Treffmoment', (hipMid(I)[0] - hipMid(A)[0]) * dir * cmPerPx, 'cm', 'impact', '+ = zum Ball hin. cm sind geschätzt.', SRC.ee);
    add('headDown', 'Kopf tiefer am Treffmoment', (P(I, LM.nose, W, H)[1] - P(A, LM.nose, W, H)[1]) * cmPerPx, 'cm', 'impact', '+ = tiefer, − = höher.');
  }
  return m;
}

// ---------- Coach-Hinweise ----------
// Jeder Hinweis nennt seine Quelle. Eigene Schwellen sind als "ohne Quelle" markiert.

export function coachHints(metrics, view, o = {}) {
  const v = Object.fromEntries(metrics.map((x) => [x.key, x.value]));
  const h = [];
  const ok = (x) => Number.isFinite(x);

  if (ok(v.tempo) && !o.noTempo) {
    if (v.tempo < 2.7 || v.tempo > 5.1) {
      h.push({ level: 'warn', title: `Tempo ${v.tempo.toFixed(1).replace(".", ",")} : 1`,
        text: `Tour-Spieler liegen im Schnitt bei 3,7 bis 3,9 : 1. Zwei Drittel liegen zwischen 2,7 und 5,1 : 1 (Männer, Driver). ${v.tempo < 2.7 ? 'Dein Rückschwung ist im Verhältnis kurz.' : 'Dein Rückschwung ist im Verhältnis lang.'}`,
        src: SRC.tempo });
    } else {
      h.push({ level: 'ok', title: `Tempo ${v.tempo.toFixed(1).replace(".", ",")} : 1`, text: 'Liegt im Bereich der meisten Tour-Spieler (2,7 bis 5,1 : 1, Männer, Driver).', src: SRC.tempo });
    }
  }

  if (view === 'face' && ok(v.shoulderTurn) && v.shoulderTurn < 70) {
    h.push({ level: 'info', title: `Schulterdrehung ca. ${Math.round(v.shoulderTurn)}°`,
      text: 'Nick Clearwater (GOLFTEC) nennt etwa 89° Schulter- und 44° Hüftdrehung am Top als Richtwert. Die 70°-Grenze für diesen Hinweis ist meine Annahme (ohne Quelle). Der Messwert ist eine grobe Schätzung.',
      src: SRC.turn });
  }

  if (view === 'face') {
    if (ok(v.pelvisDeep) && v.pelvisDeep < -10) {
      h.push({ level: 'warn', title: `Becken schiebt ca. ${Math.abs(v.pelvisDeep).toFixed(0)} cm vom Ziel weg`,
        text: `Tour-Spieler (Männer, Driver) gehen im Schnitt ca. ${(2.0 * INCH).toFixed(0)} cm weg und sind am Top fast zurück (ca. ${(0.6 * INCH).toFixed(1)} cm). TPI nennt starkes seitliches Wegschieben im Rückschwung "Sway". Die 10-cm-Grenze ist meine Annahme (ohne Quelle).`,
        src: SRC.sway });
    }
    if (ok(v.pelvisImpact) && v.pelvisImpact < 0) {
      h.push({ level: 'warn', title: 'Becken am Treffmoment hinter der Startposition',
        text: `Tour-Spieler (Männer, Driver) sind am Treffmoment im Schnitt ca. ${(4.5 * INCH).toFixed(0)} cm zum Ziel verschoben. Bei dir: ${v.pelvisImpact.toFixed(0)} cm.`,
        src: SRC.sway });
    }
  } else {
    if ((ok(v.pelvisToBall) && v.pelvisToBall > 5) || (ok(v.spineLoss) && v.spineLoss > 10)) {
      h.push({ level: 'warn', title: 'Mögliche Early Extension',
        text: `TPI definiert Early Extension als Bewegung des Unterkörpers Richtung Ball im Abschwung. Bei dir: Becken ${v.pelvisToBall.toFixed(0)} cm Richtung Ball, Vorbeuge ${v.spineLoss.toFixed(0)}° verloren. Die Grenzen (5 cm, 10°) sind meine Annahme (ohne Quelle).`,
        src: SRC.ee });
    }
  }
  return h;
}

// ---------- Hilfen ----------
function argmax(a, from = 0, to = a.length) { let b = from; for (let i = from; i < to; i++) if (a[i] > a[b]) b = i; return b; }
function argmin(a, from = 0, to = a.length) { let b = from; for (let i = from; i < to; i++) if (a[i] < a[b]) b = i; return b; }
function median(a) { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 1; }
