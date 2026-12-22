import { expect, it, vi } from 'vitest';
import { createTestGame } from './helpers/game';
import * as THREE from 'three';
import { i18n } from '../src/i18n';

it('der letzte Treffer zeigt nur „Boss besiegt“, alle anderen ihren eigenen Text', () => {
  const { ctx, dom, step } = createTestGame();
  dom.btnDesktop.click();
  ctx.screens.startRound();
  ctx.waves.skipToBoss();
  step(3);
  const { aimTarget } = ctx.boss as unknown as { aimTarget: { onHit(point: THREE.Vector3): void } };
  const spawn = vi.spyOn(ctx.popups, 'spawn');
  const vibrate = vi.spyOn(ctx.input, 'pulseLauncherHaptic');
  const bonus = vi.fn();
  ctx.bus.on('boss:defeated', bonus);

  let texts: string[] = [];
  while (!ctx.boss.isDefeated()) {
    spawn.mockClear();
    vibrate.mockClear();
    aimTarget.onHit(new THREE.Vector3(0, 1, -8));
    texts = spawn.mock.calls.map(([, text]) => text);
    // The sleigh shows the combo at the same time, but in a place of its own
    texts = texts.filter((text) => text !== i18n.t.popupCombo(ctx.score.getCombo()));
    expect(texts).toHaveLength(1);
  }
  const { bonusPoints } = bonus.mock.calls[0][0];
  expect(texts).toEqual([i18n.t.popupBossDefeated(bonusPoints)]);
  expect(vibrate).toHaveBeenCalledTimes(2);
});
