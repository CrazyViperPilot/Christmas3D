import type { GameContext } from '../app/GameContext';

/** An optional part of the game that hooks itself in through the context. */
export interface Feature {
  /** Called once at startup, after everything in `ctx` has been created. */
  init(ctx: GameContext): void;
}
