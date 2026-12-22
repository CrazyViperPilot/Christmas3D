import * as THREE from 'three';
import { DIFFICULTIES, DifficultyId } from '../core/Config';
import { EventBus } from '../core/EventBus';
import { GiftManager } from './Gift';
import { Goblin } from './Goblin';
import { createPath, type GoblinKind, type GoblinPath } from './goblinPaths';
import { disposeOwned } from './meshCache';
import { ParticleBurstPool } from './ParticleBurstPool';
import { createWinterLayout, withoutBossPortal, type PlayLayout } from './PlayLayout';
import { SnowballLauncher } from './SnowballLauncher';

/** A snowball that comes closer than this (m) makes a goblin jump. */
const STARTLE_DISTANCE = 1.2;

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
  private nextId = 1;
  private totalGoblinsHit = 0;
  private readonly tmpCenter = new THREE.Vector3();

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

  public getLayout(): PlayLayout {
    return this.layout;
  }

  /** Factor for all walking speeds, from the difficulty. */
  public getSpeed(): number {
    return DIFFICULTIES[this.difficulty].goblinSpeedMultiplier;
  }

  public setDifficulty(difficulty: DifficultyId): void {
    this.difficulty = difficulty;
  }

  public getTotalGoblinsHit(): number {
    return this.totalGoblinsHit;
  }

  public getActiveCount(): number {
    let count = 0;
    for (const g of this.goblins) if (g.isActive()) count++;
    return count;
  }

  /** @param path instead of a random way through the current layout; several goblins may share it */
  public spawnGoblin(kind: GoblinKind, isGolden = false, path?: GoblinPath): Goblin {
    const id = `goblin-${this.nextId++}`;

    const goblin = new Goblin(
      {
        id,
        kind,
        isGolden,
        speed: this.getSpeed(),
        path: path ?? createPath(kind, this.layout, this.getSpeed(), Math.random),
        fullScale: this.layout.goblinScale,
      },
      {
        onHit: (hitGoblin, giftWorldPos, hitPoint) => {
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
        },
        onEscaped: ({ group: { position } }) =>
          this.bus.emit('goblin:escaped', { worldX: position.x, worldY: position.y, worldZ: position.z }),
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
    this.launcher.forEachSnowball(this.startleNearby);

    for (let i = this.goblins.length - 1; i >= 0; i--) {
      const g = this.goblins[i];
      const alive = g.update(dt, elapsed, this.particles);
      if (!alive || g.isDone()) {
        this.discard(g);
        this.goblins.splice(i, 1);
      }
    }
  }

  private readonly startleNearby = (snowball: THREE.Vector3): void => {
    for (const g of this.goblins) {
      const center = g.aimTarget.getWorldCenter(this.tmpCenter);
      if (center.distanceTo(snowball) < STARTLE_DISTANCE) g.startle();
    }
  };

  private discard(goblin: Goblin): void {
    this.launcher.unregisterTarget(goblin.aimTarget);
    this.group.remove(goblin.group);
    disposeOwned(goblin.group);
  }
}
