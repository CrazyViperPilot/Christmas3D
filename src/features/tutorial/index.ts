import type { GameContext } from '../../app/GameContext';
import { i18n } from '../../i18n';
import type { Feature } from '../Feature';
import { TutorialFlow } from './TutorialFlow';

/** Starts by itself for new players, for everybody else from the menu. */
export function connectTutorial(ctx: GameContext): TutorialFlow {
  const flow = new TutorialFlow(ctx);
  ctx.screens.setRoundGate((player) => flow.takeOverRound(player));
  ctx.menu.setSideButton('left', {
    label: () => i18n.t.tutorialPractice,
    onClick: () => flow.start('menu'),
  });
  return flow;
}

export const tutorial: Feature = { init: (ctx) => void connectTutorial(ctx) };
