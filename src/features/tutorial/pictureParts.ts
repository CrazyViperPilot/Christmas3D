import { drawRoundedRect } from '../../ui/VRPanel';

type Ctx = CanvasRenderingContext2D;

const GOLD = '#ffd166';
const GLOW = '#ffe08a';
const PRESSED = '#ff9f1c';
const RED = '#e63946';
const BLUE = '#2f7fe0';
const OUTLINE = '#0b1d44';

export interface HandLook {
  right: boolean;
  /** Finger on the trigger; otherwise it is lifted. */
  pressed?: boolean;
  glove: 'red' | 'blue' | 'resting';
}

const GLOVES = {
  red: { glove: RED, outline: OUTLINE, body: '#f4f7fb', face: '#1c2433', knobs: '#5b6880' },
  blue: { glove: BLUE, outline: OUTLINE, body: '#f4f7fb', face: '#1c2433', knobs: '#5b6880' },
  // Has nothing to do: pale, so nobody looks for a button there
  resting: { glove: '#b7cbe6', outline: '#8ba4c6', body: '#dde8f5', face: '#a5b9d5', knobs: '#c6d6ea' },
};

function circle(ctx: Ctx, x: number, y: number, radius: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function pill(ctx: Ctx, x: number, y: number, w: number, h: number, radius: number, fill: string, outline: string): void {
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 6;
  ctx.stroke();
}

/** A thick line with an outline: fingers and wand. */
function limb(
  ctx: Ctx,
  points: readonly (readonly [number, number])[],
  width: number,
  color: string,
  outline = OUTLINE
): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [lineWidth, style] of [
    [width + 12, outline],
    [width, color],
  ] as const) {
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = style;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }
}

/** Back of a gloved hand around a Quest controller, as she sees her own hand. Drawn for the right one. */
export function drawHand(ctx: Ctx, x: number, y: number, look: HandLook): void {
  const { right, pressed = false } = look;
  const resting = look.glove === 'resting';
  const { glove, outline, body, face, knobs } = GLOVES[look.glove];
  const size = resting ? 0.8 : 1.25;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale((right ? 1 : -1) * size, size);

  // Controller with stick and two buttons
  pill(ctx, -76, -140, 124, 200, 56, body, outline);
  circle(ctx, -26, -88, 44, face);
  circle(ctx, -42, -78, 17, knobs);
  circle(ctx, -14, -110, 9, knobs);
  circle(ctx, 0, -86, 9, knobs);
  if (!resting) drawTrigger(ctx, 18, -152, pressed);

  // Back of the hand, with three fingers around the grip
  pill(ctx, 0, -84, 104, 160, 46, glove, outline);
  for (const [fingerX, fingerY] of [
    [96, -52],
    [100, -14],
    [94, 24],
  ]) {
    circle(ctx, fingerX, fingerY, 24, outline);
    circle(ctx, fingerX, fingerY, 18, glove);
  }
  limb(ctx, [[22, 36], [-28, -8], [-40, -62]], 34, glove, outline);
  // Index finger: on the trigger, or lifted off it
  limb(ctx, pressed || resting ? [[60, -60], [62, -112], [36, -146]] : [[64, -60], [92, -120], [98, -180]], 36, glove, outline);
  pill(ctx, -12, 58, 124, 44, 20, resting ? body : '#ffffff', outline);
  ctx.restore();
}

function drawTrigger(ctx: Ctx, x: number, y: number, pressed: boolean): void {
  if (pressed) drawClickRays(ctx, x, y);
  ctx.fillStyle = GLOW;
  drawRoundedRect(ctx, x - 62, y - 42, 124, 80, 34);
  ctx.fill();
  pill(ctx, x - 46, y - (pressed ? 12 : 26), 92, pressed ? 34 : 48, 18, pressed ? PRESSED : GOLD, OUTLINE);
}

/** Short lines that fly off a button while it is held down. */
function drawClickRays(ctx: Ctx, x: number, y: number): void {
  ctx.lineCap = 'round';
  ctx.strokeStyle = PRESSED;
  ctx.lineWidth = 11;
  ctx.beginPath();
  for (const angle of [-2.9, -2.35, -0.8, -0.25]) {
    ctx.moveTo(x + Math.cos(angle) * 78, y + Math.sin(angle) * 58);
    ctx.lineTo(x + Math.cos(angle) * 110, y + Math.sin(angle) * 90);
  }
  ctx.stroke();
}

