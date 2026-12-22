import * as THREE from 'three';

/** What this mode has to know about a layout; the complete type belongs to the gameplay. */
interface PortalLayout {
  portals: readonly THREE.Vector3[];
  /** Portals are built for goblins of size 1 and shrink with them. */
  goblinScale: number;
}

interface LayoutTarget<L> {
  setLayout(layout: L): void;
}

/** The wooden sign stands this far behind the left portal, so its writing shows above the ring. */
const SIGN_BEHIND_PORTAL = 0.45;

/**
 * Optional Meta Quest 3 Mixed Reality (Color Passthrough) mode ("Wohnzimmer-Modus"):
 * - Clears opaque sky dome, snow terrain, and distant props so the real room shines through
 * - Opens glowing snow portals right in the living room where Ice Goblins emerge
 * - Moves goblins, gifts, boss, sleigh and sign into a small layout that fits a real room
 * - Lets everything cast soft shadows on the real floor
 */
export class PassthroughMode {
  public readonly portalGroup: THREE.Group;

  private readonly scene: THREE.Scene;
  private readonly vrBackdropGroup: THREE.Group;
  private readonly propsGroup: THREE.Group;
  private readonly savedBackground: THREE.Scene['background'];
  private readonly savedFog: THREE.Scene['fog'];
  private readonly portalRings: THREE.Mesh[] = [];
  private applyLayout: () => void = () => undefined;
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
    this.portalGroup.add(buildShadowFloor());
    scene.add(this.portalGroup);
  }

  public isActive(): boolean {
    return this.active;
  }

  /** Tells the mode what to rearrange; `sign` is the wooden score sign. */
  public setLayoutTargets<L extends PortalLayout>(options: {
    winter: L;
    room: L;
    targets: readonly LayoutTarget<NoInfer<L>>[];
    sign: THREE.Object3D;
  }): void {
    const { winter, room, targets, sign } = options;
    this.buildSnowPortals(room);

    const winterSign = { position: sign.position.clone(), rotationY: sign.rotation.y };
    this.applyLayout = () => {
      for (const target of targets) target.setLayout(this.active ? room : winter);
      if (this.active) {
        const portal = room.portals[0];
        sign.position.copy(portal).setLength(portal.length() + SIGN_BEHIND_PORTAL);
        sign.rotation.y = facePlayer(portal);
      } else {
        sign.position.copy(winterSign.position);
        sign.rotation.y = winterSign.rotationY;
      }
    };
    if (this.active) this.applyLayout();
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
    this.applyLayout();
  }

  public update(_dt: number, elapsed: number): void {
    if (!this.active) return;

    for (let i = 0; i < this.portalRings.length; i++) {
      this.portalRings[i].rotation.z = elapsed * (i % 2 === 0 ? 1.1 : -1.1);
      const pulse = 1 + Math.sin(elapsed * 3.4 + i * 1.4) * 0.06;
      this.portalRings[i].scale.setScalar(pulse);
    }
  }

  private buildSnowPortals(layout: PortalLayout): void {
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
    const baseGeo = new THREE.CylinderGeometry(1.15, 1.32, 0.08, 18);
    const ringGeo = new THREE.TorusGeometry(0.95, 0.08, 10, 24);
    const swirlGeo = new THREE.CircleGeometry(0.88, 22);

    for (const position of layout.portals) {
      const portal = new THREE.Group();
      portal.name = 'SnowPortal';
      portal.position.copy(position);
      portal.rotation.y = facePlayer(position);
      portal.scale.setScalar(layout.goblinScale);

      // Frosted snow threshold on the real living-room floor
      const baseSnow = new THREE.Mesh(baseGeo, snowMat);
      baseSnow.position.y = 0.04;
      portal.add(baseSnow);

      // Vertical swirling winter portal arch
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 1.05;
      portal.add(ring);
      this.portalRings.push(ring);

      const swirl = new THREE.Mesh(swirlGeo, innerMat);
      swirl.position.y = 1.05;
      portal.add(swirl);

      this.portalGroup.add(portal);
    }
  }
}

/** Angle that turns the front (+z) of something at `position` towards the player. */
function facePlayer(position: THREE.Vector3): number {
  return Math.atan2(-position.x, -position.z);
}

/** Invisible except for the shadows on it, so goblins and gifts seem to stand on the real floor. */
function buildShadowFloor(): THREE.Mesh {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2).translate(0, 0.004, -2),
    new THREE.ShadowMaterial({ opacity: 0.35, depthWrite: false })
  );
  floor.name = 'ShadowFloor';
  floor.receiveShadow = true;
  return floor;
}
