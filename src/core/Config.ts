export type DifficultyId = 'snowflake' | 'pro';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  subtitle: string;
  goblinSpeedMultiplier: number;
  aimAssistRadius: number;
  sleighMagnetRadius: number;
  scoreMultiplier: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  snowflake: {
    id: 'snowflake',
    label: 'Schneeflocke',
    subtitle: 'Entspannt & magisch (ideal ab 8 J.)',
    goblinSpeedMultiplier: 0.78,
    aimAssistRadius: 0.65,
    sleighMagnetRadius: 1.5,
    scoreMultiplier: 1.0,
  },
  pro: {
    id: 'pro',
    label: 'Nordpol-Profi',
    subtitle: 'Flott & knackig (ideal ab 10 J.)',
    goblinSpeedMultiplier: 1.15,
    aimAssistRadius: 0.32,
    sleighMagnetRadius: 1.05,
    scoreMultiplier: 1.5,
  },
};

export const WORLD_CONFIG = {
  /** Radius of the playable snowy clearing in meters. */
  clearingRadius: 16,
  /** Outer radius of the surrounding pine forest ring. */
  forestOuterRadius: 34,
  /** Number of instanced snowy pine trees around the clearing. */
  treeCount: 95,
  /** Number of instanced falling snowflakes. */
  snowParticleCount: 650,
  /** Desktop preview standing eye height (~8–10 year old child height). */
  desktopEyeHeight: 1.42,
  /** Position of Santa's sleigh to the right-front of the player for easy throws. */
  sleighPosition: { x: 2.55, y: 0, z: -3.75 },
  /** Rotation (radians) turning the sleigh so its side profile & cargo bay open toward the player. */
  sleighRotationY: 0.58,
  /** Maximum frame delta (seconds) to keep physics stable across lag spikes. */
  maxDeltaSeconds: 0.05,
} as const;
