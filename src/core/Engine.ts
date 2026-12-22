import * as THREE from 'three';
import { WORLD_CONFIG } from './Config';
import { EventBus } from './EventBus';

export type UpdateCallback = (dt: number, elapsed: number) => void;
/** `gameplay` stands still while the game is paused, `always` keeps running. */
export type UpdateGroup = 'always' | 'gameplay';

const DESKTOP_FOV = 70;

/**
 * `declined`: the browser refused the session, most likely because the answer to its question was no.
 * The WebXR specification reports a missing permission and a missing device both as NotSupportedError,
 * so the two cannot be told apart. NotAllowedError counts as well, in case a browser uses that name.
 */
export type XRStartResult = 'started' | 'declined' | 'failed';

const REFUSAL_ERRORS = ['NotSupportedError', 'NotAllowedError'];

export class Engine {
  public readonly canvas: HTMLCanvasElement;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly playerRig: THREE.Group;
  public readonly bus: EventBus;

  private readonly updatables: { cb: UpdateCallback; group: UpdateGroup }[] = [];
  private currentSession: XRSession | null = null;
  /** True between `xr:session-start` and `xr:session-end`; a failed start emits neither. */
  private sessionAnnounced = false;
  private elapsed = 0;
  /** Own clock, so that nothing jumps ahead after a pause. */
  private gameplayElapsed = 0;
  private gameplayPaused = false;
  private lastTimestamp = 0;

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
      DESKTOP_FOV,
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

    window.addEventListener('resize', () => this.fitToWindow());

    // Not the session's own 'end': that one arrives while `isPresenting` is still true.
    this.renderer.xr.addEventListener('sessionend', () => {
      this.currentSession = null;
      this.restoreDesktopView();
      if (this.sessionAnnounced) {
        this.sessionAnnounced = false;
        this.bus.emit('xr:session-end');
      }
    });
  }

  /** Callbacks run in the order they were added, across both groups. */
  public addUpdatable(cb: UpdateCallback, group: UpdateGroup = 'gameplay'): void {
    this.updatables.push({ cb, group });
  }

  public setGameplayPaused(paused: boolean): void {
    this.gameplayPaused = paused;
  }

  public isGameplayPaused(): boolean {
    return this.gameplayPaused;
  }

  /** Advances the game without drawing. Called once per frame, and by the browser tests to fast-forward. */
  public step(dt: number): void {
    this.elapsed += dt;
    if (!this.gameplayPaused) this.gameplayElapsed += dt;
    for (const { cb, group } of this.updatables) {
      if (group === 'always') cb(dt, this.elapsed);
      else if (!this.gameplayPaused) cb(dt, this.gameplayElapsed);
    }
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

  public async checkARSupport(): Promise<boolean> {
    if (!('xr' in navigator) || !navigator.xr) {
      return false;
    }
    try {
      return await navigator.xr.isSessionSupported('immersive-ar');
    } catch {
      return false;
    }
  }

  public async enterVR(): Promise<XRStartResult> {
    return this.startXRSession('immersive-vr', 'vr');
  }

  public async enterAR(): Promise<XRStartResult> {
    return this.startXRSession('immersive-ar', 'ar');
  }

  private async startXRSession(
    xrMode: 'immersive-vr' | 'immersive-ar',
    eventMode: 'vr' | 'ar'
  ): Promise<XRStartResult> {
    if (!navigator.xr) return 'failed';
    if (this.currentSession) return this.isInXR() ? 'started' : 'failed';

    let session: XRSession | null = null;
    try {
      session = await navigator.xr.requestSession(xrMode, {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      this.currentSession = session;

      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
      if (eventMode === 'ar') {
        this.renderer.setClearAlpha(0);
      } else {
        this.renderer.setClearAlpha(1);
      }
      await this.renderer.xr.setSession(session);
      this.sessionAnnounced = true;
      this.bus.emit('xr:session-start', { mode: eventMode });
      return 'started';
    } catch (error) {
      console.error(`Konnte WebXR ${eventMode.toUpperCase()}-Session nicht starten:`, error);
      if (session) {
        await this.abandonSession(session);
        return 'failed';
      }
      const declined = error instanceof DOMException && REFUSAL_ERRORS.includes(error.name);
      return declined ? 'declined' : 'failed';
    }
  }

  /** Cleans up after a start that failed halfway, so that the next attempt can succeed. */
  private async abandonSession(session: XRSession): Promise<void> {
    try {
      await session.end();
    } catch {
      // The session had already ended by itself.
    }
    this.currentSession = null;
    this.restoreDesktopView();
  }

  /** Three.js leaves headset pose, field of view and possibly a stale canvas size behind. */
  private restoreDesktopView(): void {
    this.renderer.setClearAlpha(1);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.camera.position.set(0, WORLD_CONFIG.desktopEyeHeight, 0);
    this.camera.rotation.set(0, 0, 0);
    this.camera.fov = DESKTOP_FOV;
    this.fitToWindow();
  }

  private fitToWindow(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    this.renderer.setAnimationLoop((timestamp: number) => {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      this.step(Math.min(Math.max(rawDt, 0), WORLD_CONFIG.maxDeltaSeconds));
      this.renderer.render(this.scene, this.camera);
    });
  }
}
