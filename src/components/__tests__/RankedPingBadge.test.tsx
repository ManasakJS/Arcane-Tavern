// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { RankedPingBadge } from '../RankedPingBadge';

const mock = vi.hoisted(() => ({
  ping: null as number | null,
  listeners: new Set<() => void>(),
}));
vi.mock('@/net/onlineClient', () => ({
  onlineClient: {
    getPingMs: () => mock.ping,
    subscribePing: (fn: () => void) => {
      mock.listeners.add(fn);
      return () => mock.listeners.delete(fn);
    },
  },
}));

it('shows a placeholder, then live RTT and a high-ping warning color', () => {
  const update = (value: number | null) => act(() => {
    mock.ping = value;
    mock.listeners.forEach(fn => fn());
  });
  const view = render(<RankedPingBadge />);
  expect(screen.getByText('Ping —')).toBeTruthy();
  update(79);
  expect(screen.getByText('Ping 79 ms').className).toContain('text-emerald-200');
  update(125);
  expect(screen.getByText('Ping 125 ms').className).toContain('text-amber-200');
  update(240);
  expect(screen.getByText('Ping 240 ms').className).toContain('text-rose-300');
  update(null);
  expect(screen.getByText('Ping —')).toBeTruthy();
  view.unmount();
  expect(mock.listeners.size).toBe(0);
});
