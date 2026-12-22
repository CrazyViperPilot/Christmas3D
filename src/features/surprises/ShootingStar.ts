import * as THREE from 'three';
import type { EventBus } from '../../core/EventBus';
import type { AimTarget, SnowballLauncher } from '../../gameplay/SnowballLauncher';
import { buildShootingStar } from './shootingStarVisual';

/** Seconds after the start of a wave between which the star appears. */
const EARLIEST = 10;
const LATEST = 40;
const VISIBLE_SECONDS = 4;
const HIT_RADIUS = 1.2;
const TURBO_SECONDS = 5;
const FADE_SECONDS = 0.4;

/** A flat arch in front of the player; slow enough that a throw straight at the star hits it. */
const HALF_WIDTH = 4;
const LOW = 2.8;
const ARCH = 0.8;
const DISTANCE = 6.2;

/**
 * Crosses the sky once in wave 1 and once in wave 2. Whoever hits it gets
 * the glitter turbo; whoever misses it has lost nothing.
 */
export class ShootingStar {
  public readonly group: THREE.Group;
  public readonly aimTarget: AimTarget;

  private readonly random: () => number;
  /** Seconds until the star appears; negative while it flies; null if none is coming. */
  private countdown: number | null = null;
  private direction = 1;

  constructor(deps: { bus: EventBus; launcher: SnowballLauncher; random: () => number }) {
    const { bus, launcher, random } = deps;
    this.random = random;
    this.group = buildShootingStar();
    this.group.visible = false;

    this.aimTarget = {
      id: 'shooting-star',
      hitRadius: HIT_RADIUS,
      isActive: () => this.group.visible,
      getWorldCenter: (target) => this.group.getWorldPosition(target),
      onHit: () => {
        if (!this.group.visible) return;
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
    const way = age / VISIBLE_SECONDS;
    this.group.visible = true;
    this.group.position.set(
      this.direction * (way * 2 - 1) * HALF_WIDTH,
      LOW + Math.sin(way * Math.PI) * ARCH,
      -DISTANCE
    );
    // The tail points back along the arch
    const rise = Math.cos(way * Math.PI) * Math.PI * ARCH;
    this.group.scale.setScalar(Math.min(1, age / FADE_SECONDS, (VISIBLE_SECONDS - age) / FADE_SECONDS));
    this.group.children[0].rotation.z = Math.atan2(rise, 2 * HALF_WIDTH * this.direction);
    this.group.children[1].rotation.z = Math.sin(age * 5) * 0.25;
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
