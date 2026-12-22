import * as THREE from 'three';
import type { PlayLayout } from './PlayLayout';
import { isInTheOpen } from './sight';

/**
 * - runner:  waddles across the play area
 * - sledder: zips across in slalom curves
 * - peeker:  pops out from behind a hiding spot three times, then runs away
 */
export type GoblinKind = 'runner' | 'sledder' | 'peeker';

export interface PathSample {
  position: THREE.Vector3;
  rotationY: number;
  scale: number;
}

export interface GoblinPath {
  /** Writes place, heading and size at `age` seconds into `out`; returns false once the path has ended. */
  sample(age: number, out: PathSample): boolean;
  /** Age at which the goblin has shown itself for the last time and only runs away. */
  readonly runsOffAt?: number;
}

/** Curves are tuned for lanes of this depth (winter clearing) and shrink with the layout. */
const TUNED_LANE_DEPTH = 4.8;
/** Sledders start a bit further out than runners. */
const SLEDDER_WIDTH_FACTOR = 11.4 / 10.2;

const PEEK_COUNT = 3;
const PEEK_SECONDS = 3.2;
const HIDE_SECONDS = 1.05;

/** Goblins grow out of a portal and shrink back into it in this time. */
const PORTAL_GROW_SECONDS = 0.4;
/** Size of a goblin inside a portal; not 0, because its matrix has to stay invertible. */
const INSIDE_PORTAL_SCALE = 0.001;
/** Meters per second between portals: as calm to follow as the far goblins on the winter clearing. */
const PORTAL_PACE = { runner: 0.45, sledder: 0.7 };
/** Even between neighboring portals there is time to aim: over 3 s at full size plus growing and shrinking. */
const PORTAL_MIN_SECONDS = 3.2 + 2 * PORTAL_GROW_SECONDS;

/**
 * @param speed goblin speed multiplier of the difficulty
 * @param random returns numbers from 0 to below 1, like Math.random
 */
export function createPath(
  kind: GoblinKind,
  layout: PlayLayout,
  speed: number,
  random: () => number
): GoblinPath {
  if (kind === 'peeker') return new PeekerPath(layout, speed, random);
  return createCrossing(kind, layout, speed, random);
}

function createCrossing(
  kind: 'runner' | 'sledder',
  layout: PlayLayout,
  speed: number,
  random: () => number
): CrossingPath {
  const depth = layout.laneNearZ - layout.laneFarZ;
  const stretch = depth / TUNED_LANE_DEPTH;
  const fromPortals = layout.portals.length > 0;
  const dir = random() < 0.5 ? 1 : -1;
  const start = new THREE.Vector3();
  const end = new THREE.Vector3();

  if (kind === 'runner') {
    start.set(-dir * layout.laneHalfWidth, 0, layout.laneNearZ - random() * depth);
    end.set(dir * layout.laneHalfWidth, 0, layout.laneNearZ - random() * depth);
  } else {
    const width = layout.laneHalfWidth * SLEDDER_WIDTH_FACTOR;
    const z = layout.laneNearZ - (0.6 + random() * 4.2) * stretch;
    start.set(-dir * width, 0, z);
    end.set(dir * width, 0, z + (random() - 0.5) * 2 * stretch);
  }
  if (fromPortals) pickPortals(layout.portals, random, start, end);
  const portalSeconds = Math.max(PORTAL_MIN_SECONDS, start.distanceTo(end) / (PORTAL_PACE[kind] * speed));
  const growSeconds = fromPortals ? PORTAL_GROW_SECONDS : 0;

  if (kind === 'runner') {
    return new CrossingPath({
      start,
      end,
      curveWidth: (1.4 + random() * 1.4) * stretch,
      halfWaves: 1,
      seconds: fromPortals ? portalSeconds : (8.8 + random() * 2.4) / speed,
      facePlayer: 0.32,
      scale: layout.goblinScale,
      growSeconds,
    });
  }
  start.y = end.y = 0.05 * layout.goblinScale;
  return new CrossingPath({
    start,
    end,
    curveWidth: 1.1 * stretch,
    // Three lead out of one portal and into the other from the front, so that its snow never hides
    // the goblin; the odd half wave ends beside the lane.
    halfWaves: fromPortals ? 3 : 2.5,
    seconds: fromPortals ? portalSeconds : (5.8 + random() * 1.4) / speed,
    facePlayer: 0,
    scale: layout.goblinScale,
    growSeconds,
  });
}

function pickPortals(
  portals: THREE.Vector3[],
  random: () => number,
  start: THREE.Vector3,
  end: THREE.Vector3
): void {
  const from = Math.floor(random() * portals.length);
  const step = 1 + Math.floor(random() * (portals.length - 1));
  start.copy(portals[from]);
  end.copy(portals[(from + step) % portals.length]);
}

interface CrossingShape {
  start: THREE.Vector3;
  end: THREE.Vector3;
  /** Largest offset in z from the straight line. */
  curveWidth: number;
  /** Number of half sine waves along the way. */
  halfWaves: number;
  seconds: number;
  /** 0 = looks where it goes, 1 = looks at the player. */
  facePlayer: number;
  scale: number;
  /** Time to grow at the start and to shrink at the end; 0 = always full size. */
  growSeconds: number;
}

/** From start to end on a sine curve. */
class CrossingPath implements GoblinPath {
  constructor(private readonly shape: CrossingShape) {}

