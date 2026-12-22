import type { DifficultyId } from './Config';

/** Data shapes that several folders share. Plain data only, no logic. */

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
