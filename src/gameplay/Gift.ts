import * as THREE from 'three';
import { disposeOwned, mergeParts, sharedGeometry, sharedMaterial } from './meshCache';
import { ParticleBurstPool } from './ParticleBurstPool';
import type { FloorArea, PlayLayout } from './PlayLayout';

export type GiftType = 'normal' | 'gold' | 'mega';
export type GiftState = 'bouncing' | 'resting' | 'grabbed' | 'thrown' | 'saved';

const GRAVITY = 11.5;
const MAX_BOUNCES = 2;
/** Slower impacts (m/s) end the bouncing. */
const MIN_BOUNCE_SPEED = 1.35;
/** Share of the speed that is left after a bounce. */
const BOUNCE_UP = 0.44;
const BOUNCE_ALONG = 0.62;
/** Upward speed of the hop that brings a stray gift back into its area. */
const RETURN_HOP_SPEED = 2.6;
/** Gifts that would leave the area end up at most this far (m) from its edge. */
const EDGE_SPREAD = 0.3;
/** Below a real ceiling, gifts pop up less high. */
const ROOM_POP = 0.75;

export interface GiftVisualPalette {
  boxColor: number;
  ribbonColor: number;
}

const NORMAL_PALETTES: GiftVisualPalette[] = [
  { boxColor: 0xff4d6d, ribbonColor: 0xffd166 },
  { boxColor: 0x38b6ff, ribbonColor: 0xffffff },
  { boxColor: 0x9b5de5, ribbonColor: 0xffd166 },
  { boxColor: 0x2ec4b6, ribbonColor: 0xff5964 },
  { boxColor: 0xff8fab, ribbonColor: 0xffffff },
];

const GOLD_PALETTE: GiftVisualPalette = {
  boxColor: 0xffcf40,
  ribbonColor: 0xfff8d6,
};

const MEGA_PALETTE: GiftVisualPalette = {
  boxColor: 0xe63946,
  ribbonColor: 0xffd166,
};

export function pickGiftPalette(type: GiftType): GiftVisualPalette {
  if (type === 'gold') return GOLD_PALETTE;
  if (type === 'mega') return MEGA_PALETTE;
  return NORMAL_PALETTES[Math.floor(Math.random() * NORMAL_PALETTES.length)];
}

/**
 * Reusable stylized 3D gift mesh builder used by both goblins (overhead carry)
 * and dropped collectible gifts. All gifts share their geometry in unit size.
 */
export function buildGiftMesh(
  boxColor: number,
  ribbonColor: number,
  size: number,
  emissiveGlow = 0
): THREE.Group {
  const group = new THREE.Group();

  const box = new THREE.Mesh(
    sharedGeometry('gift-box', () => new THREE.BoxGeometry(1, 1, 1)),
    giftMaterial('box', boxColor, emissiveGlow)
  );
  box.scale.setScalar(size);
  box.castShadow = true;
  box.receiveShadow = true;

  const ribbon = new THREE.Mesh(
    sharedGeometry('gift-ribbon', buildRibbonGeometry),
    giftMaterial('ribbon', ribbonColor, emissiveGlow)
  );
  ribbon.scale.setScalar(size);

  group.add(box, ribbon);
  return group;
}

function giftMaterial(part: 'box' | 'ribbon', color: number, glow: number): THREE.Material {
  const isBox = part === 'box';
  return sharedMaterial(
    `gift-${part}-${color}-${glow}`,
    () =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: isBox ? 0.36 : 0.25,
        metalness: isBox ? (glow > 0 ? 0.45 : 0.08) : 0.35,
        emissive: glow > 0 ? color : 0x000000,
        emissiveIntensity: isBox ? glow : glow * 0.5,
      })
  );
}

/** Two crossed bands and a festive dual-loop bow on top, for a box of size 1. */
function buildRibbonGeometry(): THREE.BufferGeometry {
  return mergeParts([
    { geometry: new THREE.BoxGeometry(1.04, 1.04, 0.2) },
    { geometry: new THREE.BoxGeometry(0.2, 1.04, 1.04) },
    {
      geometry: new THREE.TorusGeometry(0.14, 0.045, 7, 12),
      position: [-0.13, 0.56, 0],
      rotation: [0.3, 0.2, 0.55],
    },
    {
      geometry: new THREE.TorusGeometry(0.14, 0.045, 7, 12),
      position: [0.13, 0.56, 0],
      rotation: [0.3, -0.2, -0.55],
    },
    { geometry: new THREE.SphereGeometry(0.09, 8, 8), position: [0, 0.53, 0] },
  ]);
}

/** Moves a value from outside the limits to a random place just inside, so gifts do not pile up at the edge. */
function pullInside(value: number, min: number, max: number): number {
  if (value < min) return min + Math.random() * EDGE_SPREAD;
  if (value > max) return max - Math.random() * EDGE_SPREAD;
  return value;
}

