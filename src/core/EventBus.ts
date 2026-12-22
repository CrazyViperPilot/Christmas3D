import type { PlayerProfile, RoundResult } from './types';

export type GameEventMap = {
  'xr:session-start': { mode: 'vr' | 'ar' };
  'xr:session-end': void;
  'state:changed': { from: string; to: string };
  'input:handedness-changed': { handedness: 'right' | 'left' };
  'ui:click': void;
  'snowball:fired': { isTurbo: boolean };
  'lasso:grab': { isGolden: boolean };
  'lasso:throw': void;
  'target:hit': { targetId: string; totalHits: number; worldX: number; worldY: number; worldZ: number };
  'goblin:hit': { goblinId: string; isGolden: boolean; worldX: number; worldY: number; worldZ: number };
  'goblin:escaped': { worldX: number; worldY: number; worldZ: number };
  'star:appeared': void;
  'star:caught': void;
  'sticker:unlocked': { ids: string[] };
  'gift:saved': { giftType: 'normal' | 'gold' | 'mega'; points: number; totalSaved: number };
  'combo:changed': { combo: number };
  'wave:changed': { phase: 1 | 2 | 3; label: string };
  'boss:spawned': void;
  'boss:hit': { hpRemaining: number; maxHp: number; stage: number; stagePopped: boolean };
  'boss:defeated': { bonusPoints: number };
  'round:finished': { score: number; giftsSaved: number; bossDefeated: boolean };
  /** Last step of a round: the result is stored in `player` and the summary is already open. */
  'round:recorded': { player: PlayerProfile; result: RoundResult; teamGoalReachedNow: boolean };
};

type Listener<T> = (payload: T) => void;

export class EventBus {
  private readonly listeners = new Map<keyof GameEventMap, Set<Listener<unknown>>>();

  public on<K extends keyof GameEventMap>(event: K, listener: Listener<GameEventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<unknown>);
    return () => this.off(event, listener);
  }

  public off<K extends keyof GameEventMap>(event: K, listener: Listener<GameEventMap[K]>): void {
    this.listeners.get(event)?.delete(listener as Listener<unknown>);
  }

  public emit<K extends keyof GameEventMap>(
    event: K,
    ...args: GameEventMap[K] extends void ? [] : [GameEventMap[K]]
  ): void {
    const set = this.listeners.get(event);
    if (!set) return;
    const payload = args[0];
    for (const listener of set) {
      listener(payload);
    }
  }
}
