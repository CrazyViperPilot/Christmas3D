function byId<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`Element #${id} fehlt in index.html`);
  return element;
}

/** Looks up every element of index.html the game works with; throws if one is missing. */
export function getDom() {
  return {
    canvas: byId('scene-canvas', HTMLCanvasElement),
    crosshair: byId('crosshair', HTMLDivElement),

    overlay: byId('overlay', HTMLDivElement),
    btnLangDE: byId('btn-lang-de', HTMLButtonElement),
    btnLangPL: byId('btn-lang-pl', HTMLButtonElement),
    landingBadge: byId('landing-badge', HTMLDivElement),
    landingTitle: byId('landing-title', HTMLHeadingElement),
    landingSubtitle: byId('landing-subtitle', HTMLParagraphElement),
    landingDesc: byId('landing-desc', HTMLParagraphElement),
    prepProfiles: byId('prep-profiles', HTMLDivElement),
    prepAddForm: byId('prep-add-form', HTMLFormElement),
    prepNameInput: byId('prep-name-input', HTMLInputElement),
    btnPrepAdd: byId('btn-prep-add', HTMLButtonElement),
    btnVR: byId('btn-vr', HTMLButtonElement),
    btnAR: byId('btn-ar', HTMLButtonElement),
    btnDesktop: byId('btn-desktop', HTMLButtonElement),
    xrStatus: byId('xr-status', HTMLParagraphElement),

    desktopHud: byId('desktop-hud', HTMLDivElement),
    hudPlayer: byId('hud-player', HTMLDivElement),
    hudPhase: byId('hud-phase', HTMLDivElement),
    hudHits: byId('hud-hits', HTMLDivElement),
    hudNotice: byId('hud-notice', HTMLParagraphElement),
    btnLangHud: byId('btn-lang-hud', HTMLButtonElement),
    btnMute: byId('btn-mute', HTMLButtonElement),
    btnMenu3D: byId('btn-menu-3d', HTMLButtonElement),
    btnBoss: byId('btn-boss', HTMLButtonElement),
    btnHudVR: byId('btn-hud-vr', HTMLButtonElement),
  };
}

export type Dom = ReturnType<typeof getDom>;
