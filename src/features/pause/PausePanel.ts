import * as THREE from 'three';
import { i18n } from '../../i18n';
import { VRPanel } from '../../ui/VRPanel';

const FONT = 'system-ui, sans-serif';
const BUTTON_X = 130;
const BUTTON_WIDTH = 740;

export interface PauseActions {
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
}

/** Three big buttons, the safest one on top: a tired child should not have to aim. */
export class PausePanel {
  public readonly panel: VRPanel;

  private readonly actions: PauseActions;

  constructor(actions: PauseActions) {
    this.actions = actions;
    this.panel = new VRPanel({
      name: 'PauseVRPanel',
      widthMeters: 1.5,
      heightMeters: 1.17,
      canvasWidth: 1000,
      canvasHeight: 780,
      position: new THREE.Vector3(0, 1.48, -2.0),
    });
    this.panel.setRenderer(() => this.render());
    i18n.onChange(() => {
      if (this.panel.isVisible()) this.panel.redraw();
    });
  }

  private render(): void {
    const { t } = i18n;
    const { panel, actions } = this;
    panel.drawBackground('');

    const ctx = panel.getContext();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 76px ${FONT}`;
    ctx.fillText(`☕ ${t.pauseTitle}`, 500, 96, 900);
    ctx.fillStyle = '#ffd166';
    ctx.font = `700 36px ${FONT}`;
    ctx.fillText(t.pauseSubtitle, 500, 172, 900);

    panel.addButton(
      'btn-pause-resume',
      BUTTON_X,
      226,
      BUTTON_WIDTH,
      190,
      `▶  ${t.pauseResume}`,
      actions.onResume,
      {
        bg: '#2ec4b6',
        hoverBg: '#3fe0d0',
        border: '#ffd166',
        textColor: '#071226',
        font: `900 72px ${FONT}`,
        radius: 32,
      }
    );
    const quiet = {
      bg: 'rgba(255, 255, 255, 0.14)',
      hoverBg: 'rgba(255, 255, 255, 0.28)',
      font: `800 50px ${FONT}`,
      radius: 26,
    };
    panel.addButton(
      'btn-pause-restart',
      BUTTON_X,
      446,
      BUTTON_WIDTH,
      130,
      `🔄 ${t.pauseRestart}`,
      actions.onRestart,
      quiet
    );
    panel.addButton(
      'btn-pause-menu',
      BUTTON_X,
      606,
      BUTTON_WIDTH,
      130,
      `🏠 ${t.pauseMenu}`,
      actions.onMenu,
      quiet
    );
  }
}
