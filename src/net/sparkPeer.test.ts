import { describe, expect, it } from 'vitest';
import { newInvite, peerMessage } from './sparkPeer';

describe('Spark private rooms', () => {
  const room = 'R4M7XZ';
  const parse = (data: unknown, joined = false) => peerMessage(JSON.stringify(data), room, joined);

  it('creates 12-character invite codes from 60 bits of random data', () => {
    const codes = Array.from({ length: 40 }, newInvite);
    expect(codes.every(code => /^[A-HJ-NP-Z2-9]{12}$/.test(code))).toBe(true);
    expect(new Set(codes).size).toBe(40);
  });

  it('never passes cloud credentials or the supplied identity to the peer engine', () => {
    expect(parse({ type: 'HELLO', displayName: 'Guest', idToken: 'secret', playerId: 'other' }))
      .toEqual({ type: 'HELLO', displayName: 'Guest' });
  });

  it('allows only the host room to be joined and forbids joining twice', () => {
    const join = { type: 'ROOM_JOIN', roomCode: 'WRONGROOM', displayName: 'Friend', deck: { deckId: 'green' } };
    expect(parse(join)).toEqual({ ...join, roomCode: room });
    expect(parse(join, true)).toBeNull();
  });

  it('rejects gameplay before joining and disallows server commands from remote peers', () => {
    const action = { type: 'ACTION', action: { type: 'CONCEDE' } };
    expect(parse(action)).toBeNull();
    expect(parse(action, true)).toEqual(action);
    for (const type of ['ROOM_CREATE', 'BOT_MATCH_START', 'QUEUE_JOIN', 'TUTORIAL_START', 'RECONNECT', 'PVP_REWARD']) {
      expect(parse({ type }, true)).toBeNull();
    }
  });

  it('rejects malformed, non-object and oversized messages including multibyte input', () => {
    expect(peerMessage('#invalid', room, true)).toBeNull();
    expect(parse(null, true)).toBeNull();
    expect(parse({ type: 'EMOTE', text: 'ก'.repeat(15000) }, true)).toBeNull();
  });
});
