import * as THREE from 'three';
import { DIFFICULTIES, DifficultyId } from '../core/Config';
import { EventBus } from '../core/EventBus';
import { buildGiftMesh, GiftManager, pickGiftPalette } from './Gift';
import { disposeOwned, mergeParts, sharedGeometry, sharedMaterial, type MeshPart } from './meshCache';
import { ParticleBurstPool } from './ParticleBurstPool';
import { createWinterLayout, type PlayLayout } from './PlayLayout';
import { AimTarget, SnowballLauncher } from './SnowballLauncher';

const HP_BAR_WIDTH = 2.08;
/** Aiming sphere, starting depth and hop width at full size, in meters. */
const HIT_RADIUS = 1.35;
const HIDDEN_DEPTH = 4.5;
const HOP_WIDTH = 2.45;
/** On the snow the lowest ball is sunk in this far; a real floor does not give way. */
const SNOW_SINK = 0.16;
const ROOM_POPUP_FORWARD = 0.5;
const COAL = 0x1d2330;
const GOLD = 0xffd166;
const HAT = 0x7b2cbf;

interface FlyingPart {
  obj: THREE.Object3D;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  /** Size of the boss it came from. */
  scale: number;
  age: number;
}

/**
 * Comical 3-stage Giant Snowman Boss ("Der Riesen-Schneemann"):
 * Rises out of the snow guarding the giant Mega-Gift.
 * Snowball hits dismantle him piece by piece (hat & head -> torso & arms -> giant base),
 * launching parts hilariously into the sky before freeing the glowing Mega-Gift!
 */
export class SnowmanBoss {
  public readonly group: THREE.Group;

  private readonly scene: THREE.Scene;
  private readonly bus: EventBus;
  private readonly launcher: SnowballLauncher;
  private readonly gifts: GiftManager;
  private readonly particles: ParticleBurstPool;

  private readonly rootPivot: THREE.Group;
  private readonly bottomGroup: THREE.Group;
  private readonly middleGroup: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly megaGiftDisplay: THREE.Group;
  private readonly hpBarFill: THREE.Mesh;
  private readonly hpBarGroup: THREE.Group;
  private readonly aimTarget: AimTarget;

  private readonly flyingParts: FlyingPart[] = [];

  private layout: PlayLayout = createWinterLayout([]);
  private active = false;
  private defeated = false;
  private difficulty: DifficultyId = 'snowflake';
  private maxHp = 9;
  private hp = 9;
  private stage = 3; // 3 = full, 2 = headless, 1 = bottom snowball only, 0 = defeated

  private riseProgress = 0;
  private wobbleTimer = 0;
  private bossTime = 0;

  constructor(
    scene: THREE.Scene,
    bus: EventBus,
    launcher: SnowballLauncher,
    gifts: GiftManager,
    particles: ParticleBurstPool
  ) {
    this.scene = scene;
    this.bus = bus;
    this.launcher = launcher;
    this.gifts = gifts;
    this.particles = particles;

    this.group = new THREE.Group();
    this.group.name = 'SnowmanBoss';
    this.group.visible = false;

    this.rootPivot = new THREE.Group();
    this.group.add(this.rootPivot);

    this.bottomGroup = new THREE.Group();
    this.middleGroup = new THREE.Group();
    this.headGroup = new THREE.Group();
    this.rootPivot.add(this.bottomGroup, this.middleGroup, this.headGroup);

    buildBottomTier(this.bottomGroup);
    buildMiddleTier(this.middleGroup);
    buildHeadTier(this.headGroup);

    const megaPalette = pickGiftPalette('mega');
    this.megaGiftDisplay = buildGiftMesh(megaPalette.boxColor, megaPalette.ribbonColor, 0.72, 0.55);
    this.megaGiftDisplay.position.set(0, 4.95, 0);
    this.rootPivot.add(this.megaGiftDisplay);

    // Floating 3D boss health bar
    this.hpBarGroup = new THREE.Group();
    this.hpBarGroup.position.set(0, 5.75, 0);
    const barBg = buildBarLayer(HP_BAR_WIDTH + 0.12, 0.26, 0x091a38);
    const barFrame = buildBarLayer(HP_BAR_WIDTH + 0.24, 0.36, 0xffd166);
    barFrame.position.z = -0.01;
    this.hpBarFill = buildBarLayer(HP_BAR_WIDTH, 0.18, 0xff5964);
    this.hpBarFill.position.z = 0.01;
    this.hpBarGroup.add(barFrame, barBg, this.hpBarFill);
    this.group.add(this.hpBarGroup);

    this.aimTarget = {
      id: 'snowman-boss',
      hitRadius: HIT_RADIUS,
      isActive: () => this.active && !this.defeated && this.riseProgress > 0.5,
      getWorldCenter: (target: THREE.Vector3) => {
        const yCenter = this.stage === 3 ? 2.5 : this.stage === 2 ? 1.85 : 1.05;
        target.set(0, yCenter, 0);
        return this.group.localToWorld(target);
      },
      onHit: (hitPoint: THREE.Vector3) => {
        this.handleHit(hitPoint);
      },
    };
    this.setLayout(this.layout);
  }

