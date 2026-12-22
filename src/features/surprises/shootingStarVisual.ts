import * as THREE from 'three';
import { starGeometry } from '../../gameplay/goblinFaceParts';
import { mergeParts, type MeshPart } from '../../gameplay/meshCache';

const GOLD = 0xffdc55;
const INK = 0x6b3a12;
const CHEEK = 0xff9a76;
const TAIL_LENGTH = 2.6;
const TAIL_WIDTH = 0.62;
/** Bands of the tail from top to bottom. */
const TAIL_COLORS = [0xff5fa8, 0xffb13d, 0x5fe08a, 0x3fb4ff];

/** A smiling golden star; child 0 is the tail (towards -x), child 1 the star itself. */
export function buildShootingStar(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ShootingStar';
  const tail = new THREE.Mesh(
    buildTail(),
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    })
  );
  tail.position.z = -0.1;
  const star = new THREE.Mesh(
    mergeParts(starParts()),
    new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })
  );
  group.add(tail, star);
  return group;
}

function starParts(): MeshPart[] {
  const front = 0.09;
  return [
    { geometry: starGeometry(0.55, 0.3, 0.14), color: GOLD },
    ...[-1, 1].flatMap((side): MeshPart[] => [
      {
        geometry: new THREE.SphereGeometry(0.042, 10, 8),
        scale: [1, 1.35, 0.4],
        position: [side * 0.1, 0.05, front],
        color: INK,
      },
      {
        geometry: new THREE.SphereGeometry(0.045, 8, 6),
        scale: [1, 0.7, 0.3],
        position: [side * 0.19, -0.05, front],
        color: CHEEK,
      },
    ]),
    {
      geometry: new THREE.TorusGeometry(0.075, 0.016, 6, 14, Math.PI).rotateZ(Math.PI),
      position: [0, -0.04, front],
      color: INK,
    },
  ];
}

/** Rainbow that narrows and fades to the back; black is invisible with additive blending. */
function buildTail(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  const edge = (band: number): number => TAIL_WIDTH * (0.5 - band / TAIL_COLORS.length);
  TAIL_COLORS.forEach((hex, i) => {
    const { r, g, b } = color.setHex(hex);
    const [top, bottom] = [edge(i), edge(i + 1)];
    const back = [-TAIL_LENGTH, ((top + bottom) / 2) * 0.35, 0];
    positions.push(0, top, 0, 0, bottom, 0, ...back);
    colors.push(r, g, b, r, g, b, 0, 0, 0);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}
