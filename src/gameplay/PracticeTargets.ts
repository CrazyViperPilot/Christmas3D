import * as THREE from 'three';
import { EventBus } from '../core/EventBus';
import { AimTarget, SnowballLauncher } from './SnowballLauncher';

interface TargetEntity {
  id: string;
  pivot: THREE.Group;
  discGroup: THREE.Group;
  basePosition: THREE.Vector3;
  centerOffsetY: number;
  swayRangeX: number;
  swaySpeed: number;
  phase: number;
  downTimer: number;
  flipAngle: number;
  aimTarget: AimTarget;
}

/**
 * Festive North Pole practice bullseye targets for Paket 2 testing
 * (both stationary and gently gliding targets, plus a 3D hit counter sign).
 */
export class PracticeTargets {
  public readonly group: THREE.Group;

  private readonly bus: EventBus;
  private readonly launcher: SnowballLauncher;
  private readonly targets: TargetEntity[] = [];
  private readonly tmpVec = new THREE.Vector3();

  private totalHits = 0;
  private signCanvas: HTMLCanvasElement;
  private signCtx: CanvasRenderingContext2D;
  private signTexture: THREE.CanvasTexture;

  constructor(bus: EventBus, launcher: SnowballLauncher) {
    this.bus = bus;
    this.launcher = launcher;
    this.group = new THREE.Group();
    this.group.name = 'PracticeTargets';

    const specs = [
      { id: 'target-center', pos: new THREE.Vector3(-0.3, 0, -6.5), swayX: 0, speed: 0 },
      { id: 'target-left', pos: new THREE.Vector3(-4.2, 0, -5.2), swayX: 0.75, speed: 1.2 },
      { id: 'target-right', pos: new THREE.Vector3(3.4, 0, -6.8), swayX: 0.9, speed: 1.45 },
      { id: 'target-far-left', pos: new THREE.Vector3(-2.6, 0, -10.2), swayX: 1.35, speed: 1.3 },
      { id: 'target-far-right', pos: new THREE.Vector3(2.1, 0, -10.8), swayX: 1.2, speed: 1.6 },
    ];

    for (let i = 0; i < specs.length; i++) {
      this.createTarget(specs[i].id, specs[i].pos, specs[i].swayX, specs[i].speed, i * 1.4);
    }

    // Small festive wooden 3D counter sign visible in VR & Desktop
    this.signCanvas = document.createElement('canvas');
    this.signCanvas.width = 512;
    this.signCanvas.height = 256;
    const ctx = this.signCanvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas Context konnte nicht erstellt werden.');
    this.signCtx = ctx;
    this.signTexture = new THREE.CanvasTexture(this.signCanvas);
    this.signTexture.colorSpace = THREE.SRGBColorSpace;
    this.buildCounterSign();
    this.redrawSign();
  }

  public getTotalHits(): number {
    return this.totalHits;
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
    for (const t of this.targets) {
      if (visible) {
        this.launcher.registerTarget(t.aimTarget);
      } else {
        this.launcher.unregisterTarget(t.aimTarget);
      }
    }
  }

  public update(dt: number, elapsed: number): void {
    if (!this.group.visible) return;

    for (const t of this.targets) {
      // Gentle horizontal gliding for moving targets
      if (t.swayRangeX > 0 && t.downTimer <= 0) {
        t.pivot.position.x =
          t.basePosition.x + Math.sin(elapsed * t.swaySpeed + t.phase) * t.swayRangeX;
      }

      if (t.downTimer > 0) {
        t.downTimer = Math.max(0, t.downTimer - dt);
        t.flipAngle = THREE.MathUtils.lerp(t.flipAngle, -Math.PI * 0.48, Math.min(1, dt * 14));
      } else {
        t.flipAngle = THREE.MathUtils.lerp(t.flipAngle, 0, Math.min(1, dt * 8));
      }

      t.discGroup.rotation.x = t.flipAngle;
    }
  }

