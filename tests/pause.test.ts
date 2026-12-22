import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestGame } from './helpers/game';
import * as THREE from 'three';
import type { Engine } from '../src/core/Engine';
import { EventBus } from '../src/core/EventBus';
import type { GameState } from '../src/core/StateMachine';
import { dropHeldGift } from '../src/features/pause/dropHeldGift';
import { PauseLogic } from '../src/features/pause/PauseLogic';
import { GiftManager, pickGiftPalette } from '../src/gameplay/Gift';
import { ParticleBurstPool } from '../src/gameplay/ParticleBurstPool';
import { StarLasso } from '../src/gameplay/StarLasso';
import { InputManager } from '../src/input/InputManager';
import { XRControllers } from '../src/input/XRControllers';
import { i18n } from '../src/i18n';
import type { VRPanel as Panel } from '../src/ui/VRPanel';
import { VRPanel } from '../src/ui/VRPanel';
import { Sleigh } from '../src/world/Sleigh';

function createLogic(state: GameState = 'PLAYING') {
  const onChange = vi.fn();
  const logic = new PauseLogic(onChange);
  logic.setState(state);
  return { logic, onChange };
}

describe('Wann das Spiel pausiert', () => {
  it.each(['PLAYING', 'BOSS'] as const)('die Taste hält die Runde an (%s)', (state) => {
    const { logic, onChange } = createLogic(state);
    logic.pressButton();
    expect(logic.isPaused).toBe(true);
    expect(onChange.mock.calls).toEqual([[true]]);
  });

  it.each(['MENU', 'ROUND_END', 'PASS_HEADSET'] as const)(
    'außerhalb einer Runde passiert nichts (%s)',
    (state) => {
      const { logic, onChange } = createLogic(state);
      logic.pressButton();
      logic.reportVisibility('hidden', true);
      expect(logic.isPaused).toBe(false);
      expect(onChange).not.toHaveBeenCalled();
    }
  );

  it.each([
    ['Brille abgesetzt', 'hidden', false],
    ['Quest-Menü offen', 'visible-blurred', false],
    ['Browser-Tab verdeckt', null, true],
    ['Seite in der Brille verdeckt', 'visible', true],
  ] as const)('hält von selbst an: %s', (_name, session, documentHidden) => {
    const { logic, onChange } = createLogic();
    logic.reportVisibility(session, documentHidden);
    expect(onChange.mock.calls).toEqual([[true]]);
  });

  it.each(['visible', null] as const)('läuft weiter, solange alles zu sehen ist (%s)', (session) => {
    const { logic, onChange } = createLogic();
    logic.reportVisibility(session, false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('wartet nach dem Aufsetzen auf „Weiter“', () => {
    const { logic, onChange } = createLogic();
    logic.reportVisibility('hidden', false);
    logic.reportVisibility('visible', false);
    logic.pressButton();
    expect(logic.isPaused).toBe(true);
    expect(onChange).toHaveBeenCalledOnce();

    logic.resume();
    logic.resume();
    expect(logic.isPaused).toBe(false);
    expect(onChange.mock.calls).toEqual([[true], [false]]);
  });

  it('bleibt beim Wechsel zum Boss angehalten und endet mit der Runde', () => {
    const { logic, onChange } = createLogic();
    logic.pressButton();
    logic.setState('BOSS');
    expect(logic.isPaused).toBe(true);
    logic.setState('MENU');
    expect(logic.isPaused).toBe(false);
    expect(onChange.mock.calls).toEqual([[true], [false]]);
  });
});

function createControllers() {
  const slots = [new THREE.Group(), new THREE.Group()];
  const grips = [new THREE.Group(), new THREE.Group()];
  const renderer = {
    xr: { getController: (i: number) => slots[i], getControllerGrip: (i: number) => grips[i] },
  } as unknown as THREE.WebGLRenderer;
  const ignore = () => undefined;
  const controllers = new XRControllers(renderer, new THREE.Group(), {
    onFireLauncher: ignore,
    onLassoStart: () => false,
    onLassoEnd: ignore,
    onRolesChanged: ignore,
  });
  const onPause = vi.fn();
  controllers.onPauseButton = onPause;
  return { controllers, slots, onPause };
}

function connectGamepad(slot: THREE.Group, handedness: 'left' | 'right', buttonCount = 6) {
  const buttons = Array.from({ length: buttonCount }, () => ({ pressed: false }));
  slot.dispatchEvent({ type: 'connected', data: { handedness, gamepad: { buttons } } } as never);
  return buttons;
}

describe('Pausentaste am Controller', () => {
  it.each([
    ['X', 'left'],
    ['A', 'right'],
  ] as const)('Taste %s meldet sich einmal pro Druck', (_name, hand) => {
    const { controllers, slots, onPause } = createControllers();
    const buttons = connectGamepad(slots[0], hand);
    controllers.pollPauseButton();
    expect(onPause).not.toHaveBeenCalled();

    buttons[4].pressed = true;
    for (let i = 0; i < 5; i++) controllers.pollPauseButton();
    expect(onPause).toHaveBeenCalledTimes(1);

    buttons[4].pressed = false;
    controllers.pollPauseButton();
    buttons[4].pressed = true;
    controllers.pollPauseButton();
    expect(onPause).toHaveBeenCalledTimes(2);
  });

  it('achtet nur auf A und X', () => {
    const { controllers, slots, onPause } = createControllers();
    const buttons = connectGamepad(slots[0], 'right');
    for (const i of [0, 1, 2, 3, 5]) buttons[i].pressed = true;
    controllers.pollPauseButton();
    expect(onPause).not.toHaveBeenCalled();
  });

  it('zählt eine beim Verbinden schon gehaltene Taste nicht als Druck', () => {
    const { controllers, slots, onPause } = createControllers();
    const buttons = connectGamepad(slots[0], 'right');
    buttons[4].pressed = true;
    controllers.pollPauseButton();
    slots[0].dispatchEvent({ type: 'disconnected' } as never);
    controllers.pollPauseButton();
    const gamepad = { buttons };
    slots[0].dispatchEvent({ type: 'connected', data: { handedness: 'right', gamepad } } as never);
    controllers.pollPauseButton();
    expect(onPause).toHaveBeenCalledOnce();
  });

  it('kommt mit Händen ohne Tasten zurecht', () => {
    const { controllers, slots, onPause } = createControllers();
    connectGamepad(slots[0], 'left', 1);
    slots[1].dispatchEvent({ type: 'connected', data: { handedness: 'right' } } as never);
    controllers.pollPauseButton();
    expect(onPause).not.toHaveBeenCalled();
  });
});

/** Real input layer; slot 0 is the left (lasso) hand, slot 1 the right (launcher) hand. */
function createTools(inXR = true) {
  const scene = new THREE.Scene();
  const slots = [new THREE.Group(), new THREE.Group()];
  const grips = [new THREE.Group(), new THREE.Group()];
  const bus = new EventBus();
  const engine = {
    renderer: {
      xr: { getController: (i: number) => slots[i], getControllerGrip: (i: number) => grips[i] },
    },
    playerRig: new THREE.Group(),
    canvas: document.createElement('canvas'),
    camera: new THREE.PerspectiveCamera(),
    isInXR: () => inXR,
  } as unknown as Engine;
  const input = new InputManager(engine, bus);
  connectGamepad(slots[0], 'left');
  connectGamepad(slots[1], 'right');
  slots[0].position.set(-0.3, 1.2, -0.4);

  const calls: string[] = [];
  input.onFire(() => calls.push('fire'));
  input.onLassoStart(() => calls.push('start'));
  input.onLassoEnd(() => calls.push('end'));
  input.onLassoCancel(() => calls.push('cancel'));
  const send = (slot: number, ...types: string[]) =>
    types.forEach((type) => slots[slot].dispatchEvent({ type } as never));
  return { scene, bus, input, calls, lassoHand: send.bind(null, 0), launcherHand: send.bind(null, 1) };
}

describe('Werkzeuge in der Pause', () => {
  it('Schuss und Lasso ruhen, die Tafel lässt sich trotzdem anklicken', () => {
    const { input, calls, lassoHand, launcherHand } = createTools();
    input.setToolsLocked(true);
    launcherHand('selectstart', 'selectend');
    lassoHand('squeezestart', 'squeezeend', 'selectstart', 'selectend');
    expect(calls).toEqual([]);

    const click = vi.fn(() => true);
    input.setUIClickInterceptor(click);
    launcherHand('selectstart');
    lassoHand('selectstart');
    expect(click).toHaveBeenCalledTimes(2);

    input.setToolsLocked(false);
    expect(calls).toEqual([]);
  });

  it('in der Pause losgelassen: Das Lasso wird beim Weiterspielen genau einmal abgebrochen', () => {
    const { input, calls, lassoHand } = createTools();
    lassoHand('squeezestart');
    input.setToolsLocked(true);
    lassoHand('squeezeend');
    expect(calls).toEqual(['start']);
    input.setToolsLocked(false);
    input.setToolsLocked(true);
    input.setToolsLocked(false);
    expect(calls).toEqual(['start', 'cancel']);
  });

  it('durchgehend gehalten: Das Loslassen nach der Pause zählt wie immer', () => {
    const { input, calls, lassoHand } = createTools();
    lassoHand('squeezestart');
    input.setToolsLocked(true);
    input.setToolsLocked(false);
    lassoHand('squeezeend');
    expect(calls).toEqual(['start', 'end']);
  });

  it('auch ein Verbindungsabbruch in der Pause bricht das Lasso erst danach ab', () => {
    const { input, calls, lassoHand } = createTools();
    lassoHand('squeezestart');
    input.setToolsLocked(true);
    lassoHand('disconnected');
    expect(calls).toEqual(['start']);
    input.setToolsLocked(false);
    expect(calls).toEqual(['start', 'cancel']);
  });

  it('„Weiter“ mit der Lasso-Hand wirft nichts, der gehaltene Griff bleibt gültig', () => {
    const { input, calls, lassoHand } = createTools();
    lassoHand('squeezestart');
    input.setToolsLocked(true);
    input.setUIClickInterceptor(() => {
      input.setToolsLocked(false);
      input.setUIClickInterceptor(null);
      return true;
    });
    lassoHand('selectstart', 'selectend');
    expect(calls).toEqual(['start']);
    lassoHand('squeezeend');
    expect(calls).toEqual(['start', 'end']);
  });

  it('ein Klick auf „andere Hand“ verschluckt später kein Loslassen', () => {
    const { input, calls, lassoHand, launcherHand } = createTools();
    input.setUIClickInterceptor(() => {
      input.setHandedness('left');
      return true;
    });
    lassoHand('selectstart', 'selectend');
    input.setUIClickInterceptor(null);
    expect(calls).toEqual([]);
    launcherHand('selectstart', 'selectend');
    input.setHandedness('right');
    lassoHand('selectstart', 'selectend');
    expect(calls).toEqual(['start', 'end', 'start', 'end']);
  });

  describe('am PC', () => {
    const key = (type: 'keydown' | 'keyup') =>
      window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE' }));
    let current: InputManager;
    afterEach(() => current.setDesktopEnabled(false));

    it('Taste E in der Pause losgelassen: abgebrochen statt geworfen', () => {
      const { input, calls } = createTools(false);
      current = input;
      input.setDesktopEnabled(true);
      key('keydown');
      input.setToolsLocked(true);
      key('keyup');
      input.setToolsLocked(false);
      expect(calls).toEqual(['start', 'cancel']);
    });
  });

  it('ein lange gehaltenes Geschenk fällt sanft in den Schnee und ist wieder zu fangen', () => {
    const { scene, bus, input, lassoHand } = createTools();
    const particles = new ParticleBurstPool(scene);
    const gifts = new GiftManager(particles);
    const lasso = new StarLasso(scene, bus, input, gifts, new Sleigh(), particles);
    input.onLassoCancel(() => dropHeldGift(lasso, gifts));
    const saved = vi.fn();
    bus.on('gift:saved', saved);
    let elapsed = 0;
    const play = (seconds: number) => {
      for (let i = 0; i < seconds * 20; i++) {
        elapsed += 0.05;
        lasso.update(0.05, elapsed);
        gifts.update(0.05, elapsed);
      }
    };

    const gift = gifts.spawnDroppedGift(
      'normal',
      pickGiftPalette('normal'),
      new THREE.Vector3(0, 0.5, -4)
    );
    lassoHand('squeezestart');
    play(30);
    input.setToolsLocked(true);
    lassoHand('squeezeend');
    expect(gift.state).toBe('grabbed');

    input.setToolsLocked(false);
    play(3);
    expect(gift.state).toBe('resting');
    expect(gifts.getActiveCount()).toBe(1);

    lassoHand('squeezestart');
    play(1);
    expect(gift.state).toBe('grabbed');
    lassoHand('squeezeend');
    play(2);
    expect(saved).toHaveBeenCalledOnce();
  });
});

describe('Pause im Spiel', () => {
  const key = (code: string) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true }));
  const pressEnd: (() => void)[] = [];

  /** The whole game with a running round. */
  function play(seconds = 3) {
    const game = createTestGame();
    const { ctx, dom } = game;
    dom.btnDesktop.click();
    ctx.screens.startRound();
    game.step(seconds);
    const findPanel = () =>
      ctx.engine.scene.getObjectByName('PauseVRPanel') as THREE.Group;
    const panel = [...(ctx.screens as unknown as { panels: Map<Panel, unknown> }).panels.keys()].find(
      (p) => p.group === findPanel()
    )!;
    const setPaused = vi.spyOn(ctx.audio, 'setPaused');
    const setLocked = vi.spyOn(ctx.input, 'setToolsLocked');
    pressEnd.push(() => ctx.screens.showLanding());
    /** Everything that has to stand still, or run, together. */
    const status = () => ({
      panel: panel.isVisible(),
      engine: ctx.engine.isGameplayPaused(),
      audio: setPaused.mock.lastCall?.[0] ?? false,
      tools: setLocked.mock.lastCall?.[0] ?? false,
    });
    return { ...game, panel, status, timeLeft: () => ctx.waves.getTimeRemainingSeconds() };
  }
  const PAUSED = { panel: true, engine: true, audio: true, tools: true };
  const RUNNING = { panel: false, engine: false, audio: false, tools: false };

  // Every game listens on the same window; put the old ones back on their landing page.
  afterEach(() => {
    pressEnd.splice(0).forEach((end) => end());
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    i18n.setLanguage('de');
  });

  it.each(['Escape', 'KeyP'])('%s hält die Zeit an, „Weiter“ setzt genau dort fort', (code) => {
    const { dom, step, press, panel, status, timeLeft } = play();
    const crosshairHidden = () => dom.crosshair.classList.contains('hidden');
    const before = timeLeft();
    key(code);
    expect(status()).toEqual(PAUSED);
    expect(crosshairHidden()).toBe(true);
    step(20);
    expect(timeLeft()).toBe(before);

    press(panel, 'btn-pause-resume');
    expect(status()).toEqual(RUNNING);
    expect(crosshairHidden()).toBe(false);
    step(1);
    expect(timeLeft()).toBeCloseTo(before - 1);
  });

  it('ein gehaltenes Geschenk bleibt in der Pause gefangen und liegt danach im Schnee', () => {
    const { ctx, step, press, panel } = play();
    const gift = ctx.gifts.spawnDroppedGift(
      'gold',
      pickGiftPalette('gold'),
      new THREE.Vector3(0, 0.5, -4)
    );
    ctx.gifts.getCollectibleGifts().forEach((g) => g !== gift && ctx.gifts.removeGift(g));
    key('KeyE');
    step(1);
    expect(gift.state).toBe('grabbed');

    key('Escape');
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }));
    key('KeyE');
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }));
    step(5);
    expect(gift.state).toBe('grabbed');

    press(panel, 'btn-pause-resume');
    step(3);
    expect(gift.state).toBe('resting');
  });

  it('die Taste am Controller öffnet die Pause', () => {
    const { ctx, status } = play();
    ctx.input.xr.onPauseButton?.();
    expect(status()).toEqual(PAUSED);
  });

  it('„Menü“ beendet Runde und Pause, ohne etwas einzutragen', () => {
    const { ctx, step, press, panel, status } = play();
    ctx.bus.emit('gift:saved', { giftType: 'normal', points: 100, totalSaved: 1 });
    const recorded = vi.fn();
    ctx.bus.on('round:recorded', recorded);
    key('Escape');
    press(panel, 'btn-pause-menu');
    expect(status()).toEqual(RUNNING);
    expect(ctx.menu.panel.isVisible()).toBe(true);
    step(180);
    expect(recorded).not.toHaveBeenCalled();
    expect(ctx.store.getHighscores('snowflake', 4)).toEqual([]);
    expect(ctx.store.getActivePlayer().roundsPlayed).toBe(0);
  });

  it('„Neu starten“ beginnt die Runde von vorn', () => {
    const { ctx, step, press, panel, status, timeLeft } = play(20);
    ctx.bus.emit('gift:saved', { giftType: 'normal', points: 100, totalSaved: 1 });
    key('Escape');
    press(panel, 'btn-pause-restart');
    expect(status()).toEqual(RUNNING);
    expect(ctx.score.getScore()).toBe(0);
    step(1);
    expect(timeLeft()).toBeCloseTo(169);
  });

  it('„Neu starten“ gibt alles frei, auch wenn stattdessen die Übung beginnt', () => {
    const { ctx, press, panel, status } = play();
    ctx.screens.setRoundGate(() => {
      ctx.stateMachine.transition('TUTORIAL');
      return true;
    });
    key('Escape');
    press(panel, 'btn-pause-restart');
    expect(status()).toEqual(RUNNING);
  });

  it('hält auch im Boss-Finale und nach dem Boss-Sieg an', () => {
    const { ctx, step, press, panel, status, timeLeft } = play();
    ctx.screens.skipToBoss();
    step(2);
    for (const prepare of [
      () => undefined,
      () => ctx.bus.emit('boss:defeated', { bonusPoints: 1 }),
    ]) {
      prepare();
      step(1);
      const before = timeLeft();
      key('Escape');
      step(20);
      expect(timeLeft()).toBe(before);
      expect(ctx.stateMachine.state).toBe('BOSS');
      press(panel, 'btn-pause-resume');
      expect(status()).toEqual(RUNNING);
    }
  });

  it.each(['MENU', 'TUTORIAL', 'ROUND_END', 'PASS_HEADSET'] as const)(
    'ein verdeckter Tab öffnet in %s keine Tafel',
    (state) => {
      const { ctx, status } = play();
      ctx.screens.openMainMenu();
      ctx.stateMachine.transition(state);
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      document.dispatchEvent(new Event('visibilitychange'));
      ctx.input.xr.onPauseButton?.();
      expect(status()).toEqual(RUNNING);
    }
  );

  it('ESC führt aus der Übung weiter ins Menü', () => {
    const { ctx, status } = play();
    ctx.stateMachine.transition('TUTORIAL');
    key('Escape');
    expect(ctx.stateMachine.state).toBe('MENU');
    expect(status()).toEqual(RUNNING);
  });

  it('Brille ab und wieder auf: Das Spiel wartet, die Tafel richtet sich neu aus', () => {
    const { ctx, step, panel, status } = play();
    const session = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    vi.spyOn(ctx.engine.renderer.xr, 'getSession').mockReturnValue(session as unknown as XRSession);
    ctx.bus.emit('xr:session-start', { mode: 'vr' });
    const report = (visibilityState: string) => {
      session.visibilityState = visibilityState;
      session.dispatchEvent(new Event('visibilitychange'));
    };

    // The headset lies on the table when the pause starts.
    ctx.engine.camera.position.y = 0.6;
    report('hidden');
    expect(status()).toEqual(PAUSED);
    expect(panel.group.position.y).toBeCloseTo(1.0);

    report('visible');
    ctx.engine.camera.position.y = 1.3;
    step(1);
    expect(status()).toEqual(PAUSED);
    expect(panel.group.position.y).toBeCloseTo(1.25);
    ctx.engine.camera.position.y = 1.5;
    step(1);
    expect(panel.group.position.y).toBeCloseTo(1.25);
  });

  it('zeigt die Knöpfe nach einem Sprachwechsel auf Polnisch', () => {
    const { panel } = play();
    key('Escape');
    const labels = vi.spyOn(panel, 'addButton');
    i18n.setLanguage('pl');
    const shown = labels.mock.calls.map((call) => call[5]).join(' ');
    for (const word of ['Dalej', 'Od nowa', 'Menu']) expect(shown).toContain(word);
  });

  describe('Abkürzungen zum Ausprobieren', () => {
    it.each([
      [true, 'BOSS', 1],
      [false, 'PLAYING', 0],
    ] as const)('B und T wirken nur beim Entwickeln (%s)', (dev, state, turbos) => {
      vi.stubEnv('DEV', dev);
      const { ctx } = play();
      const turbo = vi.spyOn(ctx.launcher, 'activateTurbo');
      key('KeyT');
      key('KeyB');
      expect(turbo).toHaveBeenCalledTimes(turbos);
      expect(ctx.stateMachine.state).toBe(state);
    });

    it('den Boss-Knopf sehen Kinder nie', () => {
      vi.stubEnv('DEV', false);
      const { dom } = play();
      expect(dom.btnBoss.classList.contains('hidden')).toBe(true);
    });

    it('der Boss-Knopf verschwindet, sobald der Boss da ist', () => {
      const { dom, step } = play();
      expect(dom.btnBoss.classList.contains('hidden')).toBe(false);
      step(105);
      expect(dom.btnBoss.classList.contains('hidden')).toBe(true);
    });
  });
});

describe('Tafelhöhe', () => {
  it.each([
    [0.8, 1.0],
    [1.25, 1.2],
    [1.9, 1.6],
  ])('Augen auf %f m ergeben die Tafelmitte auf %f m', (eyeY, centerY) => {
    const position = new THREE.Vector3(0.3, 1.48, -2);
    const panel = new VRPanel({ name: 'Test', widthMeters: 1, heightMeters: 1, position });
    panel.alignToEyeHeight(eyeY);
    expect(panel.group.position.x).toBe(0.3);
    expect(panel.group.position.y).toBeCloseTo(centerY);
    expect(panel.group.position.z).toBe(-2);
  });
});
