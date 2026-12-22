import * as THREE from 'three';
import { i18n } from '../i18n';
import { localizeDefaultName } from '../persistence/defaultNames';
import { PLAYER_COLORS, PLAYER_ICONS } from '../persistence/ProfileStore';
import { COLORS, UI_FONT } from './theme';
import { drawRoundedRect, VRPanel } from './VRPanel';

export interface VRKeyboardResult {
  name: string;
  icon: string;
  color: string;
}

const DE_ROWS: string[][] = [
  ['Q', 'W', 'E', 'R', 'T', 'Z', 'U', 'I', 'O', 'P', 'Ü'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ö', 'Ä'],
  ['Y', 'X', 'C', 'V', 'B', 'N', 'M', '⌫'],
];

const PL_ROWS: string[][] = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', 'Ó'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ł', 'Ń'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'Ą', 'Ć', 'Ę', '⌫'],
  ['Ś', 'Ź', 'Ż'],
];

/**
 * Kid-friendly 3D VR Keyboard supporting both German (QWERTZ + ÄÖÜ)
 * and Polish (QWERTY + ĄĆĘŁŃÓŚŹŻ) character layouts!
 */
export class VRKeyboard {
  public readonly panel: VRPanel;

  private title = (): string => i18n.t.kbNewTitle;
  private text = '';
  private selectedIcon: string = PLAYER_ICONS[0];
  private selectedColor: string = PLAYER_COLORS[0];
  private readonly onOpenChanged: (open: boolean) => void;
  private onSaveCallback: ((res: VRKeyboardResult) => void) | null = null;
  private onCancelCallback: (() => void) | null = null;

