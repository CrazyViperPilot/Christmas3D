import { afterEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '../src/i18n';
import type { RoundResult } from '../src/core/types';
import { MAX_PROFILES, normalizeSave, ProfileStore } from '../src/persistence/ProfileStore';
import { MainMenuUI } from '../src/ui/MainMenuUI';

const STORAGE_KEY = 'operation_nordpol_save_v1';

afterEach(() => {
  vi.useRealTimers();
  i18n.setLanguage('de');
});

function roundResult(score: number): RoundResult {
  return { score, giftsSaved: 4, difficulty: 'pro', awardId: 'lasso-queen' } as RoundResult;
}

describe('normalizeSave', () => {
  it('ergänzt fehlende Teile, ohne Namen und Rekorde zu verlieren', () => {
    const s = normalizeSave({
      version: 1,
      profiles: [{ id: 'a', name: 'Ada', bestScorePro: 900 }],
      teamProgress: { giftsSaved: 3 },
    });
    expect(s.profiles[0]).toMatchObject({
      name: 'Ada',
      bestScorePro: 900,
      handedness: 'right',
      preferredDifficulty: 'snowflake',
    });
    expect(s.teamProgress).toEqual({
      giftsSaved: 3,
      goal: 25,
      contributors: [],
      contributorIds: [],
      completedCount: 0,
    });
  });

  it.each([null, 'kaputt', {}, { version: 1, profiles: [] }])(
    'startet mit Standardprofilen bei %j',
    (raw) => {
      expect(normalizeSave(raw).profiles).toHaveLength(2);
    }
  );

  it('behält einen vollständigen Spielstand unverändert', () => {
    const store = new ProfileStore();
    store.updatePlayer(store.getActivePlayer().id, { name: 'Zoë', handedness: 'left' });
    store.setGameMode('team');
    store.recordRoundResult(roundResult(700));
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(normalizeSave(saved)).toEqual(saved);
  });

  it('behält mehr als zwölf Profile aus alten Spielständen', () => {
    const profiles = Array.from({ length: 15 }, (_, i) => ({ id: `p${i}`, name: `Kind ${i}` }));
    expect(normalizeSave({ version: 1, profiles }).profiles).toHaveLength(15);
  });

  it('verwirft nur die kaputten Einträge', () => {
    const s = normalizeSave({
      version: 1,
      profiles: [null, { id: 'a', name: 'Ada', roundsPlayed: 'x' }, { id: 'a', name: 'Bea' }, { name: 7 }],
      activePlayerId: 'weg',
      highscores: [null, { score: 'viel' }, { playerName: 'Ada', score: 50 }, { playerName: 'Bea', score: 90 }],
      teamProgress: { goal: 0, contributors: ['Ada', null] },
    });
    expect(s.profiles.map((p) => p.name)).toEqual(['Ada', 'Bea', 'Spielerin 3']);
    expect(new Set(s.profiles.map((p) => p.id)).size).toBe(3);
    expect(s.profiles[0].roundsPlayed).toBe(0);
    expect(s.activePlayerId).toBe('a');
    expect(s.highscores.map((h) => [h.playerName, h.score])).toEqual([['Bea', 90], ['Ada', 50]]);
    expect(s.teamProgress).toMatchObject({ goal: 25, contributors: ['Ada'] });
  });

  it('liest Zahlen, die als Text gespeichert sind', () => {
    const s = normalizeSave({
      version: 1,
      profiles: [{ id: 'a', name: 'Ada', bestScorePro: '900', roundsPlayed: ' ' }],
      highscores: [{ playerName: 'Ada', score: '900' }, { playerName: 'Bea', score: '' }],
      teamProgress: { giftsSaved: '7', goal: '30' },
    });
    expect(s.profiles[0]).toMatchObject({ bestScorePro: 900, roundsPlayed: 0 });
    expect(s.highscores.map((h) => [h.playerName, h.score])).toEqual([['Ada', 900]]);
    expect(s.teamProgress).toMatchObject({ giftsSaved: 7, goal: 30 });
  });

  it('vergibt beim Reparieren keine Kennung, die schon gespeichert ist', () => {
    const s = normalizeSave({
      version: 1,
      profiles: [{ name: 'Ada' }, { id: 'player-restored-1', name: 'Bea' }, { name: 'Cleo' }],
      activePlayerId: 'player-restored-1',
    });
    const ids = s.profiles.map((p) => p.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids[1]).toBe('player-restored-1');
    expect(s.activePlayerId).toBe(ids[1]);
  });

  it('nimmt Kennungen auch als Zahl an', () => {
    const s = normalizeSave({
      version: 1,
      profiles: [{ id: 1, name: 'Ada' }, { id: 2, name: 'Bea' }],
      activePlayerId: 2,
      highscores: [{ id: 5, playerId: 2, playerName: 'Bea', score: 90 }],
    });
    expect(s.profiles.map((p) => p.id)).toEqual(['1', '2']);
    expect(s.activePlayerId).toBe('2');
    expect(s.highscores[0]).toMatchObject({ id: '5', playerId: '2' });
  });

  it('hält Listen nicht für Profile oder Rekorde', () => {
    const s = normalizeSave({ version: 1, profiles: [[], { id: 'a', name: 'Ada' }], highscores: [[]] });
    expect(s.profiles.map((p) => p.name)).toEqual(['Ada']);
    expect(s.highscores).toEqual([]);
  });

  it('rettet die Bestenliste, auch wenn die Profile fehlen', () => {
    const s = normalizeSave({ version: 1, highscores: [{ playerName: 'Ada', score: 50 }] });
    expect(s.highscores).toHaveLength(1);
  });
});

describe('ProfileStore', () => {
  it('spielt mit beschädigtem Spielstand eine Team-Runde', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        profiles: [{ id: 'a', name: 'Ada' }],
        gameMode: 'team',
        teamProgress: { giftsSaved: 3 },
      })
    );
    const store = new ProfileStore();
    store.recordRoundResult(roundResult(700));
    expect(store.getTeamProgress()).toMatchObject({ giftsSaved: 7, contributors: ['Ada'] });
  });

  it('startet auch bei unlesbarem Speicherinhalt', () => {
    localStorage.setItem(STORAGE_KEY, '{"version":1,');
    expect(new ProfileStore().getProfiles()).toHaveLength(2);
  });

  it('legt höchstens 12 Profile an', () => {
    const store = new ProfileStore();
    for (let i = 0; i < 10; i++) expect(store.createPlayer(`Kind ${i}`)).not.toBeNull();
    const active = store.getActivePlayer().id;
    expect(store.createPlayer('Kind 11')).toBeNull();
    expect(store.getProfiles()).toHaveLength(MAX_PROFILES);
    expect(store.getActivePlayer().id).toBe(active);
  });

  it('benennt Standardprofile in der gewählten Sprache', () => {
    i18n.setLanguage('pl');
    const store = new ProfileStore();
    expect(store.getProfiles().map((p) => p.name)).toEqual(['Graczka 1', 'Graczka 2']);
    expect(store.createPlayer('  ')?.name).toBe('Graczka 3');
  });

  it('merkt sich die Wurfhand je Profil', () => {
    const store = new ProfileStore();
    const [first, second] = store.getProfiles();
    store.updatePlayer(second.id, { handedness: 'left' });
    const reloaded = new ProfileStore().getProfiles();
    expect(reloaded.map((p) => p.handedness)).toEqual(['right', 'left']);
    expect(first.handedness).toBe('right');
  });

  it('behält beim Löschen die Bestenliste und wählt ein vorhandenes Profil', () => {
    const store = new ProfileStore();
    const ada = store.createPlayer('Ada')!;
    store.recordRoundResult(roundResult(700));
    expect(store.deletePlayer(ada.id)).toBe(true);

    const reloaded = new ProfileStore();
    expect(reloaded.getProfiles()).toContain(reloaded.getActivePlayer());
    expect(reloaded.getHighscores('pro')[0]).toMatchObject({ playerName: 'Ada', score: 700 });
  });
});

