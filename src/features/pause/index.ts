import type { GameContext } from '../../app/GameContext';
import type { Feature } from '../Feature';
import { dropHeldGift } from './dropHeldGift';
import { PauseLogic } from './PauseLogic';
import { PausePanel } from './PausePanel';

function init(ctx: GameContext): void {
  const { bus, engine, screens, input, audio, stateMachine } = ctx;

  const logic = new PauseLogic((paused) => {
    engine.setGameplayPaused(paused);
    audio.setPaused(paused);
    input.setToolsLocked(paused);
    if (paused) {
      pausePanel.place(ctx.passthrough.isActive());
      screens.show(panel);
    } else {
      panel.setVisible(false);
      ctx.hud.updateVisibility();
    }
  });

  const pausePanel = new PausePanel({
    onResume: () => logic.resume(),
    onRestart: () => {
      // The state stays PLAYING, so nothing else would end the pause.
      logic.resume();
      screens.startRound();
    },
    onMenu: () => screens.openMainMenu(),
  });
  const { panel } = pausePanel;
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
  };
  document.addEventListener('visibilitychange', reportVisibility);
  bus.on('xr:session-start', () => {
    engine.renderer.xr.getSession()?.addEventListener('visibilitychange', reportVisibility);
  });

  engine.addUpdatable(() => input.xr.pollPauseButton(), 'always');
}

/** Lets a round stand still: by button or key, or because nobody is looking. */
export const pause: Feature = { init };
