import * as THREE from 'three';

/**
 * Optional Meta Quest 3 Mixed Reality (Color Passthrough) mode ("Wohnzimmer-Modus"):
 * - Clears opaque sky dome, snow terrain, and distant props so the real room shines through
 * - Spawns 3 glowing magical snow portals right in the living room where Ice Goblins emerge
 * - Keeps Santa's sleigh, falling snow, 3D menus, goblins, gifts, and the Snowman Boss!
 */
export class PassthroughMode {
  public readonly portalGroup: THREE.Group;

  private readonly scene: THREE.Scene;
  private readonly vrBackdropGroup: THREE.Group;
  private readonly propsGroup: THREE.Group;
  private readonly savedBackground: THREE.Scene['background'];
  private readonly savedFog: THREE.Scene['fog'];
  private readonly portalRings: THREE.Mesh[] = [];
  private active = false;

  constructor(
    scene: THREE.Scene,
    vrBackdropGroup: THREE.Group,
    propsGroup: THREE.Group
  ) {
    this.scene = scene;
    this.vrBackdropGroup = vrBackdropGroup;
    this.propsGroup = propsGroup;
    this.savedBackground = scene.background;
    this.savedFog = scene.fog;

    this.portalGroup = new THREE.Group();
    this.portalGroup.name = 'MixedRealitySnowPortals';
    this.portalGroup.visible = false;
    this.buildSnowPortals();
    scene.add(this.portalGroup);
  }

  public isActive(): boolean {
    return this.active;
  }

  public setEnabled(enabled: boolean): void {
    if (this.active === enabled) return;
    this.active = enabled;

    if (enabled) {
      this.scene.background = null;
      this.scene.fog = null;
      this.vrBackdropGroup.visible = false;
      this.propsGroup.visible = false;
      this.portalGroup.visible = true;
    } else {
      this.scene.background = this.savedBackground;
      this.scene.fog = this.savedFog;
      this.vrBackdropGroup.visible = true;
      this.propsGroup.visible = true;
      this.portalGroup.visible = false;
    }
  }

  public update(_dt: number, elapsed: number): void {
    if (!this.active) return;

    for (let i = 0; i < this.portalRings.length; i++) {
      this.portalRings[i].rotation.z = elapsed * (i % 2 === 0 ? 1.1 : -1.1);
      const pulse = 1 + Math.sin(elapsed * 3.4 + i * 1.4) * 0.06;
      this.portalRings[i].scale.setScalar(pulse);
    }
  }

  private buildSnowPortals(): void {
    const portalConfigs = [
      { pos: new THREE.Vector3(-3.6, 0.02, -4.6), rotY: 0.45 },
      { pos: new THREE.Vector3(0, 0.02, -5.8), rotY: 0 },
      { pos: new THREE.Vector3(3.6, 0.02, -4.6), rotY: -0.45 },
    ];

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x8ae9ff,
      emissive: 0x38b6ff,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xdff6ff,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.85 });

    for (const cfg of portalConfigs) {
      const portal = new THREE.Group();
      portal.position.copy(cfg.pos);
      portal.rotation.y = cfg.rotY;

      // Frosted snow threshold ring on the real living-room floor
      const baseSnow = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.08, 18), snowMat);
      baseSnow.position.y = 0.04;
      portal.add(baseSnow);

      // Vertical swirling winter portal arch
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 10, 24), ringMat);
      ring.position.y = 1.05;
      portal.add(ring);
      this.portalRings.push(ring);

      const swirl = new THREE.Mesh(new THREE.CircleGeometry(0.88, 22), innerMat);
      swirl.position.y = 1.05;
      portal.add(swirl);

      this.portalGroup.add(portal);
    }
  }
}
