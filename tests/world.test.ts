import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { mergeStaticMeshes } from '../src/world/mergeStatic';
import { WorldProps } from '../src/world/Props';
import { Sleigh } from '../src/world/Sleigh';
import { WinterWorld } from '../src/world/WinterWorld';

let scene: THREE.Scene;
let world: WinterWorld;
let props: WorldProps;

beforeEach(() => {
  scene = new THREE.Scene();
  world = new WinterWorld(scene);
  props = new WorldProps();
  scene.add(props.group, new Sleigh().group);
});

function collect<T extends THREE.Object3D>(root: THREE.Object3D, match: (o: THREE.Object3D) => boolean): T[] {
  const found: T[] = [];
  root.traverse((o) => {
    if (match(o)) found.push(o as T);
  });
  return found;
}

const isMesh = (o: THREE.Object3D): boolean => (o as THREE.Mesh).isMesh;

function run(seconds: number, from: number, onStep?: () => void): number {
  const steps = Math.round(seconds / 0.05);
  for (let i = 1; i <= steps; i++) {
    world.update(0.05, from + i * 0.05);
    onStep?.();
  }
  return from + steps * 0.05;
}

describe('Licht', () => {
  it('kommt mit höchstens 4 Punktlichtern aus', () => {
    const lights = collect(scene, (o) => (o as THREE.PointLight).isPointLight);
    expect(lights.length).toBeGreaterThan(0);
    expect(lights.length).toBeLessThanOrEqual(4);
  });
});

describe('Lichterkette', () => {
  const bulbs = (): THREE.InstancedMesh => {
    const found = collect<THREE.InstancedMesh>(scene, (o) => o.name === 'FairyLights');
    expect(found).toHaveLength(1);
    return found[0];
  };

  it('ist genau ein Mesh mit 60 bunten Birnen', () => {
    const chain = bulbs();
    expect(collect(chain, isMesh)).toHaveLength(1);
    expect(chain.isInstancedMesh).toBe(true);
    expect(chain.count).toBe(60);
  });

  it('leuchtet in ruhigen Wellen unter 1 Hz', () => {
    const chain = bulbs();
    const levels: number[] = [];
    const color = new THREE.Color();
    run(10, 100, () => {
      chain.getColorAt(7, color);
      levels.push(Math.max(color.r, color.g, color.b));
    });
    const peaks = levels.filter((v, i) => i > 0 && v > levels[i - 1] && v >= levels[i + 1]).length;
    expect(Math.max(...levels) / Math.min(...levels)).toBeGreaterThan(1.3);
    expect(peaks).toBeGreaterThan(0);
    expect(peaks).toBeLessThan(10);
  });
});

describe('Wohnzimmer-Modus', () => {
  it('lässt außer dem Schneefall nichts außerhalb der Kulisse stehen', () => {
    const outside = world.group.children.filter((o) => o !== world.backdropGroup);
    expect(outside).toHaveLength(1);
    expect((outside[0] as THREE.InstancedMesh).isInstancedMesh).toBe(true);
  });
});

describe('Polarlicht', () => {
  const strength = (): number => {
    const sky = collect<THREE.Mesh>(scene, (o) => {
      const mat = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
      return mat?.uniforms?.uAuroraStrength !== undefined;
    })[0];
    return (sky.material as THREE.ShaderMaterial).uniforms.uAuroraStrength.value as number;
  };

  it('strahlt nach celebrate() 8 Sekunden lang doppelt und beruhigt sich wieder', () => {
    let now = run(1, 50);
    const calm = strength();
    world.celebrate();
    now = run(1, now);
    expect(strength()).toBeCloseTo(calm * 2);
    now = run(6.9, now);
    expect(strength()).toBeCloseTo(calm * 2);
    run(3, now);
    expect(strength()).toBeCloseTo(calm);
  });

  it('verlängert sich beim zweiten celebrate(), ohne heller als doppelt zu werden', () => {
    let now = run(1, 50);
    const calm = strength();
    const levels: number[] = [];
    const record = (): void => void levels.push(strength());
    world.celebrate();
    now = run(4, now, record);
    world.celebrate();
    now = run(7.9, now, record);
    // From the end of the swelling until 12 s after the first call
    expect(Math.min(...levels.slice(10))).toBeCloseTo(calm * 2);
    expect(Math.max(...levels)).toBeCloseTo(calm * 2);
    run(3, now);
    expect(strength()).toBeCloseTo(calm);
  });

  it('schwillt weich an statt zu blitzen', () => {
    const now = run(1, 50);
    const calm = strength();
    world.celebrate();
    run(0.05, now);
    expect(strength()).toBeLessThan(calm * 1.25);
  });
});

describe('mergeStaticMeshes', () => {
  it('verschmilzt nur Teile mit gleicher Oberfläche', () => {
    const count = (a: THREE.MeshStandardMaterialParameters, b: THREE.MeshStandardMaterialParameters): number => {
      const source = new THREE.Group();
      for (const params of [a, b]) {
        source.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(params)));
      }
      return mergeStaticMeshes(source).length;
    };
    expect(count({ color: 0xff0000 }, { color: 0x00ff00 })).toBe(1);
    expect(count({}, { emissive: 0xff0000 })).toBe(2);
    expect(count({ emissive: 0xff0000 }, { emissive: 0xff0000, emissiveIntensity: 2 })).toBe(2);
    expect(count({}, { transparent: true })).toBe(2);
    expect(count({ transparent: true, opacity: 0.5 }, { transparent: true })).toBe(2);
    expect(count({}, { side: THREE.DoubleSide })).toBe(2);
  });
});

describe('Deko', () => {
  it('hält Laufwege der Kobolde frei', () => {
    const decor = collect<THREE.Mesh>(scene, (o) => o.name === 'ForegroundDecor');
    expect(decor.length).toBeGreaterThan(0);
    const v = new THREE.Vector3();
    let blocking = 0;
    scene.updateMatrixWorld(true);
    for (const root of decor) {
      for (const mesh of collect<THREE.Mesh>(root, isMesh)) {
        const pos = mesh.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          const inLane = v.y > 0.05 && v.y < 1.6 && v.z < -5 && v.z > -10;
          // Paths this close to the trunk (radius 0.38) cut through the tree anyway
          const atTrunk = Math.hypot(v.x + 3.6, v.z + 8) < 1.05;
          if (inLane && !atTrunk) blocking++;
        }
      }
    }
    expect(blocking).toBe(0);
  });

  it('braucht für Iglus, Schneemänner, Laternen und Co. nur wenige Meshes', () => {
    expect(collect(props.group, isMesh).length).toBeLessThanOrEqual(16);
  });

  it('lässt die Verstecke an ihrem Platz', () => {
    expect(props.hidingSpots.map((s) => s.toArray())).toEqual([
      [-5.8, 0, -5.2],
      [5.8, 0, -6.4],
      [-1.4, 0, -9.8],
    ]);
  });
});
