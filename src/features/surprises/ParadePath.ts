import * as THREE from 'three';
import type { GoblinPath, PathSample } from '../../gameplay/goblinPaths';
import type { PlayLayout } from '../../gameplay/PlayLayout';

/**
 * Out of the middle igloo, slanting across the clearing and past the front of the wooden sign.
 * On the slant the goblins walk side by side as the player sees them, and neither sign
 * nor sleigh hides them from head to foot.
 */
const CLEARING_TRACK = [
  [0.4, -11.6],
  [2.3, -10.6],
  [3.3, -10.2],
  [3.3, -9.1],
  [1.6, -8.6],
  [-0.9, -4.7],
  [-1.2, -3.6],
  [-2, -2.8],
];
const CLEARING_PACE = 1.25;
const ROOM_PACE = 0.5;
/** Goblins grow out of a portal and shrink into it in this time. */
const PORTAL_SECONDS = 0.4;
/** Not 0, because the matrix has to stay invertible. */
const INSIDE_PORTAL_SCALE = 0.001;
/** Distance over which the heading is measured. */
const HEADING_STEP = 0.1;
/** 0 = looks where it goes, 1 = looks at the player. */
const FACE_PLAYER = 0.3;

/** One track for all goblins of a parade, walked at an even pace. */
export class ParadePath implements GoblinPath {
  private readonly track: THREE.CatmullRomCurve3;
  private readonly length: number;
  private readonly pace: number;
  private readonly scale: number;
  private readonly growSeconds: number;
  private readonly tmpAhead = new THREE.Vector3();

  /** @param speed speed factor of the difficulty */
  constructor(layout: PlayLayout, speed: number) {
    const inRoom = layout.portals.length > 0;
    this.track = new THREE.CatmullRomCurve3(inRoom ? roomTrack(layout) : clearingTrack());
    this.length = this.track.getLength();
    this.pace = (inRoom ? ROOM_PACE : CLEARING_PACE) * speed;
    this.scale = layout.goblinScale;
    this.growSeconds = inRoom ? PORTAL_SECONDS : 0;
  }

  /** Seconds between two goblins that keep `gap` meters apart. */
  public secondsFor(gap: number): number {
    return gap / this.pace;
  }

  public sample(age: number, out: PathSample): boolean {
    const walked = age * this.pace;
    if (walked >= this.length) return false;

    // Where the track ends, look back instead of ahead
    const from = Math.min(walked, this.length - HEADING_STEP);
    this.track.getPointAt(from / this.length, out.position);
    this.track.getPointAt((from + HEADING_STEP) / this.length, this.tmpAhead).sub(out.position);
    const heading = Math.atan2(this.tmpAhead.x, this.tmpAhead.z);
    this.track.getPointAt(walked / this.length, out.position);

    const turn = Math.atan2(-out.position.x, -out.position.z) - heading;
    out.rotationY = heading + Math.atan2(Math.sin(turn), Math.cos(turn)) * FACE_PLAYER;
    out.scale = this.scale * this.growth(Math.min(age, this.length / this.pace - age));
    return true;
  }

  private growth(time: number): number {
    if (this.growSeconds === 0) return 1;
    return Math.max(INSIDE_PORTAL_SCALE, THREE.MathUtils.smoothstep(time, 0, this.growSeconds));
  }
}

function clearingTrack(): THREE.Vector3[] {
  return CLEARING_TRACK.map(([x, z]) => new THREE.Vector3(x, 0, z));
}

/** In an arc from the first to the last portal, through the near side of the lane. */
function roomTrack({ portals, laneNearZ }: PlayLayout): THREE.Vector3[] {
  const from = portals[0];
  const to = portals[portals.length - 1];
  const near = (share: number): THREE.Vector3 => from.clone().lerp(to, share).setZ(laneNearZ);
  return [from.clone(), near(0.3), near(0.65), to.clone()];
}
