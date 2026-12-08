import React, { useEffect, useRef, useState } from 'react';
import { ScrollText, ChevronRight, ChevronLeft } from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';

export const ActionLog: React.FC = () => {
  const actionLog = useGameStore((s) => s.actionLog);
  const [open, setOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const lastEntryId = actionLog[actionLog.length - 1]?.id;

  useEffect(() => {
    if (!open || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [open, lastEntryId]);

  return (
    <div className="fixed left-2 top-[104px] z-30 flex items-start">
      {open && (
        <aside
          aria-label="บันทึกการต่อสู้ (Action Log)"
          className="tavern-dialog w-72 max-h-[50vh] rounded-2xl bg-tavern-wood/95 border-2 border-tavern-gold/60 shadow-2xl backdrop-blur-md flex flex-col overflow-hidden mr-1"
        >
          <div className="px-3 py-2 border-b border-tavern-gold/30 flex items-center justify-between bg-black/25">
            <div className="flex items-center gap-1.5 text-xs font-bold text-tavern-gold-bright">
              <ScrollText className="w-4 h-4" />
              <span>บันทึกการต่อสู้ / Action Log</span>
            </div>
            <span className="text-[10px] text-tavern-parchment/60">{actionLog.length}</span>
          </div>

          <div ref={listRef} className="flex-1 overflow-y-auto tavern-scroll p-2 space-y-1.5 text-xs">
            {actionLog.length === 0 ? (
              <div className="text-tavern-parchment/50 text-center py-6">
                ยังไม่มีเหตุการณ์ในแมตช์นี้
              </div>
            ) : (
              actionLog.map((entry) => (
                <div
                  key={entry.id}
                  className={`px-2 py-1.5 rounded-lg border leading-snug ${
                    entry.playerId === 'player'
                      ? 'bg-emerald-950/35 border-emerald-700/40 text-tavern-parchment'
                      : 'bg-rose-950/35 border-rose-700/40 text-tavern-parchment'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] text-tavern-gold/80 mb-0.5">
                    <span>{entry.playerId === 'player' ? 'คุณ' : 'AI'}</span>
                    <span>Turn {entry.turn}</span>
                  </div>
                  <p>{entry.text}</p>
                </div>
              ))
            )}
          </div>
        </aside>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? 'ซ่อนบันทึกการต่อสู้' : 'เปิดบันทึกการต่อสู้'}
        aria-expanded={open}
        className="flex items-center gap-1 px-2 py-2.5 rounded-xl bg-tavern-wood/90 border border-tavern-gold/60 text-tavern-gold-bright hover:bg-tavern-wood-light shadow-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright"
      >
        <ScrollText className="w-4 h-4" />
        {open ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
};
