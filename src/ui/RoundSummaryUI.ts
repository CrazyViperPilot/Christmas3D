import * as THREE from 'three';
import type { RoundResult } from '../core/types';
import { i18n } from '../i18n';
import { awardText } from '../i18n/awards';
import { PlayerProfile, ProfileStore } from '../persistence/ProfileStore';
import { COLORS, UI_FONT } from './theme';
import { drawRoundedRect, VRPanel } from './VRPanel';

export interface RoundSummaryActions {
  onPassToNextPlayer: (nextPlayer: PlayerProfile) => void;
  onReplaySamePlayer: () => void;
  onBackToMenu: () => void;
}

interface SummaryViewData {
  player: PlayerProfile;
  result: RoundResult;
  isNewPersonalBest: boolean;
  teamGoalReachedNow: boolean;
}

/**
 * Spatial 3D Round Summary floating in the snowy clearing during Aurora Fireworks (DE & PL).
 */
export class RoundSummaryUI {
  public readonly panel: VRPanel;

  private readonly store: ProfileStore;
  private readonly actions: RoundSummaryActions;
  private data: SummaryViewData | null = null;

  constructor(store: ProfileStore, actions: RoundSummaryActions) {
    this.store = store;
    this.actions = actions;

    this.panel = new VRPanel({
      name: 'RoundSummaryVRPanel',
      widthMeters: 2.25,
      heightMeters: 1.4,
      canvasWidth: 1280,
      canvasHeight: 800,
      position: new THREE.Vector3(0, 1.48, -2.1),
    });
    this.panel.setVisible(false);
    this.panel.setRenderer(() => this.render());
    i18n.onChange(() => {
      if (this.panel.isVisible()) this.panel.redraw();
    });
  }

  public setData(viewData: SummaryViewData): void {
    this.data = viewData;
  }

