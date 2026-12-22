import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { WinterWorld } from '../src/world/WinterWorld';

type Unlit = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

function buildSky() {
  const scene = new THREE.Scene();
  new WinterWorld(scene);
  const meshes: Unlit[] = [];
  const stars: THREE.Points[] = [];
  scene.traverse((o) => {
    if (o instanceof THREE.Points && o.name === 'Stars') stars.push(o);
    else if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial) {
      meshes.push(o as Unlit);
    }
  });
  const byColor = (hex: number) => meshes.find((m) => m.material.color.getHex() === hex)!;
  return { moon: byColor(0xfff8de), halo: byColor(0xa6dcff), stars };
}

describe('Himmel', () => {
  it('lässt Mond, Mondhof und Sterne durch den Nebel leuchten', () => {
    const { moon, halo, stars } = buildSky();
    expect(moon.material.fog).toBe(false);
    expect(halo.material.fog).toBe(false);
    expect(stars.length).toBeGreaterThan(0);
    for (const s of stars) expect((s.material as THREE.PointsMaterial).fog).toBe(false);
  });

  it('stellt den Mond neben den Weihnachtsbaum', () => {
    const { moon, halo } = buildSky();
    expect(moon.position.toArray()).toEqual([-12, 31, -56]);
    expect(halo.position.toArray()).toEqual([-12, 31, -56]);
  });
});
