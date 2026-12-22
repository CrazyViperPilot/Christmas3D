import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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
  private readonly swirls: THREE.Mesh[] = [];
  /** Brings everything into the room (true) or back to the winter clearing. */
  private applyLayout: (inRoom: boolean) => void = () => undefined;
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

  /** Tells the mode what to rearrange; `sign` is the wooden score sign. A new call replaces the last one. */
  public setLayoutTargets<L extends PortalLayout>(options: {
    winter: L;
    room: L;
    targets: readonly LayoutTarget<NoInfer<L>>[];
    sign: THREE.Object3D;
  }): void {
    const { winter, room, targets, sign } = options;
    // The sign has to be back in its winter place before that place is remembered
    this.applyLayout(false);
    if (this.portalRings.length === 0) this.buildSnowPortals(room);

    const winterSign = { position: sign.position.clone(), rotationY: sign.rotation.y };
    this.applyLayout = (inRoom) => {
      for (const target of targets) target.setLayout(inRoom ? room : winter);
      if (inRoom) {
        const portal = room.portals[0];
        sign.position.copy(portal).setLength(portal.length() + SIGN_BEHIND_PORTAL);
        sign.rotation.y = facePlayer(portal);
      } else {
        sign.position.copy(winterSign.position);
        sign.rotation.y = winterSign.rotationY;
      }
    };
    if (this.active) this.applyLayout(true);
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
    this.applyLayout(enabled);
  }

  public update(_dt: number, elapsed: number): void {
    if (!this.active) return;

    for (let i = 0; i < this.portalRings.length; i++) {
      this.portalRings[i].rotation.z = elapsed * (i % 2 === 0 ? 0.35 : -0.35);
      this.swirls[i].rotation.z = elapsed * -0.9;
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
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.85 });
    const baseGeo = new THREE.CylinderGeometry(1.15, 1.32, 0.08, 18);
    const ringGeo = buildPearlRing();
    const swirlGeo = buildSwirl();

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
      this.swirls.push(swirl);

      this.portalGroup.add(portal);
    }
  }
}

/** Angle that turns the front (+z) of something at `position` towards the player. */
function facePlayer(position: THREE.Vector3): number {
  return Math.atan2(-position.x, -position.z);
}

/** Icy ring with big and small snow pearls all around, which make its turning visible. */
function buildPearlRing(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [new THREE.TorusGeometry(0.95, 0.07, 10, 32)];
  for (let i = 0; i < 12; i++) {
    const radius = i % 2 === 0 ? 0.13 : 0.09;
    parts.push(
      new THREE.SphereGeometry(radius, 10, 8).translate(0, 0.96, 0).rotateZ((i / 12) * Math.PI * 2)
    );
  }
  return mergeGeometries(parts);
}

/** Disc with three spiral arms, painted into the vertices: deep blue inside, snowy light at the rim. */
function buildSwirl(): THREE.BufferGeometry {
  const radius = 0.9;
  const disc = new THREE.RingGeometry(0.001, radius, 48, 12);
  const { position } = disc.attributes;
  const colors = new Float32Array(position.count * 3);
  const deep = new THREE.Color(0x4b5fe0);
  const bright = new THREE.Color(0xe6fbff);
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const out = Math.hypot(position.getX(i), position.getY(i)) / radius;
    const arms = 0.5 + 0.5 * Math.sin(3 * Math.atan2(position.getY(i), position.getX(i)) + 7 * out);
    color.lerpColors(deep, bright, 0.55 * arms + 0.45 * out * out).toArray(colors, i * 3);
  }
  return disc.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Invisible except for the shadows on it, so goblins and gifts seem to stand on the real floor. */
function buildShadowFloor(): THREE.Mesh {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2).translate(0, 0.004, -2),
    new THREE.ShadowMaterial({ opacity: 0.22, depthWrite: false })
  );
  floor.name = 'ShadowFloor';
  floor.receiveShadow = true;
  return floor;
}
