import './style.css';
import { createGame } from './app/createGame';
import { installDevHook } from './app/devHook';
import { getDom } from './app/dom';

const game = createGame(getDom());
if (import.meta.env.DEV) installDevHook(game);
game.engine.start();
