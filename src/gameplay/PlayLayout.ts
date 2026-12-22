import * as THREE from 'three';
import { WORLD_CONFIG } from '../core/Config';
import type { SightBlocker } from './sight';

/** A rectangle on the floor. */
export interface FloorArea {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Where fireworks burst. */
export interface FireworkZone {
  min: THREE.Vector3;
  max: THREE.Vector3;
  /** Share of the usual spark speed. */
  strength: number;
  /** Bursts going off together. */
  bursts: number;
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
  /** Size of goblins, and with them of their gifts, of sparks and of score popups. */
  goblinScale: number;
  /** Runners and sledders travel between these portals; if empty, they come from the edge of the lane. */
  portals: THREE.Vector3[];
  bossPosition: THREE.Vector3;
  bossScale: number;
  sleighPosition: THREE.Vector3;
  sleighScale: number;
  /** What hides goblins from the player. */
  sightBlockers: SightBlocker[];
  /** Dropped gifts come to rest in here; null = wherever they fall. */
  giftArea: FloorArea | null;
  fireworks: FireworkZone;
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
    sightBlockers: [
      // Sleigh, wooden sign, big Christmas tree and what peekers hide behind
      { x, z, radius: 1.15 },
      { x: -2.15, z: -3.7, radius: 0.6 },
      { x: -3.6, z: -8, radius: 1.85 },
      ...hidingSpots.map((spot) => ({ x: spot.x, z: spot.z, radius: 0.65 })),
    ],
    giftArea: null,
    fireworks: {
      min: new THREE.Vector3(-7, 6.5, -17),
      max: new THREE.Vector3(7, 11, -11),
      strength: 1,
      bursts: 1,
    },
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
    // The portals are where nothing hides them
    sightBlockers: [],
    // In front of the child, but not at its feet, below the sleigh or in the snow of a portal
    giftArea: { minX: -1.05, maxX: 0.5, minZ: -1.55, maxZ: -0.95 },
    // Below the ceiling and behind the result panel, so sparks neither hide it nor reach the eyes
    fireworks: {
      min: new THREE.Vector3(-0.9, 2.1, -2.6),
      max: new THREE.Vector3(0.9, 2.45, -2.3),
      strength: 0.8,
      bursts: 2,
    },
  };
}

/** The same layout, but nobody walks through the portal in which the boss stands. */
export function withoutBossPortal(layout: PlayLayout): PlayLayout {
  if (layout.portals.length === 0) return layout;
  const isFree = (spot: THREE.Vector3): boolean => spot.distanceTo(layout.bossPosition) > 1;
  return {
    ...layout,
    portals: layout.portals.filter(isFree),
    hidingSpots: layout.hidingSpots.filter(isFree),
  };
}
