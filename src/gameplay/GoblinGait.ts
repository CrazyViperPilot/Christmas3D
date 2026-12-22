import * as THREE from 'three';
import type { GoblinKind } from './goblinPaths';
import type { GoblinVisual } from './goblinVisual';
import type { ParticleBurstPool } from './ParticleBurstPool';

/** Faster than this (m/s), a peeker is running and no longer just teasing. */
const PEEKER_RUN_SPEED = 2;
/** Sideways speed (m/s) from which a peeker leans into its move. */
const PEEKER_LEAN_SPEED = 1;

/** How a goblin's body moves while it is on its way: waddling, sledding or teasing. */
export class GoblinGait {
  private trailTimer = 0;
  private peekLean = 0;
  private peekLeanTarget = 0;
  private readonly feet: THREE.Mesh[];
  private readonly tmpTail = new THREE.Vector3();

  constructor(
    private readonly kind: GoblinKind,
    private readonly isGolden: boolean,
    private readonly speed: number,
    private readonly body: THREE.Group,
    visual: GoblinVisual
  ) {
    this.feet = visual.feet;
  }

  /** @param moved how far `group` came since the last frame */
  public update(
    dt: number,
    elapsed: number,
    group: THREE.Object3D,
    moved: THREE.Vector3,
    particles: ParticleBurstPool
  ): void {
    if (this.kind === 'runner') this.animateRunner(elapsed);
    else if (this.kind === 'sledder') this.animateSledder(dt, elapsed, group, particles);
    else this.animatePeeker(dt, elapsed, group.rotation.y, moved);
  }

  /** Bouncy cartoon waddle. */
  private animateRunner(elapsed: number): void {
    const stride = elapsed * 13 * this.speed;
    this.body.position.y = Math.abs(Math.sin(stride)) * 0.14;
    this.body.rotation.z = Math.sin(stride) * 0.12;
    const [left, right] = this.feet;
    left.position.z = Math.sin(stride) * 0.12;
    right.position.z = -Math.sin(stride) * 0.12;
  }

  private animateSledder(dt: number, elapsed: number, group: THREE.Object3D, particles: ParticleBurstPool): void {
    // Fun lean into the slalom curve: the more the tray turns away from straight across, the more
    this.body.rotation.z = Math.cos(group.rotation.y) * -0.62;
    this.body.position.y = Math.abs(Math.sin(elapsed * 16)) * 0.04;

    // Little snow trail puffs behind the baking tray
    this.trailTimer += dt;
    if (this.trailTimer >= 0.22) {
      this.trailTimer = 0;
      const tailPos = this.tmpTail.copy(group.position);
      tailPos.y = 0.14;
      particles.burst(tailPos, this.isGolden ? 'gold' : 'snow', 3);
    }
  }

  private animatePeeker(dt: number, elapsed: number, facing: number, moved: THREE.Vector3): void {
    if (dt <= 0) return;
    const sideways = (moved.x * Math.cos(facing) - moved.z * Math.sin(facing)) / dt;
    if (Math.abs(sideways) > PEEKER_LEAN_SPEED) this.peekLeanTarget = Math.sign(sideways) * 0.18;
    this.peekLean = THREE.MathUtils.lerp(this.peekLean, this.peekLeanTarget, Math.min(1, dt * 8));

    // Cheeky leaning wiggle while waving the gift!
    this.body.rotation.z = this.peekLean + Math.sin(elapsed * 8) * 0.08;
    const running = moved.length() / dt > PEEKER_RUN_SPEED;
    this.body.position.y = running
      ? Math.abs(Math.sin(elapsed * 14)) * 0.12
      : Math.abs(Math.sin(elapsed * 6)) * 0.08;
  }
}
