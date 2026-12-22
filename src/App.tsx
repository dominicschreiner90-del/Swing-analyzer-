import { useEffect, useRef, useState } from "react";
import type { PoseFrame } from "@/engine";
import { ResultView } from "@/components/ResultView";
import { Skeleton } from "@/components/Skeleton";
import { readRecording, resultFor, UserError, type Recording } from "@/lib/analyzeVideo";
import { preloadPose } from "@/pose/runtime";
import { openVideo, VideoDecodeError } from "@/pose/videoFile";

type View =
  | { kind: "start" }
  | { kind: "working"; video: HTMLVideoElement | null; done: number; total: number; startedAt: number; frame: PoseFrame | null }
  | { kind: "result"; recording: Recording; swing: number }
  | { kind: "error"; message: string };

function messageFor(err: unknown): string {
  if (err instanceof UserError) return err.message;
  if (err instanceof VideoDecodeError) {
    return "Der Browser konnte das Video nicht richtig lesen. Versuch es noch einmal oder mit einem anderen Video, am besten im Format MP4.";
  }
  const detail = err instanceof Error ? err.message : String(err);
  return `Das Video konnte nicht ausgewertet werden. Versuch es noch einmal oder mit einem anderen Video. (Technischer Grund: ${detail})`;
}

/** Hängt das echte Videoelement in die Seite, damit man auch in Firefox das Bild sieht. */
function VideoSlot({ video }: { video: HTMLVideoElement }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.replaceChildren(video);
  }, [video]);
  return <div ref={ref} />;
}

function timeLeft(startedAt: number, done: number, total: number): string {
  if (done < 10) return "";
  const s = ((performance.now() - startedAt) / done) * (total - done) / 1000;
  return s > 90 ? `Noch etwa ${Math.round(s / 60)} Minuten. ` : `Noch etwa ${Math.max(5, Math.ceil(s / 5) * 5)} Sekunden. `;
}

export function App() {
  const [view, setView] = useState<View>({ kind: "start" });
  const [src, setSrc] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    preloadPose();
    return () => abortRef.current?.abort();
  }, []);
  // Das Video lebt nur im Speicher dieser Seite und wird beim nächsten Laden freigegeben.
  useEffect(() => () => {
    if (src) URL.revokeObjectURL(src);
  }, [src]);

  const reset = () => {
    abortRef.current?.abort();
    setSrc(null);
    setView({ kind: "start" });
    window.scrollTo(0, 0);
  };

  const load = async (file: File) => {
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;
    const url = URL.createObjectURL(file);
    setSrc(url);
    setView({ kind: "working", video: null, done: 0, total: 0, startedAt: 0, frame: null });
    try {
      const video = await openVideo(url);
      if (abort.signal.aborted) return;
      setView({ kind: "working", video, done: 0, total: 0, startedAt: 0, frame: null });
      let startedAt = 0;
      const recording = await readRecording(
        video,
        (done, total, frame) => {
          startedAt ||= performance.now();
          if (!abort.signal.aborted) setView({ kind: "working", video, done, total, startedAt, frame });
        },
        abort.signal,
      );
      if (abort.signal.aborted) return;
      setView({ kind: "result", recording, swing: recording.best });
      window.scrollTo(0, 0);
    } catch (err) {
      if (!abort.signal.aborted) setView({ kind: "error", message: messageFor(err) });
    }
  };

  return (
    <>
      <header>Schwung-Hilfe</header>
      {view.kind === "start" && <Start onFile={(f) => void load(f)} />}
      {view.kind === "working" && <Working view={view} onCancel={reset} />}
      {view.kind === "error" && (
        <main role="alert">
          <section className="card main">
            <h1>Das hat nicht geklappt</h1>
            <p>{view.message}</p>
          </section>
          <button type="button" className="primary" onClick={reset}>
            Anderes Video wählen
          </button>
        </main>
      )}
      {view.kind === "result" && src && (
        <Result src={src} recording={view.recording} swing={view.swing} onSwing={(swing) => setView({ ...view, swing })} onAgain={reset} />
      )}
      <footer>
        <p>Dein Video bleibt auf deinem Gerät. Es wird nicht hochgeladen und nicht gespeichert.</p>
        <p>
          Messung: <a href="https://github.com/VVarrior1/motionlab">Motionlab</a> (MIT), MediaPipe (Apache 2.0), Modell und Profi-Werte aus
          GolfDB (CC BY-NC 4.0, nur nicht kommerziell).
        </p>
      </footer>
    </>
  );
}

function Start({ onFile }: { onFile: (file: File) => void }) {
  return (
    <main>
      <section className="card main">
        <h1>Was kann ich an meinem Schwung verbessern?</h1>
        <p>Lade ein Video von einem Schwung. Du bekommst eine Sache zum Üben, erklärt in einfachen Worten, und siehst, was schon gut läuft.</p>
        <label className="primary">
          Schwung laden
          <input
            type="file"
            accept="video/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFile(file);
            }}
          />
        </label>
      </section>
      <section className="card">
        <h2>So filmst du richtig</h2>
        <ul>
          <li>Stell das Handy fest hin, etwa auf Hüfthöhe.</li>
          <li>Film von vorne oder von hinten in Richtung Ziel, nicht schräg.</li>
          <li>Du bist die ganze Zeit komplett im Bild, auch mit den Händen oben.</li>
          <li>Steh vor dem Schwung kurz still. Ein Schwung pro Video reicht.</li>
        </ul>
      </section>
    </main>
  );
}

function Working({ view, onCancel }: { view: Extract<View, { kind: "working" }>; onCancel: () => void }) {
  const { video, done, total, frame, startedAt } = view;
  const w = video?.videoWidth || 3;
  const h = video?.videoHeight || 4;
  return (
    <main>
      <section className="card">
        <h1>Ich schaue mir deinen Schwung an</h1>
        {video && (
          <div className="player" style={{ aspectRatio: `${w} / ${h}`, maxWidth: `calc(50vh * ${w / h})` }}>
            <VideoSlot video={video} />
            <svg viewBox={`0 0 ${w} ${h}`} aria-hidden>
              {frame && <Skeleton frame={frame} width={w} height={h} size={h * 0.7} />}
            </svg>
          </div>
        )}
        <progress max={total || 1} value={total ? done : undefined} aria-label="Fortschritt" />
        <p role="status">{total ? `Bild ${done} von ${total}` : "Die Erkennung wird geladen"}</p>
        <p className="small">{timeLeft(startedAt, done, total)}Lass die Seite offen und den Bildschirm an.</p>
      </section>
      <button type="button" onClick={onCancel}>
        Abbrechen
      </button>
    </main>
  );
}

function Result({ src, recording, swing, onSwing, onAgain }: { src: string; recording: Recording; swing: number; onSwing: (i: number) => void; onAgain: () => void }) {
  let content;
  try {
    content = resultFor(recording, swing);
  } catch {
    return (
      <main role="alert">
        <section className="card main">
          <h1>Kein Schwung gefunden</h1>
          <p>Im Video sollte ein ganzer Schwung zu sehen sein, vom ruhigen Stehen bis zum Ende. Du solltest dabei ganz im Bild sein.</p>
        </section>
        <button type="button" className="primary" onClick={onAgain}>
          Anderes Video wählen
        </button>
      </main>
    );
  }
  return (
    <ResultView src={src} result={content} swingCount={recording.windows.length} swingIndex={swing} onSwing={onSwing} onAgain={onAgain} />
  );
}
