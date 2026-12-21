import './style.css';
import { DifficultyId } from './core/Config';
import { Engine } from './core/Engine';
import { EventBus } from './core/EventBus';
import { StateMachine } from './core/StateMachine';
import { InputManager } from './input/InputManager';
import { ParticleBurstPool } from './gameplay/ParticleBurstPool';
import { SnowballLauncher } from './gameplay/SnowballLauncher';
import { PracticeTargets } from './gameplay/PracticeTargets';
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

  // Paket 2: Unified XR/Desktop controls, candy-cane snowball launcher & practice targets
  const input = new InputManager(engine, bus);
  const particles = new ParticleBurstPool(engine.scene);
  const launcher = new SnowballLauncher(engine.scene, bus, input, particles);
  const practiceTargets = new PracticeTargets(bus, launcher);
  engine.scene.add(practiceTargets.group);

  // Keep desktop launcher hidden until the user dismisses the landing card
  input.setDesktopEnabled(false);

  bus.on('target:hit', ({ totalHits }) => {
    hudHits.textContent = `Treffer: ${totalHits}`;
    sleigh.pulseCelebrate();
  });

  engine.addUpdatable((dt, elapsed) => {
    input.update(dt, elapsed);
    winterWorld.update(dt, elapsed);
    sleigh.update(dt, elapsed);
    props.update(dt, elapsed);
    launcher.update(dt, elapsed);
    particles.update(dt);
    practiceTargets.update(dt, elapsed);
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
      'Tipp: Öffne diese Seite per HTTPS im Meta-Quest-Browser für echtes VR – oder teste den Werfer jetzt direkt im Browser.';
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
