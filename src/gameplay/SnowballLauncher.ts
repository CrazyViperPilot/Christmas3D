import * as THREE from 'three';
import { DIFFICULTIES, DifficultyId } from '../core/Config';
import { EventBus } from '../core/EventBus';
import { ObjectPool } from '../core/ObjectPool';
import { InputManager } from '../input/InputManager';
import { MeshPart, mergeParts } from './meshCache';
import { ParticleBurstPool } from './ParticleBurstPool';

export interface AimTarget {
  id: string;
  hitRadius: number;
  isActive(): boolean;
  /** False if snowballs burst on it but aim assist should leave it alone; without it always true. */
  attractsAim?(): boolean;
  getWorldCenter(target: THREE.Vector3): THREE.Vector3;
  onHit(hitPoint: THREE.Vector3): void;
}

interface SnowballItem {
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshBasicMaterial;
  velocity: THREE.Vector3;
  age: number;
  isTurbo: boolean;
}

const SNOWBALL_SPEED = 17.5;
const SNOWBALL_GRAVITY = 6.2;
const SNOWBALL_RADIUS = 0.11;
const SNOWBALL_MAX_AGE = 3.2;

/**
 * Festive Candy-Cane Snowball Launcher ("Zuckerstangen-Werfer") with:
 * - Pooled glitter snowballs & arc physics
 * - Kid-friendly aim assist tuned per difficulty (Schneeflocke vs. Nordpol-Profi)
 * - Recoil animation, muzzle glow flash, and Glitzer-Turbo mode
 */
export class SnowballLauncher {
  public readonly toolGroup: THREE.Group;

  private readonly bus: EventBus;
  private readonly input: InputManager;
  private readonly particles: ParticleBurstPool;
  private readonly pool: ObjectPool<SnowballItem>;
  private readonly targets: AimTarget[] = [];

  private readonly muzzleMarker: THREE.Object3D;
  private readonly muzzleRingMat: THREE.MeshStandardMaterial;
  private readonly barrelRoot: THREE.Group;

  private difficulty: DifficultyId = 'snowflake';
  private fireCooldown = 0;
  private recoilOffset = 0;
  private muzzleFlash = 0;
  private turboRemaining = 0;

  /** Only used inside `forEachSnowball`, which runs every frame and must not create functions. */
  private visitPosition: (position: THREE.Vector3) => void = () => undefined;
  private readonly visitSnowball = (sb: SnowballItem): void => this.visitPosition(sb.group.position);

