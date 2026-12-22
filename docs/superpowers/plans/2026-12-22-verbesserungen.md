# Verbesserungsplan „Operation Nordpol“

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Das Spiel läuft fehlerfrei auf der Quest 3 und macht 8- bis 11-jährigen Mädchen über viele Runden Spaß.

**Architecture:** Erst Prüfgerüst, dann fünf Fehlerpakete parallel auf dem heutigen Aufbau. Danach zerlegt ein Agent die beiden Sammelstellen `main.ts` und `I18n.ts` in feste Steckplätze, damit sieben Funktionspakete parallel entstehen können, ohne dieselben Dateien zu ändern.

**Tech Stack:** TypeScript 5.8, Three.js 0.174, WebXR, Vite 6, neu: Vitest, happy-dom, Playwright, iwer, ESLint, `@fontsource/baloo-2`.

**Spec:** [Projekt-Review](../../reviews/2026-12-22-projekt-review.md) (Befunde A1–A14, B1–B8), [Architektur](../../ARCHITECTURE.md), [Standards](../../STANDARDS.md)

## Global Constraints

- Alle Regeln aus `docs/STANDARDS.md` gelten für jede Aufgabe, besonders: jeder Text Deutsch und Polnisch, Hinweise höchstens 8 Wörter, niemand verliert, keine Anfragen an fremde Server.
- `operation_nordpol_save_v1` bleibt lesbar; neue Felder sind optional mit Standardwert.
- Keine neuen Laufzeit-Abhängigkeiten außer `@fontsource/baloo-2`.
- Budgets: höchstens 300 Zeichenaufrufe pro Bild am PC, höchstens 30 zusätzliche Geometrien nach drei Runden.
- Jeder Agent ändert nur Dateien aus seiner Zeile der Zuständigkeitstabelle. Braucht er mehr, meldet er es dem Koordinator, statt es zu ändern.
- `main` bleibt immer spielbar.

## Review Focus

1. **Controller verbinden sich in beliebiger Reihenfolge oder erst nach dem Start:** Werfer und Lasso sitzen in der richtigen Hand. → Aufgabe 2
2. **Die Brille wird mitten in der Runde abgesetzt:** Das Spiel hält an und wartet. → Aufgabe 11
3. **Alter oder beschädigter Spielstand:** Namen und Rekorde bleiben, fehlende Teile werden ergänzt. → Aufgabe 4
4. **Sprachwechsel auf jedem Bildschirm:** Danach ist kein Wort der anderen Sprache mehr zu sehen. → Aufgabe 7
5. **Zehn Runden hintereinander ohne Neuladen:** Es bleibt flüssig. → Aufgabe 5

## Ablauf

```mermaid
flowchart LR
  P[0 Pages einstellen] --> R1
  A1[1 Prüfgerüst] --> A2[2 Hände und Eingabe] & A3[3 Rundenende] & A4[4 Profile] & A5[5 Speicher] & A6[6 Himmel und Startseite]
  A2 & A3 & A4 & A5 & A6 --> R1{{Weihnachtsversion}}
  R1 --> A7[7 Steckplätze]
  A7 --> A8[8 Kobold-Schule] & A9[9 Stickeralbum] & A10[10 Freche Kobolde] & A11[11 Pause] & A12[12 Musik] & A13[13 Wohnzimmer] & A14[14 Winterzauber]
  A8 & A9 & A10 & A11 & A12 & A13 & A14 --> A15[15 Abnahme]
```

| Welle | Aufgaben | Agenten gleichzeitig |
|---|---|---|
| 0 | 0, 1 | 1 |
| 1 | 2, 3, 4, 5, 6 | 5 |
| 2 | 7 | 1 |
| 3 | 8, 9, 10, 11, 12, 13, 14 | 7 (bei weniger: Reihenfolge 8, 11, 12, 9, 10, 14, 13) |
| 4 | 15 | 1 |

**Weihnachtsversion:** Nach Welle 1 wird nach `main` übernommen. Die riskantere Zerlegung in Welle 2 beginnt erst danach.

### Zuständigkeiten

Neue Tests liegen in `tests/<aufgabe>.test.ts` und gehören der jeweiligen Aufgabe.

