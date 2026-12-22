import * as THREE from 'three';
import { FAIRY_LIGHT_SWAGS } from './FairyLights';
import { HERO_TREE_POSITION } from './HeroTree';
import { mergeStaticMeshes } from './mergeStatic';

const materials = new Map<number, THREE.MeshStandardMaterial>();

/** All decoration shares one kind of surface, so it can be baked into a single mesh. */
function matte(color: number): THREE.MeshStandardMaterial {
  let material = materials.get(color);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    materials.set(color, material);
  }
  return material;
}

function part(parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, matte(color));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Goblin tracks lead from the middle igloo to the parcels: a small story about the thieves. */
function addFootprints(root: THREE.Group): void {
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.35, 0, -10.3),
    new THREE.Vector3(0.45, 0, -9.0),
    new THREE.Vector3(-0.5, 0, -7.7),
    new THREE.Vector3(-1.6, 0, -6.7),
    new THREE.Vector3(-2.8, 0, -6.6),
  ]);
  const steps = 18;
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();

  for (let i = 0; i < steps; i++) {
    path.getPointAt(i / (steps - 1), point);
    path.getTangentAt(i / (steps - 1), tangent);
    const side = i % 2 === 0 ? 1 : -1;

    const print = new THREE.Group();
    print.position.set(point.x - tangent.z * side * 0.15, 0.012, point.z + tangent.x * side * 0.15);
    print.rotation.y = Math.atan2(tangent.x, tangent.z) + side * -0.15;
    const sole = part(print, new THREE.CircleGeometry(0.1, 12).rotateX(-Math.PI / 2), 0x8fa9cf);
    sole.scale.z = 1.35;
    sole.position.z = 0.09;
    const heel = part(print, new THREE.CircleGeometry(0.075, 10).rotateX(-Math.PI / 2), 0x8fa9cf);
    heel.position.z = -0.13;
    root.add(print);
  }
}

interface Parcel {
  /** Angle around the trunk; 0 points to +z, about 0.4 towards the player. */
  angle: number;
  dist: number;
  /** Height of the parcel it lies on. */
  lift?: number;
  width: number;
  height: number;
  depth: number;
  turn: number;
  paper: number;
  pattern: number;
  look: 'striped' | 'dotted' | 'round';
}

/**
 * Flat parcels in muted, patterned paper, without ribbon or bow: the bright ones with a ribbon
 * are the gifts the player collects, and nobody should try to lasso the decoration. They huddle
 * around the trunk so that few goblins run through them.
 */
const PARCELS: readonly Parcel[] = [
  { angle: 0.4, dist: 0.6, width: 0.62, height: 0.2, depth: 0.34, turn: 0.35, paper: 0x7d9480, pattern: 0xe9e2cf, look: 'striped' },
  { angle: 0.4, dist: 0.6, lift: 0.2, width: 0.42, height: 0.13, depth: 0.26, turn: 0.6, paper: 0xa9747a, pattern: 0xf0dfd6, look: 'dotted' },
  { angle: -0.75, dist: 0.66, width: 0.4, height: 0.22, depth: 0.4, turn: 0, paper: 0xb59a72, pattern: 0xefe5cf, look: 'round' },
  { angle: 1.45, dist: 0.72, width: 0.44, height: 0.17, depth: 0.34, turn: 0.3, paper: 0x64789a, pattern: 0xdfe6ee, look: 'dotted' },
  { angle: 1.45, dist: 0.72, lift: 0.17, width: 0.3, height: 0.12, depth: 0.24, turn: -0.1, paper: 0xc2ab85, pattern: 0x8a5a4f, look: 'striped' },
  { angle: -1.65, dist: 0.74, width: 0.4, height: 0.16, depth: 0.34, turn: 0.1, paper: 0x86708f, pattern: 0xe6dce8, look: 'striped' },
];

