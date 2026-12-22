import type { MetricId, SwingMetric } from "@/engine";

/** Deutsche Namen für die Detail-Liste. */
export const METRIC_LABELS: Record<MetricId, string> = {
  backswing_time: "Dauer Ausholen",
  downswing_time: "Dauer Runterschwingen",
  tempo_ratio: "Ausholen im Verhältnis zum Runterschwingen",
  shoulder_turn_top: "Schulterdrehung oben",
  hip_turn_top: "Hüftdrehung oben",
  x_factor_top: "Schulter- minus Hüftdrehung",
  lead_arm_bend_top: "Beugung vorderer Arm oben",
  head_sway_top: "Kopf seitlich, oben",
  head_sway_impact: "Kopf seitlich, beim Treffen",
  head_lift_top: "Kopf hoch oder runter, oben",
  head_lift_impact: "Kopf hoch oder runter, beim Treffen",
  forward_bend_change: "Neigung beim Treffen gegenüber Anfang",
  hand_height_top: "Hände über den Schultern, oben",
  knee_flex_address: "Kniebeugung am Anfang",
  stance_width: "Standbreite",
  hip_sway_top: "Hüfte seitlich, oben",
  hip_sway_impact: "Hüfte seitlich, beim Treffen",
};

const de = (v: number, digits: number) =>
  v.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function formatValue(value: number, unit: SwingMetric["unit"]): string {
  switch (unit) {
    case "s":
      return `${de(value, 2)} s`;
    case "ratio":
      return `${de(value, 1)} : 1`;
    case "deg":
      return `${de(value, 0)}°`;
    case "pct_shoulder":
      return `${de(value, 0)} % der Schulterbreite`;
    case "shoulder_widths":
      return `${de(value, 1)} Schulterbreiten`;
  }
}
