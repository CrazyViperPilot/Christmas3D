import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestGame } from './helpers/game';
import * as THREE from 'three';
import { i18n } from '../src/i18n';
import { MainMenuUI } from '../src/ui/MainMenuUI';
import { VRPanel } from '../src/ui/VRPanel';

afterEach(() => i18n.setLanguage('de'));

const newPanel = () => new VRPanel({ name: 'Test', widthMeters: 2, heightMeters: 1 });
const missPanels = { origin: new THREE.Vector3(), direction: new THREE.Vector3(0, 0, 1) };
const click = (ctx: any, ray: unknown) => ctx.input.uiClickInterceptor(ray);

describe('Bildschirme', () => {
  it('zeigt immer nur eine Tafel', () => {
    const { ctx, dom } = createTestGame();
    dom.btnDesktop.click();
    expect(ctx.menu.panel.isVisible()).toBe(true);

    const panel = newPanel();
    ctx.screens.registerPanel(panel);
    expect(panel.isVisible()).toBe(false);
    ctx.screens.show(panel);
    expect(panel.isVisible()).toBe(true);
    expect(ctx.menu.panel.isVisible()).toBe(false);

    ctx.screens.openMainMenu();
    expect(panel.isVisible()).toBe(false);
    expect(ctx.menu.panel.isVisible()).toBe(true);
  });

  it('hält Schüsse nur bei Tafeln auf, die das Spiel unterbrechen', () => {
    const { ctx } = createTestGame();
    const [menu, sign] = [newPanel(), newPanel()];
    ctx.screens.registerPanel(menu);
    ctx.screens.registerPanel(sign, { blocksShots: false });
    expect(click(ctx, missPanels)).toBe(false);
    ctx.screens.show(sign);
    expect(click(ctx, missPanels)).toBe(false);
    ctx.screens.show(menu);
    expect(click(ctx, missPanels)).toBe(true);
  });

  it('gibt Tafeln ohne Schusssperre trotzdem ihre Klicks', () => {
    const { ctx, step } = createTestGame();
    const sign = newPanel();
    const onClick = vi.fn();
    sign.setRenderer(() => sign.addButton('all', 0, 0, 1280, 768, 'x', onClick, { bg: '#000' }));
    sign.group.position.set(0, 0, -2);
    ctx.screens.registerPanel(sign, { blocksShots: false });
    ctx.screens.show(sign);
    step(0.55);
    const ray = { origin: new THREE.Vector3(), direction: new THREE.Vector3(0, 0, -1) };
    expect(click(ctx, ray)).toBe(true);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('fragt vor jeder Runde das Tor und startet nur, wenn es offen ist', () => {
    const { ctx } = createTestGame();
    const gate = vi.fn(() => true);
    ctx.screens.setRoundGate(gate);
    ctx.screens.openMainMenu();
    ctx.screens.startRound();
    expect(gate).toHaveBeenCalledWith(ctx.store.getActivePlayer());
    expect(ctx.waves.isRunning()).toBe(false);
    expect(ctx.menu.panel.isVisible()).toBe(false);

    gate.mockReturnValue(false);
    ctx.screens.startRound();
    expect(ctx.waves.isRunning()).toBe(true);
  });

  it('beendet auf der Startseite die Runde und ihre Musik', () => {
    const { ctx, dom } = createTestGame();
    dom.btnDesktop.click();
    ctx.screens.startRound();
    ctx.screens.showLanding();
    expect(ctx.stateMachine.state).toBe('MENU');
    expect(ctx.waves.isRunning()).toBe(false);
    expect(dom.overlay.classList.contains('hidden')).toBe(false);
  });

  it('meldet die gespeicherte Runde, sobald die Ergebnistafel offen ist', () => {
    const { ctx, step } = createTestGame();
    const seen: unknown[] = [];
    ctx.bus.on('round:recorded', ({ player, result, teamGoalReachedNow }) =>
      seen.push([
        player.roundsPlayed,
        result.awardId,
        teamGoalReachedNow,
        ctx.engine.scene.getObjectByName('RoundSummaryVRPanel')!.visible,
      ])
    );
    ctx.screens.startRound();
    step(175);
    expect(seen).toEqual([[1, 'christmas-rescuer', false, true]]);
  });
});

describe('Werkzeuge und Fadenkreuz am PC', () => {
  const inHand = ({ ctx, dom }: ReturnType<typeof createTestGame>) => [
    ctx.launcher.toolGroup.visible,
    ctx.lasso.toolGroup.visible,
    !dom.crosshair.classList.contains('hidden'),
  ];

  it('sind beim Üben da, auch wenn das Schild schon vorher offen war', () => {
    const game = createTestGame();
    const { ctx, dom } = game;
    dom.btnDesktop.click();
    const sign = newPanel();
    ctx.screens.registerPanel(sign, { blocksShots: false });
    ctx.screens.show(sign);
    expect(inHand(game)).toEqual([false, false, false]);
    ctx.stateMachine.transition('TUTORIAL');
    expect(inHand(game)).toEqual([true, true, true]);
  });

  it('das Fadenkreuz ist wieder da, wenn eine angehaltene Runde neu beginnt', () => {
    const { ctx, dom } = createTestGame();
    dom.btnDesktop.click();
    ctx.screens.startRound();
    ctx.engine.setGameplayPaused(true);
    ctx.hud.updateVisibility();
    expect(dom.crosshair.classList.contains('hidden')).toBe(true);
    ctx.screens.startRound();
    expect(dom.crosshair.classList.contains('hidden')).toBe(false);
  });

  it('das Fadenkreuz verschwindet, wenn mitten in der Runde VR startet', async () => {
    const { ctx, dom } = createTestGame();
    dom.btnDesktop.click();
    ctx.screens.startRound();
    expect(dom.crosshair.classList.contains('hidden')).toBe(false);
    vi.spyOn(ctx.engine, 'enterVR').mockImplementation(async () => {
      (ctx.engine.renderer.xr as { isPresenting: boolean }).isPresenting = true;
      return 'started';
    });
    await ctx.screens.startXR('vr');
    expect(dom.crosshair.classList.contains('hidden')).toBe(true);
  });
});

describe('Menüplätze neben dem Startknopf', () => {
  it('erscheinen erst, wenn jemand sie belegt, und rufen ihre Aktion auf', () => {
    const { ctx, press, has } = createTestGame();
    // A menu of its own: in the game's menu the features have already taken their places
    const menu = new MainMenuUI(ctx.store, {} as any);
    expect(has(menu.panel, 'btn-side-left')).toBe(false);
    const onClick = vi.fn();
    const label = vi.fn(() => i18n.t.menuRename);
    menu.setSideButton('left', { label, onClick });
    expect(has(menu.panel, 'btn-side-right')).toBe(false);
    press(menu.panel, 'btn-side-left');
    expect(onClick).toHaveBeenCalledOnce();

    label.mockClear();
    i18n.setLanguage('pl');
    expect(label).toHaveReturnedWith('Zmień imię');
  });
});

describe('Pause der Hauptschleife', () => {
  it('hält nur das Spiel an und lässt dessen Uhr nicht springen', () => {
    const { ctx, step } = createTestGame();
    const always = vi.fn();
    const gameplay = vi.fn();
    ctx.engine.addUpdatable(always, 'always');
    ctx.engine.addUpdatable(gameplay);
    ctx.screens.startRound();
    step(1);
    const timeLeft = ctx.waves.getTimeRemainingSeconds();

    ctx.engine.setGameplayPaused(true);
    step(5);
    expect(ctx.waves.getTimeRemainingSeconds()).toBe(timeLeft);
    expect(always).toHaveBeenCalledTimes(120);
    expect(gameplay).toHaveBeenCalledTimes(20);

    ctx.engine.setGameplayPaused(false);
    step(0.05);
    expect(gameplay.mock.lastCall![1]).toBeCloseTo(1.05);
    expect(always.mock.lastCall![1]).toBeCloseTo(6.05);
  });

  it('endet, wenn die Runde verlassen wird', () => {
    const { ctx } = createTestGame();
    ctx.screens.startRound();
    ctx.engine.setGameplayPaused(true);
    ctx.screens.openMainMenu();
    expect(ctx.engine.isGameplayPaused()).toBe(false);
  });
});

describe('Händigkeit', () => {
  it('gehört zum Profil und wird gespeichert', () => {
    const { ctx, press } = createTestGame();
    const [first, second] = ctx.store.getProfiles();
    ctx.screens.openMainMenu();
    press(ctx.menu.panel, 'toggle-hand');
    expect(ctx.input.getHandedness()).toBe('left');
    press(ctx.menu.panel, `profile-${second.id}`);
    expect(ctx.input.getHandedness()).toBe('right');
    press(ctx.menu.panel, `profile-${first.id}`);
    expect(ctx.input.getHandedness()).toBe('left');

    expect(createTestGame().ctx.input.getHandedness()).toBe('left');
  });
});
