import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestGame } from './helpers/game';
import * as THREE from 'three';
import { connectTutorial } from '../src/features/tutorial';
import { practicePlaces } from '../src/features/tutorial/practicePlaces';
import { createRoomLayout, createWinterLayout } from '../src/gameplay/PlayLayout';
import { i18n } from '../src/i18n';

afterEach(() => i18n.setLanguage('de'));

/** The whole game, standing in the menu, with an introduction the test can look into. */
function openSchool() {
  const game = createTestGame();
  const { ctx, dom } = game;
  const flow = connectTutorial(ctx);
  const rounds = vi.fn();
  const recorded = vi.fn();
  ctx.bus.on('wave:changed', ({ phase }) => phase === 1 && rounds());
  ctx.bus.on('round:recorded', recorded);
  dom.btnDesktop.click();

  const { launcher, lasso } = ctx as any;
  const target = () => launcher.targets.find((t: any) => t.id.startsWith('practice'));
  const gift = () => (ctx.gifts as any).gifts[0];
  const throwBall = () => {
    const center = target().getWorldCenter(new THREE.Vector3());
    const { origin } = ctx.input.getLauncherPose();
    launcher.tryFire(origin, center.sub(origin).normalize());
  };
  const press = () => lasso.handleLassoStart();
  const release = () => lasso.handleLassoEnd();
  return {
    ...game,
    flow,
    rounds,
    recorded,
    sign: (flow as any).sign.panel,
    target,
    gift,
    throwBall,
    press,
    release,
    hit() {
      throwBall();
      game.step(3);
    },
    /** Presses, waits until the present is in the hand and lets go. */
    save() {
      press();
      game.step(0.6);
      release();
      game.step(1);
    },
    /** The sleigh is suddenly somewhere else, so the throw lands in the snow. */
    miss() {
      const { x } = ctx.sleigh.group.position;
      press();
      game.step(0.6);
      release();
      ctx.sleigh.group.position.x = 40;
      ctx.sleigh.group.updateMatrixWorld(true);
      game.step(5);
      ctx.sleigh.group.position.x = x;
    },
  };
}

const pressButton = (panel: any, id: string) => {
  panel.redraw();
  panel.buttons.find((b: any) => b.id === id).onClick();
};

const play = (ctx: any, roundsPlayed: number) =>
  ctx.store.getProfiles().forEach((p: any) => (p.roundsPlayed = roundsPlayed));

describe('Kobold-Schule: Schritte', () => {
  it('führt mit den echten Werkzeugen von hit über grab und sleigh zu done', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    expect(s.ctx.stateMachine.state).toBe('TUTORIAL');
    expect(s.flow.step).toBe('hit');
    s.hit();
    expect(s.flow.step).toBe('grab');
    s.press();
    expect(s.flow.step).toBe('sleigh');
    s.step(0.6);
    s.release();
    s.step(1);
    expect(s.flow.step).toBe('done');
  });

  it('wechselt nur durch das passende Ereignis', () => {
    const { ctx, flow } = openSchool();
    const hit = { targetId: 'x', totalHits: 1, worldX: 0, worldY: 1, worldZ: -5 };
    const saved = { giftType: 'normal', points: 100, totalSaved: 1 } as const;
    ctx.screens.startRound();
    ctx.bus.emit('lasso:grab', { isGolden: false });
    ctx.bus.emit('gift:saved', saved);
    expect(flow.step).toBe('hit');
    ctx.bus.emit('target:hit', hit);
    ctx.bus.emit('target:hit', hit);
    ctx.bus.emit('gift:saved', saved);
    expect(flow.step).toBe('grab');
    ctx.bus.emit('lasso:grab', { isGolden: false });
    ctx.bus.emit('lasso:grab', { isGolden: false });
    ctx.bus.emit('target:hit', hit);
    expect(flow.step).toBe('sleigh');
    ctx.bus.emit('gift:saved', saved);
    expect(flow.step).toBe('done');
  });

  it('startet nach done genau eine echte Runde', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    s.hit();
    s.save();
    expect(s.rounds).not.toHaveBeenCalled();
    s.step(5);
    expect(s.rounds).toHaveBeenCalledOnce();
    expect(s.ctx.stateMachine.state).toBe('PLAYING');
    expect(s.sign.isVisible()).toBe(false);
    expect(s.target()).toBeUndefined();
  });

  it.each(['hit', 'grab', 'sleigh', 'done'])('lässt sich im Schritt %s überspringen', (step) => {
    const s = openSchool();
    s.ctx.screens.startRound();
    if (step !== 'hit') s.hit();
    if (step === 'sleigh') s.press();
    if (step === 'done') s.save();
    expect(s.flow.step).toBe(step);
    s.flow.skip();
    expect(s.flow.step).toBe('done');
    s.step(5);
    expect(s.rounds).toHaveBeenCalledOnce();
    expect(s.ctx.waves.isRunning()).toBe(true);
  });

  it('beginnt nicht von vorn, wenn die erste echte Runde abgebrochen wurde', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    s.flow.skip();
    s.ctx.screens.openMainMenu();
    s.ctx.screens.startRound();
    expect(s.ctx.stateMachine.state).toBe('PLAYING');
    expect(s.rounds).toHaveBeenCalledTimes(2);
  });
});

