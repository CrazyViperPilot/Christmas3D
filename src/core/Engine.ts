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

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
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

  public async enterVR(): Promise<boolean> {
    return this.startXRSession('immersive-vr', 'vr');
  }

  public async enterAR(): Promise<boolean> {
    return this.startXRSession('immersive-ar', 'ar');
  }

  private async startXRSession(
    xrMode: 'immersive-vr' | 'immersive-ar',
    eventMode: 'vr' | 'ar'
  ): Promise<boolean> {
    if (!navigator.xr) return false;
    if (this.currentSession) return true;

    try {
      const session = await navigator.xr.requestSession(xrMode, {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      this.currentSession = session;

      session.addEventListener('end', () => {
        this.currentSession = null;
        this.renderer.setClearAlpha(1);
        this.camera.position.set(0, WORLD_CONFIG.desktopEyeHeight, 0);
        this.bus.emit('xr:session-end');
      });

      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
      if (eventMode === 'ar') {
        this.renderer.setClearAlpha(0);
      } else {
        this.renderer.setClearAlpha(1);
      }
      await this.renderer.xr.setSession(session);
      this.bus.emit('xr:session-start', { mode: eventMode });
      return true;
    } catch (error) {
      console.error(`Konnte WebXR ${eventMode.toUpperCase()}-Session nicht starten:`, error);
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

      for (const update of this.updatables) {
        update(dt, this.elapsed);
      }

      this.renderer.render(this.scene, this.camera);
    });
  }
}
