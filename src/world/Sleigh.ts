import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORLD_CONFIG } from '../core/Config';

/** Presents in the cargo bay before the storage has to grow. */
const CARGO_START_CAPACITY = 96;

interface SleighPlace {
  sleighPosition: THREE.Vector3;
  sleighScale: number;
}

/**
 * Santa's festive sleigh positioned next to the player.
 * Provides a visible gift cargo bay and drop-zone helpers for Paket 4+.
 */
export class Sleigh {
  public readonly group: THREE.Group;
  private readonly cargoGroup: THREE.Group;
  private readonly beaconRing: THREE.Mesh;
  private readonly frontLanternLight: THREE.PointLight;
  /** All saved presents share two meshes: one for the boxes, one for the ribbons. */
  private cargoBoxes: THREE.InstancedMesh;
  private cargoRibbons: THREE.InstancedMesh;
  private savedGiftCount = 0;
  private celebrateTimer = 0;

  private readonly tmpPlace = new THREE.Object3D();
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'SantaSleigh';
    this.group.position.set(
      WORLD_CONFIG.sleighPosition.x,
      WORLD_CONFIG.sleighPosition.y,
      WORLD_CONFIG.sleighPosition.z
    );
    this.group.rotation.y = WORLD_CONFIG.sleighRotationY;

    this.cargoGroup = new THREE.Group();
    this.cargoGroup.name = 'SleighCargo';
    this.group.add(this.cargoGroup);

    this.group.add(...buildHull());

    this.frontLanternLight = new THREE.PointLight(0xffcb74, 2.2, 6.5, 1.6);
    this.frontLanternLight.position.set(0, 1.2, -1.18);
    this.group.add(this.frontLanternLight);

    // Subtle floating golden drop-zone ring above the cargo bay
    const ringGeo = new THREE.RingGeometry(0.52, 0.6, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35,
    });
    this.beaconRing = new THREE.Mesh(ringGeo, ringMat);
    this.beaconRing.rotation.x = -Math.PI / 2;
    this.beaconRing.position.set(0, 1.22, 0.38);
    this.group.add(this.beaconRing);

    this.cargoBoxes = this.addCargoMesh(new THREE.BoxGeometry(1, 1, 1), {
      roughness: 0.45,
    });
    this.cargoBoxes.castShadow = true;
    this.cargoRibbons = this.addCargoMesh(buildCargoRibbon(), { roughness: 0.3, metalness: 0.25 });
  }

  /** Moves the sleigh with its cargo and drop zone, e.g. closer and smaller in a living room. */
  public setLayout(layout: SleighPlace): void {
    this.group.position.copy(layout.sleighPosition);
    this.group.scale.setScalar(layout.sleighScale);
  }

  /** World position of the sleigh cargo drop zone for magnet & collision checks. */
  public getDropZoneWorldPosition(target = new THREE.Vector3()): THREE.Vector3 {
    target.set(0, 1.18, 0.42);
    return this.group.localToWorld(target);
  }

  /** Trigger a festive glow pulse when a gift lands in the sleigh. */
  public pulseCelebrate(): void {
    this.celebrateTimer = 0.65;
  }

  /** Place a saved gift visibly stacked inside the sleigh cargo bay. */
  public addSavedGiftVisual(boxColor: number, ribbonColor: number, scale = 0.3): void {
    const slotIndex = this.savedGiftCount++;
    const col = slotIndex % 3;
    const row = Math.floor(slotIndex / 3) % 3;
    const layer = Math.floor(slotIndex / 9);

    this.tmpPlace.position.set(
      (col - 1) * 0.32 + (layer % 2) * 0.05,
      1.07 + layer * 0.28,
      0.14 + row * 0.3
    );
    this.tmpPlace.rotation.y = ((slotIndex * 0.7) % 1.2) - 0.6;
    this.tmpPlace.scale.setScalar(scale);
    this.tmpPlace.updateMatrix();

    this.cargoBoxes = this.withRoom(this.cargoBoxes);
    this.cargoRibbons = this.withRoom(this.cargoRibbons);
    this.stack(this.cargoBoxes, boxColor);
    this.stack(this.cargoRibbons, ribbonColor);
    this.pulseCelebrate();
  }

  public clearSavedGifts(): void {
    this.savedGiftCount = 0;
    this.cargoBoxes.count = 0;
    this.cargoRibbons.count = 0;
  }

  public update(dt: number, elapsed: number): void {
    // Gentle floating beacon animation
    this.beaconRing.position.y = 1.2 + Math.sin(elapsed * 2.4) * 0.05;
    this.beaconRing.rotation.z = elapsed * 0.5;

    const ringMat = this.beaconRing.material as THREE.MeshBasicMaterial;
    if (this.celebrateTimer > 0) {
      this.celebrateTimer = Math.max(0, this.celebrateTimer - dt);
      const boost = this.celebrateTimer / 0.65;
      const scale = 1 + boost * 0.3;
      this.beaconRing.scale.set(scale, scale, 1);
      ringMat.opacity = 0.35 + boost * 0.55;
      this.frontLanternLight.intensity = 2.2 + boost * 3.0;
    } else {
      this.beaconRing.scale.set(1, 1, 1);
      ringMat.opacity = 0.26 + Math.sin(elapsed * 3) * 0.08;
      this.frontLanternLight.intensity = 2.15 + Math.sin(elapsed * 5.2) * 0.15;
    }
  }

  private addCargoMesh(
    geometry: THREE.BufferGeometry,
    look: THREE.MeshStandardMaterialParameters
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(
      geometry,
      new THREE.MeshStandardMaterial(look),
      CARGO_START_CAPACITY
    );
    mesh.count = 0;
    // Colors from the start: adding them later would compile a new shader in the middle of a round
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CARGO_START_CAPACITY * 3), 3);
    this.cargoGroup.add(mesh);
    return mesh;
  }

  /** Returns the mesh itself, or a copy with twice the space if every place is taken. */
  private withRoom(mesh: THREE.InstancedMesh): THREE.InstancedMesh {
    const capacity = mesh.instanceMatrix.count;
    if (mesh.count < capacity) return mesh;

    const bigger = new THREE.InstancedMesh(mesh.geometry, mesh.material, capacity * 2);
    bigger.count = mesh.count;
    bigger.castShadow = mesh.castShadow;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, this.tmpMatrix);
      mesh.getColorAt(i, this.tmpColor);
      bigger.setMatrixAt(i, this.tmpMatrix);
      bigger.setColorAt(i, this.tmpColor);
    }
    this.cargoGroup.remove(mesh);
    this.cargoGroup.add(bigger);
    mesh.dispose();
    return bigger;
  }

  /** Adds one present of the given color at `tmpPlace`. */
  private stack(mesh: THREE.InstancedMesh, color: number): void {
    const index = mesh.count++;
    mesh.setMatrixAt(index, this.tmpPlace.matrix);
    mesh.setColorAt(index, this.tmpColor.setHex(color));
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // Otherwise the pile would vanish as soon as its first present is out of sight
    mesh.computeBoundingSphere();
  }
}