describe('Kobold-Schule: wer sie sieht', () => {
  it('ist im fertigen Spiel eingebaut', () => {
    const { ctx, dom } = createTestGame({ introduction: true });
    dom.btnDesktop.click();
    ctx.screens.startRound();
    expect(ctx.stateMachine.state).toBe('TUTORIAL');
  });

  it('nur Spielerinnen ohne gespielte Runde', () => {
    const { ctx } = openSchool();
    const [ada, eva] = ctx.store.getProfiles() as any[];
    ada.roundsPlayed = 3;
    ctx.screens.startRound();
    expect(ctx.stateMachine.state).toBe('PLAYING');
    ctx.screens.openMainMenu();
    ctx.store.setActivePlayer(eva.id);
    ctx.screens.startRound();
    expect(ctx.stateMachine.state).toBe('TUTORIAL');
  });

  it('auch im Team jede, die noch nie gespielt hat, gleich nach dem Weitergeben der Brille', () => {
    const { ctx, rounds } = openSchool() as any;
    const [ada, eva] = ctx.store.getProfiles();
    ctx.store.setGameMode('team');
    ada.roundsPlayed = 1;
    ctx.screens.startRound();
    expect(ctx.stateMachine.state).toBe('PLAYING');
    ctx.waves.finishRound();
    pressButton(ctx.screens.summary.panel, 'btn-pass-headset');
    pressButton(ctx.screens.passHeadset.panel, 'btn-confirm-pass');
    expect(ctx.store.getActivePlayer().id).toBe(eva.id);
    expect(ctx.stateMachine.state).toBe('TUTORIAL');
    expect(rounds).toHaveBeenCalledOnce();
  });

  it('über den Menüplatz auch Erfahrene, danach geht es ins Menü zurück', () => {
    const s = openSchool();
    play(s.ctx, 5);
    s.press(); // must not grab anything in the menu
    s.ctx.menu.panel.redraw();
    const button = (s.ctx.menu.panel as any).buttons.find((b: any) => b.id === 'btn-side-left');
    button.onClick();
    expect(s.ctx.stateMachine.state).toBe('TUTORIAL');
    s.hit();
    s.save();
    s.step(5);
    expect(s.ctx.stateMachine.state).toBe('MENU');
    expect(s.ctx.menu.panel.isVisible()).toBe(true);
    expect(s.rounds).not.toHaveBeenCalled();
  });
});

describe('Kobold-Schule: das Übungsgeschenk', () => {
  it('kommt zurück, wenn es den Schlitten verfehlt', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    s.hit();
    const home = s.gift().group.position.clone();
    s.miss();
    expect(s.flow.step).toBe('sleigh');
    expect(s.gift().isCollectible()).toBe(true);
    expect(s.gift().group.position.distanceTo(home)).toBeLessThan(1);
    s.save();
    expect(s.flow.step).toBe('done');
  });

  it('kommt zurück, wenn es verschwindet, und bleibt beliebig lange liegen', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    s.hit();
    const first = s.gift();
    s.step(60);
    expect(s.gift()).toBe(first);
    expect(first.isCollectible()).toBe(true);
    s.ctx.gifts.clearAll();
    s.step(2);
    expect(s.ctx.gifts.getActiveCount()).toBe(1);
    s.save();
    expect(s.flow.step).toBe('done');
  });
});

