# Offene Punkte (Stand 22.12.2026)

`main` steht auf d7da709. Vor dem Übernehmen eines Zwischenstands: `npm run check`, `npm run build`, `npm run e2e`.

## Kobold-Schule: Branch `wp/08-kobold-schule` (Zwischenstand, nicht fertig getestet)

1. Jedes Kind mit 0 Runden bekommt die Einführung, auch im Team-Modus.
2. Fäustlinge in VR nach Rolle färben: Werfer rot, Lasso blau, passend zum Schild.
3. Mausbild fürs Loslassen und Trefferbild klarer zeichnen.
4. Verlassen während des Schlussjubels zählt als geschafft; Übungsgeschenke sammeln sich nicht im Team-Schlitten.
5. Beim Üben kein „+100“, oben nicht „3D-Hauptmenü“, Ton beim Treffen der Zielscheibe.

## Kobolde: Branch `wp/10-kobolde` (Zwischenstand, nicht fertig getestet)

1. Kopf und Augen folgen der Kamera statt einem festen Punkt.
2. Entwischte Kobolde winken höchstens etwa 35 Grad seitlich und nicht verdeckt.
3. Gefangene Sternschnuppe zählt als Treffer; keine Zielhilfe auf winkende, fliehende und schwindelige Kobolde.
4. Der Hihi-Hinweis verdrängt keine nützlichen Hinweise; Gesichter entstehen beim Start; keine neue Funktion je Bild in `forEachSnowball`; Tests für Menü und Neustart während der Parade.

## Abschluss

- README, CLAUDE.md, ARCHITECTURE, STANDARDS und Review an den neuen Stand anpassen (Pause P/ESC/A/X, B und T nur im Entwicklungsmodus).
- `docs/ABNAHME.md`: Checkliste für Quest 3 und Kindertest.
- Dauertest über zehn Runden, danach Gesamtprüfung aller Änderungen seit d81b258.
