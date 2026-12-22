import * as THREE from 'three';
import type { PlayerProfile, StickerId } from '../../persistence/ProfileStore';
import { drawRoundedRect, VRPanel } from '../../ui/VRPanel';
import { createSilhouette, createStickerArt } from './stickerArt';
import { Sticker, STICKERS } from './stickers';

export interface AlbumTexts {
  title: string;
  count: (collected: number, total: number) => string;
  complete: string;
  back: string;
  stickers: Record<StickerId, { name: string; hint: string }>;
}

export interface AlbumActions {
  onBack: () => void;
}

const FONT = 'system-ui, sans-serif';
const INK = '#4a2c52';
const COLUMNS = 4;
const PAGE_TOP = 116;
const PAGE_HEIGHT = 676;
const PAGE_WIDTH = 618;
const PAGE_X = [36, 666] as const;
const SLOT_WIDTH = 288;
const SLOT_HEIGHT = 208;
const SLOT_GAP = 14;
const ART_SIZE = 174;
const ART_CENTER_Y = 76;

// The renderer's tone mapping pales light colors, so these are stronger than they appear in the game.
const PAPER = '#f5dcb4';
const SHAPE = '#87639a';
const DASHES = '#a988ad';
/** One color per column so that a filled page looks cheerful. */
const SLOT_COLORS = ['#ff9dbf', '#8dcffa', '#ffd75c', '#86e2b6'] as const;
/** Degrees; stickers glued in by hand are never quite straight. */
const TILTS = [-5, 4, -3, 6, 3, -6, 5, -4, -4, 5, -5, 3] as const;

/** Open sticker book of one child: collected stickers in color, missing ones as silhouettes. */
export class AlbumPanel {
  public readonly panel: VRPanel;

  private readonly getTexts: () => AlbumTexts;
  private readonly actions: AlbumActions;
  private readonly artCache = new Map<string, HTMLCanvasElement>();
  private player: PlayerProfile | null = null;

  constructor(getTexts: () => AlbumTexts, actions: AlbumActions) {
    this.getTexts = getTexts;
    this.actions = actions;
    this.panel = new VRPanel({
      name: 'AlbumVRPanel',
      widthMeters: 2.32,
      heightMeters: 1.44,
      canvasWidth: 1320,
      canvasHeight: 820,
      position: new THREE.Vector3(0, 1.48, -2.18),
    });
    this.panel.setVisible(false);
    this.panel.setRenderer(() => this.render());
  }

  public show(player: PlayerProfile): void {
    this.player = player;
    this.panel.setVisible(true);
    this.panel.redraw();
  }

  private render(): void {
    if (!this.player) return;
    const texts = this.getTexts();
    const collected = this.player.stickers;

    this.drawCover();
    this.drawHeader(this.player, texts);
    this.drawPages();
    STICKERS.forEach((sticker, i) => {
      const x = PAGE_X[Math.floor((i % COLUMNS) / 2)] + SLOT_GAP + (i % 2) * (SLOT_WIDTH + SLOT_GAP);
      const y = PAGE_TOP + SLOT_GAP + Math.floor(i / COLUMNS) * (SLOT_HEIGHT + SLOT_GAP);
      if (collected.includes(sticker.id)) {
        this.drawCollected(sticker, i, x, y, texts.stickers[sticker.id].name);
      } else {
        this.drawMissing(sticker, x, y, texts.stickers[sticker.id].hint);
      }
    });
  }

  private drawCover(): void {
    const ctx = this.panel.getContext();
    const { canvasWidth: w, canvasHeight: h } = this.panel;
    const cover = ctx.createLinearGradient(0, 0, w, h);
    cover.addColorStop(0, '#a8386f');
    cover.addColorStop(1, '#6b2f86');
    ctx.fillStyle = cover;
    ctx.fillRect(0, 0, w, h);
  }

