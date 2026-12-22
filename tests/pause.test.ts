import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestGame } from './helpers/game';
import * as THREE from 'three';
import { pickGiftPalette } from '../src/gameplay/Gift';
import { i18n } from '../src/i18n';
import type { VRPanel } from '../src/ui/VRPanel';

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
    const panel = [...(ctx.screens as unknown as { panels: Map<VRPanel, unknown> }).panels.keys()].find(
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

  it('Brille ab und wieder auf: Das Spiel wartet auf „Weiter“', () => {
    const { ctx, step, status } = play();
    const session = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    vi.spyOn(ctx.engine.renderer.xr, 'getSession').mockReturnValue(session as unknown as XRSession);
    ctx.bus.emit('xr:session-start', { mode: 'vr' });
    for (const visibilityState of ['hidden', 'visible']) {
      session.visibilityState = visibilityState;
      session.dispatchEvent(new Event('visibilitychange'));
      step(1);
      expect(status()).toEqual(PAUSED);
    }
  });

  it('steht im Wohnzimmer vor den Kobolden, in der Winterlandschaft weiter weg', () => {
    const { ctx, press, panel } = play();
    key('Escape');
    expect(panel.group.position.z).toBe(-2);
    press(panel, 'btn-pause-resume');
    ctx.passthrough.setEnabled(true);
    key('Escape');
    // Runners come as close as 1.8 m there.
    expect(panel.group.position.z).toBeGreaterThan(-1.6);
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
