import * as THREE from 'three';
import { DifficultyId } from '../../src/core/Config';
import { EventBus } from '../../src/core/EventBus';
import { StateMachine } from '../../src/core/StateMachine';
import { GiftManager } from '../../src/gameplay/Gift';
import { GoblinManager } from '../../src/gameplay/Goblin';
import { ParticleBurstPool } from '../../src/gameplay/ParticleBurstPool';
import { ScoreManager } from '../../src/gameplay/ScoreManager';
import type { AimTarget, SnowballLauncher } from '../../src/gameplay/SnowballLauncher';
import { SnowmanBoss } from '../../src/gameplay/SnowmanBoss';
import { StarLasso } from '../../src/gameplay/StarLasso';
import { WaveDirector } from '../../src/gameplay/WaveDirector';
import type { InputManager } from '../../src/input/InputManager';
import { WorldProps } from '../../src/world/Props';
import { Sleigh } from '../../src/world/Sleigh';

const STEP_SECONDS = 0.05;

export interface RoundHarness {
  bus: EventBus;
  stateMachine: StateMachine;
  director: WaveDirector;
  score: ScoreManager;
  gifts: GiftManager;
  goblins: GoblinManager;
  boss: SnowmanBoss;
  lasso: StarLasso;
  sleigh: Sleigh;
  particles: ParticleBurstPool;
  /** Targets currently registered at the (fake) launcher. */
  targets: Set<AimTarget>;
  /** Advances the game in 0.05 s steps, in the same order as the app's main loop. */
  step(seconds: number): void;
  /** Reports hits to the boss, as if snowballs had reached it. */
  hitBoss(times: number): void;
  pressLasso(): void;
  releaseLasso(): void;
}

/** A complete round without renderer: only input and launcher are fakes. */
export function createRound(difficulty: DifficultyId = 'snowflake'): RoundHarness {
  const scene = new THREE.Scene();
  const bus = new EventBus();
  const stateMachine = new StateMachine(bus, 'MENU');
  const targets = new Set<AimTarget>();
  const lassoStart = new Set<() => void>();
  const lassoEnd = new Set<() => void>();
  const noop = (): void => undefined;

  const input = {
    attachLauncherTool: noop,
    attachLassoTool: (tool: THREE.Object3D) => {
      tool.position.set(-0.3, 1.2, -0.4);
      scene.add(tool);
    },
    onFire: () => noop,
    onLassoStart: (cb: () => void) => {
      lassoStart.add(cb);
      return () => lassoStart.delete(cb);
    },
    onLassoEnd: (cb: () => void) => {
      lassoEnd.add(cb);
      return () => lassoEnd.delete(cb);
    },
    getLassoPose: () => ({
      origin: new THREE.Vector3(-0.3, 1.2, -0.4),
      direction: new THREE.Vector3(0, -0.2, -1).normalize(),
    }),
    getLauncherPose: () => ({
      origin: new THREE.Vector3(0.3, 1.2, -0.4),
      direction: new THREE.Vector3(0, 0, -1),
    }),
    pulseLauncherHaptic: noop,
    pulseLassoHaptic: noop,
    isInXR: () => false,
  } as unknown as InputManager;

  const launcher = {
    registerTarget: (target: AimTarget) => targets.add(target),
    unregisterTarget: (target: AimTarget) => targets.delete(target),
    setDifficulty: noop,
    forEachSnowball: noop,
    activateTurbo: noop,
  } as unknown as SnowballLauncher;

  const particles = new ParticleBurstPool(scene);
  const sleigh = new Sleigh();
  const gifts = new GiftManager(particles);
  const camera = new THREE.Object3D();
  camera.position.set(0, 1.42, 0);
  const goblins = new GoblinManager(bus, launcher, gifts, particles, new WorldProps().hidingSpots, camera);
  const lasso = new StarLasso(scene, bus, input, gifts, sleigh, particles);
  // ScoreManager must subscribe before WaveDirector, otherwise the mega gift is missing in the result.
  const score = new ScoreManager(bus);
  const boss = new SnowmanBoss(scene, bus, launcher, gifts, particles);
  const director = new WaveDirector({
    bus,
    stateMachine,
    goblins,
    gifts,
    boss,
    lasso,
    sleigh,
    score,
    particles,
  });
  scene.add(sleigh.group, gifts.group, goblins.group, boss.group);
  director.setDifficulty(difficulty);

  let elapsed = 0;
  return {
    bus,
    stateMachine,
    director,
    score,
    gifts,
    goblins,
    boss,
    lasso,
    sleigh,
    particles,
    targets,
    step(seconds) {
      for (let i = Math.round(seconds / STEP_SECONDS); i > 0; i--) {
        elapsed += STEP_SECONDS;
        sleigh.update(STEP_SECONDS, elapsed);
        lasso.update(STEP_SECONDS, elapsed);
        goblins.update(STEP_SECONDS, elapsed);
        boss.update(STEP_SECONDS, elapsed);
        gifts.update(STEP_SECONDS, elapsed);
        director.update(STEP_SECONDS);
        score.update(STEP_SECONDS);
        particles.update(STEP_SECONDS);
      }
    },
    hitBoss(times) {
      for (let i = 0; i < times; i++) {
        const target = [...targets].find((t) => t.id === 'snowman-boss');
        target?.onHit(target.getWorldCenter(new THREE.Vector3()));
      }
    },
    pressLasso: () => lassoStart.forEach((cb) => cb()),
    releaseLasso: () => lassoEnd.forEach((cb) => cb()),
  };
}
