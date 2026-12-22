# Projekt-Review „Operation Nordpol“ (22.12.2026)

Geprüfter Stand: `d81b258`. Maßstab: Macht es 8- bis 11-jährigen Mädchen Spaß, sieht es gut aus, und können mehrere Agenten sauber daran weiterarbeiten?

**So wurde geprüft:** gesamter Quellcode gelesen, Produktions-Build, Spiel in Chromium mit Screenshots aller Bildschirme, gezielte Messungen im laufenden Spiel und Quest-3-Sitzungen im WebXR-Emulator (`iwer`). **Nicht geprüft:** echte Quest 3 (Bildrate, Tragekomfort) und Kinder beim Spielen.

## Kurzfazit

Die Basis ist gut: stimmige Winterwelt, freche Kobolde, klare Runde mit Boss-Finale, keine Bestrafung, zwei Sprachen, saubere Ordnerstruktur, fehlerfreier Build. Vor dem Weihnachtsabend müssen aber die Veröffentlichung und fünf Fehler behoben werden, die Kinder direkt frustrieren. Danach fehlt vor allem Langzeitspaß: Einführung, Musik, Sammelziele, Überraschungen.

## A. Fehler

Belegt = im laufenden Spiel oder Emulator nachgestellt.

| Nr. | Schwere | Befund | Beleg | Ort |
|---|---|---|---|---|
| A1 | kritisch | **Veröffentlichung kaputt.** Der Workflow „Deploy Operation Nordpol“ scheiterte am 21.12. (404: Pages nicht aktiviert). Am 22.12. lief stattdessen „pages build and deployment“, also Auslieferung des Branches. Der enthält nur Quellcode; `index.html` lädt dort `/src/main.ts`, das kein Browser ausführt. | belegt (Live-Seite am 22.12. abgerufen: Skript `/src/main.ts` antwortet mit 404) | Repository-Einstellung |
| A2 | kritisch | **Werkzeuge in der falschen Hand.** Verbindet sich der linke Controller zuerst, hängt der Zuckerstangen-Werfer links, geschossen wird aber mit rechts. | belegt (Emulator); auf echter Quest abhängig von der Verbindungsreihenfolge | `XRControllers.ts:79`, `InputManager.ts:182` |
| A3 | hoch | **Mega-Geschenk verpufft.** Wer den Boss kurz vor Zeitende besiegt, hat statt 14 s nur die Restzeit zum Einsammeln (gemessen: 2 s bei Sieg nach 168 s). | belegt | `WaveDirector.ts:187-195` |
| A4 | hoch | **Speicher wächst mit jeder Runde.** 131 → 1463 → 2636 → 4015 Geometrien nach drei Runden, nichts wird freigegeben (`dispose` kommt im Code nicht vor). Beim Abwechselnd-Spielen droht Ruckeln oder Absturz. | belegt | `Goblin.ts`, `Gift.ts`, `SnowmanBoss.ts`, `Sleigh.ts` |
| A5 | hoch | **Siebtes Kind unsichtbar.** Das 3D-Menü zeigt nur sechs Profile, anlegen kann man beliebig viele, löschen gar nicht (`deletePlayer` ist nirgends angebunden). Das neue Profil ist aktiv, aber nicht zu sehen. | belegt | `MainMenuUI.ts:138` |
| A6 | hoch | **Beschädigter Spielstand legt das Spiel lahm.** Fehlt z. B. `teamProgress.contributors`, bricht der Start ab und die Seite bleibt bei „VR wird geprüft …“ stehen. Es gibt keine Fehlerseite. | belegt | `ProfileStore.ts:251`, `main.ts:702` |
| A7 | mittel | **Nach VR kein Werfer im Browser.** Beim Sitzungsende gilt `isPresenting` noch als wahr, die Werkzeuge bleiben an den unsichtbaren Controllern. | belegt (Emulator) | `Engine.ts:117` |
| A8 | mittel | **Namen tippen am PC.** A/D/W/S drehen dabei die Kamera, die Leertaste drückt zusätzlich eine Bildschirmtaste („Ada␣“ → „Adax␣“), ESC schließt die Tastatur **und** wirft auf die Startseite zurück. | belegt | `DesktopControls.ts:219`, `VRKeyboard.ts:55`, `main.ts:675` |
| A9 | mittel | **Punkte nach Rundenende.** Am PC lässt sich nach Schluss noch ein Geschenk retten; die Anzeige springt (891 → 1511), der Rekord nicht. | belegt | `StarLasso.ts:168`, `InputManager.ts:48` |
| A10 | mittel | **Mond und Sterne fast unsichtbar.** Der Nebel verschluckt sie; der Mond ist eine dunkle Scheibe (RGB 43/58/85 statt 200/201/200). | belegt | `WinterWorld.ts:169` |
| A11 | mittel | **Startseite nicht scrollbar.** Auf niedrigen Bildschirmen (z. B. 844 × 390) ist der Startknopf unerreichbar. | belegt | `style.css:42` |
| A12 | mittel | **Wohnzimmer-Modus passt nicht zum Wohnzimmer.** Kobolde laufen bei ±10 m los, also hinter der Wand; der Boss steht 8,8 m entfernt; Verstecker verstecken sich hinter unsichtbaren Schneemännern. Die Portale sind nur Deko, obwohl die README anderes versprach. | belegt (Koordinaten) | `Goblin.ts:178`, `PassthroughMode.ts` |
| A13 | niedrig | Schlägt der VR-Start fehl, erfährt das Kind nichts; ein halb gestarteter Versuch blockiert alle weiteren. | gelesen | `Engine.ts:104-137` |
| A14 | niedrig | Medaillentexte bleiben nach Sprachwechsel in der alten Sprache; „Spielerin 1“ ist auch auf Polnisch deutsch. | gelesen | `ScoreManager.ts:163`, `ProfileStore.ts:279` |