  constructor(onOpenChanged: (open: boolean) => void = () => undefined) {
    this.onOpenChanged = onOpenChanged;
    this.panel = new VRPanel({
      name: 'VRKeyboardPanel',
      widthMeters: 2.15,
      heightMeters: 1.36,
      canvasWidth: 1280,
      canvasHeight: 816,
      position: new THREE.Vector3(0, 1.48, -2.05),
    });
    this.panel.setVisible(false);
    this.panel.setRenderer(() => this.render());
    i18n.onChange(() => {
      this.text = localizeDefaultName(this.text);
      if (this.panel.isVisible()) this.panel.redraw();
    });

    // Convenience: allow real physical keyboard typing (DE + PL letters) on Desktop!
    window.addEventListener('keydown', (e) => {
      // Already used: this may be the very space bar press that opened the keyboard.
      if (e.defaultPrevented || !this.panel.isVisible()) return;
      // Leave browser shortcuts alone, but not AltGr letters (reported as Ctrl+Alt).
      if ((e.ctrlKey || e.metaKey) && !e.altKey) return;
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
      } else if (
        e.key.length === 1 &&
        /^[a-zA-ZäöüÄÖÜßąćęłńóśźżĄĆĘŁŃÓŚŹŻ0-9 -]$/.test(e.key)
      ) {
        // Otherwise the space bar would also press a focused HUD button.
        e.preventDefault();
        this.appendChar(e.key);
      }
    });
  }

  public open(options: {
    title: () => string;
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
    this.setOpen(true);
    this.panel.redraw();
  }

  public close(): void {
    this.setOpen(false);
  }

  private setOpen(open: boolean): void {
    const changed = this.panel.isVisible() !== open;
    this.panel.setVisible(open);
    if (changed) this.onOpenChanged(open);
  }

  private appendChar(ch: string): void {
    if (this.text.length >= 14) return;
    const shouldUpper = this.text.length === 0 || this.text.endsWith(' ');
    this.text += shouldUpper ? ch.toUpperCase() : ch.toLowerCase();
    this.panel.redraw();
  }

  private submit(): void {
    const cleaned = this.text.trim();
    if (cleaned.length === 0) return;
    this.close();
    this.onSaveCallback?.({
      name: cleaned,
      icon: this.selectedIcon,
      color: this.selectedColor,
    });
  }

  private cancel(): void {
    this.close();
    this.onCancelCallback?.();
  }

  private render(): void {
    const t = i18n.t;
    const isPolish = i18n.language === 'pl';
    const rows = isPolish ? PL_ROWS : DE_ROWS;

    this.panel.drawBackground(this.title(), t.kbSubtitle);
    const ctx = this.panel.getContext();

    // Name input preview box
    drawRoundedRect(ctx, 210, 144, 860, 78, 18);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
    ctx.strokeStyle = this.selectedColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 42px ${UI_FONT}`;
    ctx.fillStyle = this.text.length > 0 ? COLORS.white : 'rgba(185, 212, 238, 0.55)';
    const display =
      this.text.length > 0
        ? `${this.selectedIcon}  ${this.text}_`
        : `${this.selectedIcon}  ${t.kbPlaceholder}`;
    ctx.fillText(display, 640, 184, 820);

    // Icon & Color picker strip
    const iconStartX = 110;
    for (let i = 0; i < PLAYER_ICONS.length; i++) {
      const icon = PLAYER_ICONS[i];
      this.panel.addButton(
        `icon-${i}`,
        iconStartX + i * 82,
        240,
        72,
        54,
        icon,
        () => {
          this.selectedIcon = icon;
          this.panel.redraw();
        },
        {
          bg: 'rgba(255, 255, 255, 0.1)',
          hoverBg: 'rgba(255, 255, 255, 0.24)',
          active: this.selectedIcon === icon,
          font: `700 30px ${UI_FONT}`,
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
        240,
        72,
        54,
        this.selectedColor === col ? '✓' : '',
        () => {
          this.selectedColor = col;
          this.panel.redraw();
        },
        {
          bg: col,
          hoverBg: col,
          active: this.selectedColor === col,
          textColor: COLORS.ink,
          font: `900 28px ${UI_FONT}`,
          radius: 14,
        }
      );
    }

    // Keyboard rows (3 rows for DE, 4 compact rows for PL with Polish diacritics)
    const keyW = 92;
    const keyH = isPolish ? 64 : 74;
    const gap = 11;
    const startY = 316;

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const totalRowWidth = row.length * keyW + (row.length - 1) * gap;
      const startX = (1280 - totalRowWidth) / 2;
      const y = startY + r * (keyH + gap);

      for (let c = 0; c < row.length; c++) {
        const key = row[c];
        const isBackspace = key === '⌫';
        const w = isBackspace && !isPolish ? 130 : keyW;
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
            hoverBg: isBackspace ? COLORS.danger : '#2a5a9e',
            font: `800 30px ${UI_FONT}`,
            radius: 14,
          }
        );
      }
    }

    // Bottom action row
    const actionY = 674;
    this.panel.addButton(
      'btn-cancel',
      110,
      actionY,
      230,
      78,
      t.kbCancel,
      () => this.cancel(),
      {
        bg: 'rgba(255, 255, 255, 0.14)',
        hoverBg: 'rgba(255, 255, 255, 0.28)',
        font: `700 28px ${UI_FONT}`,
      }
    );

    this.panel.addButton(
      'btn-space',
      360,
      actionY,
      320,
      78,
      t.kbSpace,
      () => this.appendChar(' '),
      {
        bg: 'rgba(255, 255, 255, 0.14)',
        hoverBg: '#2a5a9e',
        font: `700 28px ${UI_FONT}`,
      }
    );

    this.panel.addButton(
      'btn-clear',
      700,
      actionY,
      190,
      78,
      t.kbClear,
      () => {
        this.text = '';
        this.panel.redraw();
      },
      {
        bg: 'rgba(255, 255, 255, 0.14)',
        hoverBg: 'rgba(239, 71, 111, 0.75)',
        font: `700 26px ${UI_FONT}`,
      }
    );

    const canSave = this.text.trim().length > 0;
    this.panel.addButton(
      'btn-save',
      910,
      actionY,
      260,
      78,
      t.kbSave,
      () => this.submit(),
      {
        bg: canSave ? COLORS.teal : 'rgba(46, 196, 182, 0.28)',
        hoverBg: canSave ? '#3ae0cf' : 'rgba(46, 196, 182, 0.28)',
        textColor: canSave ? COLORS.ink : 'rgba(255,255,255,0.45)',
        font: `800 30px ${UI_FONT}`,
      }
    );
  }
}
