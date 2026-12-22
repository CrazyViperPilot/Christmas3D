import * as THREE from 'three';
import { mergeParts, sharedGeometry, sharedMaterial, type MeshPart } from './meshCache';

export type GoblinMood = 'cheeky' | 'surprised' | 'dizzy' | 'laughing';
/** What the face shows: a mood, or the short moment with closed eyes in between. */
export type GoblinExpression = GoblinMood | 'blink';

const WHITE = 0xffffff;
const INK = 0x1b2440;
const BROW = 0x3d5a8a;
const MOUTH = 0x7d2146;
const TONGUE = 0xff7d9c;
const SKIN_SHADE = 0x86cfe8;
const STAR = 0xffd84d;

const SIDES = [-1, 1];
const EYE_X = 0.092;
const EYE_Y = 0.045;
const EYE_Z = 0.186;

/** Builds everything a face can show, so that no mood has to be built in the middle of the game. */
export function prepareFaces(): void {
  for (const expression of Object.keys(FACES) as GoblinExpression[]) {
    faceGeometry(expression);
    if (expression !== 'blink') pupilGeometry(expression);
  }
  dizzyStarsGeometry();
}

/** Whites of the eyes, brows and mouth in one mesh; the origin is the middle of the head. */
export function faceGeometry(expression: GoblinExpression): THREE.BufferGeometry {
  return sharedGeometry(`goblin-face-${expression}`, () => mergeParts(FACES[expression]()));
}

/** Pupils in one mesh, placed on the eyeballs; the origin is the middle of the head. */
export function pupilGeometry(mood: GoblinMood): THREE.BufferGeometry {
  if (mood === 'dizzy') {
    return sharedGeometry('goblin-pupils-dizzy', () => mergeParts(SIDES.map(spiral)));
  }
  if (mood === 'surprised') {
    return sharedGeometry('goblin-pupils-small', () =>
      mergeParts(SIDES.flatMap((side) => roundPupil(side, 0.023, 0.081)))
    );
  }
  return sharedGeometry('goblin-pupils', () =>
    mergeParts(SIDES.flatMap((side) => roundPupil(side, 0.037, 0.064)))
  );
}

/** Ring of little stars that circles above a dizzy head; the origin is the middle of the ring. */
export function dizzyStarsGeometry(): THREE.BufferGeometry {
  return sharedGeometry('goblin-dizzy-stars', () => {
    const count = 5;
    return mergeParts(
      Array.from({ length: count }, (_, i): MeshPart => {
        const angle = (i / count) * Math.PI * 2;
        return {
          geometry: starGeometry(0.062, 0.028, 0.018),
          position: [Math.sin(angle) * 0.34, i % 2 === 0 ? 0.02 : -0.02, Math.cos(angle) * 0.34],
          rotation: [0, angle, 0],
          color: STAR,
        };
      })
    );
  });
}

/** Unlit, so that the faces stay readable in the dark. */
export function faceMaterial(): THREE.Material {
  return sharedMaterial('goblin-face', () => new THREE.MeshBasicMaterial({ vertexColors: true }));
}

/** Five-pointed star in the xy plane, centered. */
export function starGeometry(outer: number, inner: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / 5;
    const [x, y] = [Math.sin(angle) * radius, Math.cos(angle) * radius];
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  return withIndex(
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2)
  );
}

const FACES: Record<GoblinExpression, () => MeshPart[]> = {
  // One brow up, crooked grin, tip of the tongue out
  cheeky: () => [
    ...SIDES.map((side) => eyeWhite(side, 0.07)),
    brow(-1, 0.122, 0.3),
    brow(1, 0.142, 0.18),
    ...crookedGrin(),
  ],
  blink: () => [
    ...SIDES.map((side) => lidLine(side, 'down')),
    brow(-1, 0.105, 0.3),
    brow(1, 0.122, 0.18),
    ...crookedGrin(),
  ],
  // Huge eyes, brows on the hat, small round mouth
  surprised: () => [
    ...SIDES.map((side) => eyeWhite(side, 0.086)),
    brow(-1, 0.185, 0.35),
    brow(1, 0.185, -0.35),
    { geometry: disc(0.036, 0.046), position: [0, -0.116, 0.214], rotation: [0.3, 0, 0], color: MOUTH },
  ],
  // Spirals in the eyes, wavy mouth, tongue hanging out
  dizzy: () => [
    ...SIDES.map((side) => eyeWhite(side, 0.08)),
    brow(-1, 0.15, 0.5),
    brow(1, 0.15, -0.5),
    { geometry: wavyLine(), position: [0, -0.108, 0.22], color: MOUTH },
    { geometry: disc(0.026, 0.038), position: [0.035, -0.142, 0.212], rotation: [0.3, 0, -0.1], color: TONGUE },
  ],
  // Eyes squeezed shut and a big open mouth
  laughing: () => [
    ...SIDES.map((side) => lidLine(side, 'up')),
    brow(-1, 0.13, 0.15),
    brow(1, 0.13, -0.15),
    { geometry: halfDisc(0.088), position: [0, -0.07, 0.222], rotation: [0.3, 0, 0], color: MOUTH },
    { geometry: disc(0.045, 0.028), position: [0, -0.126, 0.215], rotation: [0.3, 0, 0], color: TONGUE },
    {
      geometry: withIndex(new THREE.BoxGeometry(0.118, 0.018, 0.01)),
      position: [0, -0.08, 0.228],
      rotation: [0.3, 0, 0],
      color: WHITE,
    },
  ],
};

