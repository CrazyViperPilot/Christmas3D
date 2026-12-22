import type { XRStartResult } from '../core/Engine';
import type { PlayerProfile, RoundResult } from '../core/types';
import { i18n } from '../i18n';
import { awardText } from '../i18n/awards';
import type { FireEvent } from '../input/InputManager';
import { MainMenuUI } from '../ui/MainMenuUI';
import { PassHeadsetUI } from '../ui/PassHeadsetUI';
import { RoundSummaryUI } from '../ui/RoundSummaryUI';
import { VRKeyboard, type VRKeyboardResult } from '../ui/VRKeyboard';
import type { VRPanel } from '../ui/VRPanel';
import type { GameSystems } from './GameContext';
import type { Hud } from './hud';
import type { Landing } from './landing';
import { PanelOpening } from './PanelOpening';
import { showTeamSleigh } from './teamSleigh';

export interface PanelOptions {
  /**
   * By default a visible panel swallows every shot and opens at eye height. Set to false if she
   * plays while it is open: shots pass beside it, and it keeps the height it was given.
   */
  blocksShots?: boolean;
}

/** Decides which screen is open: landing page, 3D panels or the round itself. */
export class ScreenFlow {
  public readonly menu: MainMenuUI;
  public readonly keyboard: VRKeyboard;

  private readonly systems: GameSystems;
  private readonly hud: Hud;
  private readonly landing: Landing;
  private readonly summary: RoundSummaryUI;
  private readonly passHeadset: PassHeadsetUI;
  private readonly panels = new Map<VRPanel, Required<PanelOptions>>();
  private readonly opening: PanelOpening;
  private handlingClick = false;
  private roundGate: (player: PlayerProfile) => boolean = () => false;
  private xrStartPending = false;

  constructor(systems: GameSystems, hud: Hud, landing: Landing) {
    this.systems = systems;
    this.hud = hud;
    this.landing = landing;
    this.opening = new PanelOpening(systems.engine);
    const { store, input, bus, waves, audio } = systems;

    this.keyboard = new VRKeyboard((open) => input.setTextEntryActive(open));
    this.menu = this.createMenu();
    this.menu.setMuted(audio.isMuted());
    this.summary = new RoundSummaryUI(store, {
      onPassToNextPlayer: (nextPlayer) => this.openPassHeadset(nextPlayer),
      onReplaySamePlayer: () => this.startRound(),
      onBackToMenu: () => this.openMainMenu(),
    });
    this.passHeadset = new PassHeadsetUI(store, {
      onConfirmNextPlayer: (player) => {
        store.setActivePlayer(player.id);
        this.startRound();
      },
      onChooseOtherPlayer: () => this.openMainMenu(),
    });
    for (const { panel } of [this.menu, this.keyboard, this.summary, this.passHeadset]) {
      this.registerPanel(panel);
    }

    input.setUIClickInterceptor((ray) => this.handleClick(ray));
    input.setDesktopEnabled(false);
    waves.setRoundFinishedHandler((result) => this.finishRound(result));
    bus.on('xr:session-end', () => this.showLanding());
    this.applyActivePlayer();
  }

  /** Adds a panel to the scene, hidden. From now on it takes clicks and gives way to other screens. */
  public registerPanel(panel: VRPanel, { blocksShots = true }: PanelOptions = {}): void {
    this.panels.set(panel, { blocksShots });
    if (blocksShots) this.opening.followEyes(panel);
    this.systems.engine.scene.add(panel.group);
    panel.setVisible(false);
  }

  /**
   * Shows one panel and hides all others. Unless a click on another panel led here, she may
   * still be shooting: then its buttons ignore the first moment, or always if `guarded` is set.
   */
  public show(panel: VRPanel, { guarded = !this.handlingClick } = {}): void {
    const isOpening = !panel.isVisible();
    for (const other of this.panels.keys()) {
      if (other !== panel) this.hide(other);
    }
    panel.setVisible(true);
    panel.redraw();
    if (isOpening) this.opening.opened(panel, guarded);
    this.hud.updateVisibility();
  }

  public hideAll(): void {
    for (const panel of this.panels.keys()) this.hide(panel);
  }

