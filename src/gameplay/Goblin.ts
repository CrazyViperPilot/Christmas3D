import * as THREE from 'three';
import { DIFFICULTIES, DifficultyId } from '../core/Config';
import { GiftVisualPalette, pickGiftPalette } from './Gift';
import type { GoblinMood } from './goblinFaceParts';
import { GoblinFace, wrapAngle } from './GoblinFace';
import type { GoblinKind, GoblinPath, PathSample } from './goblinPaths';
import { buildGoblinVisual, type GoblinVisual } from './goblinVisual';
import { ParticleBurstPool } from './ParticleBurstPool';
import { AimTarget } from './SnowballLauncher';

export { GoblinManager } from './GoblinManager';
export type { GoblinMood } from './goblinFaceParts';
export type { GoblinKind } from './goblinPaths';

/** An escaped goblin first waves and then leaves on the rest of its path. */
type GoblinState = 'active' | 'waving' | 'leaving' | 'tumbling' | 'done';

/** Faster than this (m/s), a peeker is running and no longer just teasing. */
const PEEKER_RUN_SPEED = 2;
/** Sideways speed (m/s) from which a peeker leans into its move. */
const PEEKER_LEAN_SPEED = 1;

const SURPRISE_SECONDS = 0.6;
const WAVE_SECONDS = 0.8;

/** A hit goblin flips over once, plops down on its bottom, sits there dizzy and goes up in snow. */
const FLIP_SECONDS = 0.8;
const TUMBLE_SECONDS = 1.45;
const POOF_SECONDS = 0.18;
const TUMBLE_GRAVITY = 13;
/** Height of the body's middle, around which it flips. */
const BODY_MIDDLE = 0.7;

/** Ends of paths are searched in steps of this many seconds, for at most this long. */
const PATH_SCAN_STEP = 0.05;
const PATH_SCAN_MAX = 120;

interface GoblinSpawnConfig {
  id: string;
  kind: GoblinKind;
  isGolden: boolean;
  difficulty: DifficultyId;
  path: GoblinPath;
  /** Size while walking about; paths may be smaller at their ends. */
  fullScale: number;
}

interface GoblinCallbacks {
  onHit(goblin: Goblin, giftWorldPos: THREE.Vector3, hitPoint: THREE.Vector3): void;
  onEscaped(goblin: Goblin): void;
}

