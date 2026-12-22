import * as THREE from 'three';
import { DIFFICULTIES, DifficultyId } from '../core/Config';
import { GiftVisualPalette, pickGiftPalette } from './Gift';
import { createPath, type GoblinKind, type GoblinPath, type PathSample } from './goblinPaths';
import { buildGoblinVisual, type GoblinVisual } from './goblinVisual';
import { ParticleBurstPool } from './ParticleBurstPool';
import type { PlayLayout } from './PlayLayout';
import { AimTarget } from './SnowballLauncher';

export { GoblinManager } from './GoblinManager';
export type { GoblinKind } from './goblinPaths';

type GoblinState = 'active' | 'tumbling' | 'done';
type GoblinHitCallback = (goblin: Goblin, giftWorldPos: THREE.Vector3, hitPoint: THREE.Vector3) => void;

/** Faster than this (m/s), a peeker is running and no longer just teasing. */
const PEEKER_RUN_SPEED = 2;
/** Small goblins get a more generous target than their size, so they stay easy to hit. */
const MIN_HIT_SCALE = 0.75;
/** Below this size a goblin is still inside its portal. */
const MIN_TARGET_SCALE = 0.1;
/** Sideways speed (m/s) from which a peeker leans into its move. */
const PEEKER_LEAN_SPEED = 1;

interface GoblinSpawnConfig {
  id: string;
  kind: GoblinKind;
  isGolden: boolean;
  difficulty: DifficultyId;
  layout: PlayLayout;
}

/**
 * Mischievous procedural 3D Ice Goblin ("Eis-Kobold") carrying a stolen gift.
 * Where it goes comes from its GoblinPath, how it looks from goblinVisual;
 * this class animates the body and handles the hit.
 */
export class Goblin {
  public readonly id: string;
  public readonly kind: GoblinKind;
  public readonly isGolden: boolean;
  public readonly group: THREE.Group;
  public readonly aimTarget: AimTarget;

  public readonly giftPalette: GiftVisualPalette;

  private readonly bodyPivot: THREE.Group;
  private readonly visual: GoblinVisual;
  private readonly path: GoblinPath;
  private readonly pathSample: PathSample;
  private readonly onHitCallback: GoblinHitCallback;

  private state: GoblinState = 'active';
  private age = 0;
  private readonly speedMul: number;
  private trailTimer = 0;
  private peekLean = 0;
  private peekLeanTarget = 0;

  // Tumbling hit reaction state
  private readonly tumbleVelocity = new THREE.Vector3();
  private tumbleTimer = 0;

  private readonly tmpVec = new THREE.Vector3();

  constructor(cfg: GoblinSpawnConfig, onHitCallback: GoblinHitCallback) {
    this.id = cfg.id;
    this.kind = cfg.kind;
    this.isGolden = cfg.isGolden;
    this.speedMul = DIFFICULTIES[cfg.difficulty].goblinSpeedMultiplier;
    this.onHitCallback = onHitCallback;
    this.giftPalette = pickGiftPalette(cfg.isGolden ? 'gold' : 'normal');

    this.group = new THREE.Group();
    this.group.name = `Goblin_${cfg.id}`;

    this.bodyPivot = new THREE.Group();
    this.group.add(this.bodyPivot);
    this.visual = buildGoblinVisual(this.bodyPivot, cfg.kind, cfg.isGolden, this.giftPalette);

    this.path = createPath(cfg.kind, cfg.layout, this.speedMul, Math.random);
    this.pathSample = { position: this.group.position, rotationY: 0, scale: 1 };
    this.followPath();

    this.aimTarget = {
      id: this.id,
      hitRadius: (cfg.kind === 'sledder' ? 0.68 : 0.62) * Math.max(MIN_HIT_SCALE, cfg.layout.goblinScale),
      isActive: () => this.state === 'active' && this.group.scale.x > MIN_TARGET_SCALE,
      getWorldCenter: (target: THREE.Vector3) => {
        target.set(0, 0.85, 0);
        return this.group.localToWorld(target);
      },
      onHit: (hitPoint: THREE.Vector3) => {
        this.triggerHit(hitPoint);
      },
    };
  }

  public isDone(): boolean {
    return this.state === 'done';
  }

  public isActive(): boolean {
    return this.state === 'active';
  }

  public triggerHit(hitPoint: THREE.Vector3): void {
    if (this.state !== 'active') return;
    this.state = 'tumbling';
    this.tumbleTimer = 0;

    // World position of the carried gift right before detaching
    const giftWorldPos = new THREE.Vector3();
    this.visual.carriedGiftGroup.getWorldPosition(giftWorldPos);
    this.visual.carriedGiftGroup.visible = false;

    // Launch goblin into a goofy somersault backward/upward
    const away = this.group.position.clone().normalize();
    this.tumbleVelocity.set(
      away.x * 2.4 + (Math.random() - 0.5) * 1.4,
      5.4,
      away.z * 2.4 + (Math.random() - 0.5) * 1.4
    );

    this.onHitCallback(this, giftWorldPos, hitPoint);
  }

