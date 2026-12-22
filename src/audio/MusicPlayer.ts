import { notesBetween, SONGS, type ScheduledNote, type SongId } from './songs';

export { notesBetween };
export type { ScheduledNote, SongId };

/** Measured: loud passages (RMS over 0.1 s) stay 12 dB below the median sound effect. */
const MUSIC_GAIN = 0.046;
const DUCKED_GAIN = 0.3;
const SONG_CHANGE_SECONDS = 0.5;
const HOLD_FADE_SECONDS = 0.3;
const TICK_MS = 200;
/** Longer than the one second to which browsers slow down timers of hidden pages. */
const LOOK_AHEAD_SECONDS = 1.2;
/** Music-box tines ring on after the key has moved to the next one. */
const MIN_RING_SECONDS = 0.9;

/** One uninterrupted stretch of a song; it owns a gain node, so fading it out also silences notes already scheduled. */
interface Run {
  gain: GainNode;
  /** Audio time of beat 0. */
  originTime: number;
  nextBeat: number;
}

/** Endless music-box loops, scheduled ahead on the audio clock. */
export class MusicPlayer {
  private readonly ctx: BaseAudioContext;
  private readonly output: GainNode;
  private song: SongId | null = null;
  private run: Run | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private held = false;
  /** Where the song continues after being held. */
  private heldAtBeat = 0;

  constructor(ctx: BaseAudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.output = ctx.createGain();
    this.output.gain.value = 1;
    this.output.connect(destination);
  }

  /** Changes to `song` and loops it; a song that is already playing just goes on. */
  public play(song: SongId, delaySeconds = SONG_CHANGE_SECONDS): void {
    if (this.song === song) return;
    this.endRun(SONG_CHANGE_SECONDS);
    this.song = song;
    this.heldAtBeat = 0;
    if (!this.held) this.startRun(delaySeconds);
  }

  public stop(fadeSeconds = SONG_CHANGE_SECONDS): void {
    this.endRun(fadeSeconds);
    this.song = null;
    this.heldAtBeat = 0;
  }

  /** Fades down and keeps the place in the song until released. No timer runs meanwhile. */
  public setHeld(held: boolean): void {
    if (this.held === held) return;
    if (held) {
      this.heldAtBeat = this.positionBeats();
      this.endRun(HOLD_FADE_SECONDS);
      this.held = true;
    } else {
      this.held = false;
      if (this.song) this.startRun(0.1);
    }
  }

  /** Makes room for an important sound effect. */
  public duck(seconds: number): void {
    const now = this.ctx.currentTime;
    const { gain } = this.output;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(DUCKED_GAIN, now, 0.03);
    gain.setTargetAtTime(1, now + seconds, 0.12);
  }

  public positionBeats(): number {
    if (!this.run || !this.song) return this.heldAtBeat;
    const elapsed = this.ctx.currentTime - this.run.originTime;
    return Math.max(this.heldAtBeat, elapsed / this.secondsPerBeat(this.song));
  }

  private secondsPerBeat(song: SongId): number {
    return 60 / SONGS[song].bpm;
  }

  private startRun(delaySeconds: number): void {
    if (!this.song) return;
    const gain = this.ctx.createGain();
    gain.gain.value = MUSIC_GAIN;
    gain.connect(this.output);
    this.run = {
      gain,
      originTime:
        this.ctx.currentTime + delaySeconds - this.heldAtBeat * this.secondsPerBeat(this.song),
      nextBeat: this.heldAtBeat,
    };
    this.timer = setInterval(() => this.scheduleAhead(), TICK_MS);
    this.scheduleAhead();
  }

  private endRun(fadeSeconds: number): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    // Reaches -43 dB after the fade time; the scheduled notes end by themselves afterwards.
    this.run?.gain.gain.setTargetAtTime(0, this.ctx.currentTime, fadeSeconds / 5);
    this.run = null;
  }

  private scheduleAhead(): void {
    const { run, song } = this;
    if (!run || !song) return;
    const secondsPerBeat = this.secondsPerBeat(song);
    // If the page was frozen, notes whose time has passed are dropped instead of played in one burst.
    const fromBeat = Math.max(run.nextBeat, this.positionBeats());
    const toBeat = (this.ctx.currentTime + LOOK_AHEAD_SECONDS - run.originTime) / secondsPerBeat;
    if (toBeat <= fromBeat) return;
    for (const note of notesBetween(song, fromBeat, toBeat)) {
      this.playNote(run.gain, note, run.originTime + note.beat * secondsPerBeat, secondsPerBeat);
    }
    run.nextBeat = toBeat;
  }

  private playNote(out: GainNode, note: ScheduledNote, at: number, secondsPerBeat: number): void {
    const length = note.beats * secondsPerBeat;
    if (note.voice === 'bass') {
      this.playPartial(out, 'triangle', note.hz, 0.5, at, Math.max(0.35, length));
      return;
    }
    const ring = Math.max(MIN_RING_SECONDS, length);
    this.playPartial(out, 'sine', note.hz, 0.8, at, ring);
    this.playPartial(out, 'sine', note.hz * 2, 0.2, at, ring * 0.6);
    // The short inharmonic "tink" of a plucked steel tine.
    this.playPartial(out, 'sine', note.hz * 5.4, 0.08, at, 0.12);
  }

  private playPartial(
    out: GainNode,
    type: OscillatorType,
    hz: number,
    volume: number,
    at: number,
    seconds: number
  ): void {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    osc.connect(gain);
    gain.connect(out);
    osc.start(at);
    osc.stop(at + seconds + 0.02);
  }
}
