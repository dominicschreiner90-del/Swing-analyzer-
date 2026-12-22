/**
 * Welche Messwerte sind glaubwürdig genug, um sie einem Anfänger zu zeigen?
 * Die Grenzen hier sind eigene Festlegungen (keine Quelle), bewusst vorsichtig gewählt.
 */
import type { MetricId, SwingAnalysis, SwingMetric } from "@/engine";

const MIN_VISIBILITY = 0.6;
const MIN_VISIBILITY_ARM = 0.7;
const MIN_DETECTED = 0.8;
/** Rückschwung geteilt durch Abschwung: außerhalb davon wurden die Schwungphasen falsch erkannt. */
const TEMPO_LIMITS = [1.2, 8] as const;

const TURNS: readonly MetricId[] = ["shoulder_turn_top", "hip_turn_top", "x_factor_top"];

/** Die Messwerte ohne die, die schlecht zu sehen oder körperlich unglaubwürdig sind. */
export function trustworthyMetrics({ metrics, view }: Pick<SwingAnalysis, "metrics" | "view">): SwingMetric[] {
  const value = (id: MetricId) => metrics.find((m) => m.id === id)?.value;
  const shoulders = value("shoulder_turn_top") ?? 0;
  const hips = value("hip_turn_top") ?? 0;
  // Die Hüfte dreht sich beim Ausholen klar weniger als die Schultern. Tut sie das laut Messung
  // nicht, stimmt die geschätzte Tiefe im Bild nicht, und alle Drehwerte sind unbrauchbar.
  const turnsPlausible =
    view.view === "down-the-line" && hips <= 70 && shoulders <= 130 && shoulders >= 30 && hips <= shoulders * 0.8;
  return metrics.filter((m) => {
    if (TURNS.includes(m.id)) return turnsPlausible && m.confidence >= MIN_VISIBILITY;
    // Von vorne verdeckt der Körper den Arm in der Tiefe: selbst Profis messen dort im Mittel 57 Grad.
    if (m.id === "lead_arm_bend_top") return view.view === "down-the-line" && m.confidence >= MIN_VISIBILITY_ARM;
    return m.confidence >= MIN_VISIBILITY;
  });
}

/** Warum aus diesem Video kein ehrlicher Tipp möglich ist, oder null, wenn alles passt. */
export function whyNotUsable({ quality, tempo, view, metrics }: Pick<SwingAnalysis, "quality" | "tempo" | "view" | "metrics">): string | null {
  if (quality.detectedFraction < MIN_DETECTED) {
    return "Du warst in zu vielen Bildern nicht zu erkennen. Filme bei gutem Licht und so, dass du immer ganz im Bild bist.";
  }
  // Bei Profis sind die Hände oben über den Schultern. Darunter war es ein kurzer Schlag (Chip, halber Schwung).
  if ((metrics.find((m) => m.id === "hand_height_top")?.value ?? 0) < 0) {
    return "Deine Hände waren nie über den Schultern. Die App kann nur volle Schwünge beurteilen, keine kurzen Schläge wie Chips.";
  }
  if (!(tempo.ratio >= TEMPO_LIMITS[0] && tempo.ratio <= TEMPO_LIMITS[1])) {
    return "Ich konnte Anfang, höchsten Punkt und Treffen nicht sicher finden. Im Video sollte ein ganzer Schwung sein, vom ruhigen Stehen bis zum Ende.";
  }
  if (view.view === "unknown") {
    return "Die Kamera stand schräg zu dir. Stell sie entweder genau vor dich oder genau hinter dich in Richtung Ziel.";
  }
  return null;
}
