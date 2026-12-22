import type { DifficultyId } from '../core/Config';
import * as album from './modules/album';
import * as app from './modules/app';
import * as awards from './modules/awards';
import * as hud from './modules/hud';
import * as keyboard from './modules/keyboard';
import * as menu from './modules/menu';
import * as pause from './modules/pause';
import * as summary from './modules/summary';
import * as surprises from './modules/surprises';
import * as tutorial from './modules/tutorial';

export type Language = 'de' | 'pl';

const LANG_STORAGE_KEY = 'operation_nordpol_lang_v1';

/** All texts by module. Keys must be unique across modules, since `i18n.t` holds them side by side. */
export const TEXT_MODULES = {
  app,
  menu,
  keyboard,
  summary,
  hud,
  awards,
  tutorial,
  album,
  surprises,
  pause,
};

const DE = {
  ...app.de,
  ...menu.de,
  ...keyboard.de,
  ...summary.de,
  ...hud.de,
  ...awards.de,
  ...tutorial.de,
  ...album.de,
  ...surprises.de,
  ...pause.de,
};

export type Translations = typeof DE;

const PL: Translations = {
  ...app.pl,
  ...menu.pl,
  ...keyboard.pl,
  ...summary.pl,
  ...hud.pl,
  ...awards.pl,
  ...tutorial.pl,
  ...album.pl,
  ...surprises.pl,
  ...pause.pl,
};

export const DICTS: Record<Language, Translations> = { de: DE, pl: PL };

class I18nManager {
  private lang: Language;
  private readonly listeners = new Set<(lang: Language) => void>();

  constructor() {
    this.lang = this.loadInitialLanguage();
  }

  public get language(): Language {
    return this.lang;
  }

  public get t(): Translations {
    return DICTS[this.lang];
  }

  public getDifficultyShort(diff: DifficultyId): string {
    return diff === 'pro' ? this.t.diffProShort : this.t.diffSnowflakeShort;
  }

  public getDifficultyUpper(diff: DifficultyId): string {
    return diff === 'pro' ? this.t.diffProUpper : this.t.diffSnowflakeUpper;
  }

  public setLanguage(next: Language): void {
    if (this.lang === next) return;
    this.lang = next;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage restrictions
    }
    document.documentElement.lang = next;
    for (const cb of this.listeners) {
      cb(next);
    }
  }

  public toggleLanguage(): Language {
    const next: Language = this.lang === 'de' ? 'pl' : 'de';
    this.setLanguage(next);
    return next;
  }

  public onChange(cb: (lang: Language) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private loadInitialLanguage(): Language {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'de' || saved === 'pl') return saved;
    } catch {
      // Ignore storage errors
    }
    if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('pl')) {
      return 'pl';
    }
    return 'de';
  }
}

export const i18n = new I18nManager();
