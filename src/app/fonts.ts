import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/baloo-2/latin-ext-600.css';
import '@fontsource/baloo-2/latin-ext-700.css';
import '@fontsource/baloo-2/latin-ext-800.css';
import { UI_FONT } from '../ui/theme';

const MAX_WAIT_MS = 1500;

/**
 * Canvas text does not wait for fonts, so they must be there before the first panel is drawn.
 * On a very slow connection the game starts with the system font instead.
 */
export async function loadFonts(): Promise<void> {
  const fonts = [600, 700, 800].map((weight) => document.fonts.load(`${weight} 24px ${UI_FONT}`, 'aą'));
  const timeout = new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS));
  await Promise.race([Promise.allSettled(fonts), timeout]);
}
