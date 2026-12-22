import * as THREE from 'three';
import { TURBO_SECONDS } from '../core/Config';
import { i18n } from '../i18n';
import { COLORS } from '../ui/theme';
import type { GameContext } from './GameContext';

/** Answers what happens in the round with popups, vibration, sky and hints. */
export function connectFeedback(ctx: GameContext): void {
  const { bus, stateMachine, input, popups, sleigh, boss, launcher, hud, world } = ctx;
  const position = new THREE.Vector3();

  bus.on('wave:changed', ({ phase }) => {
    if (phase === 3) {
      input.pulseLauncherHaptic(0.55, 110);
      input.pulseLassoHaptic(0.55, 110);
    }
    hud.showHint(() => [i18n.t.hintWave1, i18n.t.hintWave2, i18n.t.hintWave3][phase - 1]);
  });

  bus.on('goblin:hit', ({ isGolden, worldX, worldY, worldZ }) => {
    popups.spawn(
      position.set(worldX, worldY, worldZ),
      isGolden ? i18n.t.popupGold : i18n.t.popupHit,
      isGolden ? COLORS.gold : COLORS.mint,
      isGolden ? 1.15 : 0.92
    );
    input.pulseLauncherHaptic(isGolden ? 0.65 : 0.45, 65);
    hud.showHint(() => (isGolden ? i18n.t.hintGoldGoblinHit : i18n.t.hintGoblinHit));
  });

  bus.on('boss:hit', ({ hpRemaining, stage, stagePopped }) => {
    // The text about the victory follows at once and in the same place
    const isLastHit = hpRemaining === 0;
    boss.getPopupPosition(position);
    if (stagePopped) {
      input.pulseLauncherHaptic(0.75, 120);
      input.pulseLassoHaptic(0.55, 100);
      if (!isLastHit) {
        popups.spawn(position, stage === 2 ? i18n.t.popupBossHat : i18n.t.popupBossBall, COLORS.pink, 1.35);
      }
    } else if (!isLastHit) {
      popups.spawn(position, i18n.t.popupBoing, COLORS.ice, 1.0);
    }

    hud.showHint(() => {
      if (stage === 2 && hpRemaining > 0) return i18n.t.hintBossStage2;
      if (stage === 1 && hpRemaining > 0) return i18n.t.hintBossStage1;
      return i18n.t.hintBossHit(hpRemaining);
    });
  });

  bus.on('boss:defeated', ({ bonusPoints }) => {
    world.celebrate();
    input.pulseLauncherHaptic(0.85, 180);
    input.pulseLassoHaptic(0.85, 180);
    popups.spawn(boss.getPopupPosition(position), i18n.t.popupBossDefeated(bonusPoints), COLORS.gold, 1.5);
    hud.showHint(() => i18n.t.hintBossDefeated);
  });

  bus.on('gift:saved', ({ giftType, points, totalSaved }) => {
    sleigh.getDropZoneWorldPosition(position);
    if (stateMachine.state === 'TUTORIAL') {
      // Practice does not count, so no points here.
      popups.spawn(position, i18n.t.popupPracticeDone, COLORS.mint, 1.05);
    } else if (giftType === 'gold') {
      launcher.activateTurbo(TURBO_SECONDS);
      popups.spawn(position, i18n.t.popupTurbo, COLORS.gold, 1.3);
      input.pulseLauncherHaptic(0.7, 110);
      hud.showHint(() => i18n.t.hintGoldSaved);
    } else if (giftType === 'mega') {
      popups.spawn(position, i18n.t.popupMega(points), COLORS.red, 1.45);
      hud.showHint(() => i18n.t.hintMegaSaved);
    } else {
      popups.spawn(position, `+${points}`, COLORS.mint, 1.05);
      hud.showHint(() => i18n.t.hintGiftSaved(totalSaved));
    }
  });

  bus.on('combo:changed', ({ combo }) => {
    if (combo >= 4 && combo % 2 === 0) {
      sleigh.getDropZoneWorldPosition(position);
      position.y += 0.55;
      popups.spawn(position, i18n.t.popupCombo(combo), COLORS.pink, 1.2);
    }
    hud.refresh();
  });
}