| Aufgabe | Darf ändern |
|---|---|
| 1 | `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `eslint.config.js`, `.github/`, `tests/setup.ts`, `tests/helpers/`, `e2e/smoke.spec.ts`, `src/main.ts` (nur Testhaken), `CLAUDE.md` |
| 2 | `src/input/`, `src/core/Engine.ts`, `src/ui/VRKeyboard.ts`, `src/main.ts`, `e2e/xr.spec.ts` |
| 3 | `src/gameplay/WaveDirector.ts`, `StarLasso.ts`, `ScoreManager.ts` |
| 4 | `src/persistence/`, `src/ui/MainMenuUI.ts`, `src/core/I18n.ts`, `src/core/Config.ts` |
| 5 | `src/gameplay/Goblin*.ts`, `goblin*.ts`, `Gift.ts`, `SnowmanBoss.ts`, `PlayLayout.ts`, `meshCache.ts`, `src/world/Sleigh.ts`, `e2e/budget.spec.ts` |
| 6 | `src/world/WinterWorld.ts`, `src/style.css`, `index.html`, `e2e/landing.spec.ts` |
| 7 | alles unter `src/`, `docs/ARCHITECTURE.md` |
| 8 | `src/features/tutorial/`, `src/i18n/modules/tutorial.ts`, `src/gameplay/PracticeTargets.ts` |
| 9 | `src/features/album/`, `src/i18n/modules/album.ts`, `src/persistence/` |
| 10 | `src/features/surprises/`, `src/i18n/modules/surprises.ts`, `src/gameplay/Goblin.ts`, `GoblinManager.ts`, `goblinVisual.ts` |
| 11 | `src/features/pause/`, `src/i18n/modules/pause.ts`, `src/app/shortcuts.ts`, `src/app/hud.ts`, `src/input/XRControllers.ts`, `src/ui/VRPanel.ts`, `e2e/pause.spec.ts` |
| 12 | `src/audio/` |
| 13 | `src/world/PassthroughMode.ts`, `src/world/Sleigh.ts`, `src/gameplay/PlayLayout.ts`, `goblinPaths.ts`, `SnowmanBoss.ts` |
| 14 | `src/world/WinterWorld.ts`, `src/world/Props.ts` |
| 15 | `README.md`, `docs/`, `CLAUDE.md`, Konfliktlösungen |

### Regeln für parallele Agenten

- Ein Branch und ein Worktree je Aufgabe: `git worktree add ../c3d-t2 -b wp/02-eingabe`.
- Start immer vom zusammengeführten Stand der vorigen Welle.
- Der Koordinator führt nacheinander zusammen und lässt nach jedem Zusammenführen `npm run check && npm run e2e` laufen.
- Eigene Ports: `npm run dev -- --port 52NN` und `E2E_PORT=53NN npm run e2e` (NN = Aufgabennummer).

---

## Welle 0

### Task 0: Veröffentlichung reparieren (nur Repository-Inhaber)

- [ ] **Step 1:** GitHub → Settings → Pages → „Build and deployment“ → Source auf **GitHub Actions** stellen (Befund A1).
- [ ] **Step 2:** Actions → „Deploy Operation Nordpol to GitHub Pages“ → „Run workflow“ auf `main`. Erwartet: Jobs `build` und `deploy` grün.
- [ ] **Step 3:** Spieladresse im Quest-Browser öffnen. Erwartet: Knopf „In VR starten“ ist anklickbar.

### Task 1: Prüfgerüst und Prüfung vor dem Merge

**Interfaces – Produces:**
- Skripte `test` (`vitest run`), `lint` (`eslint src tests e2e`), `check` (`npm run typecheck && npm run lint && npm run test`), `e2e` (`playwright test`).
- `window.__game` (nur bei `import.meta.env.DEV`): `{ engine, input, store, waveDirector, scoreManager, goblins, gifts, snowmanBoss, launcher, starLasso, vrKeyboard, startXR }`.
- `tests/helpers/round.ts`:

```ts
export interface RoundHarness {
  bus: EventBus; stateMachine: StateMachine; director: WaveDirector;
  score: ScoreManager; gifts: GiftManager; goblins: GoblinManager;
  step(seconds: number): void;      // 0,05-s-Schritte in der Reihenfolge aus main.ts
  hitBoss(times: number): void;     // onHit() des registrierten Ziels 'snowman-boss'
  pressLasso(): void; releaseLasso(): void;
}
export function createRound(difficulty?: DifficultyId): RoundHarness;
```

`InputManager` und `SnowballLauncher` sind darin Attrappen, die registrierte Rückrufe und Ziele merken; alles andere ist echt.

- [ ] **Step 1:** Entwicklungs-Abhängigkeiten installieren: `vitest happy-dom iwer eslint typescript-eslint @playwright/test@1.63.0`; Laufzeit: `@fontsource/baloo-2`. So bleibt `package.json` in späteren Aufgaben unberührt.
- [ ] **Step 2:** `vitest.config.ts` mit `environment: 'happy-dom'`, `setupFiles: ['tests/setup.ts']`, `include: ['tests/**/*.test.ts']`. `tests/setup.ts` ersetzt den fehlenden 2D-Kontext:

```ts
HTMLCanvasElement.prototype.getContext = (() =>
  new Proxy({}, {
    get: (_t, key) =>
      key === 'createLinearGradient' ? () => ({ addColorStop() {} })
      : key === 'measureText' ? () => ({ width: 10 })
      : () => undefined,
    set: () => true,
  })) as never;
```

- [ ] **Step 3:** `tests/helpers/round.ts` bauen und mit `tests/round-harness.test.ts` absichern:

```ts
it('spielt eine Runde bis zum Ende', () => {
  const r = createRound();
  r.director.startNewRound();
  r.step(171);
  expect(r.stateMachine.state).toBe('ROUND_END');
});
```

- [ ] **Step 4:** `eslint.config.js`: `typescript-eslint` „recommended“, dazu `no-restricted-imports` je Ordner nach der Tabelle in `docs/ARCHITECTURE.md`, `max-lines` 350 als Warnung.
- [ ] **Step 5:** `e2e/smoke.spec.ts`: Startseite öffnen, `#btn-desktop` klicken, Runde über `__game` starten. Erwartet: keine Konsolenfehler, `#hud-phase` enthält „Welle 1“. `playwright.config.ts` startet den Dev-Server selbst auf Port `process.env.E2E_PORT ?? 5199`. Browser mit `--use-angle=swiftshader --enable-unsafe-swiftshader`, `trace: 'off'`.
- [ ] **Step 6:** `.github/workflows/ci.yml` für `pull_request` und Branches `wp/**`: `npm ci`, `npm run check`, `npm run build`, `npx playwright install --with-deps chromium`, `npm run e2e`. In `deploy.yml` läuft `npm run check` vor dem Build.
- [ ] **Step 7:** Neue Befehle in `CLAUDE.md` eintragen. `npm run check && npm run build && npm run e2e` → alles grün. Commit.

