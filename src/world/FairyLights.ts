import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HERO_TREE_POSITION } from './HeroTree';
import { LANTERN_POSITIONS } from './Props';

interface Swag {
  curve: THREE.QuadraticBezierCurve3;
  bulbs: number;
}

const PALETTE = [0xff3355, 0xffc22e, 0x2ee6a6, 0x3aa8ff, 0xff6ad5].map((c) => new THREE.Color(c));
/** One calm wave takes this long to pass a bulb. */
const WAVE_SECONDS = 3.2;
const WAVE_BULBS = 9;

/** A cable end on the slope of the tree, on the side facing the lantern. */
function onTree(lantern: THREE.Vector3, height: number, radius: number): THREE.Vector3 {
  const point = lantern.clone().sub(HERO_TREE_POSITION).setY(0).setLength(radius);
  return point.add(HERO_TREE_POSITION).setY(height);
}

function swag(from: THREE.Vector3, to: THREE.Vector3, sag: number, bulbs: number): Swag {
  // The curve passes halfway between its ends and the control point, hence twice the sag
  const control = from.clone().lerp(to, 0.5);
  control.y -= sag * 2;
  return { curve: new THREE.QuadraticBezierCurve3(from, control, to), bulbs };
}

function lanternTop(index: number): THREE.Vector3 {
  return LANTERN_POSITIONS[index].clone().setY(2.33);
}

/** Three arcs between the front lanterns and the tree, high enough to keep the view on play free. */
export const FAIRY_LIGHT_SWAGS: readonly Swag[] = [
  swag(lanternTop(0), onTree(LANTERN_POSITIONS[0], 3.5, 0.95), 0.35, 14),
  swag(lanternTop(1), onTree(LANTERN_POSITIONS[1], 3.5, 0.95), 0.4, 22),
  swag(lanternTop(1), onTree(LANTERN_POSITIONS[1], 5.0, 0.32), 0.4, 24),
];

/** Colourful bulbs as one instanced mesh; the cables belong to the static decoration. */
export class FairyLights {
  public readonly mesh: THREE.InstancedMesh;

  private readonly baseColors: Float32Array;
  private readonly colors: THREE.InstancedBufferAttribute;

  constructor() {
    const count = FAIRY_LIGHT_SWAGS.reduce((sum, s) => sum + s.bulbs, 0);
    this.mesh = new THREE.InstancedMesh(
      FairyLights.buildBulbGeometry(),
      new THREE.MeshBasicMaterial({ vertexColors: true }),
      count
    );
    this.mesh.name = 'FairyLights';
    this.baseColors = new Float32Array(count * 3);
    this.colors = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.colors.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = this.colors;

    const point = new THREE.Vector3();
    const matrix = new THREE.Matrix4();
    let index = 0;
    for (const { curve, bulbs } of FAIRY_LIGHT_SWAGS) {
      for (let i = 0; i < bulbs; i++) {
        curve.getPointAt((i + 0.5) / bulbs, point);
        this.mesh.setMatrixAt(index, matrix.makeTranslation(point));
        PALETTE[index % PALETTE.length].toArray(this.baseColors, index * 3);
        index++;
      }
    }
    this.update(0);
  }

  public update(elapsed: number): void {
    const colors = this.colors.array;
    for (let i = 0; i < this.mesh.count; i++) {
      const phase = (elapsed / WAVE_SECONDS - i / WAVE_BULBS) * Math.PI * 2;
      const brightness = 0.95 + Math.sin(phase) * 0.55;
      colors[i * 3] = this.baseColors[i * 3] * brightness;
      colors[i * 3 + 1] = this.baseColors[i * 3 + 1] * brightness;
      colors[i * 3 + 2] = this.baseColors[i * 3 + 2] * brightness;
    }
    this.colors.needsUpdate = true;
  }

  /** A hanging drop with a dark socket; its origin sits on the cable. */
  private static buildBulbGeometry(): THREE.BufferGeometry {
    const socket = new THREE.CylinderGeometry(0.02, 0.024, 0.05, 6).translate(0, -0.02, 0);
    const bulb = new THREE.SphereGeometry(0.048, 8, 6).scale(1, 1.35, 1).translate(0, -0.1, 0);
    return mergeGeometries([tinted(socket, 0.12), tinted(bulb, 1)]);
  }
}

function tinted(geometry: THREE.BufferGeometry, brightness: number): THREE.BufferGeometry {
  const colors = new Float32Array(geometry.attributes.position.count * 3).fill(brightness);
  return geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
