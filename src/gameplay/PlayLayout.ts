import * as THREE from 'three';
import { WORLD_CONFIG } from '../core/Config';

/** Where goblins, boss and sleigh have room to play. Positions are in meters, the player stands at (0, 0, 0). */
export interface PlayLayout {
  /** Runners cross from -laneHalfWidth to +laneHalfWidth. */
  laneHalfWidth: number;
  laneNearZ: number;
  laneFarZ: number;
  /** Places where peekers hide. */
  hidingSpots: THREE.Vector3[];
  /** Peekers are gone once they are this far away from the player. */
  escapeRadius: number;
  goblinScale: number;
  /** Runners and sledders travel between these portals; if empty, they come from the edge of the lane. */
  portals: THREE.Vector3[];
  bossPosition: THREE.Vector3;
  bossScale: number;
  sleighPosition: THREE.Vector3;
  sleighScale: number;
}

/** The wide snowy clearing. */
export function createWinterLayout(hidingSpots: THREE.Vector3[]): PlayLayout {
  const { x, y, z } = WORLD_CONFIG.sleighPosition;
  return {
    laneHalfWidth: 10.2,
    laneNearZ: -5.2,
    laneFarZ: -10,
    hidingSpots,
    escapeRadius: 15.5,
    goblinScale: 1,
    portals: [],
    bossPosition: new THREE.Vector3(0, 0, -8.8),
    bossScale: 1,
    sleighPosition: new THREE.Vector3(x, y, z),
    sleighScale: 1,
  };
}
