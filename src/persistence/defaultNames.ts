import { DICTS } from '../i18n';
import { defaultPlayerName } from './saveFormat';

const PREFIXES = Object.values(DICTS).map((t) => t.defaultPlayerPrefix);
const DEFAULT_NAME = new RegExp(`^(?:${PREFIXES.join('|')}) ([1-9]\\d*)$`);

/** "Spielerin 2" becomes "Graczka 2" and back; names a child has chosen stay as they are, "Spielerin 007" too. */
export function localizeDefaultName(name: string): string {
  const match = DEFAULT_NAME.exec(name);
  return match ? defaultPlayerName(Number(match[1]) - 1) : name;
}
