import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { RoundResult } from '../src/gameplay/ScoreManager';
import { createRound, type RoundHarness } from './helpers/round';

/** Drops a present in front of the player and gives it a second to land. */
function dropGift(r: RoundHarness) {
  const gift = r.gifts.spawnDroppedGift(
    'normal',
    { boxColor: 0xff4d6d, ribbonColor: 0xffd166 },
    new THREE.Vector3(0, 0.5, -3)
  );
  r.step(1);
  return gift;
}

function countSaves(r: RoundHarness): () => number {
  let saves = 0;
  r.bus.on('gift:saved', () => saves++);
  return () => saves;
}

function tapLasso(r: RoundHarness): void {
  r.pressLasso();
  r.releaseLasso();
}

it('lässt nach spätem Boss-Sieg volle 14 s fürs Mega-Geschenk', () => {
  const r = createRound('snowflake');
  r.director.startNewRound();
  r.director.skipToBoss();
  r.step(62); // 167 of 170 s
  r.hitBoss(9);
  r.step(13.5);
  expect(r.director.isRunning()).toBe(true);
  expect(r.director.getTimeRemainingSeconds()).toBeGreaterThan(0);
  r.step(1);
  expect(r.director.isRunning()).toBe(false);
});

it('zeigt nach dem Boss-Sieg nur noch die Frist', () => {
  const r = createRound('snowflake');
  r.director.startNewRound();
  r.director.skipToBoss();
  r.step(3);
  r.hitBoss(9);
  expect(r.director.getTimeRemainingSeconds()).toBeCloseTo(14, 1);
  r.step(13.5);
  expect(r.director.isRunning()).toBe(true);
  expect(r.director.getTimeRemainingSeconds()).toBeCloseTo(0.5, 1);
  r.step(1); // the grace period ends the round although round time is left
  expect(r.director.isRunning()).toBe(false);
});

it('gibt die volle Frist auch bei Boss-Sieg in letzter Sekunde', () => {
  const r = createRound('snowflake');
  r.director.startNewRound();
  r.director.skipToBoss();
  r.step(64.9); // 169.9 of 170 s
  r.hitBoss(9);
  expect(r.director.getTimeRemainingSeconds()).toBeCloseTo(14, 1);
  r.step(13.8);
  expect(r.director.isRunning()).toBe(true);
  r.step(0.4);
  expect(r.director.isRunning()).toBe(false);
});

it('beendet die Runde mit spät gerettetem Mega-Geschenk und zählt es', () => {
  const r = createRound('snowflake');
  let result: RoundResult | undefined;
  r.director.setRoundFinishedHandler((res) => (result = res));
  r.director.startNewRound();
  r.director.skipToBoss();
  r.step(64);
  r.hitBoss(9);
  r.step(6); // past the regular 170 s
  tapLasso(r);
  r.step(2);
  expect(r.stateMachine.state).toBe('ROUND_END');
  expect(result?.megaGiftSaved).toBe(true);
  expect(result?.giftsSaved).toBe(1);
  expect(result?.score).toBe(r.score.getScore());
});

it('rettet ein kurz vor Fristende geworfenes Mega-Geschenk noch', () => {
  const r = createRound('snowflake');
  let result: RoundResult | undefined;
  r.director.setRoundFinishedHandler((res) => (result = res));
  r.director.startNewRound();
  r.director.skipToBoss();
  r.step(3);
  r.hitBoss(9);
  r.step(13.8);
  tapLasso(r); // still reeling in when the 14 s are up
  r.step(0.3);
  expect(r.director.isRunning()).toBe(true);
  expect(r.director.getTimeRemainingSeconds()).toBe(0);
  r.step(1.7);
  expect(r.director.isRunning()).toBe(false);
  expect(result?.megaGiftSaved).toBe(true);
  expect(result?.giftsSaved).toBe(1);
});

