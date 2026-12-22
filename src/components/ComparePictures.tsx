import { useEffect, useRef } from "react";
import { hipMidPixels, LM, shoulderMidPixels, type PoseFrame } from "@/engine";
import type { Guide, Picture } from "@/coach/coach";
import type { SwingResult } from "@/lib/analyzeVideo";
import { seekFrame } from "@/pose/videoFile";
import { Skeleton } from "./Skeleton";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Ausschnitt im Format 3:4 um die Person in allen gezeigten Bildern, damit man sie auf dem Handy erkennt. */
function cropAround(frames: PoseFrame[], width: number, height: number): Box {
  const pts = frames.flatMap((f) => f.img.map((l) => ({ x: l.x * width, y: l.y * height })));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const h = Math.max((y1 - y0) * 1.3, ((x1 - x0) * 1.3 * 4) / 3);
  const w = (h * 3) / 4;
  // Nicht über den Bildrand hinaus, solange der Ausschnitt ins Video passt.
  const place = (centre: number, size: number, max: number) =>
    size >= max ? (max - size) / 2 : Math.min(Math.max(centre - size / 2, 0), max - size);
  return { x: place((x0 + x1) / 2, w, width), y: place((y0 + y1) / 2, h, height), w, h };
}

const HEAD: readonly number[] = [LM.NOSE, LM.LEFT_EYE, LM.RIGHT_EYE, LM.LEFT_EAR, LM.RIGHT_EAR];

function headCentre(f: PoseFrame, width: number, height: number) {
  const mean = (get: (i: number) => number) => HEAD.reduce((s, i) => s + get(i), 0) / HEAD.length;
  return { x: mean((i) => f.img[i].x) * width, y: mean((i) => f.img[i].y) * height };
}

const CAPTION: Record<Guide, string | null> = {
  "head-height": "Die Linie zeigt, wie hoch dein Kopf am Anfang war.",
  "head-side": "Die Linie zeigt, wo dein Kopf am Anfang war.",
  "hip-side": "Die Linie zeigt, wo deine Hüfte am Anfang war.",
  trunk: "Die Linie zeigt, wie weit dein Oberkörper am Anfang nach vorne geneigt war.",
  feet: null,
  arm: null,
  none: null,
};

function GuideLine({ guide, start, now, box, width, height }: { guide: Guide; start: PoseFrame; now: PoseFrame; box: Box; width: number; height: number }) {
  const line = { className: "guide", strokeWidth: box.h / 130, strokeDasharray: `${box.h / 45} ${box.h / 70}` };
  if (guide === "head-height") {
    const { y } = headCentre(start, width, height);
    return <line {...line} x1={box.x} x2={box.x + box.w} y1={y} y2={y} />;
  }
  if (guide === "head-side" || guide === "hip-side") {
    const { x } = guide === "head-side" ? headCentre(start, width, height) : hipMidPixels(start, width, height);
    return <line {...line} x1={x} x2={x} y1={box.y} y2={box.y + box.h} />;
  }
  if (guide === "trunk") {
    // Die Neigung vom Anfang, an die Hüfte im jeweiligen Bild gelegt.
    const hip = hipMidPixels(start, width, height);
    const shoulder = shoulderMidPixels(start, width, height);
    const from = hipMidPixels(now, width, height);
    return <line {...line} x1={from.x} y1={from.y} x2={from.x + (shoulder.x - hip.x) * 1.4} y2={from.y + (shoulder.y - hip.y) * 1.4} />;
  }
  return null;
}

/** Ein Standbild. Das echte Video liegt unter der Zeichnung: Firefox kann Videobilder in Canvas schwärzen. */
function Still({ src, videoFrame, fps, box, width, height, label, children }: {
  src: string; videoFrame: number; fps: number; box: Box; width: number; height: number; label: string; children: React.ReactNode;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const show = () => void seekFrame(video, videoFrame, fps).catch(() => undefined);
    if (video.readyState >= 2) show();
    else video.addEventListener("loadeddata", show, { once: true });
    return () => video.removeEventListener("loadeddata", show);
  }, [src, videoFrame, fps]);
  return (
    <figure>
      <div className="still">
        <video
          ref={ref}
          src={src}
          muted
          playsInline
          preload="auto"
          style={{
            width: `${(100 * width) / box.w}%`,
            height: `${(100 * height) / box.h}%`,
            left: `${(-100 * box.x) / box.w}%`,
            top: `${(-100 * box.y) / box.h}%`,
          }}
        />
        <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} aria-hidden>
          {children}
        </svg>
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

/** Der Anfang und der Moment, um den es geht, nebeneinander. */
export function ComparePictures({ src, result, picture }: { src: string; result: SwingResult; picture: Picture }) {
  const { track, events } = result.analysis;
  const { width, height, fps } = track;
  const [address, , , top, , impact] = events.frames;
  const second = picture.moment === "top" ? top : impact;
  const frames = [address, second].map((i) => track.frames[i]);
  const box = cropAround(frames.filter((f) => f.ok), width, height);
  const labels = ["Am Anfang", picture.moment === "top" ? "Am höchsten Punkt" : "Beim Treffen"];
  return (
    <div>
      <div className="compare">
        {[address, second].map((index, i) => (
          <Still key={labels[i]} src={src} videoFrame={result.offset + index} fps={fps} box={box} width={width} height={height} label={labels[i]}>
            <Skeleton frame={frames[i]} width={width} height={height} size={box.h} />
            <GuideLine guide={picture.guide} start={frames[0]} now={frames[i]} box={box} width={width} height={height} />
          </Still>
        ))}
      </div>
      {CAPTION[picture.guide] && <p className="small">{CAPTION[picture.guide]}</p>}
    </div>
  );
}