---

## Welle 1: Fehler beheben (parallel)

### Task 2: Richtige Hand, sauberes VR-Ende, ungestörtes Tippen

Befunde A2, A7, A8, A13.

**Interfaces – Produces:** `XRControllers`-Rückruf `onRolesChanged: () => void`; `InputManager.setTextEntryActive(active: boolean): void`; `Engine.enterVR()/enterAR()` liefern nach jedem Fehlschlag `false` und erlauben einen neuen Versuch.

- [ ] **Step 1:** Test `tests/input.test.ts` mit Attrappen-Renderer, dessen `getController(i)` zwei `THREE.Group` liefert:

```ts
it.each([['left', 'right'], ['right', 'left']] as const)(
  'Werfer sitzt rechts bei Reihenfolge %s, %s', (first, second) => {
    const { slots, launcherTool, lassoTool } = createXrInput();
    connect(slots[0], first); connect(slots[1], second);
    const right = first === 'right' ? slots[0] : slots[1];
    const left = first === 'right' ? slots[1] : slots[0];
    expect(launcherTool.parent).toBe(right);
    expect(lassoTool.parent).toBe(left);
  });
```

- [ ] **Step 2:** Rot sehen, dann `onRolesChanged` bei `connected`, `disconnected` und `setHandedness` auslösen; `InputManager` hängt daraufhin die Werkzeuge um. Grün.
- [ ] **Step 3:** `e2e/xr.spec.ts` mit iwer (`installRuntime({ forceInstall: true })`): VR starten, Sitzung beenden, am PC eine Runde starten. Erwartet: `launcher.toolGroup.parent.name === 'DesktopLauncherAnchor'`.
- [ ] **Step 4:** In `Engine` das Ende über `renderer.xr.addEventListener('sessionend', …)` behandeln (Three.js setzt vorher `isPresenting = false`). Scheitert `setSession`, die Sitzung beenden und `currentSession = null` setzen.
- [ ] **Step 5:** Test: Bei `setTextEntryActive(true)` ändern `KeyA`, `KeyW`, `Space`, `KeyE` weder Kamera noch lösen sie Rückrufe aus. `main.ts` schaltet das Kennzeichen beim Öffnen und Schließen der Tastatur; der `keydown`-Empfänger in `main.ts` ignoriert Ereignisse mit `defaultPrevented`.
- [ ] **Step 6:** Browsertest: „Ada“ + Leertaste + „B“ ergibt „Ada B“; ESC führt ins 3D-Menü, nicht auf die Startseite. `npm run check && npm run e2e` → grün. Commit.

### Task 3: Faires Rundenende

Befunde A3, A9.

**Interfaces – Produces:** `StarLasso.setEnabled(enabled: boolean): void`.

- [ ] **Step 1:** Tests in `tests/round.test.ts`:

```ts
it('lässt nach spätem Boss-Sieg volle 14 s fürs Mega-Geschenk', () => {
  const r = createRound('snowflake');
  r.director.startNewRound(); r.director.skipToBoss();
  r.step(62);                    // 167 von 170 s
  r.hitBoss(9);
  r.step(13.5); expect(r.director.isRunning()).toBe(true);
  expect(r.director.getTimeRemainingSeconds()).toBeGreaterThan(0);
  r.step(1);    expect(r.director.isRunning()).toBe(false);
});

it('zählt nach Rundenende keine Punkte mehr', () => {
  const r = createRound('snowflake');
  r.director.startNewRound(); r.director.skipToBoss();
  r.step(3); r.hitBoss(9); r.step(15);
  const before = r.score.getScore();
  r.pressLasso(); r.releaseLasso(); r.step(3);
  expect(r.score.getScore()).toBe(before);
});
```

- [ ] **Step 2:** Rot sehen. Ist der Boss besiegt, zählt nur noch die 14-s-Frist; die Restzeitanzeige zeigt das größere von Rundenzeit und Frist. `startNewRound` schaltet das Lasso ein, `finishRound` und `stopRound` schalten es aus; noch fliegende Geschenke zählen nicht mehr.
- [ ] **Step 3:** `npm run check` → grün. Commit.

### Task 4: Profile für alle Kinder

Befunde A5, A6, B7, B8 und Startseitentexte.

**Interfaces – Produces:** `MAX_PROFILES = 12`; `PlayerProfile.handedness: 'right' | 'left'`; `normalizeSave(raw: unknown): PersistedData` (exportiert); `ProfileStore.createPlayer(...)` liefert bei vollem Bestand `null`. Die Aufrufer in `main.ts` prüfen den Rückgabewert nicht und bleiben unverändert.

- [ ] **Step 1:** Tests in `tests/profiles.test.ts`:

