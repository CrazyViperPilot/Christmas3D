import * as THREE from 'three';
import type { PlayLayout } from '../../gameplay/PlayLayout';

export interface PracticePlaces {
  target: THREE.Vector3;
  targetScale: number;
  /** Where the present lies in the snow. */
  gift: THREE.Vector3;
  /** Middle of the sign. */
  sign: THREE.Vector3;
}

/** Side by side from the left: sign, target with present, sleigh. Nothing hides anything else. */
export function practicePlaces(layout: PlayLayout): PracticePlaces {
  const target = new THREE.Vector3(layout.laneHalfWidth * 0.06, 0, layout.laneNearZ);
  return {
    target,
    targetScale: layout.goblinScale,
    gift: target.clone().multiplyScalar(0.75),
    sign: new THREE.Vector3(-1.25, 1.38, Math.max(-2.1, layout.laneNearZ)),
  };
}