export class Gift {
  public readonly id: string;
  public readonly type: GiftType;
  public readonly palette: GiftVisualPalette;
  /** Edge length before scaling. */
  public readonly size: number;
  public readonly group: THREE.Group;
  public readonly velocity = new THREE.Vector3();

  public state: GiftState = 'bouncing';
  public age = 0;

  private readonly meshGroup: THREE.Group;
  private readonly glowRing: THREE.Mesh;
  private readonly scale: number;
  private readonly area: FloorArea | null;
  private readonly spinAxis = new THREE.Vector3(0.4, 1, 0.3).normalize();
  private bounceCount = 0;
  private restPhase = Math.random() * Math.PI * 2;
  private sparkleTimer = 0;

  constructor(
    id: string,
    type: GiftType,
    palette: GiftVisualPalette,
    spawnPos: THREE.Vector3,
    initialVelocity: THREE.Vector3,
    scale: number,
    area: FloorArea | null
  ) {
    this.id = id;
    this.type = type;
    this.palette = palette;
    this.size = type === 'mega' ? 0.56 : type === 'gold' ? 0.36 : 0.32;

    this.group = new THREE.Group();
    this.group.name = `Gift_${id}`;
    this.group.position.copy(spawnPos);
    this.group.scale.setScalar(scale);
    this.scale = scale;
    this.area = area;
    this.velocity.copy(initialVelocity);
    this.steerIntoArea();

    const glow = type === 'gold' ? 0.45 : type === 'mega' ? 0.55 : 0.08;
    this.meshGroup = buildGiftMesh(palette.boxColor, palette.ribbonColor, this.size, glow);
    this.group.add(this.meshGroup);

    // Ground beacon ring so girls immediately spot dropped gifts ready for the Star Lasso
    const ringColor = type === 'gold' ? 0xffd166 : type === 'mega' ? 0xff5964 : 0x7df2ff;
    this.glowRing = new THREE.Mesh(
      sharedGeometry('gift-glow-ring', () => new THREE.RingGeometry(0.72, 0.94, 20)),
      sharedMaterial(
        `gift-glow-ring-${ringColor}`,
        () =>
          new THREE.MeshBasicMaterial({
            color: ringColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.65,
            depthWrite: false,
          })
      )
    );
    this.glowRing.scale.setScalar(this.size);
    this.glowRing.rotation.x = -Math.PI / 2;
    this.glowRing.visible = false;
    this.group.add(this.glowRing);
  }

  public getWorldCenter(target = new THREE.Vector3()): THREE.Vector3 {
    return this.group.getWorldPosition(target);
  }

  public isCollectible(): boolean {
    return this.state === 'bouncing' || this.state === 'resting';
  }

  public update(dt: number, elapsed: number, particles: ParticleBurstPool): boolean {
    // Starts anew after every catch, so a gift never vanishes right after the lasso held it
    this.age = this.state === 'grabbed' ? 0 : this.age + dt;
    const halfSize = this.size * this.scale * 0.5;

    if (this.state === 'bouncing' || this.state === 'thrown') {
      this.velocity.y -= GRAVITY * dt;
      this.group.position.addScaledVector(this.velocity, dt);
      this.meshGroup.rotateOnAxis(this.spinAxis, dt * 4.5);

      if (this.group.position.y <= halfSize) {
        this.group.position.y = halfSize;
        if (Math.abs(this.velocity.y) > MIN_BOUNCE_SPEED && this.bounceCount < MAX_BOUNCES) {
          this.velocity.y = -this.velocity.y * BOUNCE_UP;
          this.velocity.x *= BOUNCE_ALONG;
          this.velocity.z *= BOUNCE_ALONG;
          this.bounceCount++;
          this.steerIntoArea();
          particles.burst(this.group.position, this.type === 'gold' ? 'gold' : 'snow', 7);
        } else if (this.isOutsideArea()) {
          this.velocity.y = RETURN_HOP_SPEED;
          this.steerIntoArea();
        } else {
          this.velocity.set(0, 0, 0);
          this.state = 'resting';
          this.meshGroup.rotation.set(0, this.meshGroup.rotation.y, 0);
          this.glowRing.visible = true;
          this.glowRing.position.set(0, -this.size * 0.5 + 0.025, 0);
        }
      }
    } else if (this.state === 'resting') {
      const bob = Math.sin(elapsed * 3.1 + this.restPhase) * 0.06;
      this.meshGroup.position.y = 0.08 + bob;
      this.meshGroup.rotation.y += dt * 1.4;

      const ringPulse = this.size * (1 + Math.sin(elapsed * 4 + this.restPhase) * 0.12);
      this.glowRing.scale.set(ringPulse, ringPulse, 1);

      if (this.type === 'gold' || this.type === 'mega') {
        this.sparkleTimer += dt;
        if (this.sparkleTimer >= 0.85) {
          this.sparkleTimer = 0;
          particles.burst(this.group.position, 'gold', 4);
        }
      }
    } else if (this.state === 'grabbed') {
      this.glowRing.visible = false;
      this.meshGroup.position.y = 0;
    }

    // Keep clearing tidy if a gift sits uncollected for too long (mega gifts stay longer)
    const maxLifetime = this.type === 'mega' ? 45 : 22;
    if (this.state === 'resting' && this.age > maxLifetime) {
      particles.burst(this.group.position, 'snow', 8);
      return false;
    }

    return this.state !== 'saved';
  }

