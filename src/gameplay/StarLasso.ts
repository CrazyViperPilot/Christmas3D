import * as THREE from 'three';
import { DIFFICULTIES, DifficultyId } from '../core/Config';
import { EventBus } from '../core/EventBus';
import { InputManager } from '../input/InputManager';
import { Sleigh } from '../world/Sleigh';
import { Gift, GiftManager } from './Gift';
import { mergeParts } from './meshCache';
import { ParticleBurstPool } from './ParticleBurstPool';

const BEAM_SEGMENTS = 18;
const GIFT_GRAVITY = 11.5;

/**
 * Magic Star Lasso ("Sternen-Lasso") held in the off-hand:
 * - Highlights dropped gifts in the snow with a glowing target ring
 * - Reels gifts into the player's hand via a shimmering starlight beam
 * - Launches caught gifts into Santa's sleigh with kid-friendly throw & magnet assist
 */
export class StarLasso {
  public readonly toolGroup: THREE.Group;

  private readonly bus: EventBus;
  private readonly input: InputManager;
  private readonly gifts: GiftManager;
  private readonly sleigh: Sleigh;
  private readonly particles: ParticleBurstPool;

  private readonly starTip: THREE.Group;
  private readonly wandTipMarker: THREE.Object3D;
  private readonly beamLine: THREE.Line;
  private readonly beamPositions: Float32Array;
  private readonly targetHalo: THREE.Mesh;

  private difficulty: DifficultyId = 'snowflake';
  private aimAssistFactor = 1;
  private enabled = true;
  private grabbedGift: Gift | null = null;
  private pullStartPos = new THREE.Vector3();
  private pullProgress = 0;
  private autoThrowOnArrival = false;
  private totalSaved = 0;

  // Smoothed VR hand velocity for natural physical throws
  private lastTipWorldPos = new THREE.Vector3();
  private hasLastTipPos = false;
  private smoothedHandVel = new THREE.Vector3();
  private hapticTickTimer = 0;

