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
  Shield,
  Sun,
  Moon,
  Droplet,
  AlertTriangle,
  Compass,
  Gem,
  Wifi,
  Smartphone,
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
      desc: 'โจมตีและกดใช้สกิล Tap ได้ทันทีในเทิร์นที่ลงสนาม',
      icon: <Flame className="w-3.5 h-3.5 text-orange-300" />,
    },
    {
      name: 'ETB (เข้าสนาม)',
      desc: 'ความสามารถทำงานทันทีเมื่อลงครีเจอร์จากมือ',
      icon: <Sparkles className="w-3.5 h-3.5 text-indigo-300" />,
    },
  ];

  const statuses = [
    {
      name: 'Poison (พิษ)',
      desc: 'สร้างความเสียหายตอนจบเทิร์นตามสแต็ก (ทะลุเกราะ)',
      icon: <Skull className="w-3.5 h-3.5 text-emerald-300" />,
    },
    {
      name: 'Bleeding (เลือดไหล)',
      desc: 'เสีย HP ทุกครั้งที่ครีเจอร์นั้นสั่งโจมตีหรือบล็อก',
      icon: <Droplet className="w-3.5 h-3.5 text-rose-300" />,
    },
    {
      name: 'Laceration (บาดแผลฉกรรจ์)',
      desc: 'รับความเสียหายทุกชนิดแรงขึ้น +1 ต่อสแต็ก และลดผลฟื้นฟูเลือด',
      icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />,
    },
    {
      name: 'Combat Wear (สึกหรอ)',
      desc: 'พลังโจมตี/พลังชีวิตลดถาวรจากการเข้าปะทะ (เอกลักษณ์สายสีขาว)',
      icon: <Shield className="w-3.5 h-3.5 text-amber-100" />,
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
        className="max-w-4xl w-full max-h-[92dvh] rounded-3xl tavern-dialog tavern-wood-bg border-2 border-tavern-gold-bright shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-tavern-gold/30 flex items-center justify-between bg-black/25 gap-3">
          <h2
            id="how-to-play-title"
            className="font-display font-extrabold text-lg sm:text-xl text-tavern-gold-bright"
          >
            คู่มือการเล่น Arcane Tavern v3 — Online PvP, มือถือ &amp; MTG 5 สี
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="ปิดคู่มือการเล่น"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center p-1.5 rounded-lg bg-tavern-wood-light border border-tavern-gold/40 text-tavern-parchment hover:text-white flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto tavern-scroll space-y-5 text-sm text-tavern-parchment/90">
          {/* 1. Life, Armor & Multi-Color Mana */}
          <section className="space-y-2">
            <h3 className="font-bold text-base text-tavern-gold-bright flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-sky-300" />
              <span>1. พลังชีวิต 30 Life, เกราะ (Armor) &amp; มานาแยก 5 สี</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-black/30 border border-tavern-gold/30 space-y-1">
                <div className="font-bold text-rose-300">30 Life &amp; ระบบเกราะ (Armor)</div>
                <p className="leading-relaxed text-tavern-parchment/85">
                  ฮีโร่เริ่มเกมด้วย <strong>30 Life</strong> (ผู้เล่นคนที่สองได้รับ{' '}
                  <strong className="text-amber-300">เหรียญทองนำโชค</strong>)
                  ทั้งฮีโร่และครีเจอร์สามารถสะสมค่า <strong>Armor</strong>{' '}
                  เพื่อดูดซับดาเมจก่อนหัก HP จริง (ยกเว้นพิษที่ทะลุเกราะ)
                </p>
              </div>
              <div className="p-3 rounded-xl bg-black/30 border border-tavern-gold/30 space-y-1">
                <div className="font-bold text-sky-300">มานาแยก 5 สี &amp; Land Auto-Tap</div>
                <p className="leading-relaxed text-tavern-parchment/85">
                  มานาแยกตามสี (W/U/B/R/G สูงสุด <strong>40 ต่อสี</strong>) ช่วงต้นเทิร์นเข้าสู่{' '}
                  <strong>Mana Pick</strong> เพื่อเลือกเพิ่มแลนด์ประจำสี: รอบ 1–9 เพิ่ม{' '}
                  <strong>+1</strong>, รอบ 10–19 <strong>+2</strong>, รอบ 20–29{' '}
                  <strong>+3</strong>, รอบ 30+ <strong>+4</strong> และระบบจะ{' '}
                  <strong>Auto-Tap</strong> แลนด์ให้อัตโนมัติเมื่อร่ายการ์ด!
                </p>
              </div>
            </div>
          </section>

          {/* 2. 10-Slot Battlefield */}
          <section className="p-3.5 rounded-xl bg-black/30 border border-cyan-400/35 space-y-1.5">
            <h3 className="font-bold text-sm text-cyan-300 flex items-center gap-1.5">
              <Compass className="w-4 h-4" />
              <span>2. สนามรบ 10 ช่อง (7 ช่องครีเจอร์ + 3 ช่อง Relic)</span>
            </h3>
            <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
              <li>
                <strong>7 ช่องครีเจอร์ (Lane 0–6):</strong> ช่องริมซ้าย-ขวาสุด (0, 6) คือ{' '}
                <strong className="text-cyan-200">Flank</strong>, ช่องตรงกลาง (3) คือ{' '}
                <strong className="text-amber-200">Center</strong> และการวางข้างกันเปิดใช้{' '}
                <strong>Adjacent Aura</strong>
              </li>
              <li>
                <strong>3 ช่อง Relic:</strong> วางการ์ด Artifact/Relic ไว้หลังแนวรบเพื่อรับ{' '}
                <strong>Aura ต่อเนื่อง</strong> หรือกดปุ่ม <strong>ใช้สกิล</strong> บน Relic ได้
              </li>
            </ul>
          </section>

          {/* 3. Turn Phases */}
          <section className="p-3.5 rounded-xl bg-black/30 border border-tavern-gold/35 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-tavern-gold-bright">
              <Swords className="w-4 h-4" />
              <span>3. ลำดับ 6 ขั้นตอนต่อเทิร์น (Turn Phases)</span>
            </div>
            <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
              <li>
                <strong>Mana Pick:</strong> เลือก 1 ใน 5 สีเพื่อเพิ่มแลนด์ถาวร (เปิด{' '}
                <em>Auto-Pick สีหลัก</em> เพื่อเลือกให้อัตโนมัติได้)
              </li>
              <li>
                <strong>Main 1:</strong> ลง Creature (เลือกช่อง 0–6), วาง Relic, ร่าย Sorcery /
                Instant หรือกดใช้ <strong>Activated Ability</strong>
              </li>
              <li>
                <strong>Declare Attackers:</strong> เลือกครีเจอร์ที่พร้อมสั่งโจมตี (ตัวที่ไม่มี
                Vigilance จะถูก <strong>Tap เอียง -12°</strong>)
              </li>
              <li>
                <strong>Declare Blockers:</strong> ฝ่ายตั้งรับเลือกครีเจอร์ที่ยัง Untap เพื่อสกัดตัวบุก
                (รุมบล็อก Multi-Block ได้)
              </li>
              <li>
                <strong>Combat Tricks (Instant):</strong> ทั้งสองฝ่ายสลับกันร่าย{' '}
                <strong className="text-sky-300">Instant</strong> ก่อนคำนวณดาเมจ!
              </li>
              <li>
                <strong>Main 2 &amp; Cleanup:</strong> ลงการ์ดเพิ่มหลังปะทะ แล้วจบเทิร์น (เช็กพิษ,
                Relic จบเทิร์น, และฟื้นฟูเลือดครีเจอร์ที่รอดเต็ม)
              </li>
            </ul>
          </section>

          {/* 4. Day / Night, X-Costs & Graveyard */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-black/30 border border-amber-400/35 space-y-1">
              <div className="font-bold text-amber-200 flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-amber-300" />
                <Moon className="w-3.5 h-3.5 text-indigo-300" />
                <span>4. วัฏจักรกลางวัน / กลางคืน (Day / Night)</span>
              </div>
              <p className="leading-relaxed text-tavern-parchment/85">
                สลับระหว่าง <strong>Day (กลางวัน)</strong> และ <strong>Night (กลางคืน)</strong>{' '}
                ทุกๆ 2 รอบ การ์ดที่มีตรา Daybreak/Nightfall จะได้รับบัฟสแตท คีย์เวิร์ด ดูดเลือดแรงขึ้น
                หรือลดค่าร่าย X!
              </p>
            </div>
            <div className="p-3 rounded-xl bg-black/30 border border-purple-400/35 space-y-1">
              <div className="font-bold text-purple-200 flex items-center gap-1.5">
                <Gem className="w-3.5 h-3.5 text-cyan-300" />
                <span>5. ค่าร่าย X, สกิลเปิดใช้งาน &amp; สุสาน (Reanimate)</span>
              </div>
              <p className="leading-relaxed text-tavern-parchment/85">
                การ์ดที่มีสัญลักษณ์ <strong className="text-cyan-300">X</strong>{' '}
                สามารถเลื่อนกำหนดจำนวนมานาที่จะทุ่มจ่ายได้ การ์ดที่ตายจะถูกเก็บใน{' '}
                <strong>สุสาน (Graveyard)</strong> เพื่อคลิกดูหรือปลุกชีพกลับสนามด้วยเวทสายสีดำ!
              </p>
            </div>
          </section>

          {/* 5. Statuses & Combat Wear */}
          <section className="space-y-2">
            <h3 className="font-bold text-base text-tavern-gold-bright">
              6. สถานะผิดปกติ &amp; การสึกหรอ (Statuses &amp; Combat Wear)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {statuses.map((st) => (
                <div
                  key={st.name}
                  className="p-2.5 rounded-xl bg-black/30 border border-tavern-gold/25 space-y-1"
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs text-tavern-parchment">
                    {st.icon}
                    <span>{st.name}</span>
                  </div>
                  <p className="text-[11px] text-tavern-parchment/75 leading-snug">{st.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 6. Keywords */}
          <section className="space-y-2">
            <h3 className="font-bold text-base text-tavern-gold-bright">
              7. คีย์เวิร์ดทั้งหมด (9 MTG Keywords)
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

          {/* Controls */}
          <section className="p-3.5 rounded-xl bg-emerald-950/35 border border-emerald-500/40 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-emerald-300">
              <MousePointerClick className="w-4 h-4" />
              <span>วิธีควบคุม (Controls)</span>
            </div>
            <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
              <li>
                <strong>ลากการ์ดจากมือลงช่อง (Lane 0–6)</strong> หรือคลิกการ์ดเพื่อเลือกเป้า / กำหนดค่า X
              </li>
              <li>
                <strong>ปุ่ม &quot;ใช้สกิล&quot;:</strong> กดเหนือครีเจอร์หรือ Relic ที่มี Activated Ability
                เมื่อพร้อมใช้งาน
              </li>
              <li>
                <strong>ขั้นประกาศบุก / บล็อก:</strong> คลิกครีเจอร์ฝ่ายเราเพื่อเลือกโจมตี หรือลาก/คลิกเพื่อบล็อกตัวบุก
              </li>
              <li>
                <strong>คลิกขวา</strong> หรือกด <strong>Esc</strong> เพื่อยกเลิกการเล็งเป้าได้ทุกเมื่อ
              </li>
            </ul>
          </section>

          {/* Online PvP & Mobile/Tablet PWA */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-cyan-950/30 border border-cyan-400/45 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-cyan-300">
                <Wifi className="w-4 h-4" />
                <span>โหมดแบทเทิลออนไลน์ (Online PvP)</span>
              </div>
              <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
                <li>
                  <strong>Quick Match:</strong> กดจับคู่อัตโนมัติกับผู้เล่นที่ออนไลน์แบบเรียลไทม์ (รองรับทั้ง 10 เด็คมาตรฐานและ Custom Deck 30 ใบ)
                </li>
                <li>
                  <strong>Private Room 6 หลัก:</strong> สร้างห้องส่วนตัวรับรหัส 6 ตัวส่งให้เพื่อน หรือกรอกรหัสเพื่อเข้าร่วมห้องทันที
                </li>
                <li>
                  <strong>Reconnect 60 วินาที:</strong> หากเน็ตหลุดหรือรีเฟรชหน้า ระบบจะต่อกลับเข้าแมตช์เดิมให้อัตโนมัติภายใน 60 วินาที
                </li>
                <li>
                  <strong>Turn Timer &amp; Fog-of-War:</strong> เซิร์ฟเวอร์คุมเวลาเทิร์น (60 วิ / 25 วิช่วง Combat) และซ่อนการ์ดบนมือคู่ต่อสู้อย่างปลอดภัย
                </li>
              </ul>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-400/45 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-amber-300">
                <Smartphone className="w-4 h-4" />
                <span>การเล่นบนมือถือ &amp; แท็บเล็ต (PWA)</span>
              </div>
              <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
                <li>
                  <strong>Tap-to-Inspect:</strong> แตะการ์ดบนมือ ครีเจอร์บนสนาม หรือ Relic เพื่อเปิดแผ่นดูรายละเอียดและกดปุ่ม <em>ร่ายการ์ด / โจมตี / บล็อก / ใช้สกิล</em>
                </li>
                <li>
                  <strong>ลากขึ้นเพื่อร่าย:</strong> บนหน้าจอสัมผัสสามารถลากการ์ดจากมือขึ้นเหนือสนามเพื่อวางช่องหรือเล็งเป้าได้ทันที
                </li>
                <li>
                  <strong>Portrait &amp; Landscape:</strong> ปรับเลย์เอาต์อัตโนมัติทั้งแนวตั้ง (Portrait) และแนวนอนบนมือถือ (Compact Landscape)
                </li>
                <li>
                  <strong>ติดตั้งเป็นแอป (PWA):</strong> เลือก <em>Add to Home Screen</em> บน iOS/Android เพื่อเล่นเต็มหน้าจอเหมือนแอปเกม
                </li>
              </ul>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