describe('Kobold-Schule: Hilfe nach 12 Sekunden', () => {
  /** Aims `offset` metres beside the target. */
  const throwBeside = (s: ReturnType<typeof openSchool>, offset: number) => {
    const { origin } = s.ctx.input.getLauncherPose();
    const aim = s.target().getWorldCenter(new THREE.Vector3());
    aim.x += offset;
    (s.ctx.launcher as any).tryFire(origin, aim.sub(origin).normalize());
    s.step(1);
  };

  it('verdoppelt die Zielhilfe und nimmt sie danach zurück', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    throwBeside(s, 1.2);
    expect(s.flow.step).toBe('hit');
    s.step(12);
    throwBeside(s, 1.2);
    expect(s.flow.step).toBe('grab');
    expect((s.ctx.launcher as any).aimAssistFactor).toBe(1);
    s.step(12.1);
    expect((s.ctx.lasso as any).aimAssistFactor).toBe(2);
    s.ctx.screens.openMainMenu();
    expect((s.ctx.lasso as any).aimAssistFactor).toBe(1);
  });

  it('lässt dann das Ziel pulsieren, vorher nicht', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    const disc = (s.flow as any).targets.disc as THREE.Object3D;
    const sizes = (seconds: number) => {
      const seen = new Set<number>();
      for (let t = 0; t < seconds; t += 0.05) {
        s.step(0.05);
        seen.add(+disc.scale.x.toFixed(2));
      }
      return seen.size;
    };
    expect(sizes(11)).toBe(1);
    s.step(1);
    expect(sizes(2)).toBeGreaterThan(5);
  });
});

describe('Kobold-Schule: zählt nicht', () => {
  it('gibt keine Punkte und keine gespielte Runde', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    s.hit();
    s.save();
    expect(s.ctx.score.getScore()).toBe(0);
    expect(s.ctx.score.getGiftsSaved()).toBe(0);
    expect(s.ctx.waves.isRunning()).toBe(false);
    expect(s.recorded).not.toHaveBeenCalled();
    expect(s.ctx.store.getActivePlayer()).toMatchObject({ roundsPlayed: 0, totalGiftsSaved: 0 });
    s.step(4);
    expect(s.ctx.lasso.getTotalSaved()).toBe(0);
    expect(s.ctx.score.buildRoundResult()).toMatchObject({ score: 0, giftsSaved: 0, shotsFired: 0 });
  });
});

describe('Kobold-Schule: Rückmeldungen', () => {
  it('jubelt beim Übungsgeschenk ohne Punkte, in beiden Sprachen', () => {
    const s = openSchool();
    const spawn = vi.spyOn(s.ctx.popups, 'spawn');
    for (const [language, cheer] of [['de', 'GESCHAFFT!'], ['pl', 'UDAŁO SIĘ!']] as const) {
      i18n.setLanguage(language);
      s.flow.start('menu');
      s.hit();
      spawn.mockClear();
      s.save();
      expect(spawn.mock.calls.map(([, text]) => text)).toEqual([cheer]);
    }
  });

  it('nennt oben in der Leiste das Üben statt des Menüs', () => {
    const s = openSchool();
    const label = () => s.dom.hudPhase.textContent;
    s.ctx.screens.startRound();
    expect(label()).toBe('🎓 Üben');
    s.ctx.screens.openMainMenu();
    expect(label()).toBe('3D-Hauptmenü');
  });

  it('macht beim Treffer der Zielscheibe genau ein Geräusch', () => {
    const s = openSchool();
    const goblinHit = vi.fn();
    const silent = new Proxy({}, { get: (_t, key) => (key === 'goblinHit' ? goblinHit : () => {}) });
    (s.ctx.audio as any).audible = () => silent;
    s.ctx.screens.startRound();
    expect(goblinHit).not.toHaveBeenCalled();
    s.hit();
    expect(goblinHit).toHaveBeenCalledOnce();
  });
});

