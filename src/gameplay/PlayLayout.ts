import * as THREE from 'three';
import { WORLD_CONFIG } from '../core/Config';

/** A rectangle on the floor. */
export interface FloorArea {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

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
  /** Dropped gifts come to rest in here; null = wherever they fall. */
  giftArea: FloorArea | null;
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
    giftArea: null,
  };
}

/** A real living room: everything happens on 3 x 3 m of free floor, between three portals. */
export function createRoomLayout(): PlayLayout {
  const portals = [
    new THREE.Vector3(-1.6, 0, -2.4),
    new THREE.Vector3(0, 0, -3),
    new THREE.Vector3(1.6, 0, -2.4),
  ];
  return {
    laneHalfWidth: 1.8,
    laneNearZ: -1.8,
    laneFarZ: -3,
    hidingSpots: portals,
    escapeRadius: 3.6,
    goblinScale: 0.6,
    portals,
    bossPosition: new THREE.Vector3(0, 0, -3),
    bossScale: 0.4,
    sleighPosition: new THREE.Vector3(1.3, 0, -1.2),
    sleighScale: 0.45,
    // In front of the child, but neither at its feet nor below the sleigh
    giftArea: { minX: -1.5, maxX: 0.5, minZ: -2.1, maxZ: -1.1 },
  };
}
