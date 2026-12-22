import * as THREE from 'three';

export type Handedness = 'right' | 'left';
export type ControllerRole = 'launcher' | 'lasso';

/** A on the right and X on the left controller (WebXR "xr-standard" mapping). */
const PAUSE_BUTTON_INDEX = 4;

/** The same colors as the hands in the pictures of the introduction. */
const MITTEN_COLORS: Record<ControllerRole, number> = { launcher: 0xe63946, lasso: 0x2f7fe0 };

interface HapticActuatorLike {
  pulse?: (value: number, duration: number) => Promise<boolean> | void;
}

type GamepadWithHaptics = {
  hapticActuators?: readonly HapticActuatorLike[];
};

interface TrackedController {
  index: number;
  raySpace: THREE.XRTargetRaySpace;
  gripSpace: THREE.XRGripSpace;
  inputSource: XRInputSource | null;
  handedness: Handedness | null;
  triggerHeld: boolean;
  squeezeHeld: boolean;
  /** The current press was used up, so its release means nothing to the lasso. */
  triggerConsumed: boolean;
  squeezeConsumed: boolean;
  pauseHeld: boolean;
  laserLine: THREE.Line;
  mittenGroup: THREE.Group;
  mittenMaterial: THREE.MeshStandardMaterial;
}

export interface XRControllerCallbacks {
  onFireLauncher: (origin: THREE.Vector3, direction: THREE.Vector3) => void;
  /** Returns true if the press was used up, for example by a panel; its release is not reported then. */
  onLassoStart: () => boolean;
  onLassoEnd: () => void;
  /** Controllers (dis)connected or the main hand changed: hand tools may belong elsewhere now. */
  onRolesChanged: () => void;
}

/**
 * Manages both Meta Quest 3 WebXR controllers:
 * - Handedness detection & one-click left/right tool swapping
 * - Cozy winter mitten visuals on the off-hand + aiming laser rays
 * - Safe haptic vibration pulses
 */
export class XRControllers {
  /** Called once per press of A or X, on either hand. */
  public onPauseButton: (() => void) | null = null;

  private readonly controllers: TrackedController[] = [];
  private readonly callbacks: XRControllerCallbacks;
  private handedness: Handedness = 'right';

  private readonly tmpOrigin = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpMatrix = new THREE.Matrix4();

  constructor(
    renderer: THREE.WebGLRenderer,
    playerRig: THREE.Group,
    callbacks: XRControllerCallbacks
  ) {
    this.callbacks = callbacks;

    for (let i = 0; i < 2; i++) {
      const raySpace = renderer.xr.getController(i);
      const gripSpace = renderer.xr.getControllerGrip(i);

      const laserLine = this.createLaserLine(i === 0 ? 0x6ef3d6 : 0xffd166);
      raySpace.add(laserLine);

      // The role decides about the color, see refreshHandLooks.
      const mittenMaterial = new THREE.MeshStandardMaterial({ roughness: 0.8 });
      const mittenGroup = this.createWinterMitten(mittenMaterial);
      gripSpace.add(mittenGroup);

      playerRig.add(raySpace);
      playerRig.add(gripSpace);

      const tracked: TrackedController = {
        index: i,
        raySpace,
        gripSpace,
        inputSource: null,
        handedness: null,
        triggerHeld: false,
        squeezeHeld: false,
        triggerConsumed: false,
        squeezeConsumed: false,
        pauseHeld: false,
        laserLine,
        mittenGroup,
        mittenMaterial,
      };

      raySpace.addEventListener('connected', (event) => {
        const source = (event as { data?: XRInputSource }).data ?? null;
        tracked.inputSource = source;
        const hand = source?.handedness;
        tracked.handedness = hand === 'left' || hand === 'right' ? hand : null;
        // A button already held while connecting is not a new press.
        tracked.pauseHeld = this.isPausePressed(tracked);
        this.handleRolesChanged();
      });

      raySpace.addEventListener('disconnected', () => {
        // No release event will follow, so let go of the lasso here.
        const isHeld =
          (tracked.triggerHeld && !tracked.triggerConsumed) ||
          (tracked.squeezeHeld && !tracked.squeezeConsumed);
        if (isHeld && this.getRoleForController(tracked) === 'lasso') {
          this.callbacks.onLassoEnd();
        }
        tracked.inputSource = null;
        tracked.handedness = null;
        tracked.triggerHeld = false;
        tracked.squeezeHeld = false;
        this.handleRolesChanged();
      });

      raySpace.addEventListener('selectstart', () => {
        tracked.triggerHeld = true;
        tracked.triggerConsumed = false;
        const role = this.getRoleForController(tracked);
        if (role === 'launcher') {
          const pose = this.getRayPose(tracked);
          this.callbacks.onFireLauncher(pose.origin, pose.direction);
        } else {
          tracked.triggerConsumed = this.callbacks.onLassoStart();
        }
      });

      raySpace.addEventListener('selectend', () => {
        tracked.triggerHeld = false;
        const role = this.getRoleForController(tracked);
        if (role === 'lasso' && !tracked.triggerConsumed) {
          this.callbacks.onLassoEnd();
        }
      });

      raySpace.addEventListener('squeezestart', () => {
        tracked.squeezeHeld = true;
        tracked.squeezeConsumed = false;
        if (this.getRoleForController(tracked) === 'lasso') {
          tracked.squeezeConsumed = this.callbacks.onLassoStart();
        }
      });

      raySpace.addEventListener('squeezeend', () => {
        tracked.squeezeHeld = false;
        if (this.getRoleForController(tracked) === 'lasso' && !tracked.squeezeConsumed) {
          this.callbacks.onLassoEnd();
        }
      });

      this.controllers.push(tracked);
    }

    this.refreshHandLooks();
  }