/**
 * Mischievous procedural 3D Ice Goblin ("Eis-Kobold") carrying a stolen gift.
 * Where it goes comes from its GoblinPath, how it looks from goblinVisual, its
 * expression from GoblinFace; this class animates the body and handles hit and escape.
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
  private readonly face: GoblinFace;
  private readonly path: GoblinPath;
  private readonly pathSample: PathSample;
  /** Path age of the last moment in full size: there an escaping goblin stops to wave. */
  private readonly farewellAge: number;
  private readonly callbacks: GoblinCallbacks;

  private state: GoblinState = 'active';
  private age = 0;
  /** Seconds in the current state; only counted after the active part. */
  private stateAge = 0;
  private surpriseRemaining = 0;
  private readonly speedMul: number;
  private trailTimer = 0;
  private peekLean = 0;
  private peekLeanTarget = 0;
  private readonly tumbleVelocity = new THREE.Vector3();

  private readonly tmpVec = new THREE.Vector3();

  constructor(cfg: GoblinSpawnConfig, callbacks: GoblinCallbacks) {
    this.id = cfg.id;
    this.kind = cfg.kind;
    this.isGolden = cfg.isGolden;
    this.speedMul = DIFFICULTIES[cfg.difficulty].goblinSpeedMultiplier;
    this.callbacks = callbacks;
    this.giftPalette = pickGiftPalette(cfg.isGolden ? 'gold' : 'normal');

    this.group = new THREE.Group();
    this.group.name = `Goblin_${cfg.id}`;

    this.bodyPivot = new THREE.Group();
    this.group.add(this.bodyPivot);
    this.visual = buildGoblinVisual(this.bodyPivot, cfg.kind, cfg.isGolden, this.giftPalette);
    this.face = new GoblinFace(this.visual);

    this.path = cfg.path;
    this.pathSample = { position: this.group.position, rotationY: 0, scale: 1 };
    this.farewellAge = this.findFarewellAge(cfg.fullScale);
    this.followPath();

    this.aimTarget = {
      id: this.id,
      hitRadius: cfg.kind === 'sledder' ? 0.68 : 0.62,
      isActive: () => this.state === 'active',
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

  /** On its way and still to be hit; false as soon as it was hit or got away. */
  public isActive(): boolean {
    return this.state === 'active';
  }

  public getMood(): GoblinMood {
    return this.face.getMood();
  }

  public setMood(mood: GoblinMood): void {
    this.face.setMood(mood);
  }

  /** A snowball just missed it. */
  public startle(): void {
    if (this.state !== 'active') return;
    this.surpriseRemaining = SURPRISE_SECONDS;
    this.setMood('surprised');
  }

  public triggerHit(hitPoint: THREE.Vector3): void {
    if (this.state !== 'active') return;
    this.enter('tumbling');
    this.setMood('dizzy');

    // World position of the carried gift right before detaching
    const giftWorldPos = new THREE.Vector3();
    this.visual.carriedGiftGroup.getWorldPosition(giftWorldPos);
    this.visual.carriedGiftGroup.visible = false;

    const away = this.group.position.clone().setY(0).normalize();
    const size = this.group.scale.y;
    this.tumbleVelocity
      .set(
        away.x * 2.2 + (Math.random() - 0.5) * 1.4,
        // Just high enough to be back on the ground after the flip
        (TUMBLE_GRAVITY * FLIP_SECONDS) / 2 - this.group.position.y / (FLIP_SECONDS * size),
        away.z * 2.2 + (Math.random() - 0.5) * 1.4
      )
      .multiplyScalar(size);

    this.callbacks.onHit(this, giftWorldPos, hitPoint);
  }

  public update(dt: number, elapsed: number, particles: ParticleBurstPool): boolean {
    if (this.state === 'done') return false;
    this.age += dt;
    this.stateAge += dt;
    this.face.update(dt, elapsed, this.group);

    if (this.state === 'tumbling') return this.updateTumbling(dt, particles);
    if (this.state !== 'active') return this.updateFarewell(dt, particles);

    this.updateSurprise(dt);
    // Cheeky gift bounce
    this.visual.carriedGiftGroup.rotation.z = Math.sin(elapsed * 6.5) * 0.09;

    if (this.age >= this.farewellAge) {
      this.enter('waving');
      this.setMood('laughing');
      this.callbacks.onEscaped(this);
      return true;
    }

    const before = this.tmpVec.copy(this.group.position);
    this.followPath();
    if (this.kind === 'runner') {
      this.animateRunner(elapsed);
    } else if (this.kind === 'sledder') {
      this.animateSledder(dt, elapsed, particles);
    } else {
      this.animatePeeker(dt, elapsed, before.subVectors(this.group.position, before));
    }
    return true;
  }

  private enter(state: GoblinState): void {
    this.state = state;
    this.stateAge = 0;
  }

  private updateSurprise(dt: number): void {
    if (this.surpriseRemaining <= 0) return;
    this.surpriseRemaining -= dt;
    // Stretches with fright and settles again
    const t = Math.max(0, this.surpriseRemaining / SURPRISE_SECONDS);
    this.bodyPivot.scale.set(1 - t * 0.1, 1 + t * 0.14, 1 - t * 0.1);
    if (this.surpriseRemaining <= 0) this.setMood('cheeky');
  }

  /** Stands at the edge, laughs and waves; then takes the rest of its path or hops into the snow. */
  private updateFarewell(dt: number, particles: ParticleBurstPool): boolean {
    const { x, z } = this.group.position;
    const turn = wrapAngle(Math.atan2(-x, -z) - this.group.rotation.y);
    this.group.rotation.y += turn * Math.min(1, dt * 12);

    const giggle = Math.abs(Math.sin(this.stateAge * 16));
    this.bodyPivot.position.set(0, giggle * 0.07, 0);
    this.bodyPivot.rotation.set(0, 0, Math.sin(this.stateAge * 8) * 0.07);
    this.bodyPivot.scale.set(1 + giggle * 0.03, 1 - giggle * 0.05, 1 + giggle * 0.03);
    const raised = Math.min(1, this.stateAge / 0.15);
    this.visual.wavingArm.rotation.z = raised * (0.55 + Math.sin(this.stateAge * 19) * 0.35);
    // The other hand holds the gift alone
    this.visual.carriedGiftGroup.rotation.z = raised * -0.16;

    if (this.state === 'waving') {
      if (this.stateAge >= WAVE_SECONDS) {
        this.enter('leaving');
        this.age = this.farewellAge;
      }
      return true;
    }
    const facing = this.group.rotation.y;
    if (this.followPath()) {
      this.group.rotation.y = facing;
      return true;
    }
    particles.burst(this.group.position, this.isGolden ? 'gold' : 'snow', 10);
    this.enter('done');
    return false;
  }

  private updateTumbling(dt: number, particles: ParticleBurstPool): boolean {
    const facePlayer = Math.atan2(-this.group.position.x, -this.group.position.z);
    this.group.rotation.y += wrapAngle(facePlayer - this.group.rotation.y) * Math.min(1, dt * 7);

    const flip = Math.min(1, this.stateAge / FLIP_SECONDS);
    if (flip < 1) {
      this.tumbleVelocity.y -= TUMBLE_GRAVITY * this.group.scale.y * dt;
      this.group.position.addScaledVector(this.tumbleVelocity, dt);
      const angle = -flip * Math.PI * 2;
      this.bodyPivot.rotation.set(angle, 0, Math.sin(flip * Math.PI) * 0.5);
      this.bodyPivot.position.set(0, BODY_MIDDLE * (1 - Math.cos(angle)), -BODY_MIDDLE * Math.sin(angle));
      this.bodyPivot.scale.setScalar(1);
      return true;
    }
    this.sitDizzy(this.stateAge - FLIP_SECONDS);

    if (this.stateAge < TUMBLE_SECONDS) return true;
    particles.burst(this.group.position, this.isGolden ? 'gold' : 'hit', 14);
    this.enter('done');
    return false;
  }

  private sitDizzy(seconds: number): void {
    this.group.position.y = 0;
    for (const foot of this.visual.feet) {
      foot.position.z = 0.3;
      foot.position.y = 0.16;
      foot.rotation.x = -1;
    }
    // Plops down like a jelly, sways and finally shrinks away
    const plop = Math.exp(-seconds * 8) * Math.cos(seconds * 26) * 0.3;
    const left = TUMBLE_SECONDS - FLIP_SECONDS - seconds;
    const size = THREE.MathUtils.clamp(left / POOF_SECONDS, 0.05, 1);
    this.bodyPivot.scale.set(size * (1 + plop * 0.6), size * (1 - plop), size * (1 + plop * 0.6));
    this.bodyPivot.position.set(0, this.kind === 'sledder' ? 0 : -0.08, 0);
    this.bodyPivot.rotation.set(-0.08, 0, Math.sin(seconds * 9) * 0.12);
  }

  private followPath(): boolean {
    if (!this.path.sample(this.age, this.pathSample)) return false;
    this.group.rotation.y = this.pathSample.rotationY;
    this.group.scale.setScalar(this.pathSample.scale);
    return true;
  }

  private findFarewellAge(fullScale: number): number {
    let last = 0;
    for (let age = 0; age < PATH_SCAN_MAX; age += PATH_SCAN_STEP) {
      if (!this.path.sample(age, this.pathSample)) return last;
      if (this.pathSample.scale >= fullScale * 0.98) last = age;
    }
    return Infinity;
  }

  /** Bouncy cartoon waddle. */
  private animateRunner(elapsed: number): void {
    const stride = elapsed * 13 * this.speedMul;
    this.bodyPivot.position.y = Math.abs(Math.sin(stride)) * 0.14;
    this.bodyPivot.rotation.z = Math.sin(stride) * 0.12;
    const [left, right] = this.visual.feet;
    left.position.z = Math.sin(stride) * 0.12;
    right.position.z = -Math.sin(stride) * 0.12;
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
