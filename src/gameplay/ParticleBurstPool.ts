import * as THREE from 'three';
import { ObjectPool } from '../core/ObjectPool';
import type { PlayLayout } from './PlayLayout';

interface ParticleItem {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  velocity: THREE.Vector3;
  color: THREE.Color;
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

const MAX_PARTICLES = 140;

/**
 * Zero-GC pooled sparkle & snow puff bursts for impacts, target hits,
 * goblin poofs, and sleigh celebrations. All sparks share one instanced mesh,
 * so they cost a single draw call however many are flying.
 */
export class ParticleBurstPool {
  private readonly pool: ObjectPool<ParticleItem>;
  private readonly mesh: THREE.InstancedMesh;
  private readonly opacity = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES), 1);

  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpQuaternion = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private stepSeconds = 0;
  /** Size of the sparks and of their flight. */
  private scale = 1;

  constructor(scene: THREE.Scene) {
    this.pool = new ObjectPool<ParticleItem>(
      MAX_PARTICLES,
      MAX_PARTICLES,
      () => ({
        position: new THREE.Vector3(),
        rotation: new THREE.Euler(),
        velocity: new THREE.Vector3(),
        color: new THREE.Color(),
        age: 0,
        lifetime: 0.5,
        baseScale: 1,
      }),
      (item) => {
        item.age = 0;
        item.velocity.set(0, 0, 0);
      }
    );
    this.mesh = this.createMesh();
    scene.add(this.mesh);
  }

  /** Close to the player, bursts are smaller, just like the goblins. */
  public setLayout(layout: PlayLayout): void {
    this.scale = layout.goblinScale;
  }

  /** `strength` is a share of the usual spark speed: below 1, the burst stays closer together. */
  public burst(position: THREE.Vector3, preset: BurstPreset = 'snow', count = 12, strength = 1): void {
    const palette = PRESET_COLORS[preset];
    for (let i = 0; i < count; i++) {
      const p = this.pool.acquire();
      if (!p) break;

      p.color.setHex(palette[i % palette.length]);

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.15 + Math.random() * 0.85);
      const speed = (1.6 + Math.random() * 3.4) * strength;

      p.velocity.set(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed + 1.1,
        Math.sin(phi) * Math.sin(theta) * speed
      );

      p.position.copy(position);
      p.baseScale = 0.65 + Math.random() * 0.95;
      p.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      p.age = 0;
      p.lifetime = 0.38 + Math.random() * 0.34;
    }
    this.writeInstances();
  }

  public update(dt: number): void {
    this.stepSeconds = dt;
    this.pool.forEachActive(this.advance);
    this.writeInstances();
  }

  private readonly advance = (p: ParticleItem): void => {
    const dt = this.stepSeconds;
    p.age += dt;
    if (p.age >= p.lifetime) {
      this.pool.release(p);
      return;
    }

    p.velocity.y -= 6.5 * dt;
    p.position.addScaledVector(p.velocity, dt * this.scale);
    p.rotation.x += dt * 5;
    p.rotation.y += dt * 6;
  };

  /** Packs the flying sparks into the first instances; the rest is not drawn. */
  private writeInstances(): void {
    this.mesh.count = 0;
    this.pool.forEachActive(this.writeInstance);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    this.opacity.needsUpdate = true;
  }

  private readonly writeInstance = (p: ParticleItem): void => {
    const index = this.mesh.count++;
    const t = 1 - p.age / p.lifetime;
    this.tmpScale.setScalar(Math.max(0.01, p.baseScale * t * this.scale));
    this.tmpQuaternion.setFromEuler(p.rotation);
    this.tmpMatrix.compose(p.position, this.tmpQuaternion, this.tmpScale);
    this.mesh.setMatrixAt(index, this.tmpMatrix);
    this.mesh.setColorAt(index, p.color);
    this.opacity.setX(index, t);
  };

  private createMesh(): THREE.InstancedMesh {
    const geometry = new THREE.OctahedronGeometry(0.055, 0);
    this.opacity.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('instanceOpacity', this.opacity);

    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
    material.onBeforeCompile = fadePerInstance;

    const mesh = new THREE.InstancedMesh(geometry, material, MAX_PARTICLES);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Creates the colour buffer now, so the shader is compiled with it.
    mesh.setColorAt(0, new THREE.Color());
    mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    // Sparks fly all over the place; the mesh's bounds would cut them off at the view edge.
    mesh.frustumCulled = false;
    // Drawn after halos and glitter, without writing depth, so sparks cut no holes into them.
    mesh.renderOrder = 1;
    return mesh;
  }
}

/** three.js has per-instance colour but no per-instance opacity; this adds it. */
function fadePerInstance(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float instanceOpacity;\nvarying float vOpacity;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOpacity = instanceOpacity;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vOpacity;')
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vOpacity;');
}
