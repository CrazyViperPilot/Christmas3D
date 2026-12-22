import * as THREE from 'three';
import type { EventBus } from '../../core/EventBus';
import type { GoblinManager } from '../../gameplay/Goblin';
import type { GoblinPath, PathSample } from '../../gameplay/goblinPaths';

const PROBABILITY = 0.25;
const MARCHERS = 5;
/** Seconds after the start of wave 2 between which the first goblin sets off. */
const EARLIEST = 5;
const LATEST = 20;
/** Distance between two marchers, in goblin sizes. */
const GAP = 1.4;

/** Now and then five goblins march through wave 2 in single file, the last one with a golden gift. */
export class GoblinParade {
  private readonly goblins: GoblinManager;
  private readonly random: () => number;

  private paradedThisRound = false;
  /** Seconds until the next goblin sets off. */
  private countdown = 0;
  private remaining = 0;
  private path: GoblinPath | null = null;
  private interval = 0;

  constructor(deps: { bus: EventBus; goblins: GoblinManager; random: () => number }) {
    this.goblins = deps.goblins;
    this.random = deps.random;

    deps.bus.on('wave:changed', ({ phase }) => {
      this.remaining = 0;
      if (phase === 1) this.paradedThisRound = false;
      if (phase === 2 && !this.paradedThisRound && this.random() < PROBABILITY) this.schedule();
    });
    deps.bus.on('state:changed', ({ to }) => {
      if (to !== 'PLAYING') this.remaining = 0;
    });
  }

  public update(dt: number): void {
    if (this.remaining === 0) return;
    this.countdown -= dt;
    if (this.countdown > 0) return;

    if (!this.path) {
      // Not earlier, because the layout may change until then
      this.path = this.goblins.createPath('runner');
      this.interval = secondsToWalk(this.path, GAP);
    }
    this.goblins.spawnGoblin('runner', this.remaining === 1, this.path);
    this.remaining--;
    this.countdown += this.interval;
  }

  private schedule(): void {
    this.paradedThisRound = true;
    this.remaining = MARCHERS;
    this.countdown = EARLIEST + this.random() * (LATEST - EARLIEST);
    this.path = null;
  }
}

/** How long a goblin needs from the start of the path until it has gone `sizes` times its own size. */
function secondsToWalk(path: GoblinPath, sizes: number): number {
  const start = new THREE.Vector3();
  const sample: PathSample = { position: new THREE.Vector3(), rotationY: 0, scale: 1 };
  path.sample(0, sample);
  start.copy(sample.position);
  let age = 0;
  while (path.sample(age, sample)) {
    if (sample.scale > 0 && sample.position.distanceTo(start) >= sizes * sample.scale) break;
    age += 0.05;
  }
  return age;
}