```ts
it('ergänzt fehlende Teile, ohne Namen und Rekorde zu verlieren', () => {
  const s = normalizeSave({ version: 1, profiles: [{ id: 'a', name: 'Ada', bestScorePro: 900 }], teamProgress: { giftsSaved: 3 } });
  expect(s.profiles[0]).toMatchObject({ name: 'Ada', bestScorePro: 900, handedness: 'right', preferredDifficulty: 'snowflake' });
  expect(s.teamProgress).toEqual({ giftsSaved: 3, goal: 25, contributors: [], completedCount: 0 });
});
it.each([null, 'kaputt', {}, { version: 1, profiles: [] }])('startet mit Standardprofilen bei %j', (raw) => {
  expect(normalizeSave(raw).profiles).toHaveLength(2);
});
it('legt höchstens 12 Profile an', () => {
  const store = new ProfileStore();
  for (let i = 0; i < 10; i++) expect(store.createPlayer(`Kind ${i}`)).not.toBeNull();
  expect(store.createPlayer('Kind 11')).toBeNull();
});
```

- [ ] **Step 2:** `localStorage.clear()` vor jedem Test. Rot sehen, umsetzen, grün.
- [ ] **Step 3:** `MainMenuUI`: sechs Karten je Seite, Knöpfe „◀ ▶“ ab dem siebten Profil, beim Öffnen die Seite des aktiven Profils. Test: Bei sieben Profilen ist die Karte des aktiven Profils unter den gezeichneten Knöpfen.
- [ ] **Step 4:** Profil löschen: Knopf „Löschen“ neben „Umbenennen“, zweiter Druck innerhalb von 3 s bestätigt („Wirklich?“ / „Na pewno?“). Beim letzten Profil fehlt der Knopf.
- [ ] **Step 5:** Texte (DE / PL): Stufen „❄️ Schneeflocke – gemütlich“ / „❄️ Śnieżynka – spokojnie“ und „⭐ Nordpol-Profi – flott“ / „⭐ Mistrz Bieguna – szybko“; Abzeichen der Startseite „Für euch und eure Brille“ / „Dla was i waszych gogli“; Beschreibung „Die Eis-Kobolde haben die Geschenke geklaut! Wer holt sie zurück?“ / „Lodowe skrzaty ukradły prezenty! Kto je odzyska?“. `defaultPlayerPrefix` für neue Standardprofile nutzen; `label` und `subtitle` aus `Config.ts` entfernen.
- [ ] **Step 6:** Screenshots des Menüs mit 2 und 7 Profilen in beiden Sprachen prüfen. `npm run check` → grün. Commit.

### Task 5: Speicher und Tempo

Befund A4 und Zeichenaufrufe.

**Interfaces – Produces:**
- `src/gameplay/meshCache.ts`: `sharedGeometry<T extends THREE.BufferGeometry>(key: string, make: () => T): T`, `sharedMaterial<T extends THREE.Material>(key: string, make: () => T): T`, `disposeOwned(root: THREE.Object3D): void` (gibt nur nicht geteilte Teile frei).
- `src/gameplay/PlayLayout.ts`:

```ts
export interface PlayLayout {
  laneHalfWidth: number; laneNearZ: number; laneFarZ: number;
  hidingSpots: THREE.Vector3[]; escapeRadius: number; goblinScale: number;
  portals: THREE.Vector3[];          // leer: Kobolde kommen vom Rand
  bossPosition: THREE.Vector3; bossScale: number;
  sleighPosition: THREE.Vector3; sleighScale: number;
}
export function createWinterLayout(hidingSpots: THREE.Vector3[]): PlayLayout;
```

  Winterwerte wie heute: `laneHalfWidth 10.2`, `laneNearZ -5.2`, `laneFarZ -10`, `escapeRadius 15.5`, Maßstäbe 1, Boss (0, 0, −8.8), Schlitten (2.55, 0, −3.75).
- `GoblinManager.setLayout(layout: PlayLayout): void`. Der Konstruktor bleibt gleich und baut daraus selbst das Winterlayout.
- `src/gameplay/goblinPaths.ts`:

```ts
export interface PathSample { position: THREE.Vector3; rotationY: number; scale: number }
export interface GoblinPath { sample(age: number, out: PathSample): boolean }  // false: Weg zu Ende
export function createPath(kind: GoblinKind, layout: PlayLayout, speed: number, random: () => number): GoblinPath;
```

  `Goblin` übernimmt Ort, Drehung und Größe nur aus `PathSample`; `goblinScale` steckt in `scale`.
- Aufteilung von `Goblin.ts`: `Goblin.ts` (Verhalten), `GoblinManager.ts`, `goblinVisual.ts` (Aussehen), `goblinPaths.ts` (Wege). `Goblin.ts` exportiert `GoblinManager` und `GoblinKind` weiter, damit fremde Importe gültig bleiben.

- [ ] **Step 1:** `tests/meshes.test.ts`: Zwei Kobolde gleicher Art teilen alle Geometrien; ein Kobold hat höchstens 12 Meshes (heute 28 bis 30).
- [ ] **Step 2:** `e2e/budget.spec.ts`: drei Runden im Schnelldurchlauf (Aktualisierungen mit 0,05 s direkt aufrufen, jede simulierte Sekunde ein Bild zeichnen, ein Kobold getroffen, ein Geschenk gerettet). Erwartet: höchstens Startwert + 30 Geometrien, nie über 300 Zeichenaufrufe. Heute: +3884 und 533.
- [ ] **Step 3:** Rot sehen. Dateien aufteilen, Geometrien und Materialien teilen, starre Teile gleichen Materials mit `mergeGeometries` verschmelzen. Beweglich bleiben Mütze, Füße, Pupillen, Geschenk. Reicht das für 300 nicht, werfen nur noch Rumpf, Boss, Schlitten und Schaubaum Schatten.
- [ ] **Step 4:** `disposeOwned` beim Entfernen von Geschenken, Boss-Teilen und Schlitten-Geschenken aufrufen.
- [ ] **Step 5:** Vorher-nachher-Screenshots: Kobolde sehen gleich aus. `npm run check && npm run e2e` → grün. Commit.

