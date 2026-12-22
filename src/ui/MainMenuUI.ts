import * as THREE from 'three';
import { i18n } from '../i18n';
import { GameMode, ProfileStore } from '../persistence/ProfileStore';
import { ProfileSection, ProfileSectionActions } from './ProfileSection';
import { drawRoundedRect, VRPanel } from './VRPanel';

export interface MainMenuActions extends ProfileSectionActions {
  onStartRound: () => void;
  onModeChanged: (mode: GameMode) => void;
  onToggleHandedness: () => void;
  onToggleMute: () => boolean;
  onResetTeamSleigh: () => void;
}

export interface SideButton {
  label: () => string;
  onClick: () => void;
}

/**
 * Spatial 3D Main Menu floating in the winter clearing (German & Polish):
 * - Instant 1-click DE/PL language switch directly in VR
 * - One-click player profile cards (with personal bests)
 * - Add / Rename player via 3D VRKeyboard, delete with a second press
 * - Mode toggle (Solo vs. Sisters Team Sleigh), Difficulty, Hand & Sound toggles
 * - Live Top-5 Hall of Fame leaderboard per difficulty
 */
export class MainMenuUI {
  public readonly panel: VRPanel;

  private readonly store: ProfileStore;
  private readonly actions: MainMenuActions;
  private readonly profiles: ProfileSection;
  private readonly sideButtons: { left?: SideButton; right?: SideButton } = {};
  private muted = false;

  constructor(store: ProfileStore, actions: MainMenuActions) {
    this.store = store;
    this.actions = actions;

    this.panel = new VRPanel({
      name: 'MainMenuVRPanel',
      widthMeters: 2.32,
      heightMeters: 1.44,
      canvasWidth: 1320,
      canvasHeight: 820,
      position: new THREE.Vector3(0, 1.48, -2.18),
    });

    this.profiles = new ProfileSection(this.panel, store, actions);
    this.panel.setRenderer(() => this.render());
    i18n.onChange(() => this.panel.redraw());
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.panel.redraw();
  }

  /** Puts a button next to the start button. The label is asked for again on every redraw. */
  public setSideButton(slot: 'left' | 'right', button: SideButton): void {
    this.sideButtons[slot] = button;
    this.panel.redraw();
  }

  /** Redraws after outside changes and whenever the menu opens. */
  public refresh(): void {
    this.profiles.reset();
    this.panel.redraw();
  }

