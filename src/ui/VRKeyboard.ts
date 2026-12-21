import * as THREE from 'three';
import { PLAYER_COLORS, PLAYER_ICONS } from '../persistence/ProfileStore';
import { drawRoundedRect, VRPanel } from './VRPanel';

export interface VRKeyboardResult {
  name: string;
  icon: string;
  color: string;
}

const ROWS: string[][] = [
  ['Q', 'W', 'E', 'R', 'T', 'Z', 'U', 'I', 'O', 'P', 'Ü'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ö', 'Ä'],
  ['Y', 'X', 'C', 'V', 'B', 'N', 'M', '⌫'],
];

/**
 * Kid-friendly 3D German QWERTZ VR Keyboard allowing players to enter or edit
 * their own name, icon, and favorite color directly inside Meta Quest 3 VR!
 */
export class VRKeyboard {
  public readonly panel: VRPanel;

  private title = 'Neue Spielerin anlegen';
  private text = '';
  private selectedIcon: string = PLAYER_ICONS[0];
  private selectedColor: string = PLAYER_COLORS[0];
  private onSaveCallback: ((res: VRKeyboardResult) => void) | null = null;
  private onCancelCallback: (() => void) | null = null;

  constructor() {
    this.panel = new VRPanel({
      name: 'VRKeyboardPanel',
      widthMeters: 2.15,
      heightMeters: 1.32,
      canvasWidth: 1280,
      canvasHeight: 790,
      position: new THREE.Vector3(0, 1.48, -2.05),
    });
    this.panel.setVisible(false);
    this.panel.setRenderer(() => this.render());

    // Convenience: allow real physical keyboard typing while testing in Desktop browser!
    window.addEventListener('keydown', (e) => {
      if (!this.panel.isVisible()) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        this.text = this.text.slice(0, -1);
        this.panel.redraw();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.submit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.cancel();
      } else if (e.key.length === 1 && /^[a-zA-ZäöüÄÖÜß0-9 -]$/.test(e.key)) {
        if (this.text.length < 14) {
          this.appendChar(e.key);
        }
      }
    });
  }

  public open(options: {
    title: string;
    initialName?: string;
    initialIcon?: string;
    initialColor?: string;
    onSave: (res: VRKeyboardResult) => void;
    onCancel: () => void;
  }): void {
    this.title = options.title;
    this.text = options.initialName ?? '';
    this.selectedIcon = options.initialIcon ?? PLAYER_ICONS[0];
    this.selectedColor = options.initialColor ?? PLAYER_COLORS[0];
    this.onSaveCallback = options.onSave;
    this.onCancelCallback = options.onCancel;
    this.panel.setVisible(true);
    this.panel.redraw();
  }

  public close(): void {
    this.panel.setVisible(false);
  }

  private appendChar(ch: string): void {
    if (this.text.length >= 14) return;
    // Automatically capitalize first letter & letters after a space for tidy names!
    const shouldUpper = this.text.length === 0 || this.text.endsWith(' ');
    this.text += shouldUpper ? ch.toUpperCase() : ch.toLowerCase();
    this.panel.redraw();
  }

  private submit(): void {
    const cleaned = this.text.trim();
    if (cleaned.length === 0) return;
    this.panel.setVisible(false);
    this.onSaveCallback?.({
      name: cleaned,
      icon: this.selectedIcon,
      color: this.selectedColor,
    });
  }

  private cancel(): void {
    this.panel.setVisible(false);
    this.onCancelCallback?.();
  }

  private render(): void {
    this.panel.drawBackground(this.title, 'Tippe deinen Namen mit dem Laser ein!');
    const ctx = this.panel.getContext();

    // Name input preview box
    drawRoundedRect(ctx, 210, 148, 860, 82, 18);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
    ctx.strokeStyle = this.selectedColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillStyle = this.text.length > 0 ? '#ffffff' : 'rgba(185, 212, 238, 0.55)';
    const display =
      this.text.length > 0 ? `${this.selectedIcon}  ${this.text}_` : `${this.selectedIcon}  Name eingeben …`;
    ctx.fillText(display, 640, 190, 820);

    // Icon & Color picker strip
    const iconStartX = 110;
    for (let i = 0; i < PLAYER_ICONS.length; i++) {
      const icon = PLAYER_ICONS[i];
      this.panel.addButton(
        `icon-${i}`,
        iconStartX + i * 82,
        248,
        72,
        58,
        icon,
        () => {
          this.selectedIcon = icon;
          this.panel.redraw();
        },
        {
          bg: 'rgba(255, 255, 255, 0.1)',
          hoverBg: 'rgba(255, 255, 255, 0.24)',
          active: this.selectedIcon === icon,
          font: '700 32px system-ui, sans-serif',
          radius: 14,
        }
      );
    }

    const colorStartX = 670;
    for (let i = 0; i < PLAYER_COLORS.length; i++) {
      const col = PLAYER_COLORS[i];
      this.panel.addButton(
        `color-${i}`,
        colorStartX + i * 82,
        248,
        72,
        58,
        this.selectedColor === col ? '✓' : '',
        () => {
          this.selectedColor = col;
          this.panel.redraw();
        },
        {
          bg: col,
          hoverBg: col,
          active: this.selectedColor === col,
          textColor: '#071226',
          font: '900 30px system-ui, sans-serif',
          radius: 14,
        }
      );
    }

    // German QWERTZ keys
    const keyW = 92;
    const keyH = 74;
    const gap = 12;
    const startY = 330;

    for (let r = 0; r < ROWS.length; r++) {
      const row = ROWS[r];
      const totalRowWidth = row.length * keyW + (row.length - 1) * gap;
      const startX = (1280 - totalRowWidth) / 2;
      const y = startY + r * (keyH + gap);

      for (let c = 0; c < row.length; c++) {
        const key = row[c];
        const isBackspace = key === '⌫';
        const w = isBackspace ? 130 : keyW;
        const x = startX + c * (keyW + gap);

        this.panel.addButton(
          `key-${r}-${c}`,
          x,
          y,
          w,
          keyH,
          key,
          () => {
            if (isBackspace) {
              this.text = this.text.slice(0, -1);
              this.panel.redraw();
            } else {
              this.appendChar(key);
            }
          },
          {
            bg: isBackspace ? 'rgba(239, 71, 111, 0.65)' : 'rgba(255, 255, 255, 0.14)',
            hoverBg: isBackspace ? '#ef476f' : '#2a5a9e',
            font: '800 32px system-ui, sans-serif',
            radius: 14,
          }
        );
      }
    }

    // Bottom action row: Abbrechen | Leertaste | Löschen | Speichern
    const actionY = 610;
    this.panel.addButton(
      'btn-cancel',
      110,
      actionY,
      230,
      82,
      'Abbrechen',
      () => this.cancel(),
      {
        bg: 'rgba(255, 255, 255, 0.14)',
        hoverBg: 'rgba(255, 255, 255, 0.28)',
        font: '700 28px system-ui, sans-serif',
      }
    );

    this.panel.addButton(
      'btn-space',
      360,
      actionY,
      320,
      82,
      'Leertaste',
      () => this.appendChar(' '),
      {
        bg: 'rgba(255, 255, 255, 0.14)',
        hoverBg: '#2a5a9e',
        font: '700 28px system-ui, sans-serif',
      }
    );

    this.panel.addButton(
      'btn-clear',
      700,
      actionY,
      190,
      82,
      'Leeren',
      () => {
        this.text = '';
        this.panel.redraw();
      },
      {
        bg: 'rgba(255, 255, 255, 0.14)',
        hoverBg: 'rgba(239, 71, 111, 0.75)',
        font: '700 26px system-ui, sans-serif',
      }
    );

    const canSave = this.text.trim().length > 0;
    this.panel.addButton(
      'btn-save',
      910,
      actionY,
      260,
      82,
      'Speichern ✓',
      () => this.submit(),
      {
        bg: canSave ? '#2ec4b6' : 'rgba(46, 196, 182, 0.28)',
        hoverBg: canSave ? '#3ae0cf' : 'rgba(46, 196, 182, 0.28)',
        textColor: canSave ? '#071226' : 'rgba(255,255,255,0.45)',
        font: '800 30px system-ui, sans-serif',
      }
    );
  }
}
