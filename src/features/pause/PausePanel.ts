import * as THREE from 'three';
import { i18n } from '../../i18n';
import { COLORS, UI_FONT } from '../../ui/theme';
import { VRPanel } from '../../ui/VRPanel';

const BUTTON_X = 130;
const BUTTON_WIDTH = 740;

const OUTDOOR_DISTANCE = 2;
/** In front of the goblins in the living room, which come as close as 1.8 m. */
const ROOM_DISTANCE = 1.5;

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
      position: new THREE.Vector3(0, 1.37, -OUTDOOR_DISTANCE),
    });
    this.panel.setRenderer(() => this.render());
    i18n.onChange(() => {
      if (this.panel.isVisible()) this.panel.redraw();
    });
  }

  /** Closer means smaller, so that it looks the same size and leaves the sleigh visible. */
  public place(inLivingRoom: boolean): void {
    const distance = inLivingRoom ? ROOM_DISTANCE : OUTDOOR_DISTANCE;
    this.panel.group.position.z = -distance;
    this.panel.group.scale.setScalar(distance / OUTDOOR_DISTANCE);
  }

  private render(): void {
    const { t } = i18n;
    const { panel, actions } = this;
    panel.drawBackground('');

    const ctx = panel.getContext();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.white;
    ctx.font = `900 76px ${UI_FONT}`;
    ctx.fillText(`☕ ${t.pauseTitle}`, 500, 96, 900);
    ctx.fillStyle = COLORS.gold;
    ctx.font = `700 36px ${UI_FONT}`;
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
        bg: COLORS.teal,
        hoverBg: COLORS.tealHover,
        border: COLORS.gold,
        textColor: COLORS.ink,
        font: `900 72px ${UI_FONT}`,
        radius: 32,
      }
    );
    const quiet = {
      bg: 'rgba(255, 255, 255, 0.14)',
      hoverBg: 'rgba(255, 255, 255, 0.28)',
      font: `800 50px ${UI_FONT}`,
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