  /** Runs before every round. If it returns true, the round does not start: the gate took over. */
  public setRoundGate(gate: (player: PlayerProfile) => boolean): void {
    this.roundGate = gate;
  }

  public openMainMenu(): void {
    this.leaveRound();
    this.systems.stateMachine.transition('MENU');
    this.applyActivePlayer();
    this.menu.refresh();
    this.show(this.menu.panel);
    this.hud.showHint(() => i18n.t.signMenuHint);
  }

  public startRound(): void {
    const { audio, store, sleigh, waves, engine } = this.systems;
    const player = store.getActivePlayer();
    audio.unlockFromGesture();
    this.applyActivePlayer();
    this.hideAll();
    engine.setGameplayPaused(false);
    if (this.roundGate(player)) return;

    const isTeam = store.getGameMode() === 'team';
    if (isTeam) showTeamSleigh(sleigh, store);
    waves.startNewRound(!isTeam);
    // The end of a pause is no change of state.
    this.hud.updateVisibility();
    this.hud.showHint(() => i18n.t.signStartHint(player.name));
  }

  /** The sleigh between two rounds: with everything the team has saved, or empty for a single player. */
  public resetSleigh(): void {
    const { store, sleigh } = this.systems;
    if (store.getGameMode() === 'team') showTeamSleigh(sleigh, store);
    else sleigh.clearSavedGifts();
  }

  public skipToBoss(): void {
    this.systems.waves.skipToBoss();
  }

  public isLandingOpen(): boolean {
    return this.landing.isOpen();
  }

  /** Back to the HTML page. */
  public showLanding(): void {
    const { stateMachine, passthrough, input } = this.systems;
    this.leaveRound();
    stateMachine.transition('MENU');
    passthrough.setEnabled(false);
    this.landing.show();
    input.setDesktopEnabled(false);
    this.hud.updateVisibility();
    this.hud.showHint(() => i18n.t.signMenuHint);
  }

  /** From the HTML page into the 3D menu, played with mouse and keyboard. */
  public enterDesktop(): void {
    const { audio, passthrough, input } = this.systems;
    audio.unlockFromGesture();
    passthrough.setEnabled(false);
    this.landing.setXRProblem(null);
    this.landing.hide('desktop');
    input.setDesktopEnabled(true);
    this.openMainMenu();
  }

  /** Further calls are ignored while a session is starting or running. */
  public async startXR(mode: 'vr' | 'ar'): Promise<void> {
    const { audio, engine, passthrough } = this.systems;
    if (this.xrStartPending || engine.isInXR()) return;

    this.landing.setXRProblem(null);
    audio.unlockFromGesture();
    let result: XRStartResult;
    this.xrStartPending = true;
    try {
      result = mode === 'ar' ? await engine.enterAR() : await engine.enterVR();
    } finally {
      this.xrStartPending = false;
    }
    if (result !== 'started') {
      const problem = (): string => (result === 'declined' ? i18n.t.xrDeclined : i18n.t.xrStartFailed);
      if (this.landing.isOpen()) this.landing.setXRProblem(problem);
      else this.hud.showNotice(problem);
      return;
    }

    passthrough.setEnabled(mode === 'ar');
    this.landing.hide('xr');
    this.openMainMenu();
  }

  /** Gives the active player her difficulty and her throwing hand. */
  public applyActivePlayer(): void {
    const { store, launcher, waves, input } = this.systems;
    const { preferredDifficulty, handedness } = store.getActivePlayer();
    launcher.setDifficulty(preferredDifficulty);
    waves.setDifficulty(preferredDifficulty);
    if (input.getHandedness() !== handedness) input.setHandedness(handedness);
  }

  public toggleMute(): boolean {
    const muted = this.systems.audio.toggleMute();
    this.menu.setMuted(muted);
    this.hud.refresh();
    return muted;
  }

  /** Moves the pointer dot and highlights buttons; call once per frame. */
  public updateHover(): void {
    const { engine, input } = this.systems;
    if (!engine.isInXR() && this.landing.isOpen()) return;
    let ray: FireEvent | null = null;
    for (const panel of this.panels.keys()) {
      if (!panel.isVisible()) continue;
      ray ??= input.getUIRay();
      panel.updateHover(ray.origin, ray.direction);
    }
  }

