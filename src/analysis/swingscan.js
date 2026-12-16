// Profi-Vergleich und Coach-Regeln, portiert aus SwingScan (MIT, https://github.com/ckirby04/SwingScan):
// - Messwerte: src/swingscan/metrics/angles.py und biomech.py
// - Vergleich: src/swingscan/compare/diff.py (Differenz zum Profi-Median, z-Wert)
// - Regeln: configs/feedback_rules.yaml (15 Regeln), Texte ins Deutsche übertragen
// Profi-Werte: probank.json, mit SwingScan-Code aus GolfDB berechnet (scripts/calibrate_bank.py).
// Unterschiede zu SwingScan: Rechnung in Pixeln (kein Verzerren bei Hochkant-Video),
// Kopfbewegung in Torsolängen statt Bildanteil (Schwelle entsprechend umgerechnet).
import BANK from './probank.json' with { type: 'json' };

export const EVENT_KEYS = { ADDRESS: 'address', TOE_UP: 'toeUp', MID_BACKSWING: 'midBack', TOP: 'top', MID_DOWNSWING: 'midDown', IMPACT: 'impact', MID_FOLLOW_THROUGH: 'midFollow', FINISH: 'finish' };

export const METRIC_LABELS = {
  hip_rotation_deg: 'Hüftlinie im Bild, Winkel zur Ansprache',
  shoulder_rotation_deg: 'Schulterlinie im Bild, Winkel zur Ansprache',
  x_factor_deg: 'Schulter- minus Hüftlinie im Bild',
  spine_lean_deg: 'Wirbelsäulen-Neigung',
  lead_arm_angle_deg: 'Lead-Arm (Ellbogenwinkel)',
  wrist_hinge_deg: 'Handgelenk-Winkel',
  lead_knee_flex_deg: 'Lead-Knie',
  head_movement: 'Kopfbewegung (Torsolängen)',
};

const SWAP = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32]];

// Linkshänder werden gespiegelt, damit "links" immer die Lead-Seite ist (wie SwingScan flip_handedness).
function toPx(lm, W, H, hand) {
  const p = lm.map(([x, y, v]) => [(hand === 'left' ? 1 - x : x) * W, y * H, v]);
  if (hand === 'left') for (const [a, b] of SWAP) [p[a], p[b]] = [p[b], p[a]];
  return p;
}
const signed = (a, b) => (Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) * 180) / Math.PI;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const midp = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
function inner(a, b, c) {
  const v1 = sub(a, b), v2 = sub(c, b), n = Math.hypot(...v1) * Math.hypot(...v2);
  if (n < 1e-6) return 180;
  return (Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / n))) * 180) / Math.PI;
}
const torso = (p) => Math.hypot(...sub(midp(p[11], p[12]), midp(p[23], p[24])));

export function frameMetrics(p, ref) {
  const hip = signed(sub(ref[24], ref[23]), sub(p[24], p[23]));
  const sh = signed(sub(ref[12], ref[11]), sub(p[12], p[11]));
  return {
    hip_rotation_deg: hip,
    shoulder_rotation_deg: sh,
    x_factor_deg: sh - hip,
    spine_lean_deg: signed([0, -1], sub(midp(p[11], p[12]), midp(p[23], p[24]))),
    lead_arm_angle_deg: inner(p[11], p[13], p[15]),
    wrist_hinge_deg: inner(p[13], p[15], p[19]),
    lead_knee_flex_deg: inner(p[23], p[25], p[27]),
    head_movement: Math.hypot(...sub(p[0], ref[0])) / Math.max(1e-6, torso(ref)),
  };
}

const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

/** Vergleich mit den Profis: je Ereignis und Messwert Wert, Profi-Median, Differenz, z-Wert. */
export function compareWithPros(sf, phases, W, H, hand, view) {
  const bank = BANK.views[view];
  if (!bank) return null;
  const ref = toPx(sf[phases.address].lm, W, H, hand);
  const rows = [];
  for (const [ev, key] of Object.entries(EVENT_KEYS)) {
    const m = frameMetrics(toPx(sf[phases[key]].lm, W, H, hand), ref);
    for (const [metric, value] of Object.entries(m)) {
      const s = bank.stats[ev]?.[metric];
      if (!s) continue;
      const delta = s.angular ? wrap(value - s.median) : value - s.median;
      rows.push({ event: ev, key, metric, value, median: s.median, delta, z: s.stdev > 1e-6 ? delta / s.stdev : 0 });
    }
  }
  return { rows, nSwings: bank.n_swings };
}

