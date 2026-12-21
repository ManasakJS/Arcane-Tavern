import { useSyncExternalStore } from 'react';
import { onlineClient } from '@/net/onlineClient';

export function RankedPingBadge() {
  const ping = useSyncExternalStore(onlineClient.subscribePing, onlineClient.getPingMs);
  const color = ping === null ? 'text-slate-300'
    : ping >= 180 ? 'text-rose-300'
    : ping >= 100 ? 'text-amber-200' : 'text-emerald-200';

  return (
    <span className={`whitespace-nowrap tabular-nums ${color}`}>
      Ping {ping === null ? '—' : `${ping} ms`}
    </span>
  );
}
