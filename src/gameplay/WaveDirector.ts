import * as THREE from 'three';
import { DifficultyId } from '../core/Config';
import { EventBus } from '../core/EventBus';
import { i18n } from '../i18n';
import { StateMachine } from '../core/StateMachine';
import type { RoundResult } from '../core/types';
import { GiftManager } from './Gift';
import { GoblinKind, GoblinManager } from './Goblin';
import { ParticleBurstPool } from './ParticleBurstPool';
import { createWinterLayout, type PlayLayout } from './PlayLayout';
import { ScoreManager } from './ScoreManager';
import { SnowmanBoss } from './SnowmanBoss';
import { StarLasso } from './StarLasso';
import { Sleigh } from '../world/Sleigh';

export type WavePhase = 1 | 2 | 3;

const PHASE_1_DURATION = 50; // seconds
const PHASE_2_DURATION = 55; // seconds
const PHASE_3_MAX_DURATION = 65; // seconds for boss finale
const TOTAL_ROUND_DURATION = PHASE_1_DURATION + PHASE_2_DURATION + PHASE_3_MAX_DURATION;
/** The slowest goblin is gone after this time (s), so none still walks where the boss appears. */
const BOSS_ANNOUNCE_DURATION = 18;
const MEGA_GIFT_GRACE_DURATION = 14; // seconds to rescue the Mega-Gift after the boss
const MEGA_GIFT_LANDING_DURATION = 2; // extra seconds for a Mega-Gift already on its way

/**
 * Directs a complete ~2.5–3 minute Christmas rescue round:
 * - Phase 1: Warm-up wave (runners & peekers)
 * - Phase 2: Sledder rush & golden gifts (Glitzer-Turbo!)
 * - Phase 3: Giant Snowman Boss guarding the Mega-Gift -> Aurora Fireworks finale!
 */
export class WaveDirector {
  private readonly bus: EventBus;
  private readonly stateMachine: StateMachine;
  private readonly goblins: GoblinManager;
  private readonly gifts: GiftManager;
  private readonly boss: SnowmanBoss;
  private readonly lasso: StarLasso;
  private readonly sleigh: Sleigh;
  private readonly score: ScoreManager;
  private readonly particles: ParticleBurstPool;

  private difficulty: DifficultyId = 'snowflake';
  private running = false;
  private phase: WavePhase = 1;
  private roundElapsed = 0;
  private spawnTimer = 0.4;

  // Post-boss grace window so player can proudly lasso the Mega-Gift into the sleigh
  private bossDefeatedAt: number | null = null;

  // Aurora fireworks show after round completion
  private fireworksRemaining = 0;
  private fireworkNextBurst = 0;
  private fireworks = createWinterLayout([]).fireworks;

  private onRoundFinished?: (result: RoundResult) => void;

  constructor(deps: {
    bus: EventBus;
    stateMachine: StateMachine;
    goblins: GoblinManager;
    gifts: GiftManager;
    boss: SnowmanBoss;
    lasso: StarLasso;
    sleigh: Sleigh;
    score: ScoreManager;
    particles: ParticleBurstPool;
  }) {
    this.bus = deps.bus;
    this.stateMachine = deps.stateMachine;
    this.goblins = deps.goblins;
    this.gifts = deps.gifts;
    this.boss = deps.boss;
    this.lasso = deps.lasso;
    this.sleigh = deps.sleigh;
    this.score = deps.score;
    this.particles = deps.particles;

    this.bus.on('boss:defeated', () => {
      if (!this.running) return;
      this.bossDefeatedAt = this.roundElapsed;
      this.fireworksRemaining = 5.5;
      this.fireworkNextBurst = 0.05;
    });

    this.bus.on('gift:saved', ({ giftType }) => {
      if (!this.running) return;
      if (giftType === 'mega') {
        // Let the player enjoy a quick celebration burst, then conclude cleanly
        this.finishRound();
      }
    });
  }