const MSG = {
  insufficient_backswing_turn: ['Zu wenig Schulterdrehung im Rückschwung', 'Gefühl: Die linke Schulter kommt am Top unter das Kinn, der Rücken zeigt zum Ziel.'],
  excessive_backswing_turn: ['Zu viel Drehung am Top', 'Oft geht dabei die Haltung verloren. Rückschwung etwas kürzer: stoppen, wenn die rechte Gesäßhälfte spürbar lädt.'],
  hip_stall_at_impact: ['Hüfte dreht im Treffmoment zu wenig', 'Den Abschwung mit der linken Hüfte Richtung Ziel beginnen, bevor die Hände kommen.'],
  early_extension_spine_loss: ['Oberkörper richtet sich im Treffmoment auf', 'Die Wirbelsäule streckt sich ca. {delta}° mehr als bei Profis. Übung: Mit einem Stuhl oder Kissen hinter der rechten Hüfte schwingen und den Kontakt halten.'],
  lead_arm_collapse: ['Linker Arm knickt am Top ein', 'Arm lang halten (nicht steif). Gedanke: Der Arm ist ein Seil, das den Schlägerkopf weit weg hält.'],
  lead_arm_collapse_mfq: ['Linker Arm knickt schon im halben Rückschwung', 'Die ersten 60 cm alles zusammen bewegen: Schultern, Arme, Hände, Schläger. Noch keine Handgelenke, kein Ellbogen.'],
  casting_wrist: ['Handgelenke lösen zu früh (Casting)', 'Den Abschwung mit dem Unterkörper führen und den Winkel in den Handgelenken bis kurz vor den Ball halten.'],
  reverse_pivot_address: ['Oberkörper neigt sich bei der Ansprache zum Ziel', 'Beim Driver den Oberkörper leicht vom Ziel weg neigen, linke Schulter höher als rechte.'],
  head_dip: ['Kopf taucht zum Ball ab', 'Augen auf gleicher Höhe halten. Gedanke: Ein Faden zieht vom Scheitel zur Decke.'],
  head_drift_backswing: ['Kopf weicht im Rückschwung zur Seite (Sway)', 'Um eine senkrechte Achse über der rechten Ferse drehen, nicht seitlich schieben.'],
  knee_flex_lost_top: ['Linkes Knie streckt sich am Top', 'Die Beugung aus der Ansprache halten. Übung: Langsame Probeschwünge mit beiden Knien gebeugt.'],
  insufficient_x_factor: ['Schultern und Hüfte drehen zu gleich', 'Im Rückschwung soll die Hüfte etwas bremsen, die Schultern drehen weiter. Gedanke: "Hüfte ruhig, Schultern voll".'],
  wrist_hinge_lost_top: ['Zu wenig Winkel in den Handgelenken am Top', 'Am Top steht der Schaft etwa rechtwinklig zum linken Unterarm. Übung: Halbe Rückschwünge, Handgelenke vor Hüfthöhe abwinkeln.'],
  hip_rotation_early_release: ['Hüfte hinkt im Abschwung hinterher', 'Abschwung mit Hüfte starten, die Arme folgen. Gedanke: "Hüfte zuerst".'],
  head_up_finish: ['Kopf bewegt sich bis zum Finish stark', 'Oft ein Zeichen für zu viel Kraft. Mit 80 % schwingen und das Finish eine Sekunde halten.'],
};

const SRC_SWINGSCAN = { label: 'SwingScan-Regel (MIT), Profi-Werte aus GolfDB', url: 'https://github.com/ckirby04/SwingScan/blob/main/configs/feedback_rules.yaml' };

/** Wendet die 15 SwingScan-Regeln an. SwingScan hat sie nur für Aufnahmen von vorne kalibriert. */
export function swingscanHints(cmp, view) {
  if (!cmp || view !== 'face') return [];
  const out = [];
  for (const r of BANK.rules_face) {
    const row = cmp.rows.find((x) => x.event === r.phase && x.metric === r.metric);
    if (!row) continue;
    const fires = (r.direction === 'above' && row.delta >= r.threshold) || (r.direction === 'below' && row.delta <= r.threshold);
    if (!fires) continue;
    const [title, text] = MSG[r.name] || [r.name, ''];
    out.push({ level: 'warn', severity: r.severity, title, text: text.replace('{delta}', Math.round(row.delta)), src: SRC_SWINGSCAN });
  }
  return out.sort((a, b) => b.severity - a.severity);
}
