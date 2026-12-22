import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../src/core/EventBus';
import { GoblinParade } from '../src/features/surprises/GoblinParade';
import { ParadePath } from '../src/features/surprises/ParadePath';
import { ShootingStar } from '../src/features/surprises/ShootingStar';
import type { Goblin } from '../src/gameplay/Goblin';
import { ParticleBurstPool } from '../src/gameplay/ParticleBurstPool';
import { createWinterLayout, type PlayLayout } from '../src/gameplay/PlayLayout';
import { SnowballLauncher } from '../src/gameplay/SnowballLauncher';
import type { InputManager } from '../src/input/InputManager';
import { createRound } from './helpers/round';

const STEP = 0.05;

const portals = [new THREE.Vector3(-1.6, 0, -2.4), new THREE.Vector3(0, 0, -3), new THREE.Vector3(1.6, 0, -2.4)];
const room: PlayLayout = {
  ...createWinterLayout(portals),
  laneHalfWidth: 1.8,
  laneNearZ: -1.8,
  laneFarZ: -3,
  escapeRadius: 3.6,
  goblinScale: 0.6,
  portals,
};

/** Repeats the given numbers, so chance is no longer chance. */
function dice(...values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length];
}

describe('Sternschnuppe', () => {
  function createSky(random: () => number) {
    const round = createRound();
    const activateTurbo = vi.fn();
    const launcher = {
      registerTarget: (t: never) => round.targets.add(t),
      activateTurbo,
    } as unknown as SnowballLauncher;
    const star = new ShootingStar({
      bus: round.bus,
      launcher,
      goblins: round.goblins,
      particles: new ParticleBurstPool(new THREE.Scene()),
      random,
    });
    const caught = vi.fn();
    round.bus.on('star:caught', caught);
    let time = 0;
    return {
      ...round,
      star,
      caught,
      activateTurbo,
      /** Plays on and returns when the star was visible, in seconds since the start. */
      watch(seconds: number): number[] {
        const seen: number[] = [];
        for (let i = Math.round(seconds / STEP); i > 0; i--) {
          round.step(STEP);
          star.update(STEP);
          time += STEP;
          if (star.group.visible) seen.push(time);
        }
        return seen;
      },
    };
  }

  it.each([
    [0, 10],
    [0.5, 25],
    [0.999, 40],
  ])('Zufall %f: erscheint nach %f s für 4 s, in Welle 1 und in Welle 2', (value, start) => {
    const sky = createSky(dice(value));
    sky.director.startNewRound();
    const first = sky.watch(50);
    expect(first[0]).toBeCloseTo(start, 0);
    expect(first.length * STEP).toBeCloseTo(4, 0);
    const second = sky.watch(54);
    expect(second[0]).toBeCloseTo(50 + start, 0);
    expect(second.length * STEP).toBeCloseTo(4, 0);
    expect(sky.watch(30)).toEqual([]);
    expect(sky.caught).not.toHaveBeenCalled();
  });

  it('ein Treffer meldet star:caught einmal und gibt 5 s Turbo', () => {
    const sky = createSky(dice(0));
    sky.director.startNewRound();
    expect(sky.star.aimTarget.isActive()).toBe(false);
    sky.watch(12);
    expect(sky.targets.has(sky.star.aimTarget)).toBe(true);
    expect(sky.star.aimTarget.isActive()).toBe(true);
    expect(sky.star.aimTarget.hitRadius).toBe(1.2);

    const where = sky.star.aimTarget.getWorldCenter(new THREE.Vector3());
    sky.star.aimTarget.onHit(where);
    sky.star.aimTarget.onHit(where);
    expect(sky.caught).toHaveBeenCalledTimes(1);
    expect(sky.activateTurbo.mock.calls).toEqual([[5]]);
    expect(sky.star.aimTarget.isActive()).toBe(false);
    expect(sky.watch(30)).toEqual([]);
  });

  it('fliegt langsam genug für einen geraden Wurf und bleibt vor der Spielerin', () => {
    const sky = createSky(dice(0, 0.9));
    sky.director.startNewRound();
    sky.watch(10);
    const before = new THREE.Vector3();
    const now = new THREE.Vector3();
    sky.star.aimTarget.getWorldCenter(before);
    while (sky.watch(STEP).length > 0) {
      sky.star.aimTarget.getWorldCenter(now);
      // A snowball flies for about half a second and must still land within the 1.2 m.
      expect(now.distanceTo(before) / STEP).toBeLessThan(2.4);
      expect(now.z).toBeLessThan(-6);
      expect(now.y).toBeGreaterThan(2);
      before.copy(now);
    }
  });

  it.each([0, 0.9])('ein Wurf genau auf die Schnuppe trifft, ohne vorzuhalten (Richtung %f)', (side) => {
    const scene = new THREE.Scene();
    const bus = new EventBus();
    const input = {
      attachLauncherTool: (tool: THREE.Object3D) => (tool.visible = false),
      onFire: () => () => undefined,
      pulseLauncherHaptic: () => undefined,
      isLauncherTriggerHeld: () => false,
    } as unknown as InputManager;
    const particles = new ParticleBurstPool(scene);
    const launcher = new SnowballLauncher(scene, bus, input, particles);
    const { goblins } = createRound();
    launcher.setDifficulty('pro');
    const eyes = new THREE.Vector3(0, 1.4, 0);
    for (const flightTime of [0.6, 2, 3]) {
      const star = new ShootingStar({ bus, launcher, goblins, particles, random: dice(0, side) });
      const caught = vi.fn();
      const off = bus.on('star:caught', caught);
      bus.emit('wave:changed', { phase: 1, label: '' });
      for (let t = 0; t < 10 + flightTime; t += STEP) star.update(STEP);
      const aim = star.aimTarget.getWorldCenter(new THREE.Vector3()).sub(eyes).normalize();
      expect(launcher.tryFire(eyes, aim)).toBe(true);
      for (let t = 0; t < 1; t += STEP) {
        star.update(STEP);
        launcher.update(STEP, t);
      }
      expect(caught).toHaveBeenCalledTimes(1);
      off();
      launcher.unregisterTarget(star.aimTarget);
    }
  });

  it('fliegt im Wohnzimmer zwischen den Wänden und unter der Decke', () => {
    const sky = createSky(dice(0));
    sky.goblins.setLayout(room);
    sky.director.startNewRound();
    sky.watch(10.5);
    expect(sky.star.aimTarget.hitRadius).toBeCloseTo(0.72);
    const box = new THREE.Box3();
    do {
      sky.star.group.updateMatrixWorld(true);
      box.setFromObject(sky.star.group);
      expect(box.min.x).toBeGreaterThan(-2);
      expect(box.max.x).toBeLessThan(2);
      expect(box.min.y).toBeGreaterThan(1.2);
      expect(box.max.y).toBeLessThan(2.3);
      expect(box.min.z).toBeGreaterThan(-3);
      expect(box.max.z).toBeLessThan(-1.5);
    } while (sky.watch(STEP).length > 0);
    // Back on the clearing it is large again
    sky.goblins.setLayout(createWinterLayout([new THREE.Vector3(5, 0, -5)]));
    sky.watch(47);
    expect(sky.star.group.visible).toBe(true);
    expect(sky.star.aimTarget.hitRadius).toBe(1.2);
  });

  it('verschwindet, wenn die Runde abbricht', () => {
    const sky = createSky(dice(0));
    sky.director.startNewRound();
    sky.watch(11);
    expect(sky.star.group.visible).toBe(true);
    sky.director.stopRound();
    sky.stateMachine.transition('MENU');
    expect(sky.star.group.visible).toBe(false);
    expect(sky.watch(60)).toEqual([]);
  });
});

