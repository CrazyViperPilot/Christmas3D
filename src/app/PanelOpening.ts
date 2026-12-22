import * as THREE from 'three';
import type { Engine } from '../core/Engine';
import type { VRPanel } from '../ui/VRPanel';

/** Longer than a shot already on its way in the finger, too short to feel like waiting. */
const CLICK_GUARD_SECONDS = 0.5;
/** Time for the headset to sit on the head again before the panel looks for the eyes. */
const SETTLE_SECONDS = 0.5;

/**
 * Looks after the panel that has just opened: it stands at eye height, and shots that
 * were meant for goblins do not press its buttons.
 */
export class PanelOpening {
  private readonly engine: Engine;
  /** Height in the browser, where the eyes are always at the same place. */
  private readonly browserHeights = new Map<VRPanel, number>();
  private current: VRPanel | null = null;
  private guardSeconds = 0;
  private alignPending = false;
  private settleSeconds = 0;
  private readonly eyes = new THREE.Vector3();

  constructor(engine: Engine) {
    this.engine = engine;
    engine.addUpdatable((dt) => this.update(dt), 'always');
    engine.bus.on('xr:session-start', () => {
      const session = engine.renderer.xr.getSession();
      session?.addEventListener('visibilitychange', () => {
        if (session.visibilityState === 'visible') this.handleHeadsetBack();
      });
    });
  }

  /** From now on this panel follows the eye height. Others keep the place they were given. */
  public followEyes(panel: VRPanel): void {
    this.browserHeights.set(panel, panel.group.position.y);
  }

  /** True while clicks have to be ignored. */
  public isGuarded(): boolean {
    return this.guardSeconds > 0;
  }

  public opened(panel: VRPanel, guarded: boolean): void {
    this.current = panel;
    this.guardSeconds = guarded ? CLICK_GUARD_SECONDS : 0;
    this.settleSeconds = 0;
    this.alignPending = true;
    this.align();
  }

  private update(dt: number): void {
    if (this.guardSeconds > 0) this.guardSeconds -= dt;
    if (!this.alignPending) return;
    this.settleSeconds -= dt;
    if (this.settleSeconds <= 0) this.align();
  }

  /** It may have been lying on a table, or a sister of another height wears it now. */
  private handleHeadsetBack(): void {
    if (!this.current?.isVisible()) return;
    this.guardSeconds = CLICK_GUARD_SECONDS;
    this.settleSeconds = SETTLE_SECONDS;
    this.alignPending = true;
  }

  private align(): void {
    const panel = this.current;
    const browserHeight = panel ? this.browserHeights.get(panel) : undefined;
    if (!panel || browserHeight === undefined) {
      this.alignPending = false;
    } else if (!this.engine.isInXR()) {
      panel.group.position.y = browserHeight;
      this.alignPending = false;
    } else if (this.engine.camera.position.y > 0) {
      // Until the first frame of a session is drawn, the camera lies on the floor.
      panel.alignToEyeHeight(this.engine.camera.getWorldPosition(this.eyes).y);
      this.alignPending = false;
    }
  }
}
