/**
 * Vom Messergebnis zu einer Sache, die ein Anfänger üben kann.
 *
 * Verglichen wird mit dem Bereich, in dem 80 % der Profischwünge aus GolfDB liegen (10. bis 90.
 * Perzentil, Motionlab reference.json, alle Schläger gemischt). Klar auffällig ist erst, was weiter
 * draußen liegt, als die Messung ungenau ist; was knapper daneben liegt, wird als "vielleicht"
 * gezeigt. Die Ungenauigkeiten sind eigene Schätzungen: Dasselbe Video normal und gespiegelt
 * ausgewertet ergab Unterschiede bis 12 % der Schulterbreite und 2 Grad Neigung.
 */
import type { MetricId, SwingAnalysis, SwingMetric } from "@/engine";
import { TIPS, type Tip, type TipId } from "./tips";
import { trustworthyMetrics, whyNotUsable } from "./trust";

/** Hilfslinie im Bildvergleich. */
export type Guide = "head-height" | "head-side" | "hip-side" | "trunk" | "feet" | "arm" | "none";

export interface Picture {
  /** Das zweite Bild neben dem Anfang. */
  moment: "top" | "impact";
  guide: Guide;
}

export interface Finding {
  id: TipId;
  tip: Tip;
  /** Was in genau diesem Schwung passiert ist. */
  what: string;
  picture: Picture;
  /** False: nur knapp außerhalb, das kann auch an der Messung liegen. */
  clear: boolean;
  severity: number;
}

export interface Praise {
  title: string;
  text: string;
}

export interface Coaching {
  /** Grund, warum das Video nicht reicht; dann sind die Listen leer. */
  unusable: string | null;
  /** Die wichtigste Sache zuerst. */
  findings: Finding[];
  good: Praise[];
  /** Glaubwürdige Messwerte für die Detail-Liste. */
  metrics: SwingMetric[];
  hiddenCount: number;
}

interface Rule {
  tip: TipId;
  metric: MetricId;
  side: "low" | "high";
  /** Ab so viel über der Grenze ist der Befund klar (Einheit des Messwerts). */
  margin: number;
  /** Eigene Grenze statt des Profi-Bereichs. */
  limit?: number;
  weight?: number;
  picture: Picture;
  what: (value: number) => string;
}

/** Anteil der Schulterbreite in Worten. */
export function shoulderPart(pct: number): string {
  const p = Math.abs(pct);
  if (p < 15) return "etwa ein Zehntel deiner Schulterbreite";
  if (p < 22.5) return "etwa ein Fünftel deiner Schulterbreite";
  if (p < 29) return "etwa ein Viertel deiner Schulterbreite";
  if (p < 42) return "etwa ein Drittel deiner Schulterbreite";
  if (p < 62) return "etwa eine halbe Schulterbreite";
  if (p < 87) return "etwa drei Viertel deiner Schulterbreite";
  return "etwa eine ganze Schulterbreite";
}

