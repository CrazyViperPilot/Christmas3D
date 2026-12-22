import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestGame } from './helpers/game';
import * as THREE from 'three';
import { VRPanel } from '../src/ui/VRPanel';

const games: (() => void)[] = [];

// Every game listens on the same window; put the old ones back on their landing page.
afterEach(() => {
  games.splice(0).forEach((end) => end());
  vi.restoreAllMocks();
});

function createPanelGame() {
  const game = createTestGame();
  const { ctx } = game;
  games.push(() => ctx.screens.showLanding());
  const screens = ctx.screens as unknown as Record<'summary' | 'passHeadset', { panel: VRPanel }>;

  /** Pulls the trigger, aiming at a button; true means that it did not become a shot. */
  const shootAt = (panel: VRPanel, buttonId: string): boolean => {
    const { buttons } = panel as unknown as {
      buttons: { id: string; x: number; y: number; w: number; h: number }[];
    };
    const button = buttons.find(({ id }) => id === buttonId)!;
    const { widthMeters, heightMeters } = sizeOf(panel);
    const target = panel.group.localToWorld(
      new THREE.Vector3(
        ((button.x + button.w / 2) / panel.canvasWidth - 0.5) * widthMeters,
        (0.5 - (button.y + button.h / 2) / panel.canvasHeight) * heightMeters,
        0
      )
    );
    const origin = new THREE.Vector3(0, 1.4, 0);
    const ray = { origin, direction: target.sub(origin).normalize() };
    return (ctx.input as any).uiClickInterceptor(ray);
  };
  return { ...game, shootAt, summary: screens.summary.panel, pass: screens.passHeadset.panel };
}

function sizeOf(panel: VRPanel): { widthMeters: number; heightMeters: number } {
  const { panelWidthMeters, panelHeightMeters } = panel as unknown as Record<string, number>;
  return { widthMeters: panelWidthMeters, heightMeters: panelHeightMeters };
}

function newPanel(onClick: () => void = () => undefined): VRPanel {
  const position = new THREE.Vector3(0.2, 1.48, -2);
  const panel = new VRPanel({ name: 'Test', widthMeters: 2, heightMeters: 1, position });
  panel.setRenderer(() => panel.addButton('all', 0, 0, 1280, 768, 'x', onClick, { bg: '#000' }));
  return panel;
}

const pressKey = (code: string) =>
  window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true }));