describe('Kobold-Parade', () => {
  function createStreet(random: () => number) {
    const round = createRound();
    const parade = new GoblinParade({ bus: round.bus, goblins: round.goblins, random });
    const marched: Goblin[] = [];
    const spawn = round.goblins.spawnGoblin.bind(round.goblins);
    vi.spyOn(round.goblins, 'spawnGoblin').mockImplementation((kind, isGolden, path) => {
      const goblin = spawn(kind, isGolden, path);
      if (path) marched.push(goblin);
      return goblin;
    });
    return {
      ...round,
      parade,
      marched,
      play(seconds: number, eachStep?: () => void) {
        for (let i = Math.round(seconds / STEP); i > 0; i--) {
          round.step(STEP);
          parade.update(STEP);
          eachStep?.();
        }
      },
    };
  }

  it('fünf Kobolde laufen in Welle 2, nur der letzte trägt Gold', () => {
    const street = createStreet(dice(0.2));
    street.director.startNewRound();
    street.play(49);
    expect(street.marched).toHaveLength(0);
    street.play(55);
    expect(street.marched.map((g) => g.kind)).toEqual(Array(5).fill('runner'));
    expect(street.marched.map((g) => g.isGolden)).toEqual([false, false, false, false, true]);
  });

  it.each([
    ['Lichtung', null, 1],
    ['Wohnzimmer', room, 0.6],
  ] as const)('%s: laufen hintereinander, ohne sich zu berühren', (_name, layout, size) => {
    const street = createStreet(dice(0.2));
    if (layout) street.goblins.setLayout(layout);
    street.director.startNewRound();
    street.play(50);
    let together = 0;
    street.play(50, () => {
      const row = street.marched.filter((g) => g.isActive());
      if (row.length === 5) together += STEP;
      for (let i = 1; i < row.length; i++) {
        const gap = row[i].group.position.distanceTo(row[i - 1].group.position);
        expect(gap).toBeGreaterThan(0.85 * size);
        expect(gap).toBeLessThan(1.3 * size);
      }
    });
    expect(together).toBeGreaterThan(layout ? 1 : 7);
  });

  it('auf der Lichtung steht nichts zwischen der Spielerin und den Kobolden', () => {
    const path = new ParadePath(createWinterLayout([]), 1);
    const sample = { position: new THREE.Vector3(), rotationY: 0, scale: 1 };
    for (let age = 0; path.sample(age, sample); age += STEP) {
      const { x, z } = sample.position;
      const angle = THREE.MathUtils.radToDeg(Math.atan2(x, -z));
      // The sleigh begins at 24 degrees to the right, the sign 4.2 m away at 20 to the left.
      expect(angle).toBeLessThan(21);
      expect(angle > -15 || Math.hypot(x, z) < 4.2).toBe(true);
    }
  });

  it('bleibt im Wohnzimmer auf der freien Fläche und wächst aus dem Portal', () => {
    const path = new ParadePath(room, 1);
    const sample = { position: new THREE.Vector3(), rotationY: 0, scale: 1 };
    path.sample(0, sample);
    expect(sample.scale).toBeLessThan(0.01);
    expect(sample.position.distanceTo(portals[0])).toBeLessThan(0.05);
    let full = 0;
    for (let age = 0; path.sample(age, sample); age += STEP) {
      const { x, z } = sample.position;
      expect(Math.abs(x)).toBeLessThanOrEqual(2);
      expect(z).toBeGreaterThanOrEqual(-3.4);
      expect(z).toBeLessThanOrEqual(-0.8);
      if (sample.scale > 0.59) full += STEP;
    }
    expect(full).toBeGreaterThan(4);
    expect(sample.position.distanceTo(portals[2])).toBeLessThan(0.1);
    expect(sample.scale).toBeLessThan(0.05);
  });

  it('kommt mit 25 % Wahrscheinlichkeit', () => {
    let chance = 0;
    const { bus, marched, parade } = createStreet(() => chance);
    let parades = 0;
    for (let i = 0; i < 100; i++) {
      chance = i / 100;
      marched.length = 0;
      bus.emit('wave:changed', { phase: 1, label: '' });
      bus.emit('wave:changed', { phase: 2, label: '' });
      for (let t = 0; t < 54; t += STEP) parade.update(STEP);
      if (marched.length > 0) parades++;
    }
    expect(parades).toBe(25);
  });

  it('höchstens einmal pro Runde, in der nächsten Runde wieder möglich', () => {
    const street = createStreet(dice(0));
    street.director.startNewRound();
    street.play(104);
    street.bus.emit('wave:changed', { phase: 2, label: '' });
    street.play(40);
    expect(street.marched).toHaveLength(5);
    street.director.startNewRound();
    street.play(104);
    expect(street.marched).toHaveLength(10);
  });

  it('bricht ab, wenn der Boss kommt oder die Runde endet', () => {
    const street = createStreet(dice(0));
    street.director.startNewRound();
    street.play(50);
    street.play(40, () => {
      if (street.marched.length === 2) street.director.skipToBoss();
    });
    expect(street.marched).toHaveLength(2);
  });
});
