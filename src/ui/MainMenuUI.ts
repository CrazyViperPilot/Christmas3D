import * as THREE from 'three';
import { DifficultyId } from '../core/Config';
import { i18n } from '../core/I18n';
import type { Handedness } from '../input/XRControllers';
import { GameMode, MAX_PROFILES, PlayerProfile, ProfileStore } from '../persistence/ProfileStore';
import { drawRoundedRect, VRPanel } from './VRPanel';

export interface MainMenuActions {
  onStartRound: () => void;
  onOpenNewPlayerKeyboard: () => void;
  onOpenRenameKeyboard: (player: PlayerProfile) => void;
  onDifficultyChanged: (difficulty: DifficultyId) => void;
  onModeChanged: (mode: GameMode) => void;
  onToggleHandedness: () => Handedness;
  onToggleMute: () => boolean;
  onResetTeamSleigh: () => void;
}

const CARDS_PER_PAGE = 6;
const DELETE_CONFIRM_MS = 3000;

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
  private handedness: Handedness = 'right';
  private muted = false;
  private profilePage = 0;
  /** Set while the delete button asks for its second press. */
  private deleteTimer: ReturnType<typeof setTimeout> | null = null;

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

    this.showActiveProfilePage();
    this.panel.setRenderer(() => this.render());
    i18n.onChange(() => this.panel.redraw());
  }

  public setHandedness(handedness: Handedness): void {
    this.handedness = handedness;
    this.panel.redraw();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.panel.redraw();
  }

  /** Redraws after outside changes and whenever the menu opens. */
  public refresh(): void {
    this.cancelDelete();
    this.showActiveProfilePage();
    this.panel.redraw();
  }

  private showActiveProfilePage(): void {
    const index = this.store.getProfiles().indexOf(this.store.getActivePlayer());
    this.profilePage = Math.floor(index / CARDS_PER_PAGE);
  }

  private turnPage(step: number): void {
    const pages = Math.ceil(this.store.getProfiles().length / CARDS_PER_PAGE);
    this.profilePage = (this.profilePage + step + pages) % pages;
    this.cancelDelete();
    this.panel.redraw();
  }

  private pressDelete(): void {
    if (this.deleteTimer === null) {
      this.deleteTimer = setTimeout(() => {
        this.deleteTimer = null;
        this.panel.redraw();
      }, DELETE_CONFIRM_MS);
      this.panel.redraw();
      return;
    }
    this.store.deletePlayer(this.store.getActivePlayer().id);
    this.actions.onDifficultyChanged(this.store.getActivePlayer().preferredDifficulty);
    this.refresh();
  }

  private cancelDelete(): void {
    if (this.deleteTimer !== null) clearTimeout(this.deleteTimer);
    this.deleteTimer = null;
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

    this.renderProfiles(active);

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
      this.handedness === 'right' ? t.menuHandRight : t.menuHandLeft,
      () => {
        this.handedness = this.actions.onToggleHandedness();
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
    this.panel.addButton(
      'btn-start-round',
      210,
      676,
      900,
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
  }

  /** Left section (x: 58..758): who plays, six cards per page. */
  private renderProfiles(active: PlayerProfile): void {
    const t = i18n.t;
    const ctx = this.panel.getContext();
    const all = this.store.getProfiles();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#8ae9ff';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText(t.menuWhoPlays, 58, 168, 262);

    if (all.length < MAX_PROFILES) {
      this.panel.addButton(
        'btn-add-player',
        326,
        144,
        114,
        48,
        t.menuNewPlayer,
        () => this.actions.onOpenNewPlayerKeyboard(),
        {
          bg: 'rgba(46, 196, 182, 0.35)',
          hoverBg: 'rgba(46, 196, 182, 0.72)',
          border: '#6ef3d6',
          font: '800 22px system-ui, sans-serif',
          radius: 12,
        }
      );
    }

    const canDelete = all.length > 1;
    this.panel.addButton(
      'btn-rename-player',
      canDelete ? 450 : 590,
      144,
      168,
      48,
      t.menuRename,
      () => this.actions.onOpenRenameKeyboard(active),
      {
        bg: 'rgba(255, 255, 255, 0.12)',
        hoverBg: 'rgba(255, 255, 255, 0.25)',
        font: '700 21px system-ui, sans-serif',
        radius: 12,
      }
    );

    if (canDelete) {
      const asking = this.deleteTimer !== null;
      this.panel.addButton(
        'btn-delete-player',
        628,
        144,
        130,
        48,
        asking ? t.menuDeleteConfirm : t.menuDelete,
        () => this.pressDelete(),
        {
          bg: asking ? 'rgba(239, 71, 111, 0.75)' : 'rgba(255, 255, 255, 0.12)',
          hoverBg: asking ? '#ef476f' : 'rgba(255, 255, 255, 0.25)',
          font: '700 21px system-ui, sans-serif',
          radius: 12,
        }
      );
    }

    // Cards in 2 columns x 3 rows; slightly lower when the page buttons need room
    const paged = all.length > CARDS_PER_PAGE;
    const first = this.profilePage * CARDS_PER_PAGE;
    const profiles = all.slice(first, first + CARDS_PER_PAGE);
    const cardW = 342;
    const cardH = paged ? 62 : 74;
    const cardGapX = 16;
    const cardGapY = paged ? 9 : 14;

    for (let i = 0; i < profiles.length; i++) {
      const p = profiles[i];
      const x = 58 + (i % 2) * (cardW + cardGapX);
      const y = 206 + Math.floor(i / 2) * (cardH + cardGapY);
      const isSelected = p.id === active.id;
      const best = this.store.getPersonalBest(p, p.preferredDifficulty);

      this.panel.addButton(
        `profile-${p.id}`,
        x,
        y,
        cardW,
        cardH,
        `${p.icon}  ${p.name}  (${t.menuPlayerPoints(best)})`,
        () => {
          const picked = this.store.setActivePlayer(p.id);
          this.cancelDelete();
          this.actions.onDifficultyChanged(picked.preferredDifficulty);
          this.panel.redraw();
        },
        {
          bg: isSelected ? 'rgba(255, 209, 102, 0.22)' : 'rgba(255, 255, 255, 0.08)',
          hoverBg: 'rgba(255, 255, 255, 0.2)',
          border: isSelected ? p.color : 'rgba(145, 224, 255, 0.25)',
          active: isSelected,
          font: '800 24px system-ui, sans-serif',
          radius: 16,
        }
      );
    }

    if (paged) this.renderPageButtons(Math.ceil(all.length / CARDS_PER_PAGE));
  }

  private renderPageButtons(pages: number): void {
    const y = 420;
    const style = {
      bg: 'rgba(56, 182, 255, 0.28)',
      hoverBg: 'rgba(56, 182, 255, 0.55)',
      border: '#8ae9ff',
      font: '800 26px system-ui, sans-serif',
      radius: 14,
    };
    this.panel.addButton('btn-page-prev', 58, y, 280, 44, '◀', () => this.turnPage(-1), style);
    this.panel.addButton('btn-page-next', 478, y, 280, 44, '▶', () => this.turnPage(1), style);

    const ctx = this.panel.getContext();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(`${this.profilePage + 1} / ${pages}`, 408, y + 23);
  }
}