  private hide(panel: VRPanel): void {
    // The keyboard also has to give the real keys back to the game.
    if (panel === this.keyboard.panel) this.keyboard.close();
    else panel.setVisible(false);
  }

  /** Routes a trigger press or mouse click to the visible panels. True means: no shot. */
  private handleClick(ray: FireEvent): boolean {
    let blocked = false;
    const guarded = this.opening.isGuarded();
    // A click may open or close panels, so it must not see the ones it has just opened.
    const visible = [...this.panels].filter(([panel]) => panel.isVisible());
    for (const [panel, { blocksShots }] of visible) {
      if (guarded) {
        blocked ||= blocksShots || panel.updateHover(ray.origin, ray.direction).hoveredButton !== null;
      } else if (this.clickPanel(panel, ray)) {
        this.systems.bus.emit('ui:click');
        return true;
      } else {
        blocked ||= blocksShots;
      }
    }
    return blocked;
  }

  private clickPanel(panel: VRPanel, ray: FireEvent): boolean {
    this.handlingClick = true;
    try {
      return panel.handleClick(ray.origin, ray.direction);
    } finally {
      this.handlingClick = false;
    }
  }

  /** A round that is left also ends its pause, or the next one would stand still. */
  private leaveRound(): void {
    this.systems.waves.stopRound();
    this.systems.engine.setGameplayPaused(false);
    this.hideAll();
  }

  private finishRound(result: RoundResult): void {
    const { store, input, bus } = this.systems;
    const { player, isNewPersonalBest, teamGoalReachedNow } = store.recordRoundResult(result);

    input.pulseLauncherHaptic(0.7, 140);
    input.pulseLassoHaptic(0.7, 140);
    this.summary.setData({ player, result, isNewPersonalBest, teamGoalReachedNow });
    this.show(this.summary.panel);
    this.hud.showHint(() => {
      const { title } = awardText(result.awardId, result.maxCombo);
      return `${player.name}: ${title}! (${i18n.t.menuPlayerPoints(result.score)})`;
    });
    bus.emit('round:recorded', { player, result, teamGoalReachedNow });
  }

  private openPassHeadset(nextPlayer: PlayerProfile): void {
    this.systems.stateMachine.transition('PASS_HEADSET');
    this.passHeadset.setPlayer(nextPlayer);
    // A double click on "hand on" must not start the round before her sister wears the headset.
    this.show(this.passHeadset.panel, { guarded: true });
    this.hud.showHint(() => i18n.t.signPassHint(nextPlayer.name));
  }

  private openKeyboard(
    title: () => string,
    onSave: (result: VRKeyboardResult) => void,
    player?: PlayerProfile
  ): void {
    this.hideAll();
    this.keyboard.open({
      title,
      initialName: player?.name,
      initialIcon: player?.icon,
      initialColor: player?.color,
      onSave: (result) => {
        onSave(result);
        this.openMainMenu();
      },
      onCancel: () => this.openMainMenu(),
    });
    this.opening.opened(this.keyboard.panel, false);
  }

  private createMenu(): MainMenuUI {
    const { store, sleigh } = this.systems;
    return new MainMenuUI(store, {
      onStartRound: () => this.startRound(),
      onOpenNewPlayerKeyboard: () =>
        this.openKeyboard(
          () => i18n.t.kbNewTitle,
          ({ name, icon, color }) => store.createPlayer(name, icon, color, 'snowflake')
        ),
      onOpenRenameKeyboard: (player) =>
        this.openKeyboard(
          () => i18n.t.kbRenameTitle(player.name),
          (changes) => store.updatePlayer(player.id, changes),
          player
        ),
      // Also called when another profile was picked or one was deleted.
      onDifficultyChanged: () => {
        this.applyActivePlayer();
        this.hud.refresh();
      },
      onModeChanged: () => {
        this.resetSleigh();
        this.hud.refresh();
      },
      onToggleHandedness: () => {
        const { id, handedness } = store.getActivePlayer();
        store.updatePlayer(id, { handedness: handedness === 'right' ? 'left' : 'right' });
        this.applyActivePlayer();
      },
      onToggleMute: () => this.toggleMute(),
      onResetTeamSleigh: () => {
        sleigh.clearSavedGifts();
        this.hud.refresh();
      },
    });
  }
}
