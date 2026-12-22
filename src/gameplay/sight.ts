import * as THREE from 'three';
import type { GoblinPath, PathSample } from './goblinPaths';
import type { PlayLayout } from './PlayLayout';

/** Something as high as a goblin that hides whoever is behind it. Upright cylinder, in meters. */
export interface SightBlocker {
  x: number;
  z: number;
  radius: number;
}

/** Seen from straight ahead, this far (radians) to the side everyone notices a goblin, on the PC too. */
const NOTICED_ANGLE = THREE.MathUtils.degToRad(35);
/** Half the width of a goblin of size 1. */
const GOBLIN_RADIUS = 0.25;
const SCAN_STEP = 0.05;
/** Longer than any way across the clearing. */
const SCAN_MAX = 120;

/** Can the player see a whole goblin standing at (x, z), if she looks there? */
export function isInTheOpen(x: number, z: number, layout: PlayLayout): boolean {
  const distance = Math.hypot(x, z);
  for (const blocker of layout.sightBlockers) {
    // How far along the line of sight the blocker stands, and how far beside it
    const along = (blocker.x * x + blocker.z * z) / distance;
    if (along <= 0 || along - blocker.radius >= distance) continue;
    const beside = Math.abs(blocker.x * z - blocker.z * x) / distance;
    // Towards the player the line of sight narrows, and so does the goblin's outline
    const outline = GOBLIN_RADIUS * layout.goblinScale * Math.min(1, along / distance);
    if (beside < blocker.radius + outline) return false;
  }
  return true;
}

/**
 * When a goblin on its way has to start waving so that the player sees it: at the end of its last
 * peek, or else in the last `seconds` that it spends almost straight ahead of her and in the open.
 * If it is never in the open for so long, at the end of the longest time it is.
 */
export function findTeaseAge(path: GoblinPath, layout: PlayLayout, seconds: number): number {
  if (path.runsOffAt !== undefined) return path.runsOffAt - seconds;

  const sample: PathSample = { position: new THREE.Vector3(), rotationY: 0, scale: 1 };
  let end = 0;
  let longest = 0;
  let since: number | null = null;
  for (let age = 0; age < SCAN_MAX && path.sample(age, sample); age += SCAN_STEP) {
    const { x, z } = sample.position;
    const isGood = Math.abs(Math.atan2(x, -z)) <= NOTICED_ANGLE && isInTheOpen(x, z, layout);
    since = isGood ? (since ?? age) : null;
    const open = since === null ? 0 : Math.min(seconds, age - since);
    if (open > 0 && open >= longest) {
      longest = open;
      end = age;
    }
  }
  return Math.max(0, end - seconds);
}
