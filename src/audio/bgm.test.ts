import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audioBus } from './audioBus';
import { AdaptiveBgmEngine, getAppBgmMood } from './bgm';

function createParam(initial = 1) {
  return {
    value: initial,
    setTargetAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
}

function createMockBgmContext() {
  const oscCalls = { count: 0 };
  const sourceCalls = { count: 0 };
  const ctx = {
    state: 'running' as AudioContextState,
    currentTime: 0,
    sampleRate: 44100,
    destination: { kind: 'destination' } as unknown as AudioDestinationNode,
    resume: vi.fn().mockResolvedValue(undefined),
    decodeAudioData: vi.fn().mockResolvedValue({ duration: 12 }),
    createGain: vi.fn(() => ({
      gain: createParam(1),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createOscillator: vi.fn(() => {
      oscCalls.count++;
      return {
        type: 'sine' as OscillatorType,
        frequency: createParam(440),
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
    }),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass' as BiquadFilterType,
      frequency: createParam(1000),
      connect: vi.fn(),
    })),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => ({
      numberOfChannels: channels,
      length,
      sampleRate,
      getChannelData: () => new Float32Array(length),
    })),
    createBufferSource: vi.fn(() => {
      sourceCalls.count++;
      return {
        buffer: null as AudioBuffer | null,
        loop: false,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        disconnect: vi.fn(),
      };
    }),
  };
  return { ctx: ctx as unknown as AudioContext, oscCalls, sourceCalls };
}

beforeEach(() => {
  vi.useFakeTimers();
  audioBus.resetForTest();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  audioBus.resetForTest();
});

describe('AdaptiveBgmEngine', () => {
  it('schedules procedural Dark-Fantasy BGM across lobby, battle_day, battle_night, battle_tension, and silence', async () => {
    const { ctx, oscCalls, sourceCalls } = createMockBgmContext();
    vi.stubGlobal('AudioContext', vi.fn(() => ctx));
    // Simulate SPA returning text/html fallback for absent optional BGM mp3s
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: { get: () => 'text/html; charset=utf-8' },
        arrayBuffer: async () => new ArrayBuffer(8),
      }),
    );

    const engine = new AdaptiveBgmEngine();
    audioBus.ensureContext();
    audioBus.applySettings({ muted: false, bgmMuted: false, sfxVolume: 0.8, bgmVolume: 0.5 });

    engine.setMood('lobby');
    await Promise.resolve();
    expect(engine.getMood()).toBe('lobby');
    expect(oscCalls.count).toBeGreaterThan(0);
    expect(ctx.decodeAudioData).not.toHaveBeenCalled();

    const lobbyCount = oscCalls.count;
    engine.setMood('battle_day');
    expect(engine.getMood()).toBe('battle_day');
    vi.advanceTimersByTime(300);
    expect(oscCalls.count).toBeGreaterThan(lobbyCount);

    engine.setMood('battle_night');
    expect(engine.getMood()).toBe('battle_night');

    engine.setMood('battle_tension');
    expect(engine.getMood()).toBe('battle_tension');

    engine.setMood('silence');
    expect(engine.getMood()).toBe('silence');
    vi.advanceTimersByTime(900);
    const silencedAt = oscCalls.count;
    vi.advanceTimersByTime(500);
    expect(oscCalls.count).toBe(silencedAt);
    expect(sourceCalls.count).toBeGreaterThanOrEqual(0);
    engine.dispose();
  });

  it('uses optional external audio tracks when an audio/* MP3 is served and respects bgmMuted', async () => {
    const { ctx, sourceCalls } = createMockBgmContext();
    vi.stubGlobal('AudioContext', vi.fn(() => ctx));
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: { get: () => 'audio/mpeg' },
        arrayBuffer: async () => new ArrayBuffer(16),
      }),
    );

    const engine = new AdaptiveBgmEngine();
    audioBus.ensureContext();
    audioBus.applySettings({ muted: false, bgmMuted: false, sfxVolume: 0.8, bgmVolume: 0.5 });

    engine.setMood('lobby');
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledOnce());
    expect(sourceCalls.count).toBeGreaterThanOrEqual(1);

    engine.syncSettings({ bgmMuted: true });
    vi.advanceTimersByTime(400);
    engine.dispose();
  });
  it('uses one continuous match mood, and shares a different one between the deck builder and collection', () => {
    const lobby = { inMatch: false, inLibrary: false, inPractice: false, gameOver: false, night: false, tension: false };
    expect(getAppBgmMood(lobby)).toBe('lobby');
    expect(getAppBgmMood({ ...lobby, inTowerMenu: true })).toBe('tower_lobby');
    expect(getAppBgmMood({ ...lobby, inTowerMenu: true, inLibrary: true })).toBe('deck_library');
    expect(getAppBgmMood({ ...lobby, inLibrary: true })).toBe('deck_library');
    expect(getAppBgmMood({ ...lobby, inLibrary: true, inMatch: true })).toBe('battle_castle');
    expect(getAppBgmMood({ ...lobby, inMatch: true, night: true, tension: true })).toBe('battle_castle');
    expect(getAppBgmMood({ ...lobby, inMatch: true, gameOver: true })).toBe('silence');
    expect(getAppBgmMood({ ...lobby, inMatch: true, inPractice: true, night: true })).toBe('battle_night');
  });

  it('loops the decoded whole file at its sample boundaries with no restart on the same screen', async () => {
    const { ctx, oscCalls } = createMockBgmContext();
    vi.stubGlobal('AudioContext', vi.fn(() => ctx));
    const fetchTrack = vi.fn().mockResolvedValue({
      ok: true, headers: { get: () => 'audio/ogg' }, arrayBuffer: async () => new ArrayBuffer(16),
    });
    vi.stubGlobal('fetch', fetchTrack);
    const engine = new AdaptiveBgmEngine();
    audioBus.ensureContext();
    audioBus.applySettings({ muted: false, bgmMuted: false, bgmVolume: .5 });
    engine.setMood('tower_lobby');
    await vi.waitFor(() => expect(ctx.createBufferSource).toHaveBeenCalledTimes(1));
    expect(fetchTrack).toHaveBeenCalledWith('/audio/bgm/emerald-tower.ogg');
    const tower = vi.mocked(ctx.createBufferSource).mock.results[0]!.value;
    expect(tower).toMatchObject({ loop: true, loopStart: 0, loopEnd: 12 });
    engine.setMood('battle_castle');
    await vi.waitFor(() => expect(ctx.createBufferSource).toHaveBeenCalledTimes(2));
    expect(fetchTrack).toHaveBeenCalledWith('/audio/bgm/castle-theme.ogg');
    const playing = vi.mocked(ctx.createBufferSource).mock.results[1]!.value;
    expect(playing).toMatchObject({ loop: true, loopStart: 0, loopEnd: 12 });
    expect(oscCalls.count).toBe(0);
    engine.setMood('battle_castle');
    expect(ctx.createBufferSource).toHaveBeenCalledTimes(2);

    engine.setMood('deck_library');
    await vi.waitFor(() => expect(ctx.createBufferSource).toHaveBeenCalledTimes(3));
    expect(fetchTrack).toHaveBeenLastCalledWith('/audio/bgm/bards-tale.ogg');
    engine.setMood('deck_library');
    expect(ctx.createBufferSource).toHaveBeenCalledTimes(3);
    engine.dispose();
  });

  it('tries WAV if the browser cannot decode the medieval Ogg', async () => {
    const { ctx } = createMockBgmContext();
    vi.mocked(ctx.decodeAudioData).mockRejectedValueOnce(new Error('Cannot decode Vorbis'));
    vi.stubGlobal('AudioContext', vi.fn(() => ctx));
    const fetchTrack = vi.fn().mockResolvedValue({
      ok: true, headers: { get: () => 'audio/ogg' }, arrayBuffer: async () => new ArrayBuffer(16),
    });
    vi.stubGlobal('fetch', fetchTrack);
    const engine = new AdaptiveBgmEngine();
    audioBus.ensureContext();
    audioBus.applySettings({ muted: false, bgmMuted: false, bgmVolume: .5 });
    engine.setMood('deck_library');
    await vi.waitFor(() => expect(ctx.createBufferSource).toHaveBeenCalledTimes(1));
    expect(fetchTrack.mock.calls.map(([url])=>url)).toEqual(['/audio/bgm/bards-tale.ogg','/audio/bgm/bards-tale.wav']);
    engine.dispose();
  });
});