  public update(dt: number, elapsed: number, particles: ParticleBurstPool): boolean {
    this.age += dt;

    if (this.state === 'tumbling') return this.updateTumbling(dt, particles);
    if (this.state !== 'active') return false;

    const { hatTipGroup, carriedGiftGroup } = this.visual;
    // Wobbly oversized elf hat & cheeky gift bounce
    hatTipGroup.rotation.z = Math.sin(elapsed * 9.5 + this.age) * 0.24;
    hatTipGroup.rotation.x = -0.2 + Math.cos(elapsed * 7.2) * 0.14;
    carriedGiftGroup.rotation.z = Math.sin(elapsed * 6.5) * 0.09;

    const before = this.tmpVec.copy(this.group.position);
    if (!this.followPath()) {
      this.state = 'done';
      return false;
    }

    if (this.kind === 'runner') {
      this.animateRunner(elapsed);
    } else if (this.kind === 'sledder') {
      this.animateSledder(dt, elapsed, particles);
    } else {
      this.animatePeeker(dt, elapsed, before.subVectors(this.group.position, before));
    }
    return true;
  }

  private updateTumbling(dt: number, particles: ParticleBurstPool): boolean {
    this.tumbleTimer += dt;
    this.tumbleVelocity.y -= 13 * dt;
    this.group.position.addScaledVector(this.tumbleVelocity, dt * this.group.scale.x);

    // Comical somersault spin + playful shrink into a snow poof
    this.bodyPivot.rotation.x += dt * 11.5;
    this.bodyPivot.rotation.z += dt * 6.5;

    const t = Math.max(0, 1 - this.tumbleTimer / 0.72);
    this.bodyPivot.scale.setScalar(Math.max(0.05, t));

    if (this.tumbleTimer >= 0.72) {
      particles.burst(this.group.position, this.isGolden ? 'gold' : 'hit', 14);
      this.state = 'done';
      return false;
    }
    return true;
  }

  private followPath(): boolean {
    if (!this.path.sample(this.age, this.pathSample)) return false;
    this.group.rotation.y = this.pathSample.rotationY;
    this.group.scale.setScalar(this.pathSample.scale);
    return true;
  }

  /** Bouncy cartoon waddle. */
  private animateRunner(elapsed: number): void {
    const stride = elapsed * 13 * this.speedMul;
    this.bodyPivot.position.y = Math.abs(Math.sin(stride)) * 0.14;
    this.bodyPivot.rotation.z = Math.sin(stride) * 0.12;
    this.visual.leftFoot.position.z = Math.sin(stride) * 0.12;
    this.visual.rightFoot.position.z = -Math.sin(stride) * 0.12;
  }

  private animateSledder(dt: number, elapsed: number, particles: ParticleBurstPool): void {
    // Fun lean into the slalom curve: the more the tray turns away from straight across, the more
    this.bodyPivot.rotation.z = Math.cos(this.pathSample.rotationY) * -0.62;
    this.bodyPivot.position.y = Math.abs(Math.sin(elapsed * 16)) * 0.04;

    // Little snow trail puffs behind the baking tray
    this.trailTimer += dt;
    if (this.trailTimer >= 0.22) {
      this.trailTimer = 0;
      const tailPos = this.tmpVec.copy(this.group.position);
      tailPos.y = 0.14;
      particles.burst(tailPos, this.isGolden ? 'gold' : 'snow', 3);
    }
  }

  private animatePeeker(dt: number, elapsed: number, moved: THREE.Vector3): void {
    if (dt <= 0) return;
    const facing = this.pathSample.rotationY;
    const sideways = (moved.x * Math.cos(facing) - moved.z * Math.sin(facing)) / dt;
    if (Math.abs(sideways) > PEEKER_LEAN_SPEED) this.peekLeanTarget = Math.sign(sideways) * 0.18;
    this.peekLean = THREE.MathUtils.lerp(this.peekLean, this.peekLeanTarget, Math.min(1, dt * 8));

    // Cheeky leaning wiggle while waving the gift!
    this.bodyPivot.rotation.z = this.peekLean + Math.sin(elapsed * 8) * 0.08;
    const running = moved.length() / dt > PEEKER_RUN_SPEED;
    this.bodyPivot.position.y = running
      ? Math.abs(Math.sin(elapsed * 14)) * 0.12
      : Math.abs(Math.sin(elapsed * 6)) * 0.08;
  }
}
