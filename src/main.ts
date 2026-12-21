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
import { ScoreManager, RoundResult } from './gameplay/ScoreManager';
import { SnowmanBoss } from './gameplay/SnowmanBoss';
import { WaveDirector } from './gameplay/WaveDirector';
import { DiegeticHUD } from './ui/DiegeticHUD';
import { WinterWorld } from './world/WinterWorld';
import { Sleigh } from './world/Sleigh';
import { WorldProps } from './world/Props';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement | null;
  const crosshair = document.getElementById('crosshair') as HTMLDivElement | null;
  const overlay = document.getElementById('overlay') as HTMLDivElement | null;
  const summaryOverlay = document.getElementById('round-summary') as HTMLDivElement | null;
  const summaryAwardTitle = document.getElementById('summary-award-title') as HTMLHeadingElement | null;
  const summaryAwardDesc = document.getElementById('summary-award-desc') as HTMLParagraphElement | null;
  const summaryScore = document.getElementById('summary-score') as HTMLElement | null;
  const summaryGifts = document.getElementById('summary-gifts') as HTMLElement | null;
  const summaryAcc = document.getElementById('summary-acc') as HTMLElement | null;
  const summaryCombo = document.getElementById('summary-combo') as HTMLElement | null;
  const btnReplay = document.getElementById('btn-replay') as HTMLButtonElement | null;

  const desktopHud = document.getElementById('desktop-hud') as HTMLDivElement | null;
  const hudPhase = document.getElementById('hud-phase') as HTMLDivElement | null;
  const hudHits = document.getElementById('hud-hits') as HTMLDivElement | null;
  const btnVR = document.getElementById('btn-vr') as HTMLButtonElement | null;
  const btnHudVR = document.getElementById('btn-hud-vr') as HTMLButtonElement | null;
  const btnDesktop = document.getElementById('btn-desktop') as HTMLButtonElement | null;
  const btnDifficulty = document.getElementById('btn-difficulty') as HTMLButtonElement | null;
  const btnHand = document.getElementById('btn-hand') as HTMLButtonElement | null;
  const btnBoss = document.getElementById('btn-boss') as HTMLButtonElement | null;
  const xrStatus = document.getElementById('xr-status') as HTMLParagraphElement | null;

  if (
    !canvas ||
    !crosshair ||
    !overlay ||
    !summaryOverlay ||
    !summaryAwardTitle ||
    !summaryAwardDesc ||
    !summaryScore ||
    !summaryGifts ||
    !summaryAcc ||
    !summaryCombo ||
    !btnReplay ||
    !desktopHud ||
    !hudPhase ||
    !hudHits ||
    !btnVR ||
    !btnHudVR ||
    !btnDesktop ||
    !btnDifficulty ||
    !btnHand ||
    !btnBoss ||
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

  // Paket 2–4: Controls, Candy-Cane Launcher, Goblins, Gifts & Star Lasso
  const input = new InputManager(engine, bus);
  const particles = new ParticleBurstPool(engine.scene);
  const launcher = new SnowballLauncher(engine.scene, bus, input, particles);
  const gifts = new GiftManager(particles);
  const goblins = new GoblinManager(bus, launcher, gifts, particles, props.hidingSpots);
  const starLasso = new StarLasso(engine.scene, bus, input, gifts, sleigh, particles);

  // Paket 5: ScoreManager, Giant Snowman Boss & 3-Phase WaveDirector
  const scoreManager = new ScoreManager(bus);
  const snowmanBoss = new SnowmanBoss(engine.scene, bus, launcher, gifts, particles);
  const waveDirector = new WaveDirector({
    bus,
    stateMachine,
    goblins,
    gifts,
    boss: snowmanBoss,
    lasso: starLasso,
    sleigh,
    score: scoreManager,
    particles,
  });
  const hudSign = new DiegeticHUD();

  engine.scene.add(gifts.group);
  engine.scene.add(goblins.group);
  engine.scene.add(snowmanBoss.group);
  engine.scene.add(hudSign.group);

  input.setDesktopEnabled(false);

  let currentHint = 'Klick/Trigger: Werfen • E/2. Hand: Sternen-Lasso!';
  let lastDisplayedSecond = -1;

  const formatTimer = (sec: number): string => {
    const total = Math.max(0, Math.ceil(sec));
    const mins = Math.floor(total / 60);
    const rem = total % 60;
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };

  const refreshHUD = (hint?: string): void => {
    if (hint) currentHint = hint;
    const score = scoreManager.getScore();
    const saved = scoreManager.getGiftsSaved();
    const combo = scoreManager.getCombo();
    const remSec = waveDirector.getTimeRemainingSeconds();

    hudPhase.textContent = `${waveDirector.getPhaseLabel()} • ${formatTimer(remSec)}`;
    hudHits.textContent = `Punkte: ${score} • Schlitten: ${saved} • Kombo: ${
      combo > 1 ? `x${combo}` : '-'
    }`;

    hudSign.updateState({
      title: waveDirector.getPhaseLabel().toUpperCase(),
      goblinsHit: scoreManager.getGoblinsHit(),
      giftsInSnow: gifts.getActiveCount(),
      giftsSaved: saved,
      score,
      combo,
      timeRemainingSec: remSec,
      statusHint: currentHint,
    });
  };
  refreshHUD();

  bus.on('wave:changed', ({ phase }) => {
    if (phase === 1) {
      refreshHUD('Triff Kobolde & wirf Geschenke in den Schlitten!');
    } else if (phase === 2) {
      refreshHUD('Achtung! Schnelle Backblech-Rodler & Gold-Geschenke!');
    } else {
      refreshHUD('FINALE! Zerlege den Riesen-Schneemann!');
    }
  });

  bus.on('goblin:hit', ({ isGolden }) => {
    refreshHUD(
      isGolden
        ? 'Gold-Geschenk! Hol es mit dem Lasso für Glitzer-Turbo!'
        : 'Treffer! Zieh das Geschenk mit dem Sternen-Lasso heran!'
    );
  });

  bus.on('boss:hit', ({ hpRemaining, stage }) => {
    if (stage === 2 && hpRemaining > 0) {
      refreshHUD('Haha! Sein Hut & Kopf sind weggeflogen!');
    } else if (stage === 1 && hpRemaining > 0) {
      refreshHUD('Fast geschafft! Noch die letzte Riesenkugel!');
    } else {
      refreshHUD(`Volltreffer auf den Riesen-Schneemann! (${hpRemaining} übrig)`);
    }
  });

  bus.on('boss:defeated', () => {
    refreshHUD('GESCHAFFT! Schnapp dir jetzt das Mega-Geschenk!');
  });

  bus.on('gift:saved', ({ giftType, totalSaved }) => {
    if (giftType === 'gold') {
      launcher.activateTurbo(6.5);
      refreshHUD('GOLD-GESCHENK! Glitzer-Turbo ist aktiv!');
    } else if (giftType === 'mega') {
      refreshHUD('MEGA-GESCHENK GERETTET! Polarlicht-Feuerwerk!');
    } else {
      refreshHUD(`Pling! Schon ${totalSaved} Geschenke im Schlitten!`);
    }
  });

  bus.on('combo:changed', () => {
    refreshHUD();
  });

  const showRoundSummary = (result: RoundResult): void => {
    summaryAwardTitle.textContent = result.award.title;
    summaryAwardDesc.textContent = result.award.description;
    summaryScore.textContent = `${result.score}`;
    summaryGifts.textContent = `${result.giftsSaved}`;
    summaryAcc.textContent = `${result.accuracyPercent}%`;
    summaryCombo.textContent = `x${Math.max(1, result.maxCombo)}`;

    if (!engine.isInXR()) {
      desktopHud.classList.add('hidden');
      crosshair.classList.add('hidden');
      input.setDesktopEnabled(false);
      summaryOverlay.classList.remove('hidden');
    } else {
      // In VR (until Paket 6's 3D RoundSummaryUI arrives), restart cleanly after fireworks
      refreshHUD(`${result.award.title}! ${result.score} Punkte!`);
    }
  };

  waveDirector.setRoundFinishedHandler((result) => {
    showRoundSummary(result);
  });

  engine.addUpdatable((dt, elapsed) => {
    input.update(dt, elapsed);
    winterWorld.update(dt, elapsed);
    sleigh.update(dt, elapsed);
    props.update(dt, elapsed);
    launcher.update(dt, elapsed);
    starLasso.update(dt, elapsed);
    goblins.update(dt, elapsed);
    snowmanBoss.update(dt, elapsed);
    gifts.update(dt, elapsed);
    waveDirector.update(dt);
    scoreManager.update(dt);
    particles.update(dt);

    if (waveDirector.isRunning()) {
      const sec = Math.ceil(waveDirector.getTimeRemainingSeconds());
      if (sec !== lastDisplayedSecond) {
        lastDisplayedSecond = sec;
        refreshHUD();
      }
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
      'Tipp: Öffne diese Seite per HTTPS im Meta-Quest-Browser für echtes VR – oder spiele eine komplette Runde im Browser.';
  }

  const startDesktopRound = (): void => {
    overlay.classList.add('hidden');
    summaryOverlay.classList.add('hidden');
    desktopHud.classList.remove('hidden');
    crosshair.classList.remove('hidden');
    input.setDesktopEnabled(true);
    waveDirector.startNewRound(true);
    refreshHUD();
  };

  const pauseToMenu = (): void => {
    overlay.classList.remove('hidden');
    summaryOverlay.classList.add('hidden');
    desktopHud.classList.add('hidden');
    crosshair.classList.add('hidden');
    input.setDesktopEnabled(false);
    waveDirector.stopRound();
    stateMachine.transition('MENU');
  };

  const startVR = async (): Promise<void> => {
    const started = await engine.enterVR();
    if (started) {
      overlay.classList.add('hidden');
      summaryOverlay.classList.add('hidden');
      desktopHud.classList.add('hidden');
      crosshair.classList.add('hidden');
      waveDirector.startNewRound(true);
      refreshHUD();
    }
  };

  btnVR.addEventListener('click', () => {
    void startVR();
  });

  btnHudVR.addEventListener('click', () => {
    void startVR();
  });

  btnDesktop.addEventListener('click', () => {
    startDesktopRound();
  });

  btnReplay.addEventListener('click', () => {
    startDesktopRound();
  });

  btnDifficulty.addEventListener('click', () => {
    const next: DifficultyId = launcher.getDifficulty() === 'snowflake' ? 'pro' : 'snowflake';
    launcher.setDifficulty(next);
    waveDirector.setDifficulty(next);
    btnDifficulty.textContent =
      next === 'snowflake' ? 'Schneeflocke (8 J.)' : 'Nordpol-Profi (10 J.)';
  });

  btnHand.addEventListener('click', () => {
    const next = input.toggleHandedness();
    btnHand.textContent = next === 'right' ? 'Werfer: Rechts' : 'Werfer: Links';
  });

  btnBoss.addEventListener('click', () => {
    waveDirector.skipToBoss();
  });

  bus.on('xr:session-end', () => {
    pauseToMenu();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !engine.isInXR()) {
      const currentlyPlaying =
        overlay.classList.contains('hidden') && summaryOverlay.classList.contains('hidden');
      if (currentlyPlaying) {
        pauseToMenu();
      } else {
        startDesktopRound();
      }
    } else if (
      e.code === 'KeyB' &&
      !engine.isInXR() &&
      overlay.classList.contains('hidden') &&
      summaryOverlay.classList.contains('hidden')
    ) {
      waveDirector.skipToBoss();
    } else if (
      e.code === 'KeyT' &&
      !engine.isInXR() &&
      overlay.classList.contains('hidden') &&
      summaryOverlay.classList.contains('hidden')
    ) {
      launcher.activateTurbo(6.5);
    }
  });
}

void bootstrap();
