import { expect, it } from 'vitest';
import { createRound } from './helpers/round';

it('spielt eine Runde bis zum Ende', () => {
  const r = createRound();
  r.director.startNewRound();
  r.step(171);
  expect(r.stateMachine.state).toBe('ROUND_END');
});

it('besiegt den Boss über das registrierte Ziel', () => {
  const r = createRound();
  let defeated = 0;
  r.bus.on('boss:defeated', () => defeated++);
  r.director.startNewRound();
  r.director.skipToBoss();
  r.step(3);
  r.hitBoss(20);
  expect(defeated).toBe(1);
});