  private drawHeader(player: PlayerProfile, texts: AlbumTexts): void {
    const ctx = this.panel.getContext();
    const total = STICKERS.length;
    const count = player.stickers.length;

    this.panel.addButton('btn-album-back', 36, 24, 236, 72, texts.back, () => this.actions.onBack(), {
      bg: 'rgba(255, 255, 255, 0.2)',
      hoverBg: 'rgba(255, 255, 255, 0.4)',
      border: '#ffd166',
      font: `800 28px ${FONT}`,
      radius: 20,
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 42px ${FONT}`;
    ctx.fillText(count === total ? texts.complete : texts.title, 660, 42, 700);
    ctx.fillStyle = '#ffe3a3';
    ctx.font = `800 28px ${FONT}`;
    ctx.fillText(`${player.icon} ${player.name}`, 660, 86, 700);

    drawRoundedRect(ctx, 1048, 24, 236, 72, 36);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = `900 36px ${FONT}`;
    ctx.fillText(texts.count(count, total), 1166, 62, 210);
  }

  private drawPages(): void {
    const ctx = this.panel.getContext();
    for (const x of PAGE_X) {
      drawRoundedRect(ctx, x, PAGE_TOP, PAGE_WIDTH, PAGE_HEIGHT, 20);
      ctx.fillStyle = PAPER;
      ctx.fill();
    }
    // Shadow of the fold between both pages
    const left = PAGE_X[0] + PAGE_WIDTH;
    const fold = ctx.createLinearGradient(left - 14, 0, PAGE_X[1] + 14, 0);
    fold.addColorStop(0, 'rgba(74, 44, 82, 0)');
    fold.addColorStop(0.5, 'rgba(74, 44, 82, 0.4)');
    fold.addColorStop(1, 'rgba(74, 44, 82, 0)');
    ctx.fillStyle = PAPER;
    ctx.fillRect(left - 20, PAGE_TOP, PAGE_X[1] - left + 40, PAGE_HEIGHT);
    ctx.fillStyle = fold;
    ctx.fillRect(left - 14, PAGE_TOP, PAGE_X[1] - left + 28, PAGE_HEIGHT);
  }

  private drawCollected(sticker: Sticker, index: number, x: number, y: number, name: string): void {
    const ctx = this.panel.getContext();
    drawRoundedRect(ctx, x, y, SLOT_WIDTH, SLOT_HEIGHT, 18);
    ctx.fillStyle = SLOT_COLORS[index % COLUMNS];
    ctx.fill();

    ctx.save();
    ctx.translate(x + SLOT_WIDTH / 2, y + ART_CENTER_Y);
    ctx.rotate((TILTS[index] * Math.PI) / 180);
    const art = this.getArt(`${sticker.id}-art`, () => createStickerArt(sticker.emoji));
    ctx.drawImage(art, -ART_SIZE / 2, -ART_SIZE / 2, ART_SIZE, ART_SIZE);
    ctx.restore();

    this.drawCaption(name, x, y, `800 25px ${FONT}`);
  }

  private drawMissing(sticker: Sticker, x: number, y: number, hint: string): void {
    const ctx = this.panel.getContext();
    ctx.save();
    drawRoundedRect(ctx, x + 2, y + 2, SLOT_WIDTH - 4, SLOT_HEIGHT - 4, 18);
    ctx.setLineDash([12, 9]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = DASHES;
    ctx.stroke();
    ctx.restore();

    const shape = this.getArt(`${sticker.id}-shape`, () => createSilhouette(sticker.emoji, SHAPE));
    ctx.drawImage(shape, x + (SLOT_WIDTH - ART_SIZE) / 2, y + ART_CENTER_Y - ART_SIZE / 2, ART_SIZE, ART_SIZE);
    this.drawCaption(hint, x, y, `700 23px ${FONT}`);
  }

  /** One or two centered lines at the bottom of a slot. */
  private drawCaption(text: string, x: number, y: number, font: string): void {
    const ctx = this.panel.getContext();
    ctx.font = font;
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const maxWidth = SLOT_WIDTH - 20;
    const lines = splitLines(ctx, text, maxWidth);
    const firstY = y + (lines.length === 1 ? 176 : 162);
    lines.forEach((line, i) => ctx.fillText(line, x + SLOT_WIDTH / 2, firstY + i * 26, maxWidth));
  }

  private getArt(key: string, create: () => HTMLCanvasElement): HTMLCanvasElement {
    let art = this.artCache.get(key);
    if (!art) {
      art = create();
      this.artCache.set(key, art);
    }
    return art;
  }
}

/** Splits a text that is too long into the two most evenly filled lines. */
function splitLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  if (ctx.measureText(text).width <= maxWidth) return [text];
  const words = text.split(' ');
  let best = [text];
  let bestWidth = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const width = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (width < bestWidth) {
      best = lines;
      bestWidth = width;
    }
  }
  return best;
}
