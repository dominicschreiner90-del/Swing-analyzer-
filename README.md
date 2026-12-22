# Schwung-Hilfe

Golfschwung-Hilfe für Anfänger im Browser. Video laden, und die App zeigt auf Deutsch eine Sache zum Verbessern: was auffällt, warum es stört, wie es besser geht und eine Übung mit Quelle. Dazu, was schon gut läuft. Das Video bleibt auf dem Gerät.

## Was woher kommt

| Teil | Projekt | Lizenz |
|---|---|---|
| Messung (`src/engine`, `src/pose`, `src/lib/frameRate.ts`) | [Motionlab](https://github.com/VVarrior1/motionlab) | MIT, siehe `LICENSE` |
| Körperpunkte (`public/mediapipe`, `public/models`) | [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/web_js) | Apache 2.0 |
| Schwungphasen-Modell und Profi-Bereiche | von Motionlab aus [GolfDB](https://github.com/wmcnally/golfdb) berechnet | CC BY-NC 4.0, nicht kommerziell |
| Erklärungen und Übungen (`src/coach/tips.ts`) | Golflehrer, in der App bei jedem Tipp verlinkt | sinngemäß übertragen |

Eigene Teile ohne Quelle: Auswahl des wichtigsten Tipps und Messungenauigkeit (`src/coach/coach.ts`), Grenzen für glaubwürdige Werte (`src/coach/trust.ts`).

## Grenzen

- Schläger und Ball werden nicht erkannt, nur der Körper.
- Kurze Schläge wie Chips werden nicht beurteilt.
- Die Profi-Bereiche mischen alle Schläger.
- Ein Schwung ist ein Hinweis, keine Diagnose.

## Starten und prüfen

```
npm install
npm run dev
npm run lint && npm test && npm run build
```

`main` geht über GitHub Actions automatisch auf GitHub Pages online.
