import { describe, expect, it } from "vitest";
import { analyzeSwing, referenceFor, type KnownView, type MetricId, type SwingAnalysis } from "@/engine";
import { synthSwing } from "@/engine/testing/synth";
import { coach, shoulderPart } from "./coach";
import { TIPS } from "./tips";

const BASE = analyzeSwing(synthSwing().track);

/** Ein Schwung mit genau diesen Messwerten; alle anderen liegen auf dem Profi-Mittelwert. */
function swing(view: KnownView, values: Partial<Record<MetricId, number>>, confidence: Partial<Record<MetricId, number>> = {}): SwingAnalysis {
  const ids: MetricId[] = [
    "tempo_ratio", "shoulder_turn_top", "hip_turn_top", "x_factor_top", "lead_arm_bend_top", "head_lift_top", "head_lift_impact",
    "hand_height_top", "forward_bend_change", "knee_flex_address", "head_sway_top", "head_sway_impact", "stance_width", "hip_sway_top",
    "hip_sway_impact",
  ];
  const metrics = ids.flatMap((id) => {
    const reference = referenceFor(id, view);
    if (!reference) return [];
    const base = { id, label: id, unit: "deg" as const, how: "", estimate: false, views: [view], reference };
    return [{ ...base, value: values[id] ?? reference.median, confidence: confidence[id] ?? 0.95 }];
  });
  const ratio = values.tempo_ratio ?? 3.4;
  return {
    ...BASE,
    metrics,
    view: { ...BASE.view, view, handedness: "left" },
    events: { frames: [0, 10, 20, 26, 30, 36, 40, 60], confidence: Array(8).fill(1) },
    tempo: { ...BASE.tempo, ratio },
    quality: { ...BASE.quality, detectedFraction: 1 },
  };
}

const ids = (a: SwingAnalysis) => coach(a).findings.map((f) => f.id);

describe("coach", () => {
  it("findet bei Profi-Mittelwerten keinen Fehler und lobt", () => {
    for (const view of ["face-on", "down-the-line"] as const) {
      const c = coach(swing(view, {}));
      expect(c.findings).toEqual([]);
      expect(c.good.length).toBeGreaterThan(2);
    }
  });

  it.each([
    ["down-the-line", "forward_bend_change", -25, "posture"],
    ["down-the-line", "head_lift_top", -40, "head_height"],
    ["down-the-line", "head_lift_impact", 30, "head_height"],
    ["down-the-line", "lead_arm_bend_top", 70, "lead_arm"],
    ["down-the-line", "tempo_ratio", 1.8, "tempo"],
    ["face-on", "head_sway_top", -70, "head_side"],
    ["face-on", "hip_sway_top", -40, "hip_sway"],
    ["face-on", "hip_sway_top", 25, "reverse_pivot"],
    ["face-on", "hip_sway_impact", -5, "hanging_back"],
    ["face-on", "stance_width", 0.8, "stance_narrow"],
    ["face-on", "stance_width", 2.1, "stance_wide"],
  ] as const)("%s: %s = %d ergibt den Tipp %s", (view, id, value, tip) => {
    const [first] = coach(swing(view, { [id]: value })).findings;
    expect(first).toMatchObject({ id: tip, clear: true });
  });

  it("nennt knappe Werte nur als Möglichkeit und stellt klare davor", () => {
    expect(coach(swing("down-the-line", { head_lift_top: -23 })).findings).toMatchObject([{ id: "head_height", clear: false }]);
    expect(ids(swing("down-the-line", { head_lift_top: -23, forward_bend_change: -17 }))).toEqual(["posture", "head_height"]);
  });

  it("nennt denselben Tipp nur einmal und lobt nicht, was es bemängelt", () => {
    const c = coach(swing("down-the-line", { head_lift_top: -40, head_lift_impact: -60 }));
    expect(c.findings.map((f) => f.id)).toEqual(["head_height"]);
    expect(c.findings[0].picture.moment).toBe("impact");
    expect(c.good.map((g) => g.title)).not.toContain("Dein Kopf");
  });

  it("blendet unglaubwürdige Drehwerte und schlecht sichtbare Punkte aus", () => {
    // Echter Fall vom Handy: Hüfte 95 Grad bei Schultern 100 Grad, Arm nur mittelgut zu sehen.
    const c = coach(swing("down-the-line", { shoulder_turn_top: 100, hip_turn_top: 95, lead_arm_bend_top: 60 }, { lead_arm_bend_top: 0.55 }));
    const shown = c.metrics.map((m) => m.id);
    for (const id of ["shoulder_turn_top", "hip_turn_top", "x_factor_top", "lead_arm_bend_top"]) expect(shown).not.toContain(id);
    expect(c.hiddenCount).toBe(4);
    expect(c.findings).toEqual([]);
  });

  it("gibt keinen Tipp, wenn das Video nicht reicht", () => {
    const base = swing("down-the-line", { forward_bend_change: -30 });
    const bad: SwingAnalysis[] = [
      { ...base, quality: { ...base.quality, detectedFraction: 0.5 } },
      { ...base, tempo: { ...base.tempo, ratio: 0.2 } },
      { ...base, tempo: { ...base.tempo, ratio: Number.NaN } },
      { ...base, view: { ...base.view, view: "unknown" } },
      swing("down-the-line", { hand_height_top: -0.9 }),
    ];
    for (const a of bad) {
      const c = coach(a);
      expect(c.unusable).toBeTruthy();
      expect(c.findings).toEqual([]);
      expect(c.good).toEqual([]);
    }
  });
});

describe("Tipps", () => {
  it("haben alle eine Übung mit Quelle", () => {
    for (const tip of Object.values(TIPS)) {
      expect(tip.drill.steps.length).toBeGreaterThan(1);
      expect(tip.drill.source.url).toMatch(/^https:\/\//);
    }
  });

  it("nennen Strecken in Worten", () => {
    expect(shoulderPart(-23)).toBe("etwa ein Viertel deiner Schulterbreite");
    expect(shoulderPart(100)).toBe("etwa eine ganze Schulterbreite");
  });
});
