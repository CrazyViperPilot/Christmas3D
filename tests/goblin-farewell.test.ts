import { createTestGame } from './helpers/game';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Goblin, GoblinKind } from '../src/gameplay/Goblin';

const STEP = 0.05;
const COUNT = 60;
/** Half the width of the view on a PC, in degrees. */
const HALF_VIEW = 51;
/** Points on a goblin of size 1: to the side as the player sees it, and up. */
const ACROSS = [-0.2, 0, 0.2];
const UP = [0.2, 0.45, 0.7, 0.95, 1.2];

const eyes = new THREE.Vector3(0, 1.42, 0);

interface Moment {
  position: THREE.Vector3;
  scale: number;
  /** How high it has hopped. */
  lift: number;
  age: number;
}

interface Walk {
  goblin: Goblin;
  /** While it laughs and can still be hit. */
  teasing: Moment[];
  /** While it laughs after its escape. */
  waving: Moment[];
  activeSeconds: number;
}

/** Everything in the real scenery that can stand between player and goblin. */
function createLookout(scene: THREE.Scene) {
  scene.updateMatrixWorld(true);
  const solids: THREE.Mesh[] = [];
  const sphere = new THREE.Sphere();
  scene.traverseVisible((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.computeBoundingSphere();
    sphere.copy(object.geometry.boundingSphere as THREE.Sphere).applyMatrix4(object.matrixWorld);
    const distance = Math.hypot(sphere.center.x, sphere.center.z);
    if (sphere.radius < 4 && distance - sphere.radius < 11) solids.push(object);
  });
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector3();
  /** Share of the goblin that nothing hides. */
  const freeShare = ({ position: { x, z }, scale, lift }: Moment): number => {
    const distance = Math.hypot(x, z);
    let free = 0;
    for (const side of ACROSS) {
      for (const height of UP) {
        point.set(x - (side * scale * z) / distance, height * scale + lift, z + (side * scale * x) / distance);
        ray.far = point.distanceTo(eyes) - 0.05;
        ray.set(eyes, point.sub(eyes).normalize());
        if (ray.intersectObjects(solids, false).length === 0) free++;
      }
    }
    return free / (ACROSS.length * UP.length);
  };
  return (moment: Moment): boolean => angleOf(moment) <= HALF_VIEW && freeShare(moment) >= 0.5;
}

/** Degrees to the side of straight ahead. */
function angleOf({ position: { x, z } }: Moment): number {
  return Math.abs(THREE.MathUtils.radToDeg(Math.atan2(x, -z)));
}

function letWalk(kind: GoblinKind, inRoom = false) {
  const { ctx } = createTestGame();
  if (inRoom) ctx.passthrough.setEnabled(true);
  const isSeen = createLookout(ctx.engine.scene);
  const walks: Walk[] = Array.from({ length: COUNT }, () => ({
    goblin: ctx.goblins.spawnGoblin(kind),
    teasing: [],
    waving: [],
    activeSeconds: 0,
  }));
  for (let age = STEP; age < 40; age += STEP) {
    ctx.goblins.update(STEP, age);
    for (const { goblin, teasing, waving } of walks) {
      if (goblin.isDone() || goblin.getMood() !== 'laughing') continue;
      const { position, scale, children } = goblin.group;
      const lift = children[0].position.y * scale.y;
      (goblin.isActive() ? teasing : waving).push({ position: position.clone(), scale: scale.x, lift, age });
    }
    for (const walk of walks) if (walk.goblin.isActive()) walk.activeSeconds = age;
  }
  return { walks, isSeen, speed: ctx.goblins.getSpeed() };
}

function shareOf<T>(items: T[], test: (item: T) => boolean): number {
  return items.filter(test).length / items.length;
}

describe('Auf der Lichtung winken Kobolde, wo man sie sieht', () => {
  it.each(['runner', 'sledder'] as const)('%s: im Vorbeilaufen, fast geradeaus und unverdeckt', (kind) => {
    const { walks, isSeen } = letWalk(kind);
    for (const { teasing } of walks) {
      expect(teasing.length * STEP).toBeGreaterThanOrEqual(0.75);
      for (const moment of teasing) {
        expect(angleOf(moment)).toBeLessThanOrEqual(36);
        expect(moment.position.length()).toBeLessThan(13);
        expect(moment.scale).toBe(1);
      }
    }
    expect(shareOf(walks, ({ teasing }) => teasing.every(isSeen))).toBeGreaterThanOrEqual(0.95);
  }, 60_000);

  it('Verstecker: am Ende des letzten Hervorlugens, bevor sie weglaufen', () => {
    const { walks, isSeen, speed } = letWalk('peeker');
    for (const { teasing } of walks) {
      expect(teasing.length * STEP).toBeGreaterThanOrEqual(0.75);
      const [first] = teasing;
      const last = teasing[teasing.length - 1];
      expect(first.position.distanceTo(last.position)).toBeLessThan(0.05);
      // Two peeks with hiding before, and most of the third
      expect(last.age).toBeCloseTo((2 * (3.2 + 1.05) + 3.2) / speed, 0);
    }
    // Behind the sleigh it only shows while it hops
    for (const { teasing } of walks) expect(shareOf(teasing, isSeen)).toBeGreaterThanOrEqual(0.5);
  }, 60_000);

  it.each([
    ['runner', 8.8, 11.2],
    ['sledder', 5.8, 7.2],
  ] as const)('%s: ist trotzdem auf dem ganzen Weg zu treffen', (kind, shortest, longest) => {
    const { walks, speed } = letWalk(kind);
    for (const { activeSeconds } of walks) {
      expect(activeSeconds).toBeGreaterThan(shortest / speed - 0.15);
      expect(activeSeconds).toBeLessThan(longest / speed + 0.15);
    }
  }, 60_000);

  it('ein Treffer beim Winken zählt ganz normal', () => {
    const { ctx } = createTestGame();
    const hit = vi.fn();
    ctx.bus.on('goblin:hit', hit);
    const goblin = ctx.goblins.spawnGoblin('runner');
    for (let i = 0; i < 400 && goblin.getMood() !== 'laughing'; i++) ctx.goblins.update(STEP, i * STEP);
    expect(goblin.isActive()).toBe(true);
    goblin.aimTarget.onHit(goblin.group.position.clone());
    expect(goblin.getMood()).toBe('dizzy');
    expect(hit).toHaveBeenCalledTimes(1);
  });
});

it.each(['runner', 'sledder', 'peeker'] as const)(
  'Wohnzimmer, %s: winkt nach dem Entkommen in Sichtweite',
  (kind) => {
    const { walks, isSeen } = letWalk(kind, true);
    for (const { waving } of walks) expect(waving.length * STEP).toBeGreaterThanOrEqual(0.75);
    const seen = shareOf(walks, ({ waving }) => waving.slice(0, 15).every(isSeen));
    expect(seen).toBeGreaterThanOrEqual(0.95);
  },
  60_000
);
