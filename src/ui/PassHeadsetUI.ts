import * as THREE from 'three';
import { i18n } from '../core/I18n';
import { PlayerProfile, ProfileStore } from '../persistence/ProfileStore';
import { drawRoundedRect, VRPanel } from './VRPanel';

export interface PassHeadsetActions {
  onConfirmNextPlayer: (player: PlayerProfile) => void;
  onChooseOtherPlayer: () => void;
}

/**
 * Cheerful Pass-and-Play handover screen designed for sharing one Meta Quest 3 (DE & PL).
 */
export class PassHeadsetUI {
  public readonly panel: VRPanel;

  private readonly store: ProfileStore;
  private readonly actions: PassHeadsetActions;
  private nextPlayer: PlayerProfile | null = null;

  constructor(store: ProfileStore, actions: PassHeadsetActions) {
    this.store = store;
    this.actions = actions;

    this.panel = new VRPanel({
      name: 'PassHeadsetVRPanel',
      widthMeters: 2.08,
      heightMeters: 1.28,
      canvasWidth: 1200,
      canvasHeight: 740,
      position: new THREE.Vector3(0, 1.48, -2.02),
    });
    this.panel.setVisible(false);
    this.panel.setRenderer(() => this.render());
    i18n.onChange(() => {
      if (this.panel.isVisible()) this.panel.redraw();
    });
  }

  public show(nextPlayer: PlayerProfile): void {
    this.nextPlayer = nextPlayer;
    this.panel.setVisible(true);
    this.panel.redraw();
  }

  public hide(): void {
    this.panel.setVisible(false);
  }

  private render(): void {
    const t = i18n.t;
    const p = this.nextPlayer ?? this.store.getNextPlayer();
    const diffLabel = i18n.getDifficultyShort(p.preferredDifficulty);
    const mode = this.store.getGameMode();
    const team = this.store.getTeamProgress();

    this.panel.drawBackground(t.passTitle, t.passSubtitle);

    const ctx = this.panel.getContext();

    drawRoundedRect(ctx, 180, 176, 840, 270, 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 94px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(p.icon, 600, 254);

    ctx.font = '900 58px system-ui, sans-serif';
    ctx.fillStyle = p.color;
    ctx.fillText(t.passYourTurn(p.name), 600, 344, 780);

    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillStyle = '#b9d4ee';
    const subInfo =
      mode === 'team'
        ? t.passTeamMeta(diffLabel, team.giftsSaved, team.goal)
        : t.passSoloMeta(diffLabel, this.store.getPersonalBest(p, p.preferredDifficulty));
    ctx.fillText(subInfo, 600, 408, 780);

    this.panel.addButton(
      'btn-confirm-pass',
      170,
      490,
      860,
      104,
      t.passConfirmBtn(p.name),
      () => this.actions.onConfirmNextPlayer(p),
      {
        bg: '#2ec4b6',
        hoverBg: '#3fe0d0',
        border: '#ffd166',
        textColor: '#071226',
        font: '900 36px system-ui, sans-serif',
        radius: 22,
      }
    );

    this.panel.addButton(
      'btn-other-player',
      370,
      620,
      460,
      68,
      t.passOtherPlayerBtn,
      () => this.actions.onChooseOtherPlayer(),
      {
        bg: 'rgba(255, 255, 255, 0.12)',
        hoverBg: 'rgba(255, 255, 255, 0.25)',
        font: '700 26px system-ui, sans-serif',
        radius: 16,
      }
    );
  }
}