export function drawMouse(
  ctx: Ctx,
  x: number,
  y: number,
  { button, pressed, glowing }: { button: 'left' | 'right'; pressed: boolean; glowing: boolean }
): void {
  ctx.save();
  ctx.translate(x, y);
  const side = button === 'left' ? -1 : 1;
  if (glowing) circle(ctx, side * 55, -75, 92, GLOW);
  if (pressed) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = PRESSED;
    ctx.lineWidth = 13;
    ctx.beginPath();
    for (const angle of [-1.35, -0.8, -0.25, 0.3]) {
      ctx.moveTo(side * (55 + Math.cos(angle) * 86), -75 + Math.sin(angle) * 86);
      ctx.lineTo(side * (55 + Math.cos(angle) * 122), -75 + Math.sin(angle) * 122);
    }
    ctx.stroke();
  }
  pill(ctx, -105, -140, 210, 310, 100, '#f4f7fb', OUTLINE);

  // Only the glowing half is the button to press
  ctx.save();
  drawRoundedRect(ctx, -105, -140, 210, 310, 100);
  ctx.clip();
  if (glowing) {
    ctx.fillStyle = pressed ? PRESSED : GOLD;
    ctx.fillRect(Math.min(0, side * 105), -140, 105, 140);
  }
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 12;
  drawRoundedRect(ctx, -105, -140, 210, 310, 100);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-105, 0);
  ctx.lineTo(105, 0);
  ctx.moveTo(0, -140);
  ctx.lineTo(0, 0);
  ctx.stroke();
  pill(ctx, -15, -108, 30, 64, 15, '#5b6880', OUTLINE);

  // Pointing hand beside the mouse, so that the button stays visible. Drawn for the right side.
  const glove = button === 'left' ? RED : BLUE;
  ctx.scale(side, 1);
  limb(ctx, pressed ? [[176, 50], [138, -18], [76, -62]] : [[176, 50], [176, -50], [164, -138]], 38, glove);
  pill(ctx, 142, 2, 116, 150, 46, glove, OUTLINE);
  for (const [x, y] of [[210, 0], [240, 24], [254, 56]]) {
    circle(ctx, x, y, 24, OUTLINE);
    circle(ctx, x, y, 18, glove);
  }
  limb(ctx, [[196, 92], [158, 66]], 30, glove);
  ctx.restore();
}

/** Points away from the button: let go. */
export function drawReleaseArrow(ctx: Ctx, x: number, y: number): void {
  ctx.beginPath();
  ctx.moveTo(x - 16, y);
  ctx.lineTo(x - 16, y - 46);
  ctx.lineTo(x - 42, y - 46);
  ctx.lineTo(x, y - 98);
  ctx.lineTo(x + 42, y - 46);
  ctx.lineTo(x + 16, y - 46);
  ctx.lineTo(x + 16, y);
  ctx.closePath();
  ctx.fillStyle = '#6ef3d6';
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

export function drawLauncher(ctx: Ctx, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? RED : '#ffffff';
    ctx.fillRect(-22, -20 - i * 20, 44, 20);
  }
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5;
  ctx.strokeRect(-22, -80, 44, 80);
  ctx.fillStyle = '#6ef3d6';
  drawRoundedRect(ctx, -28, -92, 56, 16, 8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawWand(ctx: Ctx, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  limb(ctx, [[0, 0], [0, -44]], 14, '#1d4e89');
  drawStar(ctx, 0, -66, 34);
  ctx.restore();
}

function drawStar(ctx: Ctx, x: number, y: number, radius: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.48;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
  }
  ctx.closePath();
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5;
  ctx.stroke();
}

export function drawTarget(ctx: Ctx, x: number, y: number, radius: number): void {
  ctx.fillStyle = '#6b3f22';
  ctx.fillRect(x - 10, y, 20, radius + 110);
  circle(ctx, x, y, radius + 5, OUTLINE);
  circle(ctx, x, y, radius, RED);
  circle(ctx, x, y, radius * 0.68, '#ffffff');
  circle(ctx, x, y, radius * 0.34, GOLD);
}

export function drawGift(ctx: Ctx, x: number, y: number, size: number): void {
  const half = size / 2;
  ctx.fillStyle = '#ff4d6d';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 6;
  drawRoundedRect(ctx, x - half, y - half, size, size, size * 0.1);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.fillRect(x - size * 0.1, y - half + 3, size * 0.2, size - 6);
  ctx.fillRect(x - half + 3, y - size * 0.1, size - 6, size * 0.2);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = size * 0.1;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + side * size * 0.17, y - half - size * 0.1, size * 0.17, size * 0.1, side * 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** Santa's red sleigh from the side; (x, y) is the middle of its seat edge. */
export function drawSleigh(ctx: Ctx, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#f4c44e';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(110, 84);
  ctx.lineTo(-100, 84);
  ctx.quadraticCurveTo(-150, 84, -140, 40);
  ctx.moveTo(-60, 50);
  ctx.lineTo(-60, 84);
  ctx.moveTo(60, 50);
  ctx.lineTo(60, 84);
  ctx.stroke();

  ctx.fillStyle = '#c81d37';
  ctx.beginPath();
  ctx.moveTo(-120, -20);
  ctx.quadraticCurveTo(-60, 20, 40, -5);
  ctx.quadraticCurveTo(90, -20, 100, -70);
  ctx.lineTo(130, -70);
  ctx.quadraticCurveTo(130, 30, 80, 55);
  ctx.lineTo(-80, 55);
  ctx.quadraticCurveTo(-120, 40, -120, -20);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.restore();
}

export function drawBurst(ctx: Ctx, x: number, y: number, radius: number, color: string): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = 14;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    ctx.moveTo(x + Math.cos(angle) * radius * 0.75, y + Math.sin(angle) * radius * 0.75);
    ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  ctx.stroke();
  ctx.restore();
}
