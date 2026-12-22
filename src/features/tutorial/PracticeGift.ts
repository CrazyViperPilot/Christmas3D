import * as THREE from 'three';
import type { Gift, GiftManager, GiftVisualPalette } from '../../gameplay/Gift';
import type { ParticleBurstPool } from '../../gameplay/ParticleBurstPool';

/** Further away from its place than this, it is out of reach or out of sight. */
const MAX_STRAY_METERS = 1;
const POP_SPEED = 4.4;
/** Until it lies still after popping up, counting the slower bounces less. */
const POP_SECONDS = 1.4;
const DROP_HEIGHT = 1.3;
/** The same colors as on the sign. */
const PALETTE: GiftVisualPalette = { boxColor: 0xff4d6d, ribbonColor: 0xffd166 };

/** The one present of the introduction. It cannot get lost: whatever happens, it comes back to its place. */
export class PracticeGift {
  private readonly gifts: GiftManager;
  private readonly particles: ParticleBurstPool;
  private readonly home = new THREE.Vector3();
  private gift: Gift | null = null;
  /** Presents are smaller in the living room. */
  private usualScale = 1;

  constructor(gifts: GiftManager, particles: ParticleBurstPool) {
    this.gifts = gifts;
    this.particles = particles;
  }

  /** Lets the present jump out at `from` and land at `home`. */
  public popOut(from: THREE.Vector3, home: THREE.Vector3): void {
    this.home.copy(home);
    this.spawn(from).velocity.set(
      (home.x - from.x) / POP_SECONDS,
      POP_SPEED,
      (home.z - from.z) / POP_SECONDS
    );
  }

  public forget(): void {
    this.gift = null;
  }

  /** True while it waits to be caught; false in the hand and in the air. */
  public isInSnow(): boolean {
    return this.gift?.isCollectible() ?? false;
  }

  /** 1 is its usual size. */
  public setScale(scale: number): void {
    this.gift?.group.scale.setScalar(scale * this.usualScale);
  }

  public update(): void {
    const { gift } = this;
    if (!gift || gift.state === 'saved') return;

    // Presents usually melt away after a while. This one waits.
    gift.age = 0;
    const wasRemoved = gift.group.parent === null;
    if (wasRemoved || (gift.state === 'resting' && this.isAstray(gift))) this.bringBack(gift);
  }

  private isAstray(gift: Gift): boolean {
    const { x, z } = gift.group.position;
    return Math.hypot(x - this.home.x, z - this.home.z) > MAX_STRAY_METERS;
  }

  private bringBack(lost: Gift): void {
    this.particles.burst(lost.group.position, 'gold', 8);
    this.gifts.removeGift(lost);
    const gift = this.spawn(this.home);
    gift.group.position.setY(DROP_HEIGHT);
    gift.velocity.set(0, 0, 0);
    this.particles.burst(gift.group.position, 'gold', 12);
  }

  private spawn(position: THREE.Vector3): Gift {
    this.gift = this.gifts.spawnDroppedGift('normal', PALETTE, position);
    this.usualScale = this.gift.group.scale.x;
    return this.gift;
  }
}