describe('Schutz vor versehentlichen Klicks', () => {
  it('ein Schuss beim Rundenende drückt keinen Knopf, ein späterer Klick schon', () => {
    const { ctx, step, shootAt, summary } = createPanelGame();
    const shots = vi.fn();
    ctx.input.onFire(shots);
    ctx.screens.startRound();
    while (!summary.isVisible()) step(0.05);

    expect(shootAt(summary, 'btn-menu')).toBe(true);
    step(0.4);
    expect(shootAt(summary, 'btn-menu')).toBe(true);
    expect(summary.isVisible()).toBe(true);

    step(0.15);
    expect(shootAt(summary, 'btn-menu')).toBe(true);
    expect(ctx.menu.panel.isVisible()).toBe(true);
    expect(shots).not.toHaveBeenCalled();
  });

  it('gilt auch für die Pause', () => {
    const { ctx, step, shootAt } = createPanelGame();
    ctx.screens.startRound();
    step(1);
    ctx.input.xr.onPauseButton?.();
    const panels = (ctx.screens as unknown as { panels: Map<VRPanel, unknown> }).panels;
    const pause = [...panels.keys()].find((p) => p.isVisible())!;
    shootAt(pause, 'btn-pause-menu');
    expect(ctx.waves.isRunning()).toBe(true);
    step(0.55);
    shootAt(pause, 'btn-pause-menu');
    expect(ctx.waves.isRunning()).toBe(false);
  });

  it('von Tafel zu Tafel geht es ohne Warten', () => {
    const { ctx, step, shootAt } = createPanelGame();
    const back = newPanel(() => ctx.screens.openMainMenu());
    ctx.screens.registerPanel(back);
    ctx.menu.setSideButton('right', { label: () => 'x', onClick: () => ctx.screens.show(back) });
    ctx.screens.openMainMenu();
    step(1);
    for (let i = 0; i < 2; i++) {
      shootAt(ctx.menu.panel, 'btn-side-right');
      expect(back.isVisible()).toBe(true);
      shootAt(back, 'all');
      expect(ctx.menu.panel.isVisible()).toBe(true);
    }
  });

  it('ein Doppelklick auf „Brille weitergeben“ startet nicht schon die nächste Runde', () => {
    const { ctx, step, shootAt, summary, pass } = createPanelGame();
    ctx.screens.startRound();
    while (!summary.isVisible()) step(0.05);
    step(1);
    shootAt(summary, 'btn-pass-headset');
    shootAt(pass, 'btn-confirm-pass');
    expect(ctx.stateMachine.state).toBe('PASS_HEADSET');
    step(0.55);
    shootAt(pass, 'btn-confirm-pass');
    expect(ctx.stateMachine.state).toBe('PLAYING');
  });

  it('ein Schild im Spiel lässt Schüsse daneben durch, seinen Knopf schützt es', () => {
    const { ctx, step, shootAt } = createPanelGame();
    const onClick = vi.fn();
    const sign = newPanel(onClick);
    ctx.screens.registerPanel(sign, { blocksShots: false });
    ctx.screens.show(sign);
    const away = { origin: new THREE.Vector3(), direction: new THREE.Vector3(0, 0, 1) };
    expect((ctx.input as any).uiClickInterceptor(away)).toBe(false);
    expect(shootAt(sign, 'all')).toBe(true);
    expect(onClick).not.toHaveBeenCalled();
    step(0.55);
    shootAt(sign, 'all');
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe('Höhe aller Tafeln', () => {
  function putOnHeadset(game: ReturnType<typeof createPanelGame>) {
    const { ctx } = game;
    const { xr } = ctx.engine.renderer;
    const session = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    vi.spyOn(xr, 'getSession').mockReturnValue(session as unknown as XRSession);
    xr.isPresenting = true;
    // The engine starts every session like this; the first drawn frame brings the real pose.
    ctx.engine.camera.position.set(0, 0, 0);
    ctx.bus.emit('xr:session-start', { mode: 'vr' });
    return (visibilityState: string) => {
      session.visibilityState = visibilityState;
      session.dispatchEvent(new Event('visibilitychange'));
    };
  }

  it('wartet nach dem VR-Start auf die Kopfhöhe und folgt dem Kopf danach nicht', () => {
    const game = createPanelGame();
    const { ctx, step } = game;
    const { position } = ctx.menu.panel.group;
    putOnHeadset(game);
    ctx.screens.openMainMenu();
    step(0.1);
    expect(position.y).toBeCloseTo(1.48);

    ctx.engine.camera.position.y = 1.25;
    step(0.05);
    expect(position.y).toBeCloseTo(1.2);
    ctx.engine.camera.position.y = 1.5;
    step(1);
    expect(position.y).toBeCloseTo(1.2);
  });

  it('gilt für jede Tafel, auch die Tastatur, und lässt Seite und Abstand in Ruhe', () => {
    const game = createPanelGame();
    const { ctx, press } = game;
    putOnHeadset(game);
    ctx.engine.camera.position.y = 1.15;
    const panel = newPanel();
    ctx.screens.registerPanel(panel);
    ctx.screens.show(panel);
    expect(panel.group.position.toArray()).toEqual([0.2, expect.closeTo(1.1), -2]);

    ctx.screens.openMainMenu();
    press(ctx.menu.panel, 'btn-rename-player');
    expect(ctx.screens.keyboard.panel.group.position.y).toBeCloseTo(1.1);
  });

  it('richtet sich nach dem Aufsetzen neu aus und schützt so lange vor Klicks', () => {
    const game = createPanelGame();
    const { ctx, step, shootAt } = game;
    const report = putOnHeadset(game);
    const onClick = vi.fn();
    const panel = newPanel(onClick);
    ctx.screens.registerPanel(panel);
    // The headset lies on the table.
    ctx.engine.camera.position.y = 0.6;
    ctx.screens.show(panel);
    step(1);
    expect(panel.group.position.y).toBeCloseTo(1.0);

    report('hidden');
    report('visible');
    ctx.engine.camera.position.y = 1.3;
    shootAt(panel, 'all');
    expect(onClick).not.toHaveBeenCalled();
    step(0.55);
    expect(panel.group.position.y).toBeCloseTo(1.25);
    shootAt(panel, 'all');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('am PC bleibt die gewohnte Höhe, auch nach einer VR-Sitzung', () => {
    const game = createPanelGame();
    const { ctx, dom } = game;
    dom.btnDesktop.click();
    expect(ctx.menu.panel.group.position.y).toBeCloseTo(1.48);
    putOnHeadset(game);
    ctx.engine.camera.position.y = 1.0;
    ctx.screens.openMainMenu();
    expect(ctx.menu.panel.group.position.y).toBeCloseTo(1.0);

    ctx.engine.renderer.xr.isPresenting = false;
    ctx.bus.emit('xr:session-end');
    dom.btnDesktop.click();
    expect(ctx.menu.panel.group.position.y).toBeCloseTo(1.48);
  });

  it('Schilder im Spiel behalten ihre eigene Höhe', () => {
    const game = createPanelGame();
    putOnHeadset(game);
    game.ctx.engine.camera.position.y = 1.15;
    const sign = newPanel();
    game.ctx.screens.registerPanel(sign, { blocksShots: false });
    sign.group.position.y = 2.1;
    game.ctx.screens.show(sign);
    expect(sign.group.position.y).toBe(2.1);
  });
});

describe('ESC führt Schritt für Schritt zurück', () => {
  it('von einer Nebentafel ins 3D-Menü und erst von dort auf die Startseite', () => {
    const { ctx, dom } = createPanelGame();
    dom.btnDesktop.click();
    const album = newPanel();
    ctx.screens.registerPanel(album);
    ctx.screens.show(album);
    const landingOpen = () => !dom.overlay.classList.contains('hidden');

    pressKey('Escape');
    expect(ctx.menu.panel.isVisible()).toBe(true);
    expect(landingOpen()).toBe(false);
    pressKey('Escape');
    expect(landingOpen()).toBe(true);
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
