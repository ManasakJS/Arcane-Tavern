import React, { useEffect } from 'react';
import {
  X,
  Wind,
  Crosshair,
  ChevronsUp,
  Zap,
  Eye,
  Heart,
  Skull,
  Flame,
  Sparkles,
  Swords,
  MousePointerClick,
} from 'lucide-react';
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

  const keywords = [
    {
      name: 'Flying (บิน)',
      desc: 'บล็อกได้เฉพาะครีเจอร์ที่มี Flying หรือ Reach เท่านั้น',
      icon: <Wind className="w-3.5 h-3.5 text-sky-300" />,
    },
    {
      name: 'Reach (สอยอากาศ)',
      desc: 'สามารถบล็อกครีเจอร์ที่มี Flying ได้',
      icon: <Crosshair className="w-3.5 h-3.5 text-emerald-300" />,
    },
    {
      name: 'Trample (เหยียบย่ำ)',
      desc: 'ดาเมจส่วนเกินจากการบล็อกทะลุเข้า Life ฮีโร่ศัตรู',
      icon: <ChevronsUp className="w-3.5 h-3.5 text-lime-300" />,
    },
    {
      name: 'First Strike (จู่โจมก่อน)',
      desc: 'ทำดาเมจต่อสู้ก่อน ถ้าศัตรูตายจะไม่โดนสวนกลับ',
      icon: <Zap className="w-3.5 h-3.5 text-amber-300" />,
    },
    {
      name: 'Vigilance (เฝ้าระวัง)',
      desc: 'สั่งโจมตีได้โดยไม่ถูกแท็ป จึงเหลือไว้บล็อกในเทิร์นศัตรูได้',
      icon: <Eye className="w-3.5 h-3.5 text-yellow-200" />,
    },
    {
      name: 'Lifelink (ดูดเลือด)',
      desc: 'ดาเมจที่ทำได้จะฟื้นฟู Life ให้ผู้ควบคุมเท่ากัน',
      icon: <Heart className="w-3.5 h-3.5 text-rose-300" />,
    },
    {
      name: 'Deathtouch (พิษสังหาร)',
      desc: 'สร้างความเสียหายต่อสู้เพียง 1 ก็สังหารครีเจอร์นั้นทันที',
      icon: <Skull className="w-3.5 h-3.5 text-purple-300" />,
    },
    {
      name: 'Haste (ฉับพลัน)',
      desc: 'โจมตีได้ทันทีในเทิร์นที่ลงสนาม ไม่ติดรอ 1 เทิร์น',
      icon: <Flame className="w-3.5 h-3.5 text-orange-300" />,
    },
    {
      name: 'ETB (เข้าสนาม)',
      desc: 'ความสามารถทำงานทันทีเมื่อลงครีเจอร์จากมือ',
      icon: <Sparkles className="w-3.5 h-3.5 text-indigo-300" />,
    },
  ];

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
        className="max-w-3xl w-full max-h-[88vh] rounded-3xl tavern-wood-bg border-2 border-tavern-gold-bright shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-tavern-gold/30 flex items-center justify-between bg-black/25">
          <h2 id="how-to-play-title" className="font-display font-extrabold text-xl text-tavern-gold-bright">
            คู่มือการเล่น MTG 5 สี — Arcane Tavern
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

        <div className="p-6 overflow-y-auto tavern-scroll space-y-5 text-sm text-tavern-parchment/90">
          <section className="space-y-1.5">
            <h3 className="font-bold text-base text-tavern-gold-bright">
              1. เป้าหมาย & มานา (20 Life / 1–10 Mana)
            </h3>
            <p className="leading-relaxed text-xs sm:text-sm">
              ผู้เล่นแต่ละฝ่ายเริ่มด้วย <strong className="text-rose-300">20 Life</strong> และ{' '}
              <strong className="text-sky-300">มานา 1/1</strong> (เพิ่มขึ้นเทิร์นละ 1 สูงสุด 10/10)
              ผู้เล่นคนที่สองได้รับ <strong className="text-amber-300">เหรียญทองนำโชค (The Coin)</strong>{' '}
              สำหรับเพิ่มมานาชั่วคราว 1 หน่วย และครีเจอร์ที่บาดเจ็บจะฟื้นฟูเลือดเต็มอัตโนมัติเมื่อจบเทิร์น!
            </p>
          </section>

          <section className="p-3.5 rounded-xl bg-black/30 border border-tavern-gold/35 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-tavern-gold-bright">
              <Swords className="w-4 h-4" />
              <span>2. ลำดับ 5 ขั้นตอนต่อเทิร์น (MTG Combat Phases)</span>
            </div>
            <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
              <li><strong>Main 1:</strong> ลง Creature, ร่าย Sorcery หรือ Instant</li>
              <li><strong>ประกาศบุก (Declare Attackers):</strong> เลือกครีเจอร์ที่พร้อมสั่งโจมตี (ตัวที่ไม่มี Vigilance จะถูก <strong>Tap เอียง</strong> และใช้บล็อกในเทิร์นศัตรูไม่ได้)</li>
              <li><strong>ประกาศบล็อก (Declare Blockers):</strong> ฝ่ายตั้งรับเลือกครีเจอร์ที่ยัง Untap เพื่อสกัดตัวบุก (สามารถส่งหลายตัวรุมบล็อก <strong>Multi-Block</strong> ตัวบุก 1 ตัวได้!)</li>
              <li><strong>หน้าต่าง Instant (Combat Tricks):</strong> ทั้งสองฝ่ายสามารถร่ายการ์ดประเภท <strong className="text-sky-300">Instant</strong> ก่อนคำนวณดาเมจต่อสู้!</li>
              <li><strong>Main 2 & Cleanup:</strong> ลงการ์ดเพิ่มหลังต่อสู้ แล้วจบเทิร์น (บัฟชั่วคราวหมดอายุ + ครีเจอร์ที่รอดฟื้นฟู Toughness เต็ม)</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="font-bold text-base text-tavern-gold-bright">
              3. คีย์เวิร์ดทั้งหมด (9 MTG Keywords)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {keywords.map((kw) => (
                <div
                  key={kw.name}
                  className="p-2.5 rounded-xl bg-black/30 border border-tavern-gold/25 space-y-1"
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs text-tavern-parchment">
                    {kw.icon}
                    <span>{kw.name}</span>
                  </div>
                  <p className="text-[11px] text-tavern-parchment/75 leading-snug">{kw.desc}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="p-3.5 rounded-xl bg-emerald-950/35 border border-emerald-500/40 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-emerald-300">
              <MousePointerClick className="w-4 h-4" />
              <span>วิธีควบคุม (Controls)</span>
            </div>
            <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
              <li><strong>ลากหรือคลิกการ์ดจากมือ</strong> เพื่อวางตำแหน่งครีเจอร์บนสนาม หรือร่าย Instant / Sorcery</li>
              <li><strong>ขั้นประกาศบุก:</strong> คลิกครีเจอร์ฝ่ายเราเพื่อสลับเลือกโจมตี หรือกด &quot;โจมตีทั้งหมด&quot;</li>
              <li><strong>ขั้นประกาศบล็อก:</strong> คลิกหรือลากครีเจอร์ฝ่ายเราไปยังตัวบุกของศัตรู (คลิกตัวที่กำลังบล็อกอยู่เพื่อยกเลิก)</li>
              <li><strong>คลิกขวา</strong> หรือกด <strong>Esc</strong> เพื่อยกเลิกการเล็งเป้าได้ทุกเมื่อ</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