  private createTarget(
    id: string,
    pos: THREE.Vector3,
    swayRangeX: number,
    swaySpeed: number,
    phase: number
  ): void {
    const pivot = new THREE.Group();
    pivot.position.copy(pos);
    // Face smoothly toward the player standing at origin
    pivot.rotation.y = Math.atan2(-pos.x, -pos.z);

    const discGroup = new THREE.Group();
    pivot.add(discGroup);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3f22, roughness: 0.85 });
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xe63946,
      roughness: 0.4,
      emissive: 0x3a0710,
      emissiveIntensity: 0.35,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.4 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xffa600,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });

    // Wooden post anchored at ground
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.35, 8), woodMat);
    post.position.y = 0.675;
    post.castShadow = true;
    discGroup.add(post);

    const centerY = 1.42;

    // Outer red ring
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 20), redMat);
    outer.rotation.x = Math.PI / 2;
    outer.position.y = centerY;
    outer.castShadow = true;
    discGroup.add(outer);

    // Middle white ring
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.095, 20), whiteMat);
    mid.rotation.x = Math.PI / 2;
    mid.position.y = centerY;
    discGroup.add(mid);

    // Golden bullseye star center
    const bullseye = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.11, 16), goldMat);
    bullseye.rotation.x = Math.PI / 2;
    bullseye.position.y = centerY;
    discGroup.add(bullseye);

    this.group.add(pivot);

    const entity: TargetEntity = {
      id,
      pivot,
      discGroup,
      basePosition: pos.clone(),
      centerOffsetY: centerY,
      swayRangeX,
      swaySpeed,
      phase,
      downTimer: 0,
      flipAngle: 0,
      aimTarget: null as unknown as AimTarget,
    };

    entity.aimTarget = {
      id,
      hitRadius: 0.52,
      isActive: () => this.group.visible && entity.downTimer <= 0,
      getWorldCenter: (out: THREE.Vector3) => {
        out.set(0, entity.centerOffsetY, 0);
        return entity.pivot.localToWorld(out);
      },
      onHit: (hitPoint: THREE.Vector3) => {
        if (entity.downTimer > 0) return;
        entity.downTimer = 2.4;
        this.totalHits++;
        this.redrawSign();
        this.bus.emit('target:hit', {
          targetId: id,
          totalHits: this.totalHits,
          worldX: hitPoint.x,
          worldY: hitPoint.y,
          worldZ: hitPoint.z,
        });
      },
    };

    this.targets.push(entity);
    this.launcher.registerTarget(entity.aimTarget);

    // Avoid unused warning on helper vector
    void this.tmpVec;
  }

  private buildCounterSign(): void {
    const signGroup = new THREE.Group();
    signGroup.position.set(-1.9, 0, -3.5);
    signGroup.rotation.y = 0.42;

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c361d, roughness: 0.85 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.24, 8), woodMat);
    post.position.set(0, 0.62, -0.04);
    post.castShadow = true;
    signGroup.add(post);

    const backing = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.64, 0.08), woodMat);
    backing.position.y = 1.48;
    backing.castShadow = true;
    signGroup.add(backing);

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.08, 0.54),
      new THREE.MeshBasicMaterial({ map: this.signTexture })
    );
    face.position.set(0, 1.48, 0.045);
    signGroup.add(face);

    this.group.add(signGroup);
  }

  private redrawSign(): void {
    const ctx = this.signCtx;
    const w = this.signCanvas.width;
    const h = this.signCanvas.height;

    // Deep winter blue panel with gold border
    ctx.fillStyle = '#0c2044';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.fillStyle = '#8ae9ff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SCHNEEBALL-TRAINING', w / 2, 72);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 84px system-ui, sans-serif';
    ctx.fillText(`${this.totalHits} Treffer`, w / 2, 174);

    ctx.fillStyle = '#ffd166';
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillText('Ziel auf die roten Scheiben!', w / 2, 224);

    this.signTexture.needsUpdate = true;
  }
}