const RULES: readonly Rule[] = [
  {
    tip: "posture", metric: "forward_bend_change", side: "low", margin: 2.5,
    picture: { moment: "impact", guide: "trunk" },
    what: (v) => `Beim Treffen ist dein Oberkörper deutlich aufrechter als am Anfang, um etwa ${Math.round(-v)} Grad.`,
  },
  {
    tip: "head_height", metric: "head_lift_top", side: "low", margin: 10,
    picture: { moment: "top", guide: "head-height" },
    what: (v) => `Beim Ausholen geht dein Kopf nach unten, um ${shoulderPart(v)}.`,
  },
  {
    tip: "head_height", metric: "head_lift_top", side: "high", margin: 10,
    picture: { moment: "top", guide: "head-height" },
    what: (v) => `Beim Ausholen geht dein Kopf nach oben, um ${shoulderPart(v)}.`,
  },
  {
    tip: "head_height", metric: "head_lift_impact", side: "low", margin: 10,
    picture: { moment: "impact", guide: "head-height" },
    what: (v) => `Beim Treffen ist dein Kopf tiefer als am Anfang, um ${shoulderPart(v)}.`,
  },
  {
    tip: "head_height", metric: "head_lift_impact", side: "high", margin: 10,
    picture: { moment: "impact", guide: "head-height" },
    what: (v) => `Beim Treffen ist dein Kopf höher als am Anfang, um ${shoulderPart(v)}.`,
  },
  {
    tip: "head_side", metric: "head_sway_top", side: "low", margin: 10,
    picture: { moment: "top", guide: "head-side" },
    what: (v) => `Beim Ausholen wandert dein Kopf vom Ziel weg, um ${shoulderPart(v)}.`,
  },
  {
    tip: "hip_sway", metric: "hip_sway_top", side: "low", margin: 10,
    picture: { moment: "top", guide: "hip-side" },
    what: (v) => `Beim Ausholen rutscht deine Hüfte vom Ziel weg, um ${shoulderPart(v)}.`,
  },
  {
    tip: "reverse_pivot", metric: "hip_sway_top", side: "high", margin: 10,
    picture: { moment: "top", guide: "hip-side" },
    what: (v) => `Beim Ausholen schiebt sich deine Hüfte zum Ziel, um ${shoulderPart(v)}. Normal wäre eher ein kleines Stück davon weg.`,
  },
  {
    tip: "hanging_back", metric: "hip_sway_impact", side: "low", margin: 10,
    picture: { moment: "impact", guide: "hip-side" },
    what: (v) =>
      v < 0
        ? "Beim Treffen ist deine Hüfte weiter vom Ziel weg als am Anfang. Dein Gewicht bleibt wahrscheinlich hinten."
        : "Beim Treffen ist deine Hüfte kaum nach vorne gegangen. Dein Gewicht bleibt wahrscheinlich hinten.",
  },
  {
    // Die eigene Grenze passt zur Regel "Fersen unter die Schultern"; Profis stehen meist breiter.
    tip: "stance_narrow", metric: "stance_width", side: "low", margin: 0.1, limit: 1,
    picture: { moment: "top", guide: "feet" },
    what: () => "Deine Füße stehen enger zusammen, als deine Schultern breit sind.",
  },
  {
    tip: "stance_wide", metric: "stance_width", side: "high", margin: 0.1,
    picture: { moment: "top", guide: "feet" },
    what: () => "Deine Füße stehen sehr breit, breiter als bei den meisten Profis.",
  },
  {
    tip: "tempo", metric: "tempo_ratio", side: "low", margin: 0,
    picture: { moment: "top", guide: "none" },
    what: (v) =>
      `Dein Ausholen dauert nur ${v.toFixed(1).replace(".", ",")}-mal so lange wie das Runterschwingen. Bei Profis ist es meist gut das Dreifache.`,
  },
  {
    // Die Armbeugung ist aus der Tiefe geschätzt, darum zählt sie weniger als direkt sichtbare Werte.
    tip: "lead_arm", metric: "lead_arm_bend_top", side: "high", margin: 10, weight: 0.5,
    picture: { moment: "top", guide: "arm" },
    what: () => "Am höchsten Punkt ist dein vorderer Arm deutlich gebeugt.",
  },
];

interface PraiseRule {
  metrics: readonly MetricId[];
  /** Dieses Lob entfällt, wenn einer dieser Tipps gegeben wird. */
  unless: readonly TipId[];
  title: string;
  text: string;
}

