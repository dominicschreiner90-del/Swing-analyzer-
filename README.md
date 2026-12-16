# Swing-Analyse

Golf-Schwunganalyse im Browser, für den privaten Gebrauch. Video laden, Körper erkennen, Schwungphasen finden, mit Profis vergleichen. Alles läuft auf dem Gerät, Videos werden nicht hochgeladen.

## Was woher kommt

| Teil | Projekt | Lizenz | Was übernommen ist |
|---|---|---|---|
| Player, Zeitlupe, Bild für Bild, Zeichnen, zwei Videos vergleichen, P1–P10-Marker, Export | [Swingstr](https://github.com/mpbozentka/Swingstr) | MIT | Die ganze App als Grundgerüst. Entfernt: Desktop-App (Electron), Vercel-Statistik, Google-Login-Skript. |
| Körperpunkte | [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/web_js) | Apache-2.0 | npm-Paket `@mediapipe/tasks-vision`, Modelle full und heavy. |
| 8 Schwungphasen | [GolfDB / SwingNet](https://github.com/wmcnally/golfdb) | CC BY-NC 4.0 (nicht kommerziell) | Fertig trainiertes Modell, nach ONNX umgewandelt (`scripts/export_swingnet.py`), läuft mit `onnxruntime-web`. Vorverarbeitung wie in `test_video.py`. |
| Profi-Vergleich, 15 Coach-Regeln, Schlägerschätzung | [SwingScan](https://github.com/ckirby04/SwingScan) | MIT | Formeln und Regeln nach JavaScript übersetzt (`src/analysis/swingscan.js`, `club.js`). Profi-Werte mit SwingScan-Code aus GolfDB berechnet (`scripts/calibrate_bank.py`). |
| Tempo- und Sway-Vergleich | MyGolfSpy mit Daten von Sportsbox AI | Quelle, kein Code | Zahlen in den Hinweisen, mit Link. |

Eigene Teile (ohne Quelle, klar markiert): Phasen-Ersatzregel aus der Handbewegung, Zentimeter-Schätzung, Drehung aus der Verkürzung im Bild, einige Grenzwerte.

## Starten

```
npm install
npm run dev
```

## Bauen und Tests

```
npm run build
npm test
```

## Lizenzhinweis

Swingstr-Code: MIT, Copyright (c) 2026 Mitchell Bozentka (`LICENSE`). SwingNet-Gewichte (`public/models/swingnet.onnx`) und daraus abgeleitete Profi-Werte (`src/analysis/probank.json`) stammen aus GolfDB und stehen unter CC BY-NC 4.0: nur nicht-kommerzielle Nutzung.