### Task 6: Leuchtender Himmel, erreichbare Startseite

Befunde A10, A11.

- [ ] **Step 1:** `tests/sky.test.ts`: In der Szene von `new WinterWorld(scene)` haben Mond (Farbe `0xfff8de`), Mondhof und Sterne `material.fog === false`.
- [ ] **Step 2:** Rot sehen, `fog: false` setzen. Mond nach (−12, 31, −56) verschieben, damit ihn der Weihnachtsbaum nicht verdeckt. Grün.
- [ ] **Step 3:** `e2e/landing.spec.ts` bei 844 × 390 und 390 × 844: `#btn-desktop` ist nach Scrollen klickbar. `.overlay` bekommt `overflow-y: auto`, `.card` `margin: auto`; `user-scalable=no` entfällt.
- [ ] **Step 4:** Nicht verfügbare VR-Knöpfe ausblenden, solange keine Brille erkannt ist (`button:disabled` innerhalb `.actions`), und den Browser-Knopf dann als Hauptknopf zeigen, rein über CSS (`:has(#btn-vr:disabled)`).
- [ ] **Step 5:** Screenshots Startseite und Himmel prüfen. `npm run check && npm run e2e` → grün. Commit.

**Weihnachtsversion:** Koordinator führt 2 bis 6 zusammen, prüft auf echter Quest eine Runde mit jeder Hand und das Weitergeben, übernimmt dann nach `main`.

---

## Welle 2: Steckplätze

### Task 7: `main.ts` und Texte zerlegen, Verträge festlegen

Verhalten bleibt gleich. Befunde A6 (Fehlerseite), A14, B7 (Anbindung).

**Interfaces – Produces:**

```ts
// src/app/GameContext.ts
export interface GameContext {
  bus: EventBus; engine: Engine; stateMachine: StateMachine; input: InputManager;
  store: ProfileStore; audio: AudioManager; launcher: SnowballLauncher; lasso: StarLasso;
  goblins: GoblinManager; gifts: GiftManager; boss: SnowmanBoss; waves: WaveDirector;
  score: ScoreManager; sleigh: Sleigh; world: WinterWorld; props: WorldProps;
  passthrough: PassthroughMode; particles: ParticleBurstPool; popups: ScorePopupPool;
  screens: ScreenFlow; menu: MainMenuUI;
}
// src/features/Feature.ts
export interface Feature { init(ctx: GameContext): void }
// src/app/ScreenFlow.ts
export class ScreenFlow {
  registerPanel(panel: VRPanel): void;          // nimmt an Klicks und Ausblenden teil
  show(panel: VRPanel): void;                   // blendet alle anderen aus
  openMainMenu(): void;
  startRound(): void;
  /** Läuft vor jeder Runde; liefert true, wenn die Funktion den Start übernimmt. */
  setRoundGate(gate: (player: PlayerProfile) => boolean): void;
}
// src/core/Engine.ts
addUpdatable(cb: UpdateCallback, group?: 'always' | 'gameplay'): void;  // Standard 'gameplay'
setGameplayPaused(paused: boolean): void;
// src/ui/MainMenuUI.ts, zwei Plätze links und rechts vom Startknopf
setSideButton(slot: 'left' | 'right', button: { label: () => string; onClick: () => void }): void;
// src/i18n/awards.ts
export function awardText(id: AwardId, maxCombo: number): { title: string; description: string };
```

Neue Ereignisse in `GameEventMap`: `'goblin:escaped': { worldX: number; worldY: number; worldZ: number }`, `'sticker:unlocked': { ids: string[] }`, `'star:caught': void`, `'round:recorded': { player: PlayerProfile; result: RoundResult; teamGoalReachedNow: boolean }`.

- [ ] **Step 1:** `main.ts` aufteilen in `src/app/`: `dom.ts`, `createGame.ts`, `ScreenFlow.ts`, `hud.ts`, `feedback.ts` (Popups, Vibration, Hinweise), `landing.ts`, `shortcuts.ts`. `main.ts` bleibt unter 40 Zeilen. Die Erzeugungsreihenfolge `ScoreManager` vor `WaveDirector` bleibt. `PlayerProfile` und `RoundResult` werden in `EventBus.ts` nur als Typ gebraucht und wandern dafür nach `src/core/types.ts`.
- [ ] **Step 2:** `I18n.ts` nach `src/i18n/` verschieben: `index.ts` und `modules/{app,menu,keyboard,summary,hud,awards,tutorial,album,surprises,pause}.ts`. Jedes Modul exportiert `{ de, pl }`; `pl` ist auf die Schlüssel von `de` typisiert. `i18n.t.<schlüssel>` funktioniert weiter. Lint-Regel und Architekturtabelle anpassen.
- [ ] **Step 3:** Leere Funktionen `src/features/{tutorial,album,surprises,pause}/index.ts` anlegen und in `src/features/index.ts` anmelden. Diese Liste wird in Welle 3 nicht mehr geändert.
- [ ] **Step 4:** Medaillen und Bestenliste speichern `awardId` statt Text. Test:

```ts
it('zeigt nach Sprachwechsel keine deutsche Medaille', () => {
  i18n.setLanguage('pl');
  expect(awardText('boss-champion', 1).title).toBe('Bohaterka Bieguna');
});
```

  Dazu ein Test, dass alle Module in `de` und `pl` dieselben Schlüssel und keine leeren Texte haben.
- [ ] **Step 5:** `src/ui/theme.ts` mit `UI_FONT = "'Baloo 2', system-ui, sans-serif"` und den mehrfach genutzten Farben. Alle Vorkommen von `system-ui` in `src/ui`, `ScorePopupPool.ts` und `style.css` ersetzen. Baloo 2 (600, 700, 800, lateinisch erweitert) mitliefern und vor dem ersten Zeichnen mit `document.fonts.load` holen, höchstens 1,5 s warten.
- [ ] **Step 6:** Händigkeit beim Profilwechsel über `input.setHandedness(profile.handedness)` setzen und beim Umschalten speichern.
- [ ] **Step 7:** Scheitert der Start, erscheint auf der Startseite „Ups, da klemmt was! Lade die Seite neu.“ / „Ups, coś się zacięło! Odśwież stronę.“ mit Knopf zum Neuladen; ein gescheiterter VR-Start zeigt „Die Brille antwortet nicht. Versuch es nochmal!“ / „Gogle nie odpowiadają. Spróbuj jeszcze raz!“.
- [ ] **Step 8:** Toten Code entfernen (Auto-Spawner, `spawnPoints`), Kommentare ohne „Paket“. `PracticeTargets.ts` bleibt für Aufgabe 8.
- [ ] **Step 9:** Screenshots aller Bildschirme in beiden Sprachen mit dem Stand davor vergleichen. `npm run check && npm run build && npm run e2e` → grün. Architekturdokument anpassen. Commit.

---

## Welle 3: Mehr Spaß und Zauber (parallel)

### Task 8: Kobold-Schule (Einführung)

Befund B1. Unter einer Minute, jederzeit überspringbar.

**Interfaces – Consumes:** `ScreenFlow.setRoundGate`, `PracticeTargets`, Ereignisse `target:hit`, `lasso:grab`, `gift:saved`. **Produces:** `class TutorialFlow { start(): void; skip(): void; readonly step: 'hit' | 'grab' | 'sleigh' | 'done' }`.

- [ ] **Step 1:** `tests/tutorial.test.ts`: Schritte wechseln in der Reihenfolge `hit → grab → sleigh → done`, jeweils nur durch das passende Ereignis; `skip()` führt sofort zu `done`; nach `done` startet genau eine echte Runde.
- [ ] **Step 2:** Beginnt automatisch, wenn `roundsPlayed === 0`. Sonst über den linken Menüplatz „🎓 Üben“ / „🎓 Trening“.
- [ ] **Step 3:** Ein Schild vor der Spielerin zeigt je Schritt ein großes Bild der richtigen Hand und Taste und einen Satz: „Drück und triff die Zielscheibe!“, „Halte den Zauberstab aufs Geschenk!“, „Loslassen – ab in den Schlitten!“ / „Naciśnij i traf w tarczę!“, „Skieruj różdżkę na prezent!“, „Puść – prezent leci do sań!“. Bilder und Hand folgen Gerät (Quest, Maus) und Händigkeit.
- [ ] **Step 4:** Nach 12 s ohne Erfolg pulsiert das Ziel und die Zielhilfe verdoppelt sich. Keine Punkte, kein Zeitlimit.
- [ ] **Step 5:** Screenshots, `npm run check && npm run e2e` → grün. Commit.

### Task 9: Stickeralbum

Befund B2. Belohnt auch, wer keine Rekorde bricht. Jedes Kind hat sein eigenes Album.

**Interfaces – Consumes:** `round:recorded`, `MainMenuUI.setSideButton('right', …)`. **Produces:** `PlayerProfile.stickers: StickerId[]`; `ProfileStore.unlockStickers(playerId: string, ids: StickerId[]): StickerId[]` (nur neue); `evaluateStickers(input: { player: PlayerProfile; result: RoundResult; teamGoalReachedNow: boolean }): StickerId[]`.

| Kennung | Sticker | Bedingung |
|---|---|---|
| `first-round` | 🎄 Erste Runde | `roundsPlayed >= 1` |
| `first-gift` | 🎁 Erstes Geschenk | `giftsSaved >= 1` |
| `gifts-10` | 🛷 Voller Schlitten | `giftsSaved >= 10` in einer Runde |
| `gifts-50` | 🧦 Geschenke-Profi | `totalGiftsSaved >= 50` |
| `gold-1` | ⭐ Goldfund | `goldenGiftsSaved >= 1` |
| `gold-3` | 👑 Goldrausch | `goldenGiftsSaved >= 3` |
| `combo-5` | ✨ Glitzer-Serie | `maxCombo >= 5` |
| `combo-10` | 🌈 Regenbogen-Serie | `maxCombo >= 10` |
| `boss` | ⛄ Schneemann-Schreck | `bossDefeated` |
| `mega` | 🎀 Mega-Geschenk | `megaGiftSaved` |
| `rounds-10` | 🦌 Stammgast am Nordpol | `roundsPlayed >= 10` |
| `team` | 💖 Gemeinsam stark | `teamGoalReachedNow` |

