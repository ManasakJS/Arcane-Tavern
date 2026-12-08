import React, { useEffect } from 'react';
import { X, Shield, Zap, Sparkles, Flame, MousePointerClick, AlertTriangle } from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';

export const HowToPlayModal: React.FC = () => {
  const open = useGameStore((s) => s.howToPlayOpen);
  const setOpen = useGameStore((s) => s.setHowToPlayOpen);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-2xl w-full max-h-[88vh] rounded-3xl tavern-wood-bg border-2 border-tavern-gold-bright shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-tavern-gold/30 flex items-center justify-between bg-black/25">
          <h2 id="how-to-play-title" className="font-display font-extrabold text-xl text-tavern-gold-bright">
            คู่มือการเล่น — Arcane Tavern
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="ปิดคู่มือการเล่น"
            className="p-1.5 rounded-lg bg-tavern-wood-light border border-tavern-gold/40 text-tavern-parchment hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto tavern-scroll space-y-5 text-sm text-tavern-parchment/90">
          <section className="space-y-1.5">
            <h3 className="font-bold text-base text-tavern-gold-bright">เป้าหมายหลัก & มานา (1–10)</h3>
            <p className="leading-relaxed">
              ฮีโร่แต่ละฝ่ายมี <strong className="text-rose-300">30 HP</strong> ลดพลังชีวิตฮีโร่คู่ต่อสู้ให้เหลือ 0 เพื่อชนะ!
              มานาเริ่มต้นที่ <strong className="text-sky-300">1/1</strong> และเพิ่มขึ้นเทิร์นละ 1 จนถึงสูงสุด <strong className="text-sky-300">10/10</strong>{' '}
              ผู้เล่นที่เล่นเป็นคนที่สองจะได้รับ <strong className="text-amber-300">เหรียญทองนำโชค (The Coin)</strong> เพิ่ม 1 มานาชั่วคราว
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-bold text-base text-tavern-gold-bright">ความสามารถพิเศษ (Keywords)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-black/30 border border-slate-500/40 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-slate-200">
                  <Shield className="w-4 h-4" />
                  <span>TAUNT / ยั่วยุ</span>
                </div>
                <p className="text-xs text-tavern-parchment/75">
                  ศัตรูต้องโจมตีมินเนียนที่มีคำว่า ยั่วยุ ก่อนโจมตีมินเนียนอื่นหรือฮีโร่
                </p>
              </div>

              <div className="p-3 rounded-xl bg-black/30 border border-amber-500/40 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-300">
                  <Zap className="w-4 h-4" />
                  <span>CHARGE / พุ่งชน</span>
                </div>
                <p className="text-xs text-tavern-parchment/75">
                  โจมตีได้ทันทีในเทิร์นที่ลงสนาม ไม่ต้องรอ 1 เทิร์น
                </p>
              </div>

              <div className="p-3 rounded-xl bg-black/30 border border-indigo-500/40 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-indigo-300">
                  <Sparkles className="w-4 h-4" />
                  <span>BATTLECRY / คำรามศึก</span>
                </div>
                <p className="text-xs text-tavern-parchment/75">
                  เอฟเฟกต์พิเศษทำงานทันทีเมื่อลงมินเนียนจากมือ
                </p>
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-black/30 border border-tavern-gold/30 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-sky-300">
                <Flame className="w-4 h-4" />
                <span>3 คลาสฮีโร่ & เกราะป้องกัน (Classes & Armor)</span>
              </div>
              <p className="text-xs text-tavern-parchment/80">
                <strong>จอมเวท</strong> (ยิง 1 ดาเมจ), <strong>นักรบ</strong> (เกราะ +2), <strong>นักบวช</strong> (ฟื้นฟู 2 HP) — ใช้ 2 มานาต่อเทิร์น
                <strong className="text-slate-200"> เกราะ (Armor)</strong> จะรับความเสียหายและดาเมจความล้าแทน HP ก่อนเสมอ!
              </p>
            </div>

            <div className="p-3 rounded-xl bg-black/30 border border-rose-500/35 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-rose-300">
                <AlertTriangle className="w-4 h-4" />
                <span>ความล้า & เผาการ์ด (Fatigue & Burn)</span>
              </div>
              <p className="text-xs text-tavern-parchment/80">
                สนามลงได้สูงสุด 7 ตัว / มือถือได้สูงสุด 10 ใบ (เกินกว่านั้นจะถูกเผา) หากเด็คหมดจะโดนดาเมจความล้าสะสม 1, 2, 3...
              </p>
            </div>
          </section>

          <section className="p-3.5 rounded-xl bg-emerald-950/35 border border-emerald-500/40 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-emerald-300">
              <MousePointerClick className="w-4 h-4" />
              <span>วิธีควบคุม (Controls)</span>
            </div>
            <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
              <li>
                <strong>คลิกหรือลากการ์ดจากมือ</strong> ขึ้นสนามเพื่อเลือกตำแหน่งวางมินเนียน หรือลากเวทมนตร์/พลังฮีโร่ตรงไปยังเป้าหมาย
              </li>
              <li>
                <strong>ลากมินเนียนบนสนาม</strong> ไปยังมินเนียนหรือฮีโร่ศัตรูเพื่อโจมตี (หรือคลิกแล้วคลิกเป้าหมาย)
              </li>
              <li><strong>คลิกขวา</strong> หรือกดปุ่ม <strong>Esc</strong> เพื่อยกเลิกการเล็งเป้าได้ทุกเมื่อ</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
