import * as THREE from 'three';
import { DIFFICULTIES, DifficultyId } from '../core/Config';
import { EventBus } from '../core/EventBus';
import { buildGiftMesh, GiftManager, GiftVisualPalette, pickGiftPalette } from './Gift';
import { ParticleBurstPool } from './ParticleBurstPool';
import { AimTarget, SnowballLauncher } from './SnowballLauncher';

export type GoblinKind = 'runner' | 'sledder' | 'peeker';
type GoblinState = 'active' | 'tumbling' | 'done';

const HAT_COLORS = [0xe63946, 0x9b5de5, 0xff5ca8, 0x2a9d8f, 0xf77f00];
const TUNIC_COLORS = [0x2ec4b6, 0x38b6ff, 0x5c7cfa, 0x4cc9f0];

interface GoblinSpawnConfig {
  id: string;
  kind: GoblinKind;
  isGolden: boolean;
  difficulty: DifficultyId;
  hidingSpot?: THREE.Vector3;
}

/**
 * Mischievous procedural 3D Ice Goblin ("Eis-Kobold") carrying a stolen gift.
 * Supports three distinct behaviors:
 * - runner  ("Schlepper"): waddles across the clearing balancing a gift overhead
 * - sledder ("Backblech-Rodler"): zips across on a shiny baking tray
 * - peeker  ("Verstecker"): pops cheekily out from behind snowmen
 */
export class Goblin {
  public readonly id: string;
  public readonly kind: GoblinKind;
  public readonly isGolden: boolean;
  public readonly group: THREE.Group;
  public readonly aimTarget: AimTarget;

  public readonly giftPalette: GiftVisualPalette;

  private readonly bodyPivot: THREE.Group;
  private readonly hatTipGroup: THREE.Group;
  private readonly carriedGiftGroup: THREE.Group;
  private readonly leftFoot: THREE.Mesh;
  private readonly rightFoot: THREE.Mesh;

  private state: GoblinState = 'active';
  private age = 0;
  private speedMul: number;

  // Path / behavior state
  private startPos = new THREE.Vector3();
  private endPos = new THREE.Vector3();
  private travelDuration = 7;
  private travelProgress = 0;
  private arcOffsetZ = 0;
  private trailTimer = 0;

  // Peeker state
  private hideOrigin = new THREE.Vector3();
  private peekSide = 1;
  private peekCyclesDone = 0;
  private peekTimer = 0;
  private peekPhase: 'hidden' | 'peeking' | 'escaping' = 'peeking';

  // Tumbling hit reaction state
  private tumbleVelocity = new THREE.Vector3();
  private tumbleTimer = 0;

  private readonly onHitCallback: (goblin: Goblin, giftWorldPos: THREE.Vector3, hitPoint: THREE.Vector3) => void;

