import { afterEach, expect, it, vi } from 'vitest';
import { audioBus } from './audioBus';
import { sfx } from './sfx';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('plays loaded spell card audio and leaves ability and bespoke cast routes intact', async () => {
  const start = vi.fn();
  const reference = new Map<number, string>();
  const decode = vi.fn(async (bytes: ArrayBuffer) => ({ label: reference.get(bytes.byteLength) }));
  const ctx = {
    currentTime: 0,
    state: 'running',
    decodeAudioData: decode,
    createBufferSource: () => ({
      connect: vi.fn(),
      start(this: { buffer: { label: string } }) { start(this.buffer.label); },
    }),
    createGain: () => ({ gain: { value: 1 }, connect: vi.fn() }),
  } as unknown as AudioContext;
  vi.spyOn(audioBus, 'ensureContext').mockReturnValue(ctx);
  const settings = audioBus.getSettings();
  vi.spyOn(audioBus, 'getSettings').mockReturnValue({ ...settings, muted: false, sfxVolume: 1 });
  vi.spyOn(audioBus, 'getSfxOutput').mockReturnValue({} as AudioNode);
  const fetch = vi.fn(async (path: string) => {
    const n = reference.size + 1;
    reference.set(n, path);
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(n) };
  });
  vi.stubGlobal('fetch', fetch);

  sfx.play('play_spell', 'RED', 'generic-red-spell', 'cast');
  await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(28));
  sfx.play('play_spell', 'RED', 'generic-red-spell', 'cast');
  expect(start).toHaveBeenLastCalledWith('/audio/arcane-spells/red.mp3');
  start.mockClear();

  sfx.play('play_spell', 'RED');
  expect(start).not.toHaveBeenCalled();

  sfx.play('play_spell', 'WHITE', 'dec11-white-052', 'cast');
  await vi.waitFor(() => expect(start).toHaveBeenCalledWith('/audio/cast-dec11-white-052.mp3'));
  expect(start).not.toHaveBeenCalledWith('/audio/arcane-spells/white.mp3');
});
