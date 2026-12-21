import * as THREE from 'three';
import { WORLD_CONFIG } from './Config';
import { EventBus } from './EventBus';

export type UpdateCallback = (dt: number, elapsed: number) => void;

export class Engine {
  public readonly canvas: HTMLCanvasElement;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly playerRig: THREE.Group;
  public readonly bus: EventBus;

  private readonly updatables: UpdateCallback[] = [];
  private currentSession: XRSession | null = null;
  private elapsed = 0;
  private lastTimestamp = 0;

  // Desktop look state (yaw/pitch)
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private yaw = 0;
  private pitch = -0.04;
  private readonly keysPressed = new Set<string>();

  constructor(canvas: HTMLCanvasElement, bus: EventBus) {
    this.canvas = canvas;
    this.bus = bus;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local-floor');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07142b);
    this.scene.fog = new THREE.FogExp2(0x0b1d3d, 0.022);

    this.camera = new THREE.PerspectiveCamera(
      70,
      window.innerWidth / window.innerHeight,
      0.08,
      140
    );
    this.camera.position.set(0, WORLD_CONFIG.desktopEyeHeight, 0);
    this.camera.rotation.order = 'YXZ';

    this.playerRig = new THREE.Group();
    this.playerRig.name = 'PlayerRig';
    this.playerRig.add(this.camera);
    this.scene.add(this.playerRig);

    this.bindEvents();
  }

  public addUpdatable(cb: UpdateCallback): void {
    this.updatables.push(cb);
  }

  public isInXR(): boolean {
    return this.renderer.xr.isPresenting;
  }

  public async checkVRSupport(): Promise<boolean> {
    if (!('xr' in navigator) || !navigator.xr) {
      return false;
    }
    try {
      return await navigator.xr.isSessionSupported('immersive-vr');
    } catch {
      return false;
    }
  }

  public async enterVR(): Promise<boolean> {
    if (!navigator.xr) return false;
    if (this.currentSession) return true;

    try {
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      this.currentSession = session;

      session.addEventListener('end', () => {
        this.currentSession = null;
        // Restore desktop camera eye height & orientation
        this.camera.position.set(0, WORLD_CONFIG.desktopEyeHeight, 0);
        this.applyDesktopCameraRotation();
        this.bus.emit('xr:session-end');
      });

      // Let WebXR local-floor drive the headset height from 0
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
      await this.renderer.xr.setSession(session);
      this.bus.emit('xr:session-start', { mode: 'vr' });
      return true;
    } catch (error) {
      console.error('Konnte WebXR VR-Session nicht starten:', error);
      return false;
    }
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    this.renderer.setAnimationLoop((timestamp: number) => {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = Math.min(Math.max(rawDt, 0), WORLD_CONFIG.maxDeltaSeconds);
      this.elapsed += dt;

      if (!this.isInXR()) {
        this.updateDesktopLook(dt);
      }

      for (const update of this.updatables) {
        update(dt, this.elapsed);
      }

      this.renderer.render(this.scene, this.camera);
    });
  }

  private updateDesktopLook(dt: number): void {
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
    this.applyDesktopCameraRotation();
  }

  private applyDesktopCameraRotation(): void {
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging || this.isInXR()) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      this.yaw -= dx * 0.0045;
      this.pitch = Math.max(-0.85, Math.min(1.05, this.pitch - dy * 0.004));
      this.applyDesktopCameraRotation();
    });

    window.addEventListener('pointerup', () => {
      this.isDragging = false;
    });

    window.addEventListener('keydown', (e) => {
      this.keysPressed.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keysPressed.delete(e.code);
    });
  }
}
