import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EventBus } from '../src/core/EventBus';
import { ParticleBurstPool } from '../src/gameplay/ParticleBurstPool';
import { SnowballLauncher } from '../src/gameplay/SnowballLauncher';
import type { InputManager } from '../src/input/InputManager';
import { createRound } from './helpers/round';

const AT = new THREE.Vector3(1, 2, -3);

function meshesOf(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o);
  });
  return meshes;
}

function createParticles() {
  const scene = new THREE.Scene();
  const pool = new ParticleBurstPool(scene);
  const sparks = () => meshesOf(scene)[0] as THREE.InstancedMesh;
  const position = (i: number) => {
    const matrix = new THREE.Matrix4();
    sparks().getMatrixAt(i, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  };
  const opacity = (i: number) => sparks().geometry.getAttribute('instanceOpacity').getX(i);
  return { scene, pool, sparks, position, opacity };
}

describe('Glitzer-Funken', () => {
  it('ein Funkensturm kostet höchstens zwei Zeichenaufrufe', () => {
    const { scene, pool } = createParticles();
    for (let i = 0; i < 10; i++) pool.burst(AT, 'turbo', 20);
    pool.update(0.05);
    expect(meshesOf(scene).length).toBeLessThanOrEqual(2);
  });

  it('wirft nicht, wenn mehr Funken verlangt werden, als es gibt', () => {
    const { pool, sparks } = createParticles();
    expect(() => {
      pool.burst(AT, 'gold', 500);
      pool.burst(AT, 'snow', 12);
      pool.update(0.05);
    }).not.toThrow();
    expect(sparks().count).toBe(140);
  });

  it('startet am Zielpunkt, fliegt, verblasst und verschwindet', () => {
    const { pool, sparks, position, opacity } = createParticles();
    pool.burst(AT, 'hit', 8);
    expect(sparks().count).toBe(8);
    expect(position(0).distanceTo(AT)).toBeCloseTo(0);
    expect(opacity(0)).toBe(1);
    pool.update(0.1);
    expect(position(0).distanceTo(AT)).toBeGreaterThan(0.05);
    expect(opacity(0)).toBeLessThan(1);
    pool.update(1);
    expect(sparks().count).toBe(0);
  });

  it('jeder Funke hat seine eigene Farbe aus der Palette', () => {
    const { pool, sparks } = createParticles();
    pool.burst(AT, 'gold', 3);
    const color = new THREE.Color();
    const colors = [0, 1, 2].map((i) => {
      sparks().getColorAt(i, color);
      return color.getHex();
    });
    expect(colors).toEqual([0xffd166, 0xfff3b0, 0xff9f1c]);
  });

  it('legt beim Aktualisieren keine neuen Puffer an', () => {
    const { pool, sparks } = createParticles();
    pool.burst(AT, 'snow', 12);
    const { instanceMatrix, instanceColor } = sparks();
    const buffer = instanceMatrix.array;
    for (let i = 0; i < 5; i++) pool.update(0.02);
    expect(sparks().instanceMatrix).toBe(instanceMatrix);
    expect(sparks().instanceMatrix.array).toBe(buffer);
    expect(sparks().instanceColor).toBe(instanceColor);
  });

  it('verschwindet nicht am Bildrand', () => {
    expect(createParticles().sparks().frustumCulled).toBe(false);
  });
});

describe('Handwerkzeuge', () => {
  const launcher = () => {
    const input = { attachLauncherTool() {}, onFire() {} } as unknown as InputManager;
    const scene = new THREE.Scene();
    return new SnowballLauncher(scene, new EventBus(), input, new ParticleBurstPool(scene));
  };

  it('der Werfer besteht aus höchstens 6 Teilen', () => {
    const { toolGroup } = launcher();
    expect(toolGroup.name).toBe('CandyCaneLauncher');
    expect(meshesOf(toolGroup).length).toBeLessThanOrEqual(6);
  });

  it('das Lasso besteht aus höchstens 4 Teilen', () => {
    const { toolGroup } = createRound().lasso;
    expect(toolGroup.name).toBe('StarLassoWand');
    expect(meshesOf(toolGroup).length).toBeLessThanOrEqual(4);
  });
});