  constructor(
    cfg: GoblinSpawnConfig,
    onHitCallback: (goblin: Goblin, giftWorldPos: THREE.Vector3, hitPoint: THREE.Vector3) => void
  ) {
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

    const parts = this.buildGoblinVisuals();
    this.hatTipGroup = parts.hatTipGroup;
    this.carriedGiftGroup = parts.carriedGiftGroup;
    this.leftFoot = parts.leftFoot;
    this.rightFoot = parts.rightFoot;

    this.setupBehaviorPath(cfg.hidingSpot);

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

  public isActive(): boolean {
    return this.state === 'active';
  }

  public triggerHit(hitPoint: THREE.Vector3): void {
    if (this.state !== 'active') return;
    this.state = 'tumbling';
    this.tumbleTimer = 0;

    // World position of the carried gift right before detaching
    const giftWorldPos = new THREE.Vector3();
    this.carriedGiftGroup.getWorldPosition(giftWorldPos);
    this.carriedGiftGroup.visible = false;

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

    if (this.state === 'tumbling') {
      this.tumbleTimer += dt;
      this.tumbleVelocity.y -= 13 * dt;
      this.group.position.addScaledVector(this.tumbleVelocity, dt);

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

    if (this.state !== 'active') return false;

    // Wobbly oversized elf hat & cheeky gift bounce
    this.hatTipGroup.rotation.z = Math.sin(elapsed * 9.5 + this.age) * 0.24;
    this.hatTipGroup.rotation.x = -0.2 + Math.cos(elapsed * 7.2) * 0.14;
    this.carriedGiftGroup.rotation.z = Math.sin(elapsed * 6.5) * 0.09;

    if (this.kind === 'runner') {
      this.updateRunner(dt, elapsed);
    } else if (this.kind === 'sledder') {
      this.updateSledder(dt, elapsed, particles);
    } else {
      this.updatePeeker(dt, elapsed);
    }

    return !this.isDone();
  }

  private setupBehaviorPath(hidingSpot?: THREE.Vector3): void {
    const fromLeft = Math.random() < 0.5;
    const dir = fromLeft ? 1 : -1;

    if (this.kind === 'runner') {
      const zStart = -5.2 - Math.random() * 4.8;
      const zEnd = -5.2 - Math.random() * 4.8;
      this.startPos.set(-dir * 10.2, 0, zStart);
      this.endPos.set(dir * 10.2, 0, zEnd);
      this.arcOffsetZ = 1.4 + Math.random() * 1.4;
      this.travelDuration = (8.8 + Math.random() * 2.4) / this.speedMul;
      this.group.position.copy(this.startPos);
    } else if (this.kind === 'sledder') {
      const zLane = -5.8 - Math.random() * 4.2;
      this.startPos.set(-dir * 11.4, 0, zLane);
      this.endPos.set(dir * 11.4, 0, zLane + (Math.random() - 0.5) * 2.0);
      this.arcOffsetZ = 1.1;
      this.travelDuration = (5.8 + Math.random() * 1.4) / this.speedMul;
      this.group.position.copy(this.startPos);
    } else {
      // Peeker hides behind one of the snowmen in the clearing
      const spot = hidingSpot
        ? hidingSpot.clone()
        : new THREE.Vector3((Math.random() - 0.5) * 8, 0, -7.2);
      this.hideOrigin.copy(spot);
      this.peekSide = Math.random() < 0.5 ? 1 : -1;
      this.peekPhase = 'peeking';
      this.peekTimer = 0;
      this.peekCyclesDone = 0;
      this.group.position.set(spot.x, 0, spot.z - 0.55);
    }
  }

  private updateRunner(dt: number, elapsed: number): void {
    this.travelProgress += dt / this.travelDuration;
    if (this.travelProgress >= 1) {
      this.state = 'done';
      return;
    }

    const prevX = this.group.position.x;
    const prevZ = this.group.position.z;

    const x = THREE.MathUtils.lerp(this.startPos.x, this.endPos.x, this.travelProgress);
    const zBase = THREE.MathUtils.lerp(this.startPos.z, this.endPos.z, this.travelProgress);
    const zCurve = Math.sin(this.travelProgress * Math.PI) * this.arcOffsetZ;
    this.group.position.set(x, 0, zBase + zCurve);

    // Face direction of movement, angled slightly toward player so face is cute & visible
    const moveAngle = Math.atan2(x - prevX, this.group.position.z - prevZ);
    const playerAngle = Math.atan2(-x, -this.group.position.z);
    this.group.rotation.y = this.lerpAngle(moveAngle, playerAngle, 0.32);

    // Bouncy cartoon waddle
    const stride = elapsed * 13 * this.speedMul;
    this.bodyPivot.position.y = Math.abs(Math.sin(stride)) * 0.14;
    this.bodyPivot.rotation.z = Math.sin(stride) * 0.12;
    this.leftFoot.position.z = Math.sin(stride) * 0.12;
    this.rightFoot.position.z = -Math.sin(stride) * 0.12;
  }

  private updateSledder(dt: number, elapsed: number, particles: ParticleBurstPool): void {
    this.travelProgress += dt / this.travelDuration;
    if (this.travelProgress >= 1) {
      this.state = 'done';
      return;
    }

    const prevX = this.group.position.x;
    const prevZ = this.group.position.z;

    const x = THREE.MathUtils.lerp(this.startPos.x, this.endPos.x, this.travelProgress);
    const zBase = THREE.MathUtils.lerp(this.startPos.z, this.endPos.z, this.travelProgress);
    const slalom = Math.sin(this.travelProgress * Math.PI * 2.5) * this.arcOffsetZ;
    this.group.position.set(x, 0.05, zBase + slalom);

    const moveAngle = Math.atan2(x - prevX, this.group.position.z - prevZ);
    this.group.rotation.y = moveAngle;

    // Fun lean into the slalom curve
    this.bodyPivot.rotation.z = Math.cos(this.travelProgress * Math.PI * 2.5) * -0.22;
    this.bodyPivot.position.y = Math.abs(Math.sin(elapsed * 16)) * 0.04;

    // Little snow trail puffs behind the baking tray
    this.trailTimer += dt;
    if (this.trailTimer >= 0.22) {
      this.trailTimer = 0;
      const tailPos = this.group.position.clone();
      tailPos.y = 0.14;
      particles.burst(tailPos, this.isGolden ? 'gold' : 'snow', 3);
    }
  }

  private updatePeeker(dt: number, elapsed: number): void {
    this.peekTimer += dt;

    // Compute perpendicular side vector relative to player view so peeking always clears the snowman
    const toPlayer = new THREE.Vector3(-this.hideOrigin.x, 0, -this.hideOrigin.z).normalize();
    const sideVec = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x);

    const peekDuration = 3.2 / this.speedMul;
    const hideDuration = 1.05 / this.speedMul;

    if (this.peekPhase === 'peeking') {
      const targetPos = this.hideOrigin
        .clone()
        .addScaledVector(sideVec, this.peekSide * 1.05)
        .addScaledVector(toPlayer, 0.25);

      this.group.position.lerp(targetPos, Math.min(1, dt * 6.5));
      this.group.rotation.y = Math.atan2(-this.group.position.x, -this.group.position.z);
      // Cheeky leaning wiggle while waving the gift!
      this.bodyPivot.rotation.z = -this.peekSide * 0.18 + Math.sin(elapsed * 8) * 0.08;
      this.bodyPivot.position.y = Math.abs(Math.sin(elapsed * 6)) * 0.08;

      if (this.peekTimer >= peekDuration) {
        this.peekTimer = 0;
        this.peekCyclesDone++;
        if (this.peekCyclesDone >= 3) {
          this.peekPhase = 'escaping';
        } else {
          this.peekPhase = 'hidden';
          this.peekSide *= -1;
        }
      }
    } else if (this.peekPhase === 'hidden') {
      const hiddenPos = this.hideOrigin.clone().addScaledVector(toPlayer, -0.85);
      this.group.position.lerp(hiddenPos, Math.min(1, dt * 7));
      this.bodyPivot.rotation.z = THREE.MathUtils.lerp(this.bodyPivot.rotation.z, 0, Math.min(1, dt * 8));

      if (this.peekTimer >= hideDuration) {
        this.peekTimer = 0;
        this.peekPhase = 'peeking';
      }
    } else {
      // Sprint away backward into the forest after 3 cheeky peeks
      this.group.position.addScaledVector(toPlayer, -3.5 * this.speedMul * dt);
      this.bodyPivot.position.y = Math.abs(Math.sin(elapsed * 14)) * 0.12;
      if (this.group.position.length() > 15.5) {
        this.state = 'done';
      }
    }
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  private buildGoblinVisuals(): {
    hatTipGroup: THREE.Group;
    carriedGiftGroup: THREE.Group;
    leftFoot: THREE.Mesh;
    rightFoot: THREE.Mesh;
  } {
    const hatColor = this.isGolden
      ? 0xffcf40
      : HAT_COLORS[Math.floor(Math.random() * HAT_COLORS.length)];
    const tunicColor = this.isGolden
      ? 0x2ec4b6
      : TUNIC_COLORS[Math.floor(Math.random() * TUNIC_COLORS.length)];

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xbef0ff, roughness: 0.55 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: 0xff8fab, roughness: 0.7 });
    const tunicMat = new THREE.MeshStandardMaterial({
      color: tunicColor,
      roughness: 0.65,
      emissive: this.isGolden ? 0x3b2d00 : 0x061f33,
      emissiveIntensity: this.isGolden ? 0.35 : 0.2,
    });
    const fluffMat = new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.9 });
    const hatMat = new THREE.MeshStandardMaterial({
      color: hatColor,
      roughness: 0.5,
      emissive: this.isGolden ? 0xffb703 : 0x000000,
      emissiveIntensity: this.isGolden ? 0.35 : 0,
    });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.85 });
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x101828 });

    // Optional silver baking tray ("Backblech") for sledders!
    if (this.kind === 'sledder') {
      const trayMat = new THREE.MeshStandardMaterial({
        color: 0xd0dce8,
        roughness: 0.25,
        metalness: 0.78,
      });
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.96), trayMat);
      tray.position.set(0, 0.06, 0);
      tray.castShadow = true;
      this.bodyPivot.add(tray);

      const frontLip = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.05), trayMat);
      frontLip.position.set(0, 0.12, 0.48);
      frontLip.rotation.x = 0.35;
      this.bodyPivot.add(frontLip);
    }

    const baseLift = this.kind === 'sledder' ? 0.09 : 0;

    // Stubby boots
    const leftFoot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bootMat);
    leftFoot.scale.set(0.9, 0.7, 1.35);
    leftFoot.position.set(-0.14, baseLift + 0.09, 0.04);
    this.bodyPivot.add(leftFoot);

    const rightFoot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bootMat);
    rightFoot.scale.set(0.9, 0.7, 1.35);
    rightFoot.position.set(0.14, baseLift + 0.09, 0.04);
    this.bodyPivot.add(rightFoot);

    // Plump winter tunic body
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 12), tunicMat);
    body.position.y = baseLift + 0.42;
    body.castShadow = true;
    this.bodyPivot.add(body);

    // Fluffy white hem & collar
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 7, 14), fluffMat);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = baseLift + 0.14;
    this.bodyPivot.add(hem);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.048, 7, 14), fluffMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = baseLift + 0.67;
    this.bodyPivot.add(collar);

    // Cute icy round head
    const headY = baseLift + 0.88;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skinMat);
    head.position.y = headY;
    head.castShadow = true;
    this.bodyPivot.add(head);

    // Pointy elf ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), skinMat);
      ear.position.set(side * 0.25, headY + 0.02, -0.02);
      ear.rotation.z = -side * 1.25;
      this.bodyPivot.add(ear);
    }

    // Big expressive cartoon eyes + rosy cheeks + cheeky button nose
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), eyeWhiteMat);
      eye.position.set(side * 0.088, headY + 0.04, 0.195);
      this.bodyPivot.add(eye);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), pupilMat);
      pupil.position.set(side * 0.088, headY + 0.04, 0.245);
      this.bodyPivot.add(pupil);

      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), cheekMat);
      cheek.position.set(side * 0.145, headY - 0.045, 0.18);
      this.bodyPivot.add(cheek);
    }

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), cheekMat);
    nose.position.set(0, headY - 0.015, 0.24);
    this.bodyPivot.add(nose);

    // Oversized floppy elf hat (tilted back slightly so the overhead gift sits clearly!)
    const hatBase = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.052, 8, 14), fluffMat);
    hatBase.rotation.x = Math.PI / 2;
    hatBase.position.set(0, headY + 0.16, -0.02);
    this.bodyPivot.add(hatBase);

    const hatTipGroup = new THREE.Group();
    hatTipGroup.position.set(0, headY + 0.18, -0.04);
    hatTipGroup.rotation.x = -0.35;
    this.bodyPivot.add(hatTipGroup);

    const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.54, 10), hatMat);
    hatCone.position.set(0, 0.25, -0.05);
    hatCone.rotation.x = -0.25;
    hatCone.castShadow = true;
    hatTipGroup.add(hatCone);

    const pomPom = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), fluffMat);
    pomPom.position.set(0, 0.51, -0.18);
    hatTipGroup.add(pomPom);

    // Raised little arms holding the stolen present overhead!
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.42, 8), tunicMat);
      arm.position.set(side * 0.26, baseLift + 0.84, 0.12);
      arm.rotation.z = side * 0.35;
      arm.rotation.x = -0.22;
      this.bodyPivot.add(arm);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), fluffMat);
      hand.position.set(side * 0.21, baseLift + 1.05, 0.18);
      this.bodyPivot.add(hand);
    }

    // Stolen Christmas present carried proudly above head!
    const giftSize = this.isGolden ? 0.36 : 0.32;
    const carriedGiftGroup = buildGiftMesh(
      this.giftPalette.boxColor,
      this.giftPalette.ribbonColor,
      giftSize,
      this.isGolden ? 0.5 : 0.1
    );
    carriedGiftGroup.position.set(0, baseLift + 1.24, 0.18);
    this.bodyPivot.add(carriedGiftGroup);

    return { hatTipGroup, carriedGiftGroup, leftFoot, rightFoot };
  }
}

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
  private readonly hidingSpots: THREE.Vector3[];

  private readonly goblins: Goblin[] = [];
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
    this.hidingSpots = hidingSpots;

    this.group = new THREE.Group();
    this.group.name = 'IceGoblins';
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
    return this.goblins.filter((g) => g.isActive()).length;
  }

  public spawnGoblin(kind: GoblinKind, isGolden = false): Goblin {
    const id = `goblin-${this.nextId++}`;

    let hidingSpot: THREE.Vector3 | undefined;
    if (kind === 'peeker' && this.hidingSpots.length > 0) {
      hidingSpot = this.hidingSpots[Math.floor(Math.random() * this.hidingSpots.length)];
    }

    const goblin = new Goblin(
      {
        id,
        kind,
        isGolden,
        difficulty: this.difficulty,
        hidingSpot,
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
      this.launcher.unregisterTarget(g.aimTarget);
      this.group.remove(g.group);
    }
    this.goblins.length = 0;
  }

  public update(dt: number, elapsed: number): void {
    // Update active & tumbling goblins
    for (let i = this.goblins.length - 1; i >= 0; i--) {
      const g = this.goblins[i];
      const alive = g.update(dt, elapsed, this.particles);
      if (!alive || g.isDone()) {
        this.launcher.unregisterTarget(g.aimTarget);
        this.group.remove(g.group);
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
}
