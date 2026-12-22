import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type PlainMaterial = THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
type PlainMesh = THREE.Mesh<THREE.BufferGeometry, PlainMaterial>;

/** Meshes with the same key look the same apart from their colour, so they can share one draw call. */
function surfaceKey(mesh: PlainMesh): string {
  const mat = mesh.material;
  const lit =
    mat instanceof THREE.MeshStandardMaterial
      ? [mat.roughness, mat.metalness, mat.emissive.getHex(), mat.emissiveIntensity]
      : ['unlit'];
  return [
    ...lit,
    mat.transparent,
    mat.opacity,
    mat.side,
    mesh.castShadow,
    mesh.receiveShadow,
  ].join('/');
}

/** Copies the geometry into the space of the merged group, with the material colour in its vertices. */
function bakeGeometry(mesh: PlainMesh): THREE.BufferGeometry {
  const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  geo.deleteAttribute('uv');

  const { r, g, b } = mesh.material.color;
  const colors = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) {
    colors[i] = r;
    colors[i + 1] = g;
    colors[i + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Bakes all meshes below `source` into one mesh per kind of surface. Every separate mesh costs a
 * draw call (two with shadows), and the Quest 3 only has room for a few hundred per frame.
 *
 * Only for parts that never move, with plainly coloured materials (no textures) and indexed
 * geometries. `source` must be a detached group; lights in it are ignored.
 */
export function mergeStaticMeshes(source: THREE.Object3D): THREE.Mesh[] {
  source.updateMatrixWorld(true);

  const buckets = new Map<string, PlainMesh[]>();
  source.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const mesh = object as PlainMesh;
    const key = surfaceKey(mesh);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(mesh);
    else buckets.set(key, [mesh]);
  });

  return [...buckets.values()].map((parts) => {
    const material = parts[0].material.clone();
    material.color.set(0xffffff);
    material.vertexColors = true;

    const merged = new THREE.Mesh(mergeGeometries(parts.map(bakeGeometry)), material);
    merged.castShadow = parts[0].castShadow;
    merged.receiveShadow = parts[0].receiveShadow;
    return merged;
  });
}
