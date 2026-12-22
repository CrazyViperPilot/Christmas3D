import { DifficultyId } from '../core/Config';
import type { RoundResult, StickerId } from '../core/types';
import { i18n } from '../i18n';
import { localizeDefaultName } from './defaultNames';
import {
  defaultPlayerName,
  GameMode,
  HighscoreEntry,
  newProfile,
  normalizeSave,
  PersistedData,
  PlayerProfile,
  TeamProgress,
} from './saveFormat';

export * from './saveFormat';

/** Limit for new profiles. Older saves may hold more; the menu pages through all of them. */
export const MAX_PROFILES = 12;

const STORAGE_KEY = 'operation_nordpol_save_v1';

/**
 * Persistent browser/Quest localStorage store for player profiles,
 * per-difficulty highscores, and the Sisters Team Sleigh ("Schwestern-Team-Modus").
 */
export class ProfileStore {
  private data: PersistedData;

  constructor() {
    this.data = this.load();
    this.localizeDefaultNames();
    i18n.onChange(() => this.localizeDefaultNames());
  }

  public getProfiles(): readonly PlayerProfile[] {
    return this.data.profiles;
  }

  public getActivePlayer(): PlayerProfile {
    const found = this.data.profiles.find((p) => p.id === this.data.activePlayerId);
    if (found) return found;
    return this.data.profiles[0];
  }

  public setActivePlayer(playerId: string): PlayerProfile {
    const found = this.data.profiles.find((p) => p.id === playerId);
    if (found) {
      this.data.activePlayerId = found.id;
      this.save();
      return found;
    }
    return this.getActivePlayer();
  }

  public getNextPlayer(currentId?: string): PlayerProfile {
    const profiles = this.data.profiles;
    if (profiles.length <= 1) return this.getActivePlayer();
    const id = currentId ?? this.data.activePlayerId;
    const idx = profiles.findIndex((p) => p.id === id);
    const nextIdx = idx === -1 ? 0 : (idx + 1) % profiles.length;
    return profiles[nextIdx];
  }

