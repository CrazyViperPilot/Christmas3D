import * as THREE from 'three';
import { DifficultyId } from '../core/Config';
import { EventBus } from '../core/EventBus';
import { GiftManager } from './Gift';
import { Goblin } from './Goblin';
import type { GoblinKind } from './goblinPaths';
import { disposeOwned } from './meshCache';
import { ParticleBurstPool } from './ParticleBurstPool';
import { createWinterLayout, withoutBossPortal, type PlayLayout } from './PlayLayout';
import { SnowballLauncher } from './SnowballLauncher';

/**
 * Spawns, tracks, and updates active Ice Goblins in the clearing,
 * connecting them cleanly to SnowballLauncher and GiftManager.
 */
export class GoblinManager {
  public readonly group: THREE.Group;

  private readonly bus: EventBus;
  private readonly launcher: SnowballLauncher;
  private readonly gifts: GiftManager;
  private readonly particles: ParticleBurstPool;

  private readonly goblins: Goblin[] = [];
  /** The one new goblins use: `fullLayout`, or the one without the boss's portal. */
  private layout: PlayLayout;
  private fullLayout: PlayLayout;
  private bossLayout: PlayLayout;
  private bossExpected = false;
  private difficulty: DifficultyId = 'snowflake';
  private autoSpawning = false;
  private spawnTimer = 0.6;
  private nextId = 1;
  private totalGoblinsHit = 0;

  constructor(
    bus: EventBus,
    launcher: SnowballLauncher,
    gifts: GiftManager,
    particles: ParticleBurstPool,
    hidingSpots: THREE.Vector3[]
  ) {
    this.bus = bus;
    this.launcher = launcher;
    this.gifts = gifts;
    this.particles = particles;
    this.layout = this.fullLayout = createWinterLayout(hidingSpots);
    this.bossLayout = withoutBossPortal(this.layout);

    this.group = new THREE.Group();
    this.group.name = 'IceGoblins';
  }

  /** Changes where goblins walk and how big they are; goblins already on their way keep their path. */
  public setLayout(layout: PlayLayout): void {
    this.fullLayout = layout;
    this.bossLayout = withoutBossPortal(layout);
    this.setBossExpected(this.bossExpected);
  }

  /** While the boss is there or about to come, new goblins stay away from its portal. */
  public setBossExpected(expected: boolean): void {
    this.bossExpected = expected;
    this.layout = expected ? this.bossLayout : this.fullLayout;
  }

  public setDifficulty(difficulty: DifficultyId): void {
    this.difficulty = difficulty;
  }

  public setAutoSpawning(enabled: boolean): void {
    this.autoSpawning = enabled;
    if (enabled && this.goblins.length === 0) {
      this.spawnTimer = 0.25;
    }
  }

  public getTotalGoblinsHit(): number {
    return this.totalGoblinsHit;
  }

  public getActiveCount(): number {
    let count = 0;
    for (const g of this.goblins) if (g.isActive()) count++;
    return count;
  }

  public spawnGoblin(kind: GoblinKind, isGolden = false): Goblin {
    const id = `goblin-${this.nextId++}`;

    const goblin = new Goblin(
      {
        id,
        kind,
        isGolden,
        difficulty: this.difficulty,
        layout: this.layout,
      },
      (hitGoblin, giftWorldPos, hitPoint) => {
        this.totalGoblinsHit++;
        // Drop the exact stolen gift carried by this goblin into the snow!
        this.gifts.spawnDroppedGift(
          hitGoblin.isGolden ? 'gold' : 'normal',
          hitGoblin.giftPalette,
          giftWorldPos
        );
        this.particles.burst(hitPoint, hitGoblin.isGolden ? 'gold' : 'hit', 18);
        this.bus.emit('goblin:hit', {
          goblinId: hitGoblin.id,
          isGolden: hitGoblin.isGolden,
          worldX: hitPoint.x,
          worldY: hitPoint.y,
          worldZ: hitPoint.z,
        });
      }
    );

    this.goblins.push(goblin);
    this.group.add(goblin.group);
    this.launcher.registerTarget(goblin.aimTarget);
    return goblin;
  }

  public clearAll(): void {
    for (const g of this.goblins) {
      this.discard(g);
    }
    this.goblins.length = 0;
  }

  public update(dt: number, elapsed: number): void {
    // Update active & tumbling goblins
    for (let i = this.goblins.length - 1; i >= 0; i--) {
      const g = this.goblins[i];
      const alive = g.update(dt, elapsed, this.particles);
      if (!alive || g.isDone()) {
        this.discard(g);
        this.goblins.splice(i, 1);
      }
    }

    // Continuous lively demo spawning (used in Paket 3–4 until WaveDirector takes over in Paket 5)
    if (this.autoSpawning) {
      const maxSimultaneous = this.difficulty === 'pro' ? 5 : 4;
      const interval = this.difficulty === 'pro' ? 1.85 : 2.55;

      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.getActiveCount() < maxSimultaneous) {
        this.spawnTimer = interval;

        // Pick a fun mix of all 3 goblin behaviors (avoid crowding multiple peekers)
        const activePeekers = this.goblins.filter((g) => g.kind === 'peeker' && g.isActive()).length;
        const roll = Math.random();
        let kind: GoblinKind;
        if (roll < 0.44) {
          kind = 'runner';
        } else if (roll < 0.78) {
          kind = 'sledder';
        } else {
          kind = activePeekers < 2 ? 'peeker' : 'runner';
        }

        const isGolden = Math.random() < 0.22;
        this.spawnGoblin(kind, isGolden);
      }
    }
  }

  private discard(goblin: Goblin): void {
    this.launcher.unregisterTarget(goblin.aimTarget);
    this.group.remove(goblin.group);
    disposeOwned(goblin.group);
  }
}
