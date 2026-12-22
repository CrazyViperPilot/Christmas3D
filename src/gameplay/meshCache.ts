import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Triple = [x: number, y: number, z: number];

/** One piece of a merged geometry. */
export interface MeshPart {
  geometry: THREE.BufferGeometry;
  position?: Triple;
  rotation?: Triple;
  scale?: Triple;
  /** Painted into the vertices; give it to all parts or to none, and use `vertexColors` in the material. */
  color?: number;
}

const geometries = new Map<string, THREE.BufferGeometry>();
const materials = new Map<string, THREE.Material>();
const shared = new WeakSet<THREE.BufferGeometry | THREE.Material>();

/**
 * Returns the geometry stored under `key`, building it on first use.
 * Shared parts live as long as the app: never change or dispose them.
 */
export function sharedGeometry<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  return fromCache(geometries, key, make);
}

/**
 * Returns the material stored under `key`, building it on first use. Everything that
 * changes the look belongs into the key; whoever animates a material needs an own one.
 */
export function sharedMaterial<T extends THREE.Material>(key: string, make: () => T): T {
  return fromCache(materials, key, make);
}

/**
 * Frees the geometries and materials below `root` that are not shared.
 * Textures stay: a material never owns its textures, so whoever creates one disposes it.
 */
export function disposeOwned(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object instanceof THREE.InstancedMesh) object.dispose();
    const { geometry, material } = object as Partial<THREE.Mesh>;
    // three.js uses one hidden geometry for all sprites of the app
    const isSprite = object instanceof THREE.Sprite;
    if (geometry && !isSprite && !shared.has(geometry)) geometry.dispose();
    for (const m of Array.isArray(material) ? material : [material]) {
      if (m && !shared.has(m)) m.dispose();
    }
  });
}

/** Fuses rigid parts into one geometry, so they cost a single draw call. Uses up the given geometries. */
export function mergeParts(parts: MeshPart[]): THREE.BufferGeometry {
  const placed = parts.map(placePart);
  const merged = mergeGeometries(placed);
  placed.forEach((geometry) => geometry.dispose());
  return merged;
}

function placePart(part: MeshPart): THREE.BufferGeometry {
  const { geometry, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1], color } = part;
  geometry.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
      new THREE.Vector3(...scale)
    )
  );
  if (color !== undefined) {
    const { r, g, b } = new THREE.Color(color);
    const count = geometry.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  return geometry;
}

function fromCache<B extends THREE.BufferGeometry | THREE.Material, T extends B>(
  cache: Map<string, B>,
  key: string,
  make: () => T
): T {
  let part = cache.get(key) as T | undefined;
  if (!part) {
    part = make();
    cache.set(key, part);
    shared.add(part);
  }
  return part;
}
