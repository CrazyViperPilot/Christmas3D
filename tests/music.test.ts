import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioManager } from '../src/audio/AudioManager';
import { MusicPlayer, notesBetween } from '../src/audio/MusicPlayer';
import { SONGS, songLengthBeats, type SongId } from '../src/audio/songs';
import { EventBus } from '../src/core/EventBus';

const STORAGE_KEY = 'operation_nordpol_audio_v1';
const songIds = Object.keys(SONGS) as SongId[];

/** Scale degrees of the first 15 notes, as hymnals print them to identify a tune. */
const INCIPITS: Record<SongId, { tonicHz: number; degrees: string }> = {
  'jingle-bells': { tonicHz: 523.25, degrees: '533333335123444' },
  'deck-the-halls': { tonicHz: 349.23, degrees: '543212312342321' },
  'we-wish-you': { tonicHz: 523.25, degrees: '511217666223217' },
  przybiezeli: { tonicHz: 523.25, degrees: '171232345651712' },
};

describe('Lieder', () => {
  it.each(songIds)('%s: an der Schleifengrenze kommt jede Note genau einmal', (song) => {
    const length = songLengthBeats(song);
    const loop = notesBetween(song, 0, length);
    const twoLoops = notesBetween(song, 0, 2 * length);
    expect(twoLoops).toHaveLength(2 * loop.length);

    const pieces = [];
    for (let beat = 0; beat < 2 * length; beat += 0.37) {
      pieces.push(...notesBetween(song, beat, Math.min(beat + 0.37, 2 * length)));
    }
    const key = (n: { beat: number; hz: number; voice: string }) => `${n.beat}/${n.hz}/${n.voice}`;
    expect(pieces.map(key).sort()).toEqual(twoLoops.map(key).sort());
    expect(notesBetween(song, length, length + 4)).toEqual(
      notesBetween(song, 0, 4).map((n) => ({ ...n, beat: n.beat + length }))
    );
  });

  it.each(songIds)('%s: jeder Takt ist voll, beide Stimmen sind gleich lang', (song) => {
    const { bell, bass, beatsPerBar } = SONGS[song];
    const barSums = (lines: readonly string[]) =>
      lines
        .join('|')
        .split('|')
        .map((bar) =>
          bar
            .trim()
            .split(/\s+/)
            .reduce((sum, token) => sum + Number(token.split(':')[1] ?? 1), 0)
        );
    for (const voice of [bell, bass]) {
      expect(barSums(voice).filter((sum) => sum !== beatsPerBar)).toEqual([]);
    }
    expect(barSums(bell)).toHaveLength(barSums(bass).length);
    expect(songLengthBeats(song)).toBe(barSums(bell).length * beatsPerBar);
  });

  it.each(songIds)('%s: alle Frequenzen sind hörbar und nicht schrill', (song) => {
    for (const { hz } of notesBetween(song, 0, songLengthBeats(song))) {
      expect(hz).toBeGreaterThanOrEqual(65);
      expect(hz).toBeLessThanOrEqual(2100);
    }
  });

  it('jede Melodie beginnt wie im Liederbuch', () => {
    const majorScale = [0, 2, 4, 5, 7, 9, 11];
    const degree = (hz: number, tonicHz: number) =>
      majorScale.indexOf((Math.round(12 * Math.log2(hz / tonicHz)) + 24) % 12) + 1;
    // "Jingle Bells" is best known by its chorus, which follows the 16-bar verse.
    const chorusStart = 64;
    for (const song of songIds) {
      const { tonicHz, degrees } = INCIPITS[song];
      const from = song === 'jingle-bells' ? chorusStart - 2 : 0;
      const start = notesBetween(song, from, from + 64)
        .filter((n) => n.voice === 'bell')
        .slice(0, degrees.length)
        .map((n) => degree(n.hz, tonicHz))
        .join('');
      expect(start, song).toBe(degrees);
    }
  });
});

/** Records what is scheduled; time only moves when a test says so. */
class FakeAudioContext {
  static last: FakeAudioContext | null = null;
  currentTime = 0;
  sampleRate = 100;
  state = 'running';
  destination = {};
  starts: number[] = [];

