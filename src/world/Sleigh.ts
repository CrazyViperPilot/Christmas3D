import * as THREE from 'three';
import { WORLD_CONFIG } from '../core/Config';

/**
 * Santa's festive sleigh positioned next to the player.
 * Provides a visible gift cargo bay and drop-zone helpers for Paket 4+.
 */
export class Sleigh {
  public readonly group: THREE.Group;
  private readonly cargoGroup: THREE.Group;
  private readonly beaconRing: THREE.Mesh;
  private readonly frontLanternLight: THREE.PointLight;
  private savedGiftCount = 0;
  private celebrateTimer = 0;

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

    const redMat = new THREE.MeshStandardMaterial({
      color: 0xc81d37,
      roughness: 0.35,
      metalness: 0.15,
    });
    const darkRedMat = new THREE.MeshStandardMaterial({
      color: 0x871024,
      roughness: 0.55,
      metalness: 0.1,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf4c44e,
      roughness: 0.28,
      metalness: 0.72,
    });
    const cushionMat = new THREE.MeshStandardMaterial({
      color: 0xfff3e0,
      roughness: 0.85,
    });

    // Golden runners (left & right)
    const runnerPositions = [-0.62, 0.62];
    for (const x of runnerPositions) {
      const runnerBase = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.35), goldMat);
      runnerBase.position.set(x, 0.06, 0.05);
      runnerBase.castShadow = true;
      this.group.add(runnerBase);

      // Curled front tip of the runner
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 14, Math.PI * 1.1), goldMat);
      curl.position.set(x, 0.27, -1.12);
      curl.rotation.y = Math.PI / 2;
      curl.rotation.z = -Math.PI * 0.5;
      this.group.add(curl);

      // Vertical struts connecting runner to hull
      for (const z of [-0.65, 0.05, 0.72]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 8), goldMat);
        strut.position.set(x, 0.24, z);
        this.group.add(strut);
      }
    }

    // Main sleigh floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 2.05), darkRedMat);
    floor.position.set(0, 0.42, 0.08);
    floor.castShadow = true;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Side panels + golden trim
    for (const side of [-1, 1]) {
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 1.98), redMat);
      sidePanel.position.set(side * 0.64, 0.74, 0.08);
      sidePanel.castShadow = true;
      sidePanel.receiveShadow = true;
      this.group.add(sidePanel);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 2.04), goldMat);
      trim.position.set(side * 0.64, 1.03, 0.08);
      this.group.add(trim);
    }

    // Curved front dashboard
    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.64, 0.12), redMat);
    frontPanel.position.set(0, 0.76, -0.88);
    frontPanel.rotation.x = 0.24;
    frontPanel.castShadow = true;
    this.group.add(frontPanel);

    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.14), goldMat);
    frontTrim.position.set(0, 1.08, -0.95);
    this.group.add(frontTrim);

    // Tall curved backrest
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.82, 0.12), redMat);
    backPanel.position.set(0, 0.88, 1.06);
    backPanel.rotation.x = -0.18;
    backPanel.castShadow = true;
    this.group.add(backPanel);

    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.14), goldMat);
    backTrim.position.set(0, 1.29, 1.13);
    this.group.add(backTrim);

    // Cozy front bench
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 0.44), cushionMat);
    seat.position.set(0, 0.64, -0.45);
    this.group.add(seat);

    // Warm front sleigh lantern
    const lanternHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.16, 8), goldMat);
    lanternHousing.position.set(0, 1.15, -1.03);
    this.group.add(lanternHousing);

    const lanternGlass = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe49c })
    );
    lanternGlass.position.set(0, 1.13, -1.07);
    this.group.add(lanternGlass);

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

    // Starter decorative presents so the sleigh immediately feels alive in Paket 1
    this.addDecorativeGift(0xff5964, 0xffd166, new THREE.Vector3(-0.32, 0.64, 0.66), 0.28, 0.25);
    this.addDecorativeGift(0x38b6ff, 0xffffff, new THREE.Vector3(0.24, 0.66, 0.58), 0.32, -0.35);
    this.addDecorativeGift(0x6ef3d6, 0xff5964, new THREE.Vector3(-0.02, 0.62, 0.24), 0.26, 0.18);
  }

  /** World position of the sleigh cargo drop zone for magnet & collision checks. */
  public getDropZoneWorldPosition(target = new THREE.Vector3()): THREE.Vector3 {
    target.set(0, 0.95, 0.38);
    return this.group.localToWorld(target);
  }

  /** Trigger a festive glow pulse when a gift lands in the sleigh. */
  public pulseCelebrate(): void {
    this.celebrateTimer = 0.65;
  }

  /** Place a saved gift visibly stacked inside the sleigh cargo bay. */
  public addSavedGiftVisual(boxColor: number, ribbonColor: number, scale = 0.27): void {
    const slotIndex = this.savedGiftCount++;
    const col = slotIndex % 3;
    const row = Math.floor(slotIndex / 3) % 3;
    const layer = Math.floor(slotIndex / 9);

    const pos = new THREE.Vector3(
      (col - 1) * 0.32 + (layer % 2) * 0.05,
      0.64 + layer * 0.26,
      0.16 + row * 0.3
    );
    this.addDecorativeGift(boxColor, ribbonColor, pos, scale, (slotIndex * 0.7) % 1.2 - 0.6);
    this.pulseCelebrate();
  }

  public clearSavedGifts(): void {
    this.savedGiftCount = 0;
    while (this.cargoGroup.children.length > 0) {
      this.cargoGroup.remove(this.cargoGroup.children[0]);
    }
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

  private addDecorativeGift(
    boxColor: number,
    ribbonColor: number,
    position: THREE.Vector3,
    size: number,
    rotY: number
  ): void {
    const gift = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(size, size, size),
      new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.45 })
    );
    box.castShadow = true;
    gift.add(box);

    const ribbonMat = new THREE.MeshStandardMaterial({
      color: ribbonColor,
      roughness: 0.3,
      metalness: 0.25,
    });
    const ribbonA = new THREE.Mesh(
      new THREE.BoxGeometry(size * 1.03, size * 1.03, size * 0.18),
      ribbonMat
    );
    const ribbonB = new THREE.Mesh(
      new THREE.BoxGeometry(size * 0.18, size * 1.03, size * 1.03),
      ribbonMat
    );
    gift.add(ribbonA, ribbonB);

    // Cute bow on top
    const bow = new THREE.Mesh(new THREE.OctahedronGeometry(size * 0.17, 0), ribbonMat);
    bow.position.y = size * 0.56;
    gift.add(bow);

    gift.position.copy(position);
    gift.rotation.y = rotY;
    this.cargoGroup.add(gift);
  }
}
