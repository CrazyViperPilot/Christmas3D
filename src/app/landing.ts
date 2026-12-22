import type { Engine } from '../core/Engine';
import type { EventBus } from '../core/EventBus';
import { i18n, type Language } from '../i18n';
import { MAX_PROFILES, type ProfileStore } from '../persistence/ProfileStore';
import type { Dom } from './dom';

export interface LandingActions {
  onEnterDesktop: () => void;
  onStartXR: (mode: 'vr' | 'ar') => void;
  onActivePlayerChanged: () => void;
  /** Sound may only start after a real click. */
  onFirstGesture: () => void;
}

/** The HTML page before the game: language, names and the ways into the game. */
export class Landing {
  private readonly dom: Dom;
  private readonly store: ProfileStore;
  private readonly bus: EventBus;
  private readonly actions: LandingActions;
  private vrSupported = false;
  private arSupported = false;
  private xrStartFailed = false;

  constructor(dom: Dom, store: ProfileStore, bus: EventBus, actions: LandingActions) {
    this.dom = dom;
    this.store = store;
    this.bus = bus;
    this.actions = actions;

    dom.btnLangDE.addEventListener('click', () => this.chooseLanguage('de'));
    dom.btnLangPL.addEventListener('click', () => this.chooseLanguage('pl'));
    dom.btnVR.addEventListener('click', () => actions.onStartXR('vr'));
    dom.btnAR.addEventListener('click', () => actions.onStartXR('ar'));
    dom.btnDesktop.addEventListener('click', () => actions.onEnterDesktop());
    dom.prepAddForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.addPlayer();
    });

    i18n.onChange(() => this.refresh());
    this.refresh();
  }

  public isOpen(): boolean {
    return !this.dom.overlay.classList.contains('hidden');
  }

  public show(): void {
    this.refresh();
    this.dom.overlay.classList.remove('hidden');
    this.dom.desktopHud.classList.add('hidden');
  }

  /** The bar with buttons and points is only for playing in the browser. */
  public hide(next: 'desktop' | 'xr'): void {
    this.dom.overlay.classList.add('hidden');
    this.dom.desktopHud.classList.toggle('hidden', next === 'xr');
  }

  public async detectHeadset(engine: Engine): Promise<void> {
    [this.vrSupported, this.arSupported] = await Promise.all([
      engine.checkVRSupport(),
      engine.checkARSupport(),
    ]);
    this.refresh();
  }

  /** Tells the child that the headset did not start; false takes the message away again. */
  public setXRStartFailed(failed: boolean): void {
    this.xrStartFailed = failed;
    this.refresh();
    // With many profiles or a low screen the message would be below the visible part.
    if (failed) this.dom.xrStatus.scrollIntoView({ block: 'center' });
  }

  public refresh(): void {
    const { dom } = this;
    const { t, language } = i18n;

    document.documentElement.lang = language;
    document.title = `${t.appTitle}: ${t.appSubtitle}`;
    dom.btnLangDE.classList.toggle('active', language === 'de');
    dom.btnLangPL.classList.toggle('active', language === 'pl');
    dom.landingBadge.textContent = t.landingBadge;
    dom.landingTitle.textContent = t.appTitle;
    dom.landingSubtitle.textContent = t.appSubtitle;
    dom.landingDesc.textContent = t.landingDescription;
    const full = this.store.getProfiles().length >= MAX_PROFILES;
    dom.prepNameInput.disabled = full;
    dom.prepNameInput.placeholder = full ? t.allPlacesTaken : t.nameInputPlaceholder;
    dom.btnPrepAdd.disabled = full;
    dom.btnPrepAdd.textContent = t.btnAddPlayer;
    this.renderProfiles();

    const { vrSupported, arSupported } = this;
    dom.btnVR.disabled = !vrSupported;
    dom.btnVR.textContent = vrSupported ? t.btnVRReady : t.btnVRUnavailable;
    dom.btnAR.disabled = !arSupported;
    dom.btnAR.textContent = arSupported ? t.btnARReady : t.btnARUnavailable;
    dom.btnHudVR.classList.toggle('hidden', !vrSupported);
    const hasHeadset = vrSupported || arSupported;
    // Named differently next to the VR buttons, so that nobody with a headset ends up here by mistake.
    dom.btnDesktop.textContent = hasHeadset ? t.btnDesktopNoHeadset : t.btnDesktopMenu;
    const status = hasHeadset ? t.xrStatusReady : t.xrStatusDesktop;
    dom.xrStatus.textContent = this.xrStartFailed ? t.xrStartFailed : status;
    dom.xrStatus.classList.toggle('status-warning', this.xrStartFailed);
  }

  private chooseLanguage(language: Language): void {
    this.actions.onFirstGesture();
    i18n.setLanguage(language);
    this.bus.emit('ui:click');
  }

  private addPlayer(): void {
    const name = this.dom.prepNameInput.value.trim();
    if (!name) return;
    this.store.createPlayer(name);
    this.dom.prepNameInput.value = '';
    this.refresh();
    this.actions.onActivePlayerChanged();
  }

  private renderProfiles(): void {
    const activeId = this.store.getActivePlayer().id;
    const chips = this.store.getProfiles().map((p) => {
      const chip = document.createElement('button');
      const isActive = p.id === activeId;
      chip.type = 'button';
      chip.className = `profile-chip${isActive ? ' active' : ''}`;
      chip.style.borderColor = isActive ? p.color : '';
      chip.textContent = `${p.icon} ${p.name}`;
      chip.addEventListener('click', () => {
        this.store.setActivePlayer(p.id);
        this.refresh();
        this.actions.onActivePlayerChanged();
      });
      return chip;
    });
    this.dom.prepProfiles.replaceChildren(...chips);
  }
}
