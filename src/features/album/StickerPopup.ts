import * as THREE from 'three';
import type { StickerId } from '../../core/types';
import { i18n } from '../../i18n';
import { UI_FONT } from '../../ui/theme';
import { drawRoundedRect } from '../../ui/VRPanel';
import type { Sleigh } from '../../world/Sleigh';
import { getStickerArt } from './stickerArt';
import { STICKERS } from './stickers';

const MAX_FLIGHTS = 3;
/** Leaves the first moment to the round summary and its jingle. */
const START_DELAY = 1.2;
const FLIGHT_SECONDS = 2.4;
const POP_SECONDS = 0.3;
const FADE_SECONDS = 0.4;
/** Sizes at the big sleigh in the snow; near and small in a living room, the sticker shrinks with it. */
const RISE_METERS = 0.85;
const WIDTH_METERS = 1.5;
/** Below this share of the full size, the name could no longer be read. */
const MIN_SCALE = 0.4;

const CANVAS_WIDTH = 480;
const CANVAS_HEIGHT = 320;
const ART_SIZE = 236;
const LABEL_HEIGHT = 68;

/** New stickers pop out of the sleigh one after another, each with its name below. */
export class StickerPopup {
  public readonly sprite: THREE.Sprite;

  private readonly sleigh: Sleigh;
  private readonly onFlight: (id: StickerId) => void;
  private readonly material: THREE.SpriteMaterial;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly start = new THREE.Vector3();
  private layoutScale = 1;
  private queue: StickerId[] = [];
  private current: StickerId | null = null;
  private onFirstFlight: (() => void) | null = null;
  /** Seconds since the current flight began; negative while waiting for the first one. */
  private time = 0;

  constructor(sleigh: Sleigh, onFlight: (id: StickerId) => void) {
    this.sleigh = sleigh;
    this.onFlight = onFlight;

    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    this.material = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false });
    this.sprite = new THREE.Sprite(this.material);
    this.sprite.name = 'StickerPopup';
    this.sprite.visible = false;
    // Now rather than in the middle of the game
    for (const { emoji } of STICKERS) getStickerArt(emoji);
    i18n.onChange(() => {
      if (this.current) this.draw(this.current);
    });
  }

  /** With more stickers than flights, the later ones of the album fly: they are harder to get. */
  public play(ids: readonly StickerId[], onFirstFlight: () => void): void {
    this.stop();
    this.queue = ids.slice(-MAX_FLIGHTS);
    this.onFirstFlight = onFirstFlight;
    this.time = -START_DELAY;
  }

  public stop(): void {
    this.queue = [];
    this.current = null;
    this.sprite.visible = false;
  }

  public update(dt: number): void {
    if (!this.current && this.queue.length === 0) return;
    this.time += dt;
    if (this.time < 0) return;
    if (!this.current) this.launchNext();
    else if (this.time >= FLIGHT_SECONDS) {
      this.current = null;
      this.sprite.visible = false;
      this.time = 0;
      return;
    }

    // Grows slightly too big and springs back
    const left = 1 - Math.min(1, this.time / POP_SECONDS);
    const width = WIDTH_METERS * this.layoutScale * (1 - 2.7 * left ** 3 + 1.7 * left ** 2);
    this.sprite.scale.set(width, width * (CANVAS_HEIGHT / CANVAS_WIDTH), 1);
    const progress = this.time / FLIGHT_SECONDS;
    this.sprite.position.copy(this.start);
    this.sprite.position.y += RISE_METERS * this.layoutScale * (1 - (1 - progress) ** 3);
    this.material.rotation = Math.sin(this.time * 4) * 0.07;
    this.material.opacity = Math.min(1, (FLIGHT_SECONDS - this.time) / FADE_SECONDS);
  }

  private launchNext(): void {
    this.current = this.queue.shift()!;
    this.time = 0;
    this.layoutScale = Math.max(MIN_SCALE, this.sleigh.group.scale.x);
    this.sleigh.getDropZoneWorldPosition(this.start);
    this.sleigh.pulseCelebrate();
    this.draw(this.current);
    this.sprite.visible = true;
    this.onFlight(this.current);
    this.onFirstFlight?.();
    this.onFirstFlight = null;
  }

  private draw(id: StickerId): void {
    const { ctx } = this;
    const { emoji } = STICKERS.find((sticker) => sticker.id === id)!;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.drawImage(getStickerArt(emoji), (CANVAS_WIDTH - ART_SIZE) / 2, 0, ART_SIZE, ART_SIZE);

    const labelY = CANVAS_HEIGHT - LABEL_HEIGHT - 4;
    drawRoundedRect(ctx, 4, labelY, CANVAS_WIDTH - 8, LABEL_HEIGHT, LABEL_HEIGHT / 2);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.fillStyle = '#4a2c52';
    ctx.font = `800 40px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(i18n.t[`sticker-${id}`], CANVAS_WIDTH / 2, labelY + LABEL_HEIGHT / 2 + 2, CANVAS_WIDTH - 44);
    this.material.map!.needsUpdate = true;
  }
}
