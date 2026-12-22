import * as THREE from 'three';
import type { EventBus } from '../core/EventBus';
import { mergeParts, type MeshPart } from './meshCache';
import type { AimTarget, SnowballLauncher } from './SnowballLauncher';

const DISC_HEIGHT = 1.42;
const HIT_RADIUS = 0.52;
const DOWN_ANGLE = -Math.PI * 0.48;

const WOOD = 0x6b3f22;
const RED = 0xe63946;
const WHITE = 0xf8fbff;
const GOLD = 0xffd166;

/** The bullseye for practising. A hit folds it down, and it stays down until `reset()`. */
export class PracticeTargets {
  public readonly group = new THREE.Group();

  private readonly bus: EventBus;
  private readonly launcher: SnowballLauncher;
  /** Folds down around the foot of the post. */
  private readonly board = new THREE.Group();
  private readonly disc: THREE.Mesh;
  private readonly aimTarget: AimTarget;
  private isDown = false;
  private totalHits = 0;

  constructor(bus: EventBus, launcher: SnowballLauncher) {
    this.bus = bus;
    this.launcher = launcher;
    this.group.name = 'PracticeTargets';
    this.group.visible = false;

    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
    const post = new THREE.Mesh(
      mergeParts([
        {
          geometry: new THREE.CylinderGeometry(0.055, 0.07, DISC_HEIGHT, 8),
          position: [0, DISC_HEIGHT / 2, -0.05],
          color: WOOD,
        },
      ]),
      material
    );
    this.disc = new THREE.Mesh(
      mergeParts([ring(0.48, 0.08, RED), ring(0.32, 0.1, WHITE), ring(0.16, 0.12, GOLD)]),
      material
    );
    this.disc.position.y = DISC_HEIGHT;
    post.castShadow = true;
    this.disc.castShadow = true;
    this.board.add(post, this.disc);
    this.group.add(this.board);

    this.aimTarget = {
      id: 'practice-target',
      hitRadius: HIT_RADIUS,
      isActive: () => this.group.visible && !this.isDown,
      getWorldCenter: (out) => this.disc.getWorldPosition(out),
      onHit: (point) => this.takeHit(point),
    };
  }

  /** Puts the target there, facing the player at (0, 0, 0). */
  public place(position: THREE.Vector3, scale: number): void {
    this.group.position.copy(position);
    this.group.rotation.y = Math.atan2(-position.x, -position.z);
    this.group.scale.setScalar(scale);
    this.aimTarget.hitRadius = HIT_RADIUS * scale;
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
    if (visible) this.launcher.registerTarget(this.aimTarget);
    else this.launcher.unregisterTarget(this.aimTarget);
  }

  /** Stands the target up again. */
  public reset(): void {
    this.isDown = false;
    this.board.rotation.x = 0;
    this.setDiscScale(1);
  }

  public setDiscScale(scale: number): void {
    this.disc.scale.setScalar(scale);
  }

  public update(dt: number): void {
    if (!this.isDown) return;
    this.board.rotation.x = THREE.MathUtils.lerp(
      this.board.rotation.x,
      DOWN_ANGLE,
      Math.min(1, dt * 14)
    );
  }

  private takeHit(point: THREE.Vector3): void {
    if (this.isDown) return;
    this.isDown = true;
    this.totalHits++;
    this.bus.emit('target:hit', {
      targetId: this.aimTarget.id,
      totalHits: this.totalHits,
      worldX: point.x,
      worldY: point.y,
      worldZ: point.z,
    });
  }
}

function ring(radius: number, depth: number, color: number): MeshPart {
  return {
    geometry: new THREE.CylinderGeometry(radius, radius, depth, 28),
    rotation: [Math.PI / 2, 0, 0],
    color,
  };
}
