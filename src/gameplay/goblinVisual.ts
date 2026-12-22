import * as THREE from 'three';
import { buildGiftMesh, GiftVisualPalette } from './Gift';
import { faceGeometry, faceMaterial, pupilGeometry } from './goblinFaceParts';
import type { GoblinKind } from './goblinPaths';
import { mergeParts, sharedGeometry, sharedMaterial, type MeshPart } from './meshCache';

const HAT_COLORS = [0xe63946, 0x9b5de5, 0xff5ca8, 0x2a9d8f, 0xf77f00];
const TUNIC_COLORS = [0x2ec4b6, 0x38b6ff, 0x5c7cfa, 0x4cc9f0];
const GOLD_HAT = 0xffcf40;
const GOLD_TUNIC = 0x2ec4b6;

const SKIN = 0xbef0ff;
const CHEEK = 0xff8fab;
const FLUFF = 0xf8fbff;
const CANDY = [0xffffff, 0xff4d63];
const MITTEN = 0xff4d63;
const BOOT = 0x3b2314;
const STEEL = 0xd0dce8;

/** The head is a bit too big for the body, which makes room for the face. */
const HEAD_SCALE = 1.2;
const HEAD_Y = 0.93;
const SHOULDER = { x: 0.17, y: 0.6, z: 0.02 };
const SIDES = [-1, 1];

/** The parts of a goblin that move on their own; everything else is merged. */
export interface GoblinVisual {
  /** Turns around its own middle; face, pupils and hat are inside. */
  head: THREE.Group;
  face: THREE.Mesh;
  pupils: THREE.Mesh;
  hatTipGroup: THREE.Group;
  carriedGiftGroup: THREE.Group;
  /** Left and right foot; empty for sledders, whose feet stand still on the tray. */
  feet: THREE.Mesh[];
  /** Hangs at the shoulder and holds the gift; let go, it can wave. */
  wavingArm: THREE.Mesh;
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
    root: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  };

  const feet: THREE.Mesh[] = [];
  if (kind === 'sledder') {
    add(parent, sharedGeometry('goblin-tray', buildTray), trayMaterial()).castShadow = true;
  } else {
    const foot = sharedGeometry('goblin-foot', buildFoot);
    for (const side of SIDES) feet.push(add(parent, foot, bootMaterial(), side * 0.14, 0.09, 0.04));
  }

  const tunic = sharedGeometry('goblin-tunic', () =>
    new THREE.ConeGeometry(0.32, 0.62, 12).translate(0, 0.42, 0)
  );
  add(parent, tunic, tunicMaterial(tunicColor, isGolden), 0, baseLift).castShadow = true;
  add(parent, sharedGeometry('goblin-trim', buildTrim), softMaterial(), 0, baseLift).castShadow = true;
  const wavingArm = add(
    parent,
    sharedGeometry('goblin-arm', () => mergeParts(armParts(-1))),
    softMaterial(),
    -SHOULDER.x,
    baseLift + SHOULDER.y,
    SHOULDER.z
  );

  const head = new THREE.Group();
  head.position.y = baseLift + HEAD_Y;
  head.scale.setScalar(HEAD_SCALE);
  parent.add(head);
  add(head, sharedGeometry('goblin-head', buildHead), softMaterial()).castShadow = true;
  const face = add(head, faceGeometry('cheeky'), faceMaterial());
  face.name = 'GoblinFace';
  const pupils = add(head, pupilGeometry('cheeky'), faceMaterial());
  pupils.name = 'GoblinPupils';

  // Oversized floppy elf hat, tilted back so the overhead gift sits clearly
  const hatTipGroup = new THREE.Group();
  hatTipGroup.position.set(0, 0.18, -0.04);
  hatTipGroup.rotation.x = -0.35;
  head.add(hatTipGroup);
  const hat = sharedGeometry('goblin-hat', () =>
    new THREE.ConeGeometry(0.21, 0.54, 10).rotateX(-0.25).translate(0, 0.25, -0.05)
  );
  add(hatTipGroup, hat, hatMaterial(hatColor, isGolden)).castShadow = true;
  add(hatTipGroup, sharedGeometry('goblin-pompom', buildPomPom), softMaterial());

  // Stolen Christmas present carried proudly above head!
  const carriedGiftGroup = buildGiftMesh(
    giftPalette.boxColor,
    giftPalette.ribbonColor,
    isGolden ? 0.36 : 0.32,
    isGolden ? 0.5 : 0.1
  );
  // High and to the back, so it never covers the face
  carriedGiftGroup.position.set(0, baseLift + 1.4, 0.08);
  parent.add(carriedGiftGroup);

  return { head, face, pupils, hatTipGroup, carriedGiftGroup, feet, wavingArm };
}

