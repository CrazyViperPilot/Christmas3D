import * as THREE from 'three';
import { GiftVisualPalette, pickGiftPalette } from './Gift';
import type { GoblinMood } from './goblinFaceParts';
import { angleTowards, GoblinFace, wrapAngle } from './GoblinFace';
import { GoblinGait } from './GoblinGait';
import type { GoblinKind, GoblinPath, PathSample } from './goblinPaths';
import { poseGiggling, poseSittingDizzy, poseWavingArm } from './goblinPoses';
import { buildGoblinVisual, type GoblinVisual } from './goblinVisual';
import { ParticleBurstPool } from './ParticleBurstPool';
import { AimTarget } from './SnowballLauncher';

export { GoblinManager } from './GoblinManager';
export type { GoblinMood } from './goblinFaceParts';
export type { GoblinKind } from './goblinPaths';

/** An escaped goblin first waves and then leaves on the rest of its path, or flees if a snowball hits it. */
type GoblinState = 'active' | 'waving' | 'leaving' | 'fleeing' | 'tumbling' | 'done';

/** Small goblins get a more generous target than their size, so they stay easy to hit. */
const MIN_HIT_SCALE = 0.75;
/** Below this size a goblin is still inside its portal. */
const MIN_TARGET_SCALE = 0.1;

