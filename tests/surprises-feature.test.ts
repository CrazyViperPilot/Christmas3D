import { createTestGame } from './helpers/game';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '../src/i18n';
import { de, pl } from '../src/i18n/modules/surprises';

const at = { worldX: 9, worldY: 0, worldZ: -6 };

function startGame() {
  const { ctx, step } = createTestGame();
  const showHint = vi.spyOn(ctx.hud, 'showHint');
  ctx.screens.startRound();
  showHint.mockClear();
  return { ctx, step, hints: () => showHint.mock.calls.map(([text]) => text()) };
}

afterEach(() => {
  vi.restoreAllMocks();
  i18n.setLanguage('de');
});

describe('Hinweise der Überraschungen', () => {
  it('höchstens 8 Wörter in beiden Sprachen', () => {
    for (const text of [...Object.values(de), ...Object.values(pl)]) {
      expect(text.split(' ').length).toBeLessThanOrEqual(8);
    }
  });

  it('entkommene Kobolde melden sich höchstens alle 10 s auf dem Schild', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const { ctx, step, hints } = startGame();
    ctx.bus.emit('goblin:escaped', at);
    ctx.bus.emit('goblin:escaped', at);
    step(4);
    ctx.bus.emit('goblin:escaped', at);
    expect(hints()).toEqual([de.surprisesEscapedHint]);
    step(6.1);
    ctx.bus.emit('goblin:escaped', at);
    expect(hints()).toEqual([de.surprisesEscapedHint, de.surprisesEscapedHint]);
    i18n.setLanguage('pl');
    expect(hints()[0]).toBe(pl.surprisesEscapedHint);
  });

  it('beim Boss bleibt das Schild frei', () => {
    const { ctx, hints } = startGame();
    ctx.waves.skipToBoss();
    const before = hints().length;
    ctx.bus.emit('goblin:escaped', at);
    expect(hints()).toHaveLength(before);
  });

  it('die erste Sternschnuppe der Runde wird angesagt, jede klingelt', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { ctx, step, hints } = startGame();
    const appeared = vi.fn();
    ctx.bus.on('star:appeared', appeared);
    step(80);
    expect(appeared).toHaveBeenCalledTimes(2);
    expect(hints().filter((h) => h === de.surprisesStarHint)).toHaveLength(1);
  });

  it('eine gefangene Sternschnuppe bringt Turbo, Popup und Hinweis', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { ctx, step, hints } = startGame();
    const popup = vi.spyOn(ctx.popups, 'spawn');
    step(12);
    const star = ctx.engine.scene.getObjectByName('ShootingStar') as THREE.Object3D;
    expect(star.visible).toBe(true);
    const eyes = new THREE.Vector3(0, 1.42, 0);
    ctx.launcher.toolGroup.visible = false;
    ctx.launcher.tryFire(eyes, star.position.clone().sub(eyes).normalize());
    step(0.6);
    expect(star.visible).toBe(false);
    expect(ctx.launcher.isTurboActive()).toBe(true);
    expect(popup).toHaveBeenCalledWith(expect.anything(), de.surprisesStarCaughtPopup, expect.anything(), expect.anything());
    expect(hints()).toContain(de.surprisesStarCaughtHint);
    step(5);
    expect(ctx.launcher.isTurboActive()).toBe(false);
  });
});