  public sample(age: number, out: PathSample): boolean {
    const { start, end, curveWidth, halfWaves, seconds, facePlayer, scale, growSeconds } =
      this.shape;
    const progress = age / seconds;
    if (progress >= 1) return false;

    const wave = halfWaves * Math.PI;
    out.position.lerpVectors(start, end, progress);
    out.position.z += Math.sin(progress * wave) * curveWidth;

    const moveX = end.x - start.x;
    const moveZ = end.z - start.z + Math.cos(progress * wave) * wave * curveWidth;
    const playerAngle = Math.atan2(-out.position.x, -out.position.z);
    out.rotationY = lerpAngle(Math.atan2(moveX, moveZ), playerAngle, facePlayer);
    out.scale = scale * grown(Math.min(age, seconds - age), growSeconds);
    return true;
  }
}

/** Peeks out left and right of a hiding spot, the last time where the player sees it best, then leaves. */
class PeekerPath implements GoblinPath {
  public readonly runsOffAt?: number;

  private readonly start = new THREE.Vector3();
  private readonly hidden = new THREE.Vector3();
  /** Where the goblin shows itself, one after the other. */
  private readonly peeks: THREE.Vector3[];
  private readonly toPlayer: THREE.Vector3;
  private readonly peekSeconds: number;
  private readonly hideSeconds: number;
  private readonly escapeSpeed: number;
  private readonly escapeRadius: number;
  private readonly scale: number;
  private readonly fromPortal: boolean;

  constructor(layout: PlayLayout, speed: number, random: () => number) {
    const { hidingSpots, goblinScale: scale } = layout;
    const spot =
      hidingSpots.length > 0
        ? hidingSpots[Math.floor(random() * hidingSpots.length)]
        : new THREE.Vector3((random() - 0.5) * 8, 0, -7.2);
    const side = random() < 0.5 ? 1 : -1;

    this.scale = scale;
    this.fromPortal = layout.portals.length > 0;
    this.peekSeconds = PEEK_SECONDS / speed;
    this.hideSeconds = HIDE_SECONDS / speed;
    this.escapeSpeed = 3.5 * speed;
    this.escapeRadius = layout.escapeRadius;
    this.toPlayer = new THREE.Vector3(-spot.x, 0, -spot.z).normalize();

    if (this.fromPortal) {
      // A portal hides the goblin by itself, so nothing has to happen behind it.
      this.start.copy(spot);
      this.hidden.copy(spot);
    } else {
      this.start.set(spot.x, 0, spot.z - 0.55 * scale);
      this.hidden.copy(spot).addScaledVector(this.toPlayer, -0.85 * scale);
    }

    // Sideways as seen by the player, so the goblin always clears its hiding spot
    const sideways = new THREE.Vector3(-this.toPlayer.z, 0, this.toPlayer.x);
    const forward = (this.fromPortal ? 0.9 : 0.25) * scale;
    const peekAt = (s: number): THREE.Vector3 =>
      spot
        .clone()
        .addScaledVector(sideways, s * 1.05 * scale)
        .addScaledVector(this.toPlayer, forward);
    this.peeks = [peekAt(side), peekAt(-side), peekAt(side)];
    if (isBetterSeen(this.peeks[1], this.peeks[0], layout)) this.peeks[2] = this.peeks[1];
    if (!this.fromPortal) {
      this.runsOffAt = PEEK_COUNT * this.peekSeconds + (PEEK_COUNT - 1) * this.hideSeconds;
    }
  }

  public sample(age: number, out: PathSample): boolean {
    const cycle = this.peekSeconds + this.hideSeconds;
    const round = Math.min(PEEK_COUNT - 1, Math.floor(age / cycle));
    const sincePeek = age - round * cycle;
    const sinceHide = sincePeek - this.peekSeconds;
    const peek = this.peeks[round];

    out.scale = this.scale * this.portalGrowth(sincePeek, sinceHide);
    // Looks at the player while showing itself and keeps that heading on the way back
    out.rotationY = Math.atan2(-peek.x, -peek.z);

    if (sinceHide < 0) {
      out.position.lerpVectors(round === 0 ? this.start : this.hidden, peek, easeOut(6.8 * sincePeek));
      out.rotationY = Math.atan2(-out.position.x, -out.position.z);
      return true;
    }
    if (round < PEEK_COUNT - 1) {
      out.position.lerpVectors(peek, this.hidden, easeOut(7.4 * sinceHide));
      return true;
    }
    if (this.fromPortal) {
      out.position.lerpVectors(peek, this.hidden, easeOut(7.4 * sinceHide));
      return sinceHide < PORTAL_GROW_SECONDS;
    }
    out.position.copy(peek).addScaledVector(this.toPlayer, -this.escapeSpeed * sinceHide);
    return out.position.length() <= this.escapeRadius;
  }

  /** Comes out of the portal for every peek and is gone in between. */
  private portalGrowth(sincePeek: number, sinceHide: number): number {
    if (!this.fromPortal) return 1;
    return sinceHide < 0
      ? grown(sincePeek, PORTAL_GROW_SECONDS)
      : grown(PORTAL_GROW_SECONDS - sinceHide, PORTAL_GROW_SECONDS);
  }
}

/** Out in the open is best, then closer to straight ahead. */
function isBetterSeen(a: THREE.Vector3, b: THREE.Vector3, layout: PlayLayout): boolean {
  const open = isInTheOpen(a.x, a.z, layout);
  if (open !== isInTheOpen(b.x, b.z, layout)) return open;
  return Math.abs(a.x / a.z) < Math.abs(b.x / b.z);
}

/** Share of the full size after `time` of `duration` seconds, with soft start and end. */
function grown(time: number, duration: number): number {
  if (duration <= 0) return 1;
  return Math.max(INSIDE_PORTAL_SCALE, THREE.MathUtils.smoothstep(time, 0, duration));
}

/** Quick start, soft arrival. */
function easeOut(t: number): number {
  return 1 - Math.exp(-t);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