  /** Where the boss appears and how big it is; with portals it stands on a real floor. */
  public setLayout(layout: PlayLayout): void {
    this.layout = layout;
    this.aimTarget.hitRadius = HIT_RADIUS * layout.bossScale;
    this.group.position.copy(layout.bossPosition);
    this.moveOutOfHiding(this.riseProgress);
  }

  /** Where texts about the boss pop up: around its chest; in a room in front of it, so the sign hides nothing. */
  public getPopupPosition(target: THREE.Vector3): THREE.Vector3 {
    target.copy(this.group.position);
    target.y += 2.5 * this.layout.bossScale;
    if (this.layout.portals.length > 0) target.z += ROOM_POPUP_FORWARD;
    return target;
  }

  public isActive(): boolean {
    return this.active;
  }

  public isDefeated(): boolean {
    return this.defeated;
  }

  public spawn(difficulty: DifficultyId): void {
    this.difficulty = difficulty;
    this.maxHp = difficulty === 'pro' ? 12 : 9;
    this.hp = this.maxHp;
    this.stage = 3;
    this.active = true;
    this.defeated = false;
    this.riseProgress = 0;
    this.wobbleTimer = 0;
    this.bossTime = 0;

    // Reset all body parts cleanly in case of replay
    this.clearFlyingParts();
    this.bottomGroup.visible = true;
    this.middleGroup.visible = true;
    this.headGroup.visible = true;
    this.megaGiftDisplay.visible = true;
    this.megaGiftDisplay.position.set(0, 4.95, 0);
    this.hpBarGroup.visible = true;
    this.updateHpBar();

    this.group.position.copy(this.layout.bossPosition);
    this.moveOutOfHiding(0);
    this.group.visible = true;

    this.launcher.registerTarget(this.aimTarget);
    this.particles.burst(this.layout.bossPosition.clone().setY(0.5), 'snow', 24);
    this.bus.emit('boss:spawned');
  }

  public reset(): void {
    this.active = false;
    this.defeated = false;
    this.group.visible = false;
    this.launcher.unregisterTarget(this.aimTarget);
    this.clearFlyingParts();
  }

