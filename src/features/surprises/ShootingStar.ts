import * as THREE from 'three';
import type { EventBus } from '../../core/EventBus';
import type { GoblinManager } from '../../gameplay/Goblin';
import type { ParticleBurstPool } from '../../gameplay/ParticleBurstPool';
import type { PlayLayout } from '../../gameplay/PlayLayout';
import type { AimTarget, SnowballLauncher } from '../../gameplay/SnowballLauncher';
import { buildShootingStar } from './shootingStarVisual';

/** Seconds after the start of a wave between which the star appears. */
const EARLIEST = 10;
const LATEST = 40;
const VISIBLE_SECONDS = 4;
const HIT_RADIUS = 1.2;
const TURBO_SECONDS = 5;
const FADE_SECONDS = 0.4;

const SPARKLE_INTERVAL = 0.12;

/** A flat arch in front of the player; slow enough that a throw straight at the star hits it. */
interface Sky {
  halfWidth: number;
  low: number;
  arch: number;
  distance: number;
  starScale: number;
  hitScale: number;
}

const CLEARING_SKY: Sky = {
  halfWidth: 4,
  low: 2.8,
  arch: 0.8,
  distance: 6.2,
  starScale: 1,
  hitScale: 1,
};

/** Between the walls and below the ceiling of a living room. */
function roomSky({ laneHalfWidth, laneFarZ, goblinScale }: PlayLayout): Sky {
  return {
    halfWidth: laneHalfWidth * 0.6,
    low: 1.65,
    arch: 0.3,
    distance: -laneFarZ * 0.75,
    starScale: goblinScale * 0.6,
    // Otherwise the target would be so big that it catches throws at the goblins below
    hitScale: goblinScale,
  };
}

/**
 * Crosses the sky once in wave 1 and once in wave 2. Whoever hits it gets
 * the glitter turbo; whoever misses it has lost nothing.
 */
export class ShootingStar {
  public readonly group: THREE.Group;
  public readonly aimTarget: AimTarget;

  private readonly bus: EventBus;
  private readonly goblins: GoblinManager;
  private readonly particles: ParticleBurstPool;
  private readonly random: () => number;
  /** Seconds until the star appears; negative while it flies; null if none is coming. */
  private countdown: number | null = null;
  private direction = 1;
  private sky = CLEARING_SKY;
  private sparkleTimer = 0;

  constructor(deps: {
    bus: EventBus;
    launcher: SnowballLauncher;
    /** Knows where there is room to play. */
    goblins: GoblinManager;
    particles: ParticleBurstPool;
    random: () => number;
  }) {
    const { bus, launcher } = deps;
    this.bus = bus;
    this.goblins = deps.goblins;
    this.particles = deps.particles;
    this.random = deps.random;
    this.group = buildShootingStar();
    this.group.visible = false;

    this.aimTarget = {
      id: 'shooting-star',
      hitRadius: HIT_RADIUS,
      isActive: () => this.group.visible,
      getWorldCenter: (target) => this.group.getWorldPosition(target),
      onHit: () => {
        if (!this.group.visible) return;
        this.particles.burst(this.group.position, 'turbo', 26);
        this.stop();
        launcher.activateTurbo(TURBO_SECONDS);
        bus.emit('star:caught');
      },
    };
    launcher.registerTarget(this.aimTarget);

    bus.on('wave:changed', ({ phase }) => {
      if (phase < 3) this.schedule();
      else this.stop();
    });
    bus.on('state:changed', ({ to }) => {
      if (to !== 'PLAYING') this.stop();
    });
  }

  public update(dt: number): void {
    if (this.countdown === null) return;
    this.countdown -= dt;
    if (this.countdown > 0) return;

    const age = -this.countdown;
    if (age >= VISIBLE_SECONDS) {
      this.stop();
      return;
    }
    if (!this.group.visible) this.appear();
    const { halfWidth, low, arch, distance, starScale } = this.sky;
    const way = age / VISIBLE_SECONDS;
    this.group.position.set(
      this.direction * (way * 2 - 1) * halfWidth,
      low + Math.sin(way * Math.PI) * arch,
      -distance
    );
    const fade = Math.min(1, age / FADE_SECONDS, (VISIBLE_SECONDS - age) / FADE_SECONDS);
    this.group.scale.setScalar(Math.max(0.01, fade) * starScale);
    // The tail points back along the arch
    const [tail, star] = this.group.children;
    const rise = Math.cos(way * Math.PI) * Math.PI * arch;
    tail.rotation.z = Math.atan2(rise, 2 * halfWidth * this.direction);
    star.rotation.z = Math.sin(age * 5) * 0.25;

    this.sparkleTimer -= dt;
    if (this.sparkleTimer <= 0) {
      this.sparkleTimer = SPARKLE_INTERVAL;
      this.particles.burst(this.group.position, 'gold', 1);
    }
  }

  private appear(): void {
    const layout = this.goblins.getLayout();
    this.sky = layout.portals.length > 0 ? roomSky(layout) : CLEARING_SKY;
    this.aimTarget.hitRadius = HIT_RADIUS * this.sky.hitScale;
    this.group.visible = true;
    this.bus.emit('star:appeared');
  }

  private schedule(): void {
    this.stop();
    this.countdown = EARLIEST + this.random() * (LATEST - EARLIEST);
    this.direction = this.random() < 0.5 ? 1 : -1;
  }

  private stop(): void {
    this.countdown = null;
    this.group.visible = false;
  }
}
