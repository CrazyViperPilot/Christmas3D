import { afterEach, describe, expect, it } from 'vitest';
import { AWARD_IDS } from '../src/core/types';
import { i18n, TEXT_MODULES } from '../src/i18n';
import { awardText } from '../src/i18n/awards';

type Texts = Record<string, string | ((...args: unknown[]) => string)>;

const modules = Object.entries(TEXT_MODULES) as unknown as [string, { de: Texts; pl: Texts }][];

afterEach(() => i18n.setLanguage('de'));

describe('Texte', () => {
  it.each(modules)('Modul %s hat in beiden Sprachen dieselben Schlüssel', (_name, { de, pl }) => {
    expect(Object.keys(pl).sort()).toEqual(Object.keys(de).sort());
  });

  it.each(modules)('Modul %s hat keine leeren Texte', (_name, { de, pl }) => {
    for (const [key, text] of [...Object.entries(de), ...Object.entries(pl)]) {
      const shown = typeof text === 'function' ? text('A', 'B', 'C') : text;
      expect(shown.trim(), key).not.toBe('');
    }
  });

  it('kein Schlüssel steht in zwei Modulen', () => {
    const keys = modules.flatMap(([, { de }]) => Object.keys(de));
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
    expect(Object.keys(i18n.t).sort()).toEqual([...keys].sort());
  });
});

describe('Medaillen', () => {
  it('zeigt nach Sprachwechsel keine deutsche Medaille', () => {
    i18n.setLanguage('pl');
    expect(awardText('boss-champion', 1).title).toBe('Bohaterka Bieguna');
  });

  it('hat für jede Medaille eigene Texte und nennt die Serie', () => {
    const titles = AWARD_IDS.map((id) => awardText(id, 7).title);
    expect(new Set(titles).size).toBe(AWARD_IDS.length);
    expect(awardText('combo-star', 7).description).toContain('7');
  });
});
