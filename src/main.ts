import './style.css';
import { createGame } from './app/createGame';
import { installDevHook } from './app/devHook';
import { getDom } from './app/dom';
import { loadFonts } from './app/fonts';
import { showStartFailure } from './app/startFailure';

async function start(): Promise<void> {
  await loadFonts();
  const game = createGame(getDom());
  if (import.meta.env.DEV) installDevHook(game);
  game.engine.start();
}

start().catch(showStartFailure);