## B. Spielspaß für 8 bis 11 Jahre

**Stark:** Treffer sind lustig statt brutal. Kein Verlieren, immer eine Medaille. Schuss → Lasso → Schlitten ist ein befriedigender Dreischritt. Zielhilfe je Stufe. Brille-weitergeben und Team-Schlitten passen perfekt zu Geschwistern.

| Nr. | Lücke | Wirkung |
|---|---|---|
| B1 | **Keine Einführung.** Steuerung steht nur in der README, das Übungsmodul `PracticeTargets.ts` ist ungenutzt. | Das Lasso als zweiter Schritt ist nicht selbsterklärend. |
| B2 | **Kaum Langzeitmotivation.** Einziges Ziel ist der Highscore; `totalGiftsSaved` und `roundsPlayed` werden gezählt, aber nie gezeigt. | Nach wenigen Runden ist alles gesehen; die Schwächere verliert gegen die Ältere. |
| B3 | **Jede Runde läuft gleich ab.** | Keine Überraschung, wenig Gesprächsstoff. |
| B4 | **Keine Musik.** Es gibt nur Effekte. | Zwischen Treffern ist es still; Weihnachtsstimmung fehlt. |
| B5 | **Kobolde reagieren nicht.** Starres Gesicht, entkommene Kobolde verschwinden wortlos. | „Frech“ steht im Titel, ist aber kaum zu sehen. |
| B6 | **In VR keine Pause und kein Ausstieg** während der ~2:50-Minuten-Runde. | Problem bei Unwohlsein, Toilette, Streit. |
| B7 | **Linkshändigkeit gilt für alle** und wird nicht gespeichert. | Beim Weitergeben jedes Mal umstellen. |
| B8 | **Altersangaben an den Stufen** („8 J.“, „10 J.“). | Kränkt eine 10-Jährige, die es gemütlich mag. |

## C. Optik

**Stark:** klare Farbwelt (Nachtblau, Gold, Mint), Polarlicht, Zuckerstangen-Werfer, gut lesbare Tafeln.

- Mond und Sterne fehlen praktisch (A10), der Himmel wirkt leerer als geplant.
- Der Vordergrund ist eine große leere Schneefläche; Lichterketten, Spuren und Päckchen fehlen.
- Das getragene Geschenk verdeckt Mütze und oft das Gesicht des Kobolds, also seinen größten Charme.
- Systemschrift in Menüs und Popups wirkt nach Büroprogramm; eine runde, freundliche Schrift fehlt.
- Die Startseite spricht Technik („WebXR“, „Mixed Reality“, „HTTPS“) statt Kinder an.

## D. Technik und Architektur

- **Gut:** strenges TypeScript, keine zyklischen Ordnerabhängigkeiten, Ereignisbus, Objektpools, keine externen Dienste, keine Datenübertragung, `npm audit` ohne Funde.
- **`main.ts` (702 Zeilen)** bündelt alles in einer Funktion, `I18n.ts` (506 Zeilen) alle Texte. Jede neue Funktion ändert beide: garantierte Konflikte bei paralleler Arbeit.
- **Zeichenaufrufe:** bis 533 pro Bild am PC, 526 für beide Augen schon zu Rundenbeginn im Emulator. Ein Kobold besteht aus 28 bis 30 Einzelteilen. Auf echter Hardware messen, aber sicher zu senken.
- **Keine Tests, kein Linter, keine Prüfung vor dem Merge.** Gebaut wird erst beim Veröffentlichen.
- **Balancing-Werte** liegen verstreut in `WaveDirector`, `StarLasso`, `SnowmanBoss`, `ScoreManager`; `Config.ts` kennt nur einen Teil.
- **Toter Code:** `PracticeTargets.ts`, Auto-Spawner in `GoblinManager`, `spawnPoints`, `label`/`subtitle` in `Config.ts`, `defaultPlayerPrefix`.

## E. Dokumentation

Vorgefunden: eine gute README für Nutzer. Es fehlten Architekturbeschreibung, Projektstandards und Anleitung für Agenten. Sechs Kommentare verweisen auf „Pakete“, die nur in der Commit-Historie existieren. Mit diesem Review ergänzt: [`CLAUDE.md`](../../CLAUDE.md), [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md), [`docs/STANDARDS.md`](../STANDARDS.md).

## Weiter

Umsetzung: [Verbesserungsplan](../superpowers/plans/2026-12-22-verbesserungen.md).