  public setRoundFinishedHandler(cb: (result: RoundResult) => void): void {
    this.onRoundFinished = cb;
  }

  public setLayout(layout: PlayLayout): void {
    this.fireworks = layout.fireworks;
  }

  public setDifficulty(difficulty: DifficultyId): void {
    this.difficulty = difficulty;
    this.goblins.setDifficulty(difficulty);
    this.lasso.setDifficulty(difficulty);
    this.score.setDifficulty(difficulty);
  }

  public isRunning(): boolean {
    return this.running;
  }

  public getPhase(): WavePhase {
    return this.phase;
  }

  public getPhaseLabel(): string {
    if (this.phase === 1) return i18n.t.wave1Label;
    if (this.phase === 2) return i18n.t.wave2Label;
    return i18n.t.wave3Label;
  }

  public getTimeRemainingSeconds(): number {
    const remaining =
      this.bossDefeatedAt !== null
        ? this.getGraceRemainingSeconds()
        : TOTAL_ROUND_DURATION - this.roundElapsed;
    return Math.max(0, remaining);
  }

  public startNewRound(clearSleigh = true): void {
    this.running = true;
    this.phase = 1;
    this.roundElapsed = 0;
    this.spawnTimer = 0.4;
    this.bossDefeatedAt = null;
    this.fireworksRemaining = 0;

    this.goblins.clearAll();
    this.goblins.setBossExpected(false);
    this.gifts.clearAll();
    this.boss.reset();
    this.lasso.resetCounters();
    this.lasso.setEnabled(true);
    this.score.reset();
    if (clearSleigh) {
      this.sleigh.clearSavedGifts();
    }

    this.stateMachine.transition('PLAYING');
    this.bus.emit('wave:changed', { phase: 1, label: this.getPhaseLabel() });

    // Immediate lively opening trio
    this.goblins.spawnGoblin('runner', false);
    this.goblins.spawnGoblin('peeker', false);
  }

  public stopRound(): void {
    this.running = false;
    this.goblins.clearAll();
    this.gifts.clearAll();
    this.boss.reset();
    this.lasso.setEnabled(false);
  }

  /** Jump directly to Phase 3 (Giant Snowman Boss) for quick testing or boss practice. */
  public skipToBoss(): void {
    if (!this.running) {
      this.startNewRound(true);
    }
    if (this.bossDefeatedAt !== null || (this.phase === 3 && this.boss.isActive())) return;

    this.roundElapsed = PHASE_1_DURATION + PHASE_2_DURATION;
    this.enterPhase(3);
  }

  public update(dt: number): void {
    this.updateFireworks(dt);

    if (!this.running) return;
    this.roundElapsed += dt;

    // Phase progression
    if (this.phase === 1 && this.roundElapsed >= PHASE_1_DURATION) {
      this.enterPhase(2);
    } else if (this.phase === 2 && this.roundElapsed >= PHASE_1_DURATION + PHASE_2_DURATION) {
      this.enterPhase(3);
    }

    this.goblins.setBossExpected(
      this.roundElapsed >= PHASE_1_DURATION + PHASE_2_DURATION - BOSS_ANNOUNCE_DURATION
    );
    // Spawn goblins tailored to the active phase & difficulty
    this.updateGoblinSpawning(dt);

    // A defeated boss leaves only the Mega-Gift grace period, even beyond the round time
    const timeUp =
      this.bossDefeatedAt !== null
        ? this.isGraceOver()
        : this.roundElapsed >= TOTAL_ROUND_DURATION;
    if (timeUp) {
      this.finishRound();
    }
  }

  private isGraceOver(): boolean {
    const remaining = this.getGraceRemainingSeconds();
    if (remaining > 0) return false;
    // A throw just before the deadline still gets the chance to land
    return remaining <= -MEGA_GIFT_LANDING_DURATION || !this.lasso.isMegaGiftOnItsWay();
  }

