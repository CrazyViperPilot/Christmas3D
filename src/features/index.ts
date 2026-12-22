import { album } from './album';
import type { Feature } from './Feature';
import { pause } from './pause';
import { surprises } from './surprises';
import { tutorial } from './tutorial';

/** Initialised in this order. */
export const features: readonly Feature[] = [tutorial, album, surprises, pause];
