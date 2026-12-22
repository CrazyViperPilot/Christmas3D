import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { DIFFICULTIES, type DifficultyId } from '../src/core/Config';
import type { Gift } from '../src/gameplay/Gift';
import { createPath, type GoblinKind, type PathSample } from '../src/gameplay/goblinPaths';
import { createRoomLayout, createWinterLayout, type PlayLayout } from '../src/gameplay/PlayLayout';
import type { AimTarget } from '../src/gameplay/SnowballLauncher';
import { PassthroughMode } from '../src/world/PassthroughMode';
import { createRound, type RoundHarness } from './helpers/round';

const STEP = 0.05;
const CROSSING = ['runner', 'sledder'] as const;
const KINDS: GoblinKind[] = [...CROSSING, 'peeker'];
const LEVELS: DifficultyId[] = ['snowflake', 'pro'];

const room = createRoomLayout();
const winter = createWinterLayout([new THREE.Vector3(-5.8, 0, -5.2)]);

function walk(kind: GoblinKind, level: DifficultyId, layout: PlayLayout = room): PathSample[] {
  const path = createPath(kind, layout, DIFFICULTIES[level].goblinSpeedMultiplier, Math.random);
  const samples: PathSample[] = [];
  for (let age = 0; age < 60; age += STEP) {
    const out: PathSample = { position: new THREE.Vector3(), rotationY: 0, scale: 0 };
    if (!path.sample(age, out)) return samples;
    samples.push(out);
  }
  throw new Error('Der Weg endet nie');
}

function nearestPortal(position: THREE.Vector3): { index: number; distance: number } {
  const distances = room.portals.map((p) => p.distanceTo(position));
  const distance = Math.min(...distances);
  return { index: distances.indexOf(distance), distance };
}

function enterRoom(round: RoundHarness, layout: PlayLayout = room): void {
  for (const target of [round.goblins, round.gifts, round.boss, round.sleigh]) target.setLayout(layout);
}

const bossTarget = (round: RoundHarness): AimTarget =>
  [...round.targets].find((t) => t.id === 'snowman-boss') as AimTarget;

it('der Raum hat die geplanten Maße', () => {
  expect(room).toMatchObject({
    laneHalfWidth: 1.8,
    laneNearZ: -1.8,
    laneFarZ: -3,
    escapeRadius: 3.6,
    goblinScale: 0.6,
    bossScale: 0.4,
    sleighScale: 0.45,
  });
  const portals = [[-1.6, 0, -2.4], [0, 0, -3], [1.6, 0, -2.4]];
  expect(room.portals.map((p) => p.toArray())).toEqual(portals);
  expect(room.hidingSpots.map((p) => p.toArray())).toEqual(portals);
  expect(room.bossPosition.toArray()).toEqual([0, 0, -3]);
  expect(room.sleighPosition.toArray()).toEqual([1.3, 0, -1.2]);
});

describe.each(LEVELS)('Koboldwege im Raum (%s)', (level) => {
  it.each(KINDS)('Art %s bleibt auf der freien Fläche', (kind) => {
    for (let i = 0; i < 200; i++) {
      for (const { position, scale } of walk(kind, level)) {
        expect(Math.abs(position.x)).toBeLessThanOrEqual(2);
        expect(position.z).toBeGreaterThanOrEqual(-3.4);
        expect(position.z).toBeLessThanOrEqual(-0.8);
        expect(scale).toBeLessThanOrEqual(0.6);
      }
    }
  });

  it.each(CROSSING)('Art %s kommt aus einem Portal und geht in ein anderes', (kind) => {
    for (let i = 0; i < 200; i++) {
      const steps = walk(kind, level);
      const from = nearestPortal(steps[0].position);
      const to = nearestPortal(steps[steps.length - 1].position);
      expect(from.distance).toBeLessThanOrEqual(0.3);
      expect(to.distance).toBeLessThanOrEqual(0.3);
      expect(to.index).not.toBe(from.index);
    }
  });

  it.each(CROSSING)('Art %s ist gemütlich unterwegs, aber nicht schläfrig', (kind) => {
    for (let i = 0; i < 100; i++) {
      const steps = walk(kind, level);
      const fullSize = steps.filter((s) => s.scale > 0.59).length * STEP;
      expect(fullSize).toBeGreaterThanOrEqual(3);
      expect(fullSize).toBeLessThan(12);
      for (let s = 1; s < steps.length; s++) {
        expect(steps[s].position.distanceTo(steps[s - 1].position) / STEP).toBeLessThan(1.3);
      }
    }
  });

  it.each(KINDS)('Art %s wächst in 0,4 s aus dem Portal und schrumpft am Ende', (kind) => {
    for (let i = 0; i < 50; i++) {
      const steps = walk(kind, level);
      expect(steps[0].scale).toBeLessThan(0.05);
      expect(steps[4].scale).toBeGreaterThan(0.1);
      expect(steps[4].scale).toBeLessThan(0.5);
      expect(steps[9].scale).toBeCloseTo(0.6);
      expect(steps[steps.length - 1].scale).toBeLessThan(0.1);
    }
  });
});

