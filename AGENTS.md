# Projektregeln

Private App von Dominic: ein Golf-Anfänger lädt ein Schwungvideo und erfährt auf Deutsch, was er verbessern kann.

- **Verständlich vor vollständig.** Oben steht genau eine Sache: was auffällt, warum es stört, wie es besser geht, eine Übung. Dazu, was gut läuft. Rohe Messwerte nur eingeklappt.
- **Jede Aussage hat eine Quelle** oder ist in der App als eigene Einschätzung markiert (`source: null`, `note`). Neue Tipps in `src/coach/tips.ts` nur mit geöffneter und gelesener Quelle.
- **Lieber kein Tipp als ein falscher.** Unglaubwürdige Messwerte blendet `src/coach/trust.ts` aus.
- **Videos bleiben auf dem Gerät.** Kein Hochladen, kein Speichern, keine Videos im Repo. Die CSP in `index.html` erlaubt nur Verbindungen zur eigenen Seite (MediaPipe würde sonst Nutzungsstatistik an Google senden).
- **Videobilder nie über Canvas anzeigen.** Firefox kann sie schwärzen; `<video>` mit SVG darüber verwenden.
- Dominic spielt links. Links und rechts immer beide testen.
- `src/engine` stammt aus Motionlab. Möglichst unverändert lassen, damit Updates übernommen werden können.
- Nur privat und nicht kommerziell nutzbar (GolfDB, CC BY-NC 4.0).
- `main` geht automatisch online. Nur mit Dominics Zustimmung zusammenführen.

Prüfen: `npm run lint`, `npm test`, `npm run build`.