- [ ] **Step 1:** `tests/album.test.ts`: je Sticker ein Fall genau an der Grenze und einer knapp darunter; schon vorhandene Sticker werden nicht erneut gemeldet; alter Spielstand ohne `stickers` lädt mit `[]`.
- [ ] **Step 2:** Album-Tafel mit 4 × 3 großen Bildern; fehlende Sticker als Schattenriss mit Hinweis, wie man sie bekommt. Zugang rechts neben dem Startknopf: „📖 Album 3/12“.
- [ ] **Step 3:** Nach der Runde fliegt jeder neue Sticker als Popup über den Schlitten (`sticker:unlocked`), höchstens drei nacheinander.
- [ ] **Step 4:** Screenshots in beiden Sprachen, `npm run check` → grün. Commit.

### Task 10: Freche Kobolde und Überraschungen

Befunde B3, B5.

**Interfaces – Consumes:** `goblinVisual.ts`, `SnowballLauncher.registerTarget`, `activateTurbo`. **Produces:** `Goblin.setMood(mood: 'cheeky' | 'surprised' | 'dizzy' | 'laughing'): void`; sendet `goblin:escaped` und `star:caught`.

- [ ] **Step 1:** Geschenk höher und nach hinten versetzen (`y + 0.16`, `z − 0.1`), Kopf 1,2-fach, damit das Gesicht frei ist. Pupillen folgen der Spielerin, Blinzeln alle 2 bis 5 s.
- [ ] **Step 2:** `tests/goblins.test.ts`: Ein getroffener Kobold ist `dizzy`; fliegt ein Schneeball näher als 1,2 m vorbei, ist er 0,6 s `surprised`; ein entkommener sendet genau ein `goblin:escaped`, ein getroffener keines.
- [ ] **Step 3:** Entkommene Kobolde bleiben am Rand 0,8 s stehen, lachen und winken. Hinweis „Hihi! Den kriegst du nächstes Mal!“ / „Hihi! Następnym razem go złapiesz!“.
- [ ] **Step 4:** Sternschnuppe: einmal in Welle 1 und einmal in Welle 2, zufällig zwischen Sekunde 10 und 40 der Welle, 4 s sichtbar, Trefferradius 1,2 m. Treffer sendet `star:caught` und gibt 5 s Glitzer-Turbo.
- [ ] **Step 5:** Kobold-Parade: mit 25 % Wahrscheinlichkeit laufen in Welle 2 fünf Kobolde in einer Reihe, der letzte mit Gold-Geschenk. Höchstens einmal pro Runde. Zufall über übergebene Funktion `random: () => number`, damit testbar.
- [ ] **Step 6:** Screenshots, `npm run check && npm run e2e` (Budgets!) → grün. Commit.

### Task 11: Pause und angenehme Höhe

Befund B6.

**Interfaces – Consumes:** `Engine.setGameplayPaused`, `ScreenFlow`. **Produces:** `XRControllers`-Rückruf `onPauseButton: () => void` (Taste A oder X, `gamepad.buttons[4]`); `VRPanel.alignToEyeHeight(eyeY: number): void`.

- [ ] **Step 1:** `tests/pause.test.ts`: In der Pause steht die Rundenzeit; „Weiter“ setzt genau dort fort; „Menü“ beendet die Runde ohne Eintrag in der Bestenliste; außerhalb einer Runde bewirkt die Taste nichts.
- [ ] **Step 2:** Automatisch pausieren, wenn `session.visibilityState !== 'visible'` oder `document.hidden`. Nach dem Aufsetzen wartet das Spiel auf „Weiter“.
- [ ] **Step 3:** Tafel mit drei großen Knöpfen: „Weiter“ / „Dalej“, „Neu starten“ / „Od nowa“, „Menü“ / „Menu“. Am PC öffnen `ESC` und `P` die Pause. `B` und `T` wirken nur noch bei `import.meta.env.DEV`; der Boss-Knopf entfällt für Kinder.
- [ ] **Step 4:** `alignToEyeHeight` stellt die Tafelmitte 0,05 m unter Augenhöhe, begrenzt auf 1,0 bis 1,6 m, einmal beim Öffnen. Test für 0,8 / 1,25 / 1,9 m → 1,0 / 1,2 / 1,6 m.
- [ ] **Step 5:** `e2e/pause.spec.ts` mit iwer: Taste A während der Runde öffnet die Tafel. `npm run check && npm run e2e` → grün. Commit.

### Task 12: Weihnachtsmusik

Befund B4. Weiter ohne Tondateien.

**Interfaces – Produces:** `src/audio/MusicPlayer.ts`: `notesBetween(song: SongId, fromBeat: number, toBeat: number): ScheduledNote[]`, `play(song: SongId): void`, `stop(fadeSeconds?: number): void`; `ScheduledNote = { beat: number; hz: number; beats: number; voice: 'bell' | 'bass' }`.