describe('Kobold-Schule: Schlitten', () => {
  const load = (s: ReturnType<typeof openSchool>): number => (s.ctx.sleigh as any).savedGiftCount;
  const practise = (s: ReturnType<typeof openSchool>) => {
    s.flow.start('menu');
    s.hit();
    s.save();
  };

  it.each(['bis zum Schluss', 'mittendrin abgebrochen'])(
    'im Team liegt nach dem Üben (%s) nur, was das Team gerettet hat',
    (how) => {
      const s = openSchool();
      s.ctx.store.setGameMode('team');
      const progress = s.ctx.store.getTeamProgress();
      vi.spyOn(s.ctx.store, 'getTeamProgress').mockReturnValue({ ...progress, giftsSaved: 5 });
      s.ctx.screens.openMainMenu();
      for (let i = 0; i < 3; i++) {
        practise(s);
        expect(load(s)).toBe(6);
        if (how === 'bis zum Schluss') s.step(5);
        else s.ctx.screens.openMainMenu();
        expect(s.ctx.stateMachine.state).toBe('MENU');
        expect(load(s)).toBe(5);
      }
    }
  );

  it('allein ist er nach dem Üben leer', () => {
    const s = openSchool();
    practise(s);
    expect(load(s)).toBe(1);
    s.step(5);
    expect(load(s)).toBe(0);
  });
});

describe('Kobold-Schule: Verlassen und Pause', () => {
  it.each(['hit', 'grab', 'sleigh', 'done'])('räumt im Schritt %s auf dem Weg ins Menü auf', (step) => {
    const s = openSchool();
    s.ctx.screens.startRound();
    if (step !== 'hit') s.hit();
    if (step === 'sleigh') s.press();
    if (step === 'done') s.save();
    s.ctx.screens.openMainMenu();
    s.step(20);
    expect(s.ctx.stateMachine.state).toBe('MENU');
    expect(s.ctx.menu.panel.isVisible()).toBe(true);
    expect(s.sign.isVisible()).toBe(false);
    expect(s.target()).toBeUndefined();
    expect(s.ctx.gifts.getActiveCount()).toBe(0);
    expect((s.ctx.lasso as any).enabled).toBe(false);
    expect(s.rounds).not.toHaveBeenCalled();
    // Unless she had already done everything, the introduction starts again from the beginning.
    s.ctx.screens.startRound();
    expect(s.ctx.stateMachine.state).toBe(step === 'done' ? 'PLAYING' : 'TUTORIAL');
    if (step !== 'done') expect(s.flow.step).toBe('hit');
  });

  it('steht während einer Pause still und zeigt danach wieder das Schild', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    s.hit();
    s.ctx.engine.setGameplayPaused(true);
    s.ctx.screens.hideAll();
    s.step(60);
    expect(s.sign.isVisible()).toBe(false);
    expect((s.ctx.lasso as any).aimAssistFactor).toBe(1);
    s.ctx.engine.setGameplayPaused(false);
    s.step(0.1);
    expect(s.sign.isVisible()).toBe(true);
    expect(s.flow.step).toBe('grab');
  });

  it('beginnt bei „Neu starten“ aus der Pause von vorn', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    s.hit();
    s.ctx.engine.setGameplayPaused(true);
    s.ctx.screens.startRound();
    expect(s.flow.step).toBe('hit');
    expect(s.ctx.gifts.getActiveCount()).toBe(0);
    s.hit();
    expect(s.flow.step).toBe('grab');
  });

  it('führt auch nach „Neu starten“ aus dem Üben ins Menü zurück', () => {
    const s = openSchool();
    play(s.ctx, 5);
    s.flow.start('menu');
    s.ctx.screens.startRound();
    expect(s.flow.step).toBe('hit');
    s.flow.skip();
    expect(s.ctx.stateMachine.state).toBe('MENU');
  });
});

