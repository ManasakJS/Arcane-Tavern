import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUDIO_SETTINGS_STORAGE_KEY,
  DEFAULT_AUDIO_SETTINGS,
  loadAudioSettings,
  saveAudioSettings,
} from '@/storage/audioSettings';
import { audioBus } from './audioBus';

function createParam(initial = 1) {
  const param = {
    value: initial,
    setTargetAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    setValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    linearRampToValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    exponentialRampToValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    cancelScheduledValues: vi.fn(),
  };
  return param;
}

function createMockAudioContext(options: { withEffects?: boolean; state?: AudioContextState } = {}) {
  const createdGains: Array<{ gain: ReturnType<typeof createParam>; connect: ReturnType<typeof vi.fn> }> = [];
  const ctx = {
    state: options.state ?? ('running' as AudioContextState),
    currentTime: 10,
    sampleRate: 44100,
    destination: { kind: 'destination' } as unknown as AudioDestinationNode,
    resume: vi.fn().mockResolvedValue(undefined),
    createGain: vi.fn(() => {
      const node = { gain: createParam(1), connect: vi.fn(), disconnect: vi.fn() };
      createdGains.push(node);
      return node;
    }),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => ({
      numberOfChannels: channels,
      length,
      sampleRate,
      getChannelData: () => new Float32Array(length),
    })),
    ...(options.withEffects
      ? {
          createDynamicsCompressor: vi.fn(() => ({
            threshold: createParam(-14),
            knee: createParam(18),
            ratio: createParam(4),
            attack: createParam(0.004),
            release: createParam(0.16),
            connect: vi.fn(),
          })),
          createConvolver: vi.fn(() => ({
            buffer: null as AudioBuffer | null,
            connect: vi.fn(),
          })),
        }
      : {}),
  };
  return { ctx: ctx as unknown as AudioContext, createdGains };
}

beforeEach(() => {
  window.localStorage.clear();
  audioBus.resetForTest();
});

afterEach(() => {
  vi.unstubAllGlobals();
  audioBus.resetForTest();
});

describe('audioSettings persistence', () => {
  it('returns defaults on missing or corrupt JSON and clamps persisted volume bounds', () => {
    expect(loadAudioSettings()).toEqual(DEFAULT_AUDIO_SETTINGS);

    window.localStorage.setItem(AUDIO_SETTINGS_STORAGE_KEY, '{not-json');
    expect(loadAudioSettings()).toEqual(DEFAULT_AUDIO_SETTINGS);

    saveAudioSettings({ muted: true, bgmMuted: false, sfxVolume: 2.5, bgmVolume: -0.4 });
    expect(loadAudioSettings()).toEqual({
      muted: true,
      bgmMuted: false,
      sfxVolume: 1,
      bgmVolume: 0,
    });
  });
});

describe('MasterAudioBus', () => {
  it('routes SFX and BGM through mixer gains, limiter, and reverb send while reflecting volume/mute', () => {
    const { ctx, createdGains } = createMockAudioContext({ withEffects: true });
    vi.stubGlobal('AudioContext', vi.fn(() => ctx));

    const resolved = audioBus.ensureContext();
    expect(resolved).toBe(ctx);
    // Gains created: masterGain, sfxGain, bgmGain, bgmDuckGain, reverbSend
    expect(createdGains.length).toBe(5);

    const [masterGain, sfxGain, bgmGain, bgmDuckGain] = createdGains;
    expect(audioBus.getSfxOutput(ctx)).toBe(sfxGain);
    expect(audioBus.getBgmOutput(ctx)).toBe(bgmGain);

    audioBus.applySettings({ muted: false, bgmMuted: false, sfxVolume: 0.6, bgmVolume: 0.35 });
    expect(masterGain.gain.value).toBe(1);
    expect(sfxGain.gain.value).toBe(0.6);
    expect(bgmGain.gain.value).toBe(0.35);

    audioBus.applySettings({ bgmMuted: true });
    expect(bgmGain.gain.value).toBe(0);
    expect(sfxGain.gain.value).toBe(0.6);

    audioBus.applySettings({ muted: true });
    expect(masterGain.gain.value).toBe(0);
    expect(sfxGain.gain.value).toBe(0);
    expect(bgmGain.gain.value).toBe(0);

    audioBus.duckBgm(0.3, 0.5, 0.5);
    expect(bgmDuckGain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.3, 10.05);
    expect(bgmDuckGain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(1, 11);
  });

  it('degrades gracefully without DynamicsCompressor or Convolver and notifies unlock listeners on resume', async () => {
    const { ctx, createdGains } = createMockAudioContext({ withEffects: false, state: 'suspended' });
    (ctx as unknown as { resume: ReturnType<typeof vi.fn> }).resume = vi.fn(async () => {
      (ctx as unknown as { state: AudioContextState }).state = 'running';
    });
    vi.stubGlobal('AudioContext', vi.fn(() => ctx));

    const listener = vi.fn();
    const unsub = audioBus.onUnlock(listener);
    audioBus.unlock();

    await vi.waitFor(() => expect(listener).toHaveBeenCalledOnce());
    expect(createdGains.length).toBe(4);
    unsub();
  });
});
