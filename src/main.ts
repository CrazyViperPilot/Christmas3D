import './style.css';
import * as THREE from 'three';
import { DifficultyId } from './core/Config';
import { Engine } from './core/Engine';
import { EventBus } from './core/EventBus';
import { i18n } from './core/I18n';
import { StateMachine } from './core/StateMachine';
import { InputManager } from './input/InputManager';
import { AudioManager } from './audio/AudioManager';
import { ParticleBurstPool } from './gameplay/ParticleBurstPool';
import { ScorePopupPool } from './gameplay/ScorePopupPool';
import { SnowballLauncher } from './gameplay/SnowballLauncher';
import { GiftManager, pickGiftPalette } from './gameplay/Gift';
import { GoblinManager } from './gameplay/Goblin';
import { createRoomLayout, createWinterLayout } from './gameplay/PlayLayout';
import { StarLasso } from './gameplay/StarLasso';
import { ScoreManager } from './gameplay/ScoreManager';
import { SnowmanBoss } from './gameplay/SnowmanBoss';
import { WaveDirector } from './gameplay/WaveDirector';
import { ProfileStore } from './persistence/ProfileStore';
import { DiegeticHUD } from './ui/DiegeticHUD';
import { MainMenuUI } from './ui/MainMenuUI';
import { VRKeyboard } from './ui/VRKeyboard';
import { RoundSummaryUI } from './ui/RoundSummaryUI';
import { PassHeadsetUI } from './ui/PassHeadsetUI';
import { VRPanel } from './ui/VRPanel';
import { WinterWorld } from './world/WinterWorld';
import { Sleigh } from './world/Sleigh';
import { WorldProps } from './world/Props';
import { PassthroughMode } from './world/PassthroughMode';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement | null;
  const crosshair = document.getElementById('crosshair') as HTMLDivElement | null;
  const overlay = document.getElementById('overlay') as HTMLDivElement | null;
  const btnLangDE = document.getElementById('btn-lang-de') as HTMLButtonElement | null;
  const btnLangPL = document.getElementById('btn-lang-pl') as HTMLButtonElement | null;
  const landingBadge = document.getElementById('landing-badge') as HTMLDivElement | null;
  const landingTitle = document.getElementById('landing-title') as HTMLHeadingElement | null;
  const landingSubtitle = document.getElementById('landing-subtitle') as HTMLParagraphElement | null;
  const landingDesc = document.getElementById('landing-desc') as HTMLParagraphElement | null;
  const prepProfilesEl = document.getElementById('prep-profiles') as HTMLDivElement | null;
  const prepAddForm = document.getElementById('prep-add-form') as HTMLFormElement | null;
  const prepNameInput = document.getElementById('prep-name-input') as HTMLInputElement | null;
  const btnPrepAdd = document.getElementById('btn-prep-add') as HTMLButtonElement | null;

  const desktopHud = document.getElementById('desktop-hud') as HTMLDivElement | null;
  const hudPlayer = document.getElementById('hud-player') as HTMLDivElement | null;
  const hudPhase = document.getElementById('hud-phase') as HTMLDivElement | null;
  const hudHits = document.getElementById('hud-hits') as HTMLDivElement | null;
  const btnVR = document.getElementById('btn-vr') as HTMLButtonElement | null;
  const btnAR = document.getElementById('btn-ar') as HTMLButtonElement | null;
  const btnHudVR = document.getElementById('btn-hud-vr') as HTMLButtonElement | null;
  const btnDesktop = document.getElementById('btn-desktop') as HTMLButtonElement | null;
  const btnLangHud = document.getElementById('btn-lang-hud') as HTMLButtonElement | null;
  const btnMute = document.getElementById('btn-mute') as HTMLButtonElement | null;
  const btnMenu3D = document.getElementById('btn-menu-3d') as HTMLButtonElement | null;
  const btnBoss = document.getElementById('btn-boss') as HTMLButtonElement | null;
  const xrStatus = document.getElementById('xr-status') as HTMLParagraphElement | null;

  if (
    !canvas ||
    !crosshair ||
    !overlay ||
    !btnLangDE ||
    !btnLangPL ||
    !landingBadge ||
    !landingTitle ||
    !landingSubtitle ||
    !landingDesc ||
    !prepProfilesEl ||
    !prepAddForm ||
    !prepNameInput ||
    !btnPrepAdd ||
    !desktopHud ||
    !hudPlayer ||
    !hudPhase ||
    !hudHits ||
    !btnVR ||
    !btnAR ||
    !btnHudVR ||
    !btnDesktop ||
    !btnLangHud ||
    !btnMute ||
    !btnMenu3D ||
    !btnBoss ||
    !xrStatus
  ) {
    throw new Error('Fehlende DOM-Elemente in index.html');
  }

  const bus = new EventBus();
  const stateMachine = new StateMachine(bus, 'MENU');
  const engine = new Engine(canvas, bus);
  const store = new ProfileStore();

  // Audio & 3D Score Popups
  const audio = new AudioManager(bus);
  const scorePopups = new ScorePopupPool(engine.scene);

  // Winter World, Sleigh, Props & Quest 3 Mixed Reality Passthrough
  const winterWorld = new WinterWorld(engine.scene);
  const sleigh = new Sleigh();
  const props = new WorldProps();
  const passthroughMode = new PassthroughMode(engine.scene, winterWorld.backdropGroup, props.group);
  engine.scene.add(sleigh.group);
  engine.scene.add(props.group);

  // Controls, Launcher, Goblins, Gifts, StarLasso, Boss & WaveDirector
  const input = new InputManager(engine, bus);
  const particles = new ParticleBurstPool(engine.scene);
  const launcher = new SnowballLauncher(engine.scene, bus, input, particles);
  const gifts = new GiftManager(particles);
  const goblins = new GoblinManager(bus, launcher, gifts, particles, props.hidingSpots);
  const starLasso = new StarLasso(engine.scene, bus, input, gifts, sleigh, particles);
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
  passthroughMode.setLayoutTargets({
    winter: createWinterLayout(props.hidingSpots),
    room: createRoomLayout(),
    targets: [goblins, gifts, snowmanBoss, sleigh],
    sign: hudSign.group,
  });

  engine.scene.add(gifts.group);
  engine.scene.add(goblins.group);
  engine.scene.add(snowmanBoss.group);
  engine.scene.add(hudSign.group);

  // 3D Spatial VR UI (Main Menu, DE/PL VR Keyboard, Summary, Pass-Headset)
  const vrKeyboard = new VRKeyboard((open) => input.setTextEntryActive(open));

  let vrSupported = false;
  let arSupported = false;

  const syncMuteUI = (): void => {
    const muted = audio.isMuted();
    btnMute.textContent = muted ? i18n.t.hudSoundOff : i18n.t.hudSoundOn;
    mainMenuUI.setMuted(muted);
  };

  const toggleAudioMute = (): boolean => {
    const muted = audio.toggleMute();
    syncMuteUI();
    return muted;
  };

  const applyStaticTranslations = (): void => {
    const t = i18n.t;
    const lang = i18n.language;

    document.documentElement.lang = lang;
    document.title = `${t.appTitle}: ${t.appSubtitle}`;

    btnLangDE.classList.toggle('active', lang === 'de');
    btnLangPL.classList.toggle('active', lang === 'pl');

    landingBadge.textContent = t.landingBadge;
    landingTitle.textContent = t.appTitle;
    landingSubtitle.textContent = t.appSubtitle;
    landingDesc.textContent = t.landingDescription;
    prepNameInput.placeholder = t.nameInputPlaceholder;
    btnPrepAdd.textContent = t.btnAddPlayer;
    btnDesktop.textContent = t.btnDesktopMenu;
    btnHudVR.textContent = t.btnHudVR;
    btnLangHud.textContent = t.menuLanguageButton;
    btnMenu3D.textContent = t.hudMenu3D;
    btnBoss.textContent = t.hudBossBtn;
    btnMute.textContent = audio.isMuted() ? t.hudSoundOff : t.hudSoundOn;

    btnVR.disabled = !vrSupported;
    btnVR.textContent = vrSupported ? t.btnVRReady : t.btnVRUnavailable;
    btnAR.disabled = !arSupported;
    btnAR.textContent = arSupported ? t.btnARReady : t.btnARUnavailable;
    xrStatus.textContent = vrSupported || arSupported ? t.xrStatusReady : t.xrStatusDesktop;
  };

  const syncDifficultyFromActivePlayer = (diff?: DifficultyId): void => {
    const active = store.getActivePlayer();
    const targetDiff = diff ?? active.preferredDifficulty;
    launcher.setDifficulty(targetDiff);
    waveDirector.setDifficulty(targetDiff);
  };

  const syncSleighForTeamMode = (): void => {
    if (store.getGameMode() !== 'team') return;
    sleigh.clearSavedGifts();
    const count = Math.min(24, store.getTeamProgress().giftsSaved);
    for (let i = 0; i < count; i++) {
      const pal = pickGiftPalette(i % 5 === 4 ? 'gold' : 'normal');
      sleigh.addSavedGiftVisual(pal.boxColor, pal.ribbonColor, 0.28);
    }
  };

  const hideAll3DPanels = (): void => {
    mainMenuUI.panel.setVisible(false);
    vrKeyboard.close();
    roundSummaryUI.hide();
    passHeadsetUI.hide();
  };

  const getVisible3DPanels = (): VRPanel[] => {
    const all = [mainMenuUI.panel, vrKeyboard.panel, roundSummaryUI.panel, passHeadsetUI.panel];
    return all.filter((p) => p.isVisible());
  };

  const updateHUDVisibilityForState = (): void => {
    const inGameplay = stateMachine.state === 'PLAYING' || stateMachine.state === 'BOSS';
    const htmlOverlayOpen = !overlay.classList.contains('hidden');
    if (!engine.isInXR()) {
      crosshair.classList.toggle('hidden', !inGameplay || htmlOverlayOpen);
      btnBoss.classList.toggle('hidden', !inGameplay);
      launcher.toolGroup.visible = inGameplay && !htmlOverlayOpen;
      starLasso.toolGroup.visible = inGameplay && !htmlOverlayOpen;
    }
  };

  const openMainMenu3D = (): void => {
    waveDirector.stopRound();
    hideAll3DPanels();
    stateMachine.transition('MENU');
    syncDifficultyFromActivePlayer();
    mainMenuUI.refresh();
    mainMenuUI.panel.setVisible(true);
    updateHUDVisibilityForState();
    refreshHUD(i18n.t.signMenuHint);
  };

  const startActivePlayerRound = (): void => {
    audio.unlockFromGesture();
    const active = store.getActivePlayer();
    syncDifficultyFromActivePlayer(active.preferredDifficulty);
    hideAll3DPanels();

    const isTeam = store.getGameMode() === 'team';
    if (isTeam) {
      syncSleighForTeamMode();
    }
    waveDirector.startNewRound(!isTeam);
    updateHUDVisibilityForState();
    refreshHUD(i18n.t.signStartHint(active.name));
  };

  const mainMenuUI: MainMenuUI = new MainMenuUI(store, {
    onStartRound: () => startActivePlayerRound(),
    onOpenNewPlayerKeyboard: () => {
      mainMenuUI.panel.setVisible(false);
      vrKeyboard.open({
        title: i18n.t.kbNewTitle,
        onSave: ({ name, icon, color }) => {
          store.createPlayer(name, icon, color, 'snowflake');
          renderPrepProfiles();
          openMainMenu3D();
        },
        onCancel: () => openMainMenu3D(),
      });
    },
    onOpenRenameKeyboard: (player) => {
      mainMenuUI.panel.setVisible(false);
      vrKeyboard.open({
        title: i18n.t.kbRenameTitle(player.name),
        initialName: player.name,
        initialIcon: player.icon,
        initialColor: player.color,
        onSave: ({ name, icon, color }) => {
          store.updatePlayer(player.id, { name, icon, color });
          renderPrepProfiles();
          openMainMenu3D();
        },
        onCancel: () => openMainMenu3D(),
      });
    },
    onDifficultyChanged: (diff) => {
      syncDifficultyFromActivePlayer(diff);
      renderPrepProfiles();
      refreshHUD();
    },
    onModeChanged: (mode) => {
      if (mode === 'team') syncSleighForTeamMode();
      else sleigh.clearSavedGifts();
      refreshHUD();
    },
    onToggleHandedness: () => input.toggleHandedness(),
    onToggleMute: () => toggleAudioMute(),
    onResetTeamSleigh: () => {
      sleigh.clearSavedGifts();
      refreshHUD();
    },
  });

  const roundSummaryUI: RoundSummaryUI = new RoundSummaryUI(store, {
    onPassToNextPlayer: (nextPlayer) => {
      roundSummaryUI.hide();
      stateMachine.transition('PASS_HEADSET');
      passHeadsetUI.show(nextPlayer);
      updateHUDVisibilityForState();
      refreshHUD(i18n.t.signPassHint(nextPlayer.name));
    },
    onReplaySamePlayer: () => startActivePlayerRound(),
    onBackToMenu: () => openMainMenu3D(),
  });

  const passHeadsetUI: PassHeadsetUI = new PassHeadsetUI(store, {
    onConfirmNextPlayer: (player) => {
      store.setActivePlayer(player.id);
      renderPrepProfiles();
      startActivePlayerRound();
    },
    onChooseOtherPlayer: () => openMainMenu3D(),
  });

  engine.scene.add(
    mainMenuUI.panel.group,
    vrKeyboard.panel.group,
    roundSummaryUI.panel.group,
    passHeadsetUI.panel.group
  );

  // Route trigger/mouse clicks to visible 3D VRPanels with crisp UI click sound
  input.setUIClickInterceptor((ray) => {
    const visiblePanels = getVisible3DPanels();
    if (visiblePanels.length === 0) return false;

    for (const panel of visiblePanels) {
      if (panel.handleClick(ray.origin, ray.direction)) {
        bus.emit('ui:click');
        return true;
      }
    }
    return true;
  });

  input.setDesktopEnabled(false);
  hideAll3DPanels();
  syncDifficultyFromActivePlayer();

  let currentHint = i18n.t.signReadyHint;
  let lastDisplayedSecond = -1;
  const tmpSleighPos = new THREE.Vector3();

  const formatTimer = (sec: number): string => {
    const total = Math.max(0, Math.ceil(sec));
    const mins = Math.floor(total / 60);
    const rem = total % 60;
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };

  const refreshHUD = (hint?: string): void => {
    if (hint) currentHint = hint;
    const t = i18n.t;
    const active = store.getActivePlayer();
    const score = scoreManager.getScore();
    const saved = scoreManager.getGiftsSaved();
    const combo = scoreManager.getCombo();
    const remSec = waveDirector.getTimeRemainingSeconds();
    const inGame = waveDirector.isRunning();

    hudPlayer.textContent = `${active.icon} ${active.name}`;
    hudPlayer.style.borderColor = active.color;

    if (inGame) {
      hudPhase.textContent = `${waveDirector.getPhaseLabel()} • ${formatTimer(remSec)}`;
    } else if (stateMachine.state === 'PASS_HEADSET') {
      hudPhase.textContent = t.hudPassHeadset;
    } else if (stateMachine.state === 'ROUND_END') {
      hudPhase.textContent = t.hudRoundDone;
    } else {
      hudPhase.textContent = t.hudMainMenu;
    }

    hudHits.textContent = `${t.hudPoints}: ${score} • ${t.hudSleigh}: ${saved} • ${t.hudCombo}: ${
      combo > 1 ? `x${combo}` : '-'
    }`;

    hudSign.updateState({
      title: inGame ? waveDirector.getPhaseLabel().toUpperCase() : t.appTitleUpper,
      playerName: `${active.icon} ${active.name}`,
      goblinsHit: scoreManager.getGoblinsHit(),
      giftsInSnow: gifts.getActiveCount(),
      giftsSaved: saved,
      score,
      combo,
      timeRemainingSec: inGame ? remSec : undefined,
      statusHint: currentHint,
    });
  };

  // Keep HTML, HUD & 3D sign synchronized whenever language switches (DE <-> PL)
  i18n.onChange(() => {
    applyStaticTranslations();
    if (stateMachine.state === 'MENU') {
      currentHint = i18n.t.signMenuHint;
    }
    refreshHUD();
  });

  // HTML Landing Profile Preparation Strip
  const renderPrepProfiles = (): void => {
    const profiles = store.getProfiles();
    const active = store.getActivePlayer();
    prepProfilesEl.innerHTML = '';

    for (const p of profiles) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `profile-chip${p.id === active.id ? ' active' : ''}`;
      btn.style.borderColor = p.id === active.id ? p.color : '';
      btn.textContent = `${p.icon} ${p.name}`;
      btn.addEventListener('click', () => {
        store.setActivePlayer(p.id);
        syncDifficultyFromActivePlayer();
        renderPrepProfiles();
        mainMenuUI.refresh();
        refreshHUD();
      });
      prepProfilesEl.appendChild(btn);
    }
  };
  renderPrepProfiles();

  prepAddForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = prepNameInput.value.trim();
    if (!val) return;
    store.createPlayer(val);
    prepNameInput.value = '';
    syncDifficultyFromActivePlayer();
    renderPrepProfiles();
    mainMenuUI.refresh();
    refreshHUD();
  });

  // Gameplay event reactions (Popups + Quest 3 Haptics + Localized Hints)
  bus.on('wave:changed', ({ phase }) => {
    if (phase === 1) {
      refreshHUD(i18n.t.hintWave1);
    } else if (phase === 2) {
      refreshHUD(i18n.t.hintWave2);
    } else {
      refreshHUD(i18n.t.hintWave3);
      input.pulseLauncherHaptic(0.55, 110);
      input.pulseLassoHaptic(0.55, 110);
    }
  });

  bus.on('goblin:hit', ({ isGolden, worldX, worldY, worldZ }) => {
    scorePopups.spawn(
      new THREE.Vector3(worldX, worldY, worldZ),
      isGolden ? i18n.t.popupGold : i18n.t.popupHit,
      isGolden ? '#ffd166' : '#6ef3d6',
      isGolden ? 1.15 : 0.92
    );
    input.pulseLauncherHaptic(isGolden ? 0.65 : 0.45, 65);
    refreshHUD(isGolden ? i18n.t.hintGoldGoblinHit : i18n.t.hintGoblinHit);
  });

  bus.on('boss:hit', ({ hpRemaining, stage, stagePopped }) => {
    const bossPos = snowmanBoss.getPopupPosition(new THREE.Vector3());
    if (stagePopped) {
      input.pulseLauncherHaptic(0.75, 120);
      input.pulseLassoHaptic(0.55, 100);
      scorePopups.spawn(
        bossPos,
        stage === 2 ? i18n.t.popupBossHat : i18n.t.popupBossBall,
        '#ff8fab',
        1.35
      );
    } else {
      scorePopups.spawn(bossPos, i18n.t.popupBoing, '#8ae9ff', 1.0);
    }

    if (stage === 2 && hpRemaining > 0) {
      refreshHUD(i18n.t.hintBossStage2);
    } else if (stage === 1 && hpRemaining > 0) {
      refreshHUD(i18n.t.hintBossStage1);
    } else {
      refreshHUD(i18n.t.hintBossHit(hpRemaining));
    }
  });

  bus.on('boss:defeated', ({ bonusPoints }) => {
    input.pulseLauncherHaptic(0.85, 180);
    input.pulseLassoHaptic(0.85, 180);
    scorePopups.spawn(
      snowmanBoss.getPopupPosition(new THREE.Vector3()),
      i18n.t.popupBossDefeated(bonusPoints),
      '#ffd166',
      1.5
    );
    refreshHUD(i18n.t.hintBossDefeated);
  });

  bus.on('gift:saved', ({ giftType, points, totalSaved }) => {
    sleigh.getDropZoneWorldPosition(tmpSleighPos);
    if (giftType === 'gold') {
      launcher.activateTurbo(6.5);
      scorePopups.spawn(tmpSleighPos, i18n.t.popupTurbo, '#ffd166', 1.3);
      input.pulseLauncherHaptic(0.7, 110);
      refreshHUD(i18n.t.hintGoldSaved);
    } else if (giftType === 'mega') {
      scorePopups.spawn(tmpSleighPos, i18n.t.popupMega(points), '#ff5964', 1.45);
      refreshHUD(i18n.t.hintMegaSaved);
    } else {
      scorePopups.spawn(tmpSleighPos, `+${points}`, '#6ef3d6', 1.05);
      refreshHUD(i18n.t.hintGiftSaved(totalSaved));
    }
  });

  bus.on('combo:changed', ({ combo }) => {
    if (combo >= 4 && combo % 2 === 0) {
      sleigh.getDropZoneWorldPosition(tmpSleighPos);
      tmpSleighPos.y += 0.55;
      scorePopups.spawn(tmpSleighPos, i18n.t.popupCombo(combo), '#ff8fab', 1.2);
    }
    refreshHUD();
  });

  waveDirector.setRoundFinishedHandler((result) => {
    const savedRecord = store.recordRoundResult(result);
    renderPrepProfiles();
    mainMenuUI.refresh();
    input.pulseLauncherHaptic(0.7, 140);
    input.pulseLassoHaptic(0.7, 140);
    roundSummaryUI.show({
      player: savedRecord.player,
      result,
      isNewPersonalBest: savedRecord.isNewPersonalBest,
      teamGoalReachedNow: savedRecord.teamGoalReachedNow,
    });
    updateHUDVisibilityForState();
    refreshHUD(
      `${savedRecord.player.name}: ${result.award.title}! (${i18n.t.menuPlayerPoints(result.score)})`
    );
  });

  engine.addUpdatable((dt, elapsed) => {
    input.update(dt, elapsed);
    winterWorld.update(dt, elapsed);
    passthroughMode.update(dt, elapsed);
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
    scorePopups.update(dt);

    const visiblePanels = getVisible3DPanels();
    if (visiblePanels.length > 0 && (engine.isInXR() || overlay.classList.contains('hidden'))) {
      const uiRay = input.getUIRay();
      for (const panel of visiblePanels) {
        panel.updateHover(uiRay.origin, uiRay.direction);
      }
    }

    if (waveDirector.isRunning()) {
      const sec = Math.ceil(waveDirector.getTimeRemainingSeconds());
      if (sec !== lastDisplayedSecond) {
        lastDisplayedSecond = sec;
        refreshHUD();
      }
    }
  });

  if (import.meta.env.DEV) {
    // Hook for the browser tests in e2e/; stripped from the production build.
    Object.assign(window, {
      __game: {
        bus,
        engine,
        input,
        store,
        stateMachine,
        waveDirector,
        scoreManager,
        goblins,
        gifts,
        snowmanBoss,
        launcher,
        starLasso,
        sleigh,
        passthroughMode,
        vrKeyboard,
        mainMenuUI,
        i18n,
        startXR: (mode: 'vr' | 'ar') => startXR(mode),
        startRound: () => startActivePlayerRound(),
        openMainMenu: () => openMainMenu3D(),
      },
    });
  }

  engine.start();
  applyStaticTranslations();
  refreshHUD();

  // Check WebXR VR & Mixed Reality (AR Passthrough) capability on Meta Quest 3
  [vrSupported, arSupported] = await Promise.all([
    engine.checkVRSupport(),
    engine.checkARSupport(),
  ]);
  if (vrSupported) {
    btnHudVR.classList.remove('hidden');
  }
  applyStaticTranslations();

  const enterDesktop3DMenu = (): void => {
    audio.unlockFromGesture();
    passthroughMode.setEnabled(false);
    overlay.classList.add('hidden');
    desktopHud.classList.remove('hidden');
    input.setDesktopEnabled(true);
    openMainMenu3D();
  };

  const showHtmlLanding = (): void => {
    waveDirector.stopRound();
    passthroughMode.setEnabled(false);
    hideAll3DPanels();
    overlay.classList.remove('hidden');
    desktopHud.classList.add('hidden');
    crosshair.classList.add('hidden');
    input.setDesktopEnabled(false);
    renderPrepProfiles();
  };

  const startXR = async (mode: 'vr' | 'ar'): Promise<void> => {
    audio.unlockFromGesture();
    const started = mode === 'ar' ? await engine.enterAR() : await engine.enterVR();
    if (started) {
      passthroughMode.setEnabled(mode === 'ar');
      overlay.classList.add('hidden');
      desktopHud.classList.add('hidden');
      crosshair.classList.add('hidden');
      openMainMenu3D();
    }
  };

  btnLangDE.addEventListener('click', () => {
    audio.unlockFromGesture();
    i18n.setLanguage('de');
    bus.emit('ui:click');
  });

  btnLangPL.addEventListener('click', () => {
    audio.unlockFromGesture();
    i18n.setLanguage('pl');
    bus.emit('ui:click');
  });

  btnLangHud.addEventListener('click', () => {
    audio.unlockFromGesture();
    i18n.toggleLanguage();
    bus.emit('ui:click');
  });

  btnVR.addEventListener('click', () => {
    void startXR('vr');
  });

  btnAR.addEventListener('click', () => {
    void startXR('ar');
  });

  btnHudVR.addEventListener('click', () => {
    void startXR('vr');
  });

  btnDesktop.addEventListener('click', () => {
    enterDesktop3DMenu();
  });

  btnMute.addEventListener('click', () => {
    toggleAudioMute();
  });

  btnMenu3D.addEventListener('click', () => {
    bus.emit('ui:click');
    openMainMenu3D();
  });

  btnBoss.addEventListener('click', () => {
    waveDirector.skipToBoss();
    updateHUDVisibilityForState();
  });

  bus.on('xr:session-end', () => {
    showHtmlLanding();
  });

  window.addEventListener('keydown', (e) => {
    // The 3D keyboard marks the keys it has used, including the ESC that closed it.
    if (e.defaultPrevented || engine.isInXR() || vrKeyboard.panel.isVisible()) return;
    if (e.code === 'Escape') {
      if (!overlay.classList.contains('hidden')) {
        enterDesktop3DMenu();
      } else if (stateMachine.state === 'PLAYING' || stateMachine.state === 'BOSS') {
        openMainMenu3D();
      } else {
        showHtmlLanding();
      }
    } else if (e.code === 'KeyM' && overlay.classList.contains('hidden')) {
      toggleAudioMute();
    } else if (
      e.code === 'KeyB' &&
      (stateMachine.state === 'PLAYING' || stateMachine.state === 'BOSS')
    ) {
      waveDirector.skipToBoss();
      updateHUDVisibilityForState();
    } else if (
      e.code === 'KeyT' &&
      (stateMachine.state === 'PLAYING' || stateMachine.state === 'BOSS')
    ) {
      launcher.activateTurbo(6.5);
    }
  });
}

void bootstrap();
