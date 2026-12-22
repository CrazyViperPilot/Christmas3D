import { i18n } from '../i18n';
import type { Dom } from './dom';
import type { GameContext } from './GameContext';

const TURBO_SECONDS = 6.5;

/** Buttons and keys of the browser view. In the headset everything runs through the 3D panels. */
export function connectShortcuts(ctx: GameContext, dom: Dom): void {
  const { bus, audio, engine, screens, stateMachine, launcher } = ctx;
  const landingOpen = (): boolean => !dom.overlay.classList.contains('hidden');
  const inRound = (): boolean => stateMachine.state === 'PLAYING' || stateMachine.state === 'BOSS';

  dom.btnLangHud.addEventListener('click', () => {
    audio.unlockFromGesture();
    i18n.toggleLanguage();
    bus.emit('ui:click');
  });
  dom.btnMute.addEventListener('click', () => screens.toggleMute());
  dom.btnMenu3D.addEventListener('click', () => {
    bus.emit('ui:click');
    screens.openMainMenu();
  });
  dom.btnBoss.addEventListener('click', () => screens.skipToBoss());
  dom.btnHudVR.addEventListener('click', () => void screens.startXR('vr'));

  const goBack = (): void => {
    if (landingOpen()) screens.enterDesktop();
    else if (stateMachine.state === 'TUTORIAL') screens.openMainMenu();
    else screens.showLanding();
  };

  window.addEventListener('keydown', (e) => {
    // The 3D keyboard marks the keys it has used, including the ESC that closed it.
    if (e.defaultPrevented || engine.isInXR() || screens.keyboard.panel.isVisible()) return;
    // During a round ESC belongs to the pause.
    if (e.code === 'Escape' && !inRound()) goBack();
    else if (e.code === 'KeyM' && !landingOpen()) screens.toggleMute();
    // For trying things out while developing; children would skip most of the round by accident.
    else if (!import.meta.env.DEV) return;
    else if (e.code === 'KeyB' && inRound()) screens.skipToBoss();
    else if (e.code === 'KeyT' && inRound()) launcher.activateTurbo(TURBO_SECONDS);
  });
}
