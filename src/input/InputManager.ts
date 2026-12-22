import * as THREE from 'three';
import { Engine } from '../core/Engine';
import { EventBus } from '../core/EventBus';
import { DesktopControls } from './DesktopControls';
import { Handedness, XRControllers } from './XRControllers';

export interface FireEvent {
  origin: THREE.Vector3;
  direction: THREE.Vector3;
}

/**
 * Unified input layer bridging Meta Quest 3 WebXR controllers and
 * Desktop mouse/keyboard preview controls.
 */
export class InputManager {
  public readonly xr: XRControllers;
  public readonly desktop: DesktopControls;

  private readonly engine: Engine;
  private readonly bus: EventBus;
  private handedness: Handedness = 'right';

  private readonly fireListeners = new Set<(e: FireEvent) => void>();
  private readonly lassoStartListeners = new Set<() => void>();
  private readonly lassoEndListeners = new Set<() => void>();
  private readonly lassoCancelListeners = new Set<() => void>();

  private toolsLocked = false;
  /** A lasso press reached the game and its release is still to come. */
  private lassoEngaged = false;
  private lassoReleasedWhileLocked = false;

  private launcherObject: THREE.Object3D | null = null;
  private lassoObject: THREE.Object3D | null = null;
  private uiClickInterceptor: ((ray: FireEvent) => boolean) | null = null;

  constructor(engine: Engine, bus: EventBus) {
    this.engine = engine;
    this.bus = bus;

    const callbacks = {
      onFireLauncher: (origin: THREE.Vector3, direction: THREE.Vector3) => {
        if (this.uiClickInterceptor) {
          const uiRay = this.getUIRay();
          if (this.uiClickInterceptor(uiRay)) {
            this.pulseLauncherHaptic(0.22, 28);
            return;
          }
        }
        if (this.toolsLocked) return;
        for (const cb of this.fireListeners) cb({ origin, direction });
      },
      onLassoStart: () => {
        if (this.uiClickInterceptor && this.engine.isInXR()) {
          const lassoRay = this.getLassoPose();
          if (this.uiClickInterceptor(lassoRay)) {
            this.pulseLassoHaptic(0.22, 28);
            return true;
          }
        }
        if (this.toolsLocked) return true;
        this.lassoEngaged = true;
        for (const cb of this.lassoStartListeners) cb();
        return false;
      },
      onLassoEnd: () => {
        if (!this.lassoEngaged) return;
        this.lassoEngaged = false;
        if (this.toolsLocked) {
          this.lassoReleasedWhileLocked = true;
          return;
        }
        for (const cb of this.lassoEndListeners) cb();
      },
      onRolesChanged: () => this.reattachHandTools(),
    };

    this.xr = new XRControllers(engine.renderer, engine.playerRig, callbacks);
    this.desktop = new DesktopControls(engine.canvas, engine.camera, callbacks);

    // Re-parent 3D hand tools cleanly when entering or exiting VR
    this.bus.on('xr:session-start', () => {
      this.desktop.setEnabled(false);
      this.reattachHandTools();
    });
    this.bus.on('xr:session-end', () => {
      this.reattachHandTools();
    });
  }

  public onFire(cb: (e: FireEvent) => void): () => void {
    this.fireListeners.add(cb);
    return () => this.fireListeners.delete(cb);
  }

  public onLassoStart(cb: () => void): () => void {
    this.lassoStartListeners.add(cb);
    return () => this.lassoStartListeners.delete(cb);
  }

  public onLassoEnd(cb: () => void): () => void {
    this.lassoEndListeners.add(cb);
    return () => this.lassoEndListeners.delete(cb);
  }

  /** The lasso was let go while the tools were locked: put the present down, do not throw it. */
  public onLassoCancel(cb: () => void): () => void {
    this.lassoCancelListeners.add(cb);
    return () => this.lassoCancelListeners.delete(cb);
  }

  /** While locked, neither shots nor the lasso reach the game; panels can still be clicked. */
  public setToolsLocked(locked: boolean): void {
    this.toolsLocked = locked;
    if (locked || !this.lassoReleasedWhileLocked) return;
    this.lassoReleasedWhileLocked = false;
    for (const cb of this.lassoCancelListeners) cb();
  }