const PRAISE: readonly PraiseRule[] = [
  {
    metrics: ["forward_bend_change"], unless: ["posture"], title: "Deine Haltung",
    text: "Du bleibst bis zum Treffen gut nach vorne geneigt. Das hilft dir, den Ball sauber zu treffen.",
  },
  {
    metrics: ["hip_sway_impact"], unless: ["hanging_back", "reverse_pivot"], title: "Dein Gewicht",
    text: "Deine Hüfte geht beim Schlag nach vorne. Das hilft dir, erst den Ball und dann den Boden zu treffen.",
  },
  {
    metrics: ["head_lift_top", "head_lift_impact"], unless: ["head_height", "head_side"], title: "Dein Kopf",
    text: "Er bleibt vom Ausholen bis zum Treffen ungefähr auf einer Höhe. Das macht deine Treffer gleichmäßiger.",
  },
  {
    metrics: ["hip_sway_top"], unless: ["hip_sway", "reverse_pivot"], title: "Deine Hüfte",
    text: "Sie rutscht beim Ausholen nicht zur Seite weg. So bleibst du gut über dem Ball.",
  },
  {
    metrics: ["tempo_ratio"], unless: ["tempo"], title: "Dein Rhythmus",
    text: "Du holst ruhig aus und schwingst dann zügig runter. Das Verhältnis ist ähnlich wie bei Profis.",
  },
  {
    metrics: ["stance_width"], unless: ["stance_narrow", "stance_wide"], title: "Dein Stand",
    text: "Deine Füße stehen passend breit. So stehst du sicher und kannst dich trotzdem drehen.",
  },
  {
    metrics: ["knee_flex_address"], unless: [], title: "Deine Knie",
    text: "Sie sind am Anfang leicht gebeugt, so wie bei den meisten Profis.",
  },
];

/** Ein Bild daneben bei Anfang, höchstem Punkt oder Treffen verschiebt das Verhältnis um so viel. */
function tempoMargin(a: SwingAnalysis): number {
  const [address, , , top, , impact] = a.events.frames;
  return a.tempo.ratio * (1 / Math.max(1, top - address) + 1 / Math.max(1, impact - top));
}

function check(rule: Rule, m: SwingMetric, a: SwingAnalysis): Finding | null {
  if (!m.reference) return null;
  const { p10, p90 } = m.reference;
  const limit = rule.limit ?? (rule.side === "low" ? p10 : p90);
  const beyond = rule.side === "low" ? limit - m.value : m.value - limit;
  const margin = rule.metric === "tempo_ratio" ? tempoMargin(a) : rule.margin;
  if (beyond <= 0) return null;
  return {
    id: rule.tip,
    tip: TIPS[rule.tip],
    what: rule.what(m.value),
    picture: rule.picture,
    clear: beyond > margin,
    severity: (beyond / ((p90 - p10) / 2)) * (rule.weight ?? 1),
  };
}

const inRange = (m: SwingMetric) => m.reference !== null && m.value >= m.reference.p10 && m.value <= m.reference.p90;

export function coach(a: SwingAnalysis): Coaching {
  const metrics = trustworthyMetrics(a);
  const hiddenCount = a.metrics.length - metrics.length;
  const unusable = whyNotUsable(a);
  if (unusable) return { unusable, findings: [], good: [], metrics, hiddenCount };

  const byId = new Map(metrics.map((m) => [m.id, m]));
  const all = RULES.flatMap((rule) => {
    const m = byId.get(rule.metric);
    const f = m && check(rule, m, a);
    return f ? [f] : [];
  }).sort((x, y) => Number(y.clear) - Number(x.clear) || y.severity - x.severity);
  // Kopf oben und Kopf beim Treffen ergeben denselben Tipp: nur der stärkere bleibt.
  const findings = all.filter((f, i) => all.findIndex((g) => g.id === f.id) === i);

  const found = new Set(findings.map((f) => f.id));
  const good = PRAISE.filter(
    (p) =>
      !p.unless.some((id) => found.has(id)) &&
      p.metrics.every((id) => {
        const m = byId.get(id);
        return m !== undefined && inRange(m);
      }),
  ).map(({ title, text }) => ({ title, text }));
  return { unusable: null, findings, good, metrics, hiddenCount };
}
