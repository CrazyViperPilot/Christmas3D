import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestGame, type TestGame } from './helpers/game';
import { AlbumPanel } from '../src/features/album/AlbumPanel';
import { evaluateStickers, STICKERS } from '../src/features/album/stickers';
import { type PlayerProfile, type RoundResult, STICKER_IDS, type StickerId } from '../src/core/types';
import { i18n, type Language } from '../src/i18n';
import { normalizeSave, ProfileStore } from '../src/persistence/ProfileStore';

const STORAGE_KEY = 'operation_nordpol_save_v1';

afterEach(() => i18n.setLanguage('de'));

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

/** The canvas stub swallows everything; replace the context to read what a child would see. */
function readTexts(panel: unknown): string[] {
  const written: string[] = [];
  (panel as any).ctx = new Proxy({} as any, {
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
  return written;
}

const nameOf = (id: StickerId) => i18n.t[`sticker-${id}`];
const hintOf = (id: StickerId) => i18n.t[`stickerHint-${id}`];

describe('AlbumPanel', () => {
  function openAlbum(stickers: StickerId[]) {
    const onBack = vi.fn();
    const album = new AlbumPanel({ onBack });
    const written = readTexts(album.panel);
    album.setPlayer({ name: 'Ada', icon: '⭐', color: '#ff6b9d', stickers } as PlayerProfile);
    album.panel.setVisible(true);
    album.panel.redraw();
    return { album, onBack, written, shown: () => written.join(' ') };
  }

  it('zeigt gesammelte Sticker mit Namen und fehlende mit Hinweis', () => {
    const { shown } = openAlbum(['boss', 'team']);
    expect(shown()).toContain('2 von 12');
    // Some hints contain the name of their sticker
    const withoutHints = STICKER_IDS.reduce((text, id) => text.replace(hintOf(id), ''), shown());
    for (const id of STICKER_IDS) {
      const collected = id === 'boss' || id === 'team';
      expect(withoutHints.includes(nameOf(id)), `Name ${id}`).toBe(collected);
      expect(shown().includes(hintOf(id)), `Hinweis ${id}`).toBe(!collected);
    }
  });

  it('feiert das volle Album', () => {
    expect(openAlbum([...STICKER_IDS]).shown()).toContain(i18n.t.albumComplete);
    expect(openAlbum(STICKER_IDS.slice(1)).shown()).not.toContain(i18n.t.albumComplete);
  });

  it('wechselt offen die Sprache', () => {
    const { written, shown } = openAlbum(['boss']);
    written.length = 0;
    i18n.setLanguage('pl');
    expect(shown()).toContain('1 z 12');
    expect(shown()).toContain('Postrach bałwanów');
  });
});

describe('Hinweise', () => {
  it.each(['de', 'pl'] as Language[])('sind kurz und nennen die richtige Zahl (%s)', (lang) => {
    i18n.setLanguage(lang);
    for (const id of STICKER_IDS) {
      expect(hintOf(id).split(' ').length, hintOf(id)).toBeLessThanOrEqual(8);
      const number = /\d+$/.exec(id)?.[0];
      if (number && number !== '1') expect(hintOf(id)).toMatch(new RegExp(`\\b[x]?${number}\\b`));
    }
  });
});

describe('Album im Spiel', () => {
  function playRound({ ctx, step }: TestGame, gifts: number): void {
    ctx.screens.startRound();
    for (let i = 1; i <= gifts; i++) {
      ctx.bus.emit('gift:saved', { giftType: 'normal', points: 10, totalSaved: i });
      // Far enough apart that no combo comes together
      step(6);
    }
    while (ctx.stateMachine.state !== 'ROUND_END') step(1);
  }

  const albumLabel = ({ ctx }: TestGame) => (ctx.menu as any).sideButtons.right.label();
  const albumPanel = ({ ctx }: TestGame) =>
    [...(ctx.screens as any).panels.keys()].find((p: any) => p.group.name === 'AlbumVRPanel');
  const stickersOf = ({ ctx }: TestGame, name: string) =>
    ctx.store.getProfiles().find((p) => p.name === name)!.stickers;

  function startWith(save: object): TestGame {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    return createTestGame();
  }

  it('öffnet das Album der aktiven Spielerin vom Menü aus und führt zurück', () => {
    const game = createTestGame();
    const { ctx, press } = game;
    ctx.screens.openMainMenu();
    ctx.store.unlockStickers(ctx.store.getActivePlayer().id, ['boss', 'mega', 'team']);
    expect(albumLabel(game)).toBe('📖 Album 3/12');

    const written = readTexts(albumPanel(game));
    press(ctx.menu.panel, 'btn-side-right');
    expect(albumPanel(game).isVisible()).toBe(true);
    expect(ctx.menu.panel.isVisible()).toBe(false);
    expect(written).toContain('3 von 12');

    press(albumPanel(game), 'btn-album-back');
    expect(ctx.menu.panel.isVisible()).toBe(true);
    expect(albumPanel(game).isVisible()).toBe(false);
  });

  it('behält Sticker eines alten Spielstands nach Runde und Neuladen', () => {
    const game = startWith({
      version: 1,
      profiles: [{ id: 'a', name: 'Ada', bestScorePro: 900, totalGiftsSaved: 48, roundsPlayed: 9 }],
    });
    expect(albumLabel(game)).toBe('📖 Album 0/12');
    playRound(game, 2);
    const expected = ['first-round', 'first-gift', 'gifts-50', 'rounds-10'];
    expect(stickersOf(game, 'Ada')).toEqual(expected);

    const reloaded = createTestGame();
    expect(reloaded.ctx.store).not.toBe(game.ctx.store);
    expect(stickersOf(reloaded, 'Ada')).toEqual(expected);
    expect(reloaded.ctx.store.getActivePlayer()).toMatchObject({ name: 'Ada', bestScorePro: 900 });
    expect(albumLabel(reloaded)).toBe('📖 Album 4/12');
  });

  it('belohnt alle, die den Team-Schlitten gefüllt haben, und sonst niemanden', () => {
    const game = startWith({
      version: 1,
      profiles: [
        { id: 'a', name: 'Ada' },
        { id: 'b', name: 'Bea' },
        { id: 'c', name: 'Cleo' },
      ],
      activePlayerId: 'a',
      gameMode: 'team',
      teamProgress: { giftsSaved: 22, goal: 25 },
    });
    playRound(game, 1);
    expect(stickersOf(game, 'Ada')).toEqual(['first-round', 'first-gift']);
    // A new name must not cost her the share in the team's success.
    game.ctx.store.updatePlayer('a', { name: 'Adele' });

    game.ctx.store.setActivePlayer('b');
    playRound(game, 2);
    for (const current of [game, createTestGame()]) {
      expect(stickersOf(current, 'Adele')).toEqual(['first-round', 'first-gift', 'team']);
      expect(stickersOf(current, 'Bea')).toEqual(['first-round', 'first-gift', 'team']);
      expect(stickersOf(current, 'Cleo')).toEqual([]);
    }
  });

  describe('Flug über den Schlitten', () => {
    const popup = ({ ctx }: TestGame) => ctx.engine.scene.getObjectByName('StickerPopup')!;

    function finishWith(result: Partial<RoundResult>) {
      const game = createTestGame();
      const flown: string[] = [];
      game.ctx.bus.on('sticker:unlocked', ({ ids }) => flown.push(...ids));
      game.ctx.stateMachine.transition('ROUND_END');
      const player = { ...game.ctx.store.getActivePlayer(), roundsPlayed: 1 };
      game.ctx.bus.emit('round:recorded', {
        player,
        result: { giftsSaved: 0, goldenGiftsSaved: 0, maxCombo: 0, ...result } as RoundResult,
        teamGoalReachedNow: false,
      });
      return { game, flown };
    }

    it('zeigt höchstens drei Sticker nacheinander, die besten zuletzt', () => {
      const { game, flown } = finishWith({ giftsSaved: 10, bossDefeated: true, megaGiftSaved: true });
      expect(popup(game).visible).toBe(false);
      game.step(2);
      expect(flown).toEqual(['gifts-10']);
      expect(popup(game).visible).toBe(true);
      game.step(12);
      expect(flown).toEqual(['gifts-10', 'boss', 'mega']);
      expect(popup(game).visible).toBe(false);
      expect(game.ctx.store.getActivePlayer().stickers).toHaveLength(5);
    });

    it('zeigt schon vorhandene Sticker nicht noch einmal', () => {
      const { game, flown } = finishWith({});
      game.step(12);
      expect(flown).toEqual(['first-round']);
      game.ctx.bus.emit('round:recorded', {
        player: game.ctx.store.getActivePlayer(),
        result: { giftsSaved: 0, goldenGiftsSaved: 0, maxCombo: 0 } as RoundResult,
        teamGoalReachedNow: false,
      });
      game.step(12);
      expect(flown).toEqual(['first-round']);
    });

    it('endet, sobald es weitergeht', () => {
      const { game, flown } = finishWith({ bossDefeated: true });
      game.step(2);
      expect(popup(game).visible).toBe(true);
      game.ctx.screens.startRound();
      expect(popup(game).visible).toBe(false);
      game.step(5);
      expect(flown).toEqual(['first-round']);
    });
  });
});