function pick(colors: number[]): number {
  return colors[Math.floor(Math.random() * colors.length)];
}

function buildFoot(): THREE.BufferGeometry {
  return new THREE.SphereGeometry(0.11, 8, 8).scale(0.9, 0.7, 1.35);
}

/** Silver baking tray ("Backblech") with a raised front lip and the goblin's boots on it. */
function buildTray(): THREE.BufferGeometry {
  return mergeParts([
    { geometry: new THREE.BoxGeometry(0.68, 0.05, 0.96), position: [0, 0.06, 0], color: STEEL },
    {
      geometry: new THREE.BoxGeometry(0.68, 0.14, 0.05),
      position: [0, 0.12, 0.48],
      rotation: [0.35, 0, 0],
      color: STEEL,
    },
    ...SIDES.map(
      (side): MeshPart => ({ geometry: buildFoot(), position: [side * 0.14, 0.18, 0.04], color: BOOT })
    ),
  ]);
}

/** Fluffy hem and collar, and the arm that always holds the gift. */
function buildTrim(): THREE.BufferGeometry {
  const lying: MeshPart['rotation'] = [Math.PI / 2, 0, 0];
  const arm = mergeParts(armParts(1));
  return mergeParts([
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
    { geometry: arm, position: [SHOULDER.x, SHOULDER.y, SHOULDER.z] },
  ]);
}

/** Raised arm in a candy cane sleeve, bent around the big head. The origin is the shoulder. */
function armParts(side: number): MeshPart[] {
  const bend = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.13, 0.08, -0.01),
    new THREE.Vector3(side * 0.17, 0.36, -0.02),
    new THREE.Vector3(side * 0.05, 0.66, 0.03),
  ]);
  const stripes = 9;
  const parts = Array.from({ length: stripes }, (_, i): MeshPart => {
    const points = [0, 0.5, 1].map((t) => bend.getPointAt((i + t) / stripes));
    return {
      geometry: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 2, 0.04, 7),
      color: CANDY[i % 2],
    };
  });
  return [
    ...parts,
    {
      geometry: new THREE.SphereGeometry(0.068, 10, 8),
      position: [side * 0.04, 0.7, 0.04],
      color: MITTEN,
    },
    {
      geometry: new THREE.SphereGeometry(0.03, 8, 6),
      position: [side * 0.01, 0.67, 0.1],
      color: MITTEN,
    },
  ];
}

/** Head with ears, rosy cheeks, nose and the fluffy hat brim. The origin is the middle of the head. */
function buildHead(): THREE.BufferGeometry {
  return mergeParts([
    { geometry: new THREE.SphereGeometry(0.24, 16, 12), color: SKIN },
    { geometry: new THREE.SphereGeometry(0.042, 8, 8), position: [0, -0.02, 0.245], color: CHEEK },
    {
      geometry: new THREE.TorusGeometry(0.205, 0.052, 8, 16),
      position: [0, 0.175, -0.03],
      rotation: [Math.PI / 2 - 0.12, 0, 0],
      color: FLUFF,
    },
    ...SIDES.flatMap((side): MeshPart[] => [
      {
        geometry: new THREE.ConeGeometry(0.06, 0.18, 6),
        position: [side * 0.27, 0.02, -0.02],
        rotation: [0, 0, -side * 1.25],
        color: SKIN,
      },
      {
        geometry: new THREE.SphereGeometry(0.042, 8, 6),
        position: [side * 0.155, -0.05, 0.17],
        color: CHEEK,
      },
    ]),
  ]);
}

function buildPomPom(): THREE.BufferGeometry {
  return mergeParts([
    { geometry: new THREE.SphereGeometry(0.085, 8, 8), position: [0, 0.51, -0.18], color: FLUFF },
  ]);
}

function softMaterial(): THREE.Material {
  return sharedMaterial(
    'goblin-soft-parts',
    // The glow keeps faces friendly in the shade
    () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, emissive: 0x4a606c })
  );
}

function bootMaterial(): THREE.Material {
  return sharedMaterial(
    'goblin-boots',
    () => new THREE.MeshStandardMaterial({ color: BOOT, roughness: 0.85 })
  );
}

function trayMaterial(): THREE.Material {
  return sharedMaterial(
    'goblin-tray',
    () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.4 })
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
