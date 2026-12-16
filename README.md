# Swing-Analyse

Golf-Schwunganalyse im Browser. Video hochladen, Körperpunkte erkennen, Schwung auswerten. Alles läuft auf dem Gerät, ohne Server.

## Was die erste Version kann

- Video vom Handy laden (von vorne oder von hinten gefilmt).
- Körperpunkte mit MediaPipe Pose Landmarker erkennen ([Google](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/web_js)).
- Skelett, Handspur und Referenzlinien (Kopf, Hüfte bei der Ansprache) über das Video legen.
- Zeitlupe und Bild für Bild.
- 8 Schwungphasen finden (nach den 8 Momenten aus [GolfDB](https://arxiv.org/abs/1903.06528v1); Erkennung über eigene Regel, ohne Quelle). Phasen von Hand korrigierbar.
- Messwerte: Tempo, Schulter- und Hüftdrehung, X-Faktor, Lead-Arm, Knie, Becken- und Kopfbewegung, Vorbeuge.
- Coach-Hinweise mit Quellenangabe. Eigene Schwellen sind als "ohne Quelle" markiert.

## Starten

Die Seite braucht einen Webserver (ES-Module laden nicht über `file://`).

```
python3 -m http.server 8000
```

Dann `http://localhost:8000` öffnen.

## Test

```
node test/phases.test.mjs
```

## Bausteine und Lizenzen

- `vendor/`: `@mediapipe/tasks-vision` 1.4.0 von npm, Apache-2.0 (`vendor/LICENSE-mediapipe`).
- `models/`: Pose-Landmarker-Modelle (full, heavy, float16) von Google, siehe [Model Card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf).
- Formeln für Gelenkwinkel angelehnt an [SwingScan](https://github.com/ckirby04/SwingScan) (MIT).

## Quellen der Coach-Regeln

- Tempo der Tour-Spieler: [MyGolfSpy, Daten Sportsbox AI](https://mygolfspy.com/news-opinion/the-ideal-tempo-is-3-to-1-myth-or-fact-heres-what-tour-players-do/)
- Beckenbewegung (Sway): [MyGolfSpy, Daten Sportsbox AI](https://mygolfspy.com/news-opinion/dont-sway-off-the-ball-myth-or-fact-heres-what-tour-players-do/)
- Schulter- und Hüftdrehung: [GOLF.com, Nick Clearwater](https://golf.com/instruction/numbers-golfers-backswing-checkpoints/)
- Early Extension: [TPI](https://www.mytpi.com/articles/swing/early-extension-swing-characteristic)
