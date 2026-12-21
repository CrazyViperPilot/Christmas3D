import * as THREE from 'three';
import { DIFFICULTIES, DifficultyId } from '../core/Config';
import { EventBus } from '../core/EventBus';
import { buildGiftMesh, GiftManager, pickGiftPalette } from './Gift';
import { ParticleBurstPool } from './ParticleBurstPool';
import { AimTarget, SnowballLauncher } from './SnowballLauncher';

interface FlyingPart {
  obj: THREE.Object3D;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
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
    this.group.position.set(0, -4.5, -8.8);
    this.group.visible = false;

    this.rootPivot = new THREE.Group();
    this.group.add(this.rootPivot);

    this.bottomGroup = new THREE.Group();
    this.middleGroup = new THREE.Group();
    this.headGroup = new THREE.Group();
    this.rootPivot.add(this.bottomGroup, this.middleGroup, this.headGroup);

    this.buildBottomTier(this.bottomGroup);
    this.buildMiddleTier(this.middleGroup);
    this.buildHeadTier(this.headGroup);

    const megaPalette = pickGiftPalette('mega');
    this.megaGiftDisplay = buildGiftMesh(megaPalette.boxColor, megaPalette.ribbonColor, 0.72, 0.55);
    this.megaGiftDisplay.position.set(0, 4.95, 0);
    this.rootPivot.add(this.megaGiftDisplay);

    // Floating 3D boss health bar
    this.hpBarGroup = new THREE.Group();
    this.hpBarGroup.position.set(0, 5.75, 0);
    const barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.26),
      new THREE.MeshBasicMaterial({ color: 0x091a38 })
    );
    const barFrame = new THREE.Mesh(
      new THREE.PlaneGeometry(2.32, 0.36),
      new THREE.MeshBasicMaterial({ color: 0xffd166 })
    );
    barFrame.position.z = -0.01;
    this.hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(2.08, 0.18),
      new THREE.MeshBasicMaterial({ color: 0xff5964 })
    );
    this.hpBarFill.position.z = 0.01;
    this.hpBarGroup.add(barFrame, barBg, this.hpBarFill);
    this.group.add(this.hpBarGroup);

    this.aimTarget = {
      id: 'snowman-boss',
      hitRadius: 1.35,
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

    this.group.position.set(0, -4.5, -8.8);
    this.group.visible = true;

    this.launcher.registerTarget(this.aimTarget);
    this.particles.burst(new THREE.Vector3(0, 0.5, -8.8), 'snow', 24);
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
      const eased = 1 - Math.pow(1 - this.riseProgress, 3);
      this.group.position.y = THREE.MathUtils.lerp(-4.5, 0, eased);
    } else {
      // Playful side-to-side hop across the center clearing
      const moveSpeed = this.difficulty === 'pro' ? 1.05 : 0.72;
      this.group.position.x = Math.sin(this.bossTime * moveSpeed) * 2.45;
      this.group.position.y = Math.abs(Math.sin(this.bossTime * moveSpeed * 2.8)) * 0.24;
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
    this.particles.burst(this.group.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 'gold', 28);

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
    this.scene.add(clone);

    this.particles.burst(worldPos.clone().add(new THREE.Vector3(0, 1.2, 0)), 'turbo', 22);

    this.flyingParts.push({
      obj: clone,
      velocity: new THREE.Vector3((Math.random() - 0.5) * 5.2, 7.2, -2.5),
      spin: new THREE.Vector3(4.5, 5.2, 3.8),
      age: 0,
    });
  }

  private updateFlyingParts(dt: number): void {
    for (let i = this.flyingParts.length - 1; i >= 0; i--) {
      const part = this.flyingParts[i];
      part.age += dt;
      part.velocity.y -= 12 * dt;
      part.obj.position.addScaledVector(part.velocity, dt);
      part.obj.rotation.x += part.spin.x * dt;
      part.obj.rotation.y += part.spin.y * dt;
      part.obj.rotation.z += part.spin.z * dt;

      const t = Math.max(0.01, 1 - part.age / 1.15);
      part.obj.scale.setScalar(t);

      if (part.age >= 1.15) {
        this.particles.burst(part.obj.position, 'snow', 14);
        this.scene.remove(part.obj);
        this.flyingParts.splice(i, 1);
      }
    }
  }

  private clearFlyingParts(): void {
    for (const part of this.flyingParts) {
      this.scene.remove(part.obj);
    }
    this.flyingParts.length = 0;
  }

  private updateHpBar(): void {
    const frac = Math.max(0.001, this.hp / this.maxHp);
    this.hpBarFill.scale.x = frac;
    this.hpBarFill.position.x = -1.04 * (1 - frac);
    const mat = this.hpBarFill.material as THREE.MeshBasicMaterial;
    mat.color.setHex(frac > 0.55 ? 0x6ef3d6 : frac > 0.25 ? 0xffd166 : 0xff5964);
  }

  private buildBottomTier(parent: THREE.Group): void {
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.85 });
    const base = new THREE.Mesh(new THREE.SphereGeometry(1.18, 16, 14), snowMat);
    base.position.y = 1.02;
    base.castShadow = true;
    base.receiveShadow = true;
    parent.add(base);
  }

  private buildMiddleTier(parent: THREE.Group): void {
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.85 });
    const coalMat = new THREE.MeshStandardMaterial({ color: 0x1d2330, roughness: 0.7 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.7 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.4 });
    const twigMat = new THREE.MeshStandardMaterial({ color: 0x5c361d, roughness: 0.9 });

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.86, 16, 14), snowMat);
    torso.position.y = 2.45;
    torso.castShadow = true;
    parent.add(torso);

    // Buttons
    for (const y of [2.15, 2.48, 2.78]) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), coalMat);
      btn.position.set(0, y, 0.82);
      parent.add(btn);
    }

    // Festive red-and-gold scarf
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.13, 8, 18), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 3.12;
    parent.add(scarf);

    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.1), goldMat);
    scarfTail.position.set(0.46, 2.74, 0.44);
    scarfTail.rotation.z = -0.25;
    parent.add(scarfTail);

    // Goofy waving twig arms
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.35, 7), twigMat);
      arm.position.set(side * 1.15, 2.8, 0.1);
      arm.rotation.z = -side * 0.95;
      arm.castShadow = true;
      parent.add(arm);
    }
  }

  private buildHeadTier(parent: THREE.Group): void {
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.85 });
    const coalMat = new THREE.MeshStandardMaterial({ color: 0x101828, roughness: 0.7 });
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xff7b00, roughness: 0.45 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: 0xff8fab, roughness: 0.7 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x7b2cbf, roughness: 0.6 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xffa600,
      emissiveIntensity: 0.35,
    });

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 14), snowMat);
    head.position.y = 3.62;
    head.castShadow = true;
    parent.add(head);

    // Big silly eyes & rosy cheeks
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), coalMat);
      eye.position.set(side * 0.2, 3.76, 0.54);
      parent.add(eye);

      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), cheekMat);
      cheek.position.set(side * 0.34, 3.55, 0.46);
      parent.add(cheek);
    }

    // Giant carrot nose
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.65, 10), carrotMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 3.6, 0.82);
    parent.add(nose);

    // Crooked purple-and-gold wizard top hat
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 4.14, 0);
    hatGroup.rotation.z = 0.14;
    parent.add(hatGroup);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.1, 16), hatMat);
    hatGroup.add(brim);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.54, 0.16, 16), goldMat);
    band.position.y = 0.13;
    hatGroup.add(band);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.65, 16), hatMat);
    crown.position.y = 0.46;
    hatGroup.add(crown);
  }
}