  public update(dt: number, elapsed: number): void {
    this.updateFlyingParts(dt);

    if (!this.active || !this.group.visible) return;
    this.bossTime += dt;

    // Dramatic emergence out of the snow
    if (this.riseProgress < 1) {
      this.riseProgress = Math.min(1, this.riseProgress + dt * 0.9);
      this.moveOutOfHiding(this.riseProgress);
    } else {
      // Playful side-to-side hop across the center clearing
      const moveSpeed = this.difficulty === 'pro' ? 1.05 : 0.72;
      const { bossPosition, bossScale } = this.layout;
      const hop = Math.abs(Math.sin(this.bossTime * moveSpeed * 2.8)) * 0.24;
      this.group.position.x = bossPosition.x + Math.sin(this.bossTime * moveSpeed) * HOP_WIDTH * bossScale;
      this.group.position.y = this.standingHeight() + hop * bossScale;
      this.group.rotation.y = Math.atan2(-this.group.position.x, -this.group.position.z);
    }

    // Floating Mega-Gift smoothly descends as layers pop off!
    const targetGiftY = this.stage === 3 ? 4.95 : this.stage === 2 ? 3.55 : 2.55;
    this.megaGiftDisplay.position.y =
      THREE.MathUtils.lerp(this.megaGiftDisplay.position.y, targetGiftY, Math.min(1, dt * 6)) +
      Math.sin(elapsed * 3.5) * 0.02;
    this.megaGiftDisplay.rotation.y = elapsed * 1.6;

    const targetBarY = targetGiftY + 0.85;
    this.hpBarGroup.position.y = THREE.MathUtils.lerp(
      this.hpBarGroup.position.y,
      targetBarY,
      Math.min(1, dt * 6)
    );

    // Goofy squash & wobble when hit by a snowball
    if (this.wobbleTimer > 0) {
      this.wobbleTimer = Math.max(0, this.wobbleTimer - dt);
      const w = Math.sin(this.wobbleTimer * 32) * (this.wobbleTimer / 0.35);
      this.rootPivot.scale.set(1 + w * 0.14, 1 - w * 0.12, 1 + w * 0.14);
      this.rootPivot.rotation.z = w * 0.18;
    } else {
      this.rootPivot.scale.set(1, 1, 1);
      this.rootPivot.rotation.z = Math.sin(elapsed * 2.2) * 0.04;
    }
  }

  /** Rises out of the snow, or grows out of a portal where a real floor is in the way. */
  private moveOutOfHiding(progress: number): void {
    const { bossScale, portals } = this.layout;
    const eased = 1 - Math.pow(1 - progress, 3);
    const throughPortal = portals.length > 0;
    this.group.scale.setScalar(bossScale * (throughPortal ? Math.max(0.01, eased) : 1));
    this.group.position.y = throughPortal
      ? this.standingHeight()
      : THREE.MathUtils.lerp(-HIDDEN_DEPTH * bossScale, 0, eased);
  }

  private standingHeight(): number {
    return this.layout.portals.length > 0 ? SNOW_SINK * this.group.scale.x : 0;
  }

  private handleHit(hitPoint: THREE.Vector3): void {
    if (!this.active || this.defeated) return;

    this.hp = Math.max(0, this.hp - 1);
    this.wobbleTimer = 0.35;
    this.particles.burst(hitPoint, 'hit', 16);
    this.updateHpBar();

    const perStage = Math.ceil(this.maxHp / 3);
    const nextStage = this.hp === 0 ? 0 : Math.ceil(this.hp / perStage);
    const stagePopped = nextStage < this.stage;

    if (stagePopped) {
      this.triggerStagePop(this.stage);
      this.stage = nextStage;
    }

    this.bus.emit('boss:hit', {
      hpRemaining: this.hp,
      maxHp: this.maxHp,
      stage: this.stage,
      stagePopped,
    });

    if (this.hp <= 0) {
      this.defeatBoss();
    }
  }

  private triggerStagePop(completedStage: number): void {
    if (completedStage === 3) {
      // Pop the head + crooked top hat hilariously into the air!
      this.launchDetachedClone(this.headGroup);
      this.headGroup.visible = false;
    } else if (completedStage === 2) {
      // Pop the middle snowball + waving stick arms into snowflakes!
      this.launchDetachedClone(this.middleGroup);
      this.middleGroup.visible = false;
    } else if (completedStage === 1) {
      this.launchDetachedClone(this.bottomGroup);
      this.bottomGroup.visible = false;
    }
  }

