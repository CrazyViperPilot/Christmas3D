import * as THREE from 'three';
import type { GameContext } from '../../app/GameContext';
import type { PlayerProfile } from '../../core/types';
import { createRoomLayout, createWinterLayout } from '../../gameplay/PlayLayout';
import { PracticeTargets } from '../../gameplay/PracticeTargets';
import { i18n } from '../../i18n';
import { PracticeGift } from './PracticeGift';
import { practicePlaces } from './practicePlaces';
import { TutorialSign, type SignContent } from './TutorialSign';

export type TutorialStep = 'hit' | 'grab' | 'sleigh' | 'done';
/** What follows the introduction. */
export type TutorialExit = 'round' | 'menu';

const HELP_AFTER_SECONDS = 12;
const HELP_AIM_FACTOR = 2;
const PULSE_SECONDS = 1;
const PULSE_GROWTH = 0.35;
const FRAME_SECONDS = 0.8;
/** Time to see the present land before the round starts. */
const CHEER_SECONDS = 2.2;

/**
 * Introduction for new players: hit a target, grab a present, throw it into the sleigh.
 * No points, no time limit, and it can be skipped at any moment.
 */
export class TutorialFlow {
  private readonly ctx: GameContext;
  private readonly targets: PracticeTargets;
  private readonly gift: PracticeGift;
  private readonly sign: TutorialSign;
  /** Players who finished or skipped it since the page was opened, even without a complete round. */
  private readonly introduced = new Set<string>();
  private readonly giftPlace = new THREE.Vector3();
  private readonly hitPoint = new THREE.Vector3();

  private currentStep: TutorialStep = 'done';
  private active = false;
  private exit: TutorialExit = 'round';
  private stepSeconds = 0;
  private pulseSeconds = 0;
  private wasInSnow = false;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    const { bus, engine, launcher, gifts, particles, screens } = ctx;

    this.targets = new PracticeTargets(bus, launcher);
    engine.scene.add(this.targets.group);
    this.gift = new PracticeGift(gifts, particles);
    this.sign = new TutorialSign(
      () => this.getSignContent(),
      () => this.skip()
    );
    screens.registerPanel(this.sign.panel, { blocksShots: false });

