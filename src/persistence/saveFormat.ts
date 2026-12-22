import type { DifficultyId } from '../core/Config';
import { i18n } from '../core/I18n';

export type GameMode = 'solo' | 'team';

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

export interface PersistedData {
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

const TEAM_DEFAULT_GOAL = 25;

type RawRecord = Record<string, unknown>;

/** Fallback name such as "Spielerin 3" in the language chosen right now. */
export function defaultPlayerName(index: number): string {
  return `${i18n.t.defaultPlayerPrefix} ${index + 1}`;
}

/** A profile without any records; icon and color follow the position in the list. */
export function newProfile(id: string, name: string, index: number): PlayerProfile {
  return {
    id,
    name,
    color: PLAYER_COLORS[index % PLAYER_COLORS.length],
    icon: PLAYER_ICONS[index % PLAYER_ICONS.length],
    preferredDifficulty: 'snowflake',
    handedness: 'right',
    bestScoreSnowflake: 0,
    bestScorePro: 0,
    totalGiftsSaved: 0,
    roundsPlayed: 0,
  };
}

/**
 * Turns whatever was stored into a complete save. Every part is repaired on its own,
 * so one damaged field never costs a child her name or her records.
 */
export function normalizeSave(raw: unknown): PersistedData {
  const save = asRecord(raw);
  let profiles = normalizeProfiles(asArray(save.profiles));
  if (profiles.length === 0) {
    profiles = [
      newProfile('player-sister-1', defaultPlayerName(0), 0),
      { ...newProfile('player-sister-2', defaultPlayerName(1), 1), preferredDifficulty: 'pro' },
    ];
  }

  const team = asRecord(save.teamProgress);
  return {
    version: 1,
    profiles,
    activePlayerId: (profiles.find((p) => p.id === save.activePlayerId) ?? profiles[0]).id,
    gameMode: save.gameMode === 'team' ? 'team' : 'solo',
    highscores: normalizeHighscores(asArray(save.highscores)),
    teamProgress: {
      giftsSaved: asCount(team.giftsSaved),
      goal: asCount(team.goal) || TEAM_DEFAULT_GOAL,
      contributors: asArray(team.contributors).filter((c) => typeof c === 'string'),
      completedCount: asCount(team.completedCount),
    },
  };
}

function normalizeProfiles(list: unknown[]): PlayerProfile[] {
  const usedIds = new Set<string>();
  return list.filter(isRecord).map((p, i) => {
    let id = asText(p.id, '');
    if (!id || usedIds.has(id)) id = `player-restored-${i + 1}`;
    usedIds.add(id);

    const base = newProfile(id, asText(p.name, defaultPlayerName(i)), i);
    return {
      ...base,
      color: asText(p.color, base.color),
      icon: asText(p.icon, base.icon),
      preferredDifficulty: asDifficulty(p.preferredDifficulty),
      handedness: p.handedness === 'left' ? 'left' : 'right',
      bestScoreSnowflake: asCount(p.bestScoreSnowflake),
      bestScorePro: asCount(p.bestScorePro),
      totalGiftsSaved: asCount(p.totalGiftsSaved),
      roundsPlayed: asCount(p.roundsPlayed),
    };
  });
}

function normalizeHighscores(list: unknown[]): HighscoreEntry[] {
  return list
    .filter(isRecord)
    .filter((h) => asCount(h.score) > 0 || h.score === 0)
    .map((h, i) => ({
      id: asText(h.id, `hs-restored-${i + 1}`),
      playerId: asText(h.playerId, ''),
      playerName: asText(h.playerName, defaultPlayerName(0)),
      icon: asText(h.icon, PLAYER_ICONS[0]),
      color: asText(h.color, PLAYER_COLORS[0]),
      score: asCount(h.score),
      giftsSaved: asCount(h.giftsSaved),
      difficulty: asDifficulty(h.difficulty),
      awardTitle: asText(h.awardTitle, ''),
      dateIso: asText(h.dateIso, ''),
    }))
    .sort((a, b) => b.score - a.score);
}

function isRecord(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null;
}

function asRecord(value: unknown): RawRecord {
  return isRecord(value) ? value : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() !== '' ? value : fallback;
}

function asCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function asDifficulty(value: unknown): DifficultyId {
  return value === 'pro' ? 'pro' : 'snowflake';
}
