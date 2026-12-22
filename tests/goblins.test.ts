import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../src/core/EventBus';
import { GiftManager } from '../src/gameplay/Gift';
import { GoblinManager, type Goblin, type GoblinKind } from '../src/gameplay/Goblin';
import type { GoblinPath } from '../src/gameplay/goblinPaths';
import { ParticleBurstPool } from '../src/gameplay/ParticleBurstPool';
import { createWinterLayout, type PlayLayout } from '../src/gameplay/PlayLayout';
import { SnowballLauncher } from '../src/gameplay/SnowballLauncher';
import type { InputManager } from '../src/input/InputManager';

const STEP = 0.05;
const KINDS: GoblinKind[] = ['runner', 'sledder', 'peeker'];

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

/** Goblins with the real launcher, so snowballs really fly. */
function createClearing() {
  const scene = new THREE.Scene();
  const bus = new EventBus();
  const particles = new ParticleBurstPool(scene);
  const input = {
    attachLauncherTool: (tool: THREE.Object3D) => (tool.visible = false),
    onFire: () => () => undefined,
    pulseLauncherHaptic: () => undefined,
    isLauncherTriggerHeld: () => false,
  } as unknown as InputManager;
  const launcher = new SnowballLauncher(scene, bus, input, particles);
  const gifts = new GiftManager(particles);
  const goblins = new GoblinManager(bus, launcher, gifts, particles, [new THREE.Vector3(-5.8, 0, -5.2)]);
  const escaped = vi.fn();
  bus.on('goblin:escaped', escaped);
  let elapsed = 0;
  return {
    goblins,
    escaped,
    step(seconds: number, eachStep?: () => void) {
      for (let i = Math.round(seconds / STEP); i > 0; i--) {
        elapsed += STEP;
        launcher.update(STEP, elapsed);
        goblins.update(STEP, elapsed);
        eachStep?.();
      }
    },
    /** Throws so that the ball flies past the middle of the goblin with this much space in between. */
    throwPast(goblin: Goblin, distance: number) {
      const middle = goblin.aimTarget.getWorldCenter(new THREE.Vector3());
      const start = middle.clone().add(new THREE.Vector3(distance, 0, 4));
      launcher.tryFire(start, new THREE.Vector3(0, 0, -1));
    },
  };
}

const standing: GoblinPath = {
  sample(_age, out) {
    out.position.set(0, 0, -6);
    out.rotationY = 0;
    out.scale = 1;
    return true;
  },
};

describe('Launen', () => {
  it('ein Kobold ist frech, nach einem Treffer ist ihm schwindelig', () => {
    const { goblins, step } = createClearing();
    const goblin = goblins.spawnGoblin('runner');
    expect(goblin.getMood()).toBe('cheeky');
    goblin.triggerHit(goblin.group.position.clone());
    expect(goblin.getMood()).toBe('dizzy');
    step(0.5);
    expect(goblin.getMood()).toBe('dizzy');
  });

  it('jede Laune hat ein eigenes Gesicht', () => {
    const goblin = createClearing().goblins.spawnGoblin('runner');
    const faces = (['cheeky', 'surprised', 'dizzy', 'laughing'] as const).map((mood) => {
      goblin.setMood(mood);
      return (goblin.group.getObjectByName('GoblinFace') as THREE.Mesh).geometry;
    });
    expect(new Set(faces).size).toBe(4);
  });

  it('staunt 0,6 s lang, wenn ein Schneeball knapp vorbeifliegt', () => {
    const { goblins, step, throwPast } = createClearing();
    const goblin = goblins.spawnGoblin('runner', false, standing);
    throwPast(goblin, 1);
    let seconds = 0;
    step(2, () => {
      if (goblin.getMood() === 'surprised') seconds += STEP;
    });
    expect(goblin.isActive()).toBe(true);
    expect(goblin.getMood()).toBe('cheeky');
    // A few steps longer than 0.6 s, because the ball needs a moment to fly past.
    expect(seconds).toBeGreaterThanOrEqual(0.55);
    expect(seconds).toBeLessThanOrEqual(0.8);
  });

  it('ein Schneeball in 1,5 m Abstand lässt ihn kalt', () => {
    const { goblins, step, throwPast } = createClearing();
    const goblin = goblins.spawnGoblin('runner', false, standing);
    throwPast(goblin, 1.5);
    step(1, () => expect(goblin.getMood()).toBe('cheeky'));
  });

  it('blinzelt alle 2 bis 5 Sekunden', () => {
    const { goblins, step } = createClearing();
    const goblin = goblins.spawnGoblin('runner', false, standing);
    const face = goblin.group.getObjectByName('GoblinFace') as THREE.Mesh;
    const open = face.geometry;
    const blinks: number[] = [];
    let time = 0;
    let wasOpen = true;
    step(60, () => {
      time += STEP;
      if (wasOpen && face.geometry !== open) blinks.push(time);
      wasOpen = face.geometry === open;
    });
    expect(blinks.length).toBeGreaterThanOrEqual(11);
    for (let i = 1; i < blinks.length; i++) {
      expect(blinks[i] - blinks[i - 1]).toBeGreaterThan(1.9);
      expect(blinks[i] - blinks[i - 1]).toBeLessThan(5.4);
    }
  });

  it('dreht den Kopf zur Spielerin, während er quer läuft', () => {
    const { goblins, step } = createClearing();
    const goblin = goblins.spawnGoblin('runner', false, {
      sample(_age, out) {
        out.position.set(0, 0, -6);
        out.rotationY = 1;
        out.scale = 1;
        return true;
      },
    });
    step(1);
    const face = goblin.group.getObjectByName('GoblinFace') as THREE.Mesh;
    const looks = face.getWorldDirection(new THREE.Vector3());
    expect(looks.angleTo(new THREE.Vector3(0, 0, 1))).toBeLessThan(0.1);
  });
});