describe('Kobold-Schule: Schild', () => {
  const drawn = (s: ReturnType<typeof openSchool>): string[] => {
    const fillText = vi.fn();
    const real = s.sign.ctx;
    s.sign.ctx = new Proxy(real, { get: (t, k) => (k === 'fillText' ? fillText : t[k]) });
    s.sign.redraw();
    s.sign.ctx = real;
    return fillText.mock.calls.map(([text]) => text);
  };

  it('zeigt zu jedem Schritt seinen Satz in beiden Sprachen', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    expect(drawn(s)).toContain('Drück und triff die Zielscheibe!');
    i18n.setLanguage('pl');
    expect(drawn(s)).toContain('Naciśnij i traf w tarczę!');
    s.hit();
    expect(drawn(s)).toContain('Skieruj różdżkę na prezent!');
    s.press();
    expect(drawn(s)).toContain('Puść – prezent leci do sań!');
  });

  it('sagt „Halten“, solange das Geschenk wieder im Schnee liegt', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    s.hit();
    s.miss();
    expect(s.flow.step).toBe('sleigh');
    expect(drawn(s)).toContain('Halte den Zauberstab aufs Geschenk!');
    s.press();
    expect(drawn(s)).toContain('Loslassen – ab in den Schlitten!');
  });

  it('lässt sich anklicken, ohne Schüsse daneben aufzuhalten', () => {
    const s = openSchool();
    s.ctx.screens.startRound();
    const away = { origin: new THREE.Vector3(), direction: new THREE.Vector3(0, 0, 1) };
    expect((s.ctx.input as any).uiClickInterceptor(away)).toBe(false);
    s.sign.buttons.find((b: any) => b.id === 'btn-tutorial-skip').onClick();
    expect(s.ctx.stateMachine.state).toBe('PLAYING');
  });
});

describe('Kobold-Schule: Plätze', () => {
  it.each([
    ['Winterlichtung', createWinterLayout([])],
    ['Wohnzimmer', createRoomLayout()],
  ])('%s: vor der Spielerin und frei nebeneinander', (_name, layout) => {
    const { target, gift, sign, targetScale } = practicePlaces(layout);
    expect(target.z).toBeGreaterThanOrEqual(layout.laneFarZ);
    expect(gift.z).toBeLessThan(-0.9);
    expect(gift.z).toBeGreaterThan(target.z);
    const direction = (p: THREE.Vector3) => Math.atan2(p.x, -p.z);
    const signEdge = direction(sign) + 0.65 / Math.hypot(sign.x, sign.z);
    const targetEdge = (0.48 * targetScale) / -target.z;
    expect(signEdge).toBeLessThan(direction(target) - targetEdge);
    expect(gift.distanceTo(layout.sleighPosition)).toBeGreaterThan(1);
  });

  it('passen im Wohnzimmer in den Raum', () => {
    const { target, gift, sign } = practicePlaces(createRoomLayout());
    for (const place of [target, gift, sign]) {
      expect(Math.hypot(place.x, place.z)).toBeLessThan(2.5);
    }
  });

  it('gelten auch im Spiel: im Wohnzimmer klappt die ganze Schule', () => {
    const s = openSchool();
    s.ctx.passthrough.setEnabled(true);
    s.ctx.screens.startRound();
    expect(-s.target().getWorldCenter(new THREE.Vector3()).z).toBeLessThan(2.5);
    s.hit();
    const { minX, maxX, minZ, maxZ } = createRoomLayout().giftArea!;
    const { x, z } = s.gift().group.position;
    expect(x).toBeGreaterThan(minX - 0.1);
    expect(x).toBeLessThan(maxX + 0.1);
    expect(z).toBeGreaterThan(minZ - 0.1);
    expect(z).toBeLessThan(maxZ + 0.1);
    expect(s.gift().group.scale.x).toBe(createRoomLayout().goblinScale);
    s.miss();
    expect(s.gift().isCollectible()).toBe(true);
    s.save();
    expect(s.flow.step).toBe('done');
  });
});
