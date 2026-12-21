import './style.css';
import { DifficultyId } from './core/Config';
import { Engine } from './core/Engine';
import { EventBus } from './core/EventBus';
import { StateMachine } from './core/StateMachine';
import { InputManager } from './input/InputManager';
import { ParticleBurstPool } from './gameplay/ParticleBurstPool';
import { SnowballLauncher } from './gameplay/SnowballLauncher';
import { GiftManager } from './gameplay/Gift';
import { GoblinManager } from './gameplay/Goblin';
import { StarLasso } from './gameplay/StarLasso';
import { DiegeticHUD } from './ui/DiegeticHUD';
import { WinterWorld } from './world/WinterWorld';
import { Sleigh } from './world/Sleigh';
import { WorldProps } from './world/Props';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement | null;
  const crosshair = document.getElementById('crosshair') as HTMLDivElement | null;
  const overlay = document.getElementById('overlay') as HTMLDivElement | null;
  const desktopHud = document.getElementById('desktop-hud') as HTMLDivElement | null;
  const hudHits = document.getElementById('hud-hits') as HTMLDivElement | null;
  const btnVR = document.getElementById('btn-vr') as HTMLButtonElement | null;
  const btnHudVR = document.getElementById('btn-hud-vr') as HTMLButtonElement | null;
  const btnDesktop = document.getElementById('btn-desktop') as HTMLButtonElement | null;
  const btnDifficulty = document.getElementById('btn-difficulty') as HTMLButtonElement | null;
  const btnHand = document.getElementById('btn-hand') as HTMLButtonElement | null;
  const btnTurbo = document.getElementById('btn-turbo') as HTMLButtonElement | null;
  const xrStatus = document.getElementById('xr-status') as HTMLParagraphElement | null;

  if (
    !canvas ||
    !crosshair ||
    !overlay ||
    !desktopHud ||
    !hudHits ||
    !btnVR ||
    !btnHudVR ||
    !btnDesktop ||
    !btnDifficulty ||
    !btnHand ||
    !btnTurbo ||
    !xrStatus
  ) {
    throw new Error('Fehlende DOM-Elemente in index.html');
  }

  const bus = new EventBus();
  const stateMachine = new StateMachine(bus, 'MENU');
  const engine = new Engine(canvas, bus);

  // Paket 1: Snowy clearing, sleigh & props
  const winterWorld = new WinterWorld(engine.scene);
  const sleigh = new Sleigh();
  const props = new WorldProps();
  engine.scene.add(sleigh.group);
  engine.scene.add(props.group);

  // Paket 2: Unified XR/Desktop controls & candy-cane snowball launcher
  const input = new InputManager(engine, bus);
  const particles = new ParticleBurstPool(engine.scene);
  const launcher = new SnowballLauncher(engine.scene, bus, input, particles);

  // Paket 3: Mischievous Ice Goblins & bouncy dropped gifts
  const gifts = new GiftManager(particles);
  const goblins = new GoblinManager(bus, launcher, gifts, particles, props.hidingSpots);

  // Paket 4: Star Lasso wand to reel in dropped gifts & toss them into Santa's sleigh
  const starLasso = new StarLasso(engine.scene, bus, input, gifts, sleigh, particles);
  const hudSign = new DiegeticHUD();

  engine.scene.add(gifts.group);
  engine.scene.add(goblins.group);
  engine.scene.add(hudSign.group);

  // Keep desktop hand tools hidden until play begins
  input.setDesktopEnabled(false);
  goblins.setAutoSpawning(true);
  goblins.spawnGoblin('peeker', false);
  goblins.spawnGoblin('runner', false);
  goblins.spawnGoblin('sledder', true);

  let lastGiftCount = -1;
  const refreshHUD = (hint?: string): void => {
    const hitCount = goblins.getTotalGoblinsHit();
    const giftCount = gifts.getActiveCount();
    const savedCount = starLasso.getTotalSaved();
    hudHits.textContent = `Kobolde: ${hitCount} • Im Schnee: ${giftCount} • Im Schlitten: ${savedCount}`;
    hudSign.updateState({
      title: 'RETTET DIE GESCHENKE!',
      goblinsHit: hitCount,
      giftsInSnow: giftCount,
      giftsSaved: savedCount,
      ...(hint ? { statusHint: hint } : {}),
    });
  };
  refreshHUD('Triff Kobolde & hol Geschenke mit dem Lasso!');

  bus.on('goblin:hit', ({ isGolden }) => {
    if (isGolden) {
      refreshHUD('Gold-Geschenk! Hol es mit dem Sternen-Lasso!');
    } else {
      refreshHUD('Super! Zieh das Geschenk mit dem Lasso heran!');
    }
  });

  bus.on('gift:saved', ({ giftType, totalSaved }) => {
    if (giftType === 'gold') {
      launcher.activateTurbo(6.5);
      refreshHUD(`GOLD-GESCHENK! Glitzer-Turbo aktiv! (${totalSaved} gerettet)`);
    } else {
      refreshHUD(`Pling! Schon ${totalSaved} Geschenke im Schlitten!`);
    }
  });

  engine.addUpdatable((dt, elapsed) => {
    input.update(dt, elapsed);
    winterWorld.update(dt, elapsed);
    sleigh.update(dt, elapsed);
    props.update(dt, elapsed);
    launcher.update(dt, elapsed);
    starLasso.update(dt, elapsed);
    goblins.update(dt, elapsed);
    gifts.update(dt, elapsed);
    particles.update(dt);

    const currentGifts = gifts.getActiveCount();
    if (currentGifts !== lastGiftCount) {
      lastGiftCount = currentGifts;
      refreshHUD();
    }
  });

  engine.start();

  // Check WebXR capability (Meta Quest 3 Browser)
  const vrSupported = await engine.checkVRSupport();
  if (vrSupported) {
    btnVR.disabled = false;
    btnVR.textContent = 'In VR starten (Meta Quest 3)';
    btnHudVR.classList.remove('hidden');
    xrStatus.textContent = 'WebXR bereit! Setz die Brille auf und tippe auf „In VR starten“.';
  } else {
    btnVR.disabled = true;
    btnVR.textContent = 'WebXR nur in VR-Brille verfügbar';
    xrStatus.textContent =
      'Tipp: Öffne diese Seite per HTTPS im Meta-Quest-Browser für echtes VR – oder spiele direkt im Browser.';
  }

  const setDesktopPlaying = (playing: boolean): void => {
    overlay.classList.toggle('hidden', playing);
    desktopHud.classList.toggle('hidden', !playing);
    crosshair.classList.toggle('hidden', !playing);
    input.setDesktopEnabled(playing);
    stateMachine.transition(playing ? 'PLAYING' : 'MENU');
  };

  const startVR = async (): Promise<void> => {
    const started = await engine.enterVR();
    if (started) {
      overlay.classList.add('hidden');
      desktopHud.classList.add('hidden');
      crosshair.classList.add('hidden');
      stateMachine.transition('PLAYING');
    }
  };

  btnVR.addEventListener('click', () => {
    void startVR();
  });

  btnHudVR.addEventListener('click', () => {
    void startVR();
  });

  btnDesktop.addEventListener('click', () => {
    setDesktopPlaying(true);
  });

  btnDifficulty.addEventListener('click', () => {
    const next: DifficultyId = launcher.getDifficulty() === 'snowflake' ? 'pro' : 'snowflake';
    launcher.setDifficulty(next);
    goblins.setDifficulty(next);
    starLasso.setDifficulty(next);
    btnDifficulty.textContent =
      next === 'snowflake' ? 'Schneeflocke (8 J.)' : 'Nordpol-Profi (10 J.)';
  });

  btnHand.addEventListener('click', () => {
    const next = input.toggleHandedness();
    btnHand.textContent = next === 'right' ? 'Werfer: Rechts' : 'Werfer: Links';
  });

  btnTurbo.addEventListener('click', () => {
    launcher.activateTurbo(6);
  });

  bus.on('xr:session-end', () => {
    setDesktopPlaying(false);
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !engine.isInXR()) {
      const currentlyPlaying = overlay.classList.contains('hidden');
      setDesktopPlaying(!currentlyPlaying);
    } else if (e.code === 'KeyT' && !engine.isInXR() && overlay.classList.contains('hidden')) {
      launcher.activateTurbo(6);
    }
  });
}

void bootstrap();
