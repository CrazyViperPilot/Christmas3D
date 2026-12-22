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
    new THREE.Vector3(-1.4, 0, -6.5),
    new THREE.Vector3(-2.7, 0, -5.9),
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

function addParcels(root: THREE.Group): void {
  // Angle around the trunk (0 = towards the player), distance, size, turn, paper, ribbon
  const parcels = [
    { angle: -0.75, dist: 1.25, w: 0.46, h: 0.34, turn: 0.4, paper: 0xe63956, ribbon: 0xffd166 },
    { angle: -0.28, dist: 1.5, w: 0.32, h: 0.3, turn: -0.3, paper: 0x2ec4b6, ribbon: 0xffffff },
    { angle: 0.1, dist: 1.15, w: 0.5, h: 0.44, turn: 0.15, paper: 0x7b4fd6, ribbon: 0xffb3d9 },
    { angle: 0.42, dist: 1.5, w: 0.36, h: 0.24, turn: 0.7, paper: 0xffc23d, ribbon: 0xd62850 },
    { angle: 0.85, dist: 1.3, w: 0.42, h: 0.38, turn: -0.2, paper: 0x3a8dff, ribbon: 0xfff1c2 },
    { angle: 1.3, dist: 1.45, w: 0.3, h: 0.28, turn: 0.5, paper: 0xff7eb6, ribbon: 0xffffff },
  ];

  for (const p of parcels) {
    const parcel = new THREE.Group();
    parcel.position
      .set(Math.sin(p.angle) * p.dist, 0, Math.cos(p.angle) * p.dist)
      .add(HERO_TREE_POSITION);
    parcel.rotation.y = p.turn;

    part(parcel, new THREE.BoxGeometry(p.w, p.h, p.w), p.paper).position.y = p.h / 2;
    const band = p.w * 0.17;
    part(parcel, new THREE.BoxGeometry(p.w + 0.015, p.h + 0.012, band), p.ribbon).position.y = p.h / 2;
    part(parcel, new THREE.BoxGeometry(band, p.h + 0.012, p.w + 0.015), p.ribbon).position.y = p.h / 2;
    for (const side of [-1, 1]) {
      const loop = part(parcel, new THREE.TorusGeometry(p.w * 0.13, p.w * 0.045, 6, 12), p.ribbon);
      loop.position.set(side * p.w * 0.13, p.h + p.w * 0.1, 0);
      loop.rotation.z = side * -0.5;
      loop.scale.y = 0.75;
    }
    root.add(parcel);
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
