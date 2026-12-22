import { drawRoundedRect } from '../../ui/VRPanel';
import {
  drawBurst,
  drawGift,
  drawHand,
  drawLauncher,
  drawMouse,
  drawReleaseArrow,
  drawSleigh,
  drawTarget,
  drawWand,
} from './pictureParts';

export interface PictureOptions {
  step: 'hit' | 'grab' | 'sleigh' | 'done';
  device: 'quest' | 'mouse';
  /** The other hand holds the wand. */
  throwingHand: 'left' | 'right';
  frame: 0 | 1;
  width: number;
  height: number;
}

type Ctx = CanvasRenderingContext2D;
type Point = readonly [x: number, y: number];

const GOLD = '#ffd166';
const LEFT_X = 190;
const RIGHT_X = 850;

/**
 * What she sees when she looks at her own hands: hands below, the goal ahead. The hand that has
 * something to do is big and bright, its button glows; the second frame shows what happens.
 */
export function drawPicture(ctx: Ctx, options: PictureOptions): void {
  const { step, device, throwingHand, frame, width, height } = options;
  ctx.save();
  drawRoundedRect(ctx, 20, 20, width - 40, height - 30, 28);
  ctx.clip();
  drawNight(ctx, width, height);

  if (step === 'done') {
    drawBurst(ctx, 520, 270, 250, GOLD);
    drawSleigh(ctx, 520, 330, 1.7);
    drawGift(ctx, 555, 170, 130);
    ctx.restore();
    return;
  }

  const throwing = step === 'hit';
  const activeRight = throwing === (throwingHand === 'right');
  const handX = activeRight ? RIGHT_X : LEFT_X;
  const buttonSide = activeRight ? 1 : -1;
  const toolX = handX - buttonSide * 45;
  const tip: Point = [toolX, device === 'quest' ? 150 : 285];
  const pressed = step === 'hit' ? frame === 1 : step === 'grab' || frame === 0;

  drawScene(ctx, step, frame, tip);
  if (device === 'quest') {
    drawHand(ctx, activeRight ? LEFT_X : RIGHT_X, 455, { right: !activeRight, glove: 'resting' });
    drawTool(ctx, throwing, toolX, 278, 1.4);
    drawHand(ctx, handX, 462, { right: activeRight, pressed, glove: throwing ? 'red' : 'blue' });
    if (step === 'sleigh' && !pressed) drawReleaseArrow(ctx, handX + buttonSide * 122, 200);
  } else {
    drawTool(ctx, throwing, toolX, 440, 1.7);
    // Closer to the tool if the finger comes from the other side: the present she holds would hide it.
    const fingerSide = throwing ? -1 : 1;
    const mouseX = fingerSide === buttonSide ? 520 : 520 + buttonSide * 85;
    drawMouse(ctx, mouseX, 462, {
      button: throwing ? 'left' : 'right',
      pressed,
      // Letting go is the task here, so nothing on the mouse asks for a press any more.
      glowing: step !== 'sleigh' || pressed,
    });
  }
  ctx.restore();
}

function drawTool(ctx: Ctx, launcher: boolean, x: number, y: number, scale: number): void {
  if (launcher) drawLauncher(ctx, x, y, scale);
  else drawWand(ctx, x, y, scale);
}

function drawScene(ctx: Ctx, step: 'hit' | 'grab' | 'sleigh', frame: 0 | 1, tip: Point): void {
  const [tipX, tipY] = tip;
  if (step === 'hit') {
    drawTarget(ctx, 520, 165, 92);
    if (frame === 0) return;
    // Everything stays off the bullseye, so that it still looks like a target.
    const side = Math.sign(tipX - 520);
    drawPath(ctx, tip, [(tipX + 520) / 2, 70], [520 + side * 150, 140], '#ffffff');
    drawBurst(ctx, 520, 165, 138, GOLD);
    drawSnowball(ctx, 520 + side * 66, 150, 22);
  } else if (step === 'grab') {
    const [x, y] = frame === 0 ? [520, 215] : [tipX + (520 - tipX) * 0.42, 130];
    drawBeam(ctx, tip, [x, y]);
    drawGift(ctx, x, y, 120);
  } else {
    drawSleigh(ctx, 520, 190, 1.1);
    if (frame === 0) {
      drawGift(ctx, tipX, Math.max(96, tipY - 62), 84);
      return;
    }
    drawPath(ctx, tip, [(tipX + 520) / 2, 0], [530, 105], GOLD);
    drawGift(ctx, 530, 112, 90);
  }
}

function drawNight(ctx: Ctx, width: number, height: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#16366f');
  sky.addColorStop(1, '#2d62a8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#dcebfb';
  ctx.beginPath();
  ctx.ellipse(width / 2, height + 130, width * 0.85, 420, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawSnowball(ctx: Ctx, x: number, y: number, radius: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#6be5ff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/** Dotted flight path. */
function drawPath(ctx: Ctx, from: Point, via: Point, to: Point, color: string): void {
  ctx.save();
  ctx.setLineDash([4, 30]);
  ctx.lineCap = 'round';
  ctx.lineWidth = 16;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(...from);
  ctx.quadraticCurveTo(...via, ...to);
  ctx.stroke();
  ctx.restore();
}

function drawBeam(ctx: Ctx, from: Point, to: Point): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (const [width, color] of [
    [30, 'rgba(255, 224, 102, 0.4)'],
    [12, '#fff3b0'],
  ] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.quadraticCurveTo((from[0] + to[0]) / 2, Math.min(from[1], to[1]) - 50, ...to);
    ctx.stroke();
  }
  ctx.restore();
}
