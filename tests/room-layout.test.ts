import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { DIFFICULTIES, type DifficultyId } from '../src/core/Config';
import type { Gift } from '../src/gameplay/Gift';
import { createPath, type GoblinKind, type PathSample } from '../src/gameplay/goblinPaths';
import { createRoomLayout, createWinterLayout, type PlayLayout } from '../src/gameplay/PlayLayout';
import { ParticleBurstPool } from '../src/gameplay/ParticleBurstPool';
import { ScorePopupPool } from '../src/gameplay/ScorePopupPool';
import type { AimTarget } from '../src/gameplay/SnowballLauncher';
import { PassthroughMode } from '../src/world/PassthroughMode';
import { createRound, type RoundHarness } from './helpers/round';

const STEP = 0.05;
const CROSSING = ['runner', 'sledder'] as const;
const KINDS: GoblinKind[] = [...CROSSING, 'peeker'];
const LEVELS: DifficultyId[] = ['snowflake', 'pro'];

const room = createRoomLayout();
/** Snow in front of a portal: 1.32 m at full size. */
const SNOW_BASE_RADIUS = 1.32 * room.goblinScale;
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
  const targets = [round.goblins, round.gifts, round.boss, round.sleigh, round.director, round.particles];
  for (const target of targets) target.setLayout(layout);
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
    // One check per limit instead of one per step: there are some 100,000 steps
    const most = { side: 0, far: Infinity, near: -Infinity, scale: 0 };
    for (let i = 0; i < 200; i++) {
      for (const { position, scale } of walk(kind, level)) {
        most.side = Math.max(most.side, Math.abs(position.x));
        most.far = Math.min(most.far, position.z);
        most.near = Math.max(most.near, position.z);
        most.scale = Math.max(most.scale, scale);
      }
    }
    expect(most.side).toBeLessThanOrEqual(2);
    expect(most.far).toBeGreaterThanOrEqual(-3.4);
    expect(most.near).toBeLessThanOrEqual(-0.8);
    expect(most.scale).toBeLessThanOrEqual(0.6);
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
      const speeds = steps.slice(1).map((step, s) => step.position.distanceTo(steps[s].position) / STEP);
      expect(Math.max(...speeds)).toBeLessThan(1.3);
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
    expect(x).toBeGreaterThanOrEqual(-1.2);
    expect(x).toBeLessThanOrEqual(0.6);
    expect(z).toBeGreaterThanOrEqual(-1.7);
    expect(z).toBeLessThanOrEqual(-0.8);
    for (const portal of room.portals) {
      expect(Math.hypot(x - portal.x, z - portal.z)).toBeGreaterThan(SNOW_BASE_RADIUS);
    }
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

  it('die Landefläche liegt nicht im Schnee vor den Portalen', () => {
    const area = room.giftArea!;
    for (const portal of room.portals) {
      const x = THREE.MathUtils.clamp(portal.x, area.minX, area.maxX);
      const z = THREE.MathUtils.clamp(portal.z, area.minZ, area.maxZ);
      expect(Math.hypot(x - portal.x, z - portal.z)).toBeGreaterThan(SNOW_BASE_RADIUS + 0.15);
    }
  });

  it('verschwinden nicht, nur weil das Lasso sie lange gehalten hat', () => {
    const round = createRound();
    const gift = round.gifts.spawnDroppedGift('normal', { boxColor: 1, ribbonColor: 2 }, new THREE.Vector3(0, 1, -4));
    round.step(20);
    round.pressLasso();
    expect(gift.state).toBe('grabbed');
    round.step(30);
    round.lasso.releaseGrabbedWithoutSaving();
    round.step(15);
    expect(gift.state).toBe('resting');
    expect(round.gifts.getActiveCount()).toBe(1);
    round.step(10);
    expect(round.gifts.getActiveCount()).toBe(0);
  });

  it('stapeln sich nicht am Rand der Landefläche', () => {
    const round = createRound();
    enterRoom(round);
    for (let i = 0; i < 60; i++) {
      round.gifts.spawnDroppedGift('normal', { boxColor: 1, ribbonColor: 2 }, new THREE.Vector3(-1.9, 0.75, -3.2));
    }
    const all = [...round.gifts.getCollectibleGifts()];
    round.step(4);
    const { minX, minZ } = room.giftArea!;
    const atEdge = (value: number, edge: number): boolean => Math.abs(value - edge) < 0.03;
    const piled = all.filter(({ group: { position } }) => atEdge(position.x, minX) || atEdge(position.z, minZ));
    expect(piled.length).toBeLessThan(30);
    all.forEach(inReach);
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

it('ein Moduswechsel stellt auch einen schon aktiven Schneemann um', () => {
  const round = createRound();
  round.boss.spawn('snowflake');
  round.step(3);
  const { group } = round.boss;
  const target = bossTarget(round);

  enterRoom(round);
  expect([group.scale.x, target.hitRadius]).toEqual([0.4, expect.closeTo(0.54)]);
  expect(group.position.z).toBe(-3);
  round.step(STEP);
  expect(Math.abs(group.position.x)).toBeLessThanOrEqual(1);
  expect(new THREE.Box3().setFromObject(group).min.y).toBeGreaterThan(-0.02);

  enterRoom(round, winter);
  expect([group.scale.x, target.hitRadius]).toEqual([1, 1.35]);
  expect(group.position.toArray()).toEqual([0, 0, -8.8]);
  round.step(STEP);
  expect(group.position.z).toBe(-8.8);
});

describe('mittleres Portal gehört dem Schneemann', () => {
  /** Runs through a round without hitting anything and reports goblins at the middle portal. */
  function goblinsAtBossPortal(layout: PlayLayout): { early: number; withBoss: number } {
    const round = createRound();
    enterRoom(round, layout);
    round.director.startNewRound();
    const seen = { early: 0, withBoss: 0 };
    const middle = room.portals[1];
    while (round.director.isRunning()) {
      round.step(STEP);
      const near = round.goblins.group.children.some((g) => g.position.distanceTo(middle) < 0.25);
      if (near && round.boss.isActive()) seen.withBoss++;
      else if (near) seen.early++;
    }
    return seen;
  }

  it('Kobolde meiden es, solange er da ist, und nutzen es sonst', () => {
    for (let i = 0; i < 5; i++) {
      const seen = goblinsAtBossPortal(room);
      expect(seen.early).toBeGreaterThan(0);
      expect(seen.withBoss).toBe(0);
    }
  });
});

describe('Belohnungen im Raum', () => {
  /** All sparks that fly right after a call, relative to nothing: world positions. */
  function sparks(scene: THREE.Scene): THREE.Vector3[] {
    const mesh = scene.children.find((c) => c instanceof THREE.InstancedMesh) as THREE.InstancedMesh;
    const matrix = new THREE.Matrix4();
    return Array.from({ length: mesh.count }, (_, i) => {
      mesh.getMatrixAt(i, matrix);
      return new THREE.Vector3().setFromMatrixPosition(matrix);
    });
  }

  it('Funken bleiben nah am Treffer', () => {
    const scene = new THREE.Scene();
    const particles = new ParticleBurstPool(scene);
    const reach = (layout: PlayLayout): number => {
      particles.setLayout(layout);
      let farthest = 0;
      // The same luck for both bursts, so that only the layout makes a difference
      let seed = 0;
      const random = vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed + 0.618034) % 1));
      particles.burst(new THREE.Vector3(), 'gold', 100);
      random.mockRestore();
      for (let i = 0; i < 20; i++) {
        particles.update(STEP);
        for (const p of sparks(scene)) farthest = Math.max(farthest, p.length());
      }
      return farthest;
    };
    const wide = reach(winter);
    const small = reach(room);
    expect(wide).toBeGreaterThan(1.5);
    expect(small).toBeLessThan(wide * 0.75);
    expect(small).toBeGreaterThan(0.6);
  });

  it('Punktetexte sind kleiner und danach wieder wie vorher', () => {
    const scene = new THREE.Scene();
    const popups = new ScorePopupPool(scene);
    const spawn = (layout: PlayLayout): number[] => {
      popups.setLayout(layout);
      popups.spawn(new THREE.Vector3(), '+100');
      const sprite = scene.children.find((c) => c.visible) as THREE.Sprite;
      const result = [sprite.scale.x, sprite.position.y];
      popups.update(1);
      return result;
    };
    const before = spawn(winter);
    expect(before).toEqual([1.35, 0.45]);
    expect(spawn(room)).toEqual([expect.closeTo(0.81), expect.closeTo(0.27)]);
    expect(spawn(winter)).toEqual(before);
  });

  it.each([
    ['Raum', room],
    ['Winterlichtung', winter],
  ] as const)('Feuerwerk am richtigen Platz (%s)', (_, layout) => {
    const round = createRound();
    enterRoom(round, layout);
    const burst = vi.spyOn(ParticleBurstPool.prototype, 'burst');
    round.director.startNewRound();
    round.director.skipToBoss();
    round.step(3);
    round.hitBoss(9);
    burst.mockClear();
    const scene = round.boss.group.parent as THREE.Scene;
    const eyes = new THREE.Vector3(0, 1.2, 0);
    const places: THREE.Vector3[] = [];
    let nearestSpark = Infinity;
    for (let i = 0; i < 60; i++) {
      round.goblins.clearAll();
      round.gifts.clearAll();
      round.step(STEP);
      for (const spark of sparks(scene)) nearestSpark = Math.min(nearestSpark, spark.distanceTo(eyes));
    }
    for (const [position, , count] of burst.mock.calls) if (count === 24) places.push(position.clone());
    burst.mockRestore();

    expect(places.length).toBeGreaterThan(3);
    for (const place of places) {
      if (layout === winter) {
        expect(Math.abs(place.x)).toBeLessThanOrEqual(7);
        expect(place.y).toBeGreaterThanOrEqual(6.5);
        expect(place.y).toBeLessThanOrEqual(11);
        expect(place.z).toBeGreaterThanOrEqual(-17);
        expect(place.z).toBeLessThanOrEqual(-11);
      } else {
        expect(place.distanceTo(eyes)).toBeGreaterThanOrEqual(2);
        expect(place.distanceTo(eyes)).toBeLessThanOrEqual(3.05);
        expect(place.y).toBeGreaterThanOrEqual(2);
        expect(place.y).toBeLessThanOrEqual(2.5);
      }
    }
    expect(nearestSpark).toBeGreaterThan(0.8);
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

  it('ein zweiter Aufruf baut keine doppelten Portale und vergisst den Winterplatz nicht', () => {
    const { round, sign, mode } = createMode();
    mode.setEnabled(true);
    mode.setLayoutTargets({ winter, room, targets: [round.sleigh], sign });
    expect(mode.portalGroup.children.filter((c) => c.name === 'SnowPortal').length).toBe(3);
    expect(round.sleigh.group.scale.x).toBe(0.45);
    mode.setEnabled(false);
    expect(sign.position.toArray()).toEqual([-2.15, 0, -3.7]);
    expect(round.sleigh.group.scale.x).toBe(1);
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
