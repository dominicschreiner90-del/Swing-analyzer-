import React, { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { probeDetection } from '../analysis/engine.js';
import { PHASES } from '../analysis/metrics.js';
import { METRIC_LABELS } from '../analysis/swingscan.js';

const EV = { ADDRESS: 0, TOE_UP: 1, MID_BACKSWING: 2, TOP: 3, MID_DOWNSWING: 4, IMPACT: 5, MID_FOLLOW_THROUGH: 6, FINISH: 7 };
const SETTINGS_KEY = 'swing_analysis_settings';
function readSettings() {
  try { return { view: '', hand: '', club: 'driver', model: 'full', rate: 30, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; }
  catch { return { view: '', hand: '', club: 'driver', model: 'full', rate: 30 }; }
}

const fmt = (v, unit) => {
  if (!Number.isFinite(v)) return '–';
  const d = unit === 's' ? 2 : unit === ': 1' ? 1 : 0;
  const x = d === 0 && Math.abs(v) < 0.5 ? 0 : v;
  return `${x.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d })} ${unit}`;
};

function Src({ src }) {
  if (!src) return null;
  return <a className="underline text-purple-300" href={src.url} target="_blank" rel="noopener noreferrer">Quelle: {src.label}</a>;
}

const Select = ({ label, value, onChange, children }) => (
  <label className="block text-xs text-gray-400">
    {label}
    <select value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 block w-full rounded-lg bg-gray-800 border border-gray-700 px-2 py-2 text-base text-white">
      {children}
    </select>
  </label>
);

export default function AnalysisPanel({ open, onClose, onPickRange, trim, onClearTrim, side, hasVideo, result, onRun, videoSrc, onRecompute, onJump, show, setShow }) {
  const [s, setS] = useState(readSettings);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [proEvent, setProEvent] = useState('TOP');
  const token = useRef(null);
  const [probe, setProbe] = useState(null);
  const runProbe = async () => {
    setProbe({ busy: true });
    setProbe({ ...(await probeDetection(videoSrc, s.model)) });
  };
  const update = (k, v) => setS((prev) => {
    const next = { ...prev, [k]: v };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch { /* egal */ }
    return next;
  });

  const run = async () => {
    setError(''); token.current = { cancelled: false };
    try {
      await onRun({ view: s.view, hand: s.hand, club: s.club, model: s.model, rate: +s.rate, swingnetRate: 30 }, setProgress, token.current);
    } catch (e) {
      console.error(e); setError(e.message || String(e));
    } finally { setProgress(null); }
  };

  if (!open) return null;
  const ready = hasVideo && s.view && s.hand && !progress;
  return (
    <aside className="analysis-panel fixed inset-y-0 right-0 z-50 w-full sm:w-[420px] bg-gray-900/95 backdrop-blur border-l border-gray-800 overflow-y-auto text-sm text-gray-100" onClick={(e) => e.stopPropagation()}>
      <div className="sticky top-0 flex items-center justify-between bg-gray-900 px-4 py-3 border-b border-gray-800">
        <h2 className="text-lg font-bold">Schwung-Analyse <span className="text-xs font-normal text-gray-400">({side === 'left' ? 'linkes' : 'rechtes'} Video)</span></h2>
        <button onClick={onClose} aria-label="Schließen" className="h-10 w-10 flex items-center justify-center rounded-lg hover:bg-gray-800"><X size={20} /></button>
      </div>

      <div className="p-4 space-y-5">
        {!hasVideo && <p className="text-amber-300">Lade zuerst ein Video (Plus-Symbol in der Mitte des Bildes).</p>}
        <p className="text-xs text-gray-400">Die App sucht den Schwung im Video selbst und analysiert nur diesen Teil. Du kannst den Bereich auch selbst festlegen:</p>
        <div className="flex flex-wrap items-center gap-2">
          <button className="px-3 h-10 rounded-lg bg-gray-800" onClick={onPickRange}>Anfang/Ende wählen</button>
          {trim?.start != null && <button className="px-3 h-10 rounded-lg bg-gray-800" onClick={onClearTrim}>Bereich löschen</button>}
          <span className="text-xs text-gray-400">{trim?.start != null && trim?.end != null ? `Bereich: ${Number(trim.start).toFixed(1)}–${Number(trim.end).toFixed(1)} s` : 'Kein Bereich gesetzt'}</span>
        </div>
        <p className="text-xs text-gray-500">Dann Video an die Stelle schieben und „Anfang setzen“ bzw. „Ende setzen“ tippen.</p>
        <div className="space-y-2">
          <button disabled={!hasVideo || probe?.busy} className="px-3 h-10 rounded-lg bg-gray-800 disabled:opacity-50" onClick={runProbe}>{probe?.busy ? 'Teste …' : 'Erkennungs-Test (3 Bilder)'}</button>
          {probe && !probe.busy && (<div className="text-xs text-gray-300 space-y-1">{probe.lines.map((l, i) => <div key={i}>{l}</div>)}{probe.image && <img src={probe.image} alt="Erkannte Punkte" className="max-h-64 rounded" />}</div>)}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Kamera-Position" value={s.view} onChange={(v) => update('view', v)}>
            <option value="">Bitte wählen</option><option value="face">Von vorne</option><option value="dtl">Von hinten (Down-the-line)</option>
          </Select>
          <Select label="Schlaghand" value={s.hand} onChange={(v) => update('hand', v)}>
            <option value="">Bitte wählen</option><option value="right">Rechtshänder</option><option value="left">Linkshänder</option>
          </Select>
          <Select label="Schläger" value={s.club} onChange={(v) => update('club', v)}>
            <option value="driver">Driver</option><option value="other">Eisen / Wedge / Holz</option>
          </Select>
          <Select label="Genauigkeit" value={s.model} onChange={(v) => update('model', v)}>
            <option value="lite">Schnell</option><option value="full">Normal</option><option value="heavy">Hoch (langsamer)</option>
          </Select>
          <Select label="Bilder pro Sekunde" value={String(s.rate)} onChange={(v) => update('rate', v)}>
            <option value="30">30</option><option value="60">60</option><option value="120">120</option>
          </Select>
        </div>
        <div className="flex gap-2">
          <button disabled={!ready} onClick={run} className="flex-1 min-h-11 rounded-lg bg-purple-600 font-semibold disabled:opacity-40">Analyse starten</button>
          {progress && <button onClick={() => { token.current.cancelled = true; }} className="min-h-11 px-4 rounded-lg bg-gray-800 border border-gray-700">Abbrechen</button>}
        </div>
        {progress && (
          <div>
            <div className="h-2 rounded bg-gray-800 overflow-hidden"><div className="h-full bg-purple-500" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
            <p className="mt-1 text-gray-400">{progress.text}</p>
          </div>
        )}
        {error && <p className="text-red-400">Fehler: {error}</p>}

        {result && (
          <>
            {result.timing && (
              <p className="text-xs text-gray-400">
                Dauer: Suche {result.timing.scanS ?? '–'} s ({result.timing.scanFrames ?? 0} Bilder), Analyse {result.timing.mainS} s ({result.timing.mainFrames} Bilder, {result.timing.range}), SwingNet {result.timing.swingnetS} s. Video {result.timing.video}, {result.timing.durationS} s. Rechnen auf: {result.timing.delegate}.
              </p>
            )}
            <section>
              <h3 className="font-semibold mb-1">Anzeige</h3>
              <div className="flex flex-wrap gap-3">
                {[['skeleton', 'Skelett'], ['trail', 'Handspur'], ['reference', 'Kopf/Hüfte Start'], ['club', 'Schläger (geschätzt)']].map(([k, l]) => (
                  <label key={k} className="flex items-center gap-2 min-h-11"><input type="checkbox" checked={show[k]} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} />{l}</label>
                ))}
              </div>
            </section>

            <section>
              <h3 className="font-semibold mb-1">Schwungphasen (SwingNet)</h3>
              <p className="text-xs text-gray-400 mb-2">Als Marker P1–P10 in der Zeitleiste gesetzt. Antippen springt hin. Person in {result.found} von {result.total} Bildern erkannt.</p>
              <ul className="space-y-1">
                {PHASES.map((p) => (
                  <li key={p.key}>
                    <button onClick={() => onJump(result.sf[result.phases[p.key]].t)} className="w-full flex justify-between rounded-lg bg-gray-800 px-3 py-2 text-left hover:bg-gray-700">
                      <span>{p.name}</span>
                      <span className="text-gray-400 tabular-nums">{result.sf[result.phases[p.key]].t.toFixed(2)} s · {Math.round(result.confidence[p.key] * 100)} %</span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-gray-400 mt-1">% = Sicherheit von SwingNet. Falsch? Marker in der Zeitleiste neu setzen, dann:</p>
              <button onClick={onRecompute} className="mt-1 min-h-11 w-full rounded-lg bg-gray-800 border border-gray-700">Mit meinen Markern neu berechnen</button>
            </section>

            <section>
              <h3 className="font-semibold mb-1">Coach-Hinweise</h3>
              {result.hints.length === 0 && <p className="text-gray-400">Keine Auffälligkeiten nach den aktuellen Regeln.</p>}
              {result.hints.map((h, i) => (
                <div key={i} className={`mb-2 rounded-lg border-l-4 bg-gray-800 p-3 ${h.level === 'warn' ? 'border-orange-500' : h.level === 'ok' ? 'border-green-500' : 'border-gray-500'}`}>
                  <b className="block">{h.title}</b>{h.text}<div className="text-xs mt-1"><Src src={h.src} /></div>
                </div>
              ))}
            </section>

            <section>
              <h3 className="font-semibold mb-1">Messwerte</h3>
              <table className="w-full">
                <tbody>
                  {result.metrics.map((m) => (
                    <tr key={m.key} className="border-b border-gray-800 align-top">
                      <td className="py-2 pr-2">{m.label}{(m.note || m.src) && <div className="text-xs text-gray-400">{m.note} <Src src={m.src} /></div>}</td>
                      <td className="py-2 text-right font-semibold tabular-nums whitespace-nowrap">{fmt(m.value, m.unit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}

        {result && !result.pros && (
          <p className="text-xs text-gray-400">Kein Profi-Vergleich: Die Vergleichswerte gibt es nur für den Driver (GolfDB hat nur 23 Wedge-Schwünge, zu wenige). Die Messwerte oben gelten trotzdem für deinen Schwung, zum Beispiel zum Vergleich deiner eigenen Schwünge untereinander.</p>
        )}

        {result?.pros && (
          <section>
            <h3 className="font-semibold mb-1">Vergleich mit Profis</h3>
            <p className="text-xs text-gray-400 mb-2">Median aus {result.pros.nSwings} Driver-Schwüngen aus GolfDB, berechnet mit SwingScan (MIT). Fett = mehr als 1,5 Standardabweichungen weg (Grenze wie in SwingScan).</p>
            <label className="block text-xs text-gray-400 mb-2">Moment
              <select value={proEvent} onChange={(e) => setProEvent(e.target.value)} className="mt-1 block w-full rounded-lg bg-gray-800 border border-gray-700 px-2 py-2 text-base text-white">
                {PHASES.map((p, k) => <option key={p.key} value={Object.keys(EV)[k]}>{p.name}</option>)}
              </select>
            </label>
            <table className="w-full">
              <thead><tr className="text-xs text-gray-400"><th className="text-left">Messwert</th><th className="text-right">Du</th><th className="text-right">Profis</th></tr></thead>
              <tbody>
                {result.pros.rows.filter((r) => r.event === proEvent).map((r) => (
                  <tr key={r.metric} className={`border-b border-gray-800 ${Math.abs(r.z) >= 1.5 ? 'font-bold text-orange-300' : ''}`}>
                    <td className="py-2 pr-2">{METRIC_LABELS[r.metric]}</td>
                    <td className="py-2 text-right tabular-nums">{r.value.toFixed(r.metric === 'head_movement' ? 2 : 0)}</td>
                    <td className="py-2 text-right tabular-nums">{r.median.toFixed(r.metric === 'head_movement' ? 2 : 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-gray-400 mt-1">Winkel in Grad, aus dem 2D-Bild. Die Profi-Videos sind klein (160 Pixel), das macht die Werte ungenauer (ohne Quelle).</p>
          </section>
        )}

        <details className="rounded-lg bg-gray-800 p-3">
          <summary className="font-semibold cursor-pointer">Grenzen und Herkunft</summary>
          <ul className="list-disc pl-5 mt-2 space-y-1 text-xs text-gray-300">
            <li>Körperpunkte: MediaPipe Pose Landmarker von Google. Google nennt keine Genauigkeitswerte (<a className="underline" href="https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/index">Google</a>).</li>
            <li>Phasen: SwingNet aus GolfDB. Laut GolfDB erkennt das fertige Modell 71,5 % der Ereignisse richtig (PCE 0,715). Lizenz CC BY-NC 4.0, nur nicht-kommerziell (<a className="underline" href="https://github.com/wmcnally/golfdb">GolfDB</a>, <a className="underline" href="https://arxiv.org/abs/1903.06528v1">Paper</a>).</li>
            <li>Profi-Vergleich, 15 Coach-Regeln und Schlägerschätzung: SwingScan (MIT). Die Regeln gelten nur für Aufnahmen von vorne (<a className="underline" href="https://github.com/ckirby04/SwingScan">GitHub</a>).</li>
            <li>Player, Marker, Zeichnen, Vergleich: Swingstr (MIT) (<a className="underline" href="https://github.com/mpbozentka/Swingstr">GitHub</a>).</li>
            <li>Zentimeter sind aus der von MediaPipe geschätzten Körpergröße abgeleitet (Genauigkeit ohne Quelle).</li>
            <li>Alles läuft auf dem Gerät. Videos werden nicht hochgeladen.</li>
          </ul>
        </details>
      </div>
    </aside>
  );
}
