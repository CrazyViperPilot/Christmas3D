export { UI_FONT } from '../core/theme';

/** Colours that several panels share. */
export const COLORS = {
  white: '#ffffff',
  /** Dark text on bright buttons. */
  ink: '#071226',
  /** Quiet side information. */
  soft: '#b9d4ee',
  gold: '#ffd166',
  mint: '#6ef3d6',
  ice: '#8ae9ff',
  pink: '#ff8fab',
  /** Main action, such as "start round". */
  red: '#ff5964',
  redHover: '#ff7b54',
  /** Friendly second action, such as "save" or "hand on". */
  teal: '#2ec4b6',
  tealHover: '#3fe0d0',
  danger: '#ef476f',
} as const;