function eyeWhite(side: number, radius: number): MeshPart {
  return {
    geometry: new THREE.SphereGeometry(radius, 12, 10),
    position: [side * EYE_X, EYE_Y, EYE_Z],
    color: WHITE,
  };
}

function lidLine(side: number, bow: 'up' | 'down'): MeshPart {
  return {
    geometry: arc(0.05, 0.0115, Math.PI * 0.8),
    position: [side * EYE_X, EYE_Y + (bow === 'up' ? -0.02 : 0.02), 0.226],
    rotation: [0, side * 0.35, bow === 'up' ? 0 : Math.PI],
    color: INK,
  };
}

/** `tilt` lifts the outer (negative x) or inner end, as for a rotation around z. */
function brow(side: number, y: number, tilt: number): MeshPart {
  return {
    geometry: new THREE.SphereGeometry(1, 8, 6),
    scale: [0.055, 0.015, 0.016],
    position: [side * 0.096, y, 0.262],
    rotation: [0, side * 0.3, tilt],
    color: BROW,
  };
}

function crookedGrin(): MeshPart[] {
  return [
    { geometry: arc(0.075, 0.011, Math.PI * 0.75), position: [0.012, -0.055, 0.228], rotation: [0.2, 0, Math.PI + 0.3], color: MOUTH },
    { geometry: disc(0.024, 0.032), position: [0.042, -0.135, 0.216], rotation: [0.3, 0, 0.25], color: TONGUE },
    // Dimple at the raised corner of the mouth
    { geometry: new THREE.SphereGeometry(0.013, 6, 6), position: [0.093, -0.062, 0.205], color: SKIN_SHADE },
  ];
}

function roundPupil(side: number, radius: number, z: number): MeshPart[] {
  return [
    {
      geometry: new THREE.SphereGeometry(radius, 10, 8),
      scale: [1, 1.1, 0.4],
      position: [side * EYE_X, EYE_Y, EYE_Z + z],
      color: INK,
    },
    // Sparkle: makes the look friendly
    {
      geometry: new THREE.SphereGeometry(radius * 0.34, 6, 6),
      position: [side * EYE_X + radius * 0.35, EYE_Y + radius * 0.4, EYE_Z + z + radius * 0.3],
      color: WHITE,
    },
  ];
}

function spiral(side: number): MeshPart {
  const points = Array.from({ length: 26 }, (_, i) => {
    const angle = (i / 25) * Math.PI * 4;
    const radius = 0.005 + (i / 25) * 0.048;
    return new THREE.Vector3(Math.cos(angle) * radius * side, Math.sin(angle) * radius, 0);
  });
  return {
    geometry: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, 0.0075, 5),
    position: [side * EYE_X, EYE_Y, EYE_Z + 0.078],
    color: INK,
  };
}

function wavyLine(): THREE.BufferGeometry {
  const points = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12 - 0.5;
    return new THREE.Vector3(t * 0.15, Math.sin(t * Math.PI * 4) * 0.013, -Math.abs(t) * 0.02);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.01, 5);
}

/** Arch around the y axis: open at the bottom, like an upturned U. */
function arc(radius: number, tube: number, angle: number): THREE.BufferGeometry {
  return new THREE.TorusGeometry(radius, tube, 6, 14, angle).rotateZ((Math.PI - angle) / 2);
}

function disc(radiusX: number, radiusY: number): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, 12, 8).scale(radiusX, radiusY, 0.012);
}

/** Lower half of a disc with a flat top, slightly raised. */
function halfDisc(radius: number): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(
    radius,
    radius,
    0.014
  );
}

/** mergeGeometries needs an index in all parts or in none; extruded shapes come without. */
function withIndex(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geometry.index) return geometry;
  const count = geometry.attributes.position.count;
  return geometry.setIndex(Array.from({ length: count }, (_, i) => i));
}
