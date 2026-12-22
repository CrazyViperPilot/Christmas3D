# Projektstandards

Gelten für Menschen und Agenten. Punkte mit **(neu)** werden erst mit dem [Verbesserungsplan](superpowers/plans/2026-12-22-verbesserungen.md) technisch geprüft, gelten aber ab sofort.

## Für wen wir bauen

Mädchen von 8 bis 11 Jahren, meist Geschwister mit einer gemeinsamen Quest 3, Deutsch oder Polnisch.

- **Niemand verliert.** Keine Lebenspunkte, kein „Game Over“, kein Spott. Jede Runde endet mit einer Medaille.
- **Lustig statt brutal.** Kobolde purzeln und kichern. Keine Waffenoptik, kein Blut, keine Schreckmomente.
- **Zeigen vor Lesen.** Hinweise im Spiel haben höchstens 8 Wörter. Kein Fachjargon in Kindertexten.
- **Keine Altersangaben an Schwierigkeitsstufen.**
- **Sicher in VR.** Die Kamera bewegt sich nie von selbst. Kein Flackern über 3 Hz. Wichtiges liegt zwischen 0,4 m und 2 m Höhe und vor der Spielerin.
- **Privat.** Keine Konten, Werbung, Käufe, Analyse oder Anfragen an fremde Server.

## Code

- TypeScript `strict`. Kein `any`; Ausnahme: Tests.
- Eine Klasse pro Datei, Datei heißt wie die Klasse (`PascalCase.ts`), Hilfsmodule `camelCase.ts`.
- Bezeichner und Kommentare englisch; Spieltexte, Commits und Dokumentation deutsch.
- Kommentare erklären das Warum. Keine Verweise auf Arbeitspakete oder Aufgabennummern.
- Neue Dateien bleiben unter 350 Zeilen **(neu)**.
- Ordnerabhängigkeiten nach [ARCHITECTURE.md](ARCHITECTURE.md).
- Module reden über den `EventBus`, wenn der Sender das Ergebnis nicht braucht. Neue Ereignisse zuerst in `GameEventMap` eintragen.
- Werte, die das Spielgefühl bestimmen (Tempo, Punkte, Dauer), stehen in `src/core`, nicht im Ablaufcode **(neu)**.

## Texte

- Kein sichtbarer Text außerhalb der Übersetzungen. Jeder Schlüssel existiert auf Deutsch **und** Polnisch.
- Polnisch ist oft länger: Tafeln in beiden Sprachen ansehen.
- Gespeichert werden Kennungen, nie übersetzte Texte **(neu)**.
- Schrift auf Tafeln mindestens 20 px, auf dem Holzschild mindestens 24 px (Canvas-Pixel).

## Leistung auf der Quest 3

- In `update()` keine neuen Vektoren, Arrays oder Meshes; vorhandene `tmp…`-Felder nutzen.
- Geometrien und Materialien teilen. Was dynamisch entsteht und nicht geteilt ist, wird mit `dispose()` freigegeben.
- Höchstens 4 Punktlichter, höchstens ein Licht mit Schatten.
- Budgets **(neu)**: höchstens 300 Zeichenaufrufe pro Bild am PC; nach drei Runden höchstens 30 Geometrien mehr als beim Start. Zielbildrate 72 Bilder/s, auf echter Quest gemessen.

## Tests **(neu)**

- Regeln und Speicherung: Vitest in `tests/`, ohne echten Renderer.
- Start, VR-Sitzung und Budgets: Playwright in `e2e/`, Quest über den Emulator `iwer`.
- Fehlerbehebung beginnt mit einem Test, der den Fehler zeigt.
- Vor jedem Commit: `npm run check`. Bis es das gibt: `npm run build`.

## Git

- Ein Thema pro Branch, kleine Commits. Betreff deutsch, im Präsens, sagt die Wirkung („Mega-Geschenk bleibt 14 Sekunden liegen“).
- `main` ist immer spielbar, denn jeder Push wird veröffentlicht.
- Parallele Arbeit: Nur Dateien ändern, die der eigenen Aufgabe gehören. Gemeinsame Verträge (`EventBus`, `package.json`, `src/app`) ändert nur, wem der Plan sie zuweist.

## Fertig heißt

1. Prüfungen sind grün.
2. Beide Sprachen und beide Hände ausprobiert, am PC und im Emulator.
3. Sichtbare Änderungen mit Screenshot belegt.
4. README, ARCHITECTURE und diese Datei stimmen noch.
