import type { RoundResult } from '../../gameplay/ScoreManager';
import type { PlayerProfile, StickerId } from '../../persistence/ProfileStore';

/** What is known right after a round was recorded; `player` already includes that round. */
export interface StickerInput {
  player: PlayerProfile;
  result: RoundResult;
  teamGoalReachedNow: boolean;
}

export interface Sticker {
  id: StickerId;
  emoji: string;
  isEarned: (input: StickerInput) => boolean;
}

/** The album, in display order. The numbers also appear in the hints of both languages. */
export const STICKERS: readonly Sticker[] = [
  { id: 'first-round', emoji: '🎄', isEarned: ({ player }) => player.roundsPlayed >= 1 },
  { id: 'first-gift', emoji: '🎁', isEarned: ({ result }) => result.giftsSaved >= 1 },
  { id: 'gifts-10', emoji: '🛷', isEarned: ({ result }) => result.giftsSaved >= 10 },
  { id: 'gifts-50', emoji: '🧦', isEarned: ({ player }) => player.totalGiftsSaved >= 50 },
  { id: 'gold-1', emoji: '⭐', isEarned: ({ result }) => result.goldenGiftsSaved >= 1 },
  { id: 'gold-3', emoji: '👑', isEarned: ({ result }) => result.goldenGiftsSaved >= 3 },
  { id: 'combo-5', emoji: '✨', isEarned: ({ result }) => result.maxCombo >= 5 },
  { id: 'combo-10', emoji: '🌈', isEarned: ({ result }) => result.maxCombo >= 10 },
  { id: 'boss', emoji: '⛄', isEarned: ({ result }) => result.bossDefeated },
  { id: 'mega', emoji: '🎀', isEarned: ({ result }) => result.megaGiftSaved },
  { id: 'rounds-10', emoji: '🦌', isEarned: ({ player }) => player.roundsPlayed >= 10 },
  { id: 'team', emoji: '💖', isEarned: ({ teamGoalReachedNow }) => teamGoalReachedNow },
];

/** All stickers this round qualifies for; `ProfileStore.unlockStickers` drops those already owned. */
export function evaluateStickers(input: StickerInput): StickerId[] {
  return STICKERS.filter((sticker) => sticker.isEarned(input)).map((sticker) => sticker.id);
}
