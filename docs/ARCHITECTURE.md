# Architektur

Reines Browserspiel ohne Server: TypeScript, Three.js, WebXR, gebaut mit Vite, ausgeliefert als statische Dateien über GitHub Pages. Beschrieben ist der heutige Stand; geplante Änderungen stehen unter „Bekannte Abweichungen“.

## Aufbau

| Ordner | Aufgabe | Darf importieren |
|---|---|---|
| `src/core` | Engine (Renderer, XR-Sitzung, Hauptschleife), Ereignisbus, Zustände, Konfiguration, gemeinsame Datentypen, Objektpool | nichts aus `src` |
| `src/i18n` | alle Texte auf Deutsch und Polnisch, ein Modul je Bereich | `core` |
| `src/audio` | synthetische Klänge, reagiert nur auf Ereignisse | `core` |
| `src/input` | Quest-Controller und Maus/Tastatur hinter einer Schnittstelle | `core` |
| `src/world` | Landschaft, Schlitten, Deko, Wohnzimmer-Modus | `core` |
| `src/gameplay` | Kobolde, Geschenke, Werfer, Lasso, Boss, Wellen, Punkte | `core`, `i18n`, `input`, `world` |
| `src/persistence` | Profile, Rekorde, Team-Schlitten im `localStorage` | `core`, `i18n`, Typen aus `gameplay` |
| `src/ui` | 3D-Tafeln auf Canvas-Basis | `core`, `i18n`, `persistence`, Typen aus `gameplay`/`input` |
| `src/features` | abgeschlossene Zusatzfunktionen: Kobold-Schule, Album, Überraschungen, Pause | alles darüber, Typen aus `app` |
| `src/app` | baut das Spiel zusammen, wechselt Bildschirme, zeigt Anzeige und Startseite | alles darüber |
| `src/main.ts` | lädt die Schrift, startet das Spiel, fängt Startfehler ab | `app` |

Die Richtung ist verbindlich: Kein Ordner unterhalb von `ui` importiert aus `ui`, `features` oder `app`, niemand aus `main.ts`. ESLint prüft das (`eslint.config.js`).

## Eine neue Funktion anschließen

1. Texte in `src/i18n/modules/<name>.ts` eintragen (`de` und `pl`). Schlüssel sind über alle Module eindeutig, gelesen wird mit `i18n.t.<schlüssel>`.
2. In `src/features/<name>/index.ts` ein `Feature` mit `init(ctx)` schreiben und in `src/features/index.ts` anmelden. `ctx` (`GameContext`) enthält alle Teile des Spiels.
3. Auf Ereignisse des `EventBus` hören, statt fremde Klassen zu ändern.

| Bedarf | Anschluss |
|---|---|
| eigene Tafel | `ctx.screens.registerPanel(panel)`, dann `show(panel)`; mit `{ blocksShots: false }` darf dabei geschossen werden |
| Tafeln schließen | `ctx.screens.hideAll()` schließt alle; `show(panel)` schließt die anderen von selbst; zurück ins Menü führt `openMainMenu()` |
| Knopf neben dem Startknopf | `ctx.menu.setSideButton('left' \| 'right', { label, onClick })` |
| vor einer Runde eingreifen | `ctx.screens.setRoundGate(gate)`; liefert `gate` `true`, startet die Runde nicht |
| Hinweis auf dem Holzschild | `ctx.hud.showHint(() => i18n.t.…)`, als Funktion, damit er der Sprache folgt |
| kurze Meldung am Bildschirm | `ctx.hud.showNotice(() => i18n.t.…)`: 6 s oben in der Browseransicht, auch über offenen Tafeln; in der Brille unsichtbar, dort den Hinweis nehmen |
| etwas pro Bild tun | `ctx.engine.addUpdatable(cb, 'gameplay' \| 'always')` |
| Spiel anhalten | `ctx.engine.setGameplayPaused(true)`; wer die Runde verlässt oder neu startet, hebt die Pause auf |
| Ergebnis einer Runde | Ereignis `round:recorded`: Ergebnis gespeichert, Ergebnistafel offen, Hinweis gesetzt |

## Laufzeit

```mermaid
flowchart LR
  Eingabe[InputManager] -->|Klick auf Tafel| Tafeln[VRPanel-Bildschirme]
  Eingabe -->|Schuss, Lasso| Spiel[Launcher und StarLasso]
  Regie[WaveDirector] --> Kobolde[GoblinManager]
  Regie --> Boss[SnowmanBoss]
  Spiel --> Bus((EventBus))
  Kobolde --> Bus
  Boss --> Bus
  Bus --> Punkte[ScoreManager]
  Bus --> Ton[AudioManager]
  Bus --> Rueck[Popups, Vibration, Hinweise]
  Punkte -->|RoundResult| Profile[(ProfileStore)]
  Profile --> Tafeln
```

