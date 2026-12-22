# Architektur

Reines Browserspiel ohne Server: TypeScript, Three.js, WebXR, gebaut mit Vite, ausgeliefert als statische Dateien über GitHub Pages. Beschrieben ist der heutige Stand; geplante Änderungen stehen unter „Bekannte Abweichungen“.

## Aufbau

| Ordner | Aufgabe | Darf importieren |
|---|---|---|
| `src/core` | Engine (Renderer, XR-Sitzung, Hauptschleife), Ereignisbus, Zustände, Konfiguration, Texte, Objektpool | nichts aus `src` |
| `src/audio` | synthetische Klänge, reagiert nur auf Ereignisse | `core` |
| `src/input` | Quest-Controller und Maus/Tastatur hinter einer Schnittstelle | `core` |
| `src/world` | Landschaft, Schlitten, Deko, Wohnzimmer-Modus | `core` |
| `src/gameplay` | Kobolde, Geschenke, Werfer, Lasso, Boss, Wellen, Punkte | `core`, `input`, `world` |
| `src/persistence` | Profile, Rekorde, Team-Schlitten im `localStorage` | `core`, Typen aus `gameplay` |
| `src/ui` | 3D-Tafeln auf Canvas-Basis | `core`, `persistence`, Typen aus `gameplay`/`input` |
| `src/main.ts` | verdrahtet alles, steuert Bildschirmwechsel | alles |

Die Richtung ist verbindlich: Kein Ordner importiert aus `ui` oder `main.ts`.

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

**Hauptschleife:** `Engine.start()` ruft pro Bild alle `addUpdatable`-Funktionen mit `dt` (höchstens 0,05 s) auf. Reihenfolge in `main.ts`: Eingabe, Welt, Werkzeuge, Kobolde, Boss, Geschenke, Regie, Punkte, Effekte.

**Zustände:** `MENU → PLAYING → BOSS → ROUND_END → PASS_HEADSET → PLAYING`. Aus jedem Zustand führt der Weg zurück zu `MENU`. `StateMachine` prüft Übergänge nicht, sie meldet sie nur.

**Runde:** Welle 1 (50 s), Welle 2 (55 s), Boss (höchstens 65 s). Ende bei gerettetem Mega-Geschenk, 14 s nach dem Boss-Sieg oder nach Ablauf der Zeit.

## Regeln, die man dem Code nicht ansieht

- **Reihenfolge der Bus-Empfänger zählt.** `gift:saved` muss `ScoreManager` vor `WaveDirector` erreichen, sonst fehlt das Mega-Geschenk im Ergebnis. Deshalb wird `ScoreManager` in `main.ts` zuerst erzeugt.
- **`InputManager` fragt zuerst die Tafeln.** Ist eine 3D-Tafel sichtbar, schluckt der `UIClickInterceptor` jeden Schuss.
- **Rolle statt Hand.** Code fragt nach `launcher` und `lasso`, nie nach links oder rechts. Die Controller-Nummer (0/1) sagt nichts über die Hand aus.
- **`backdropGroup` gegen `group`.** Was in `WinterWorld.backdropGroup` liegt, verschwindet im Wohnzimmer-Modus.
- **Vorderseite ist +z** bei Kobolden, Boss und Tafeln; die Spielerin steht bei (0, 0, 0) und blickt nach −z.

## Entscheidungen

| Entscheidung | Folge |
|---|---|
| Alles prozedural, keine Bild-, Modell- oder Tondateien | sofortiger Start, keine Lizenzfragen; Aussehen entsteht im Code |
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
| `main.ts` und `I18n.ts` sind Sammelstellen | Plan, Aufgabe 7 |
| `ScoreManager` erzeugt übersetzte Medaillentexte | Plan, Aufgabe 7 |
| Keine Freigabe von GPU-Speicher | Plan, Aufgabe 5 |
| Kobold-Wege ignorieren den Wohnzimmer-Modus | Plan, Aufgaben 5 und 13 |

Der [Verbesserungsplan](superpowers/plans/2026-12-22-verbesserungen.md) enthält die Details. Wer eine Abweichung behebt, streicht hier die Zeile.
