import type * as THREE from 'three';
import { i18n } from '../i18n';
import { DiegeticHUD } from '../ui/DiegeticHUD';
import type { Dom } from './dom';
import type { GameSystems } from './GameContext';
import type { Landing } from './landing';

function formatTimer(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const rest = total % 60;
  return `${Math.floor(total / 60)}:${rest.toString().padStart(2, '0')}`;
}

const NOTICE_MS = 6000;

/** Live round numbers and hints: on the wooden sign in 3D and in the bar at the top of the browser. */
export class Hud {
  private readonly dom: Dom;
  private readonly systems: GameSystems;
  private readonly landing: Landing;
  private readonly sign = new DiegeticHUD();
  private hint: () => string = () => i18n.t.signReadyHint;
  private notice: () => string = () => '';
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;
  private lastDisplayedSecond = -1;

  constructor(dom: Dom, systems: GameSystems, landing: Landing) {
    this.dom = dom;
    this.systems = systems;
    this.landing = landing;
    systems.engine.scene.add(this.sign.group);
    i18n.onChange(() => this.refresh());
    systems.bus.on('state:changed', () => this.updateVisibility());
  }

  /** The wooden sign, for whoever moves it to another place. */
  public getSignGroup(): THREE.Group {
    return this.sign.group;
  }

  /** Shows a hint on the wooden sign. A function, so that it can follow a language switch. */
  public showHint(text: () => string): void {
    this.hint = text;
    this.refresh();
  }

  /** Shows a short message over the browser view for a few seconds, also above open panels. */
  public showNotice(text: () => string): void {
    this.notice = text;
    this.refresh();
    this.dom.hudNotice.classList.remove('hidden');
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => this.dom.hudNotice.classList.add('hidden'), NOTICE_MS);
  }

  public refresh(): void {
    const { store, score, waves, gifts, audio } = this.systems;
    const { hudPlayer, hudPhase, hudHits } = this.dom;
    const t = i18n.t;
    const active = store.getActivePlayer();
    const saved = score.getGiftsSaved();
    const combo = score.getCombo();
    const inRound = waves.isRunning();
    const timeRemainingSec = inRound ? waves.getTimeRemainingSeconds() : undefined;
    const playerName = `${active.icon} ${active.name}`;

    hudPlayer.textContent = playerName;
    hudPlayer.style.borderColor = active.color;
    hudPhase.textContent =
      timeRemainingSec === undefined
        ? this.getScreenLabel()
        : `${waves.getPhaseLabel()} • ${formatTimer(timeRemainingSec)}`;
    hudHits.textContent = `${t.hudPoints}: ${score.getScore()} • ${t.hudSleigh}: ${saved} • ${
      t.hudCombo
    }: ${combo > 1 ? `x${combo}` : '-'}`;

    this.dom.hudNotice.textContent = this.notice();
    this.dom.btnMute.title = t.hudSoundTooltip;
    this.dom.btnMute.textContent = audio.isMuted() ? t.hudSoundOff : t.hudSoundOn;
    this.dom.btnLangHud.textContent = t.menuLanguageButton;
    this.dom.btnMenu3D.textContent = t.hudMenu3D;
    this.dom.btnBoss.textContent = t.hudBossBtn;
    this.dom.btnHudVR.textContent = t.btnHudVR;

    this.sign.updateState({
      title: inRound ? waves.getPhaseLabel().toUpperCase() : t.appTitleUpper,
      playerName,
      goblinsHit: score.getGoblinsHit(),
      giftsInSnow: gifts.getActiveCount(),
      giftsSaved: saved,
      score: score.getScore(),
      combo,
      timeRemainingSec,
      statusHint: this.hint(),
    });
  }

  /** Crosshair, boss button and hand tools of the browser view follow the current screen. */
  public updateVisibility(): void {
    const { engine, stateMachine, launcher, lasso } = this.systems;
    if (engine.isInXR()) {
      // The tools follow the controllers there, and nobody aims with the mouse.
      this.dom.crosshair.classList.add('hidden');
      return;
    }

    const { state } = stateMachine;
    const inRound = state === 'PLAYING' || state === 'BOSS';
    const toolsInHand = (inRound || state === 'TUTORIAL') && !this.landing.isOpen();
    const aiming = toolsInHand && !engine.isGameplayPaused();
    this.dom.crosshair.classList.toggle('hidden', !aiming);
    // Only for developing, and only as long as there is a boss to jump to.
    this.dom.btnBoss.classList.toggle('hidden', !import.meta.env.DEV || state !== 'PLAYING');
    launcher.toolGroup.visible = toolsInHand;
    lasso.toolGroup.visible = toolsInHand;
  }

  /** Redraws only when the displayed second changes. */
  public update(): void {
    if (!this.systems.waves.isRunning()) return;
    const second = Math.ceil(this.systems.waves.getTimeRemainingSeconds());
    if (second === this.lastDisplayedSecond) return;
    this.lastDisplayedSecond = second;
    this.refresh();
  }

  private getScreenLabel(): string {
    switch (this.systems.stateMachine.state) {
      case 'TUTORIAL':
        return i18n.t.tutorialPractice;
      case 'PASS_HEADSET':
        return i18n.t.hudPassHeadset;
      case 'ROUND_END':
        return i18n.t.hudRoundDone;
      default:
        return i18n.t.hudMainMenu;
    }
  }
}
