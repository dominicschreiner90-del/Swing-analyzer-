import { useEffect, useRef, useState } from "react";
import type { SwingResult } from "@/lib/analyzeVideo";
import { frameAt, seekFrame } from "@/pose/videoFile";
import { Skeleton } from "./Skeleton";

/** Der Schwung in Zeitlupe mit Strichfigur, und Knöpfe zu den wichtigen Momenten. */
export function SwingPlayer({ src, result }: { src: string; result: SwingResult }) {
  const { track, events } = result.analysis;
  const { offset } = result;
  const last = track.frames.length - 1;
  const [address, , , top, , impact, , finish] = events.frames;
  const ref = useRef<HTMLVideoElement>(null);
  const [frame, setFrame] = useState(address);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video || playing) return;
    const show = () => void seekFrame(video, offset + frame, track.fps).catch(() => undefined);
    if (video.readyState >= 2) show();
    else video.addEventListener("loadeddata", show, { once: true });
    return () => video.removeEventListener("loadeddata", show);
  }, [frame, playing, offset, track.fps]);

  useEffect(() => {
    const video = ref.current;
    if (!video || !playing) return;
    let handle = 0;
    const tick = () => {
      const i = Math.max(0, frameAt(video.currentTime, track.fps) - offset);
      setFrame(Math.min(i, last));
      if (i >= last || video.ended) setPlaying(false);
      else handle = requestAnimationFrame(tick);
    };
    video.playbackRate = 0.25;
    video.play().then(() => (handle = requestAnimationFrame(tick)), () => setPlaying(false));
    return () => {
      cancelAnimationFrame(handle);
      video.pause();
    };
  }, [playing, last, offset, track.fps]);

  const go = (i: number) => {
    setPlaying(false);
    setFrame(i);
  };
  const moments: [string, number][] = [["Anfang", address], ["Oben", top], ["Treffen", impact], ["Ende", finish]];

  return (
    <div>
      <div className="player" style={{ aspectRatio: `${track.width} / ${track.height}`, maxWidth: `calc(65vh * ${track.width / track.height})` }}>
        <video ref={ref} src={src} muted playsInline preload="auto" />
        <svg viewBox={`0 0 ${track.width} ${track.height}`} aria-hidden>
          <Skeleton frame={track.frames[frame]} width={track.width} height={track.height} size={track.height * 0.7} />
        </svg>
      </div>
      <input type="range" min={0} max={last} value={frame} onChange={(e) => go(Number(e.target.value))} aria-label="Stelle im Schwung" />
      <div className="buttons">
        <button
          type="button"
          onClick={() => {
            if (!playing && frame >= last) setFrame(address);
            setPlaying(!playing);
          }}
        >
          {playing ? "Pause" : "Zeitlupe"}
        </button>
        {moments.map(([label, i]) => (
          <button key={label} type="button" aria-pressed={frame === i} onClick={() => go(i)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
