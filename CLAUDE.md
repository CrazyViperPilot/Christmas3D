# Operation Nordpol

WebXR-Weihnachtsspiel (Three.js, TypeScript, Vite) für die Meta Quest 3, für Mädchen von 8 bis 11 Jahren, Deutsch und Polnisch.

## Zuerst lesen

- `docs/ARCHITECTURE.md`: Aufbau, erlaubte Abhängigkeiten, versteckte Regeln
- `docs/STANDARDS.md`: verbindliche Regeln für Code, Texte, Leistung, Kindgerechtigkeit
- `docs/superpowers/plans/2026-12-22-verbesserungen.md`: laufender Plan mit Dateizuständigkeiten

## Befehle

```bash
npm ci
npm run dev        # http://localhost:5173
npm run build      # Typprüfung und Produktions-Build
npm run check      # Typprüfung, Lint und Unit-Tests: vor jedem Commit
npm run e2e        # Browsertests (Playwright, startet den Server selbst; Port über E2E_PORT)
```

Am PC: Linksklick wirft, Rechtsklick oder `E` ist das Lasso, `B` springt zum Boss, `T` startet den Glitzer-Turbo.

## Das Wichtigste

- Sichtbare Texte nur über `i18n`, immer Deutsch und Polnisch.
- Nach `launcher`/`lasso` fragen, nie nach links/rechts oder Controller-Nummer.
- In `update()` nichts neu erzeugen; dynamische Geometrien freigeben.
- Spielstände (`operation_nordpol_save_v1`) müssen lesbar bleiben.
- Push auf `main` veröffentlicht sofort.
