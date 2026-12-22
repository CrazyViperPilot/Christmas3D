import type { GiftManager } from '../../gameplay/Gift';
import type { StarLasso } from '../../gameplay/StarLasso';

/**
 * Lets the held present fall into the snow, where it can be caught again. Its age also
 * counts while it is held, so without a fresh start it could vanish as soon as it lands.
 */
export function dropHeldGift(lasso: StarLasso, gifts: GiftManager): void {
  const alreadyInSnow = new Set(gifts.getCollectibleGifts());
  lasso.releaseGrabbedWithoutSaving();
  for (const gift of gifts.getCollectibleGifts()) {
    if (!alreadyInSnow.has(gift)) gift.age = 0;
  }
}
