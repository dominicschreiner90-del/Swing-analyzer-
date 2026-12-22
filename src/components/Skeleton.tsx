import { LM, type PoseFrame } from "@/engine";

const BONES: readonly [number, number][] = [
  [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER], [LM.LEFT_HIP, LM.RIGHT_HIP],
  [LM.LEFT_SHOULDER, LM.LEFT_ELBOW], [LM.LEFT_ELBOW, LM.LEFT_WRIST],
  [LM.RIGHT_SHOULDER, LM.RIGHT_ELBOW], [LM.RIGHT_ELBOW, LM.RIGHT_WRIST],
  [LM.LEFT_SHOULDER, LM.LEFT_HIP], [LM.RIGHT_SHOULDER, LM.RIGHT_HIP],
  [LM.LEFT_HIP, LM.LEFT_KNEE], [LM.LEFT_KNEE, LM.LEFT_ANKLE], [LM.LEFT_ANKLE, LM.LEFT_FOOT_INDEX],
  [LM.RIGHT_HIP, LM.RIGHT_KNEE], [LM.RIGHT_KNEE, LM.RIGHT_ANKLE], [LM.RIGHT_ANKLE, LM.RIGHT_FOOT_INDEX],
];
const MIN_VISIBILITY = 0.3;

/** Strichfigur als SVG-Inhalt in Videopixeln. `size` ist die Bildhöhe, nach der sich die Strichstärke richtet. */
export function Skeleton({ frame, width, height, size }: { frame: PoseFrame; width: number; height: number; size: number }) {
  if (!frame.ok) return null;
  const at = (i: number) => ({ x: frame.img[i].x * width, y: frame.img[i].y * height });
  return (
    <g className="skeleton" strokeWidth={size / 160}>
      {BONES.map(([a, b]) => {
        if (Math.min(frame.img[a].v, frame.img[b].v) < MIN_VISIBILITY) return null;
        const p = at(a);
        const q = at(b);
        return <line key={`${a}-${b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} />;
      })}
      <circle cx={at(LM.NOSE).x} cy={at(LM.NOSE).y} r={size / 90} />
    </g>
  );
}
