const PENTATONIC_SCALE_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

/** From Hz, to Hz, seconds, wave, volume, delay in seconds. */
type Tone = readonly [number, number, number, OscillatorType, number, number];

const GIGGLES: readonly (readonly Tone[])[] = [
  // "hi-hi-hii!", rising
  [
    [520, 740, 0.075, 'triangle', 0.25, 0],
    [620, 880, 0.075, 'triangle', 0.24, 0.07],
    [760, 1180, 0.11, 'sine', 0.22, 0.14],
  ],
  // "hihihihi", quick and tumbling down
  [
    [980, 1180, 0.055, 'triangle', 0.22, 0],
    [880, 1060, 0.055, 'triangle', 0.22, 0.065],
    [780, 940, 0.055, 'triangle', 0.22, 0.13],
    [680, 820, 0.09, 'triangle', 0.22, 0.195],
  ],
  // "ho-hii!", a deep hiccup that flips into a squeak
  [
    [330, 420, 0.09, 'triangle', 0.27, 0],
    [700, 1320, 0.15, 'sine', 0.24, 0.11],
  ],
];

/**
 * Procedural sound effects for "Operation Nordpol": no audio files, instant startup.
 * Every method plays one sound right away.
 */
export class SoundEffects {
  private readonly ctx: BaseAudioContext;
  private readonly output: AudioNode;
  private readonly noiseBuffer: AudioBuffer;
  private lastGiggle = 0;

  constructor(ctx: BaseAudioContext, output: AudioNode) {
    this.ctx = ctx;
    this.output = output;
    this.noiseBuffer = this.createNoiseBuffer(ctx);
  }

  private createNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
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
    const { ctx } = this;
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
    gain.connect(this.output);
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
    const { ctx } = this;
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
    gain.connect(this.output);
    src.start(start);
    src.stop(start + duration + 0.02);
  }

  public uiClick(): void {
    this.playTone(760, 1020, 0.065, 'triangle', 0.22);
  }

  public snowballFire(isTurbo: boolean): void {
    // Crisp snowy pop + air whoosh
    this.playNoise(isTurbo ? 1900 : 1200, 1.4, 0.11, 0.22);
    this.playTone(isTurbo ? 460 : 320, 130, 0.095, 'sine', 0.26);
    if (isTurbo) {
      const sparkle = PENTATONIC_SCALE_HZ[Math.floor(Math.random() * PENTATONIC_SCALE_HZ.length)];
      this.playTone(sparkle * 1.5, sparkle * 2, 0.12, 'triangle', 0.16);
    }
  }

  public goblinHit(isGolden: boolean): void {
    // Comical little goblin giggle + soft snow puff
    this.playNoise(900, 1.0, 0.12, 0.2);
    this.giggle();

    if (isGolden) {
      // Extra magical golden sparkle cascade
      this.playTone(1046.5, 1046.5, 0.16, 'sine', 0.2, 0.08);
      this.playTone(1318.5, 1318.5, 0.18, 'sine', 0.2, 0.14);
      this.playTone(1568.0, 1568.0, 0.24, 'triangle', 0.22, 0.2);
    }
  }

  /** One of three giggles, never the same twice in a row. */
  private giggle(): void {
    const step = 1 + Math.floor(Math.random() * (GIGGLES.length - 1));
    this.lastGiggle = (this.lastGiggle + step) % GIGGLES.length;
    for (const [from, to, duration, type, volume, delay] of GIGGLES[this.lastGiggle]) {
      this.playTone(from, to, duration, type, volume, delay);
    }
  }

  /** A short, soft "hi-hi-hi" from afar: friendly, and quieter than the giggle of a hit. */
  public goblinEscaped(): void {
    this.playTone(620, 700, 0.08, 'sine', 0.12);
    this.playTone(720, 820, 0.08, 'sine', 0.12, 0.09);
    this.playTone(640, 740, 0.11, 'sine', 0.11, 0.18);
  }

  /** A sticker is pressed on, then sparkles. */
  public stickerUnlocked(): void {
    this.playTone(300, 180, 0.07, 'sine', 0.26);
    const sparkle = [783.99, 1046.5, 1318.51, 1567.98, 2093];
    for (let i = 0; i < sparkle.length; i++) {
      this.playTone(sparkle[i], sparkle[i], 0.3, 'sine', 0.2, 0.08 + i * 0.07);
    }
  }

  /** Soft wind chime from above: look up! */
  public starAppeared(): void {
    const chime = [1567.98, 2093, 2637, 3135.96];
    for (let i = 0; i < chime.length; i++) {
      this.playTone(chime[i], chime[i], 0.7, 'sine', 0.1 - i * 0.012, i * 0.11);
    }
  }

  /** The shooting star glides down into the lasso and rings out. */
  public starCaught(): void {
    this.playTone(2637, 1046.5, 0.3, 'sine', 0.18);
    this.playNoise(7000, 3.0, 0.3, 0.08, 0, 'highpass');
    const chord = [1046.5, 1318.51, 1567.98];
    for (let i = 0; i < chord.length; i++) {
      this.playTone(chord[i], chord[i], 0.6, 'triangle', 0.16, 0.28 + i * 0.04);
    }
  }

  public lassoGrab(isGolden: boolean): void {
    // Shimmering starlight harp arpeggio
    const notes = isGolden ? [659.25, 880, 1174.66, 1568] : [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      this.playTone(notes[i], notes[i] * 1.02, 0.16, 'sine', 0.16, i * 0.045);
    }
  }

  public lassoThrow(): void {
    this.playNoise(1600, 1.8, 0.14, 0.16);
    this.playTone(340, 780, 0.14, 'triangle', 0.18);
  }

  public giftSaved(giftType: 'normal' | 'gold' | 'mega', combo: number): void {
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
      // The round ends at the same moment and brings the victory jingle.
      this.sleighBells();
    }
  }

  public sleighBells(): void {
    // Crisp metallic sleigh-bell shimmer ("Jingle-jingle-jingle!")
    const timings = [0, 0.13, 0.26];
    for (const t of timings) {
      this.playNoise(7200, 4.0, 0.11, 0.2, t, 'highpass');
      this.playTone(2637, 2637, 0.12, 'sine', 0.11, t);
      this.playTone(3136, 3136, 0.12, 'sine', 0.09, t + 0.015);
    }
  }

  public bossSpawn(): void {
    // Playful dramatic winter brass entrance + bells
    this.playTone(130.81, 125, 0.34, 'sawtooth', 0.18, 0);
    this.playTone(146.83, 146.83, 0.28, 'sawtooth', 0.18, 0.28);
    this.playTone(196.0, 196.0, 0.55, 'sawtooth', 0.22, 0.52);
    this.sleighBells();
  }

  public bossHit(stagePopped: boolean): void {
    // Deep comical snow thud
    this.playTone(180, 68, 0.16, 'sine', 0.34);
    this.playNoise(650, 0.9, 0.15, 0.24);

    if (stagePopped) {
      // Silly cartoon flying-part slide whistle!
      this.playTone(380, 1320, 0.28, 'triangle', 0.24, 0.04);
      this.playTone(1320, 620, 0.22, 'sine', 0.18, 0.3);
    }
  }

  public bossDefeated(): void {
    this.playNoise(1100, 0.8, 0.35, 0.3);
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    for (let i = 0; i < notes.length; i++) {
      this.playTone(notes[i], notes[i], 0.32, 'triangle', 0.24, i * 0.07);
    }
    this.sleighBells();
  }

  public victoryJingle(): void {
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