it('wartet auf ein nur gehaltenes Mega-Geschenk höchstens 2 s', () => {
  const r = createRound('snowflake');
  r.director.startNewRound();
  r.director.skipToBoss();
  r.step(3);
  r.hitBoss(9);
  r.step(13);
  r.pressLasso(); // held, never released
  r.step(3.1);
  expect(r.director.isRunning()).toBe(false);
});

it('wartet auch auf ein fliegendes Mega-Geschenk höchstens 2 s', () => {
  const r = createRound('snowflake');
  r.director.startNewRound();
  r.director.skipToBoss();
  r.step(3);
  r.hitBoss(9);
  const mega = r.gifts.getCollectibleGifts().find((gift) => gift.type === 'mega')!;
  r.step(13.5);
  mega.state = 'thrown'; // thrown far past the sleigh, it never arrives
  mega.group.position.set(40, 30, 0);
  r.step(2);
  expect(r.director.isRunning()).toBe(true);
  r.step(0.6);
  expect(r.director.isRunning()).toBe(false);
});

it('zählt nach Rundenende keine Punkte mehr', () => {
  const r = createRound('snowflake');
  r.director.startNewRound();
  r.director.skipToBoss();
  r.step(3);
  r.hitBoss(9);
  r.step(15);
  const before = r.score.getScore();
  tapLasso(r);
  r.step(3);
  expect(r.score.getScore()).toBe(before);
});

it('zählt ein beim Rundenende noch fliegendes Geschenk nicht mehr', () => {
  const r = createRound('snowflake');
  const saves = countSaves(r);
  r.director.startNewRound();
  r.step(168.5);
  const gift = dropGift(r);
  tapLasso(r);
  r.step(0.4);
  expect(gift.state).toBe('thrown');
  expect(r.director.isRunning()).toBe(true);
  const before = r.score.getScore();
  r.step(3);
  expect(r.director.isRunning()).toBe(false);
  expect(saves()).toBe(0);
  expect(r.score.getScore()).toBe(before);
});

it('zählt nach dem Mega-Geschenk kein gleichzeitig ankommendes Geschenk', () => {
  const r = createRound('snowflake');
  const saves = countSaves(r);
  r.director.startNewRound();
  const drop = r.sleigh.getDropZoneWorldPosition(new THREE.Vector3());
  for (const type of ['mega', 'normal'] as const) {
    const gift = r.gifts.spawnDroppedGift(type, { boxColor: 0, ribbonColor: 0 }, drop);
    gift.velocity.set(0, 0, 0);
    gift.state = 'thrown';
  }
  r.step(0.05);
  expect(saves()).toBe(1);
  expect(r.score.getGiftsSaved()).toBe(1);
});

it('lässt nach dem Abbruch in der neuen Runde wieder das Lasso zu', () => {
  const r = createRound('snowflake');
  const saves = countSaves(r);
  r.director.startNewRound();
  dropGift(r);
  r.pressLasso();
  r.director.stopRound();
  const idle = dropGift(r);
  tapLasso(r);
  expect(idle.state).not.toBe('grabbed');

  r.director.startNewRound();
  dropGift(r);
  tapLasso(r);
  r.step(2);
  expect(saves()).toBe(1);
});

it('lässt nach dem Rundenende in der neuen Runde wieder das Lasso zu', () => {
  const r = createRound('snowflake');
  const saves = countSaves(r);
  r.director.startNewRound();
  r.step(171);
  r.director.startNewRound();
  dropGift(r);
  tapLasso(r);
  r.step(2);
  expect(saves()).toBe(1);
});

it('holt den besiegten Boss in der Schlussfrist nicht zurück', () => {
  const r = createRound('snowflake');
  r.director.startNewRound();
  r.director.skipToBoss();
  r.step(30);
  r.hitBoss(9);
  r.director.skipToBoss();
  expect(r.boss.isActive()).toBe(false);
  r.step(14.5);
  expect(r.director.isRunning()).toBe(false);
});