  public setHandedness(handedness: Handedness): void {
    this.handedness = handedness;
    this.handleRolesChanged();
  }

  public getHandedness(): Handedness {
    return this.handedness;
  }

  public getControllerForRole(role: ControllerRole): THREE.XRTargetRaySpace | null {
    const tracked = this.findTrackedByRole(role);
    return tracked ? tracked.raySpace : null;
  }

  public isTriggerHeld(role: ControllerRole): boolean {
    const tracked = this.findTrackedByRole(role);
    return tracked ? tracked.triggerHeld : false;
  }

  /** Null while no controller is connected for this role. */
  public getPoseForRole(role: ControllerRole): { origin: THREE.Vector3; direction: THREE.Vector3 } | null {
    const tracked = this.findTrackedByRole(role);
    if (!tracked?.inputSource) return null;
    return this.getRayPose(tracked);
  }

  /** WebXR has no event for A and X, so this has to run every frame, also while the game is paused. */
  public pollPauseButton(): void {
    for (const tracked of this.controllers) {
      const isPressed = this.isPausePressed(tracked);
      const isNewPress = isPressed && !tracked.pauseHeld;
      tracked.pauseHeld = isPressed;
      if (isNewPress) this.onPauseButton?.();
    }
  }

  public pulseHaptic(role: ControllerRole, intensity: number, durationMs: number): void {
    const tracked = this.findTrackedByRole(role);
    const gamepad = tracked?.inputSource?.gamepad as unknown as GamepadWithHaptics | undefined;
    const actuator = gamepad?.hapticActuators?.[0];
    if (actuator && typeof actuator.pulse === 'function') {
      try {
        void actuator.pulse(Math.min(1, Math.max(0, intensity)), durationMs);
      } catch {
        // Ignore browsers without haptic support
      }
    }
  }

  private isPausePressed(tracked: TrackedController): boolean {
    return tracked.inputSource?.gamepad?.buttons?.[PAUSE_BUTTON_INDEX]?.pressed ?? false;
  }

  private getRoleForController(tracked: TrackedController): ControllerRole {
    return this.getHand(tracked) === this.handedness ? 'launcher' : 'lasso';
  }

  /** A slot without a known hand gets the hand the other slot leaves free. */
  private getHand(tracked: TrackedController): Handedness {
    if (tracked.handedness) return tracked.handedness;
    const other = this.controllers[1 - tracked.index]?.handedness;
    if (other) return other === 'right' ? 'left' : 'right';
    return tracked.index === 0 ? 'right' : 'left';
  }

  private handleRolesChanged(): void {
    this.refreshHandLooks();
    this.callbacks.onRolesChanged();
  }

  private findTrackedByRole(role: ControllerRole): TrackedController | null {
    // Prefer a connected controller matching the requested role
    for (const c of this.controllers) {
      if (c.inputSource && this.getRoleForController(c) === role) {
        return c;
      }
    }
    // Fallback to controller slot if not yet connected
    for (const c of this.controllers) {
      if (this.getRoleForController(c) === role) {
        return c;
      }
    }
    return this.controllers[0] ?? null;
  }

  private getRayPose(tracked: TrackedController): { origin: THREE.Vector3; direction: THREE.Vector3 } {
    tracked.raySpace.updateWorldMatrix(true, false);
    this.tmpOrigin.setFromMatrixPosition(tracked.raySpace.matrixWorld);
    this.tmpMatrix.identity().extractRotation(tracked.raySpace.matrixWorld);
    this.tmpDir.set(0, 0, -1).applyMatrix4(this.tmpMatrix).normalize();
    return {
      origin: this.tmpOrigin.clone(),
      direction: this.tmpDir.clone(),
    };
  }

  private refreshHandLooks(): void {
    for (const c of this.controllers) {
      const role = this.getRoleForController(c);
      const mat = c.laserLine.material as THREE.LineBasicMaterial;
      mat.color.setHex(role === 'launcher' ? 0x80f5ff : 0xffd166);
      c.mittenMaterial.color.setHex(MITTEN_COLORS[role]);
      // Hide mitten on the launcher hand once the candy-cane launcher mesh sits there
      c.mittenGroup.visible = role === 'lasso';
    }
  }

  private createLaserLine(colorHex: number): THREE.Line {
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, -0.04),
      new THREE.Vector3(0, 0, -9.5),
    ]);
    const material = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.48,
    });
    return new THREE.Line(geometry, material);
  }

  private createWinterMitten(mittenMat: THREE.MeshStandardMaterial): THREE.Group {
    const group = new THREE.Group();
    const fluffMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), mittenMat);
    palm.scale.set(0.85, 0.72, 1.25);
    group.add(palm);

    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), mittenMat);
    thumb.position.set(0.045, 0.01, -0.01);
    group.add(thumb);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.04, 10), fluffMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.z = 0.065;
    group.add(cuff);

    return group;
  }
}
