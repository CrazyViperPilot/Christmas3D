import { DifficultyId } from './Config';

export type Language = 'de' | 'pl';

const LANG_STORAGE_KEY = 'operation_nordpol_lang_v1';

export interface Translations {
  // App & HTML landing
  appTitle: string;
  appTitleUpper: string;
  appSubtitle: string;
  landingBadge: string;
  landingDescription: string;
  nameInputPlaceholder: string;
  btnAddPlayer: string;
  btnVRReady: string;
  btnVRUnavailable: string;
  btnARReady: string;
  btnARUnavailable: string;
  btnDesktopMenu: string;
  btnHudVR: string;
  xrStatusReady: string;
  xrStatusDesktop: string;
  defaultPlayerPrefix: string;

  // Desktop HUD
  hudMainMenu: string;
  hudPassHeadset: string;
  hudRoundDone: string;
  hudPoints: string;
  hudSleigh: string;
  hudCombo: string;
  hudSoundOn: string;
  hudSoundOff: string;
  hudMenu3D: string;
  hudBossBtn: string;

  // Difficulties
  diffSnowflakeShort: string;
  diffSnowflakeFull: string;
  diffProShort: string;
  diffProFull: string;
  diffSnowflakeUpper: string;
  diffProUpper: string;

  // 3D Main Menu
  menuSubtitle: string;
  menuWhoPlays: string;
  menuNewPlayer: string;
  menuRename: string;
  menuDelete: string;
  menuDeleteConfirm: string;
  menuSettings: string;
  menuModeSolo: string;
  menuModeTeam: (saved: number, goal: number) => string;
  menuHandRight: string;
  menuHandLeft: string;
  menuSoundOn: string;
  menuSoundOff: string;
  menuTop5: (diffUpper: string) => string;
  menuNoRecords: string;
  menuStartFirstRound: string;
  menuTeamSleigh: (saved: number, goal: number) => string;
  menuTeamReset: string;
  menuStartButton: (icon: string, name: string) => string;
  menuLanguageButton: string;
  menuPlayerPoints: (pts: number) => string;

  // 3D VR Keyboard
  kbNewTitle: string;
  kbRenameTitle: (name: string) => string;
  kbSubtitle: string;
  kbPlaceholder: string;
  kbCancel: string;
  kbSpace: string;
  kbClear: string;
  kbSave: string;

  // 3D Round Summary
  summaryDoneTitle: string;
  summaryNewRecord: string;
  summaryPoints: string;
  summaryGifts: string;
  summaryAccuracy: string;
  summaryMaxCombo: string;
  summaryTeamFull: (saved: number, goal: number) => string;
  summaryTeamProgress: (saved: number, goal: number) => string;
  summaryLeaderboard: (diffUpper: string) => string;
  summaryPassHeadset: (icon: string, name: string) => string;
  summaryReplayShort: string;
  summaryReplayLong: string;
  summaryMainMenu: string;
  summaryMainMenuOrNew: string;

  // 3D Pass Headset
  passTitle: string;
  passSubtitle: string;
  passYourTurn: (name: string) => string;
  passTeamMeta: (diffLabel: string, saved: number, goal: number) => string;
  passSoloMeta: (diffLabel: string, best: number) => string;
  passConfirmBtn: (name: string) => string;
  passOtherPlayerBtn: string;

  // 3D North Pole Wooden Sign (DiegeticHUD)
  signTime: (timeStr: string) => string;
  signPoints: string;
  signInSleigh: string;
  signCombo: string;
  signReadyHint: string;
  signMenuHint: string;
  signStartHint: (name: string) => string;
  signPassHint: (name: string) => string;

  // Waves & Live Gameplay Hints
  wave1Label: string;
  wave2Label: string;
  wave3Label: string;
  hintWave1: string;
  hintWave2: string;
  hintWave3: string;
  hintGoblinHit: string;
  hintGoldGoblinHit: string;
  hintBossStage2: string;
  hintBossStage1: string;
  hintBossHit: (hp: number) => string;
  hintBossDefeated: string;
  hintGoldSaved: string;
  hintMegaSaved: string;
  hintGiftSaved: (count: number) => string;

