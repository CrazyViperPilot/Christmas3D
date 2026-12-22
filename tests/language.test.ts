import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestGame, type TestGame } from './helpers/game';
import { DICTS, i18n } from '../src/i18n';
import { MAX_PROFILES, ProfileStore } from '../src/persistence/ProfileStore';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  i18n.setLanguage('de');
});

/** Every run of words in the texts of one language, including those inside functions. */
const phrases = (texts: object): string[] =>
  Object.values(texts)
    .map((text) => (typeof text === 'function' ? (text('§', '§', '§') as string) : (text as string)))
    .flatMap((text) => text.split(/[^\p{L}' -]+/u))
    .map((phrase) => phrase.trim())
    .filter((phrase) => phrase.length > 3);

const polish = phrases(DICTS.pl).join('\n');
const germanParts = phrases(DICTS.de).filter((phrase) => !polish.includes(phrase));

describe('Sprachwechsel', () => {
  let drawn: string[] = [];
  beforeEach(() => {
    const gradient = { addColorStop: () => undefined };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() =>
      new Proxy({}, {
        get: (_t, key) =>
          key === 'fillText'
            ? (text: string) => drawn.push(text)
            : () => (key === 'createLinearGradient' ? gradient : { width: 10 }),
        set: () => true,
      })) as never);
  });

  const screens: [string, (game: TestGame) => void][] = [
    ['Startseite', () => undefined],
    ['Hauptmenü', ({ ctx }) => ctx.screens.enterDesktop()],
    ['neuer Name', ({ ctx, press }) => {
      ctx.screens.enterDesktop();
      press(ctx.menu.panel, 'btn-add-player');
    }],
    ['Umbenennen', ({ ctx, press }) => {
      ctx.screens.enterDesktop();
      press(ctx.menu.panel, 'btn-rename-player');
    }],
    ['Runde', ({ ctx }) => {
      ctx.screens.enterDesktop();
      ctx.screens.startRound();
    }],
    ['Boss', ({ ctx }) => {
      ctx.screens.enterDesktop();
      ctx.screens.startRound();
      ctx.screens.skipToBoss();
    }],
    ['Rundenende', ({ ctx, step }) => {
      ctx.screens.enterDesktop();
      ctx.store.setGameMode('team');
      ctx.screens.startRound();
      step(175);
    }],
    ['Weitergeben', ({ ctx, step }) => {
      ctx.screens.enterDesktop();
      ctx.screens.startRound();
      step(175);
      (ctx.screens as any).summary.actions.onPassToNextPlayer(ctx.store.getNextPlayer());
    }],
  ];

  it.each(screens)('lässt auf dem Bildschirm „%s“ kein deutsches Wort stehen', (_name, open) => {
    const game = createTestGame();
    open(game);
    drawn = [];
    i18n.setLanguage('pl');

    const { dom } = game;
    const page = [
      document.title,
      document.body.textContent,
      dom.prepNameInput.placeholder,
      ...[...document.querySelectorAll('[title]')].map((el) => (el as HTMLElement).title),
    ];
    // Only for choosing the language are both languages side by side.
    const shown = [...drawn, ...page].join('\n').replace(/Deutsch|Sprache wechseln/g, '');
    expect(shown).toContain('Graczka');
    expect(germanParts.filter((part) => shown.includes(part))).toEqual([]);
  });
});

describe('Standardnamen', () => {
  const names = (store: ProfileStore) => store.getProfiles().map((p) => p.name);

  it('folgen der Sprache, bis das Kind sich umbenennt', () => {
    const store = new ProfileStore();
    const [first] = store.getProfiles();
    store.recordRoundResult({ score: 50, giftsSaved: 1, difficulty: 'snowflake' } as never);
    i18n.setLanguage('pl');
    expect(names(store)).toEqual(['Graczka 1', 'Graczka 2']);
    expect(store.getHighscores()[0].playerName).toBe('Graczka 1');

    store.updatePlayer(first.id, { name: 'Ada' });
    i18n.setLanguage('de');
    expect(names(store)).toEqual(['Ada', 'Spielerin 2']);
  });

  it('folgen auch beim Laden, eigene Namen bleiben', () => {
    localStorage.setItem(
      'operation_nordpol_save_v1',
      JSON.stringify({
        profiles: [{ id: 'a', name: 'Spielerin 2' }, { id: 'b', name: 'Spielerin Zoe' }],
      })
    );
    i18n.setLanguage('pl');
    expect(names(new ProfileStore())).toEqual(['Graczka 2', 'Spielerin Zoe']);
  });

  it('halten „007“ für einen eigenen Namen', () => {
    const store = new ProfileStore();
    store.createPlayer('Spielerin 007');
    i18n.setLanguage('pl');
    expect(names(store)).toEqual(['Graczka 1', 'Graczka 2', 'Spielerin 007']);
  });
});

describe('Startseite', () => {
  const withHeadset = async (modes: string[]) => {
    vi.stubGlobal('navigator', {
      language: 'de',
      xr: { isSessionSupported: async (mode: string) => modes.includes(mode) },
    });
    const game = createTestGame();
    await vi.waitFor(() => expect(game.dom.btnVR.disabled && game.dom.btnAR.disabled).toBe(false));
    return game;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('lädt ohne Brille einfach zum Spielen ein', () => {
    expect(createTestGame().dom.btnDesktop.textContent).toBe("Los geht's!");
  });

  it.each([['immersive-vr'], ['immersive-ar']])('sagt mit Brille (%s), dass der Browser ohne sie geht', async (mode) => {
    const { dom } = await withHeadset([mode]);
    expect(dom.btnDesktop.textContent).toBe('Ohne Brille spielen');
    i18n.setLanguage('pl');
    expect(dom.btnDesktop.textContent).toBe('Graj bez gogli');
  });

  it('nimmt keine Namen mehr an, wenn alle Plätze belegt sind', () => {
    const { ctx, dom } = createTestGame();
    while (ctx.store.getProfiles().length < MAX_PROFILES) {
      expect(dom.btnPrepAdd.disabled).toBe(false);
      dom.prepNameInput.value = 'Mia';
      dom.prepAddForm.dispatchEvent(new Event('submit', { cancelable: true }));
    }
    expect(dom.btnPrepAdd.disabled).toBe(true);
    expect(dom.prepNameInput.disabled).toBe(true);
    expect(dom.prepNameInput.placeholder).toBe('Alle Plätze sind belegt');

    ctx.store.deletePlayer(ctx.store.getActivePlayer().id);
    ctx.screens.showLanding();
    expect(dom.prepNameInput.disabled).toBe(false);
  });

  it('zeigt den gespeicherten Ton-Zustand im Menü', () => {
    localStorage.setItem('operation_nordpol_audio_v1', '{"muted":true}');
    const { ctx, dom } = createTestGame();
    expect((ctx.menu as any).muted).toBe(true);
    expect(dom.btnMute.textContent).toBe('🔇 Stumm');
  });
});

describe('Gescheiterter VR-Start', () => {
  const failure = 'Die Brille antwortet nicht. Versuch es nochmal!';
  const declined = 'Klappt nicht? Drück nochmal und wähle „Zulassen“!';

  it('steht auf der Startseite, bis es wieder versucht wird', async () => {
    const { ctx, dom } = createTestGame();
    const enterVR = vi.spyOn(ctx.engine, 'enterVR').mockResolvedValue('failed');
    await ctx.screens.startXR('vr');
    expect(dom.xrStatus.textContent).toBe(failure);
    i18n.setLanguage('pl');
    expect(dom.xrStatus.textContent).toBe('Gogle nie odpowiadają. Spróbuj jeszcze raz!');
    i18n.setLanguage('de');

    enterVR.mockResolvedValue('started');
    const second = ctx.screens.startXR('vr');
    expect(dom.xrStatus.textContent).not.toBe(failure);
    await second;
    expect(ctx.menu.panel.isVisible()).toBe(true);
  });

  it('steht im 3D-Menü kurz über dem Spiel', async () => {
    vi.useFakeTimers();
    const { ctx, dom } = createTestGame();
    ctx.screens.enterDesktop();
    vi.spyOn(ctx.engine, 'enterVR').mockResolvedValue('failed');
    await ctx.screens.startXR('vr');
    expect(dom.hudNotice.textContent).toBe(failure);
    expect(dom.hudNotice.classList.contains('hidden')).toBe(false);
    vi.advanceTimersByTime(10_000);
    expect(dom.hudNotice.classList.contains('hidden')).toBe(true);
  });

  it('meldet nichts, wenn nur zweimal gedrückt wurde', async () => {
    const { ctx, dom } = createTestGame();
    const enterVR = vi.spyOn(ctx.engine, 'enterVR').mockResolvedValue('started');
    await Promise.all([ctx.screens.startXR('vr'), ctx.screens.startXR('vr')]);
    expect(enterVR).toHaveBeenCalledOnce();
    expect(dom.xrStatus.textContent).not.toBe(failure);
  });

  it('nennt eine abgelehnte Erlaubnis beim Namen', async () => {
    const { ctx, dom } = createTestGame();
    vi.spyOn(ctx.engine, 'enterVR').mockResolvedValue('declined');
    await ctx.screens.startXR('vr');
    expect(dom.xrStatus.textContent).toBe(declined);
    i18n.setLanguage('pl');
    expect(dom.xrStatus.textContent).toBe('Nie działa? Naciśnij jeszcze raz i wybierz „Zezwól”!');
    i18n.setLanguage('de');

    ctx.screens.enterDesktop();
    await ctx.screens.startXR('vr');
    expect(dom.hudNotice.textContent).toBe(declined);
  });

  it('erlaubt nach einem unerwarteten Fehler einen neuen Versuch', async () => {
    const { ctx } = createTestGame();
    const enterVR = vi.spyOn(ctx.engine, 'enterVR').mockRejectedValueOnce(new Error('kaputt'));
    await ctx.screens.startXR('vr').catch(() => undefined);
    enterVR.mockResolvedValue('started');
    await ctx.screens.startXR('vr');
    expect(ctx.menu.panel.isVisible()).toBe(true);
  });
});

describe('Ergebnis des VR-Starts', () => {
  afterEach(() => vi.unstubAllGlobals());

  const start = async (requestSession: () => Promise<unknown>) => {
    const { ctx } = createTestGame();
    (ctx.engine.renderer.xr as any).setSession = async () => undefined;
    vi.stubGlobal('navigator', { xr: { requestSession } });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    return ctx.engine.enterVR();
  };
  /** Browsers report a declined permission as NotSupportedError. */
  const refusal = (name = 'NotSupportedError') => new DOMException('Nein', name);

  it('unterscheidet gestartet, abgelehnt und gescheitert', async () => {
    expect(await start(async () => ({}))).toBe('started');
    expect(await start(() => Promise.reject(refusal()))).toBe('declined');
    expect(await start(() => Promise.reject(refusal('NotAllowedError')))).toBe('declined');
    expect(await start(() => Promise.reject(new Error('kaputt')))).toBe('failed');
  });

  it('hält einen Fehler nach erteilter Erlaubnis nicht für eine Ablehnung', async () => {
    const { ctx } = createTestGame();
    (ctx.engine.renderer.xr as any).setSession = () => Promise.reject(refusal());
    vi.stubGlobal('navigator', { xr: { requestSession: async () => ({ end: async () => undefined }) } });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await ctx.engine.enterVR()).toBe('failed');
  });
});
