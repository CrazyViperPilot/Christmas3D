import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface SnowmanConfig {
  pos: THREE.Vector3;
  rotY: number;
  scarfColor: number;
  hatColor: number;
}

/**
 * The friendly snowmen of the clearing. They sway individually, so they cannot be baked into one
 * mesh; instead each kind of part (snow, coal, scarf, ...) is drawn once for all snowmen.
 */
export class Snowmen {
  public readonly group: THREE.Group;

  private readonly configs: readonly SnowmanConfig[];
  /** One transform per snowman, shared by all part meshes. */
  private readonly transforms: THREE.InstancedBufferAttribute;
  private readonly dummy = new THREE.Object3D();

  constructor(configs: readonly SnowmanConfig[]) {
    this.configs = configs;
    this.group = new THREE.Group();
    this.group.name = 'Snowmen';
    this.transforms = new THREE.InstancedBufferAttribute(new Float32Array(configs.length * 16), 16);
    this.transforms.setUsage(THREE.DynamicDrawUsage);
    this.update(0);

    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.85 });
    const coalMat = new THREE.MeshStandardMaterial({ color: 0x1d2330, roughness: 0.7 });
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xff7b00, roughness: 0.5 });
    const scarfMat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
    const hatMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });

    const bottom = this.addPart(snowMat, [
      new THREE.SphereGeometry(0.68, 14, 12).translate(0, 0.58, 0),
    ]);
    bottom.castShadow = true;
    bottom.receiveShadow = true;

    const upperBody = this.addPart(snowMat, [
      new THREE.SphereGeometry(0.48, 14, 12).translate(0, 1.48, 0),
      new THREE.SphereGeometry(0.34, 14, 12).translate(0, 2.15, 0),
    ]);
    upperBody.castShadow = true;

    // Carrot nose
    this.addPart(carrotMat, [
      new THREE.ConeGeometry(0.06, 0.34, 8).rotateX(Math.PI / 2).translate(0, 2.14, 0.42),
    ]);

    // Coal eyes & buttons
    this.addPart(coalMat, [
      ...[-0.11, 0.11].map((x) => new THREE.SphereGeometry(0.04, 8, 8).translate(x, 2.24, 0.3)),
      ...[1.34, 1.52, 1.68].map((y) => new THREE.SphereGeometry(0.045, 8, 8).translate(0, y, 0.46)),
    ]);

    // Cozy scarf
    const scarf = this.addPart(scarfMat, [
      new THREE.TorusGeometry(0.31, 0.075, 8, 16).rotateX(Math.PI / 2).translate(0, 1.86, 0),
      new THREE.BoxGeometry(0.14, 0.42, 0.06).rotateZ(-0.22).translate(0.24, 1.66, 0.25),
    ]);

    // Cute winter hat
    const hat = this.addPart(hatMat, [
      new THREE.CylinderGeometry(0.42, 0.42, 0.07, 14).translate(0, 2.43, 0),
      new THREE.CylinderGeometry(0.26, 0.29, 0.38, 14).translate(0, 2.64, 0),
    ]);

    const color = new THREE.Color();
    configs.forEach((cfg, i) => {
      scarf.setColorAt(i, color.set(cfg.scarfColor));
      hat.setColorAt(i, color.set(cfg.hatColor));
    });
  }

  /** Subtle cheerful sway. */
  public update(elapsed: number): void {
    for (let i = 0; i < this.configs.length; i++) {
      const cfg = this.configs[i];
      this.dummy.position.copy(cfg.pos);
      this.dummy.rotation.set(0, cfg.rotY, Math.sin(elapsed * 1.3 + i * 2.1) * 0.025);
      this.dummy.updateMatrix();
      this.dummy.matrix.toArray(this.transforms.array, i * 16);
    }
    this.transforms.needsUpdate = true;
  }

  private addPart(
    material: THREE.MeshStandardMaterial,
    geometries: THREE.BufferGeometry[]
  ): THREE.InstancedMesh {
    const part = new THREE.InstancedMesh(mergeGeometries(geometries), material, this.configs.length);
    part.instanceMatrix = this.transforms;
    this.group.add(part);
    return part;
  }
}
