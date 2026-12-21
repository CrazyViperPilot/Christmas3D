import * as THREE from 'three';
import { ObjectPool } from '../core/ObjectPool';

interface ParticleItem {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  velocity: THREE.Vector3;
  age: number;
  lifetime: number;
  baseScale: number;
}

export type BurstPreset = 'snow' | 'gold' | 'hit' | 'turbo';

const PRESET_COLORS: Record<BurstPreset, number[]> = {
  snow: [0xffffff, 0xc8f0ff, 0x8ae9ff],
  gold: [0xffd166, 0xfff3b0, 0xff9f1c],
  hit: [0x6ef3d6, 0xffd166, 0xff6b9d, 0xffffff],
  turbo: [0xff5964, 0xffd166, 0x6ef3d6, 0x38b6ff, 0xff8fab],
};

/**
 * Zero-GC pooled sparkle & snow puff bursts for impacts, target hits,
 * goblin poofs, and sleigh celebrations.
 */
export class ParticleBurstPool {
  private readonly pool: ObjectPool<ParticleItem>;
  private readonly geometry = new THREE.OctahedronGeometry(0.055, 0);

  constructor(scene: THREE.Scene) {
    this.pool = new ObjectPool<ParticleItem>(
      90,
      140,
      () => {
        const material = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 1,
        });
        const mesh = new THREE.Mesh(this.geometry, material);
        mesh.visible = false;
        scene.add(mesh);
        return {
          mesh,
          material,
          velocity: new THREE.Vector3(),
          age: 0,
          lifetime: 0.5,
          baseScale: 1,
        };
      },
      (item) => {
        item.mesh.visible = false;
        item.age = 0;
        item.velocity.set(0, 0, 0);
      }
    );
  }

  public burst(position: THREE.Vector3, preset: BurstPreset = 'snow', count = 12): void {
    const palette = PRESET_COLORS[preset];
    for (let i = 0; i < count; i++) {
      const p = this.pool.acquire();
      if (!p) break;

      const color = palette[i % palette.length];
      p.material.color.setHex(color);
      p.material.opacity = 1;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.15 + Math.random() * 0.85);
      const speed = 1.6 + Math.random() * 3.4;

      p.velocity.set(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed + 1.1,
        Math.sin(phi) * Math.sin(theta) * speed
      );

      p.mesh.position.copy(position);
      p.baseScale = 0.65 + Math.random() * 0.95;
      p.mesh.scale.setScalar(p.baseScale);
      p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      p.mesh.visible = true;
      p.age = 0;
      p.lifetime = 0.38 + Math.random() * 0.34;
    }
  }

  public update(dt: number): void {
    const toRelease: ParticleItem[] = [];

    this.pool.forEachActive((p) => {
      p.age += dt;
      if (p.age >= p.lifetime) {
        toRelease.push(p);
        return;
      }

      p.velocity.y -= 6.5 * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.rotation.x += dt * 5;
      p.mesh.rotation.y += dt * 6;

      const t = 1 - p.age / p.lifetime;
      p.mesh.scale.setScalar(Math.max(0.01, p.baseScale * t));
      p.material.opacity = t;
    });

    for (const item of toRelease) {
      this.pool.release(item);
    }
  }
}