  /** Generous by a hand's width, so that rounding errors do not cause endless hops. */
  private isOutsideArea(): boolean {
    if (!this.area) return false;
    const { x, z } = this.group.position;
    const { minX, maxX, minZ, maxZ } = this.area;
    return x < minX - 0.1 || x > maxX + 0.1 || z < minZ - 0.1 || z > maxZ + 0.1;
  }

  /** Bends the flight just as much as needed to come to rest inside the area. */
  private steerIntoArea(): void {
    if (!this.area) return;
    const seconds = this.remainingTravelSeconds();
    const { position } = this.group;
    const { minX, maxX, minZ, maxZ } = this.area;
    const restX = pullInside(position.x + this.velocity.x * seconds, minX, maxX);
    const restZ = pullInside(position.z + this.velocity.z * seconds, minZ, maxZ);
    this.velocity.x = (restX - position.x) / seconds;
    this.velocity.z = (restZ - position.z) / seconds;
  }

  /** Time until rest, in which the slower hops after a bounce count for less. */
  private remainingTravelSeconds(): number {
    const height = Math.max(0, this.group.position.y - this.size * this.scale * 0.5);
    let impact = Math.sqrt(this.velocity.y ** 2 + 2 * GRAVITY * height);
    let seconds = (this.velocity.y + impact) / GRAVITY;
    let pace = 1;
    for (let i = this.bounceCount; i < MAX_BOUNCES && impact > MIN_BOUNCE_SPEED; i++) {
      impact *= BOUNCE_UP;
      pace *= BOUNCE_ALONG;
      seconds += (pace * 2 * impact) / GRAVITY;
    }
    return seconds;
  }
}

/**
 * Manages all dropped presents currently bouncing or sparkling in the clearing.
 * StarLasso asks here for gifts it can grab.
 */
export class GiftManager {
  public readonly group: THREE.Group;

  private readonly particles: ParticleBurstPool;
  private readonly gifts: Gift[] = [];
  private nextId = 1;
  private scale = 1;
  private area: FloorArea | null = null;

  constructor(particles: ParticleBurstPool) {
    this.particles = particles;
    this.group = new THREE.Group();
    this.group.name = 'DroppedGifts';
  }

  /** Dropped gifts are as big as in the hands of the goblins and land inside the layout's area. */
  public setLayout(layout: PlayLayout): void {
    this.scale = layout.goblinScale;
    this.area = layout.giftArea;
  }

  public spawnDroppedGift(
    type: GiftType,
    palette: GiftVisualPalette,
    worldPos: THREE.Vector3
  ): Gift {
    // Pop gift upward and slightly toward the player so it lands in an inviting spot
    const toPlayerX = -worldPos.x;
    const toPlayerZ = -worldPos.z;
    const dist = Math.hypot(toPlayerX, toPlayerZ) || 1;
    const pullSpeed = Math.min(2.6, Math.max(1.0, dist * 0.22));

    const initialVelocity = new THREE.Vector3(
      (toPlayerX / dist) * pullSpeed + (Math.random() - 0.5) * 1.1,
      4.4 + Math.random() * 1.2,
      (toPlayerZ / dist) * pullSpeed + (Math.random() - 0.5) * 1.1
    );
    if (this.area) initialVelocity.multiplyScalar(ROOM_POP);

    const gift = new Gift(
      `gift-${this.nextId++}`,
      type,
      palette,
      worldPos.clone(),
      initialVelocity,
      this.scale,
      this.area
    );

    this.gifts.push(gift);
    this.group.add(gift.group);
    return gift;
  }

  public getCollectibleGifts(): readonly Gift[] {
    return this.gifts.filter((g) => g.isCollectible());
  }

  public getThrownGifts(): readonly Gift[] {
    return this.gifts.filter((g) => g.state === 'thrown');
  }

  public getActiveCount(): number {
    return this.gifts.length;
  }

  public removeGift(gift: Gift): void {
    const idx = this.gifts.indexOf(gift);
    if (idx !== -1) {
      this.gifts.splice(idx, 1);
      this.discard(gift);
    }
  }

  public clearAll(): void {
    for (const g of this.gifts) {
      this.discard(g);
    }
    this.gifts.length = 0;
  }

  public update(dt: number, elapsed: number): void {
    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const g = this.gifts[i];
      const alive = g.update(dt, elapsed, this.particles);
      if (!alive) {
        this.discard(g);
        this.gifts.splice(i, 1);
      }
    }
  }

  private discard(gift: Gift): void {
    this.group.remove(gift.group);
    disposeOwned(gift.group);
  }
}