  public attachLauncherTool(obj: THREE.Object3D): void {
    this.launcherObject = obj;
    this.reattachHandTools();
  }

  public attachLassoTool(obj: THREE.Object3D): void {
    this.lassoObject = obj;
    this.reattachHandTools();
  }

  public setDesktopEnabled(enabled: boolean): void {
    this.desktop.setEnabled(enabled && !this.engine.isInXR());
    if (!this.engine.isInXR()) {
      if (this.launcherObject) this.launcherObject.visible = enabled;
      if (this.lassoObject) this.lassoObject.visible = enabled;
    }
  }

  /** While a name is typed on the real keyboard, its keys must not steer the game. */
  public setTextEntryActive(active: boolean): void {
    this.desktop.setTextEntryActive(active);
  }

  public isInXR(): boolean {
    return this.engine.isInXR();
  }

  public getHandedness(): Handedness {
    return this.handedness;
  }

  public toggleHandedness(): Handedness {
    const next: Handedness = this.handedness === 'right' ? 'left' : 'right';
    this.setHandedness(next);
    return next;
  }

  public setHandedness(handedness: Handedness): void {
    this.handedness = handedness;
    this.xr.setHandedness(handedness);
    this.desktop.setHandedness(handedness);
    this.bus.emit('input:handedness-changed', { handedness });
  }

  public isLauncherTriggerHeld(): boolean {
    return this.engine.isInXR()
      ? this.xr.isTriggerHeld('launcher')
      : this.desktop.isTriggerHeld();
  }

  public getLauncherPose(): FireEvent {
    if (this.engine.isInXR()) {
      const xrPose = this.xr.getPoseForRole('launcher');
      if (xrPose) return xrPose;
    }
    return this.desktop.getLauncherPose();
  }

  public setUIClickInterceptor(handler: ((ray: FireEvent) => boolean) | null): void {
    this.uiClickInterceptor = handler;
  }

  public getUIRay(): FireEvent {
    if (this.engine.isInXR()) {
      const xrPose = this.xr.getPoseForRole('launcher') ?? this.xr.getPoseForRole('lasso');
      if (xrPose) return xrPose;
    }
    return this.desktop.getPointerRay();
  }

  public getLassoPose(): FireEvent {
    if (this.engine.isInXR()) {
      const xrPose = this.xr.getPoseForRole('lasso');
      if (xrPose) return xrPose;
    }
    return this.desktop.getLassoPose();
  }

  public pulseLauncherHaptic(intensity = 0.45, durationMs = 55): void {
    if (this.engine.isInXR()) {
      this.xr.pulseHaptic('launcher', intensity, durationMs);
    }
  }

  public pulseLassoHaptic(intensity = 0.35, durationMs = 45): void {
    if (this.engine.isInXR()) {
      this.xr.pulseHaptic('lasso', intensity, durationMs);
    }
  }

  public update(dt: number, elapsed: number): void {
    if (!this.engine.isInXR()) {
      this.desktop.update(dt, elapsed);
    }
  }

  private reattachHandTools(): void {
    const inXR = this.engine.isInXR();

    if (this.launcherObject) {
      const parent = inXR
        ? this.xr.getControllerForRole('launcher') ?? this.desktop.launcherAnchor
        : this.desktop.launcherAnchor;
      parent.add(this.launcherObject);
      this.launcherObject.position.set(0, 0, 0);
      this.launcherObject.rotation.set(0, 0, 0);
      if (inXR) {
        this.launcherObject.visible = true;
      }
    }

    if (this.lassoObject) {
      const parent = inXR
        ? this.xr.getControllerForRole('lasso') ?? this.desktop.lassoAnchor
        : this.desktop.lassoAnchor;
      parent.add(this.lassoObject);
      this.lassoObject.position.set(0, 0, 0);
      this.lassoObject.rotation.set(0, 0, 0);
      if (inXR) {
        this.lassoObject.visible = true;
      }
    }
  }
}