  // Floating 3D Score Popups
  popupGold: string;
  popupHit: string;
  popupBossHat: string;
  popupBossBall: string;
  popupBoing: string;
  popupBossDefeated: (pts: number) => string;
  popupTurbo: string;
  popupMega: (pts: number) => string;
  popupCombo: (combo: number) => string;

  // End-of-Round Awards
  awardBossChampTitle: string;
  awardBossChampDesc: string;
  awardBossSlayerTitle: string;
  awardBossSlayerDesc: string;
  awardGoldFinderTitle: string;
  awardGoldFinderDesc: string;
  awardComboStarTitle: string;
  awardComboStarDesc: (maxCombo: number) => string;
  awardLassoQueenTitle: string;
  awardLassoQueenDesc: string;
  awardSnowballAceTitle: string;
  awardSnowballAceDesc: string;
  awardRescuerTitle: string;
  awardRescuerDesc: string;
}

const DE: Translations = {
  appTitle: 'Operation Nordpol',
  appTitleUpper: 'OPERATION NORDPOL',
  appSubtitle: 'Die frechen Eis-Kobolde',
  landingBadge: 'Für euch und eure Brille',
  landingDescription: 'Die Eis-Kobolde haben die Geschenke geklaut! Wer holt sie zurück?',
  nameInputPlaceholder: 'Neuer Name (z. B. Mia, Lena …)',
  btnAddPlayer: '+ Hinzufügen',
  btnVRReady: 'In VR starten (Winterlichtung)',
  btnVRUnavailable: 'VR nur auf Meta Quest 3 verfügbar',
  btnARReady: 'Im Wohnzimmer starten (Mixed Reality)',
  btnARUnavailable: 'Mixed Reality nur auf Meta Quest 3 verfügbar',
  btnDesktopMenu: 'Im Browser öffnen (3D-Menü)',
  btnHudVR: 'In VR starten',
  xrStatusReady:
    'Meta Quest 3 bereit! Wähle die verschneite Winterlichtung (VR) oder den Wohnzimmer-Modus (Mixed Reality).',
  xrStatusDesktop:
    'Tipp: Öffne diese Seite per HTTPS im Meta-Quest-Browser für VR & Mixed Reality – oder spiele direkt hier im Browser.',
  defaultPlayerPrefix: 'Spielerin',

  hudMainMenu: '3D-Hauptmenü',
  hudPassHeadset: 'Brille weitergeben',
  hudRoundDone: 'Runde geschafft! ✨',
  hudPoints: 'Punkte',
  hudSleigh: 'Schlitten',
  hudCombo: 'Kombo',
  hudSoundOn: '🔊 Ton',
  hudSoundOff: '🔇 Stumm',
  hudMenu3D: '3D-Menü',
  hudBossBtn: 'Boss-Finale (B)',

  diffSnowflakeShort: 'Schneeflocke',
  diffSnowflakeFull: '❄️ Schneeflocke – gemütlich',
  diffProShort: 'Nordpol-Profi',
  diffProFull: '⭐ Nordpol-Profi – flott',
  diffSnowflakeUpper: 'SCHNEEFLOCKE',
  diffProUpper: 'NORDPOL-PROFI',

  menuSubtitle: 'Wähle deinen Namen und rette die geklauten Geschenke!',
  menuWhoPlays: 'WER SPIELT JETZT?',
  menuNewPlayer: '+ Neu',
  menuRename: 'Umbenennen',
  menuDelete: 'Löschen',
  menuDeleteConfirm: 'Wirklich?',
  menuSettings: 'EINSTELLUNGEN',
  menuModeSolo: '🏆 Solo',
  menuModeTeam: (saved, goal) => `🛷 Team ${saved}/${goal}`,
  menuHandRight: '✋ Rechts',
  menuHandLeft: '🤚 Links',
  menuSoundOn: '🔊 Ton',
  menuSoundOff: '🔇 Aus',
  menuTop5: (diffUpper) => `🏆 TOP 5 • ${diffUpper}`,
  menuNoRecords: 'Noch keine Rekorde!',
  menuStartFirstRound: 'Starte die erste Runde!',
  menuTeamSleigh: (saved, goal) => `Schwestern-Schlitten: ${saved} / ${goal}`,
  menuTeamReset: 'Neu',
  menuStartButton: (icon, name) => `▶   RUNDE STARTEN als ${icon} ${name}!`,
  menuLanguageButton: '🇩🇪 DE / 🇵🇱 PL',
  menuPlayerPoints: (pts) => `${pts} Pkt`,

  kbNewTitle: 'Neue Spielerin anlegen',
  kbRenameTitle: (name) => `${name} umbenennen`,
  kbSubtitle: 'Tippe deinen Namen mit dem Laser ein!',
  kbPlaceholder: 'Name eingeben …',
  kbCancel: 'Abbrechen',
  kbSpace: 'Leertaste',
  kbClear: 'Leeren',
  kbSave: 'Speichern ✓',

  summaryDoneTitle: 'RUNDE GESCHAFFT!',
  summaryNewRecord: '★  NEUER PERSÖNLICHER REKORD!  ★',
  summaryPoints: 'PUNKTE',
  summaryGifts: 'GESCHENKE',
  summaryAccuracy: 'TREFFERQUOTE',
  summaryMaxCombo: 'MAX-KOMBO',
  summaryTeamFull: (saved, goal) => `🎉 TEAM-SCHLITTEN VOLL! (${saved}/${goal}) 🎉`,
  summaryTeamProgress: (saved, goal) => `🛷 Schwestern-Team-Schlitten: ${saved} / ${goal} Geschenke`,
  summaryLeaderboard: (diffUpper) => `🏆 BESTENLISTE • ${diffUpper}`,
  summaryPassHeadset: (icon, name) => `🥽 Brille weitergeben → ${icon} ${name}`,
  summaryReplayShort: '🔄 Nochmal',
  summaryReplayLong: '🔄 Nochmal spielen',
  summaryMainMenu: '🏠 Hauptmenü',
  summaryMainMenuOrNew: '🏠 Hauptmenü / Neuer Name',

  passTitle: '🥽  BRILLE WEITERGEBEN!',
  passSubtitle: 'Setz die Meta Quest 3 vorsichtig ab und gib sie weiter!',
  passYourTurn: (name) => `${name} ist dran!`,
  passTeamMeta: (diffLabel, saved, goal) => `${diffLabel}  •  Team-Schlitten: ${saved}/${goal} Geschenke`,
  passSoloMeta: (diffLabel, best) => `${diffLabel}  •  Rekord: ${best} Punkte`,
  passConfirmBtn: (name) => `▶   Ich bin ${name} – Los geht's!`,
  passOtherPlayerBtn: 'Andere Spielerin wählen',

  signTime: (timeStr) => `Zeit ${timeStr}`,
  signPoints: 'Punkte',
  signInSleigh: 'Im Schlitten',
  signCombo: 'Kombo',
  signReadyHint: 'Bereit für die Geschenk-Rettung!',
  signMenuHint: 'Wähle deinen Namen im 3D-Menü!',
  signStartHint: (name) => `Los geht's, ${name}! Hol die Geschenke!`,
  signPassHint: (name) => `Brille weitergeben an ${name}!`,

  wave1Label: 'Welle 1: Aufwärmen!',
  wave2Label: 'Welle 2: Backblech-Alarm!',
  wave3Label: 'FINALE: Riesen-Schneemann!',
  hintWave1: 'Triff Kobolde & wirf Geschenke in den Schlitten!',
  hintWave2: 'Achtung! Schnelle Backblech-Rodler & Gold-Geschenke!',
  hintWave3: 'FINALE! Zerlege den Riesen-Schneemann!',
  hintGoblinHit: 'Treffer! Zieh das Geschenk mit dem Sternen-Lasso heran!',
  hintGoldGoblinHit: 'Gold-Geschenk! Hol es mit dem Lasso für Glitzer-Turbo!',
  hintBossStage2: 'Haha! Sein Hut & Kopf sind weggeflogen!',
  hintBossStage1: 'Fast geschafft! Noch die letzte Riesenkugel!',
  hintBossHit: (hp) => `Volltreffer auf den Riesen-Schneemann! (${hp} übrig)`,
  hintBossDefeated: 'GESCHAFFT! Schnapp dir jetzt das Mega-Geschenk!',
  hintGoldSaved: 'GOLD-GESCHENK! Glitzer-Turbo ist aktiv!',
  hintMegaSaved: 'MEGA-GESCHENK GERETTET! Polarlicht-Feuerwerk!',
  hintGiftSaved: (count) => `Pling! Schon ${count} Geschenke im Schlitten!`,

  popupGold: 'GOLD!',
  popupHit: 'TREFFER!',
  popupBossHat: 'HUT WEG!',
  popupBossBall: 'KUGEL WEG!',
  popupBoing: 'BOING!',
  popupBossDefeated: (pts) => `BOSS BESIEGT! +${pts}`,
  popupTurbo: 'GLITZER-TURBO!',
  popupMega: (pts) => `MEGA +${pts}!`,
  popupCombo: (combo) => `x${combo} KOMBO!`,

  awardBossChampTitle: 'Nordpol-Heldin',
  awardBossChampDesc: 'Riesen-Schneemann besiegt & Mega-Geschenk gerettet!',
  awardBossSlayerTitle: 'Schneemann-Bezwingerin',
  awardBossSlayerDesc: 'Den Riesen-Schneemann in Schneeflocken zerlegt!',
  awardGoldFinderTitle: 'Gold-Spürnase',
  awardGoldFinderDesc: 'Besonders viele funkelnde Gold-Geschenke geschnappt!',
  awardComboStarTitle: 'Glitzer-Kombo-Star',
  awardComboStarDesc: (maxCombo) => `Wahnsinnige ${maxCombo}er-Trefferserie hingelegt!`,
  awardLassoQueenTitle: 'Lasso-Königin',
  awardLassoQueenDesc: 'Blitzschnell den Weihnachtsschlitten vollgeladen!',
  awardSnowballAceTitle: 'Schneeball-Ass',
  awardSnowballAceDesc: 'Zielsicher wie eine echte Nordpol-Meisterin!',
  awardRescuerTitle: 'Weihnachts-Retterin',
  awardRescuerDesc: 'Tapfer gegen die frechen Eis-Kobolde gekämpft!',
};

