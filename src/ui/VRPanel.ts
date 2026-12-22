import * as THREE from 'three';
import { UI_FONT } from './theme';

export interface VRButtonRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  onClick: () => void;
}

export interface PillButtonStyle {
  bg: string;
  hoverBg?: string;
  border?: string;
  textColor?: string;
  font?: string;
  radius?: number;
  active?: boolean;
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Slightly below the eyes is easiest on the neck; the limits keep the panel in reach and off the ground. */
const PANEL_BELOW_EYES = 0.05;
const MIN_PANEL_CENTER_Y = 1.0;
const MAX_PANEL_CENTER_Y = 1.6;

/**
 * Reusable 3D spatial Canvas-UI board for Meta Quest 3 WebXR & Desktop raycast clicks.
 * Only redraws the texture when state or hovered button changes (zero wasted GPU uploads).
 */
export class VRPanel {
  public readonly group: THREE.Group;
  public readonly canvasWidth: number;
  public readonly canvasHeight: number;

  protected readonly canvas: HTMLCanvasElement;
  protected readonly ctx: CanvasRenderingContext2D;
  protected readonly texture: THREE.CanvasTexture;
  protected readonly faceMesh: THREE.Mesh;
  protected readonly pointerDot: THREE.Mesh;

  protected buttons: VRButtonRegion[] = [];
  protected hoveredButtonId: string | null = null;

  private readonly raycaster = new THREE.Raycaster();
  private readonly panelWidthMeters: number;
  private readonly panelHeightMeters: number;
  private renderCallback: (() => void) | null = null;