  private readonly tmpMuzzlePos = new THREE.Vector3();
  private readonly tmpTargetPos = new THREE.Vector3();
  private readonly tmpToTarget = new THREE.Vector3();
  private readonly tmpClosest = new THREE.Vector3();
  private readonly tmpPrevPos = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    bus: EventBus,
    input: InputManager,
    particles: ParticleBurstPool
  ) {
    this.bus = bus;
    this.input = input;
    this.particles = particles;

    // Build stylized 3D Candy-Cane Launcher mesh
    this.toolGroup = new THREE.Group();
    this.toolGroup.name = 'CandyCaneLauncher';

    this.barrelRoot = new THREE.Group();
    this.toolGroup.add(this.barrelRoot);

    const { muzzleMarker, muzzleRingMat } = this.buildLauncherMesh(this.barrelRoot);
    this.muzzleMarker = muzzleMarker;
    this.muzzleRingMat = muzzleRingMat;

    // Attach to InputManager (switches automatically between VR hand & Desktop first-person)
    this.input.attachLauncherTool(this.toolGroup);

    // Pre-allocate snowball pool
    const coreGeo = new THREE.SphereGeometry(SNOWBALL_RADIUS, 12, 10);
    const haloGeo = new THREE.SphereGeometry(SNOWBALL_RADIUS * 1.45, 10, 8);

    this.pool = new ObjectPool<SnowballItem>(
      28,
      44,
      () => {
        const group = new THREE.Group();
        const coreMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0x6be5ff,
          emissiveIntensity: 0.45,
          roughness: 0.35,
        });
        const core = new THREE.Mesh(coreGeo, coreMat);
        core.castShadow = true;
        group.add(core);

        const haloMat = new THREE.MeshBasicMaterial({
          color: 0x9cf2ff,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        });
        const halo = new THREE.Mesh(haloGeo, haloMat);
        group.add(halo);

        group.visible = false;
        scene.add(group);

        return {
          group,
          coreMat,
          haloMat,
          velocity: new THREE.Vector3(),
          age: 0,
          isTurbo: false,
        };
      },
      (item) => {
        item.group.visible = false;
        item.age = 0;
        item.velocity.set(0, 0, 0);
        item.isTurbo = false;
      }
    );

    // Fire on controller trigger / desktop click
    this.input.onFire(({ origin, direction }) => {
      this.tryFire(origin, direction);
    });
  }

  public setDifficulty(difficulty: DifficultyId): void {
    this.difficulty = difficulty;
  }

  public getDifficulty(): DifficultyId {
    return this.difficulty;
  }

  public registerTarget(target: AimTarget): void {
    if (!this.targets.includes(target)) {
      this.targets.push(target);
    }
  }

  public unregisterTarget(target: AimTarget): void {
    const idx = this.targets.indexOf(target);
    if (idx !== -1) this.targets.splice(idx, 1);
  }

  /** Visits the position of every snowball in the air. Read only; do not keep the vectors. */
  public forEachSnowball(visit: (position: THREE.Vector3) => void): void {
    this.visitPosition = visit;
    this.pool.forEachActive(this.visitSnowball);
  }

  public activateTurbo(durationSeconds = 7): void {
    this.turboRemaining = Math.max(this.turboRemaining, durationSeconds);
  }

  public isTurboActive(): boolean {
    return this.turboRemaining > 0;
  }

  public tryFire(aimOrigin: THREE.Vector3, aimDirection: THREE.Vector3): boolean {
    if (this.fireCooldown > 0) return false;

    const snowball = this.pool.acquire();
    if (!snowball) return false;

    const isTurbo = this.turboRemaining > 0;
    this.fireCooldown = isTurbo ? 0.11 : 0.22;

    // Launch from the launcher muzzle tip if visible, otherwise from aimOrigin
    this.muzzleMarker.updateWorldMatrix(true, false);
    this.muzzleMarker.getWorldPosition(this.tmpMuzzlePos);
    const spawnPos = this.toolGroup.visible ? this.tmpMuzzlePos.clone() : aimOrigin.clone();

    const launchVelocity = this.computeAssistedVelocity(spawnPos, aimOrigin, aimDirection);

    snowball.group.position.copy(spawnPos);
    snowball.velocity.copy(launchVelocity);
    snowball.age = 0;
    snowball.isTurbo = isTurbo;

    if (isTurbo) {
      const rainbow = [0xff5964, 0xffd166, 0x6ef3d6, 0x38b6ff, 0xff8fab];
      const hex = rainbow[Math.floor(Math.random() * rainbow.length)];
      snowball.coreMat.emissive.setHex(hex);
      snowball.coreMat.emissiveIntensity = 0.85;
      snowball.haloMat.color.setHex(hex);
      snowball.haloMat.opacity = 0.45;
    } else {
      snowball.coreMat.emissive.setHex(0x6be5ff);
      snowball.coreMat.emissiveIntensity = 0.45;
      snowball.haloMat.color.setHex(0x9cf2ff);
      snowball.haloMat.opacity = 0.3;
    }

    snowball.group.visible = true;

    // Tactile feedback (recoil + muzzle glow + Quest 3 controller rumble)
    this.recoilOffset = 0.065;
    this.muzzleFlash = 1.0;
    this.input.pulseLauncherHaptic(isTurbo ? 0.55 : 0.38, isTurbo ? 40 : 50);
    this.bus.emit('snowball:fired', { isTurbo });

    return true;
  }

  public update(dt: number, elapsed: number): void {
    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    }

    if (this.turboRemaining > 0) {
      this.turboRemaining = Math.max(0, this.turboRemaining - dt);
      // Allow effortless rapid-fire while holding trigger during Glitzer-Turbo
      if (this.input.isLauncherTriggerHeld() && this.fireCooldown <= 0) {
        const pose = this.input.getLauncherPose();
        this.tryFire(pose.origin, pose.direction);
      }
    }

    // Smooth barrel recoil recovery
    this.recoilOffset = THREE.MathUtils.lerp(this.recoilOffset, 0, Math.min(1, dt * 16));
    this.barrelRoot.position.z = this.recoilOffset;

    // Muzzle ring glow animation
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 6);
    if (this.turboRemaining > 0) {
      const hue = (elapsed * 1.4) % 1;
      this.muzzleRingMat.emissive.setHSL(hue, 0.95, 0.6);
      this.muzzleRingMat.emissiveIntensity = 1.3 + this.muzzleFlash * 1.2;
    } else {
      this.muzzleRingMat.emissive.setHex(0x6ef3d6);
      this.muzzleRingMat.emissiveIntensity = 0.65 + this.muzzleFlash * 1.6;
    }

    // Simulate active snowballs & check collisions
    const toRelease: SnowballItem[] = [];

    this.pool.forEachActive((sb) => {
      sb.age += dt;
      if (sb.age >= SNOWBALL_MAX_AGE) {
        toRelease.push(sb);
        return;
      }

      this.tmpPrevPos.copy(sb.group.position);
      sb.velocity.y -= SNOWBALL_GRAVITY * dt;
      sb.group.position.addScaledVector(sb.velocity, dt);
      sb.group.rotation.x += dt * 7;
      sb.group.rotation.y += dt * 5;

      // Check collision against all active AimTargets (segment-to-sphere for zero tunneling)
      let hitTarget: AimTarget | null = null;
      for (let i = 0; i < this.targets.length; i++) {
        const target = this.targets[i];
        if (!target.isActive()) continue;
        target.getWorldCenter(this.tmpTargetPos);
        const combinedRadius = target.hitRadius + SNOWBALL_RADIUS;
        if (
          this.segmentSphereIntersects(
            this.tmpPrevPos,
            sb.group.position,
            this.tmpTargetPos,
            combinedRadius
          )
        ) {
          hitTarget = target;
          break;
        }
      }

      if (hitTarget) {
        const hitPos = sb.group.position.clone();
        this.particles.burst(hitPos, sb.isTurbo ? 'turbo' : 'hit', 16);
        hitTarget.onHit(hitPos);
        toRelease.push(sb);
        return;
      }

      // Ground snow splat
      if (sb.group.position.y <= SNOWBALL_RADIUS) {
        sb.group.position.y = SNOWBALL_RADIUS;
        this.particles.burst(sb.group.position, sb.isTurbo ? 'turbo' : 'snow', 10);
        toRelease.push(sb);
      }
    });

    for (const sb of toRelease) {
      this.pool.release(sb);
    }
  }

  private computeAssistedVelocity(
    spawnPos: THREE.Vector3,
    aimOrigin: THREE.Vector3,
    aimDirection: THREE.Vector3
  ): THREE.Vector3 {
    const dir = aimDirection.clone().normalize();
    const assistRadius = DIFFICULTIES[this.difficulty].aimAssistRadius;

    let bestTargetPos: THREE.Vector3 | null = null;
    let bestPerpDist = assistRadius;

    for (let i = 0; i < this.targets.length; i++) {
      const target = this.targets[i];
      if (!target.isActive() || target.attractsAim?.() === false) continue;

      target.getWorldCenter(this.tmpTargetPos);
      this.tmpToTarget.subVectors(this.tmpTargetPos, aimOrigin);
      const along = this.tmpToTarget.dot(dir);
      if (along < 1.2 || along > 26) continue;

      this.tmpClosest.copy(aimOrigin).addScaledVector(dir, along);
      const perpDist = this.tmpClosest.distanceTo(this.tmpTargetPos);
      const effectiveThreshold = assistRadius + target.hitRadius * 0.45;
      if (perpDist < effectiveThreshold && perpDist < bestPerpDist + target.hitRadius * 0.45) {
        bestPerpDist = perpDist;
        bestTargetPos = this.tmpTargetPos.clone();
      }
    }

    if (bestTargetPos) {
      // Gravity-compensated arc directly into the assisted target
      const delta = bestTargetPos.sub(spawnPos);
      const horizDist = Math.hypot(delta.x, delta.z);
      const flightTime = Math.max(0.12, horizDist / SNOWBALL_SPEED);
      const vx = delta.x / flightTime;
      const vz = delta.z / flightTime;
      const vy = (delta.y + 0.5 * SNOWBALL_GRAVITY * flightTime * flightTime) / flightTime;
      return new THREE.Vector3(vx, vy, vz);
    }

    // Standard brisk arc with slight upward lift so shots feel effortless
    return dir
      .multiplyScalar(SNOWBALL_SPEED)
      .add(new THREE.Vector3(0, 1.35, 0));
  }

  private segmentSphereIntersects(
    a: THREE.Vector3,
    b: THREE.Vector3,
    center: THREE.Vector3,
    radius: number
  ): boolean {
    const ab = this.tmpToTarget.subVectors(b, a);
    const abLenSq = ab.lengthSq();
    if (abLenSq < 1e-8) {
      return a.distanceToSquared(center) <= radius * radius;
    }
    const t = Math.max(0, Math.min(1, center.clone().sub(a).dot(ab) / abLenSq));
    this.tmpClosest.copy(a).addScaledVector(ab, t);
    return this.tmpClosest.distanceToSquared(center) <= radius * radius;
  }

  private buildLauncherMesh(parent: THREE.Group): {
    muzzleMarker: THREE.Object3D;
    muzzleRingMat: THREE.MeshStandardMaterial;
  } {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.35 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf4c44e,
      roughness: 0.3,
      metalness: 0.65,
    });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.8 });

    // Parts that never move against each other are fused per material, to save draw calls.
    const addFused = (material: THREE.Material, parts: MeshPart[]): void => {
      parent.add(new THREE.Mesh(mergeParts(parts), material));
    };

    // Ergonomic grip
    addFused(woodMat, [
      {
        geometry: new THREE.CylinderGeometry(0.022, 0.026, 0.12, 10),
        position: [0, -0.055, 0.03],
        rotation: [0.32, 0, 0],
      },
    ]);

    // Candy-cane striped barrel (6 alternating rings along -Z)
    [redMat, whiteMat].forEach((material, stripe) => {
      addFused(
        material,
        [0, 1, 2].map((ring) => ({
          geometry: new THREE.CylinderGeometry(0.036, 0.036, 0.052, 12),
          position: [0, 0.015, -0.01 - (ring * 2 + stripe) * 0.052],
          rotation: [Math.PI / 2, 0, 0],
        }))
      );
    });

    // Golden rear cap and the cute snowball hopper on top
    addFused(goldMat, [
      { geometry: new THREE.SphereGeometry(0.038, 10, 10), position: [0, 0.015, 0.022] },
      { geometry: new THREE.CylinderGeometry(0.052, 0.026, 0.055, 12), position: [0, 0.068, -0.09] },
    ]);

    // Tiny snowballs peeking out of the hopper
    const miniSnowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x99e8ff,
      emissiveIntensity: 0.35,
    });
    addFused(
      miniSnowMat,
      (
        [
          [-0.016, 0.095, -0.088],
          [0.016, 0.095, -0.088],
          [0, 0.105, -0.102],
        ] as const
      ).map(([x, y, z]) => ({ geometry: new THREE.SphereGeometry(0.02, 8, 8), position: [x, y, z] }))
    );

    // Glowing icy-mint muzzle crystal ring
    const muzzleRingMat = new THREE.MeshStandardMaterial({
      color: 0xa8fff0,
      emissive: 0x6ef3d6,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.01, 8, 16), muzzleRingMat);
    muzzleRing.position.set(0, 0.015, -0.325);
    parent.add(muzzleRing);

    const muzzleMarker = new THREE.Object3D();
    muzzleMarker.position.set(0, 0.015, -0.36);
    parent.add(muzzleMarker);

    return { muzzleMarker, muzzleRingMat };
  }
}
