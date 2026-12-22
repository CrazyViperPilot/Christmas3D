import { i18n } from '../../i18n';
import type { Feature } from '../Feature';
import { GoblinParade } from './GoblinParade';
import { ShootingStar } from './ShootingStar';

const GOLD = '#ffd166';
/** Goblins escape all the time; saying so each time would only cover the useful hints. */
const ESCAPED_HINT_PAUSE = 10;
/** Time to read a rarer or more useful hint before an escaped goblin may talk over it. */
const READING_SECONDS = 5;

/** Shooting star, goblin parade and what the sign says about escaped goblins. */
export const surprises: Feature = {
  init(ctx) {
    const { bus, engine, goblins, hud, input, launcher, particles, popups, stateMachine } = ctx;
    const random = (): number => Math.random();
    let quietSeconds = 0;
    let starSeenThisRound = false;
    const keepQuiet = (seconds: number): void => {
      quietSeconds = Math.max(quietSeconds, seconds);
    };

    const star = new ShootingStar({ bus, launcher, goblins, particles, random });
    engine.scene.add(star.group);
    const parade = new GoblinParade({
      bus,
      goblins,
      random,
      onStart: () => {
        hud.showHint(() => i18n.t.surprisesParadeHint);
        keepQuiet(READING_SECONDS);
      },
    });

    bus.on('wave:changed', ({ phase }) => {
      if (phase !== 1) return;
      quietSeconds = 0;
      starSeenThisRound = false;
    });
    // Both put a hint about the gift on the sign
    bus.on('goblin:hit', () => keepQuiet(READING_SECONDS));
    bus.on('gift:saved', () => keepQuiet(READING_SECONDS));
    bus.on('goblin:escaped', () => {
      // During the finale the sign belongs to the boss
      if (quietSeconds > 0 || stateMachine.state !== 'PLAYING') return;
      quietSeconds = ESCAPED_HINT_PAUSE;
      hud.showHint(() => i18n.t.surprisesEscapedHint);
    });
    bus.on('star:appeared', () => {
      if (starSeenThisRound) return;
      starSeenThisRound = true;
      keepQuiet(READING_SECONDS);
      hud.showHint(() => i18n.t.surprisesStarHint);
    });
    bus.on('star:caught', () => {
      keepQuiet(READING_SECONDS);
      popups.spawn(star.group.position, i18n.t.surprisesStarCaughtPopup, GOLD, 1.3);
      input.pulseLauncherHaptic(0.7, 110);
      hud.showHint(() => i18n.t.surprisesStarCaughtHint);
    });

    engine.addUpdatable((dt) => {
      quietSeconds = Math.max(0, quietSeconds - dt);
      star.update(dt);
      parade.update(dt);
    }, 'gameplay');
  },
};
