/** Von der Videodatei zum fertigen Ergebnis. Alles läuft im Browser, nichts wird gespeichert. */
import { analyzeSwing, findSwingWindows, sliceTrack, type PoseFrame, type PoseTrack, type SwingAnalysis, type SwingWindow } from "@/engine";
import { coach, type Coaching } from "@/coach/coach";
import { createPoseRuntime } from "@/pose/runtime";
import { extractPoseTrack } from "@/pose/videoFile";

/** Längere Videos werden zuerst nach Schwüngen durchsucht. */
const LONG_CLIP_S = 12;

export class UserError extends Error {}

/** Die Körperpunkte des ganzen Videos und die darin gefundenen Schwünge. */
export interface Recording {
  track: PoseTrack;
  /** Leer: das ganze Video ist ein Schwung. */
  windows: SwingWindow[];
  /** Index des schnellsten Schwungs. */
  best: number;
}

export interface SwingResult {
  analysis: SwingAnalysis;
  coaching: Coaching;
  /** Erstes Bild des Schwungs im Video. */
  offset: number;
}

export async function readRecording(
  video: HTMLVideoElement,
  onFrame: (done: number, total: number, frame: PoseFrame) => void,
  signal: AbortSignal,
): Promise<Recording> {
  const runtime = await createPoseRuntime();
  let track: PoseTrack;
  try {
    signal.throwIfAborted();
    ({ track } = await extractPoseTrack(video, runtime, { onFrame: (k, n, f) => onFrame(k + 1, n, f), signal }));
  } finally {
    runtime.close();
  }
  if (!track.frames.some((f) => f.ok)) {
    throw new UserError(
      "Ich habe in dem Video niemanden erkannt. Du solltest ganz im Bild und gut beleuchtet sein. Falls du Firefox benutzt, versuch es bitte mit Chrome: Der Datenschutz in Firefox kann die Bilder schwärzen.",
    );
  }
  if (track.frames.length / track.fps <= LONG_CLIP_S) return { track, windows: [], best: 0 };
  const windows = findSwingWindows(track);
  if (windows.length === 0) {
    throw new UserError("Ich habe in dem langen Video keinen Schwung gefunden. Schneide es bitte auf einen Schwung zu und versuch es noch einmal.");
  }
  const best = windows.reduce((b, w, i) => (w.peakSpeed > windows[b].peakSpeed ? i : b), 0);
  return { track, windows, best };
}

export function resultFor(rec: Recording, index: number): SwingResult {
  const w = rec.windows[index];
  const analysis = analyzeSwing(w ? sliceTrack(rec.track, w.start, w.end) : rec.track);
  return { analysis, coaching: coach(analysis), offset: w ? w.start : 0 };
}
