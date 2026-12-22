import { pickGiftPalette } from '../gameplay/Gift';
import type { ProfileStore } from '../persistence/ProfileStore';
import type { Sleigh } from '../world/Sleigh';

const MAX_SHOWN_GIFTS = 24;

/** Loads the sleigh with the gifts the whole team has saved so far. */
export function showTeamSleigh(sleigh: Sleigh, store: ProfileStore): void {
  sleigh.clearSavedGifts();
  const count = Math.min(MAX_SHOWN_GIFTS, store.getTeamProgress().giftsSaved);
  for (let i = 0; i < count; i++) {
    const palette = pickGiftPalette(i % 5 === 4 ? 'gold' : 'normal');
    sleigh.addSavedGiftVisual(palette.boxColor, palette.ribbonColor, 0.28);
  }
}
