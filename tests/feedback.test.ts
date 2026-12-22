import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestGame, type TestGame } from './helpers/game';
import { i18n } from '../src/i18n';

let game: TestGame;
let popups: string[];

beforeEach(() => {
  i18n.setLanguage('de');
  game = createTestGame();
  popups = [];
  vi.spyOn(game.ctx.popups, 'spawn').mockImplementation((_at, text) => void popups.push(text));
  game.dom.btnDesktop.click();
  game.ctx.screens.startRound();
});
afterEach(() => vi.restoreAllMocks());

const hit = (isGolden: boolean) =>
  game.ctx.bus.emit('goblin:hit', { goblinId: 'g', isGolden, worldX: 1, worldY: 2, worldZ: -3 });
const save = (giftType: 'normal' | 'gold' | 'mega', points: number) =>
  game.ctx.bus.emit('gift:saved', { giftType, points, totalSaved: 1 });
const press = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));

describe('Rückmeldungen in der Runde', () => {
  it('zeigt Treffer dort, wo der Kobold war', () => {
    const spawn = vi.mocked(game.ctx.popups.spawn);
    let at: number[] = [];
    spawn.mockImplementation((position, text) => {
      at = position.toArray();
      popups.push(text);
    });
    hit(false);
    hit(true);
    expect(popups).toEqual(['TREFFER!', 'GOLD!']);
    expect(at).toEqual([1, 2, -3]);
  });

  it('feiert den besiegten Boss am Himmel', () => {
    const celebrate = vi.spyOn(game.ctx.world, 'celebrate');
    hit(false);
    expect(celebrate).not.toHaveBeenCalled();
    game.ctx.bus.emit('boss:defeated', { bonusPoints: 250 });
    expect(celebrate).toHaveBeenCalledOnce();
    expect(popups).toContain('BOSS BESIEGT! +250');
  });

  it('gibt nur für ein Gold-Geschenk den Glitzer-Turbo', () => {
    save('normal', 100);
    expect(game.ctx.launcher.isTurboActive()).toBe(false);
    save('gold', 200);
    expect(game.ctx.launcher.isTurboActive()).toBe(true);
    expect(popups).toEqual(['+100', 'GLITZER-TURBO!']);
  });

  it('zählt laut mit, sobald die Serie lang ist', () => {
    for (let i = 0; i < 6; i++) hit(false);
    expect(popups.filter((text) => text.includes('KOMBO'))).toEqual(['x4 KOMBO!', 'x6 KOMBO!']);
  });
});

describe('Tasten am PC', () => {
  it('M schaltet den Ton um, aber nicht auf der Startseite', () => {
    const { ctx, dom } = game;
    press('KeyM');
    expect(ctx.audio.isMuted()).toBe(true);
    expect(dom.btnMute.textContent).toBe('🔇 Stumm');
    press('KeyM');
    expect(ctx.audio.isMuted()).toBe(false);

    ctx.screens.showLanding();
    press('KeyM');
    expect(ctx.audio.isMuted()).toBe(false);
  });

  it('T gibt den Glitzer-Turbo nur in der Runde', () => {
    const { ctx } = game;
    ctx.screens.openMainMenu();
    press('KeyT');
    expect(ctx.launcher.isTurboActive()).toBe(false);
    ctx.screens.startRound();
    press('KeyT');
    expect(ctx.launcher.isTurboActive()).toBe(true);
  });
});
