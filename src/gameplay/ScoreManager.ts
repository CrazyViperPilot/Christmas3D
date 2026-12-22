import { DIFFICULTIES, DifficultyId } from '../core/Config';
import { EventBus } from '../core/EventBus';
import type { AwardId, RoundResult } from '../core/types';

export type { RoundResult } from '../core/types';

const COMBO_WINDOW_SEC = 5.5;

/**
 * Tracks points, combo streaks, accuracy, and cheerful kid-friendly
 * end-of-round awards ("Medaillen") for every session.
 */
export class ScoreManager {
  private readonly bus: EventBus;
  private difficulty: DifficultyId = 'snowflake';

  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;

  private shotsFired = 0;
  private shotsHit = 0;
  private goblinsHit = 0;
  private giftsSaved = 0;
  private goldenGiftsSaved = 0;
  private megaGiftSaved = false;
  private bossDefeated = false;

  constructor(bus: EventBus) {
    this.bus = bus;

    this.bus.on('snowball:fired', () => {
      this.shotsFired++;
    });

    this.bus.on('goblin:hit', ({ isGolden }) => {
      this.shotsHit++;
      this.goblinsHit++;
      this.bumpCombo();
      const base = isGolden ? 75 : 40;
      this.addScaledPoints(base);
    });

    this.bus.on('star:caught', () => {
      this.shotsHit++;
    });

    this.bus.on('boss:hit', () => {
      this.shotsHit++;
      this.bumpCombo();
      this.addScaledPoints(35);
    });

    this.bus.on('boss:defeated', ({ bonusPoints }) => {
      this.bossDefeated = true;
      this.score += bonusPoints;
    });

    this.bus.on('gift:saved', ({ giftType, points }) => {
      this.giftsSaved++;
      if (giftType === 'gold') this.goldenGiftsSaved++;
      if (giftType === 'mega') this.megaGiftSaved = true;
      this.bumpCombo();
      const comboBonus = Math.min(this.combo - 1, 6) * 20;
      this.score += points + comboBonus;
    });
  }

  public setDifficulty(difficulty: DifficultyId): void {
    this.difficulty = difficulty;
  }

  public reset(): void {
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.goblinsHit = 0;
    this.giftsSaved = 0;
    this.goldenGiftsSaved = 0;
    this.megaGiftSaved = false;
    this.bossDefeated = false;
    this.bus.emit('combo:changed', { combo: 0 });
  }

  public getScore(): number {
    return this.score;
  }

  public getCombo(): number {
    return this.combo;
  }

  public getGoblinsHit(): number {
    return this.goblinsHit;
  }

  public getGiftsSaved(): number {
    return this.giftsSaved;
  }

  public update(dt: number): void {
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.bus.emit('combo:changed', { combo: 0 });
      }
    }
  }

  public buildRoundResult(): RoundResult {
    const accuracyPercent =
      this.shotsFired > 0
        ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100))
        : 100;

    return {
      score: this.score,
      difficulty: this.difficulty,
      goblinsHit: this.goblinsHit,
      giftsSaved: this.giftsSaved,
      goldenGiftsSaved: this.goldenGiftsSaved,
      megaGiftSaved: this.megaGiftSaved,
      bossDefeated: this.bossDefeated,
      shotsFired: this.shotsFired,
      accuracyPercent,
      maxCombo: this.maxCombo,
      awardId: this.pickFunAward(accuracyPercent),
    };
  }

  private bumpCombo(): void {
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboTimer = COMBO_WINDOW_SEC;
    this.bus.emit('combo:changed', { combo: this.combo });
  }

  private addScaledPoints(basePoints: number): void {
    const mul = DIFFICULTIES[this.difficulty].scoreMultiplier;
    const comboMul = 1 + Math.min(this.combo - 1, 5) * 0.12;
    this.score += Math.round(basePoints * mul * comboMul);
  }

  private pickFunAward(accuracyPercent: number): AwardId {
    if (this.bossDefeated && this.megaGiftSaved) return 'boss-champion';
    if (this.bossDefeated) return 'boss-slayer';
    if (this.goldenGiftsSaved >= 2) return 'gold-finder';
    if (this.maxCombo >= 6) return 'combo-star';
    if (this.giftsSaved >= 8) return 'lasso-queen';
    if (accuracyPercent >= 65 && this.goblinsHit >= 4) return 'snowball-ace';
    return 'christmas-rescuer';
  }
}
