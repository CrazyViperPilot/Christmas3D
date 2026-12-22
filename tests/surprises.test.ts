import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../src/core/EventBus';
import { GoblinParade } from '../src/features/surprises/GoblinParade';
import { ShootingStar } from '../src/features/surprises/ShootingStar';
import type { Goblin } from '../src/gameplay/Goblin';
import { ParticleBurstPool } from '../src/gameplay/ParticleBurstPool';
import { SnowballLauncher } from '../src/gameplay/SnowballLauncher';
import type { InputManager } from '../src/input/InputManager';
import { createRound } from './helpers/round';

const STEP = 0.05;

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
    const star = new ShootingStar({ bus: round.bus, launcher, random });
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
    const launcher = new SnowballLauncher(scene, bus, input, new ParticleBurstPool(scene));
    launcher.setDifficulty('pro');
    const eyes = new THREE.Vector3(0, 1.4, 0);
    for (const flightTime of [0.6, 2, 3]) {
      const star = new ShootingStar({ bus, launcher, random: dice(0, side) });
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

  it('sie laufen hintereinander auf derselben Spur, ohne sich zu berühren', () => {
    const street = createStreet(dice(0.2));
    street.director.startNewRound();
    street.play(50);
    let sawAll = false;
    street.play(50, () => {
      const row = street.marched.filter((g) => g.isActive());
      sawAll ||= row.length === 5;
      for (let i = 1; i < row.length; i++) {
        const gap = row[i].group.position.distanceTo(row[i - 1].group.position);
        expect(gap).toBeGreaterThan(0.8);
        expect(gap).toBeLessThan(3);
      }
    });
    expect(sawAll).toBe(true);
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
