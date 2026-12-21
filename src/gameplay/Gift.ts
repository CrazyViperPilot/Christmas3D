import * as THREE from 'three';
import { ParticleBurstPool } from './ParticleBurstPool';

export type GiftType = 'normal' | 'gold' | 'mega';
export type GiftState = 'bouncing' | 'resting' | 'grabbed' | 'thrown' | 'saved';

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
 * and dropped collectible gifts.
 */
export function buildGiftMesh(
  boxColor: number,
  ribbonColor: number,
  size: number,
  emissiveGlow = 0
): THREE.Group {
  const group = new THREE.Group();

  const boxMat = new THREE.MeshStandardMaterial({
    color: boxColor,
    roughness: 0.36,
    metalness: emissiveGlow > 0 ? 0.45 : 0.08,
    emissive: emissiveGlow > 0 ? boxColor : 0x000000,
    emissiveIntensity: emissiveGlow,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), boxMat);
  box.castShadow = true;
  box.receiveShadow = true;
  group.add(box);

  const ribbonMat = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    roughness: 0.25,
    metalness: 0.35,
    emissive: emissiveGlow > 0 ? ribbonColor : 0x000000,
    emissiveIntensity: emissiveGlow * 0.5,
  });

  const bandA = new THREE.Mesh(
    new THREE.BoxGeometry(size * 1.04, size * 1.04, size * 0.2),
    ribbonMat
  );
  const bandB = new THREE.Mesh(
    new THREE.BoxGeometry(size * 0.2, size * 1.04, size * 1.04),
    ribbonMat
  );
  group.add(bandA, bandB);

  // Festive dual-loop bow on top
  const loopGeo = new THREE.TorusGeometry(size * 0.14, size * 0.045, 7, 12);
  const leftLoop = new THREE.Mesh(loopGeo, ribbonMat);
  leftLoop.position.set(-size * 0.13, size * 0.56, 0);
  leftLoop.rotation.set(0.3, 0.2, 0.55);

  const rightLoop = new THREE.Mesh(loopGeo, ribbonMat);
  rightLoop.position.set(size * 0.13, size * 0.56, 0);
  rightLoop.rotation.set(0.3, -0.2, -0.55);

  const knot = new THREE.Mesh(new THREE.SphereGeometry(size * 0.09, 8, 8), ribbonMat);
  knot.position.y = size * 0.53;
  group.add(leftLoop, rightLoop, knot);

  return group;
}

export class Gift {
  public readonly id: string;
  public readonly type: GiftType;
  public readonly palette: GiftVisualPalette;
  public readonly size: number;
  public readonly group: THREE.Group;
  public readonly velocity = new THREE.Vector3();

  public state: GiftState = 'bouncing';
  public age = 0;

  private readonly meshGroup: THREE.Group;
  private readonly glowRing: THREE.Mesh;
  private readonly spinAxis = new THREE.Vector3(0.4, 1, 0.3).normalize();
  private bounceCount = 0;
  private restPhase = Math.random() * Math.PI * 2;
  private sparkleTimer = 0;

  constructor(
    id: string,
    type: GiftType,
    palette: GiftVisualPalette,
    spawnPos: THREE.Vector3,
    initialVelocity: THREE.Vector3
  ) {
    this.id = id;
    this.type = type;
    this.palette = palette;
    this.size = type === 'mega' ? 0.56 : type === 'gold' ? 0.36 : 0.32;

    this.group = new THREE.Group();
    this.group.name = `Gift_${id}`;
    this.group.position.copy(spawnPos);
    this.velocity.copy(initialVelocity);

    const glow = type === 'gold' ? 0.45 : type === 'mega' ? 0.55 : 0.08;
    this.meshGroup = buildGiftMesh(palette.boxColor, palette.ribbonColor, this.size, glow);
    this.group.add(this.meshGroup);

    // Ground beacon ring so girls immediately spot dropped gifts ready for the Star Lasso
    const ringColor = type === 'gold' ? 0xffd166 : type === 'mega' ? 0xff5964 : 0x7df2ff;
    this.glowRing = new THREE.Mesh(
      new THREE.RingGeometry(this.size * 0.72, this.size * 0.94, 20),
      new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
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
    this.age += dt;
    const halfSize = this.size * 0.5;

    if (this.state === 'bouncing' || this.state === 'thrown') {
      this.velocity.y -= 11.5 * dt;
      this.group.position.addScaledVector(this.velocity, dt);
      this.meshGroup.rotateOnAxis(this.spinAxis, dt * 4.5);

      if (this.group.position.y <= halfSize) {
        this.group.position.y = halfSize;
        if (Math.abs(this.velocity.y) > 1.35 && this.bounceCount < 2) {
          this.velocity.y = -this.velocity.y * 0.44;
          this.velocity.x *= 0.62;
          this.velocity.z *= 0.62;
          this.bounceCount++;
          particles.burst(this.group.position, this.type === 'gold' ? 'gold' : 'snow', 7);
        } else {
          this.velocity.set(0, 0, 0);
          this.state = 'resting';
          this.meshGroup.rotation.set(0, this.meshGroup.rotation.y, 0);
          this.glowRing.visible = true;
          this.glowRing.position.set(0, -halfSize + 0.025, 0);
        }
      }
    } else if (this.state === 'resting') {
      const bob = Math.sin(elapsed * 3.1 + this.restPhase) * 0.06;
      this.meshGroup.position.y = 0.08 + bob;
      this.meshGroup.rotation.y += dt * 1.4;

      const ringPulse = 1 + Math.sin(elapsed * 4 + this.restPhase) * 0.12;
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
}

/**
 * Manages all dropped presents currently bouncing or sparkling in the clearing.
 * Ready for Paket 4's StarLasso to query & grab collectible gifts.
 */
export class GiftManager {
  public readonly group: THREE.Group;

  private readonly particles: ParticleBurstPool;
  private readonly gifts: Gift[] = [];
  private nextId = 1;

  constructor(particles: ParticleBurstPool) {
    this.particles = particles;
    this.group = new THREE.Group();
    this.group.name = 'DroppedGifts';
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

    const gift = new Gift(
      `gift-${this.nextId++}`,
      type,
      palette,
      worldPos.clone(),
      initialVelocity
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
      this.group.remove(gift.group);
    }
  }

  public clearAll(): void {
    for (const g of this.gifts) {
      this.group.remove(g.group);
    }
    this.gifts.length = 0;
  }

  public update(dt: number, elapsed: number): void {
    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const g = this.gifts[i];
      const alive = g.update(dt, elapsed, this.particles);
      if (!alive) {
        this.group.remove(g.group);
        this.gifts.splice(i, 1);
      }
    }
  }
}
