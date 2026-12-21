import { EventBus } from '../core/EventBus';

const PENTATONIC_SCALE_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

/**
 * Procedural Web Audio synthesizer for "Operation Nordpol":
 * Zero external audio assets, instant startup, festive sleigh bells, snowball whooshes,
 * goofy goblin giggles, ascending combo chimes, boss thuds, and victory jingles!
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private currentCombo = 0;

  constructor(bus: EventBus) {
    // Unlock audio cleanly on the very first user gesture
    const unlock = (): void => {
      this.ensureContext();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    bus.on('ui:click', () => this.playUIClick());
    bus.on('snowball:fired', ({ isTurbo }) => this.playSnowballFire(isTurbo));
    bus.on('lasso:grab', ({ isGolden }) => this.playLassoGrab(isGolden));
    bus.on('lasso:throw', () => this.playLassoThrow());
    bus.on('goblin:hit', ({ isGolden }) => this.playGoblinHit(isGolden));
    bus.on('combo:changed', ({ combo }) => {
      this.currentCombo = combo;
    });
    bus.on('gift:saved', ({ giftType }) => this.playGiftSaved(giftType, this.currentCombo));
    bus.on('wave:changed', ({ phase }) => {
      if (phase === 1 || phase === 2) {
        this.playSleighBells();
      }
    });
    bus.on('boss:spawned', () => this.playBossSpawn());
    bus.on('boss:hit', ({ stagePopped }) => this.playBossHit(stagePopped));
    bus.on('boss:defeated', () => this.playBossDefeated());
    bus.on('round:finished', () => this.playVictoryJingle());
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.02);
    }
    if (!this.muted) {
      this.playUIClick();
    }
    return this.muted;
  }

  public unlockFromGesture(): void {
    this.ensureContext();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private playNoise(
    filterFreq: number,
    q: number,
    duration: number,
    volume: number,
    delay = 0,
    filterType: BiquadFilterType = 'bandpass'
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const start = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, start);
    filter.Q.setValueAtTime(q, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(start);
    src.stop(start + duration + 0.02);
  }

  private playUIClick(): void {
    this.playTone(760, 1020, 0.065, 'triangle', 0.22);
  }

  private playSnowballFire(isTurbo: boolean): void {
    // Crisp snowy pop + air whoosh
    this.playNoise(isTurbo ? 1900 : 1200, 1.4, 0.11, 0.22);
    this.playTone(isTurbo ? 460 : 320, 130, 0.095, 'sine', 0.26);
    if (isTurbo) {
      const sparkle = PENTATONIC_SCALE_HZ[Math.floor(Math.random() * PENTATONIC_SCALE_HZ.length)];
      this.playTone(sparkle * 1.5, sparkle * 2, 0.12, 'triangle', 0.16);
    }
  }

  private playGoblinHit(isGolden: boolean): void {
    // Comical little goblin giggle ("hi-hi-hii!") + soft snow puff
    this.playNoise(900, 1.0, 0.12, 0.2);
    this.playTone(520, 740, 0.075, 'triangle', 0.25, 0.0);
    this.playTone(620, 880, 0.075, 'triangle', 0.24, 0.07);
    this.playTone(760, 1180, 0.11, 'sine', 0.22, 0.14);

    if (isGolden) {
      // Extra magical golden sparkle cascade
      this.playTone(1046.5, 1046.5, 0.16, 'sine', 0.2, 0.08);
      this.playTone(1318.5, 1318.5, 0.18, 'sine', 0.2, 0.14);
      this.playTone(1568.0, 1568.0, 0.24, 'triangle', 0.22, 0.2);
    }
  }

  private playLassoGrab(isGolden: boolean): void {
    // Shimmering starlight harp arpeggio
    const notes = isGolden ? [659.25, 880, 1174.66, 1568] : [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      this.playTone(notes[i], notes[i] * 1.02, 0.16, 'sine', 0.16, i * 0.045);
    }
  }

  private playLassoThrow(): void {
    this.playNoise(1600, 1.8, 0.14, 0.16);
    this.playTone(340, 780, 0.14, 'triangle', 0.18);
  }

  private playGiftSaved(giftType: 'normal' | 'gold' | 'mega', combo: number): void {
    const idx = Math.min(PENTATONIC_SCALE_HZ.length - 1, Math.max(0, combo - 1));
    const root = PENTATONIC_SCALE_HZ[idx];

    // Bright sleigh-bell glockenspiel "Pling!"
    this.playTone(root, root, 0.28, 'sine', 0.3);
    this.playTone(root * 2, root * 2, 0.18, 'triangle', 0.14, 0.01);
    this.playNoise(6500, 3.2, 0.12, 0.14, 0, 'highpass');

    if (giftType === 'gold') {
      // Joyful Glitzer-Turbo fanfare!
      const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (let i = 0; i < fanfare.length; i++) {
        this.playTone(fanfare[i], fanfare[i], 0.22, 'triangle', 0.22, i * 0.055);
      }
    } else if (giftType === 'mega') {
      this.playSleighBells();
      this.playVictoryJingle();
    }
  }

  private playSleighBells(): void {
    // Crisp metallic sleigh-bell shimmer ("Jingle-jingle-jingle!")
    const timings = [0, 0.13, 0.26];
    for (const t of timings) {
      this.playNoise(7200, 4.0, 0.11, 0.2, t, 'highpass');
      this.playTone(2637, 2637, 0.12, 'sine', 0.11, t);
      this.playTone(3136, 3136, 0.12, 'sine', 0.09, t + 0.015);
    }
  }

  private playBossSpawn(): void {
    // Playful dramatic winter brass entrance + bells
    this.playTone(130.81, 125, 0.34, 'sawtooth', 0.18, 0);
    this.playTone(146.83, 146.83, 0.28, 'sawtooth', 0.18, 0.28);
    this.playTone(196.0, 196.0, 0.55, 'sawtooth', 0.22, 0.52);
    this.playSleighBells();
  }

  private playBossHit(stagePopped: boolean): void {
    // Deep comical snow thud
    this.playTone(180, 68, 0.16, 'sine', 0.34);
    this.playNoise(650, 0.9, 0.15, 0.24);

    if (stagePopped) {
      // Silly cartoon flying-part slide whistle!
      this.playTone(380, 1320, 0.28, 'triangle', 0.24, 0.04);
      this.playTone(1320, 620, 0.22, 'sine', 0.18, 0.3);
    }
  }

  private playBossDefeated(): void {
    this.playNoise(1100, 0.8, 0.35, 0.3);
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    for (let i = 0; i < notes.length; i++) {
      this.playTone(notes[i], notes[i], 0.32, 'triangle', 0.24, i * 0.07);
    }
    this.playSleighBells();
  }

  private playVictoryJingle(): void {
    // Warm cheerful music-box Christmas victory phrase!
    const melody: Array<[number, number, number]> = [
      [659.25, 0.0, 0.16],
      [659.25, 0.16, 0.16],
      [659.25, 0.32, 0.3],
      [659.25, 0.64, 0.16],
      [783.99, 0.8, 0.16],
      [523.25, 0.96, 0.18],
      [587.33, 1.14, 0.16],
      [659.25, 1.32, 0.45],
    ];
    for (const [freq, delay, dur] of melody) {
      this.playTone(freq, freq, dur, 'triangle', 0.22, delay);
      this.playTone(freq * 2, freq * 2, dur * 0.7, 'sine', 0.09, delay);
    }
  }
}
