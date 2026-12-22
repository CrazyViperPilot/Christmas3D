import * as THREE from 'three';
import { buildGiftMesh, GiftVisualPalette } from './Gift';
import type { GoblinKind } from './goblinPaths';
import { mergeParts, sharedGeometry, sharedMaterial, type MeshPart } from './meshCache';

const HAT_COLORS = [0xe63946, 0x9b5de5, 0xff5ca8, 0x2a9d8f, 0xf77f00];
const TUNIC_COLORS = [0x2ec4b6, 0x38b6ff, 0x5c7cfa, 0x4cc9f0];
const GOLD_HAT = 0xffcf40;
const GOLD_TUNIC = 0x2ec4b6;

const SKIN = 0xbef0ff;
const CHEEK = 0xff8fab;
const FLUFF = 0xf8fbff;

const HEAD_Y = 0.88;
const EYE_Y = HEAD_Y + 0.04;
const SIDES = [-1, 1];

/** The parts of a goblin that move on their own; everything else is merged. */
export interface GoblinVisual {
  hatTipGroup: THREE.Group;
  carriedGiftGroup: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  /** Both eyes and both pupils, each pair in one mesh whose origin is at eye height. */
  eyes: THREE.Mesh;
  pupils: THREE.Mesh;
}

/**
 * Builds the goblin's look below `parent`: feet at y = 0, face towards +z.
 * All goblins share geometries and materials; colors are part of the material key.
 */
export function buildGoblinVisual(
  parent: THREE.Object3D,
  kind: GoblinKind,
  isGolden: boolean,
  giftPalette: GiftVisualPalette
): GoblinVisual {
  const hatColor = isGolden ? GOLD_HAT : pick(HAT_COLORS);
  const tunicColor = isGolden ? GOLD_TUNIC : pick(TUNIC_COLORS);
  const baseLift = kind === 'sledder' ? 0.09 : 0;

  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  if (kind === 'sledder') {
    add(sharedGeometry('goblin-tray', buildTray), trayMaterial(), 0, 0, 0).castShadow = true;
  }

  const foot = sharedGeometry('goblin-foot', () =>
    new THREE.SphereGeometry(0.11, 8, 8).scale(0.9, 0.7, 1.35)
  );
  const leftFoot = add(foot, bootMaterial(), -0.14, baseLift + 0.09, 0.04);
  const rightFoot = add(foot, bootMaterial(), 0.14, baseLift + 0.09, 0.04);

  const tunic = sharedGeometry('goblin-tunic', buildTunic);
  add(tunic, tunicMaterial(tunicColor, isGolden), 0, baseLift, 0).castShadow = true;
  const softParts = sharedGeometry('goblin-soft-parts', buildSoftParts);
  add(softParts, softMaterial(), 0, baseLift, 0).castShadow = true;

  const eyes = add(
    sharedGeometry('goblin-eyes', () => buildEyePair(0.062, 10, 0.195)),
    sharedMaterial('goblin-eyes', () => new THREE.MeshBasicMaterial({ color: 0xffffff })),
    0,
    baseLift + EYE_Y,
    0
  );
  const pupils = add(
    sharedGeometry('goblin-pupils', () => buildEyePair(0.032, 8, 0.245)),
    sharedMaterial('goblin-pupils', () => new THREE.MeshBasicMaterial({ color: 0x101828 })),
    0,
    baseLift + EYE_Y,
    0
  );

  // Oversized floppy elf hat (tilted back slightly so the overhead gift sits clearly!)
  const hatTipGroup = new THREE.Group();
  hatTipGroup.position.set(0, baseLift + HEAD_Y + 0.18, -0.04);
  hatTipGroup.rotation.x = -0.35;
  parent.add(hatTipGroup);

  const hatCone = new THREE.Mesh(
    sharedGeometry('goblin-hat', () =>
      new THREE.ConeGeometry(0.21, 0.54, 10).rotateX(-0.25).translate(0, 0.25, -0.05)
    ),
    hatMaterial(hatColor, isGolden)
  );
  hatCone.castShadow = true;
  const pomPom = new THREE.Mesh(sharedGeometry('goblin-pompom', buildPomPom), softMaterial());
  hatTipGroup.add(hatCone, pomPom);

  // Stolen Christmas present carried proudly above head!
  const carriedGiftGroup = buildGiftMesh(
    giftPalette.boxColor,
    giftPalette.ribbonColor,
    isGolden ? 0.36 : 0.32,
    isGolden ? 0.5 : 0.1
  );
  carriedGiftGroup.position.set(0, baseLift + 1.24, 0.18);
  parent.add(carriedGiftGroup);

  return { hatTipGroup, carriedGiftGroup, leftFoot, rightFoot, eyes, pupils };
}