  private render(): void {
    const t = i18n.t;
    const active = this.store.getActivePlayer();
    const diff = active.preferredDifficulty;
    const mode = this.store.getGameMode();
    const team = this.store.getTeamProgress();

    this.panel.drawBackground(t.appTitleUpper, t.menuSubtitle, 740);

    const ctx = this.panel.getContext();

    // Top-right 1-click German / Polish language switch directly inside VR!
    this.panel.addButton(
      'btn-lang-toggle',
      1066,
      38,
      196,
      54,
      t.menuLanguageButton,
      () => {
        i18n.toggleLanguage();
      },
      {
        bg: 'rgba(110, 243, 214, 0.2)',
        hoverBg: 'rgba(110, 243, 214, 0.45)',
        border: '#6ef3d6',
        font: '800 22px system-ui, sans-serif',
        radius: 14,
      }
    );

    this.profiles.render(active);

    // --- SETTINGS SECTION ---
    const settingsY = 488;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8ae9ff';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(t.menuSettings, 58, settingsY);

    // Difficulty buttons
    this.panel.addButton(
      'diff-snowflake',
      58,
      settingsY + 20,
      342,
      58,
      t.diffSnowflakeFull,
      () => {
        this.store.updatePlayer(active.id, { preferredDifficulty: 'snowflake' });
        this.actions.onDifficultyChanged('snowflake');
        this.panel.redraw();
      },
      {
        bg: diff === 'snowflake' ? 'rgba(56, 182, 255, 0.35)' : 'rgba(255, 255, 255, 0.08)',
        hoverBg: 'rgba(56, 182, 255, 0.55)',
        active: diff === 'snowflake',
        font: '800 23px system-ui, sans-serif',
        radius: 14,
      }
    );

    this.panel.addButton(
      'diff-pro',
      416,
      settingsY + 20,
      342,
      58,
      t.diffProFull,
      () => {
        this.store.updatePlayer(active.id, { preferredDifficulty: 'pro' });
        this.actions.onDifficultyChanged('pro');
        this.panel.redraw();
      },
      {
        bg: diff === 'pro' ? 'rgba(255, 159, 28, 0.38)' : 'rgba(255, 255, 255, 0.08)',
        hoverBg: 'rgba(255, 159, 28, 0.58)',
        active: diff === 'pro',
        font: '800 23px system-ui, sans-serif',
        radius: 14,
      }
    );

    // Mode + Handedness + Audio row
    const row2Y = settingsY + 90;
    this.panel.addButton(
      'mode-solo',
      58,
      row2Y,
      174,
      58,
      t.menuModeSolo,
      () => {
        this.store.setGameMode('solo');
        this.actions.onModeChanged('solo');
        this.panel.redraw();
      },
      {
        bg: mode === 'solo' ? 'rgba(110, 243, 214, 0.3)' : 'rgba(255, 255, 255, 0.08)',
        hoverBg: 'rgba(110, 243, 214, 0.48)',
        active: mode === 'solo',
        font: '800 21px system-ui, sans-serif',
        radius: 14,
      }
    );

    this.panel.addButton(
      'mode-team',
      244,
      row2Y,
      204,
      58,
      t.menuModeTeam(team.giftsSaved, team.goal),
      () => {
        this.store.setGameMode('team');
        this.actions.onModeChanged('team');
        this.panel.redraw();
      },
      {
        bg: mode === 'team' ? 'rgba(255, 107, 157, 0.35)' : 'rgba(255, 255, 255, 0.08)',
        hoverBg: 'rgba(255, 107, 157, 0.55)',
        active: mode === 'team',
        font: '800 20px system-ui, sans-serif',
        radius: 14,
      }
    );

    this.panel.addButton(
      'toggle-hand',
      460,
      row2Y,
      148,
      58,
      active.handedness === 'right' ? t.menuHandRight : t.menuHandLeft,
      () => {
        this.actions.onToggleHandedness();
        this.panel.redraw();
      },
      {
        bg: 'rgba(255, 255, 255, 0.1)',
        hoverBg: 'rgba(255, 255, 255, 0.24)',
        font: '700 20px system-ui, sans-serif',
        radius: 14,
      }
    );

    this.panel.addButton(
      'toggle-mute',
      620,
      row2Y,
      138,
      58,
      this.muted ? t.menuSoundOff : t.menuSoundOn,
      () => {
        this.muted = this.actions.onToggleMute();
        this.panel.redraw();
      },
      {
        bg: this.muted ? 'rgba(239, 71, 111, 0.35)' : 'rgba(110, 243, 214, 0.22)',
        hoverBg: 'rgba(255, 255, 255, 0.26)',
        font: '700 20px system-ui, sans-serif',
        radius: 14,
      }
    );

    // --- RIGHT SECTION: Highscores / Team Box ---
    drawRoundedRect(ctx, 790, 144, 472, 492, 20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.32)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText(t.menuTop5(i18n.getDifficultyUpper(diff)), 1026, 184, 440);

    const scores = this.store.getHighscores(diff, 5);
    if (scores.length === 0) {
      ctx.fillStyle = '#b9d4ee';
      ctx.font = '600 23px system-ui, sans-serif';
      ctx.fillText(t.menuNoRecords, 1026, 300);
      ctx.fillText(t.menuStartFirstRound, 1026, 338);
    } else {
      const medals = ['🥇', '🥈', '🥉', '4.', '5.'];
      for (let i = 0; i < scores.length; i++) {
        const entry = scores[i];
        const y = 236 + i * 66;
        drawRoundedRect(ctx, 814, y - 24, 424, 54, 12);
        ctx.fillStyle = i === 0 ? 'rgba(255, 209, 102, 0.16)' : 'rgba(255, 255, 255, 0.05)';
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 24px system-ui, sans-serif';
        ctx.fillText(`${medals[i]} ${entry.icon} ${entry.playerName}`, 830, y + 3, 250);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffd166';
        ctx.font = '800 26px system-ui, sans-serif';
        ctx.fillText(`${entry.score}`, 1222, y + 3);
      }
    }

    if (mode === 'team') {
      const pct = Math.min(1, team.giftsSaved / Math.max(1, team.goal));
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ff8fab';
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillText(t.menuTeamSleigh(team.giftsSaved, team.goal), 816, 566, 315);

      drawRoundedRect(ctx, 816, 586, 310, 22, 11);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fill();
      if (pct > 0) {
        drawRoundedRect(ctx, 816, 586, Math.max(22, 310 * pct), 22, 11);
        ctx.fillStyle = '#6ef3d6';
        ctx.fill();
      }

      if (team.giftsSaved > 0) {
        this.panel.addButton(
          'btn-reset-team',
          1138,
          574,
          104,
          44,
          t.menuTeamReset,
          () => {
            this.store.resetTeamSleigh();
            this.actions.onResetTeamSleigh();
            this.panel.redraw();
          },
          {
            bg: 'rgba(255, 255, 255, 0.12)',
            hoverBg: 'rgba(239, 71, 111, 0.7)',
            font: '700 20px system-ui, sans-serif',
            radius: 10,
          }
        );
      }
    }

    // --- BOTTOM HERO START BUTTON ---
    const { left, right } = this.sideButtons;
    const hasSides = left !== undefined || right !== undefined;
    this.panel.addButton(
      'btn-start-round',
      hasSides ? 278 : 210,
      676,
      hasSides ? 764 : 900,
      98,
      t.menuStartButton(active.icon, active.name),
      () => this.actions.onStartRound(),
      {
        bg: '#ff5964',
        hoverBg: '#ff7b54',
        border: '#ffd166',
        font: '900 36px system-ui, sans-serif',
        radius: 22,
      }
    );
    if (left) this.renderSideButton('btn-side-left', 58, left);
    if (right) this.renderSideButton('btn-side-right', 1062, right);
  }

  private renderSideButton(id: string, x: number, button: SideButton): void {
    this.panel.addButton(id, x, 676, 200, 98, button.label(), button.onClick, {
      bg: 'rgba(110, 243, 214, 0.2)',
      hoverBg: 'rgba(110, 243, 214, 0.45)',
      border: '#6ef3d6',
      font: '800 26px system-ui, sans-serif',
      radius: 22,
    });
  }
}
