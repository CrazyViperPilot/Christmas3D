import * as THREE from 'three';
import { Handedness } from './XRControllers';

export interface DesktopControlCallbacks {
  onFireLauncher: (origin: THREE.Vector3, direction: THREE.Vector3) => void;
  onLassoStart: () => void;
  onLassoEnd: () => void;
}

/**
 * Comfortable desktop fallback so every package can be played & verified
 * in a standard browser before putting on the Meta Quest 3:
 * - Drag mouse or press WASD / Arrows to look around
 * - Left click (without dragging) or Space to fire a glitter snowball
 * - Right click or E reserved for Star Lasso (Paket 4)
 */
export class DesktopControls {
  public readonly launcherAnchor: THREE.Group;
  public readonly lassoAnchor: THREE.Group;

  private readonly canvas: HTMLCanvasElement;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly callbacks: DesktopControlCallbacks;

  private enabled = false;
  private textEntryActive = false;
  private handedness: Handedness = 'right';
  private yaw = 0;
  private pitch = -0.04;

  private isPointerDown = false;
  private dragDistance = 0;
  private downButton = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private readonly pointerNdc = new THREE.Vector2(0, 0);
  private readonly keysPressed = new Set<string>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly tmpWorldPos = new THREE.Vector3();
  private readonly tmpTargetPoint = new THREE.Vector3();

  private spaceHeld = false;

