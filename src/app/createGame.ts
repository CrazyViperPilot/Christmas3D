import { AudioManager } from '../audio/AudioManager';
import { Engine } from '../core/Engine';
import { EventBus } from '../core/EventBus';
import { StateMachine } from '../core/StateMachine';
import { features } from '../features';
import { GiftManager } from '../gameplay/Gift';
import { GoblinManager } from '../gameplay/Goblin';
import { ParticleBurstPool } from '../gameplay/ParticleBurstPool';
import { createRoomLayout, createWinterLayout } from '../gameplay/PlayLayout';
import { ScoreManager } from '../gameplay/ScoreManager';
import { ScorePopupPool } from '../gameplay/ScorePopupPool';
import { SnowballLauncher } from '../gameplay/SnowballLauncher';
import { SnowmanBoss } from '../gameplay/SnowmanBoss';
import { StarLasso } from '../gameplay/StarLasso';
import { WaveDirector } from '../gameplay/WaveDirector';
import { InputManager } from '../input/InputManager';
import { ProfileStore } from '../persistence/ProfileStore';
import { PassthroughMode } from '../world/PassthroughMode';
import { WorldProps } from '../world/Props';
import { Sleigh } from '../world/Sleigh';
import { WinterWorld } from '../world/WinterWorld';
import type { Dom } from './dom';
import { connectFeedback } from './feedback';
import type { GameContext, GameSystems } from './GameContext';
import { Hud } from './hud';
import { Landing } from './landing';
import { ScreenFlow } from './ScreenFlow';
import { connectShortcuts } from './shortcuts';

/** Creates and wires the whole game, ready for `engine.start()`. */
export function createGame(dom: Dom): GameContext {
  const systems = createSystems(dom.canvas);
  const { bus, store, audio, engine } = systems;

  const hud = new Hud(dom, systems);
  const landing = new Landing(dom, store, bus, {
    onEnterDesktop: () => screens.enterDesktop(),
    onStartXR: (mode) => void screens.startXR(mode),
    onActivePlayerChanged: () => {
      screens.applyActivePlayer();
      hud.refresh();
    },
    onFirstGesture: () => audio.unlockFromGesture(),
  });
  const screens: ScreenFlow = new ScreenFlow(systems, hud, landing);
  const ctx: GameContext = { ...systems, hud, screens, menu: screens.menu };

  connectLayouts(ctx);
  connectUpdates(ctx);
  connectFeedback(ctx);
  connectShortcuts(ctx, dom);
  for (const feature of features) feature.init(ctx);
  hud.refresh();
  void landing.detectHeadset(engine);
  return ctx;
}

function createSystems(canvas: HTMLCanvasElement): GameSystems {
  const bus = new EventBus();
  const stateMachine = new StateMachine(bus, 'MENU');
  const engine = new Engine(canvas, bus);
  const { scene } = engine;
  const store = new ProfileStore();
  const audio = new AudioManager(bus);
  const popups = new ScorePopupPool(scene);

  const world = new WinterWorld(scene);
  const sleigh = new Sleigh();
  const props = new WorldProps();
  const passthrough = new PassthroughMode(scene, world.backdropGroup, props.group);

  const input = new InputManager(engine, bus);
  const particles = new ParticleBurstPool(scene);
  const launcher = new SnowballLauncher(scene, bus, input, particles);
  const gifts = new GiftManager(particles);
  const goblins = new GoblinManager(bus, launcher, gifts, particles, props.hidingSpots, engine.camera);
  const lasso = new StarLasso(scene, bus, input, gifts, sleigh, particles);
  // Before WaveDirector: it must count a saved gift before that gift can end the round.
  const score = new ScoreManager(bus);
  const boss = new SnowmanBoss(scene, bus, launcher, gifts, particles);
  const waves = new WaveDirector({
    bus,
    stateMachine,
    goblins,
    gifts,
    boss,
    lasso,
    sleigh,
    score,
    particles,
  });
  scene.add(sleigh.group, props.group, gifts.group, goblins.group, boss.group);

  return {
    bus,
    engine,
    stateMachine,
    input,
    store,
    audio,
    launcher,
    lasso,
    goblins,
    gifts,
    boss,
    waves,
    score,
    sleigh,
    world,
    props,
    passthrough,
    particles,
    popups,
  };
}

/** Everything with a place or size of its own follows the living-room mode. */
function connectLayouts(ctx: GameContext): void {
  const { goblins, gifts, boss, sleigh, waves, particles, popups } = ctx;
  ctx.passthrough.setLayoutTargets({
    winter: createWinterLayout(ctx.props.hidingSpots),
    room: createRoomLayout(),
    targets: [goblins, gifts, boss, sleigh, waves, particles, popups],
    sign: ctx.hud.getSignGroup(),
  });
}

/** What moves on during a pause is in the `always` group: view, winter world and panels. */
function connectUpdates(ctx: GameContext): void {
  const { engine, input, world, passthrough, sleigh, props, screens, hud } = ctx;
  const { launcher, lasso, goblins, boss, gifts, waves, score, particles, popups } = ctx;

  engine.addUpdatable((dt, elapsed) => {
    input.update(dt, elapsed);
    world.update(dt, elapsed);
    passthrough.update(dt, elapsed);
    sleigh.update(dt, elapsed);
    props.update(dt, elapsed);
  }, 'always');
  engine.addUpdatable((dt, elapsed) => {
    launcher.update(dt, elapsed);
    lasso.update(dt, elapsed);
    goblins.update(dt, elapsed);
    boss.update(dt, elapsed);
    gifts.update(dt, elapsed);
    waves.update(dt);
    score.update(dt);
    particles.update(dt);
    popups.update(dt);
    hud.update();
  }, 'gameplay');
  engine.addUpdatable(() => screens.updateHover(), 'always');
}
