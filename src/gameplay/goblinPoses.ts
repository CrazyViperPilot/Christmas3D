import * as THREE from 'three';
import type { GoblinVisual } from './goblinVisual';

/** @param raised 0 = the arm holds the gift, 1 = it waves */
export function poseWavingArm(visual: GoblinVisual, seconds: number, raised: number): void {
  const { wavingArm, carriedGiftGroup } = visual;
  wavingArm.rotation.z = raised * (0.55 + Math.sin(seconds * 19) * 0.35);
  // The other hand holds the gift alone
  carriedGiftGroup.rotation.z += raised * (-0.16 - carriedGiftGroup.rotation.z);
}

/** Shakes with laughter on the spot. */
export function poseGiggling(body: THREE.Object3D, seconds: number): void {
  const giggle = Math.abs(Math.sin(seconds * 16));
  body.position.set(0, giggle * 0.07, 0);
  body.rotation.set(0, 0, Math.sin(seconds * 8) * 0.07);
  body.scale.set(1 + giggle * 0.03, 1 - giggle * 0.05, 1 + giggle * 0.03);
}

/**
 * Plops down on its bottom like a jelly, sways and finally shrinks away.
 * @param seconds since it sat down
 * @param size goes from 1 to 0 at the end
 */
export function poseSittingDizzy(
  body: THREE.Object3D,
  { feet }: GoblinVisual,
  seconds: number,
  size: number
): void {
  for (const foot of feet) {
    foot.position.z = 0.3;
    foot.position.y = 0.16;
    foot.rotation.x = -1;
  }
  const plop = Math.exp(-seconds * 8) * Math.cos(seconds * 26) * 0.3;
  body.scale.set(size * (1 + plop * 0.6), size * (1 - plop), size * (1 + plop * 0.6));
  // Those with feet sink down onto their bottom; a sledder sits on its tray
  body.position.set(0, feet.length > 0 ? -0.08 : 0, 0);
  body.rotation.set(-0.08, 0, Math.sin(seconds * 9) * 0.12);
}
