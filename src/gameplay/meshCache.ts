import * as THREE from 'three';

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

/** Frees the GPU memory of everything below `root` that is not shared. */
export function disposeOwned(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object instanceof THREE.InstancedMesh) object.dispose();
    const { geometry, material } = object as Partial<THREE.Mesh>;
    if (geometry && !shared.has(geometry)) geometry.dispose();
    for (const m of Array.isArray(material) ? material : [material]) {
      if (m && !shared.has(m)) m.dispose();
    }
  });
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
