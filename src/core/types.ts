import type { DifficultyId } from './Config';

/** Data shapes that several folders share. Plain data only, no logic. */

/** Stickers of the album in display order. */
export const STICKER_IDS = [
  'first-round',
  'first-gift',
  'gifts-10',
  'gifts-50',
  'gold-1',
  'gold-3',
  'combo-5',
  'combo-10',
  'boss',
  'mega',
  'rounds-10',
  'team',
] as const;

/** Its texts come from src/i18n/modules/album.ts. */
export type StickerId = (typeof STICKER_IDS)[number];

export interface PlayerProfile {
  id: string;
  name: string;
  color: string;
  icon: string;
  preferredDifficulty: DifficultyId;
  /** Hand that holds the launcher. */
  handedness: 'right' | 'left';
  bestScoreSnowflake: number;
  bestScorePro: number;
  totalGiftsSaved: number;
  roundsPlayed: number;
  /** Collected album stickers, oldest first. */
  stickers: StickerId[];
  /** Those of them she has not yet seen in the album. */
  newStickers: StickerId[];
}

export const AWARD_IDS = [
  'boss-champion',
  'boss-slayer',
  'gold-finder',
  'combo-star',
  'lasso-queen',
  'snowball-ace',
  'christmas-rescuer',
] as const;

/** Medal at the end of a round. Its texts come from `awardText` in src/i18n/awards.ts. */
export type AwardId = (typeof AWARD_IDS)[number];

export interface RoundResult {
  score: number;
  difficulty: DifficultyId;
  goblinsHit: number;
  giftsSaved: number;
  goldenGiftsSaved: number;
  megaGiftSaved: boolean;
  bossDefeated: boolean;
  shotsFired: number;
  accuracyPercent: number;
  maxCombo: number;
  awardId: AwardId;
}
