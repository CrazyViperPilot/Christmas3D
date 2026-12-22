import type { EventBus } from '../../core/EventBus';
import type { GoblinManager } from '../../gameplay/Goblin';
import { ParadePath } from './ParadePath';

const PROBABILITY = 0.25;
const MARCHERS = 5;
/** Seconds after the start of wave 2 between which the first goblin sets off. */
const EARLIEST = 5;
const LATEST = 20;
/** Distance between two marchers, in goblin sizes. */
const GAP = 1.2;

/** Now and then five goblins march through wave 2 in single file, the last one with a golden gift. */
export class GoblinParade {
  private readonly goblins: GoblinManager;
  private readonly random: () => number;
  private readonly onStart: () => void;

  private paradedThisRound = false;
  /** Seconds until the next goblin sets off. */
  private countdown = 0;
  private remaining = 0;
  private path: ParadePath | null = null;

  constructor(deps: {
    bus: EventBus;
    goblins: GoblinManager;
    random: () => number;
    onStart?: () => void;
  }) {
    this.goblins = deps.goblins;
    this.random = deps.random;
    this.onStart = deps.onStart ?? (() => undefined);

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

    const layout = this.goblins.getLayout();
    if (!this.path) {
      this.path = new ParadePath(layout, this.goblins.getSpeed());
      this.onStart();
    }
    this.goblins.spawnGoblin('runner', this.remaining === 1, this.path);
    this.remaining--;
    this.countdown += this.path.secondsFor(GAP * layout.goblinScale);
  }

  private schedule(): void {
    this.paradedThisRound = true;
    this.remaining = MARCHERS;
    this.countdown = EARLIEST + this.random() * (LATEST - EARLIEST);
    this.path = null;
  }
}