  private render(): void {
    const t = i18n.t;
    if (!this.data) {
      this.panel.drawBackground(t.summaryDoneTitle);
      return;
    }

    const { player, result, isNewPersonalBest, teamGoalReachedNow } = this.data;
    const nextPlayer = this.store.getNextPlayer(player.id);
    const hasMultiplePlayers = this.store.getProfiles().length > 1;
    const mode = this.store.getGameMode();
    const team = this.store.getTeamProgress();

    const award = awardText(result.awardId, result.maxCombo);
    this.panel.drawBackground(`${player.icon} ${player.name} – ${award.title}!`, award.description);

    const ctx = this.panel.getContext();

    if (isNewPersonalBest) {
      drawRoundedRect(ctx, 330, 144, 620, 48, 24);
      ctx.fillStyle = COLORS.gold;
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = COLORS.ink;
      ctx.font = `900 26px ${UI_FONT}`;
      ctx.fillText(t.summaryNewRecord, 640, 169, 590);
    }

    const stats = [
      { label: t.summaryPoints, value: `${result.score}`, color: COLORS.gold },
      { label: t.summaryGifts, value: `${result.giftsSaved}`, color: COLORS.mint },
      { label: t.summaryAccuracy, value: `${result.accuracyPercent}%`, color: COLORS.ice },
      { label: t.summaryMaxCombo, value: `x${Math.max(1, result.maxCombo)}`, color: COLORS.pink },
    ];

    for (let i = 0; i < stats.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 66 + col * 308;
      const y = 214 + row * 144;

      drawRoundedRect(ctx, x, y, 290, 126, 18);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(145, 224, 255, 0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.soft;
      ctx.font = `700 22px ${UI_FONT}`;
      ctx.fillText(stats[i].label, x + 145, y + 36, 260);

      ctx.fillStyle = stats[i].color;
      ctx.font = `900 54px ${UI_FONT}`;
      ctx.fillText(stats[i].value, x + 145, y + 86);
    }

    if (mode === 'team') {
      drawRoundedRect(ctx, 66, 512, 598, 96, 18);
      ctx.fillStyle = teamGoalReachedNow
        ? 'rgba(46, 196, 182, 0.28)'
        : 'rgba(255, 107, 157, 0.18)';
      ctx.fill();
      ctx.strokeStyle = teamGoalReachedNow ? COLORS.mint : COLORS.pink;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.white;
      ctx.font = `800 25px ${UI_FONT}`;
      const bannerText = teamGoalReachedNow
        ? t.summaryTeamFull(team.giftsSaved, team.goal)
        : t.summaryTeamProgress(team.giftsSaved, team.goal);
      ctx.fillText(bannerText, 365, 545, 570);

      const pct = Math.min(1, team.giftsSaved / Math.max(1, team.goal));
      drawRoundedRect(ctx, 96, 572, 538, 20, 10);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fill();
      if (pct > 0) {
        drawRoundedRect(ctx, 96, 572, Math.max(20, 538 * pct), 20, 10);
        ctx.fillStyle = COLORS.mint;
        ctx.fill();
      }
    }

    // Right side: Top-4 Highscore Leaderboard
    drawRoundedRect(ctx, 700, 214, 514, 394, 20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.gold;
    ctx.font = `800 26px ${UI_FONT}`;
    ctx.fillText(t.summaryLeaderboard(i18n.getDifficultyUpper(result.difficulty)), 957, 254, 480);

    const top = this.store.getHighscores(result.difficulty, 4);
    const medals = ['🥇', '🥈', '🥉', '4.'];
    for (let i = 0; i < top.length; i++) {
      const h = top[i];
      const y = 314 + i * 74;
      drawRoundedRect(ctx, 724, y - 26, 466, 60, 14);
      ctx.fillStyle =
        h.playerId === player.id && h.score === result.score
          ? 'rgba(255, 209, 102, 0.22)'
          : 'rgba(255, 255, 255, 0.05)';
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.white;
      ctx.font = `800 25px ${UI_FONT}`;
      ctx.fillText(`${medals[i]} ${h.icon} ${h.playerName}`, 744, y + 4, 290);

      ctx.textAlign = 'right';
      ctx.fillStyle = COLORS.gold;
      ctx.font = `900 28px ${UI_FONT}`;
      ctx.fillText(`${h.score}`, 1170, y + 4);
    }

    // Bottom action buttons
    const btnY = 648;
    if (hasMultiplePlayers) {
      this.panel.addButton(
        'btn-pass-headset',
        66,
        btnY,
        520,
        96,
        t.summaryPassHeadset(nextPlayer.icon, nextPlayer.name),
        () => this.actions.onPassToNextPlayer(nextPlayer),
        {
          bg: COLORS.teal,
          hoverBg: COLORS.tealHover,
          border: COLORS.white,
          textColor: COLORS.ink,
          font: `900 28px ${UI_FONT}`,
          radius: 20,
        }
      );

      this.panel.addButton(
        'btn-replay',
        610,
        btnY,
        300,
        96,
        t.summaryReplayShort,
        () => this.actions.onReplaySamePlayer(),
        {
          bg: COLORS.red,
          hoverBg: COLORS.redHover,
          font: `800 28px ${UI_FONT}`,
          radius: 20,
        }
      );

      this.panel.addButton(
        'btn-menu',
        934,
        btnY,
        280,
        96,
        t.summaryMainMenu,
        () => this.actions.onBackToMenu(),
        {
          bg: 'rgba(255, 255, 255, 0.14)',
          hoverBg: 'rgba(255, 255, 255, 0.28)',
          font: `800 27px ${UI_FONT}`,
          radius: 20,
        }
      );
    } else {
      this.panel.addButton(
        'btn-replay',
        180,
        btnY,
        440,
        96,
        t.summaryReplayLong,
        () => this.actions.onReplaySamePlayer(),
        {
          bg: COLORS.red,
          hoverBg: COLORS.redHover,
          font: `900 30px ${UI_FONT}`,
          radius: 20,
        }
      );
      this.panel.addButton(
        'btn-menu',
        660,
        btnY,
        440,
        96,
        t.summaryMainMenuOrNew,
        () => this.actions.onBackToMenu(),
        {
          bg: 'rgba(255, 255, 255, 0.14)',
          hoverBg: 'rgba(255, 255, 255, 0.28)',
          font: `800 28px ${UI_FONT}`,
          radius: 20,
        }
      );
    }
  }
}
