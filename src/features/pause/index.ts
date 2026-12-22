import * as THREE from 'three';
import type { GameContext } from '../../app/GameContext';
import type { Feature } from '../Feature';
import { dropHeldGift } from './dropHeldGift';
import { PauseLogic } from './PauseLogic';
import { PausePanel } from './PausePanel';

/** Time for the headset to sit on the head again before the panel looks for the eyes. */
const SETTLE_SECONDS = 0.5;

function init(ctx: GameContext): void {
  const { bus, engine, screens, input, audio, stateMachine } = ctx;
  const eyes = new THREE.Vector3();
  let realignIn = 0;

  const alignPanel = (): void => {
    engine.camera.getWorldPosition(eyes);
    panel.alignToEyeHeight(eyes.y);
  };

  const logic = new PauseLogic((paused) => {
    engine.setGameplayPaused(paused);
    audio.setPaused(paused);
    input.setToolsLocked(paused);
    if (paused) {
      alignPanel();
      screens.show(panel);
    } else {
      realignIn = 0;
      panel.setVisible(false);
      ctx.hud.updateVisibility();
    }
  });

  const { panel } = new PausePanel({
    onResume: () => logic.resume(),
    onRestart: () => {
      // The state stays PLAYING, so nothing else would end the pause.
      logic.resume();
      screens.startRound();
    },
    onMenu: () => screens.openMainMenu(),
  });
  screens.registerPanel(panel);

  input.onLassoCancel(() => dropHeldGift(ctx.lasso, ctx.gifts));
  input.xr.onPauseButton = () => logic.pressButton();
  bus.on('state:changed', () => logic.setState(stateMachine.state));

  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented) return;
    if (e.code === 'Escape' || e.code === 'KeyP') logic.pressButton();
  });

  const reportVisibility = (): void => {
    const session = engine.renderer.xr.getSession();
    logic.reportVisibility(session?.visibilityState ?? null, document.hidden);
    // It may have been lying on a table, or a sister of another height wears it now.
    if (logic.isPaused && session?.visibilityState === 'visible') realignIn = SETTLE_SECONDS;
  };
  document.addEventListener('visibilitychange', reportVisibility);
  bus.on('xr:session-start', () => {
    engine.renderer.xr.getSession()?.addEventListener('visibilitychange', reportVisibility);
  });

  engine.addUpdatable((dt) => {
    input.xr.pollPauseButton();
    if (realignIn <= 0) return;
    realignIn -= dt;
    if (realignIn <= 0) alignPanel();
  }, 'always');
}

/** Lets a round stand still: by button or key, or because nobody is looking. */
export const pause: Feature = { init };