- [ ] **Step 1:** Nur gemeinfreie Melodien als Notenlisten: „Jingle Bells“ (Runde), „Deck the Halls“ (Boss, schneller), „We Wish You a Merry Christmas“ (Ergebnis), „Przybieżeli do Betlejem“ (Menü).
- [ ] **Step 2:** `tests/music.test.ts`: `notesBetween` liefert an der Schleifengrenze jede Note genau einmal; jede Melodie füllt ganze Takte; alle Frequenzen liegen zwischen 65 und 2100 Hz.
- [ ] **Step 3:** Spieluhrklang, Musik 12 dB leiser als Effekte, bei Boss-Ereignissen und Medaille 0,6 s absenken. Lied wechselt mit dem Zustand über `state:changed`. Der Tonknopf schaltet auch die Musik, die Einstellung bleibt gespeichert (`operation_nordpol_audio_v1`).
- [ ] **Step 4:** Drei Kicher-Varianten statt einer, dazu ein Klang für `goblin:escaped`, `sticker:unlocked` und `star:caught`.
- [ ] **Step 5:** Der Koordinator hört alle vier Lieder an. `npm run check` → grün. Commit.

### Task 13: Echter Wohnzimmer-Modus

Befund A12. Passt in 3 × 3 m freie Fläche.

**Interfaces – Consumes:** `PlayLayout`. **Produces:** `createRoomLayout(): PlayLayout`; `SnowmanBoss.setLayout(layout)`, `Sleigh.setLayout(layout)`.

Raumwerte: `laneHalfWidth 1.8`, `laneNearZ -1.8`, `laneFarZ -3.0`, `escapeRadius 3.6`, `goblinScale 0.6`, Portale (−1.6, 0, −2.4), (0, 0, −3.0), (1.6, 0, −2.4), `hidingSpots` = Portale, Boss (0, 0, −3.0) mit Maßstab 0.4, Schlitten (1.3, 0, −1.2) mit Maßstab 0.45.

- [ ] **Step 1:** `tests/room-layout.test.ts`: je 200 Wege pro Art mit `createPath` in 0,05-s-Schritten bis zum Ende abtasten. Erwartet: immer `|x| <= 2` und `−3.4 <= z <= −0.8`, Start und Ende von Läufern und Rodlern jeweils höchstens 0,3 m neben einem Portal, Start und Ende an verschiedenen Portalen.
- [ ] **Step 2:** Rot sehen, umsetzen. Kobolde wachsen in 0,4 s aus dem Portal und schrumpfen beim Verschwinden.
- [ ] **Step 3:** `PassthroughMode.setEnabled` schaltet das Layout für Kobolde, Boss und Schlitten um und beim Beenden zurück; Portale stehen an den Layoutwerten.
- [ ] **Step 4:** Emulator-Screenshot im Modus `immersive-ar`. `npm run check && npm run e2e` → grün. Den Zusatz „Experimentell“ in der README entfernt Aufgabe 15. Commit.

### Task 14: Winterzauber

Optik aus Review-Teil C. Kein neues Punktlicht.

- [ ] **Step 1:** Lichterketten: `InstancedMesh` mit 60 bunten Birnen in drei Bögen zwischen den vorderen Laternen und dem Baum, Helligkeit über Instanzfarben in ruhigen Wellen (unter 1 Hz).
- [ ] **Step 2:** Vordergrund füllen: Fußspuren vom Iglu zum Baum, sechs Päckchen unter dem Baum, zwei kleine Tannen mit Schneehaube. Laufwege (z zwischen −5 und −10) und Sicht zum Schlitten bleiben frei.
- [ ] **Step 3:** Schneeglitzern: 120 funkelnde Punkte dicht über dem Boden als ein `THREE.Points`. Polarlicht im Shader 30 % heller; nach `boss:defeated` 8 s lang doppelte Stärke über neue Methode `WinterWorld.celebrate(): void`, intern über den mitgegebenen Zeitwert gesteuert.
- [ ] **Step 4:** `tests/world.test.ts`: höchstens 4 `PointLight` in Welt, Deko und Schlitten zusammen; Lichterkette ist genau ein Mesh.
- [ ] **Step 5:** Vorher-nachher-Screenshots, `npm run check && npm run e2e` (Budgets!) → grün. Commit.

---

## Welle 4

### Task 15: Zusammenführen und mit Kindern abnehmen

- [ ] **Step 1:** Zusammenführen in der Reihenfolge 11, 12, 14, 10, 13, 9, 8. `WinterWorld.celebrate()` in `src/app/feedback.ts` an `boss:defeated` anschließen.
- [ ] **Step 2:** `npm run check && npm run build && npm run e2e` → grün. Zehn Runden im Schnelldurchlauf: höchstens 30 zusätzliche Geometrien.
- [ ] **Step 3:** Auf echter Quest 3: 72 Bilder/s im Boss-Finale, beide Hände, Brille absetzen und weitergeben, Wohnzimmer-Modus.
- [ ] **Step 4:** Zwei Kinder spielen je drei Runden, ohne Erklärung von Erwachsenen. Bestanden, wenn beide in der ersten Minute ein Geschenk in den Schlitten bringen, das Weitergeben ohne Hilfe klappt und beide freiwillig weiterspielen. Beobachtungen als neue Befunde ins Review.
- [ ] **Step 5:** README, ARCHITECTURE („Bekannte Abweichungen“), STANDARDS („(neu)“ entfernen) und `CLAUDE.md` angleichen. Commit, danach Übernahme nach `main` durch den Inhaber.
