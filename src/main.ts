import './style.css';
import { Engine } from './core/Engine';
import { EventBus } from './core/EventBus';
import { StateMachine } from './core/StateMachine';
import { WinterWorld } from './world/WinterWorld';
import { Sleigh } from './world/Sleigh';
import { WorldProps } from './world/Props';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement | null;
  const overlay = document.getElementById('overlay') as HTMLDivElement | null;
  const desktopHud = document.getElementById('desktop-hud') as HTMLDivElement | null;
  const btnVR = document.getElementById('btn-vr') as HTMLButtonElement | null;
  const btnHudVR = document.getElementById('btn-hud-vr') as HTMLButtonElement | null;
  const btnDesktop = document.getElementById('btn-desktop') as HTMLButtonElement | null;
  const xrStatus = document.getElementById('xr-status') as HTMLParagraphElement | null;

  if (!canvas || !overlay || !desktopHud || !btnVR || !btnHudVR || !btnDesktop || !xrStatus) {
    throw new Error('Fehlende DOM-Elemente in index.html');
  }

  const bus = new EventBus();
  const stateMachine = new StateMachine(bus, 'MENU');
  const engine = new Engine(canvas, bus);

  // Build Paket 1 world scene
  const winterWorld = new WinterWorld(engine.scene);
  const sleigh = new Sleigh();
  const props = new WorldProps();
  engine.scene.add(sleigh.group);
  engine.scene.add(props.group);

  engine.addUpdatable((dt, elapsed) => {
    winterWorld.update(dt, elapsed);
    sleigh.update(dt, elapsed);
    props.update(dt, elapsed);
  });

  // Start rendering immediately so the northern lights glow behind the menu card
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
      'Tipp: Öffne diese Seite per HTTPS im Meta-Quest-Browser für echtes VR – oder erkunde die Welt jetzt im Browser.';
  }

  const startVR = async (): Promise<void> => {
    const started = await engine.enterVR();
    if (started) {
      overlay.classList.add('hidden');
      desktopHud.classList.add('hidden');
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
    overlay.classList.add('hidden');
    desktopHud.classList.remove('hidden');
  });

  bus.on('xr:session-end', () => {
    overlay.classList.remove('hidden');
    desktopHud.classList.add('hidden');
    stateMachine.transition('MENU');
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !engine.isInXR()) {
      const isHidden = overlay.classList.contains('hidden');
      overlay.classList.toggle('hidden', !isHidden);
      desktopHud.classList.toggle('hidden', isHidden);
    }
  });
}

void bootstrap();
