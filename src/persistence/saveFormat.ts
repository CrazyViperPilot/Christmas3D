import type { DifficultyId } from '../core/Config';
import {
  AWARD_IDS,
  type AwardId,
  type PlayerProfile,
  STICKER_IDS,
  type StickerId,
} from '../core/types';
import { i18n } from '../i18n';

export type { PlayerProfile } from '../core/types';

export type GameMode = 'solo' | 'team';

export interface HighscoreEntry {
  id: string;
  playerId: string;
  playerName: string;
  icon: string;
  color: string;
  score: number;
  giftsSaved: number;
  difficulty: DifficultyId;
  /** Missing in older saves, which stored the translated title instead. */
  awardId?: AwardId;
  dateIso: string;
}

export interface TeamProgress {
  giftsSaved: number;
  goal: number;
  contributors: string[];
  /** Profiles that have played for this sleigh. Names may repeat or change, ids do not. */
  contributorIds: string[];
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
    stickers: [],
    newStickers: [],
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

  const activeId = asId(save.activePlayerId);
  const team = asRecord(save.teamProgress);
  const contributors = asArray(team.contributors).filter((c) => typeof c === 'string');
  return {
    version: 1,
    profiles,
    activePlayerId: (profiles.find((p) => p.id === activeId) ?? profiles[0]).id,
    gameMode: save.gameMode === 'team' ? 'team' : 'solo',
    highscores: normalizeHighscores(asArray(save.highscores)),
    teamProgress: {
      giftsSaved: asCount(team.giftsSaved),
      goal: asCount(team.goal) || TEAM_DEFAULT_GOAL,
      contributors,
      contributorIds: normalizeContributorIds(team.contributorIds, contributors, profiles),
      completedCount: asCount(team.completedCount),
    },
  };
}

/** Older saves only know the names, so their ids are looked up once. */
function normalizeContributorIds(raw: unknown, names: string[], profiles: PlayerProfile[]): string[] {
  if (Array.isArray(raw)) return raw.map(asId).filter((id) => id !== '');
  return profiles.filter((p) => names.includes(p.name)).map((p) => p.id);
}

function normalizeProfiles(list: unknown[]): PlayerProfile[] {
  const records = list.filter(isRecord);
  const ids = repairIds(records, 'player-restored');
  return records.map((p, i) => {
    const base = newProfile(ids[i], asText(p.name, defaultPlayerName(i)), i);
    const stickers = asStickers(p.stickers);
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
      stickers,
      newStickers: asStickers(p.newStickers).filter((id) => stickers.includes(id)),
    };
  });
}

function normalizeHighscores(list: unknown[]): HighscoreEntry[] {
  const records = list.filter(isRecord).filter((h) => (toNumber(h.score) ?? -1) >= 0);
  const ids = repairIds(records, 'hs-restored');
  return records
    .map((h, i) => ({
      id: ids[i],
      playerId: asId(h.playerId),
      playerName: asText(h.playerName, defaultPlayerName(0)),
      icon: asText(h.icon, PLAYER_ICONS[0]),
      color: asText(h.color, PLAYER_COLORS[0]),
      score: asCount(h.score),
      giftsSaved: asCount(h.giftsSaved),
      difficulty: asDifficulty(h.difficulty),
      awardId: AWARD_IDS.find((id) => id === h.awardId),
      dateIso: asText(h.dateIso, ''),
    }))
    .sort((a, b) => b.score - a.score);
}

/** Keeps every stored id; missing and repeated ones get a new id that is not in use. */
function repairIds(records: RawRecord[], prefix: string): string[] {
  const stored = records.map((r) => asId(r.id));
  const taken = new Set(stored);
  let next = 1;
  return stored.map((id, i) => {
    if (id !== '' && stored.indexOf(id) === i) return id;
    while (taken.has(`${prefix}-${next}`)) next++;
    const repaired = `${prefix}-${next}`;
    taken.add(repaired);
    return repaired;
  });
}

function isRecord(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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

/** Ids may have been stored as numbers. An empty result means "no usable id". */
function asId(value: unknown): string {
  return typeof value === 'number' ? String(value) : asText(value, '');
}

/** Reads numbers, also when they were stored as text such as "900"; null for anything else. */
function toNumber(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function asCount(value: unknown): number {
  return Math.max(0, toNumber(value) ?? 0);
}

function asStickers(value: unknown): StickerId[] {
  const known = asArray(value).filter((id): id is StickerId => STICKER_IDS.includes(id as StickerId));
  return [...new Set(known)];
}

function asDifficulty(value: unknown): DifficultyId {
  return value === 'pro' ? 'pro' : 'snowflake';
}