  /** Adds a profile and makes it active; returns null when all places are taken. */
  public createPlayer(
    rawName: string,
    icon?: string,
    color?: string,
    preferredDifficulty: DifficultyId = 'snowflake'
  ): PlayerProfile | null {
    const idx = this.data.profiles.length;
    if (idx >= MAX_PROFILES) return null;

    const id = `player-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    const base = newProfile(id, rawName.trim().slice(0, 14) || defaultPlayerName(idx), idx);
    const profile: PlayerProfile = {
      ...base,
      icon: icon ?? base.icon,
      color: color ?? base.color,
      preferredDifficulty,
    };

    this.data.profiles.push(profile);
    this.data.activePlayerId = profile.id;
    this.save();
    return profile;
  }

  public updatePlayer(
    playerId: string,
    patch: Partial<
      Pick<PlayerProfile, 'name' | 'icon' | 'color' | 'preferredDifficulty' | 'handedness'>
    >
  ): PlayerProfile | null {
    const profile = this.data.profiles.find((p) => p.id === playerId);
    if (!profile) return null;

    if (patch.name !== undefined) {
      const cleaned = patch.name.trim().slice(0, 14);
      if (cleaned.length > 0) profile.name = cleaned;
    }
    if (patch.icon !== undefined) profile.icon = patch.icon;
    if (patch.color !== undefined) profile.color = patch.color;
    if (patch.preferredDifficulty !== undefined) {
      profile.preferredDifficulty = patch.preferredDifficulty;
    }
    if (patch.handedness !== undefined) profile.handedness = patch.handedness;

    this.save();
    return profile;
  }

  /** Puts stickers into a player's album and returns only those she did not have yet. */
  public unlockStickers(playerId: string, ids: StickerId[]): StickerId[] {
    const profile = this.data.profiles.find((p) => p.id === playerId);
    if (!profile) return [];
    const added = [...new Set(ids)].filter((id) => !profile.stickers.includes(id));
    if (added.length > 0) {
      profile.stickers.push(...added);
      profile.newStickers.push(...added);
      this.save();
    }
    return added;
  }

  /** Call once she has seen her album: from now on none of her stickers counts as new. */
  public markStickersSeen(playerId: string): void {
    const profile = this.data.profiles.find((p) => p.id === playerId);
    if (!profile || profile.newStickers.length === 0) return;
    profile.newStickers = [];
    this.save();
  }

  /** Removes a profile but keeps its entries on the leaderboard. The last profile stays. */
  public deletePlayer(playerId: string): boolean {
    if (this.data.profiles.length <= 1) return false;
    const idx = this.data.profiles.findIndex((p) => p.id === playerId);
    if (idx === -1) return false;

    this.data.profiles.splice(idx, 1);
    if (this.data.activePlayerId === playerId) {
      this.data.activePlayerId = this.data.profiles[0].id;
    }
    this.save();
    return true;
  }

  public getGameMode(): GameMode {
    return this.data.gameMode;
  }

  public setGameMode(mode: GameMode): void {
    this.data.gameMode = mode;
    this.save();
  }

  public getTeamProgress(): TeamProgress {
    const { teamProgress } = this.data;
    return {
      ...teamProgress,
      contributors: [...teamProgress.contributors],
      contributorIds: [...teamProgress.contributorIds],
    };
  }

  /** Everyone who has played for the current team sleigh and still has a profile. */
  public getTeamContributors(): PlayerProfile[] {
    const { contributorIds } = this.data.teamProgress;
    return this.data.profiles.filter((p) => contributorIds.includes(p.id));
  }

  /** True from the round that filled the team sleigh until it is emptied; always false when playing solo. */
  public isTeamGoalReached(): boolean {
    const { giftsSaved, goal } = this.data.teamProgress;
    return this.data.gameMode === 'team' && giftsSaved >= goal;
  }

  public resetTeamSleigh(): void {
    this.data.teamProgress.giftsSaved = 0;
    this.data.teamProgress.contributors = [];
    this.data.teamProgress.contributorIds = [];
    this.save();
  }

  public getHighscores(difficulty: DifficultyId | 'all' = 'all', limit = 8): HighscoreEntry[] {
    const filtered =
      difficulty === 'all'
        ? this.data.highscores
        : this.data.highscores.filter((h) => h.difficulty === difficulty);
    return filtered.slice(0, limit);
  }

  public getPersonalBest(player: PlayerProfile, difficulty: DifficultyId): number {
    return difficulty === 'pro' ? player.bestScorePro : player.bestScoreSnowflake;
  }

  /**
   * Records a finished round for the active player, updates personal bests,
   * inserts into the difficulty leaderboard, and advances Team Sleigh progress.
   */
  public recordRoundResult(result: RoundResult): {
    isNewPersonalBest: boolean;
    teamGoalReachedNow: boolean;
    player: PlayerProfile;
  } {
    const player = this.getActivePlayer();
    const prevBest = this.getPersonalBest(player, result.difficulty);
    const isNewPersonalBest = result.score > prevBest && result.score > 0;

    if (result.difficulty === 'pro') {
      player.bestScorePro = Math.max(player.bestScorePro, result.score);
    } else {
      player.bestScoreSnowflake = Math.max(player.bestScoreSnowflake, result.score);
    }

    player.totalGiftsSaved += result.giftsSaved;
    player.roundsPlayed += 1;

    const entry: HighscoreEntry = {
      id: `hs-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      playerId: player.id,
      playerName: player.name,
      icon: player.icon,
      color: player.color,
      score: result.score,
      giftsSaved: result.giftsSaved,
      difficulty: result.difficulty,
      awardId: result.awardId,
      dateIso: new Date().toISOString(),
    };

    this.data.highscores.push(entry);
    this.data.highscores.sort((a, b) => b.score - a.score);

    // Keep top 12 per difficulty so storage stays compact forever
    const keptSnowflake = this.data.highscores.filter((h) => h.difficulty === 'snowflake').slice(0, 12);
    const keptPro = this.data.highscores.filter((h) => h.difficulty === 'pro').slice(0, 12);
    this.data.highscores = [...keptSnowflake, ...keptPro].sort((a, b) => b.score - a.score);

    let teamGoalReachedNow = false;
    if (this.data.gameMode === 'team') {
      const wasBelow = this.data.teamProgress.giftsSaved < this.data.teamProgress.goal;
      this.data.teamProgress.giftsSaved += result.giftsSaved;
      if (!this.data.teamProgress.contributors.includes(player.name)) {
        this.data.teamProgress.contributors.push(player.name);
      }
      if (!this.data.teamProgress.contributorIds.includes(player.id)) {
        this.data.teamProgress.contributorIds.push(player.id);
      }
      if (wasBelow && this.data.teamProgress.giftsSaved >= this.data.teamProgress.goal) {
        teamGoalReachedNow = true;
        this.data.teamProgress.completedCount += 1;
      }
    }

    this.save();
    return { isNewPersonalBest, teamGoalReachedNow, player };
  }

  private localizeDefaultNames(): void {
    const { profiles, highscores, teamProgress } = this.data;
    for (const p of profiles) p.name = localizeDefaultName(p.name);
    for (const h of highscores) h.playerName = localizeDefaultName(h.playerName);
    teamProgress.contributors = teamProgress.contributors.map(localizeDefaultName);
  }

  private load(): PersistedData {
    let raw: unknown = null;
    try {
      raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
    } catch {
      // Storage unavailable or not readable: start with default profiles
    }
    return normalizeSave(raw);
  }

  private save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore quota / privacy mode errors cleanly
    }
  }
}
