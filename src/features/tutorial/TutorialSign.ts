import type * as THREE from 'three';
import { UI_FONT } from '../../core/theme';
import { i18n } from '../../i18n';
import { drawRoundedRect, VRPanel } from '../../ui/VRPanel';
import { drawPicture, type PictureOptions } from './pictures';

const WIDTH = 1040;
const HEIGHT = 800;
const PICTURE_Y = 118;
const PICTURE_HEIGHT = 560;
const PROGRESS = ['hit', 'grab', 'sleigh'] as const;

export interface SignContent extends Omit<PictureOptions, 'width' | 'height' | 'frame'> {
  sentence: string;
}

/** The sign of the introduction: a big moving picture, one sentence, and a way out. */
export class TutorialSign {
  public readonly panel: VRPanel;

  private readonly getContent: () => SignContent;
  private readonly onSkip: () => void;
  private frame: 0 | 1 = 0;

  constructor(getContent: () => SignContent, onSkip: () => void) {
    this.getContent = getContent;
    this.onSkip = onSkip;
    this.panel = new VRPanel({
      name: 'TutorialSign',
      widthMeters: 1.3,
      heightMeters: 1,
      canvasWidth: WIDTH,
      canvasHeight: HEIGHT,
    });
    this.panel.setRenderer(() => this.render());
    i18n.onChange(() => this.refresh());
  }

  public place(position: THREE.Vector3): void {
    this.panel.group.position.copy(position);
    this.panel.group.rotation.y = Math.atan2(-position.x, -position.z);
  }

  /** Each picture has two frames, like a flip book: before and after. */
  public setFrame(frame: 0 | 1): void {
    if (frame === this.frame) return;
    this.frame = frame;
    this.refresh();
  }

  public refresh(): void {
    if (this.panel.isVisible()) this.panel.redraw();
  }

  private render(): void {
    const content = this.getContent();
    const ctx = this.panel.getContext();
    ctx.fillStyle = '#0b1d44';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // On top, because the present in her hand covers the lower part in the browser view
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 58px ${UI_FONT}`;
    ctx.fillText(content.sentence, WIDTH / 2, 72, WIDTH - 60);

    ctx.save();
    ctx.translate(0, PICTURE_Y);
    drawPicture(ctx, { ...content, frame: this.frame, width: WIDTH, height: PICTURE_HEIGHT });
    ctx.restore();

    const current = content.step === 'done' ? PROGRESS.length : PROGRESS.indexOf(content.step);
    PROGRESS.forEach((_, i) => {
      drawRoundedRect(ctx, 756 + i * 84, 714, 68, 26, 13);
      ctx.fillStyle = i < current ? '#6ef3d6' : i === current ? '#ffd166' : 'rgba(255, 255, 255, 0.2)';
      ctx.fill();
    });

    if (content.step === 'done') return;
    this.panel.addButton(
      'btn-tutorial-skip',
      40,
      687,
      340,
      80,
      i18n.t.tutorialSkip,
      this.onSkip,
      {
        bg: 'rgba(255, 255, 255, 0.14)',
        hoverBg: 'rgba(255, 255, 255, 0.32)',
        font: `700 36px ${UI_FONT}`,
        radius: 24,
      }
    );
  }
}