    bus.on('target:hit', ({ worldX, worldY, worldZ }) => {
      if (this.isAt('hit')) this.handleHit(this.hitPoint.set(worldX, worldY, worldZ));
    });
    bus.on('lasso:grab', () => {
      if (this.isAt('grab')) this.enterStep('sleigh');
    });
    bus.on('gift:saved', () => {
      if (!this.active) return;
      // Practice does not count. Without this the points would show until the round starts.
      ctx.score.reset();
      if (this.isAt('sleigh')) this.enterStep('done');
    });
    bus.on('state:changed', () => this.cleanUp());
    bus.on('input:handedness-changed', () => this.sign.refresh());
    engine.addUpdatable((dt) => this.update(dt), 'gameplay');
  }

  public get step(): TutorialStep {
    return this.currentStep;
  }

  /** Runs before every round; true means that the introduction comes first. */
  public takeOverRound(player: PlayerProfile): boolean {
    // A new start in the middle of it, for example from the pause, begins it again.
    if (!this.active && !this.isNewcomer(player)) return false;
    this.start(this.active ? this.exit : 'round');
    return true;
  }

  public start(exit: TutorialExit = 'round'): void {
    const { screens, engine, waves, lasso, score, sleigh, store, stateMachine, hud } = this.ctx;
    screens.hideAll();
    engine.setGameplayPaused(false);
    waves.stopRound();
    lasso.resetCounters();
    lasso.setEnabled(true);
    score.reset();
    if (store.getGameMode() === 'solo') sleigh.clearSavedGifts();
    stateMachine.transition('TUTORIAL');

    const { passthrough, props } = this.ctx;
    const places = practicePlaces(
      passthrough.isActive() ? createRoomLayout() : createWinterLayout(props.hidingSpots)
    );
    this.giftPlace.copy(places.gift);
    this.sign.place(places.sign);
    this.targets.place(places.target, places.targetScale);
    this.targets.reset();
    this.targets.setVisible(true);
    this.gift.forget();

    this.exit = exit;
    this.active = true;
    this.enterStep('hit');
    screens.show(this.sign.panel);
    hud.updateVisibility();
  }

  public skip(): void {
    if (!this.active) return;
    this.currentStep = 'done';
    this.finish();
  }

  private isAt(step: TutorialStep): boolean {
    return this.active && this.currentStep === step;
  }

  private isNewcomer(player: PlayerProfile): boolean {
    const { store } = this.ctx;
    if (this.introduced.has(player.id)) return false;
    // In a team the others can show her how it works.
    const played = store.getGameMode() === 'team' ? store.getProfiles() : [player];
    return played.every(({ roundsPlayed }) => roundsPlayed === 0);
  }

  private handleHit(point: THREE.Vector3): void {
    const { input, popups } = this.ctx;
    input.pulseLauncherHaptic(0.45, 65);
    this.gift.popOut(point, this.giftPlace);
    // Above the present that is jumping up
    point.y += 0.5;
    popups.spawn(point, i18n.t.popupHit, '#6ef3d6');
    this.enterStep('grab');
  }

  private enterStep(step: TutorialStep): void {
    this.setHelp(false);
    this.currentStep = step;
    this.stepSeconds = 0;
    this.sign.setFrame(0);
    this.sign.refresh();
    this.ctx.hud.showHint(() => this.getSentence());
  }

  private update(dt: number): void {
    if (!this.active) return;
    // A pause has shown its own panel instead.
    if (!this.sign.panel.isVisible()) this.ctx.screens.show(this.sign.panel);

    this.stepSeconds += dt;
    this.targets.update(dt);
    this.gift.update();
    this.sign.setFrame(this.stepSeconds % (FRAME_SECONDS * 2) < FRAME_SECONDS ? 0 : 1);
    if (this.wasInSnow !== this.gift.isInSnow()) {
      this.wasInSnow = !this.wasInSnow;
      this.sign.refresh();
      this.ctx.hud.refresh();
    }

    if (this.currentStep === 'done') {
      if (this.stepSeconds >= CHEER_SECONDS) this.finish();
    } else if (this.stepSeconds >= HELP_AFTER_SECONDS) {
      if (this.stepSeconds - dt < HELP_AFTER_SECONDS) this.setHelp(true);
      this.pulseGoal(dt);
    }
  }

  private setHelp(on: boolean): void {
    const factor = on ? HELP_AIM_FACTOR : 1;
    this.ctx.launcher.setAimAssistFactor(factor);
    this.ctx.lasso.setAimAssistFactor(factor);
    this.pulseSeconds = 0;
    this.targets.setDiscScale(1);
    this.gift.setScale(1);
  }

  /** What she has to aim at grows and shrinks. */
  private pulseGoal(dt: number): void {
    const before = this.pulseSeconds;
    this.pulseSeconds += dt;
    const pulses = this.pulseSeconds / PULSE_SECONDS;
    const scale = 1 + PULSE_GROWTH * (0.5 - 0.5 * Math.cos(pulses * Math.PI * 2));

    if (this.currentStep === 'hit') this.targets.setDiscScale(scale);
    else if (this.gift.isInSnow()) this.gift.setScale(scale);
    else {
      this.gift.setScale(1);
      if (Math.floor(before / PULSE_SECONDS) < Math.floor(pulses)) this.ctx.sleigh.pulseCelebrate();
    }
  }

  /** What to do right now: a present that missed the sleigh has to be grabbed again first. */
  private getTask(): TutorialStep {
    return this.currentStep === 'sleigh' && this.gift.isInSnow() ? 'grab' : this.currentStep;
  }

  private getSentence(): string {
    const { t } = i18n;
    switch (this.getTask()) {
      case 'hit':
        return t.tutorialHit;
      case 'grab':
        return t.tutorialGrab;
      case 'sleigh':
        return t.tutorialSleigh;
      case 'done':
        return this.exit === 'round' ? t.tutorialDoneRound : t.tutorialDoneMenu;
    }
  }

  private getSignContent(): SignContent {
    const { input } = this.ctx;
    return {
      sentence: this.getSentence(),
      step: this.getTask(),
      device: input.isInXR() ? 'quest' : 'mouse',
      throwingHand: input.getHandedness(),
    };
  }

  private finish(): void {
    const { screens, store } = this.ctx;
    this.introduced.add(store.getActivePlayer().id);
    this.cleanUp();
    if (this.exit === 'round') screens.startRound();
    else screens.openMainMenu();
  }

  /** Also runs when she leaves in the middle of it. Presents and lasso are up to the next screen. */
  private cleanUp(): void {
    if (!this.active) return;
    this.active = false;
    const { lasso, score, sleigh, store } = this.ctx;
    this.setHelp(false);
    this.targets.setVisible(false);
    this.gift.forget();
    this.sign.panel.setVisible(false);
    lasso.resetCounters();
    score.reset();
    if (store.getGameMode() === 'solo') sleigh.clearSavedGifts();
  }
}