  private getGraceRemainingSeconds(): number {
    if (this.bossDefeatedAt === null) return 0;
    return this.bossDefeatedAt + MEGA_GIFT_GRACE_DURATION - this.roundElapsed;
  }

  private enterPhase(nextPhase: WavePhase): void {
    this.phase = nextPhase;
    this.bus.emit('wave:changed', { phase: nextPhase, label: this.getPhaseLabel() });

    if (nextPhase === 2) {
      // Kick off Phase 2 with a golden sledder!
      this.goblins.spawnGoblin('sledder', true);
    } else if (nextPhase === 3) {
      this.stateMachine.transition('BOSS');
      this.boss.spawn(this.difficulty);
    }
  }

  private updateGoblinSpawning(dt: number): void {
    // Pause new goblin spawns once the boss is already defeated so the Mega-Gift shines
    if (this.bossDefeatedAt !== null) return;

    const isPro = this.difficulty === 'pro';
    let maxActive = 3;
    let interval = 2.6;
    let goldenChance = 0.16;

    if (this.phase === 1) {
      maxActive = isPro ? 4 : 3;
      interval = isPro ? 2.1 : 2.8;
      goldenChance = 0.16;
    } else if (this.phase === 2) {
      maxActive = isPro ? 5 : 4;
      interval = isPro ? 1.55 : 2.15;
      goldenChance = 0.3;
    } else {
      // Phase 3: lighter goblin support alongside the Giant Snowman Boss
      maxActive = isPro ? 3 : 2;
      interval = isPro ? 2.8 : 3.6;
      goldenChance = 0.38;
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer > 0 || this.goblins.getActiveCount() >= maxActive) return;

    this.spawnTimer = interval;
    const roll = Math.random();
    let kind: GoblinKind;

    if (this.phase === 1) {
      kind = roll < 0.62 ? 'runner' : roll < 0.88 ? 'peeker' : 'sledder';
    } else if (this.phase === 2) {
      kind = roll < 0.45 ? 'sledder' : roll < 0.78 ? 'runner' : 'peeker';
    } else {
      kind = roll < 0.5 ? 'sledder' : 'runner';
    }

    this.goblins.spawnGoblin(kind, Math.random() < goldenChance);
  }

  private finishRound(): void {
    if (!this.running) return;
    this.running = false;
    this.goblins.clearAll();
    this.boss.reset();
    this.lasso.setEnabled(false);

    // Launch celebratory Aurora Fireworks show!
    this.fireworksRemaining = 7.5;
    this.fireworkNextBurst = 0.05;
    this.sleigh.pulseCelebrate();

    const result = this.score.buildRoundResult();
    this.stateMachine.transition('ROUND_END');
    this.bus.emit('round:finished', {
      score: result.score,
      giftsSaved: result.giftsSaved,
      bossDefeated: result.bossDefeated,
    });

    this.onRoundFinished?.(result);
  }

  private updateFireworks(dt: number): void {
    if (this.fireworksRemaining <= 0) return;
    this.fireworksRemaining = Math.max(0, this.fireworksRemaining - dt);
    this.fireworkNextBurst -= dt;

    if (this.fireworkNextBurst <= 0) {
      this.fireworkNextBurst = 0.42 + Math.random() * 0.28;
      const { min, max, strength, bursts } = this.fireworks;
      for (let i = 0; i < bursts; i++) {
        const burstPos = new THREE.Vector3(
          THREE.MathUtils.lerp(min.x, max.x, Math.random()),
          THREE.MathUtils.lerp(min.y, max.y, Math.random()),
          THREE.MathUtils.lerp(max.z, min.z, Math.random())
        );
        this.particles.burst(burstPos, Math.random() < 0.5 ? 'turbo' : 'gold', 24, strength);
      }
      this.sleigh.pulseCelebrate();
    }
  }
}