/** Crossed ribbons with a cute bow on top, for a present of size 1. */
function buildCargoRibbon(): THREE.BufferGeometry {
  return merge([
    new THREE.BoxGeometry(1.03, 1.03, 0.18),
    new THREE.BoxGeometry(0.18, 1.03, 1.03),
    new THREE.OctahedronGeometry(0.17, 0).translate(0, 0.56, 0),
  ]);
}

/** The rigid sleigh, one mesh per material. */
function buildHull(): THREE.Mesh[] {
  const { BoxGeometry, CylinderGeometry, TorusGeometry } = THREE;

  const gold: THREE.BufferGeometry[] = [
    new BoxGeometry(1.42, 0.08, 0.14).translate(0, 1.08, -0.95), // front trim
    new BoxGeometry(1.42, 0.08, 0.14).translate(0, 1.29, 1.13), // back trim
    new CylinderGeometry(0.09, 0.07, 0.16, 8).translate(0, 1.15, -1.03), // lantern housing
  ];
  const red: THREE.BufferGeometry[] = [
    new BoxGeometry(1.36, 0.64, 0.12).rotateX(0.24).translate(0, 0.76, -0.88), // curved dashboard
    new BoxGeometry(1.36, 0.82, 0.12).rotateX(-0.18).translate(0, 0.88, 1.06), // tall backrest
  ];
  for (const side of [-1, 1]) {
    const x = side * 0.62;
    gold.push(
      new BoxGeometry(0.08, 0.08, 2.35).translate(x, 0.06, 0.05), // runner
      new TorusGeometry(0.22, 0.04, 8, 14, Math.PI * 1.1) // its curled front tip
        .rotateZ(-Math.PI * 0.5)
        .rotateY(Math.PI / 2)
        .translate(x, 0.27, -1.12),
      new BoxGeometry(0.13, 0.07, 2.04).translate(side * 0.64, 1.03, 0.08) // side trim
    );
    for (const z of [-0.65, 0.05, 0.72]) {
      gold.push(new CylinderGeometry(0.032, 0.032, 0.34, 8).translate(x, 0.24, z)); // strut
    }
    red.push(new BoxGeometry(0.1, 0.56, 1.98).translate(side * 0.64, 0.74, 0.08)); // side panel
  }

  const redHull = new THREE.Mesh(
    merge(red),
    new THREE.MeshStandardMaterial({ color: 0xc81d37, roughness: 0.35, metalness: 0.15 })
  );
  const goldTrim = new THREE.Mesh(
    merge(gold),
    new THREE.MeshStandardMaterial({ color: 0xf4c44e, roughness: 0.28, metalness: 0.72 })
  );
  const floor = new THREE.Mesh(
    new BoxGeometry(1.36, 0.14, 2.05).translate(0, 0.42, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x871024, roughness: 0.55, metalness: 0.1 })
  );
  for (const mesh of [redHull, goldTrim, floor]) mesh.castShadow = true;
  redHull.receiveShadow = true;
  floor.receiveShadow = true;

  const bench = new THREE.Mesh(
    new BoxGeometry(1.16, 0.16, 0.44).translate(0, 0.64, -0.45),
    new THREE.MeshStandardMaterial({ color: 0xfff3e0, roughness: 0.85 })
  );
  // Velvet mound in the cargo bay, so saved gifts sit visibly above the rim
  const giftSack = new THREE.Mesh(
    new BoxGeometry(1.12, 0.42, 1.12).translate(0, 0.72, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x6b1224, roughness: 0.9 })
  );
  const lanternGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 10, 10).translate(0, 1.13, -1.07),
    new THREE.MeshBasicMaterial({ color: 0xffe49c })
  );
  return [redHull, goldTrim, floor, bench, giftSack, lanternGlass];
}

/** Fuses geometries of the same material, so they cost a single draw call. */
function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Octahedrons come without index, and merging needs all parts alike
  const alike = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  return mergeGeometries(alike);
}