describe('MainMenuUI', () => {
  function openMenu(profileCount: number) {
    const store = new ProfileStore();
    while (store.getProfiles().length < profileCount) {
      store.createPlayer(`Kind ${store.getProfiles().length + 1}`);
    }
    const onDifficultyChanged = vi.fn();
    const menu = new MainMenuUI(store, {
      onStartRound: vi.fn(),
      onOpenNewPlayerKeyboard: vi.fn(),
      onOpenRenameKeyboard: vi.fn(),
      onDifficultyChanged,
      onModeChanged: vi.fn(),
      onToggleHandedness: () => 'right',
      onToggleMute: () => false,
      onResetTeamSleigh: vi.fn(),
    });
    const buttons = () => (menu.panel as any).buttons as { id: string; onClick: () => void }[];
    const has = (id: string) => buttons().some((b) => b.id === id);
    const click = (id: string) => buttons().find((b) => b.id === id)!.onClick();
    const cards = () => buttons().filter((b) => b.id.startsWith('profile-'));
    return { store, menu, onDifficultyChanged, has, click, cards };
  }

  it('zeigt bei sieben Profilen die Karte des aktiven Profils', () => {
    const { store, has, cards } = openMenu(7);
    expect(has(`profile-${store.getActivePlayer().id}`)).toBe(true);
    expect(cards()).toHaveLength(1);
  });

  it('blättert durch alle Profile und kehrt beim Öffnen zum aktiven zurück', () => {
    const { store, menu, has, click, cards } = openMenu(7);
    click('btn-page-next');
    expect(cards()).toHaveLength(6);
    expect(has(`profile-${store.getActivePlayer().id}`)).toBe(false);
    click('btn-page-prev');
    expect(cards()).toHaveLength(1);
    click('btn-page-next');
    menu.refresh();
    expect(has(`profile-${store.getActivePlayer().id}`)).toBe(true);
  });

  it('braucht bis sechs Profile keine Blätterknöpfe', () => {
    const { has } = openMenu(6);
    expect(has('btn-page-next')).toBe(false);
    expect(has('btn-page-prev')).toBe(false);
  });

  it('bietet bei vollem Bestand kein neues Profil an', () => {
    expect(openMenu(11).has('btn-add-player')).toBe(true);
    localStorage.clear();
    expect(openMenu(12).has('btn-add-player')).toBe(false);
  });

  it('löscht erst beim zweiten Druck', () => {
    vi.useFakeTimers();
    const { store, onDifficultyChanged, click, has } = openMenu(3);
    const removed = store.getActivePlayer().id;
    click('btn-delete-player');
    expect(store.getProfiles()).toHaveLength(3);
    vi.advanceTimersByTime(400);
    click('btn-delete-player');
    expect(store.getProfiles().map((p) => p.id)).not.toContain(removed);
    expect(has(`profile-${store.getActivePlayer().id}`)).toBe(true);
    // The new active player may prefer another level; the game has to follow.
    expect(onDifficultyChanged).toHaveBeenCalledWith(store.getActivePlayer().preferredDifficulty);
  });

  it('löscht nicht bei einem versehentlichen Doppeldruck', () => {
    vi.useFakeTimers();
    const { store, click } = openMenu(3);
    click('btn-delete-player');
    vi.advanceTimersByTime(399);
    click('btn-delete-player');
    expect(store.getProfiles()).toHaveLength(3);
    vi.advanceTimersByTime(1);
    click('btn-delete-player');
    expect(store.getProfiles()).toHaveLength(2);
  });

  it('vergisst die Löschfrage nach drei Sekunden', () => {
    vi.useFakeTimers();
    const { store, click } = openMenu(3);
    click('btn-delete-player');
    vi.advanceTimersByTime(3001);
    click('btn-delete-player');
    expect(store.getProfiles()).toHaveLength(3);
    vi.advanceTimersByTime(2900);
    click('btn-delete-player');
    expect(store.getProfiles()).toHaveLength(2);
  });

  it('fragt nach einem Profilwechsel neu', () => {
    vi.useFakeTimers();
    const { store, click } = openMenu(3);
    const [first, , third] = store.getProfiles().map((p) => p.id);
    click('btn-delete-player');
    click(`profile-${first}`);
    click(`profile-${third}`);
    vi.advanceTimersByTime(500);
    click('btn-delete-player');
    expect(store.getProfiles()).toHaveLength(3);
  });

  it('lässt das letzte Profil nicht löschen', () => {
    const { store, menu, has } = openMenu(2);
    store.deletePlayer(store.getActivePlayer().id);
    menu.refresh();
    expect(has('btn-delete-player')).toBe(false);
  });
});

describe('Texte', () => {
  it.each(['de', 'pl'] as const)('kommen ohne Fachjargon aus (%s)', (lang) => {
    i18n.setLanguage(lang);
    const texts = Object.values(i18n.t).filter((text) => typeof text === 'string');
    expect(texts.filter((text) => /HTTPS|Mixed Reality|WebXR|Pass-and-Play/i.test(text))).toEqual([]);
  });
});