  constructor(options: {
    name: string;
    widthMeters: number;
    heightMeters: number;
    canvasWidth?: number;
    canvasHeight?: number;
    position?: THREE.Vector3;
  }) {
    this.panelWidthMeters = options.widthMeters;
    this.panelHeightMeters = options.heightMeters;
    this.canvasWidth = options.canvasWidth ?? 1280;
    this.canvasHeight = options.canvasHeight ?? 768;

    this.group = new THREE.Group();
    this.group.name = options.name;
    if (options.position) {
      this.group.position.copy(options.position);
    }

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvasWidth;
    this.canvas.height = this.canvasHeight;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas Context konnte nicht erstellt werden.');
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    // Festive dark-blue & gold outer backing board
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0b1d3d,
      roughness: 0.45,
      metalness: 0.15,
    });
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(options.widthMeters + 0.07, options.heightMeters + 0.07, 0.045),
      frameMat
    );
    frame.position.z = -0.026;
    this.group.add(frame);

    // Golden festive edge trim
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xf4c44e,
      roughness: 0.3,
      metalness: 0.65,
    });
    const topTrim = new THREE.Mesh(
      new THREE.BoxGeometry(options.widthMeters + 0.09, 0.032, 0.055),
      trimMat
    );
    topTrim.position.set(0, options.heightMeters / 2 + 0.035, -0.02);
    this.group.add(topTrim);

    const botTrim = new THREE.Mesh(
      new THREE.BoxGeometry(options.widthMeters + 0.09, 0.032, 0.055),
      trimMat
    );
    botTrim.position.set(0, -options.heightMeters / 2 - 0.035, -0.02);
    this.group.add(botTrim);

    // Interactive high-DPI canvas face
    this.faceMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(options.widthMeters, options.heightMeters),
      new THREE.MeshBasicMaterial({ map: this.texture })
    );
    this.group.add(this.faceMesh);

    // Glowing golden pointer dot showing exact ray aim on the 3D panel
    this.pointerDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.018, 16),
      new THREE.MeshBasicMaterial({ color: 0xffd166 })
    );
    this.pointerDot.position.z = 0.008;
    this.pointerDot.visible = false;
    this.group.add(this.pointerDot);
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
    if (!visible) {
      this.pointerDot.visible = false;
      if (this.hoveredButtonId !== null) {
        this.hoveredButtonId = null;
        this.redraw();
      }
    }
  }

  /** Call once when opening: a panel that follows the head would feel restless. */
  public alignToEyeHeight(eyeY: number): void {
    this.group.position.y = THREE.MathUtils.clamp(
      eyeY - PANEL_BELOW_EYES,
      MIN_PANEL_CENTER_Y,
      MAX_PANEL_CENTER_Y
    );
  }

  public getContext(): CanvasRenderingContext2D {
    return this.ctx;
  }

  public isVisible(): boolean {
    return this.group.visible;
  }

  public setRenderer(cb: () => void): void {
    this.renderCallback = cb;
    this.redraw();
  }

  public redraw(): void {
    if (!this.renderCallback) return;
    this.buttons = [];
    this.renderCallback();
    this.texture.needsUpdate = true;
  }

  public drawBackground(title: string, subtitle?: string, titleMaxWidth?: number): void {
    const ctx = this.ctx;
    const w = this.canvasWidth;
    const h = this.canvasHeight;

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0d224a');
    grad.addColorStop(1, '#061128');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle festive snow-border glow inside canvas
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, 14, 14, w - 28, h - 28, 22);
    ctx.stroke();

    // Header
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = titleMaxWidth ? `800 44px ${UI_FONT}` : `800 48px ${UI_FONT}`;
    ctx.fillText(title, w / 2, 66, titleMaxWidth ?? w - 80);

    if (subtitle) {
      ctx.fillStyle = '#ffd166';
      ctx.font = `700 26px ${UI_FONT}`;
      ctx.fillText(subtitle, w / 2, 114, w - 80);
    }
  }

  public addButton(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    onClick: () => void,
    style: PillButtonStyle
  ): void {
    this.buttons.push({ id, x, y, w, h, onClick });

    const ctx = this.ctx;
    const isHovered = this.hoveredButtonId === id;
    const radius = style.radius ?? 16;

    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, radius);
    ctx.fillStyle = isHovered ? (style.hoverBg ?? '#234a8a') : style.bg;
    ctx.fill();

    if (style.border || isHovered || style.active) {
      ctx.lineWidth = style.active ? 5 : isHovered ? 4 : 2.5;
      ctx.strokeStyle = isHovered
        ? '#ffffff'
        : style.active
          ? '#ffd166'
          : (style.border ?? 'rgba(145, 224, 255, 0.35)');
      ctx.stroke();
    }

    ctx.fillStyle = style.textColor ?? '#ffffff';
    ctx.font = style.font ?? `700 28px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // 'middle' centres the font's box, not its letters: move by the height of a capital letter
    const capital = ctx.measureText('H');
    const shift = (capital.actualBoundingBoxAscent - capital.actualBoundingBoxDescent) / 2;
    ctx.fillText(label, x + w / 2, y + h / 2 + shift, w - 24);
    ctx.restore();
  }

  /** Intersects a world-space ray with the 3D panel and updates hover highlight & dot. */
  public updateHover(origin: THREE.Vector3, direction: THREE.Vector3): { hitPanel: boolean; hoveredButton: string | null } {
    if (!this.group.visible) {
      return { hitPanel: false, hoveredButton: null };
    }

    const hit = this.intersectCanvas(origin, direction);
    if (!hit) {
      this.pointerDot.visible = false;
      if (this.hoveredButtonId !== null) {
        this.hoveredButtonId = null;
        this.redraw();
      }
      return { hitPanel: false, hoveredButton: null };
    }

    // Position golden pointer dot cleanly on the panel surface
    this.pointerDot.position.set(
      (hit.u - 0.5) * this.panelWidthMeters,
      (hit.v - 0.5) * this.panelHeightMeters,
      0.008
    );
    this.pointerDot.visible = true;

    const btn = this.findButtonAt(hit.px, hit.py);
    const nextHoverId = btn ? btn.id : null;
    if (nextHoverId !== this.hoveredButtonId) {
      this.hoveredButtonId = nextHoverId;
      this.redraw();
    }

    return { hitPanel: true, hoveredButton: nextHoverId };
  }

  /** Fires the clicked button's callback if the ray hits a button on this panel. */
  public handleClick(origin: THREE.Vector3, direction: THREE.Vector3): boolean {
    if (!this.group.visible) return false;
    const hit = this.intersectCanvas(origin, direction);
    if (!hit) return false;

    const btn = this.findButtonAt(hit.px, hit.py);
    if (btn) {
      btn.onClick();
      return true;
    }
    return false;
  }

  private intersectCanvas(
    origin: THREE.Vector3,
    direction: THREE.Vector3
  ): { u: number; v: number; px: number; py: number } | null {
    this.faceMesh.updateWorldMatrix(true, false);
    this.raycaster.set(origin, direction);
    const hits = this.raycaster.intersectObject(this.faceMesh, false);
    if (hits.length === 0 || !hits[0].uv) return null;

    const uv = hits[0].uv;
    return {
      u: uv.x,
      v: uv.y,
      px: uv.x * this.canvasWidth,
      py: (1 - uv.y) * this.canvasHeight,
    };
  }

  private findButtonAt(px: number, py: number): VRButtonRegion | null {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
        return b;
      }
    }
    return null;
  }
}