function addParcels(root: THREE.Group): void {
  for (const p of PARCELS) {
    const parcel = new THREE.Group();
    parcel.position
      .set(Math.sin(p.angle) * p.dist, p.lift ?? 0, Math.cos(p.angle) * p.dist)
      .add(HERO_TREE_POSITION);
    parcel.rotation.y = p.turn;
    if (p.look === 'round') addHatBox(parcel, p);
    else addFlatBox(parcel, p);
    root.add(parcel);
  }
}

function addHatBox(parcel: THREE.Group, p: Parcel): void {
  const radius = p.width / 2;
  part(parcel, new THREE.CylinderGeometry(radius, radius, p.height, 18), p.paper).position.y = p.height / 2;
  const lid = new THREE.CylinderGeometry(radius * 1.07, radius * 1.07, p.height * 0.3, 18);
  part(parcel, lid, p.pattern).position.y = p.height * 0.9;
}

function addFlatBox(parcel: THREE.Group, p: Parcel): void {
  part(parcel, new THREE.BoxGeometry(p.width, p.height, p.depth), p.paper).position.y = p.height / 2;

  if (p.look === 'striped') {
    const stripes = 5;
    for (let i = 0; i < stripes; i++) {
      const stripe = new THREE.BoxGeometry(p.width * 0.07, p.height + 0.006, p.depth + 0.006);
      part(parcel, stripe, p.pattern).position.set(
        ((i + 0.5) / stripes - 0.5) * p.width,
        p.height / 2,
        0
      );
    }
    return;
  }

  const columns = 4;
  for (let i = 0; i < columns; i++) {
    const x = ((i + 0.5) / columns - 0.5) * p.width;
    const y = p.height * (i % 2 === 0 ? 0.35 : 0.68);
    const front = part(parcel, new THREE.CircleGeometry(p.height * 0.15, 10), p.pattern);
    front.position.set(x, y, p.depth / 2 + 0.004);
    const top = part(parcel, new THREE.CircleGeometry(p.height * 0.15, 10).rotateX(-Math.PI / 2), p.pattern);
    top.position.set(x, p.height + 0.004, p.depth * (i % 2 === 0 ? 0.25 : -0.2));
  }
}

function addSmallFirs(root: THREE.Group): void {
  // Beside the play area: they must hide neither the goblins' lanes nor the sleigh
  const firs = [
    { x: -2.75, z: -2.6, scale: 0.7 },
    { x: 5.2, z: -2.7, scale: 1.05 },
  ];

  for (const f of firs) {
    const fir = new THREE.Group();
    fir.position.set(f.x, 0, f.z);
    fir.scale.setScalar(f.scale);
    part(fir, new THREE.CylinderGeometry(0.06, 0.08, 0.2, 8), 0x5c361d).position.y = 0.1;
    part(fir, new THREE.ConeGeometry(0.42, 0.5, 10), 0x1a5c44).position.y = 0.42;
    part(fir, new THREE.ConeGeometry(0.33, 0.45, 10), 0x20704f).position.y = 0.7;
    part(fir, new THREE.ConeGeometry(0.24, 0.42, 10), 0x1a5c44).position.y = 0.96;
    part(fir, new THREE.ConeGeometry(0.16, 0.27, 10), 0xf4f9ff).position.y = 1.06;
    root.add(fir);
  }
}

function addCables(root: THREE.Group): void {
  for (const { curve } of FAIRY_LIGHT_SWAGS) {
    part(root, new THREE.TubeGeometry(curve, 20, 0.009, 4), 0x16352c);
  }
}

/** Parcels, footprints, small firs and the cables of the fairy lights, baked into one mesh. */
export function buildForegroundDecor(): THREE.Group {
  const source = new THREE.Group();
  addFootprints(source);
  addParcels(source);
  addSmallFirs(source);
  addCables(source);

  const decor = new THREE.Group();
  decor.name = 'ForegroundDecor';
  decor.add(...mergeStaticMeshes(source));
  return decor;
}