describe('Entkommen', () => {
  it.each([
    ['Winterlichtung', null],
    ['Wohnzimmer', room],
  ] as const)('%s: jede Art lacht 0,8 s im Stehen und meldet sich genau einmal', (_name, layout) => {
    for (const kind of KINDS) {
      const { goblins, escaped, step } = createClearing();
      if (layout) goblins.setLayout(layout);
      const goblin = goblins.spawnGoblin(kind);
      const spots: THREE.Vector3[] = [];
      step(40, () => {
        if (goblin.getMood() === 'laughing' && !goblin.isDone()) spots.push(goblin.group.position.clone());
      });
      expect(goblin.isDone()).toBe(true);
      expect(escaped).toHaveBeenCalledTimes(1);
      const [{ worldX, worldZ }] = escaped.mock.calls[0];
      expect(Math.hypot(worldX - spots[0].x, worldZ - spots[0].z)).toBeLessThan(0.01);
      const still = spots.filter((p) => p.distanceTo(spots[0]) < 1e-6).length;
      expect(still * STEP).toBeGreaterThanOrEqual(0.75);
      expect(still * STEP).toBeLessThanOrEqual(0.9);
      expect(goblins.group.children).toHaveLength(0);
    }
  });

  it('winkt in voller Größe, bevor er in ein Portal schrumpft', () => {
    const { goblins, escaped, step } = createClearing();
    goblins.setLayout(room);
    const goblin = goblins.spawnGoblin('runner', false, {
      sample(age, out) {
        out.position.set(age * 0.3, 0, -2.4);
        out.rotationY = Math.PI / 2;
        out.scale = 0.6 * Math.min(1, age / 0.4, (3 - age) / 0.4);
        return age < 3;
      },
    });
    const sizes: number[] = [];
    step(5, () => {
      if (goblin.getMood() === 'laughing' && !goblin.isDone()) sizes.push(goblin.group.scale.x);
    });
    expect(sizes.filter((s) => s > 0.55).length * STEP).toBeGreaterThanOrEqual(0.75);
    expect(sizes[sizes.length - 1]).toBeLessThan(0.15);
    expect(escaped).toHaveBeenCalledTimes(1);
  });

  it('ein getroffener Kobold meldet kein Entkommen', () => {
    const { goblins, escaped, step } = createClearing();
    const goblin = goblins.spawnGoblin('runner');
    step(3);
    goblin.triggerHit(goblin.group.position.clone());
    step(30);
    expect(goblin.isDone()).toBe(true);
    expect(escaped).not.toHaveBeenCalled();
  });

  it('wer entkommen ist, zählt nicht mehr mit und ist nicht mehr zu treffen', () => {
    const { goblins, step } = createClearing();
    const goblin = goblins.spawnGoblin('runner');
    let checked = false;
    step(20, () => {
      if (goblin.getMood() !== 'laughing' || goblin.isDone() || checked) return;
      checked = true;
      expect(goblins.getActiveCount()).toBe(0);
      goblin.triggerHit(goblin.group.position.clone());
      expect(goblin.getMood()).toBe('laughing');
    });
    expect(checked).toBe(true);
    expect(goblins.getTotalGoblinsHit()).toBe(0);
  });

  it('beim Aufräumen am Rundenende meldet sich niemand', () => {
    const { goblins, escaped, step } = createClearing();
    goblins.spawnGoblin('sledder');
    step(1);
    goblins.clearAll();
    step(1);
    expect(escaped).not.toHaveBeenCalled();
  });
});