  private defeatBoss(): void {
    this.defeated = true;
    this.active = false;
    this.launcher.unregisterTarget(this.aimTarget);

    const giftWorldPos = new THREE.Vector3();
    this.megaGiftDisplay.getWorldPosition(giftWorldPos);
    this.megaGiftDisplay.visible = false;
    this.hpBarGroup.visible = false;
    this.group.visible = false;

    // Massive rainbow-gold celebration burst!
    this.particles.burst(giftWorldPos, 'turbo', 34);
    this.particles.burst(this.group.position.clone().add(new THREE.Vector3(0, 1.4 * this.layout.bossScale, 0)), 'gold', 28);

    // Release the glowing Mega-Gift straight into the clearing for the Star Lasso!
    this.gifts.spawnDroppedGift('mega', pickGiftPalette('mega'), giftWorldPos);

    const bonusPoints = Math.round(450 * DIFFICULTIES[this.difficulty].scoreMultiplier);
    this.bus.emit('boss:defeated', { bonusPoints });
  }

  private launchDetachedClone(sourceGroup: THREE.Group): void {
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    sourceGroup.updateWorldMatrix(true, false);
    sourceGroup.getWorldPosition(worldPos);
    sourceGroup.getWorldQuaternion(worldQuat);

    const clone = sourceGroup.clone(true);
    clone.position.copy(worldPos);
    clone.quaternion.copy(worldQuat);
    const scale = this.group.scale.x;
    clone.scale.setScalar(scale);
    this.scene.add(clone);

    this.particles.burst(worldPos.clone().add(new THREE.Vector3(0, 1.2 * scale, 0)), 'turbo', 22);

    this.flyingParts.push({
      obj: clone,
      velocity: new THREE.Vector3((Math.random() - 0.5) * 5.2, 7.2, -2.5),
      spin: new THREE.Vector3(4.5, 5.2, 3.8),
      scale,
      age: 0,
    });
  }

  private updateFlyingParts(dt: number): void {
    for (let i = this.flyingParts.length - 1; i >= 0; i--) {
      const part = this.flyingParts[i];
      part.age += dt;
      part.velocity.y -= 12 * dt;
      part.obj.position.addScaledVector(part.velocity, dt * part.scale);
      part.obj.rotation.x += part.spin.x * dt;
      part.obj.rotation.y += part.spin.y * dt;
      part.obj.rotation.z += part.spin.z * dt;

      const t = Math.max(0.01, 1 - part.age / 1.15);
      part.obj.scale.setScalar(t * part.scale);

      if (part.age >= 1.15) {
        this.particles.burst(part.obj.position, 'snow', 14);
        this.scene.remove(part.obj);
        disposeOwned(part.obj);
        this.flyingParts.splice(i, 1);
      }
    }
  }

  private clearFlyingParts(): void {
    for (const part of this.flyingParts) {
      this.scene.remove(part.obj);
      disposeOwned(part.obj);
    }
    this.flyingParts.length = 0;
  }

  private updateHpBar(): void {
    const frac = Math.max(0.001, this.hp / this.maxHp);
    this.hpBarFill.scale.x = HP_BAR_WIDTH * frac;
    this.hpBarFill.position.x = -0.5 * HP_BAR_WIDTH * (1 - frac);
    const mat = this.hpBarFill.material as THREE.MeshBasicMaterial;
    mat.color.setHex(frac > 0.55 ? 0x6ef3d6 : frac > 0.25 ? 0xffd166 : 0xff5964);
  }
}

/** Every layer has its own material, because the filling changes color with the health. */
function buildBarLayer(width: number, height: number, color: number): THREE.Mesh {
  const layer = new THREE.Mesh(
    sharedGeometry('boss-bar', () => new THREE.PlaneGeometry(1, 1)),
    new THREE.MeshBasicMaterial({ color })
  );
  layer.scale.set(width, height, 1);
  return layer;
}

function snowMaterial(): THREE.Material {
  return sharedMaterial('boss-snow', () => new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.85 }));
}

/** Matte material for all merged accessories; their colors are painted into the vertices. */
function trimMaterial(): THREE.Material {
  return sharedMaterial(
    'boss-trim',
    () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })
  );
}

