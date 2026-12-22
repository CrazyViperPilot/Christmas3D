import { describe, expect, it, vi } from 'vitest';
import type { RoundResult } from '../src/gameplay/ScoreManager';
import { AlbumPanel, type AlbumTexts } from '../src/features/album/AlbumPanel';
import { evaluateStickers, STICKERS } from '../src/features/album/stickers';
import {
  normalizeSave,
  type PlayerProfile,
  ProfileStore,
  STICKER_IDS,
  type StickerId,
} from '../src/persistence/ProfileStore';

const STORAGE_KEY = 'operation_nordpol_save_v1';

interface Facts {
  player?: Partial<PlayerProfile>;
  result?: Partial<RoundResult>;
  teamGoalReachedNow?: boolean;
}

function earned({ player = {}, result = {}, teamGoalReachedNow = false }: Facts): StickerId[] {
  return evaluateStickers({
    player: { roundsPlayed: 0, totalGiftsSaved: 0, ...player } as PlayerProfile,
    result: {
      giftsSaved: 0,
      goldenGiftsSaved: 0,
      maxCombo: 0,
      bossDefeated: false,
      megaGiftSaved: false,
      ...result,
    } as RoundResult,
    teamGoalReachedNow,
  });
}

describe('evaluateStickers', () => {
  const cases: [StickerId, Facts, Facts][] = [
    ['first-round', { player: { roundsPlayed: 1 } }, { player: { roundsPlayed: 0 } }],
    ['first-gift', { result: { giftsSaved: 1 } }, { result: { giftsSaved: 0 } }],
    ['gifts-10', { result: { giftsSaved: 10 } }, { result: { giftsSaved: 9 } }],
    ['gifts-50', { player: { totalGiftsSaved: 50 } }, { player: { totalGiftsSaved: 49 } }],
    ['gold-1', { result: { goldenGiftsSaved: 1 } }, { result: { goldenGiftsSaved: 0 } }],
    ['gold-3', { result: { goldenGiftsSaved: 3 } }, { result: { goldenGiftsSaved: 2 } }],
    ['combo-5', { result: { maxCombo: 5 } }, { result: { maxCombo: 4 } }],
    ['combo-10', { result: { maxCombo: 10 } }, { result: { maxCombo: 9 } }],
    ['boss', { result: { bossDefeated: true } }, { result: { bossDefeated: false } }],
    ['mega', { result: { megaGiftSaved: true } }, { result: { megaGiftSaved: false } }],
    ['rounds-10', { player: { roundsPlayed: 10 } }, { player: { roundsPlayed: 9 } }],
    ['team', { teamGoalReachedNow: true }, { teamGoalReachedNow: false }],
  ];

  it.each(cases)('vergibt „%s“ genau ab der Grenze', (id, reached, justBelow) => {
    expect(earned(reached)).toContain(id);
    expect(earned(justBelow)).not.toContain(id);
  });

  it('prüft jeden Sticker des Albums', () => {
    expect(cases.map(([id]) => id)).toEqual([...STICKER_IDS]);
    expect(STICKERS.map((s) => s.id)).toEqual([...STICKER_IDS]);
  });

  it('zählt „Voller Schlitten“ nur innerhalb einer Runde', () => {
    expect(earned({ player: { totalGiftsSaved: 40 }, result: { giftsSaved: 4 } })).toEqual(['first-gift']);
  });
});

describe('Sticker im Spielstand', () => {
  it('meldet nur neue Sticker und behält sie nach dem Neuladen', () => {
    const store = new ProfileStore();
    const id = store.getActivePlayer().id;
    expect(store.unlockStickers(id, ['boss', 'first-round'])).toEqual(['boss', 'first-round']);
    expect(store.unlockStickers(id, ['boss', 'mega', 'mega'])).toEqual(['mega']);
    expect(store.unlockStickers(id, ['boss'])).toEqual([]);
    expect(new ProfileStore().getActivePlayer().stickers).toEqual(['boss', 'first-round', 'mega']);
  });

  it('führt für jedes Kind ein eigenes Album', () => {
    const store = new ProfileStore();
    const [first, second] = store.getProfiles();
    store.unlockStickers(first.id, ['boss']);
    expect(second.stickers).toEqual([]);
    expect(store.createPlayer('Ada')!.stickers).toEqual([]);
    expect(store.unlockStickers('unbekannt', ['boss'])).toEqual([]);
  });

  it('lädt alte Spielstände ohne Sticker mit leerem Album', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, profiles: [{ id: 'a', name: 'Ada', bestScorePro: 900 }] })
    );
    expect(new ProfileStore().getActivePlayer()).toMatchObject({
      name: 'Ada',
      bestScorePro: 900,
      stickers: [],
    });
  });

  it.each([
    ['kaputt', []],
    [{ boss: true }, []],
    [['boss', 7, null, 'gibt-es-nicht', 'boss', 'team'], ['boss', 'team']],
  ])('repariert beschädigte Sticker %j', (stickers, expected) => {
    const save = normalizeSave({ profiles: [{ id: 'a', name: 'Ada', stickers }] });
    expect(save.profiles[0]).toMatchObject({ name: 'Ada', stickers: expected });
  });
});

describe('AlbumPanel', () => {
  const texts: AlbumTexts = {
    title: 'Album',
    count: (n, total) => `${n}/${total}`,
    complete: 'voll',
    back: 'zurück',
    stickers: Object.fromEntries(
      STICKER_IDS.map((id) => [id, { name: `Name:${id}`, hint: `Hinweis:${id}` }])
    ) as AlbumTexts['stickers'],
  };

  function openAlbum(stickers: StickerId[]) {
    const onBack = vi.fn();
    const album = new AlbumPanel(() => texts, { onBack });
    const written: string[] = [];
    // The canvas stub swallows everything; replace the context to read what a child would see.
    (album.panel as any).ctx = new Proxy({} as any, {
      get: (_t, key) =>
        key === 'fillText'
          ? (text: string) => written.push(text)
          : key === 'measureText'
            ? (text: string) => ({ width: text.length * 10 })
            : key === 'createLinearGradient'
              ? () => ({ addColorStop() {} })
              : () => undefined,
      set: () => true,
    });
    album.show({ name: 'Ada', icon: '⭐', color: '#ff6b9d', stickers } as PlayerProfile);
    return { album, onBack, written };
  }

  it('zeigt gesammelte Sticker mit Namen und fehlende mit Hinweis', () => {
    const { written } = openAlbum(['boss', 'team']);
    expect(written).toContain('2/12');
    expect(written.filter((text) => text.startsWith('Name:'))).toEqual(['Name:boss', 'Name:team']);
    expect(written.filter((text) => text.startsWith('Hinweis:'))).toHaveLength(10);
    expect(written).not.toContain('Hinweis:boss');
  });

  it('feiert das volle Album', () => {
    expect(openAlbum([...STICKER_IDS]).written).toContain('voll');
    expect(openAlbum(STICKER_IDS.slice(1)).written).not.toContain('voll');
  });

  it('ist anfangs unsichtbar und führt über den Knopf zurück', () => {
    expect(new AlbumPanel(() => texts, { onBack: vi.fn() }).panel.isVisible()).toBe(false);
    const { album, onBack } = openAlbum([]);
    expect(album.panel.isVisible()).toBe(true);
    (album.panel as any).buttons.find((b: { id: string }) => b.id === 'btn-album-back').onClick();
    expect(onBack).toHaveBeenCalledOnce();
  });
});
