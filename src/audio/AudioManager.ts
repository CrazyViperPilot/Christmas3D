import type { EventBus } from '../core/EventBus';
import { MusicPlayer, type SongId } from './MusicPlayer';
import { SoundEffects } from './SoundEffects';

const AUDIO_STORAGE_KEY = 'operation_nordpol_audio_v1';
const MASTER_GAIN = 0.42;
const DUCK_SECONDS = 0.6;

/** Which song belongs to which game state, and how long it waits for the fanfare before it. */
const STATE_MUSIC: Record<string, { song: SongId; delaySeconds: number }> = {
  MENU: { song: 'przybiezeli', delaySeconds: 0.5 },
  PLAYING: { song: 'jingle-bells', delaySeconds: 0.5 },
  BOSS: { song: 'deck-the-halls', delaySeconds: 1.1 },
  ROUND_END: { song: 'we-wish-you', delaySeconds: 1.8 },
  PASS_HEADSET: { song: 'we-wish-you', delaySeconds: 0.5 },
};

/**
 * Owns the audio context: turns game events into sound effects and game states into music.
 * Nothing sounds, and no timer runs, before the first user gesture.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private effects: SoundEffects | null = null;
  private music: MusicPlayer | null = null;

  private muted = this.loadMuted();
  private paused = false;
  private inXR = false;
  private stateMusic = STATE_MUSIC.MENU;
  private currentCombo = 0;

  constructor(bus: EventBus) {
    // Unlock audio cleanly on the very first user gesture
    const unlock = (): void => this.unlockFromGesture();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    document.addEventListener('visibilitychange', () => this.updateMusicHold());

    bus.on('xr:session-start', () => {
      this.inXR = true;
      this.updateMusicHold();
    });
    bus.on('xr:session-end', () => {
      this.inXR = false;
      this.updateMusicHold();
    });
    bus.on('state:changed', ({ to }) => {
      this.stateMusic = STATE_MUSIC[to] ?? this.stateMusic;
      this.music?.play(this.stateMusic.song, this.stateMusic.delaySeconds);
    });

    bus.on('ui:click', () => this.audible()?.uiClick());
    bus.on('snowball:fired', ({ isTurbo }) => this.audible()?.snowballFire(isTurbo));
    bus.on('lasso:grab', ({ isGolden }) => this.audible()?.lassoGrab(isGolden));
    bus.on('lasso:throw', () => this.audible()?.lassoThrow());
    bus.on('goblin:hit', ({ isGolden }) => this.audible()?.goblinHit(isGolden));
    bus.on('target:hit', () => this.audible()?.goblinHit(false));
    bus.on('goblin:escaped', () => this.audible()?.goblinEscaped());
    bus.on('star:appeared', () => this.audible()?.starAppeared());
    bus.on('star:caught', () => this.audible()?.starCaught());
    bus.on('sticker:unlocked', () => this.audible()?.stickerUnlocked());
    bus.on('combo:changed', ({ combo }) => {
      this.currentCombo = combo;
    });
    bus.on('gift:saved', ({ giftType }) => this.audible()?.giftSaved(giftType, this.currentCombo));
    bus.on('wave:changed', ({ phase }) => {
      if (phase === 1 || phase === 2) {
        this.audible()?.sleighBells();
      }
    });
    bus.on('boss:spawned', () => {
      this.music?.duck(DUCK_SECONDS);
      this.audible()?.bossSpawn();
    });
    bus.on('boss:hit', ({ stagePopped }) => {
      this.music?.duck(DUCK_SECONDS);
      this.audible()?.bossHit(stagePopped);
    });
    bus.on('boss:defeated', () => {
      this.music?.duck(DUCK_SECONDS);
      this.audible()?.bossDefeated();
    });
    bus.on('round:finished', () => {
      this.music?.duck(DUCK_SECONDS);
      this.audible()?.victoryJingle();
    });
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.saveMuted();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : MASTER_GAIN, this.ctx.currentTime, 0.02);
    }
    this.updateMusicHold();
    this.audible()?.uiClick();
    return this.muted;
  }

  /** Fades the music down and holds it; effects stay on, so pause menus still click. */
  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.updateMusicHold();
  }

  public unlockFromGesture(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : MASTER_GAIN;
      this.masterGain.connect(this.ctx.destination);
      this.effects = new SoundEffects(this.ctx, this.masterGain);
      this.music = new MusicPlayer(this.ctx, this.masterGain);
      this.updateMusicHold();
      this.music.play(this.stateMusic.song, this.stateMusic.delaySeconds);
    }
    this.resumeContext();
  }

  /** The effects, if they can be heard right now. */
  private audible(): SoundEffects | null {
    if (this.muted) return null;
    this.resumeContext();
    return this.effects;
  }

  private resumeContext(): void {
    if (this.ctx?.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private updateMusicHold(): void {
    // The game stands still in a hidden tab. In VR the page may count as hidden while it is being played.
    const hidden = document.visibilityState === 'hidden' && !this.inXR;
    const held = this.muted || this.paused || hidden;
    this.music?.setHeld(held);
    // The browser may have suspended the context meanwhile, e.g. when the headset was taken off.
    if (!held) this.resumeContext();
  }

  private loadMuted(): boolean {
    try {
      const saved: unknown = JSON.parse(window.localStorage.getItem(AUDIO_STORAGE_KEY) ?? 'null');
      return typeof saved === 'object' && saved !== null && 'muted' in saved && saved.muted === true;
    } catch {
      return false;
    }
  }

  private saveMuted(): void {
    try {
      window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify({ muted: this.muted }));
    } catch {
      // Ignore storage restrictions
    }
  }
}
