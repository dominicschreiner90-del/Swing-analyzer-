import type { Finding } from "@/coach/coach";
import { formatValue, METRIC_LABELS } from "@/coach/metricText";
import type { Source, Sourced } from "@/coach/tips";
import type { SwingResult } from "@/lib/analyzeVideo";
import { ComparePictures } from "./ComparePictures";
import { SwingPlayer } from "./SwingPlayer";

const VIEW = { "face-on": "von vorne", "down-the-line": "von hinten", unknown: "schräg" } as const;
const HAND = { right: "Rechtshänder", left: "Linkshänder", unknown: "Schlaghand nicht erkannt" } as const;

function SourceLine({ source }: { source: Source | null }) {
  if (!source) return <p className="source">Eigene Einschätzung, ohne Quelle</p>;
  return (
    <p className="source">
      Quelle: <a href={source.url} target="_blank" rel="noreferrer">{source.label}</a>
    </p>
  );
}

function Explained({ title, content }: { title: string; content: Sourced }) {
  return (
    <>
      <h3>{title}</h3>
      <p>{content.text}</p>
      <SourceLine source={content.source} />
    </>
  );
}

function MainFinding({ finding, src, result }: { finding: Finding; src: string; result: SwingResult }) {
  const { tip } = finding;
  return (
    <>
      <section className="card main" data-tip={finding.id} data-clear={finding.clear}>
        <p className="eyebrow">{finding.clear ? "Das bringt dir gerade am meisten" : "Das könnte dein Thema sein"}</p>
        <h1>{tip.title}</h1>
        <h3>Was mir auffällt</h3>
        <p>{finding.what}</p>
        {!finding.clear && (
          <p className="small">
            Der Wert liegt nur knapp neben dem von Profis. Das kann auch an der Messung liegen. Film am besten noch zwei Schwünge und schau,
            ob wieder dasselbe kommt.
          </p>
        )}
        <ComparePictures src={src} result={result} picture={finding.picture} />
        <Explained title="Warum das stört" content={tip.why} />
        <Explained title="So ist es besser" content={tip.better} />
      </section>
      <section className="card">
        <p className="eyebrow">Deine Übung</p>
        <h2>{tip.drill.name}</h2>
        <ol>
          {tip.drill.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <SourceLine source={tip.drill.source} />
        {tip.drill.note && <p className="source">{tip.drill.note}</p>}
      </section>
    </>
  );
}

function NothingFound() {
  return (
    <section className="card main" data-tip="none">
      <h1>Kein klarer Fehler zu sehen</h1>
      <p>
        In diesem Video habe ich keinen der Anfängerfehler gefunden, die ich erkennen kann. Das heißt nicht, dass alles perfekt ist: Den
        Schläger und den Ball kann die App nicht sehen.
      </p>
      <p>Film dich beim nächsten Mal aus der anderen Richtung. Von vorne und von hinten sieht man verschiedene Dinge.</p>
    </section>
  );
}

interface Props {
  src: string;
  result: SwingResult;
  swingCount: number;
  swingIndex: number;
  onSwing: (index: number) => void;
  onAgain: () => void;
}

export function ResultView({ src, result, swingCount, swingIndex, onSwing, onAgain }: Props) {
  const { analysis, coaching } = result;
  const { view, events } = analysis;
  const [first, ...rest] = coaching.findings;
  return (
    <main data-result data-view={view.view} data-hand={view.handedness} data-events={events.frames.join(",")}>
      {swingCount > 1 && (
        <section className="card">
          <p>In dem Video sind {swingCount} Schwünge. Welchen willst du sehen?</p>
          <div className="buttons">
            {Array.from({ length: swingCount }, (_, i) => (
              <button key={i} type="button" aria-pressed={i === swingIndex} onClick={() => onSwing(i)}>
                Schwung {i + 1}
              </button>
            ))}
          </div>
        </section>
      )}

      {coaching.unusable ? (
        <section className="card main" data-tip="unusable">
          <h1>Mit diesem Video geht es leider nicht</h1>
          <p>{coaching.unusable}</p>
          <p>Lieber kein Tipp als ein falscher.</p>
        </section>
      ) : first ? (
        <MainFinding finding={first} src={src} result={result} />
      ) : (
        <NothingFound />
      )}

      {coaching.good.length > 0 && (
        <section className="card good">
          <h2>Das läuft gut</h2>
          <ul>
            {coaching.good.map((g) => (
              <li key={g.title}>
                <strong>{g.title}:</strong> {g.text}
              </li>
            ))}
          </ul>
          <p className="source">Verglichen mit Profi-Werten aus GolfDB. Warum es dir hilft, ist meine Einschätzung, ohne Quelle.</p>
        </section>
      )}

      {rest.length > 0 && (
        <section className="card">
          <h2>Das kannst du später verbessern</h2>
          <p className="small">Immer nur eine Sache auf einmal. Fang mit der Übung oben an.</p>
          {rest.map((f) => (
            <details key={f.id} data-later={f.id}>
              <summary>{f.tip.title}</summary>
              <p>{f.what}</p>
              <p>{f.tip.why.text}</p>
              <SourceLine source={f.tip.why.source} />
            </details>
          ))}
        </section>
      )}

      <section className="card">
        <h2>Dein Schwung in Zeitlupe</h2>
        <SwingPlayer key={swingIndex} src={src} result={result} />
      </section>

      <section className="card">
        <details>
          <summary>Alle Messwerte (nur für Neugierige)</summary>
          <p className="small">
            Erkannt: {VIEW[view.view]} gefilmt, {HAND[view.handedness]}. Bei Profis liegen 8 von 10 Schwüngen im genannten Bereich, alle
            Schläger gemischt.
          </p>
          <table>
            <tbody>
              {coaching.metrics.map((m) => (
                <tr key={m.id} data-metric={m.id} data-value={m.value}>
                  <th scope="row">{METRIC_LABELS[m.id]}</th>
                  <td>
                    {formatValue(m.value, m.unit)}
                    {m.reference && (
                      <span className="small">
                        Profis: {formatValue(m.reference.p10, m.unit)} bis {formatValue(m.reference.p90, m.unit)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {coaching.hiddenCount > 0 && (
            <p className="small">{coaching.hiddenCount} Werte sind ausgeblendet, weil sie in diesem Video nicht glaubwürdig messbar sind.</p>
          )}
          <p className="source">
            Profi-Werte: <a href="https://github.com/wmcnally/golfdb" target="_blank" rel="noreferrer">GolfDB</a>, berechnet von{" "}
            <a href="https://github.com/VVarrior1/motionlab" target="_blank" rel="noreferrer">Motionlab</a>.
          </p>
        </details>
      </section>

      <p className="small">
        Ein Schwung ist nur ein Hinweis. Wenn bei mehreren Schwüngen dasselbe herauskommt, ist es wahrscheinlich wirklich dein Thema. Welche
        Sache oben steht, entscheidet der größte Abstand zu den Profi-Werten. Das ist meine eigene Regel.
      </p>
      <button type="button" className="primary" onClick={onAgain}>
        Nächsten Schwung laden
      </button>
    </main>
  );
}