const PL: Translations = {
  appTitle: 'Operacja Biegun Północny',
  appTitleUpper: 'OPERACJA BIEGUN PÓŁNOCNY',
  appSubtitle: 'Psotne Lodowe Skrzaty',
  landingBadge: 'Dla was i waszych gogli',
  landingDescription: 'Lodowe skrzaty ukradły prezenty! Kto je odzyska?',
  nameInputPlaceholder: 'Nowe imię (np. Zosia, Lena …)',
  btnAddPlayer: '+ Dodaj',
  btnVRReady: 'Uruchom w VR (Zimowa polana)',
  btnVRUnavailable: 'VR dostępne tylko na Meta Quest 3',
  btnARReady: 'Uruchom w salonie (Mixed Reality)',
  btnARUnavailable: 'Mixed Reality tylko na Meta Quest 3',
  btnDesktopMenu: 'Otwórz w przeglądarce (Menu 3D)',
  btnHudVR: 'Uruchom w VR',
  xrStatusReady:
    'Meta Quest 3 gotowe! Wybierz zimową polanę (VR) albo tryb w salonie (Mixed Reality).',
  xrStatusDesktop:
    'Wskazówka: Otwórz tę stronę przez HTTPS w przeglądarce Meta Quest dla VR i Mixed Reality – albo zagraj tutaj.',
  defaultPlayerPrefix: 'Graczka',

  hudMainMenu: 'Menu główne 3D',
  hudPassHeadset: 'Przekaż gogle',
  hudRoundDone: 'Runda ukończona! ✨',
  hudPoints: 'Punkty',
  hudSleigh: 'Sanie',
  hudCombo: 'Kombo',
  hudSoundOn: '🔊 Dźwięk',
  hudSoundOff: '🔇 Cisza',
  hudMenu3D: 'Menu 3D',
  hudBossBtn: 'Finał z Bossem (B)',

  diffSnowflakeShort: 'Śnieżynka',
  diffSnowflakeFull: '❄️ Śnieżynka – spokojnie',
  diffProShort: 'Mistrz Bieguna',
  diffProFull: '⭐ Mistrz Bieguna – szybko',
  diffSnowflakeUpper: 'ŚNIEŻYNKA',
  diffProUpper: 'MISTRZ BIEGUNA',

  menuSubtitle: 'Wybierz swoje imię i uratuj skradzione prezenty!',
  menuWhoPlays: 'KTO TERAZ GRA?',
  menuNewPlayer: '+ Nowa',
  menuRename: 'Zmień imię',
  menuDelete: 'Usuń',
  menuDeleteConfirm: 'Na pewno?',
  menuSettings: 'USTAWIENIA',
  menuModeSolo: '🏆 Solo',
  menuModeTeam: (saved, goal) => `🛷 Drużyna ${saved}/${goal}`,
  menuHandRight: '✋ Prawa',
  menuHandLeft: '🤚 Lewa',
  menuSoundOn: '🔊 Dźwięk',
  menuSoundOff: '🔇 Cisza',
  menuTop5: (diffUpper) => `🏆 TOP 5 • ${diffUpper}`,
  menuNoRecords: 'Jeszcze brak rekordów!',
  menuStartFirstRound: 'Rozpocznij pierwszą rundę!',
  menuTeamSleigh: (saved, goal) => `Wspólne sanie sióstr: ${saved} / ${goal}`,
  menuTeamReset: 'Reset',
  menuStartButton: (icon, name) => `▶   ZACZNIJ RUNDĘ jako ${icon} ${name}!`,
  menuLanguageButton: '🇵🇱 PL / 🇩🇪 DE',
  menuPlayerPoints: (pts) => `${pts} pkt`,

  kbNewTitle: 'Nowa graczka',
  kbRenameTitle: (name) => `Zmień imię: ${name}`,
  kbSubtitle: 'Wpisz swoje imię za pomocą lasera!',
  kbPlaceholder: 'Wpisz imię …',
  kbCancel: 'Anuluj',
  kbSpace: 'Spacja',
  kbClear: 'Wyczyść',
  kbSave: 'Zapisz ✓',

  summaryDoneTitle: 'RUNDA UKOŃCZONA!',
  summaryNewRecord: '★  NOWY REKORD OSOBISTY!  ★',
  summaryPoints: 'PUNKTY',
  summaryGifts: 'PREZENTY',
  summaryAccuracy: 'CELNOŚĆ',
  summaryMaxCombo: 'MAKS. KOMBO',
  summaryTeamFull: (saved, goal) => `🎉 WSPÓLNE SANIE PEŁNE! (${saved}/${goal}) 🎉`,
  summaryTeamProgress: (saved, goal) => `🛷 Wspólne sanie sióstr: ${saved} / ${goal} prezentów`,
  summaryLeaderboard: (diffUpper) => `🏆 RANKING • ${diffUpper}`,
  summaryPassHeadset: (icon, name) => `🥽 Przekaż gogle → ${icon} ${name}`,
  summaryReplayShort: '🔄 Jeszcze raz',
  summaryReplayLong: '🔄 Zagraj jeszcze raz',
  summaryMainMenu: '🏠 Menu główne',
  summaryMainMenuOrNew: '🏠 Menu główne / Nowe imię',

  passTitle: '🥽  PRZEKAŻ GOGLE!',
  passSubtitle: 'Zdejmij ostrożnie Meta Quest 3 i podaj dalej!',
  passYourTurn: (name) => `Kolej na: ${name}!`,
  passTeamMeta: (diffLabel, saved, goal) => `${diffLabel}  •  Wspólne sanie: ${saved}/${goal} prezentów`,
  passSoloMeta: (diffLabel, best) => `${diffLabel}  •  Rekord: ${best} pkt`,
  passConfirmBtn: (name) => `▶   Jestem ${name} – Zaczynamy!`,
  passOtherPlayerBtn: 'Wybierz inną osobę',

  signTime: (timeStr) => `Czas ${timeStr}`,
  signPoints: 'Punkty',
  signInSleigh: 'W saniach',
  signCombo: 'Kombo',
  signReadyHint: 'Gotowa na ratunek prezentów!',
  signMenuHint: 'Wybierz swoje imię w menu 3D!',
  signStartHint: (name) => `Zaczynamy, ${name}! Uratuj prezenty!`,
  signPassHint: (name) => `Przekaż gogle: ${name}!`,

  wave1Label: 'Fala 1: Rozgrzewka!',
  wave2Label: 'Fala 2: Szybkie zjazdy!',
  wave3Label: 'FINAŁ: Wielki Bałwan!',
  hintWave1: 'Trafiaj skrzaty i wrzucaj prezenty do sań!',
  hintWave2: 'Uwaga! Szybkie skrzaty i Złote Prezenty!',
  hintWave3: 'FINAŁ! Rozbij Wielkiego Bałwana śnieżkami!',
  hintGoblinHit: 'Trafienie! Przyciągnij prezent Gwiezdnym Lassem!',
  hintGoldGoblinHit: 'Złoty prezent! Złap go lassem po Brokat-Turbo!',
  hintBossStage2: 'Haha! Kapelusz i głowa odleciały!',
  hintBossStage1: 'Już prawie! Została ostatnia wielka kula!',
  hintBossHit: (hp) => `Trafienie w Wielkiego Bałwana! (zostało: ${hp})`,
  hintBossDefeated: 'UDAŁO SIĘ! Złap teraz Mega-Prezent!',
  hintGoldSaved: 'ZŁOTY PREZENT! Brokatowe Turbo aktywne!',
  hintMegaSaved: 'MEGA-PREZENT URATOWANY! Pokaz zorzy polarnej!',
  hintGiftSaved: (count) => `Dzyń! Już ${count} prezentów w saniach!`,

  popupGold: 'ZŁOTO!',
  popupHit: 'TRAFIENIE!',
  popupBossHat: 'KAPELUSZ LECI!',
  popupBossBall: 'KULA LECI!',
  popupBoing: 'BĘC!',
  popupBossDefeated: (pts) => `BOSS POKONANY! +${pts}`,
  popupTurbo: 'BROKAT-TURBO!',
  popupMega: (pts) => `MEGA +${pts}!`,
  popupCombo: (combo) => `x${combo} KOMBO!`,

  awardBossChampTitle: 'Bohaterka Bieguna',
  awardBossChampDesc: 'Wielki Bałwan pokonany i Mega-Prezent uratowany!',
  awardBossSlayerTitle: 'Pogromczyni Bałwana',
  awardBossSlayerDesc: 'Wielki Bałwan rozbity na płatki śniegu!',
  awardGoldFinderTitle: 'Łowczyni Złota',
  awardGoldFinderDesc: 'Zebrano mnóstwo błyszczących złotych prezentów!',
  awardComboStarTitle: 'Gwiazda Kombo',
  awardComboStarDesc: (maxCombo) => `Niesamowita seria ${maxCombo} trafień z rzędu!`,
  awardLassoQueenTitle: 'Królowa Lassa',
  awardLassoQueenDesc: 'Błyskawicznie załadowane sanie Mikołaja!',
  awardSnowballAceTitle: 'Mistrzyni Śnieżek',
  awardSnowballAceDesc: 'Celność jak u prawdziwej mistrzyni Bieguna!',
  awardRescuerTitle: 'Ratowniczka Świąt',
  awardRescuerDesc: 'Dzielna walka z psotnymi lodowymi skrzatami!',
};

const DICTS: Record<Language, Translations> = { de: DE, pl: PL };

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