  constructor(
    canvas: HTMLCanvasElement,
    camera: THREE.PerspectiveCamera,
    callbacks: DesktopControlCallbacks
  ) {
    this.canvas = canvas;
    this.camera = camera;
    this.callbacks = callbacks;

    this.launcherAnchor = new THREE.Group();
    this.launcherAnchor.name = 'DesktopLauncherAnchor';
    this.lassoAnchor = new THREE.Group();
    this.lassoAnchor.name = 'DesktopLassoAnchor';

    this.camera.add(this.launcherAnchor);
    this.camera.add(this.lassoAnchor);
    this.applyHandednessOffsets();
    this.applyCameraRotation();
    this.bindEvents();
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.isPointerDown = false;
      this.spaceHeld = false;
    }
  }

  /** Ignores all game keys while text is typed; the mouse keeps working. */
  public setTextEntryActive(active: boolean): void {
    // The matching keyup will be ignored, so let go of the lasso now.
    if (this.keysPressed.has('KeyE')) this.callbacks.onLassoEnd();
    this.textEntryActive = active;
    this.keysPressed.clear();
    this.spaceHeld = false;
  }

  public setHandedness(handedness: Handedness): void {
    this.handedness = handedness;
    this.applyHandednessOffsets();
  }

  public isTriggerHeld(): boolean {
    return this.spaceHeld;
  }

  public getLauncherPose(): { origin: THREE.Vector3; direction: THREE.Vector3 } {
    this.camera.updateMatrixWorld(true);
    this.launcherAnchor.updateWorldMatrix(true, false);

    // Compute world target point under cursor (or straight ahead)
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    this.tmpTargetPoint
      .copy(this.raycaster.ray.origin)
      .addScaledVector(this.raycaster.ray.direction, 14);

    this.launcherAnchor.getWorldPosition(this.tmpWorldPos);
    const dir = this.tmpTargetPoint.clone().sub(this.tmpWorldPos).normalize();
    return { origin: this.tmpWorldPos.clone(), direction: dir };
  }

  public getLassoPose(): { origin: THREE.Vector3; direction: THREE.Vector3 } {
    this.camera.updateMatrixWorld(true);
    this.lassoAnchor.updateWorldMatrix(true, false);

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    this.tmpTargetPoint
      .copy(this.raycaster.ray.origin)
      .addScaledVector(this.raycaster.ray.direction, 14);

    this.lassoAnchor.getWorldPosition(this.tmpWorldPos);
    const dir = this.tmpTargetPoint.clone().sub(this.tmpWorldPos).normalize();
    return { origin: this.tmpWorldPos.clone(), direction: dir };
  }

  /** Pure camera-through-cursor ray for accurate 3D VRPanel hover & clicking on Desktop. */
  public getPointerRay(): { origin: THREE.Vector3; direction: THREE.Vector3 } {
    this.camera.updateMatrixWorld(true);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    return {
      origin: this.raycaster.ray.origin.clone(),
      direction: this.raycaster.ray.direction.clone().normalize(),
    };
  }

  public update(dt: number, elapsed: number): void {
    if (!this.enabled) return;

    const turnSpeed = 1.45;
    if (this.keysPressed.has('ArrowLeft') || this.keysPressed.has('KeyA')) {
      this.yaw += turnSpeed * dt;
    }
    if (this.keysPressed.has('ArrowRight') || this.keysPressed.has('KeyD')) {
      this.yaw -= turnSpeed * dt;
    }
    if (this.keysPressed.has('ArrowUp') || this.keysPressed.has('KeyW')) {
      this.pitch = Math.min(1.05, this.pitch + turnSpeed * 0.7 * dt);
    }
    if (this.keysPressed.has('ArrowDown') || this.keysPressed.has('KeyS')) {
      this.pitch = Math.max(-0.85, this.pitch - turnSpeed * 0.7 * dt);
    }
    this.applyCameraRotation();

    // Subtle idle bob + aim tilt toward mouse cursor on both first-person hand tools
    const side = this.handedness === 'right' ? 1 : -1;
    this.launcherAnchor.position.y = -0.25 + Math.sin(elapsed * 2.2) * 0.008;
    this.launcherAnchor.position.x = side * 0.28;
    this.launcherAnchor.rotation.y = -this.pointerNdc.x * 0.28 + side * 0.08;
    this.launcherAnchor.rotation.x = this.pointerNdc.y * 0.22 + 0.04;

    this.lassoAnchor.position.y = -0.25 + Math.cos(elapsed * 2.1) * 0.008;
    this.lassoAnchor.position.x = -side * 0.3;
    this.lassoAnchor.rotation.y = -this.pointerNdc.x * 0.22 - side * 0.1;
    this.lassoAnchor.rotation.x = this.pointerNdc.y * 0.18 + 0.06;
  }

  private applyHandednessOffsets(): void {
    const side = this.handedness === 'right' ? 1 : -1;
    this.launcherAnchor.position.set(side * 0.28, -0.25, -0.46);
    this.lassoAnchor.position.set(-side * 0.3, -0.25, -0.46);
  }

  private applyCameraRotation(): void {
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private bindEvents(): void {
    this.canvas.addEventListener('contextmenu', (e) => {
      if (this.enabled) e.preventDefault();
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      this.isPointerDown = true;
      this.dragDistance = 0;
      this.downButton = e.button;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.updatePointerNdc(e.clientX, e.clientY);

      if (e.button === 2) {
        this.callbacks.onLassoStart();
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.enabled) return;
      this.updatePointerNdc(e.clientX, e.clientY);

      if (!this.isPointerDown || this.downButton !== 0) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.dragDistance += Math.hypot(dx, dy);

      if (this.dragDistance > 4) {
        this.yaw -= dx * 0.0045;
        this.pitch = Math.max(-0.85, Math.min(1.05, this.pitch - dy * 0.004));
        this.applyCameraRotation();
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.enabled || !this.isPointerDown) return;
      this.isPointerDown = false;
      this.updatePointerNdc(e.clientX, e.clientY);

      if (this.downButton === 2) {
        this.callbacks.onLassoEnd();
      } else if (this.downButton === 0 && this.dragDistance <= 7) {
        const pose = this.getLauncherPose();
        this.callbacks.onFireLauncher(pose.origin, pose.direction);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (this.textEntryActive) return;
      this.keysPressed.add(e.code);
      if (!this.enabled) return;

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        this.spaceHeld = true;
        // Center aim when firing via Spacebar
        this.pointerNdc.set(0, 0);
        const pose = this.getLauncherPose();
        this.callbacks.onFireLauncher(pose.origin, pose.direction);
      } else if (e.code === 'KeyE' && !e.repeat) {
        this.callbacks.onLassoStart();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (this.textEntryActive) return;
      this.keysPressed.delete(e.code);
      if (e.code === 'Space') {
        this.spaceHeld = false;
      } else if (e.code === 'KeyE') {
        this.callbacks.onLassoEnd();
      }
    });
  }
}