function buildSnowball(radius: number, y: number): THREE.Mesh {
  const ball = new THREE.Mesh(
    sharedGeometry('boss-snowball', () => new THREE.SphereGeometry(1, 16, 14)),
    snowMaterial()
  );
  ball.scale.setScalar(radius);
  ball.position.y = y;
  ball.castShadow = true;
  return ball;
}

function buildBottomTier(parent: THREE.Group): void {
  const base = buildSnowball(1.18, 1.02);
  base.receiveShadow = true;
  parent.add(base);
}

/** Torso with coal buttons, red-and-gold scarf and goofy waving twig arms. */
function buildMiddleTier(parent: THREE.Group): void {
  const trim = new THREE.Mesh(
    sharedGeometry('boss-torso-trim', () =>
      mergeParts([
        ...[2.15, 2.48, 2.78].map(
          (y): MeshPart => ({
            geometry: new THREE.SphereGeometry(0.085, 8, 8),
            position: [0, y, 0.82],
            color: COAL,
          })
        ),
        {
          geometry: new THREE.TorusGeometry(0.56, 0.13, 8, 18),
          position: [0, 3.12, 0],
          rotation: [Math.PI / 2, 0, 0],
          color: 0xe63946,
        },
        {
          geometry: new THREE.BoxGeometry(0.24, 0.72, 0.1),
          position: [0.46, 2.74, 0.44],
          rotation: [0, 0, -0.25],
          color: GOLD,
        },
        ...[-1, 1].map(
          (side): MeshPart => ({
            geometry: new THREE.CylinderGeometry(0.05, 0.08, 1.35, 7),
            position: [side * 1.15, 2.8, 0.1],
            rotation: [0, 0, -side * 0.95],
            color: 0x5c361d,
          })
        ),
      ])
    ),
    trimMaterial()
  );
  trim.castShadow = true;
  parent.add(buildSnowball(0.86, 2.45), trim);
}

/** Head with big silly eyes, rosy cheeks, giant carrot nose and crooked wizard top hat. */
function buildHeadTier(parent: THREE.Group): void {
  const face = new THREE.Mesh(
    sharedGeometry('boss-face', () =>
      mergeParts([
        ...[-1, 1].flatMap((side): MeshPart[] => [
          {
            geometry: new THREE.SphereGeometry(0.085, 8, 8),
            position: [side * 0.2, 3.76, 0.54],
            color: 0x101828,
          },
          {
            geometry: new THREE.SphereGeometry(0.09, 8, 8),
            position: [side * 0.34, 3.55, 0.46],
            color: 0xff8fab,
          },
        ]),
        {
          geometry: new THREE.ConeGeometry(0.11, 0.65, 10),
          position: [0, 3.6, 0.82],
          rotation: [Math.PI / 2, 0, 0],
          color: 0xff7b00,
        },
      ])
    ),
    trimMaterial()
  );
  parent.add(buildSnowball(0.62, 3.62), face);

  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 4.14, 0);
  hatGroup.rotation.z = 0.14;
  parent.add(hatGroup);

  const hat = new THREE.Mesh(
    sharedGeometry('boss-hat', () =>
      mergeParts([
        { geometry: new THREE.CylinderGeometry(0.84, 0.84, 0.1, 16), color: HAT },
        {
          geometry: new THREE.CylinderGeometry(0.46, 0.52, 0.65, 16),
          position: [0, 0.46, 0],
          color: HAT,
        },
      ])
    ),
    trimMaterial()
  );
  const band = new THREE.Mesh(
    sharedGeometry('boss-hat-band', () => new THREE.CylinderGeometry(0.52, 0.54, 0.16, 16)),
    sharedMaterial(
      'boss-hat-band',
      () =>
        new THREE.MeshStandardMaterial({ color: GOLD, emissive: 0xffa600, emissiveIntensity: 0.35 })
    )
  );
  band.position.y = 0.13;
  hatGroup.add(hat, band);
}
