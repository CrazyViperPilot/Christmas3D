import { DifficultyId } from '../core/Config';
import type { RoundResult } from '../gameplay/ScoreManager';

export type GameMode = 'solo' | 'team';

export interface PlayerProfile {
  id: string;
  name: string;
  color: string;
  icon: string;
  preferredDifficulty: DifficultyId;
  bestScoreSnowflake: number;
  bestScorePro: number;
  totalGiftsSaved: number;
  roundsPlayed: number;
}

export interface HighscoreEntry {
  id: string;
  playerId: string;
  playerName: string;
  icon: string;
  color: string;
  score: number;
  giftsSaved: number;
  difficulty: DifficultyId;
  awardTitle: string;
  dateIso: string;
}

export interface TeamProgress {
  giftsSaved: number;
  goal: number;
  contributors: string[];
  completedCount: number;
}

interface PersistedData {
  version: 1;
  profiles: PlayerProfile[];
  activePlayerId: string;
  gameMode: GameMode;
  highscores: HighscoreEntry[];
  teamProgress: TeamProgress;
}

export const PLAYER_ICONS = ['❄️', '⭐', '🦌', '🍬', '💖', '👑'] as const;
export const PLAYER_COLORS = [
  '#ff6b9d',
  '#38b6ff',
  '#ffd166',
  '#6ef3d6',
  '#b388ff',
  '#ff9f1c',
] as const;

const STORAGE_KEY = 'operation_nordpol_save_v1';
const TEAM_DEFAULT_GOAL = 25;

/**
 * Persistent browser/Quest localStorage store for player profiles,
 * per-difficulty highscores, and the Sisters Team Sleigh ("Schwestern-Team-Modus").
 */
export class ProfileStore {
  private data: PersistedData;

  constructor() {
    this.data = this.load();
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

  public createPlayer(
    rawName: string,
    icon?: string,
    color?: string,
    preferredDifficulty: DifficultyId = 'snowflake'
  ): PlayerProfile {
    const trimmed = rawName.trim().slice(0, 14) || `Spielerin ${this.data.profiles.length + 1}`;
    const idx = this.data.profiles.length;
    const profile: PlayerProfile = {
      id: `player-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: trimmed,
      icon: icon ?? PLAYER_ICONS[idx % PLAYER_ICONS.length],
      color: color ?? PLAYER_COLORS[idx % PLAYER_COLORS.length],
      preferredDifficulty,
      bestScoreSnowflake: 0,
      bestScorePro: 0,
      totalGiftsSaved: 0,
      roundsPlayed: 0,
    };

    this.data.profiles.push(profile);
    this.data.activePlayerId = profile.id;
    this.save();
    return profile;
  }

  public updatePlayer(
    playerId: string,
    patch: Partial<Pick<PlayerProfile, 'name' | 'icon' | 'color' | 'preferredDifficulty'>>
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

    this.save();
    return profile;
  }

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
    return { ...this.data.teamProgress, contributors: [...this.data.teamProgress.contributors] };
  }

  public resetTeamSleigh(): void {
    this.data.teamProgress.giftsSaved = 0;
    this.data.teamProgress.contributors = [];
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
      awardTitle: result.award.title,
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
      if (wasBelow && this.data.teamProgress.giftsSaved >= this.data.teamProgress.goal) {
        teamGoalReachedNow = true;
        this.data.teamProgress.completedCount += 1;
      }
    }

    this.save();
    return { isNewPersonalBest, teamGoalReachedNow, player };
  }

  private load(): PersistedData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedData>;
        if (parsed.version === 1 && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
          return {
            version: 1,
            profiles: parsed.profiles,
            activePlayerId: parsed.activePlayerId ?? parsed.profiles[0].id,
            gameMode: parsed.gameMode === 'team' ? 'team' : 'solo',
            highscores: Array.isArray(parsed.highscores) ? parsed.highscores : [],
            teamProgress: parsed.teamProgress ?? {
              giftsSaved: 0,
              goal: TEAM_DEFAULT_GOAL,
              contributors: [],
              completedCount: 0,
            },
          };
        }
      }
    } catch {
      // Fallback cleanly to defaults if storage is unavailable
    }

    const defaultProfiles: PlayerProfile[] = [
      {
        id: 'player-sister-1',
        name: 'Spielerin 1',
        color: '#ff6b9d',
        icon: '❄️',
        preferredDifficulty: 'snowflake',
        bestScoreSnowflake: 0,
        bestScorePro: 0,
        totalGiftsSaved: 0,
        roundsPlayed: 0,
      },
      {
        id: 'player-sister-2',
        name: 'Spielerin 2',
        color: '#38b6ff',
        icon: '⭐',
        preferredDifficulty: 'pro',
        bestScoreSnowflake: 0,
        bestScorePro: 0,
        totalGiftsSaved: 0,
        roundsPlayed: 0,
      },
    ];

    return {
      version: 1,
      profiles: defaultProfiles,
      activePlayerId: defaultProfiles[0].id,
      gameMode: 'solo',
      highscores: [],
      teamProgress: {
        giftsSaved: 0,
        goal: TEAM_DEFAULT_GOAL,
        contributors: [],
        completedCount: 0,
      },
    };
  }

  private save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore quota / privacy mode errors cleanly
    }
  }
}