describe('Kobolde im Raum', () => {
  it('Verstecker sind zwischen dem Hervorlugen ganz weg und dann kein Ziel', () => {
    const round = createRound();
    enterRoom(round);
    const goblin = round.goblins.spawnGoblin('peeker');
    let appearances = 0;
    let visible = false;
    for (let i = 0; i < 400 && !goblin.isDone(); i++) {
      round.step(STEP);
      const now = goblin.group.scale.x > 0.3;
      if (now && !visible) appearances++;
      visible = now;
      if (goblin.group.scale.x < 0.05) expect(goblin.aimTarget.isActive()).toBe(false);
      if (goblin.group.scale.x > 0.5) expect(goblin.aimTarget.isActive()).toBe(true);
    }
    expect(appearances).toBe(3);
    expect(goblin.isDone()).toBe(true);
  });

  it('das Ziel schrumpft mit, bleibt aber großzügig', () => {
    const round = createRound();
    const big = round.goblins.spawnGoblin('runner').aimTarget.hitRadius;
    enterRoom(round);
    const small = round.goblins.spawnGoblin('runner').aimTarget.hitRadius;
    expect(big).toBe(0.62);
    expect(small).toBeLessThan(big);
    expect(small).toBeGreaterThan(big * 0.6);
  });

  it('getroffene Kobolde purzeln nicht durch den Fußboden', () => {
    const round = createRound();
    enterRoom(round);
    const goblin = round.goblins.spawnGoblin('runner');
    round.step(1);
    const start = goblin.group.position.clone();
    goblin.triggerHit(start.clone());
    while (!goblin.isDone()) {
      round.step(STEP);
      expect(goblin.group.position.y).toBeGreaterThanOrEqual(-0.01);
      expect(goblin.group.position.distanceTo(start)).toBeLessThan(1.6);
    }
  });
});

describe('Geschenke im Raum', () => {
  const inReach = (gift: Gift): void => {
    const { x, z } = gift.group.position;
    expect(x).toBeGreaterThanOrEqual(-1.6);
    expect(x).toBeLessThanOrEqual(0.6);
    expect(z).toBeGreaterThanOrEqual(-2.2);
    expect(z).toBeLessThanOrEqual(-1);
  };

  it('landen in Reichweite, nie unter dem Schlitten', () => {
    const round = createRound();
    enterRoom(round);
    const palette = { boxColor: 1, ribbonColor: 2 };
    for (let i = 0; i < 100; i++) {
      const from = new THREE.Vector3((Math.random() - 0.5) * 3.8, 0.75, -1.5 - Math.random() * 1.8);
      round.gifts.spawnDroppedGift('normal', palette, from);
      round.gifts.spawnDroppedGift('mega', palette, from.setY(1.4 + Math.random()));
    }
    const all = [...round.gifts.getCollectibleGifts()];
    round.step(4);
    for (const gift of all) {
      expect(gift.state).toBe('resting');
      expect(gift.group.scale.x).toBe(0.6);
      expect(gift.group.position.y).toBeCloseTo(gift.size * 0.3);
      inReach(gift);
    }
  });

  it('hüpfen nach einem Fehlwurf wieder in Reichweite', () => {
    const round = createRound();
    enterRoom(round);
    const gift = round.gifts.spawnDroppedGift('normal', { boxColor: 1, ribbonColor: 2 }, new THREE.Vector3(0, 1, -2));
    round.step(4);
    for (const [x, z, vx, vz] of [[0, -0.3, 0, 0], [-0.4, -0.4, -3, -5], [0, -0.3, 0, 2]]) {
      gift.state = 'thrown';
      gift.group.position.set(x, 1.1, z);
      gift.velocity.set(vx, 1.5, vz);
      // Only the gifts move: with the lasso running, the sleigh would kindly catch some of them
      for (let i = 0; i < 120; i++) round.gifts.update(STEP, 0);
      expect(gift.state).toBe('resting');
      inReach(gift);
    }
  });

  it('fliegen auf der Winterlichtung wie gewohnt', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const round = createRound();
    const gift = round.gifts.spawnDroppedGift('normal', { boxColor: 1, ribbonColor: 2 }, new THREE.Vector3(6, 1, -8));
    expect(gift.velocity.toArray().map((v) => +v.toFixed(3))).toEqual([-1.32, 5, 1.76]);
    expect(gift.group.scale.x).toBe(1);
    vi.restoreAllMocks();
  });
});