  constructor() {
    FakeAudioContext.last = this;
  }
  resume = async (): Promise<void> => undefined;
  private param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });
  private node = () => ({
    gain: this.param(),
    frequency: this.param(),
    Q: this.param(),
    connect: vi.fn(),
    start: (at: number) => this.starts.push(at),
    stop: vi.fn(),
  });
  createGain = this.node;
  createOscillator = this.node;
  createBiquadFilter = this.node;
  createBufferSource = this.node;
  createBuffer = (_channels: number, length: number) => ({
    getChannelData: () => new Float32Array(length),
  });
  /** Moves the audio clock and the timers together, like a healthy page. */
  run(seconds: number): void {
    for (let i = 0; i < Math.round(seconds / 0.05); i++) {
      this.currentTime += 0.05;
      vi.advanceTimersByTime(50);
    }
  }
}

const gesture = () => window.dispatchEvent(new Event('pointerdown'));

describe('Musik im Spiel', () => {
  // The game keeps one AudioManager for life; here every test must detach its own.
  let detach: (() => void)[] = [];

  beforeEach(() => {
    for (const target of [window, document]) {
      const add = target.addEventListener.bind(target);
      vi.spyOn(target, 'addEventListener').mockImplementation((type: string, listener: any) => {
        add(type, listener);
        detach.push(() => target.removeEventListener(type, listener));
      });
    }
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', FakeAudioContext);
    FakeAudioContext.last = null;
  });
  afterEach(() => {
    detach.forEach((remove) => remove());
    detach = [];
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('spielt erst nach der ersten Geste', () => {
    const bus = new EventBus();
    new AudioManager(bus);
    bus.emit('state:changed', { from: 'MENU', to: 'PLAYING' });
    bus.emit('goblin:escaped', { worldX: 0, worldY: 0, worldZ: 0 });
    expect(vi.getTimerCount()).toBe(0);
    expect(FakeAudioContext.last).toBeNull();
    gesture();
    FakeAudioContext.last!.run(1);
    expect(FakeAudioContext.last!.starts.length).toBeGreaterThan(0);
  });

  it('jeder Zustand hat sein Lied, die Übergabe behält das Ergebnislied', () => {
    const play = vi.spyOn(MusicPlayer.prototype, 'play');
    const bus = new EventBus();
    new AudioManager(bus);
    gesture();
    for (const to of ['PLAYING', 'BOSS', 'ROUND_END', 'PASS_HEADSET', 'MENU']) {
      bus.emit('state:changed', { from: '', to });
    }
    expect(play.mock.calls.map(([song]) => song)).toEqual([
      'przybiezeli',
      'jingle-bells',
      'deck-the-halls',
      'we-wish-you',
      'we-wish-you',
      'przybiezeli',
    ]);
  });

  it('merkt sich den ausgeschalteten Ton und lässt dann keinen Zeitgeber laufen', () => {
    const audio = new AudioManager(new EventBus());
    gesture();
    expect(vi.getTimerCount()).toBe(1);
    expect(audio.toggleMute()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);

    const nextVisit = new AudioManager(new EventBus());
    expect(nextVisit.isMuted()).toBe(true);
    nextVisit.unlockFromGesture();
    expect(vi.getTimerCount()).toBe(0);
    expect(nextVisit.toggleMute()).toBe(false);
    expect(vi.getTimerCount()).toBe(1);
    expect(new AudioManager(new EventBus()).isMuted()).toBe(false);
  });

  it('übersteht eine beschädigte Einstellung', () => {
    localStorage.setItem(STORAGE_KEY, '{kaputt');
    expect(new AudioManager(new EventBus()).isMuted()).toBe(false);
    localStorage.setItem(STORAGE_KEY, 'null');
    expect(new AudioManager(new EventBus()).isMuted()).toBe(false);
  });

  it('Pause hält die Musik an, auch wenn währenddessen das Lied wechselt', () => {
    const bus = new EventBus();
    const audio = new AudioManager(bus);
    gesture();
    audio.setPaused(true);
    expect(vi.getTimerCount()).toBe(0);
    bus.emit('state:changed', { from: 'MENU', to: 'PLAYING' });
    audio.toggleMute();
    audio.toggleMute();
    expect(vi.getTimerCount()).toBe(0);
    audio.setPaused(false);
    expect(vi.getTimerCount()).toBe(1);
  });

  it('ein versteckter Tab schweigt, eine laufende VR-Sitzung nicht', () => {
    const bus = new EventBus();
    new AudioManager(bus);
    gesture();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(vi.getTimerCount()).toBe(0);
    bus.emit('xr:session-start', { mode: 'vr' });
    expect(vi.getTimerCount()).toBe(1);
    bus.emit('xr:session-end');
    expect(vi.getTimerCount()).toBe(0);
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(vi.getTimerCount()).toBe(1);
  });
});

describe('Effekte', () => {
  beforeEach(() => vi.stubGlobal('AudioContext', FakeAudioContext));
  afterEach(() => vi.unstubAllGlobals());

  /** Start times of the sounds one event triggers. */
  function listen() {
    const bus = new EventBus();
    const audio = new AudioManager(bus);
    audio.unlockFromGesture();
    audio.setPaused(true);
    const { starts } = FakeAudioContext.last!;
    const sounds = (emit: () => void) => {
      starts.length = 0;
      emit();
      return starts.join(' ');
    };
    return { bus, audio, sounds };
  }

  it('Kobolde kichern auf drei Arten, nie zweimal gleich nacheinander', () => {
    const { bus, sounds } = listen();
    const hit = { goblinId: 'g', isGolden: false, worldX: 0, worldY: 0, worldZ: 0 };
    const heard = Array.from({ length: 40 }, () => sounds(() => bus.emit('goblin:hit', hit)));
    expect(new Set(heard).size).toBe(3);
    expect(heard.some((sound, i) => sound === heard[i - 1])).toBe(false);
  });

  it('Entwischen, Sticker und Sternschnuppe klingen, aber nicht bei ausgeschaltetem Ton', () => {
    const { bus, audio, sounds } = listen();
    const events = [
      () => bus.emit('goblin:escaped', { worldX: 0, worldY: 0, worldZ: 0 }),
      () => bus.emit('sticker:unlocked', { ids: ['x'] }),
      () => bus.emit('star:caught'),
    ];
    expect(new Set(events.map(sounds)).size).toBe(3);
    expect(events.map(sounds)).not.toContain('');
    audio.toggleMute();
    expect(events.map(sounds)).toEqual(['', '', '']);
  });
});

describe('MusicPlayer', () => {
  let ctx: FakeAudioContext;
  let player: MusicPlayer;
  beforeEach(() => {
    vi.useFakeTimers();
    ctx = new FakeAudioContext();
    player = new MusicPlayer(ctx as never, {} as never);
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('holt nach einem Aussetzer keine verpassten Noten nach', () => {
    player.play('jingle-bells');
    ctx.run(3);
    ctx.starts.length = 0;
    // The page was frozen for 20 s while the audio clock went on.
    ctx.currentTime += 20;
    vi.advanceTimersByTime(300);
    expect(ctx.starts.length).toBeGreaterThan(0);
    expect(ctx.starts.length).toBeLessThan(40);
    expect(Math.min(...ctx.starts)).toBeGreaterThanOrEqual(ctx.currentTime);
  });

  it('spielt nach der Pause an derselben Stelle weiter', () => {
    player.play('przybiezeli');
    ctx.run(5);
    const before = player.positionBeats();
    player.setHeld(true);
    ctx.run(30);
    expect(player.positionBeats()).toBeCloseTo(before, 5);
    player.setHeld(false);
    ctx.run(1);
    expect(player.positionBeats()).toBeGreaterThan(before);
    expect(player.positionBeats()).toBeLessThan(before + 2);
  });

  it('beginnt dasselbe Lied nicht neu und verstummt nach stop', () => {
    player.play('we-wish-you');
    ctx.run(5);
    const position = player.positionBeats();
    player.play('we-wish-you');
    expect(player.positionBeats()).toBe(position);
    player.stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});
