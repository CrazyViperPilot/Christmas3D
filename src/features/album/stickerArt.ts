/** Edge length of the square sticker pictures in pixels. */
export const STICKER_ART_SIZE = 192;

const EMOJI_FONT = '126px system-ui, sans-serif';
const PAPER_EDGE = 9;
const EDGE_STEPS = 24;

const artCache = new Map<string, HTMLCanvasElement>();

/** The emoji as a sticker. Drawn once and shared, so never draw on the returned canvas. */
export function getStickerArt(emoji: string): HTMLCanvasElement {
  return cached(emoji, () => createStickerArt(emoji));
}

/** The emoji filled with one color. Drawn once and shared like the sticker. */
export function getStickerShape(emoji: string, color: string): HTMLCanvasElement {
  return cached(`${emoji}|${color}`, () => createSilhouette(emoji, color));
}

function cached(key: string, create: () => HTMLCanvasElement): HTMLCanvasElement {
  let art = artCache.get(key);
  if (!art) {
    art = create();
    artCache.set(key, art);
  }
  return art;
}

/** The emoji as a glossy die-cut sticker: white paper edge and a soft shadow. */
function createStickerArt(emoji: string): HTMLCanvasElement {
  const paper = createSilhouette(emoji, '#ffffff');
  const { canvas, ctx } = createLayer();
  ctx.shadowColor = 'rgba(74, 44, 82, 0.35)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 3;
  ctx.drawImage(growEdge(paper), 0, 0);
  ctx.shadowColor = 'transparent';
  drawEmoji(ctx, emoji);
  return canvas;
}

function createSilhouette(emoji: string, color: string): HTMLCanvasElement {
  const { canvas, ctx } = createLayer();
  drawEmoji(ctx, emoji);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, STICKER_ART_SIZE, STICKER_ART_SIZE);
  return canvas;
}

function growEdge(shape: HTMLCanvasElement): HTMLCanvasElement {
  const { canvas, ctx } = createLayer();
  for (let i = 0; i < EDGE_STEPS; i++) {
    const angle = (i / EDGE_STEPS) * Math.PI * 2;
    ctx.drawImage(shape, Math.cos(angle) * PAPER_EDGE, Math.sin(angle) * PAPER_EDGE);
  }
  return canvas;
}

function drawEmoji(ctx: CanvasRenderingContext2D, emoji: string): void {
  ctx.font = EMOJI_FONT;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  // Emoji fonts place their glyphs differently, so center the measured box.
  const box = ctx.measureText(emoji);
  const offsetY = (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
  ctx.fillText(emoji, STICKER_ART_SIZE / 2, STICKER_ART_SIZE / 2 + offsetY);
}

function createLayer(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = STICKER_ART_SIZE;
  canvas.height = STICKER_ART_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return { canvas, ctx };
}
