import { afterEach, expect, it, vi } from 'vitest';
import { OnlineClient } from './onlineClient';

vi.mock('./rankedConfig', () => ({ spark: false, rankedPvpEnabled: true }));

class Socket {
  static OPEN = 1;
  static latest: Socket;
  readyState = 0;
  sent: string[] = [];
  onopen?: () => void;
  onmessage?: (ev: { data: string }) => void;
  constructor() { Socket.latest = this; }
  open() { this.readyState = 1; this.onopen?.(); }
  pong() { this.onmessage?.({ data: '{"type":"PONG"}' }); }
  send(raw: string) { this.sent.push(JSON.parse(raw).type); }
  close() { this.readyState = 3; }
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('samples Ranked socket round trips and clears the display during a timeout and disconnect', async () => {
  vi.useFakeTimers({ toFake: ['setInterval','clearInterval','performance'] });
  vi.stubGlobal('WebSocket', Socket);
  const client = new OnlineClient();
  client.setIdTokenProvider(async () => 'test-token');
  const observed = vi.fn();
  try {
    client.connect('Tester', 'ranked');
    const socket = Socket.latest;
    socket.open();
    await Promise.resolve();
    await Promise.resolve();
    expect(socket.sent).toEqual(['HELLO']);
    expect(client.getPingMs()).toBeNull();

    const unsubscribe = client.subscribePing(observed);
    expect(socket.sent).toEqual(['HELLO', 'PING']);
    vi.advanceTimersByTime(84);
    socket.pong();
    expect(client.getPingMs()).toBe(84);
    expect(observed).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(14_916);
    expect(socket.sent.filter(type => type === 'PING')).toHaveLength(2);
    expect(client.getPingMs()).toBeNull();
    socket.pong(); // Late response must not be attributed to a newer probe.
    expect(client.getPingMs()).toBeNull();
    vi.advanceTimersByTime(5_000);
    vi.advanceTimersByTime(160);
    socket.pong();
    expect(client.getPingMs()).toBe(160);

    client.disconnect();
    expect(client.getPingMs()).toBeNull();
    unsubscribe();
  } finally { client.disconnect(); }
});

it('does not present a Ranked ping on a non-Ranked connection', () => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', Socket);
  const client = new OnlineClient();
  try {
    client.connect('Tester', 'standard');
    const socket = Socket.latest;
    socket.open();
    const unsubscribe = client.subscribePing(() => {});
    expect(socket.sent).toEqual(['HELLO']);
    vi.advanceTimersByTime(20_000);
    expect(socket.sent).toEqual(['HELLO', 'PING']);
    socket.pong();
    expect(client.getPingMs()).toBeNull();
    unsubscribe();
  } finally { client.disconnect(); }
});
