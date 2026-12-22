import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPath, type GoblinKind, type PathSample } from '../src/gameplay/goblinPaths';
import { createWinterLayout, type PlayLayout } from '../src/gameplay/PlayLayout';
import { createRound } from './helpers/round';

const STEP = 0.05;
const KINDS: GoblinKind[] = ['runner', 'sledder', 'peeker'];

const winter = createWinterLayout([new THREE.Vector3(-5.8, 0, -5.2), new THREE.Vector3(5.8, 0, -6.4)]);

const roomPortals = [new THREE.Vector3(-1.6, 0, -2.4), new THREE.Vector3(0, 0, -3), new THREE.Vector3(1.6, 0, -2.4)];
const room: PlayLayout = {
  ...winter,
  laneHalfWidth: 1.8,
  laneNearZ: -1.8,
  laneFarZ: -3,
  escapeRadius: 3.6,
  goblinScale: 0.6,
  portals: roomPortals,
  hidingSpots: roomPortals,
};

function walk(kind: GoblinKind, layout: PlayLayout): PathSample[] {
  const path = createPath(kind, layout, 0.78, Math.random);
  const samples: PathSample[] = [];
  for (let age = 0; age < 60; age += STEP) {
    const out: PathSample = { position: new THREE.Vector3(), rotationY: 0, scale: 0 };
    if (!path.sample(age, out)) return samples;
    samples.push(out);
  }
  throw new Error('Der Weg endet nie');
}

function nearestPortal(sample: PathSample): { index: number; distance: number } {
  const distances = roomPortals.map((p) => p.distanceTo(sample.position));
  const distance = Math.min(...distances);
  return { index: distances.indexOf(distance), distance };
}

describe('Winterlichtung', () => {
  it('hat die gewohnten Maße', () => {
    const { bossPosition, sleighPosition, ...rest } = winter;
    expect(rest).toMatchObject({
      laneHalfWidth: 10.2,
      laneNearZ: -5.2,
      laneFarZ: -10,
      escapeRadius: 15.5,
      goblinScale: 1,
      bossScale: 1,
      sleighScale: 1,
      portals: [],
    });
    expect(bossPosition.toArray()).toEqual([0, 0, -8.8]);
    expect(sleighPosition.toArray()).toEqual([2.55, 0, -3.75]);
  });

  it('Läufer queren die ganze Lichtung von Rand zu Rand', () => {
    for (let i = 0; i < 50; i++) {
      const steps = walk('runner', winter);
      const [first, last] = [steps[0].position, steps[steps.length - 1].position];
      expect(Math.abs(first.x)).toBeCloseTo(10.2);
      expect(Math.sign(last.x)).toBe(-Math.sign(first.x));
      expect(Math.abs(last.x)).toBeGreaterThan(9.9);
      for (const { position, scale } of steps) {
        expect(position.z).toBeGreaterThanOrEqual(-10);
        expect(position.z).toBeLessThanOrEqual(-5.2 + 2.8);
        expect(scale).toBe(1);
      }
    }
  });

  it('Rodler starten weiter außen und sind schneller als Läufer', () => {
    for (let i = 0; i < 50; i++) {
      const steps = walk('sledder', winter);
      expect(Math.abs(steps[0].position.x)).toBeCloseTo(11.4);
      expect(steps.length * STEP).toBeLessThan(7.2 / 0.78 + 0.1);
      expect(steps.length * STEP).toBeGreaterThan(5.8 / 0.78 - 0.1);
    }
  });

  it('Verstecker lugen dreimal hervor und verschwinden dann im Wald', () => {
    const steps = walk('peeker', winter);
    const spot = winter.hidingSpots.find((s) => s.distanceTo(steps[0].position) < 1) as THREE.Vector3;
    const toPlayer = spot.clone().negate().normalize();
    const side = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x);
    let peeks = 0;
    let peeking = false;
    for (const { position } of steps) {
      const out = Math.abs(position.clone().sub(spot).dot(side)) > 0.9;
      if (out && !peeking) peeks++;
      peeking = out;
    }
    expect(peeks).toBe(3);
    expect(steps[steps.length - 1].position.length()).toBeGreaterThan(15);
  });

  it.each(KINDS)('Art %s bewegt sich ohne Sprünge', (kind) => {
    for (let i = 0; i < 20; i++) {
      const steps = walk(kind, winter);
      for (let s = 1; s < steps.length; s++) {
        expect(steps[s].position.distanceTo(steps[s - 1].position)).toBeLessThan(0.75);
      }
    }
  });
});

describe('kleiner Raum mit Portalen', () => {
  it.each(KINDS)('Art %s bleibt auf der freien Fläche und hat die Raumgröße', (kind) => {
    for (let i = 0; i < 200; i++) {
      for (const { position, scale } of walk(kind, room)) {
        expect(Math.abs(position.x)).toBeLessThanOrEqual(2);
        expect(position.z).toBeGreaterThanOrEqual(-3.4);
        expect(position.z).toBeLessThanOrEqual(-0.8);
        expect(scale).toBe(0.6);
      }
    }
  });

  it.each(['runner', 'sledder'] as const)('Art %s läuft von einem Portal zu einem anderen', (kind) => {
    for (let i = 0; i < 200; i++) {
      const steps = walk(kind, room);
      const from = nearestPortal(steps[0]);
      const to = nearestPortal(steps[steps.length - 1]);
      expect(from.distance).toBeLessThanOrEqual(0.3);
      expect(to.distance).toBeLessThanOrEqual(0.3);
      expect(to.index).not.toBe(from.index);
    }
  });
});

it('setLayout gilt für alle Kobolde, die danach kommen', () => {
  const { goblins } = createRound();
  const before = goblins.spawnGoblin('runner');
  goblins.setLayout(room);
  const after = goblins.spawnGoblin('runner');
  expect(before.group.scale.x).toBe(1);
  expect(Math.abs(before.group.position.x)).toBeCloseTo(10.2);
  expect(after.group.scale.x).toBe(0.6);
  expect(nearestPortal({ position: after.group.position, rotationY: 0, scale: 1 }).distance).toBeLessThan(0.3);
});