**Hauptschleife:** `Engine.step(dt)` ruft pro Bild alle `addUpdatable`-Funktionen in der Reihenfolge ihrer Anmeldung auf, `dt` ist höchstens 0,05 s. In der Pause ruht die Gruppe `gameplay` samt ihrer eigenen Uhr, `always` läuft weiter. Reihenfolge in `createGame.ts`: Eingabe, Welt (`always`), Werkzeuge, Kobolde, Boss, Geschenke, Regie, Punkte, Effekte (`gameplay`), Zeiger auf Tafeln (`always`).

**Zustände:** `MENU → PLAYING → BOSS → ROUND_END → PASS_HEADSET → PLAYING`. Aus jedem Zustand führt der Weg zurück zu `MENU`. `TUTORIAL` gilt beim Üben: Werkzeuge in der Hand, aber keine Runde. Werkzeuge und Fadenkreuz am PC folgen dem Zustand von selbst. `StateMachine` prüft Übergänge nicht, sie meldet sie nur.

**Runde:** Welle 1 (50 s), Welle 2 (55 s), Boss (höchstens 65 s). Ende bei gerettetem Mega-Geschenk, 14 s nach dem Boss-Sieg oder nach Ablauf der Zeit.

## Regeln, die man dem Code nicht ansieht

- **Reihenfolge der Bus-Empfänger zählt.** `gift:saved` muss `ScoreManager` vor `WaveDirector` erreichen, sonst fehlt das Mega-Geschenk im Ergebnis. Deshalb wird `ScoreManager` in `createGame.ts` zuerst erzeugt.
- **`InputManager` fragt zuerst die Tafeln.** Ist eine 3D-Tafel sichtbar, schluckt `ScreenFlow` jeden Schuss, außer sie wurde mit `blocksShots: false` angemeldet.
- **Standardnamen folgen der Sprache.** „Spielerin 1“ wird auf Polnisch zu „Graczka 1“, erkannt allein am Namen. Ein umbenanntes Profil bleibt, wie es ist.
- **Schrift vor Tafeln.** Canvas-Text wartet nicht auf Schriften. `main.ts` lädt Baloo 2 deshalb vor dem ersten Zeichnen, höchstens 1,5 s lang.
- **Rolle statt Hand.** Code fragt nach `launcher` und `lasso`, nie nach links oder rechts. Die Controller-Nummer (0/1) sagt nichts über die Hand aus.
- **`backdropGroup` gegen `group`.** Was in `WinterWorld.backdropGroup` liegt, verschwindet im Wohnzimmer-Modus.
- **Vorderseite ist +z** bei Kobolden, Boss und Tafeln; die Spielerin steht bei (0, 0, 0) und blickt nach −z.

## Entscheidungen

| Entscheidung | Folge |
|---|---|
| Alles prozedural, keine Bild-, Modell- oder Tondateien; einzige Ausnahme ist die Schrift Baloo 2 (freie Lizenz OFL) | sofortiger Start, keine Lizenzfragen; Aussehen entsteht im Code |
| Menüs als Canvas-Textur in der 3D-Welt | dieselbe Bedienung in VR und am PC; keine HTML-Barrierefreiheit in VR |
| Speichern nur im `localStorage` | keine Kinderdaten verlassen das Gerät; Daten hängen an Browser und Adresse |
| Ein Gerät, Weitergeben statt Online-Mehrspieler | kein Server; Profilwechsel muss schnell gehen |

## Speicherformat

`operation_nordpol_save_v1` (Profile, Rekorde, Team, aktives Profil) und `operation_nordpol_lang_v1` (`de`/`pl`). Neue Felder sind optional und bekommen beim Laden einen Standardwert. Bestehende Spielstände dürfen nie verloren gehen.

## Veröffentlichung

Push auf `main` startet `.github/workflows/deploy.yml` (Build und Upload). Voraussetzung: **Settings → Pages → Source: GitHub Actions**. Mit „Deploy from a branch“ wird unbrauchbarer Quellcode ausgeliefert.

## Bekannte Abweichungen

| Abweichung | Behoben durch |
|---|---|
| Kobold-Wege ignorieren den Wohnzimmer-Modus | Plan, Aufgaben 5 und 13 |

Der [Verbesserungsplan](superpowers/plans/2026-12-22-verbesserungen.md) enthält die Details. Wer eine Abweichung behebt, streicht hier die Zeile.