function pick(colors: number[]): number {
  return colors[Math.floor(Math.random() * colors.length)];
}

/** Silver baking tray ("Backblech") with a raised front lip. */
function buildTray(): THREE.BufferGeometry {
  return mergeParts([
    { geometry: new THREE.BoxGeometry(0.68, 0.05, 0.96), position: [0, 0.06, 0] },
    {
      geometry: new THREE.BoxGeometry(0.68, 0.14, 0.05),
      position: [0, 0.12, 0.48],
      rotation: [0.35, 0, 0],
    },
  ]);
}

/** Plump winter tunic with raised little arms holding the present overhead. */
function buildTunic(): THREE.BufferGeometry {
  return mergeParts([
    { geometry: new THREE.ConeGeometry(0.32, 0.62, 12), position: [0, 0.42, 0] },
    ...SIDES.map(
      (side): MeshPart => ({
        geometry: new THREE.CylinderGeometry(0.052, 0.058, 0.42, 8),
        position: [side * 0.26, 0.84, 0.12],
        rotation: [-0.22, 0, side * 0.35],
      })
    ),
  ]);
}

/** Head with ears, rosy cheeks and nose, plus all the white fluff. */
function buildSoftParts(): THREE.BufferGeometry {
  const lying: MeshPart['rotation'] = [Math.PI / 2, 0, 0];
  const parts: MeshPart[] = [
    { geometry: new THREE.SphereGeometry(0.24, 12, 10), position: [0, HEAD_Y, 0], color: SKIN },
    {
      geometry: new THREE.SphereGeometry(0.045, 8, 8),
      position: [0, HEAD_Y - 0.015, 0.24],
      color: CHEEK,
    },
    // Hem, collar, hat brim
    {
      geometry: new THREE.TorusGeometry(0.3, 0.05, 7, 14),
      position: [0, 0.14, 0],
      rotation: lying,
      color: FLUFF,
    },
    {
      geometry: new THREE.TorusGeometry(0.18, 0.048, 7, 14),
      position: [0, 0.67, 0],
      rotation: lying,
      color: FLUFF,
    },
    {
      geometry: new THREE.TorusGeometry(0.22, 0.052, 8, 14),
      position: [0, HEAD_Y + 0.16, -0.02],
      rotation: lying,
      color: FLUFF,
    },
  ];
  for (const side of SIDES) {
    parts.push(
      {
        geometry: new THREE.ConeGeometry(0.06, 0.18, 6),
        position: [side * 0.25, HEAD_Y + 0.02, -0.02],
        rotation: [0, 0, -side * 1.25],
        color: SKIN,
      },
      {
        geometry: new THREE.SphereGeometry(0.042, 8, 6),
        position: [side * 0.145, HEAD_Y - 0.045, 0.18],
        color: CHEEK,
      },
      {
        geometry: new THREE.SphereGeometry(0.062, 8, 8),
        position: [side * 0.21, 1.05, 0.18],
        color: FLUFF,
      }
    );
  }
  return mergeParts(parts);
}

function buildPomPom(): THREE.BufferGeometry {
  return mergeParts([
    { geometry: new THREE.SphereGeometry(0.085, 8, 8), position: [0, 0.51, -0.18], color: FLUFF },
  ]);
}

function buildEyePair(radius: number, segments: number, z: number): THREE.BufferGeometry {
  return mergeParts(
    SIDES.map((side) => ({
      geometry: new THREE.SphereGeometry(radius, segments, 8),
      position: [side * 0.088, 0, z],
    }))
  );
}

function softMaterial(): THREE.Material {
  return sharedMaterial(
    'goblin-soft-parts',
    () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })
  );
}

function bootMaterial(): THREE.Material {
  return sharedMaterial(
    'goblin-boots',
    () => new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.85 })
  );
}

function trayMaterial(): THREE.Material {
  return sharedMaterial(
    'goblin-tray',
    () => new THREE.MeshStandardMaterial({ color: 0xd0dce8, roughness: 0.25, metalness: 0.78 })
  );
}

function tunicMaterial(color: number, isGolden: boolean): THREE.Material {
  return sharedMaterial(
    `goblin-tunic-${color}-${isGolden}`,
    () =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.65,
        emissive: isGolden ? 0x3b2d00 : 0x061f33,
        emissiveIntensity: isGolden ? 0.35 : 0.2,
      })
  );
}

function hatMaterial(color: number, isGolden: boolean): THREE.Material {
  return sharedMaterial(
    `goblin-hat-${color}-${isGolden}`,
    () =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.5,
        emissive: isGolden ? 0xffb703 : 0x000000,
        emissiveIntensity: isGolden ? 0.35 : 0,
      })
  );
}