const SURPRISE_SECONDS = 0.6;
const WAVE_SECONDS = 0.8;
/** So long it laughs and waves in passing, while it can still be hit. */
export const TEASE_SECONDS = 1;
/** Share of the way from its heading towards the player that it turns meanwhile. */
const TEASE_TURN = 0.6;
const TEASE_HOP = 0.4;
/** An arm goes up or down in this time. */
const ARM_SECONDS = 0.15;
/** Two hops backwards, for a goblin that was hit while it waved. */
const FLEE_SECONDS = 0.9;
const FLEE_HOPS = 2;
const FLEE_SPEED = 1.1;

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
  path: GoblinPath;
  /** Speed factor of the difficulty; the feet keep up with it. */
  speed: number;
  /** Size while walking about; paths may be smaller at their ends. */
  fullScale: number;
  /** Path age at which it starts to wave in passing; null = it only waves once it has escaped. */
  teaseAge: number | null;
  /** The player's eyes in the world, kept up to date by the owner. */
  player: THREE.Vector3;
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
  private readonly gait: GoblinGait;
  private readonly path: GoblinPath;
  private readonly pathSample: PathSample;
  /** Path age of the last moment in full size: there an escaping goblin stops to wave. */
  private readonly farewellAge: number;
  private readonly teaseAge: number;
  private readonly player: THREE.Vector3;
  private readonly callbacks: GoblinCallbacks;

  private state: GoblinState = 'active';
  private age = 0;
  /** Seconds in the current state; only counted after the active part. */
  private stateAge = 0;
  private surpriseRemaining = 0;
  private hasTeased = false;
  private readonly tumbleVelocity = new THREE.Vector3();

  private readonly tmpVec = new THREE.Vector3();

  constructor(cfg: GoblinSpawnConfig, callbacks: GoblinCallbacks) {
    this.id = cfg.id;
    this.kind = cfg.kind;
    this.isGolden = cfg.isGolden;
    this.callbacks = callbacks;
    this.giftPalette = pickGiftPalette(cfg.isGolden ? 'gold' : 'normal');

    this.group = new THREE.Group();
    this.group.name = `Goblin_${cfg.id}`;

    this.bodyPivot = new THREE.Group();
    this.group.add(this.bodyPivot);
    this.visual = buildGoblinVisual(this.bodyPivot, cfg.kind, cfg.isGolden, this.giftPalette);
    this.player = cfg.player;
    this.face = new GoblinFace(this.visual, cfg.player);
    this.gait = new GoblinGait(cfg.kind, cfg.isGolden, cfg.speed, this.bodyPivot, this.visual);

    this.path = cfg.path;
    this.pathSample = { position: this.group.position, rotationY: 0, scale: 1 };
    this.farewellAge = this.findFarewellAge(cfg.fullScale);
    this.teaseAge = cfg.teaseAge ?? Infinity;
    this.followPath();

    this.aimTarget = {
      id: this.id,
      hitRadius: (cfg.kind === 'sledder' ? 0.68 : 0.62) * Math.max(MIN_HIT_SCALE, cfg.fullScale),
      isActive: () => this.stopsSnowballs() && this.group.scale.x > MIN_TARGET_SCALE,
      attractsAim: () => this.isActive(),
      getWorldCenter: (target: THREE.Vector3) => {
        target.set(0, 0.85, 0);
        return this.group.localToWorld(target);
      },
      onHit: (hitPoint: THREE.Vector3) => {
        if (this.state === 'active') this.triggerHit(hitPoint);
        else this.shoo();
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

    const away = this.group.position.clone().sub(this.player).setY(0).normalize();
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
    if (this.state === 'fleeing') return this.updateFleeing(dt, particles);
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
    const moved = before.subVectors(this.group.position, before);
    this.gait.update(dt, elapsed, this.group, moved, particles);
    this.updateTease();
    return true;
  }

  /** "You can't catch me!" on its way past the player: waves and laughs without slowing down. */
  private updateTease(): void {
    const seconds = this.age - this.teaseAge;
    if (seconds < 0 || this.hasTeased) return;
    const raised = THREE.MathUtils.clamp(Math.min(seconds, TEASE_SECONDS - seconds) / ARM_SECONDS, 0, 1);
    this.group.rotation.y += raised * TEASE_TURN * this.turnToPlayer();
    poseWavingArm(this.visual, seconds, raised);
    // Standing still, it hops so that it can be seen above whatever is in front of it
    if (this.kind === 'peeker') {
      this.bodyPivot.position.y = raised * TEASE_HOP * Math.abs(Math.sin(seconds * Math.PI * 3));
    }
    this.hasTeased = seconds >= TEASE_SECONDS;
    if (this.surpriseRemaining <= 0) this.setMood(this.hasTeased ? 'cheeky' : 'laughing');
  }

  /** Angle around the y axis still missing until it faces the player. */
  private turnToPlayer(): number {
    return wrapAngle(angleTowards(this.group.position, this.player) - this.group.rotation.y);
  }

  /** Escaped goblins are worth nothing, but a snowball must not fly through them. */
  private stopsSnowballs(): boolean {
    return this.state !== 'tumbling' && this.state !== 'done';
  }

  /** Hit after its escape: it gets a fright and hops away, gift and all. */
  private shoo(): void {
    this.setMood('surprised');
    if (this.state === 'waving') this.enter('fleeing');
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
    this.group.rotation.y += this.turnToPlayer() * Math.min(1, dt * 12);

    poseGiggling(this.bodyPivot, this.stateAge);
    poseWavingArm(this.visual, this.stateAge, Math.min(1, this.stateAge / ARM_SECONDS));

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
    return this.vanish(particles, 'snow', 10);
  }

  private updateFleeing(dt: number, particles: ParticleBurstPool): boolean {
    const { position, scale } = this.group;
    const away = angleTowards(this.player, position);
    position.x += Math.sin(away) * FLEE_SPEED * scale.y * dt;
    position.z += Math.cos(away) * FLEE_SPEED * scale.y * dt;

    const progress = Math.min(1, this.stateAge / FLEE_SECONDS);
    const hop = Math.abs(Math.sin(progress * FLEE_HOPS * Math.PI));
    this.bodyPivot.position.set(0, hop * 0.4, 0);
    this.bodyPivot.rotation.set(0, 0, 0);
    const size = Math.min(1, (FLEE_SECONDS - this.stateAge) / POOF_SECONDS);
    this.bodyPivot.scale.setScalar(Math.max(0.05, size)).multiply(this.tmpVec.set(1, 0.9 + hop * 0.2, 1));
    // Both hands back to the precious gift
    this.visual.wavingArm.rotation.z = 0;
    this.visual.carriedGiftGroup.rotation.z = 0;

    return progress < 1 || this.vanish(particles, 'snow', 10);
  }

  private vanish(particles: ParticleBurstPool, preset: 'snow' | 'hit', count: number): false {
    particles.burst(this.group.position, this.isGolden ? 'gold' : preset, count);
    this.enter('done');
    return false;
  }

  private updateTumbling(dt: number, particles: ParticleBurstPool): boolean {
    this.group.rotation.y += this.turnToPlayer() * Math.min(1, dt * 7);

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
    this.group.position.y = 0;
    const size = THREE.MathUtils.clamp((TUMBLE_SECONDS - this.stateAge) / POOF_SECONDS, 0.05, 1);
    poseSittingDizzy(this.bodyPivot, this.visual, this.stateAge - FLIP_SECONDS, size);

    return this.stateAge < TUMBLE_SECONDS || this.vanish(particles, 'hit', 14);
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
}