describe('Schneemann im Raum', () => {
  it('wächst aus dem mittleren Portal und steht auf dem Boden', () => {
    const round = createRound();
    enterRoom(round);
    round.boss.spawn('snowflake');
    round.step(0.1);
    expect(round.boss.group.scale.x).toBeLessThan(0.2);
    for (let i = 0; i < 300; i++) {
      round.step(STEP);
      const box = new THREE.Box3().setFromObject(round.boss.group);
      expect(box.min.y).toBeGreaterThan(-0.02);
      expect(box.max.y).toBeLessThan(2.6);
      expect(Math.abs(round.boss.group.position.x)).toBeLessThanOrEqual(1);
      expect(round.boss.group.position.z).toBe(-3);
    }
    expect(round.boss.group.scale.x).toBe(0.4);
  });

  it('ist ein passendes Ziel und wirft kleine Teile ab', () => {
    const round = createRound();
    enterRoom(round);
    round.boss.spawn('snowflake');
    round.step(3);
    const target = bossTarget(round);
    expect(target.hitRadius).toBeCloseTo(0.54);
    const center = target.getWorldCenter(new THREE.Vector3());
    expect(center.y).toBeGreaterThan(0.9);
    expect(center.y).toBeLessThan(1.3);
    round.hitBoss(3);
    round.step(STEP);
    const scene = round.boss.group.parent as THREE.Object3D;
    const flying = scene.children[scene.children.length - 1];
    expect(flying.scale.x).toBeLessThanOrEqual(0.4);
    expect(flying.scale.x).toBeGreaterThan(0.3);
    expect(round.boss.getPopupPosition(new THREE.Vector3()).y).toBeLessThan(1.5);
  });

  it('ist auf der Winterlichtung wieder so groß wie vorher', () => {
    const round = createRound();
    enterRoom(round);
    round.boss.spawn('snowflake');
    round.step(3);
    round.boss.reset();
    enterRoom(round, winter);
    round.boss.spawn('snowflake');
    expect(round.boss.group.position.toArray()).toEqual([0, -4.5, -8.8]);
    round.step(3);
    expect(round.boss.group.scale.x).toBe(1);
    expect(bossTarget(round).hitRadius).toBe(1.35);
    expect(round.boss.group.position.z).toBe(-8.8);
  });
});

it('eine ganze Runde lässt sich im Raum gewinnen', () => {
  const round = createRound();
  enterRoom(round);
  round.director.startNewRound();
  const saved: string[] = [];
  round.bus.on('gift:saved', ({ giftType }) => saved.push(giftType));
  for (let s = 0; s < 200 && round.director.isRunning(); s++) {
    for (const target of [...round.targets]) {
      if (target.isActive()) target.onHit(target.getWorldCenter(new THREE.Vector3()));
    }
    round.pressLasso();
    round.releaseLasso();
    round.step(1);
  }
  expect(saved.length).toBeGreaterThan(20);
  expect(saved).toContain('mega');
});

describe('Wohnzimmer-Modus schaltet um', () => {
  function createMode() {
    const round = createRound();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(1);
    const sign = new THREE.Group();
    sign.position.set(-2.15, 0, -3.7);
    sign.rotation.y = 0.46;
    const mode = new PassthroughMode(scene, new THREE.Group(), new THREE.Group());
    mode.setLayoutTargets({
      winter,
      room,
      targets: [round.goblins, round.gifts, round.boss, round.sleigh],
      sign,
    });
    return { round, scene, sign, mode };
  }

  it('Portale, Schlitten, Schild und Kobolde passen in den Raum', () => {
    const { round, sign, mode } = createMode();
    expect(mode.portalGroup.visible).toBe(false);
    mode.setEnabled(true);
    expect(mode.portalGroup.visible).toBe(true);
    const portals = mode.portalGroup.children.filter((c) => c.name === 'SnowPortal');
    expect(portals.map((p) => p.position.toArray())).toEqual(room.portals.map((p) => p.toArray()));
    expect(round.sleigh.group.position.toArray()).toEqual([1.3, 0, -1.2]);
    expect(round.sleigh.getDropZoneWorldPosition().distanceTo(room.sleighPosition)).toBeLessThan(0.7);
    expect(Math.hypot(sign.position.x, sign.position.z)).toBeLessThan(3.6);
    expect(sign.position.x).toBeLessThan(-1);
    const goblin = round.goblins.spawnGoblin('runner');
    round.step(1);
    expect(goblin.group.scale.x).toBe(0.6);
  });

  it('beim Verlassen ist alles wieder wie auf der Winterlichtung', () => {
    const { round, sign, mode } = createMode();
    const before = round.sleigh.getDropZoneWorldPosition();
    for (let i = 0; i < 2; i++) {
      mode.setEnabled(true);
      mode.setEnabled(false);
    }
    expect(round.sleigh.getDropZoneWorldPosition().distanceTo(before)).toBeLessThan(1e-6);
    expect(round.sleigh.group.scale.x).toBe(1);
    expect(sign.position.toArray()).toEqual([-2.15, 0, -3.7]);
    expect(sign.rotation.y).toBe(0.46);
    expect(round.goblins.spawnGoblin('runner').group.scale.x).toBe(1);
    expect(mode.portalGroup.visible).toBe(false);
  });
});
