import { i18n } from '../i18n';
import type { GameContext } from './GameContext';

/** `window.__game` for the browser tests in e2e/. Only installed in dev mode. */
export function installDevHook(ctx: GameContext): void {
  Object.assign(window, {
    __game: {
      ctx,
      ...ctx,
      waveDirector: ctx.waves,
      scoreManager: ctx.score,
      snowmanBoss: ctx.boss,
      starLasso: ctx.lasso,
      passthroughMode: ctx.passthrough,
      vrKeyboard: ctx.screens.keyboard,
      mainMenuUI: ctx.menu,
      i18n,
      startXR: (mode: 'vr' | 'ar') => ctx.screens.startXR(mode),
      startRound: () => ctx.screens.startRound(),
      openMainMenu: () => ctx.screens.openMainMenu(),
    },
  });
}