  private readonly tmpTipPos = new THREE.Vector3();
  private readonly tmpHoldPos = new THREE.Vector3();
  private readonly tmpGiftPos = new THREE.Vector3();
  private readonly tmpDropPos = new THREE.Vector3();
  private readonly tmpVec = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    bus: EventBus,
    input: InputManager,
    gifts: GiftManager,
    sleigh: Sleigh,
    particles: ParticleBurstPool
  ) {
    this.bus = bus;
    this.input = input;
    this.gifts = gifts;
    this.sleigh = sleigh;
    this.particles = particles;

    this.toolGroup = new THREE.Group();
    this.toolGroup.name = 'StarLassoWand';

    const { starTip, wandTipMarker } = this.buildStarWandMesh(this.toolGroup);
    this.starTip = starTip;
    this.wandTipMarker = wandTipMarker;

    this.input.attachLassoTool(this.toolGroup);

    // Dynamic curved starlight beam connecting wand tip to reeled gift
    this.beamPositions = new Float32Array(BEAM_SEGMENTS * 3);
    const beamGeo = new THREE.BufferGeometry();
    beamGeo.setAttribute('position', new THREE.BufferAttribute(this.beamPositions, 3));
    const beamMat = new THREE.LineBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.92,
    });
    this.beamLine = new THREE.Line(beamGeo, beamMat);
    this.beamLine.frustumCulled = false;
    this.beamLine.visible = false;
    scene.add(this.beamLine);

    // Shimmering lock-on ring hovering around whichever snow gift is currently targeted
    this.targetHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.025, 8, 22),
      new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.targetHalo.visible = false;
    scene.add(this.targetHalo);

    this.input.onLassoStart(() => this.handleLassoStart());
    this.input.onLassoEnd(() => this.handleLassoEnd());
  }

  public setDifficulty(difficulty: DifficultyId): void {
    this.difficulty = difficulty;
  }

  /** 1 is normal; a higher value lets the sleigh catch presents from further away. */
  public setAimAssistFactor(factor: number): void {
    this.aimAssistFactor = factor;
  }

  /**
   * A disabled lasso grabs nothing, and no present can count any more:
   * held and flying ones drop back into the snow.
   */
  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) return;

    this.releaseGrabbedWithoutSaving();
    for (const gift of this.gifts.getThrownGifts()) {
      gift.state = 'bouncing';
    }
    this.targetHalo.visible = false;
  }

  public getTotalSaved(): number {
    return this.totalSaved;
  }

  public resetCounters(): void {
    this.totalSaved = 0;
    this.releaseGrabbedWithoutSaving();
  }

  /** True while the Mega-Gift is flying, or reeling in to be thrown at once. */
  public isMegaGiftOnItsWay(): boolean {
    if (this.grabbedGift?.type === 'mega' && this.autoThrowOnArrival) return true;
    return this.gifts.getThrownGifts().some((gift) => gift.type === 'mega');
  }

  public releaseGrabbedWithoutSaving(): void {
    if (this.grabbedGift) {
      this.grabbedGift.state = 'bouncing';
      this.grabbedGift = null;
    }
    this.autoThrowOnArrival = false;
    this.beamLine.visible = false;
  }

  public update(dt: number, elapsed: number): void {
    // Rotate golden star wand topper
    this.starTip.rotation.y = elapsed * 2.4;
    this.starTip.rotation.z = Math.sin(elapsed * 3.1) * 0.14;

    // Track wand tip world position & smoothed hand velocity for VR throws
    this.wandTipMarker.updateWorldMatrix(true, false);
    this.wandTipMarker.getWorldPosition(this.tmpTipPos);

    if (this.hasLastTipPos && dt > 0.0001) {
      const instVel = this.tmpVec.subVectors(this.tmpTipPos, this.lastTipWorldPos).divideScalar(dt);
      this.smoothedHandVel.lerp(instVel, Math.min(1, dt * 14));
    }
    this.lastTipWorldPos.copy(this.tmpTipPos);
    this.hasLastTipPos = true;

    if (!this.enabled) return;

    // 1. Update grabbed gift (reeling in -> held in hand -> optional auto-throw)
    if (this.grabbedGift) {
      this.targetHalo.visible = false;
      this.updateGrabbedGift(dt, elapsed);
    } else {
      this.beamLine.visible = false;
      // Show glowing target halo around the best collectible gift in sight
      const candidate = this.findBestGiftCandidate();
      if (candidate) {
        candidate.getWorldCenter(this.tmpGiftPos);
        this.targetHalo.position.copy(this.tmpGiftPos);
        this.targetHalo.rotation.x = Math.PI / 2 + Math.sin(elapsed * 4) * 0.25;
        this.targetHalo.rotation.y = elapsed * 2.5;
        const pulse = 1 + Math.sin(elapsed * 6) * 0.1;
        this.targetHalo.scale.setScalar(pulse);
        this.targetHalo.visible = true;
      } else {
        this.targetHalo.visible = false;
      }
    }

    // 2. Check thrown gifts entering Santa's sleigh magnet zone & scoring
    this.updateThrownGifts(dt);
  }

  private handleLassoStart(): void {
    if (!this.enabled) return;

    // If already holding a gift (e.g., toggle press), throw it cleanly!
    if (this.grabbedGift) {
      this.throwGrabbedGift();
      return;
    }

    const candidate = this.findBestGiftCandidate();
    if (!candidate) return;

    this.grabbedGift = candidate;
    this.grabbedGift.state = 'grabbed';
    this.grabbedGift.velocity.set(0, 0, 0);
    this.grabbedGift.getWorldCenter(this.pullStartPos);
    this.pullProgress = 0;
    this.autoThrowOnArrival = false;
    this.hapticTickTimer = 0;

    this.particles.burst(this.pullStartPos, 'gold', 10);
    this.input.pulseLassoHaptic(0.42, 65);
    this.bus.emit('lasso:grab', { isGolden: candidate.type === 'gold' || candidate.type === 'mega' });
  }

  private handleLassoEnd(): void {
    if (!this.grabbedGift) return;

    if (this.pullProgress < 0.78) {
      // Quick-tap gesture: finish reeling into hand, then immediately arc into the sleigh!
      this.autoThrowOnArrival = true;
    } else {
      this.throwGrabbedGift();
    }
  }

  private updateGrabbedGift(dt: number, elapsed: number): void {
    if (!this.grabbedGift) return;

    const pose = this.input.getLassoPose();
    // Hold point floats cleanly just in front of the golden star tip
    this.tmpHoldPos
      .copy(this.tmpTipPos)
      .addScaledVector(pose.direction, 0.26);

    if (this.pullProgress < 1) {
      this.pullProgress = Math.min(1, this.pullProgress + dt * 2.9);
      const eased = 1 - Math.pow(1 - this.pullProgress, 3);

      // Gentle upward magic arc while reeling in from the snow
      const currentPos = this.tmpGiftPos.lerpVectors(this.pullStartPos, this.tmpHoldPos, eased);
      currentPos.y += Math.sin(eased * Math.PI) * 0.55;
      this.grabbedGift.group.position.copy(currentPos);
      this.grabbedGift.group.rotation.y += dt * 7;

      this.updateBeamGeometry(this.tmpTipPos, currentPos, elapsed);
      this.beamLine.visible = true;

      // Subtle sparkling haptic ticks while pulling
      this.hapticTickTimer += dt;
      if (this.hapticTickTimer >= 0.08) {
        this.hapticTickTimer = 0;
        this.input.pulseLassoHaptic(0.18, 25);
      }

      if (this.pullProgress >= 1) {
        this.particles.burst(this.tmpHoldPos, 'gold', 8);
        this.input.pulseLassoHaptic(0.35, 45);
        if (this.autoThrowOnArrival) {
          this.throwGrabbedGift();
          return;
        }
      }
    } else {
      // Hovering cleanly in front of the star wand ready to be tossed into the sleigh
      this.grabbedGift.group.position.lerp(this.tmpHoldPos, Math.min(1, dt * 18));
      this.grabbedGift.group.rotation.y += dt * 2.4;
      this.updateBeamGeometry(this.tmpTipPos, this.grabbedGift.group.position, elapsed);
      this.beamLine.visible = true;
    }
  }

  private throwGrabbedGift(): void {
    if (!this.grabbedGift) return;

    const gift = this.grabbedGift;
    this.grabbedGift = null;
    this.autoThrowOnArrival = false;
    this.beamLine.visible = false;

    gift.state = 'thrown';
    const startPos = gift.group.position.clone();
    const dropPos = this.sleigh.getDropZoneWorldPosition(this.tmpDropPos);

    // Compute clean ballistic arc right into Santa's sleigh cargo bay
    const delta = dropPos.clone().sub(startPos);
    const dist = Math.max(0.8, delta.length());
    const flightTime = THREE.MathUtils.clamp(dist / 6.4, 0.42, 0.78);
    const sleighArcVel = new THREE.Vector3(
      delta.x / flightTime,
      (delta.y + 0.5 * GIFT_GRAVITY * flightTime * flightTime) / flightTime,
      delta.z / flightTime
    );

    if (this.input.isInXR()) {
      const handSpeed = this.smoothedHandVel.length();
      // In VR, blend real hand throw motion with generous sleigh aim assist
      const assistWeight = this.difficulty === 'snowflake' ? 0.82 : 0.62;
      if (handSpeed > 1.1) {
        const physicalVel = this.smoothedHandVel.clone().multiplyScalar(1.35);
        physicalVel.y = Math.max(physicalVel.y, 2.5);
        gift.velocity.lerpVectors(physicalVel, sleighArcVel, assistWeight);
      } else {
        // Gentle release still tosses the gift cleanly toward the sleigh
        gift.velocity.copy(sleighArcVel);
      }
    } else {
      // Desktop mode: graceful magic toss straight into Santa's sleigh
      gift.velocity.copy(sleighArcVel);
    }

    this.particles.burst(startPos, gift.type === 'gold' ? 'turbo' : 'gold', 12);
    this.input.pulseLassoHaptic(0.45, 55);
    this.bus.emit('lasso:throw');
  }

  private updateThrownGifts(dt: number): void {
    const thrownGifts = this.gifts.getThrownGifts();
    if (thrownGifts.length === 0) return;

    const dropPos = this.sleigh.getDropZoneWorldPosition(this.tmpDropPos);
    const magnetRadius = DIFFICULTIES[this.difficulty].sleighMagnetRadius * this.aimAssistFactor;

    for (const gift of thrownGifts) {
      // An earlier save in this pass may have ended the round
      if (gift.state !== 'thrown') continue;

      const dist = gift.group.position.distanceTo(dropPos);

      // Gentle magnetic guidance into Santa's sleigh cargo bay once close
      if (dist < magnetRadius) {
        const pullStrength = 1 - dist / magnetRadius;
        const toDrop = dropPos.clone().sub(gift.group.position).normalize();
        gift.velocity.lerp(toDrop.multiplyScalar(7.5), Math.min(1, dt * (5 + pullStrength * 12)));
      }

      if (dist < 0.48) {
        this.completeGiftSave(gift, dropPos);
      }
    }
  }

  private completeGiftSave(gift: Gift, dropPos: THREE.Vector3): void {
    gift.state = 'saved';
    this.gifts.removeGift(gift);
    this.totalSaved++;

    // Visually stack the exact saved present inside Santa's sleigh!
    this.sleigh.addSavedGiftVisual(
      gift.palette.boxColor,
      gift.palette.ribbonColor,
      Math.min(0.32, gift.size * 0.85)
    );
    this.particles.burst(dropPos, gift.type === 'gold' || gift.type === 'mega' ? 'turbo' : 'gold', 22);
    this.input.pulseLassoHaptic(0.65, 90);

    const basePoints = gift.type === 'mega' ? 500 : gift.type === 'gold' ? 250 : 100;
    const points = Math.round(basePoints * DIFFICULTIES[this.difficulty].scoreMultiplier);

    this.bus.emit('gift:saved', {
      giftType: gift.type,
      points,
      totalSaved: this.totalSaved,
    });
  }

  private findBestGiftCandidate(): Gift | null {
    const collectible = this.gifts.getCollectibleGifts();
    if (collectible.length === 0) return null;

    const pose = this.input.getLassoPose();
    const aimOrigin = pose.origin;
    const aimDir = pose.direction;

    let bestGift: Gift | null = null;
    let bestScore = Infinity;

    for (const gift of collectible) {
      gift.getWorldCenter(this.tmpGiftPos);
      const toGift = this.tmpVec.subVectors(this.tmpGiftPos, aimOrigin);
      const dist = toGift.length();
      if (dist > 18) continue;

      const along = toGift.dot(aimDir);
      // Prefer gifts roughly in front of the lasso wand, scored by perpendicular distance
      const dirNorm = toGift.clone().divideScalar(dist || 1);
      const angle = Math.acos(THREE.MathUtils.clamp(dirNorm.dot(aimDir), -1, 1));

      if (along > 0.2 && angle < 0.72) {
        const score = angle * 6 + dist * 0.12;
        if (score < bestScore) {
          bestScore = score;
          bestGift = gift;
        }
      }
    }

    // Kid-friendly fallback: if no gift is directly under the ray, pick the closest gift in front
    if (!bestGift) {
      let closestDist = 14;
      for (const gift of collectible) {
        gift.getWorldCenter(this.tmpGiftPos);
        const d = this.tmpGiftPos.distanceTo(aimOrigin);
        if (d < closestDist) {
          closestDist = d;
          bestGift = gift;
        }
      }
    }

    return bestGift;
  }

  private updateBeamGeometry(start: THREE.Vector3, end: THREE.Vector3, elapsed: number): void {
    const mid = start.clone().lerp(end, 0.5);
    mid.y += 0.28 + Math.sin(elapsed * 8) * 0.06;

    for (let i = 0; i < BEAM_SEGMENTS; i++) {
      const t = i / (BEAM_SEGMENTS - 1);
      const inv = 1 - t;
      // Quadratic Bezier + gentle magical shimmer wave
      const x = inv * inv * start.x + 2 * inv * t * mid.x + t * t * end.x;
      const y = inv * inv * start.y + 2 * inv * t * mid.y + t * t * end.y;
      const z = inv * inv * start.z + 2 * inv * t * mid.z + t * t * end.z;

      const wave = Math.sin(t * Math.PI) * Math.sin(elapsed * 16 + t * 9) * 0.028;
      this.beamPositions[i * 3] = x + wave;
      this.beamPositions[i * 3 + 1] = y + wave * 0.6;
      this.beamPositions[i * 3 + 2] = z;
    }

    (this.beamLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private buildStarWandMesh(parent: THREE.Group): {
    starTip: THREE.Group;
    wandTipMarker: THREE.Object3D;
  } {
    const handleMat = new THREE.MeshStandardMaterial({
      color: 0x1d4e89,
      roughness: 0.35,
      metalness: 0.25,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xffa600,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.72,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });

    // Sleek star wand shaft pointing along -Z
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.28, 10), handleMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, 0.01, -0.11);
    parent.add(shaft);

    // Decorative golden collar rings, fused to save draw calls
    const rings = [-0.02, -0.11, -0.21].map((z) => ({
      geometry: new THREE.TorusGeometry(0.019, 0.005, 6, 12),
      position: [0, 0.01, z] as [number, number, number],
    }));
    parent.add(new THREE.Mesh(mergeParts(rings), goldMat));

    // Spinning golden star finial at the wand tip
    const starTip = new THREE.Group();
    starTip.position.set(0, 0.01, -0.28);
    parent.add(starTip);

    const star = mergeParts([
      { geometry: new THREE.OctahedronGeometry(0.048, 0) },
      { geometry: new THREE.OctahedronGeometry(0.042, 0), rotation: [Math.PI / 4, Math.PI / 4, 0] },
    ]);
    starTip.add(new THREE.Mesh(star, goldMat));

    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), glowMat);
    starTip.add(halo);

    const wandTipMarker = new THREE.Object3D();
    wandTipMarker.position.set(0, 0.01, -0.31);
    parent.add(wandTipMarker);

    return { starTip, wandTipMarker };
  }
}
