import { useLocale } from '../i18n/Locale';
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
  Snowflake,
  Clock,
} from '@/components/ArcaneIcons';
import { useGameStore } from '@/store/useGameStore';

export const HowToPlayModal: React.FC = () => {
  const { t } = useLocale();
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
      name: t("Flying (บิน)"),
      desc: t("บล็อกได้เฉพาะครีเจอร์ที่มี Flying หรือ Reach เท่านั้น"),
      icon: <Wind className="w-3.5 h-3.5 text-sky-300" />,
    },
    {
      name: t("Reach (สอยอากาศ)"),
      desc: t("สามารถบล็อกครีเจอร์ที่มี Flying ได้"),
      icon: <Crosshair className="w-3.5 h-3.5 text-emerald-300" />,
    },
    {
      name: t("Trample (เหยียบย่ำ)"),
      desc: t("ดาเมจส่วนเกินจากการบล็อกทะลุถึงฮีโร่ แต่ดาเมจส่วนนี้ไม่ทำให้ติด Bleeding", "Excess damage spills over to the defending hero but cannot apply Bleeding."),
      icon: <ChevronsUp className="w-3.5 h-3.5 text-lime-300" />,
    },
    {
      name: t("First Strike (จู่โจมก่อน)"),
      desc: t("ทำดาเมจต่อสู้ก่อน ถ้าศัตรูตายจะไม่โดนสวนกลับ"),
      icon: <Zap className="w-3.5 h-3.5 text-amber-300" />,
    },
    {
      name: t("Vigilance (เฝ้าระวัง — Flank เท่านั้น)"),
      desc: t("สั่งโจมตีได้โดยไม่เหนื่อยล้า ทำงานเฉพาะเมื่ออยู่ช่องริม (0 หรือ 6)", "Can attack without becoming exhausted. Only active in a Flank slot (0 or 6)."),
      icon: <Eye className="w-3.5 h-3.5 text-yellow-200" />,
    },
    {
      name: t("Lifelink (ดูดเลือด)"),
      desc: t("ดาเมจที่ทำได้จะฟื้นฟู Life ให้ผู้ควบคุมเท่ากัน"),
      icon: <Heart className="w-3.5 h-3.5 text-rose-300" />,
    },
    {
      name: t("Healing (ฟื้นฟู)", "Healing"),
      desc: t("เมื่อโจมตีหรือบล็อก ครีเชอร์นี้ฟื้น HP ตัวเองครึ่งหนึ่งของดาเมจที่ทำถึง HP ปัดลง และไม่ฟื้นหากได้รับดาเมจถึงตาย", "After dealing combat damage, this creature heals itself for half the HP damage dealt, rounded down. It cannot heal if it took lethal damage."),
      icon: <Heart className="w-3.5 h-3.5 text-amber-300" />,
    },
    {
      name: t("Haste (ฉับพลัน)"),
      desc: t("โจมตีและกดใช้สกิล Tap ได้ทันทีในเทิร์นที่ลงสนาม"),
      icon: <Flame className="w-3.5 h-3.5 text-orange-300" />,
    },
    {
      name: t("Wall (กำแพง)"),
      desc: t("ไม่สามารถสั่งโจมตีได้ แต่ยังคงสามารถบล็อกการโจมตีได้"),
      icon: <Shield className="w-3.5 h-3.5 text-stone-300" />,
    },
    {
      name: t("Healing (ฟื้นฟู)"),
      desc: t("สายฟื้นฟูและเพิ่ม Max HP (ฟื้นฟูไม่เกิน Max HP เว้นแต่มีผลเพิ่ม Max HP)"),
      icon: <Heart className="w-3.5 h-3.5 text-amber-200" />,
    },
    {
      name: t("Final Trigger (เสียงสุดท้าย)"),
      desc: t("ความสามารถทำงานอัตโนมัติทันทีเมื่อครีเจอร์นี้ถูกทำลาย"),
      icon: <Sparkles className="w-3.5 h-3.5 text-fuchsia-300" />,
    },
    {
      name: t("Untiring (ไม่รู้จักเหน็ดเหนื่อย)"),
      desc: t("ป้องกันสถานะ Sleep เมื่อสนามเปลี่ยนช่วงเวลากลางวัน/กลางคืน"),
      icon: <Sun className="w-3.5 h-3.5 text-cyan-300" />,
    },
  ];

  const statuses = [
    {
      name: t("Poison (พิษนับถอยหลัง)"),
      desc: t("นับถอยหลัง 3 เทิร์น — สแต็กเพิ่มจะย่นเวลาให้เร็วขึ้น และสังหารทันทีเมื่อครบกำหนดตอนจบเทิร์น"),
      icon: <Skull className="w-3.5 h-3.5 text-emerald-300" />,
    },
    {
      name: t("Bleeding → Laceration (เลือดไหล → ฉีกขาด)"),
      desc: t("แต่ละสแต็กล็อกดาเมจ ⅓ ของดาเมจจริงตอนใส่ หรือ ⅓ ของ ATK หากสกิลอิง ATK ปัดลงขั้นต่ำ 1 (เวทที่ระบุดาเมจไว้ใช้ตามข้อความการ์ด) ใช้แล้วหาย: โจมตี บล็อก หรือ Tap; ฮีโร่โดนเมื่อจบเทิร์นตัวเอง ครบ 4 สแต็กจะรวมดาเมจทั้ง 4 แล้วบวก 2 ทะลุเกราะทันที ถ้าเพิ่งติดระหว่างบล็อกไม่ทริกเกอร์ตอนกลับเป็น Tap", "Each stack snapshots one third of damage dealt, or one third of ATK for ATK-based abilities. Round down (minimum 1); spells with an explicit amount use their listed value. Attack, block or tap consumes stacks; heroes consume them at the end of their own turn. Four stacks immediately deal their combined damage plus 2 through Armor. Returning to tapped from the block that inflicted Bleeding does not trigger it."),
      icon: <Droplet className="w-3.5 h-3.5 text-rose-300" />,
    },
    {
      name: t("Burn → Combustion (เผาไหม้เรียลไทม์)"),
      desc: t("สแต็กละ 3 ติ๊ก ติ๊กละ 1 ดาเมจทุก 15 วินาทีในเทิร์นของฝ่ายที่ติด และทุก 10 วินาทีในเทิร์นอีกฝั่ง สลับเทิร์นไม่รีเซ็ตนาฬิกาแต่ละฝั่ง ครบ 4 สแต็กปะทุเป็นดาเมจจากติ๊กที่เหลือ +2 (สูงสุด 14 ก่อนตัวคูณ) แล้วกัน Burn ซ้ำเฉพาะเป้าหมายนั้นจนจบเทิร์นของฝ่ายที่ติดครบ 5 เทิร์น", "Each stack has three shared ticks of 1 damage: every 15 seconds on the affected side’s turn and every 10 seconds on the other side’s turn. Partial clocks carry over separately. Four stacks combust for remaining ticks +2 (14 maximum before modifiers), then block Burn on that target until the affected side ends five turns."),
      icon: <Flame className="w-3.5 h-3.5 text-orange-300" />,
    },
    {
      name: t("Wet & Freeze (เปียกน้ำ & แช่แข็ง)"),
      desc: t("Wet อยู่ 2 เทิร์นแยกอายุรายสแต็ก ไม่เพิ่มโอกาสแช่แข็ง Freeze อยู่ 1 เทิร์นขึ้นไป ห้ามโจมตี บล็อก หรือใช้สกิล Tap ทั้งคู่นับเฉพาะเทิร์นของฝ่ายที่ติด เมื่อ Freeze ครบเทิร์นแรก คิดดาเมจ 2 ต่อ Wet 1 สแต็ก แล้วลบ Wet ที่ใช้ทันที", "Wet lasts two owner turns per stack and does not increase the chance of Freeze. Freeze prevents attacking, blocking and tap abilities for at least one owner turn; reapplying extends it. After the first frozen owner turn, deal 2 per Wet stack and consume those stacks immediately."),
      icon: <Snowflake className="w-3.5 h-3.5 text-cyan-300" />,
    },
    {
      name: t("Sleep (หลับจากเปลี่ยนวัน/คืน)"),
      desc: t("เกิดเมื่อสนามสลับ Day/Night ทุก 10 เทิร์น (ห้ามโจมตี 1 เทิร์น เว้นแต่มี Untiring)"),
      icon: <Clock className="w-3.5 h-3.5 text-indigo-300" />,
    },
    {
      name: t("Combat Wear (สึกหรอถาวร)"),
      desc: t("ATK หรือ DEF สึกหรอหลังโจมตีหรือบล็อกตามการ์ด โทเคนทุกตัวที่เป็นสีเหลืองหรือถูกสร้างจากการ์ดเหลืองจะมีสึกหรอ หากไม่กำหนดค่าไว้จะสุ่มแยกแต่ละตัว: −1/0 หรือ 0/−1", "Combat can permanently reduce ATK or DEF. Every Yellow token and every token summoned by a Yellow card has Combat Wear. Where unspecified, each token independently rolls −1/0 or 0/−1."),
      icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-200" />,
    },
    {
      name: t("เปราะบาง (Vulnerable)", "Vulnerable"),
      desc: t("ครีเชอร์รับดาเมจสองเท่า ไม่มีผลต่อฮีโร่", "Creatures take double damage; heroes are unaffected."),
      icon: <Crosshair className="w-3.5 h-3.5 text-rose-200" />,
    },
    {
      name: t("อ่อนกำลัง (Weakened)", "Weakened"),
      desc: t("หาร ATK หลังบัฟและดีบัฟด้วย 2 ปัดลง แต่ไม่ลดต่ำกว่า 1 เมื่อหมดสถานะจะคืนค่าตามปกติ", "Halve current ATK after modifiers, round down, and do not reduce it below 1. Other modifiers are retained when the status expires."),
      icon: <Swords className="w-3.5 h-3.5 text-purple-200" />,
    },
    {
      name: t("วิวัฒนาการ (Evolution)", "Evolution"),
      desc: t("เปลี่ยนร่างครีเชอร์และอัปเดตสแตตกับเอฟเฟกต์ตามเงื่อนไขบนการ์ด", "Transforms a creature and updates its stats and effects according to the card’s rules."),
      icon: <Sparkles className="w-3.5 h-3.5 text-amber-200" />,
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
          >{t("คู่มือการเล่น Project Arcane TCG — อารีน่า 3D, 7 สี & Chess Clock")}</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t("ปิดคู่มือการเล่น")}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center p-1.5 rounded-lg bg-tavern-wood-light border border-tavern-gold/40 text-tavern-parchment hover:text-white flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto tavern-scroll space-y-5 text-sm text-tavern-parchment/90">
          {/* 1. Life, Armor & 7-Color Mana */}
          <section className="space-y-2">
            <h3 className="font-bold text-base text-tavern-gold-bright flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-sky-300" />
              <span>{t("1. พลังชีวิต 40, เกราะ และมานา 7 สี", "1. 40 Life, Armor & Seven Mana Colors")}</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-black/30 border border-tavern-gold/30 space-y-1">
                <div className="font-bold text-rose-300">{t("40 Life และระบบเกราะ (ไม่ฮีลตอนจบเทิร์น)", "40 Life & Armor (no end-turn healing)")}</div>
                <p className="leading-relaxed text-tavern-parchment/85">{t("ฮีโร่เริ่มเกมด้วย")} <strong>40 Life</strong>.{' '}
                  {t("ดาเมจบนครีเจอร์จะค้างข้ามเทิร์นและไม่ฟื้นฟูเองตอนจบเทิร์น ต้องใช้สกิลหรือทรัพยากรฟื้นฟู!", "Damage on creatures persists across turns. Use abilities or resources to heal them.")}</p>
              </div>
              <div className="p-3 rounded-xl bg-black/30 border border-tavern-gold/30 space-y-1">
                <div className="font-bold text-sky-300">{t("ลูกแก้วมานา 7 สี (Y / W / U / B / R / G / C)")}</div>
                <p className="leading-relaxed text-tavern-parchment/85">{t("มานาแยก 7 สี (สูงสุด") + " "}<strong>{t("40 ต่อสี")}</strong>{t(") ช่วงต้นเทิร์นเข้าสู่")}{' '}
                  <strong>Mana Pick</strong>{" " + t("เพื่อเลือกเพิ่มลูกแก้วมานา: รอบ 1–9 เพิ่ม")}{' '}
                  <strong>+1</strong>{t(", รอบ 10–19") + " "}<strong>+2</strong>{t(", รอบ 20–29")}{' '}
                  <strong>+3</strong>{t(", รอบ 30+") + " "}<strong>+4</strong>{" " + t("และระบบจ่ายมานาให้อัตโนมัติ!")}</p>
              </div>
            </div>
          </section>

          {/* 2. 8-Slot Battlefield & Field Biomes */}
          <section className="p-3.5 rounded-xl bg-black/30 border border-cyan-400/35 space-y-1.5">
            <h3 className="font-bold text-sm text-cyan-300 flex items-center gap-1.5">
              <Compass className="w-4 h-4" />
              <span>{t("2. สนามรบ 3D (7 ช่องครีเจอร์ + 1 ช่อง Field ต่อฝั่ง)")}</span>
            </h3>
            <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
              <li>
                <strong>{t("7 ช่องครีเจอร์ (Lane 0–6):")}</strong>{" " + t("ช่องริมซ้าย-ขวาสุด (0, 6) คือ")}{' '}
                <strong className="text-cyan-200">Flank</strong>{" " + t("(เปิดใช้ Vigilance), ช่องตรงกลาง (3) คือ")}{' '}
                <strong className="text-amber-200">Center</strong>{" " + t("และการวางข้างกันเปิดใช้")}{' '}
                <strong>Adjacent Aura</strong>
              </li>
              <li>
                <strong>{t("1 ช่อง Field ต่อฝั่ง:")}</strong>{" " + t("วางการ์ด Field เพื่อเปลี่ยนภูมิประเทศ 3D (Ocean, Volcano, Forest, Citadel, Sanctuary, Necropolis, Chronos) พร้อม Field Aura และสกิลเปิดใช้งาน (ลง Field ใหม่จะแทนที่อันเดิมทันที)")}</li>
            </ul>
          </section>

          {/* 3. Turn Phases & Chess Clock */}
          <section className="p-3.5 rounded-xl bg-black/30 border border-tavern-gold/35 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-tavern-gold-bright">
              <Swords className="w-4 h-4" />
              <span>{t("3. ลำดับเทิร์น (Turn Phases) & นาฬิกา 15:00")}</span>
            </div>
            <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
              <li>
                <strong>{t("Chess Clock 15:00 & เทิร์นละ 1:30:")}</strong>{" " + t("แต่ละฝ่ายมีเวลารวม 15 นาทีและแถบเตือนเทิร์น 1:30 (สีเหลือง ≤30วิ, สีแดง ≤20วิ) — หยุดอัตโนมัติระหว่างดูคู่มือ/สุสาน/แอนิเมชัน")}</li>
              <li>
                <strong>Mana Pick → Main 1 → Declare Attackers → Blockers → Combat Tricks → Main 2:</strong>{" " + t("ร่ายการ์ด, สั่งโจมตี, รุมบล็อก และสลับใช้ Instant ก่อนคำนวณดาเมจ")}</li>
            </ul>
          </section>

          {/* 4. Day / Night & Graveyard Resources */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-black/30 border border-amber-400/35 space-y-1">
              <div className="font-bold text-amber-200 flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-amber-300" />
                <Moon className="w-3.5 h-3.5 text-indigo-300" />
                <span>{t("4. วัฏจักร 10 เทิร์น Day / Night & Sleep")}</span>
              </div>
              <p className="leading-relaxed text-tavern-parchment/85">{t("สนามจะสลับระหว่าง") + " "}<strong>{t("Day (กลางวัน)")}</strong>{" " + t("และ") + " "}<strong>{t("Night (กลางคืน)")}</strong>{' '}{t("อัตโนมัติทุกๆ") + " "}<strong>{t("10 เทิร์น")}</strong>{" " + t("ครีเจอร์ที่ไม่มี Untiring จะติด") + " "}<strong>{t("Sleep 1 เทิร์น")}</strong>{' '}{t("(เวทสลับวัน/คืนมีคูลดาวน์ 2 รอบ)")}</p>
            </div>
            <div className="p-3 rounded-xl bg-black/30 border border-purple-400/35 space-y-1">
              <div className="font-bold text-purple-200 flex items-center gap-1.5">
                <Gem className="w-3.5 h-3.5 text-cyan-300" />
                <span>{t("5. ทรัพยากรสุสาน 7 ชนิด (Graveyard Resources)")}</span>
              </div>
              <p className="leading-relaxed text-tavern-parchment/85">{t("ทุกครั้งที่การ์ดลง") + " "}<strong>{t("สุสาน")}</strong>{" " + t("จะแปลงเป็นทรัพยากรตามสีการ์ด (Scrap, Light, Water Drop, Corpse, Flame, Fertilizer, Time) เพื่อกดใช้เสริมเกราะ ฮีล บัฟ ยิงดาเมจ จั่วการ์ด หรือเพิ่มเวลาได้!")}</p>
              <p>{t("เมื่อการ์ดมีสิทธิ์ให้ทรัพยากร ใช้ค่าร่ายบนการ์ด: ต่ำกว่า 8 ใช้กฎเดิม, 8–11 ได้ 2, 12–15 ได้ 3, 16–19 ได้ 4, 20–23 ได้ 5, 24–29 ได้ 6, ตั้งแต่ 30 ได้ 7", "For eligible cards, use printed cost: below 8 is unchanged, 8–11 grants 2, 12–15 grants 3, 16–19 grants 4, 20–23 grants 5, 24–29 grants 6, and 30 or more grants 7.")}</p>
            </div>
          </section>

          {/* 5. Statuses & Combat Wear */}
          <section className="space-y-2">
            <h3 className="font-bold text-base text-tavern-gold-bright">{t("6. สถานะและการสึกหรอ", "6. Statuses & Combat Wear")}</h3>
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
            <h3 className="font-bold text-base text-tavern-gold-bright">{t("7. คีย์เวิร์ดทั้งหมด (")}{keywords.length} Keywords)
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
              <span>{t("วิธีควบคุม (Controls)")}</span>
            </div>
            <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
              <li>
                <strong>{t("ลากการ์ดจากมือลงช่อง (Lane 0–6)")}</strong>{" " + t("หรือคลิกการ์ดเพื่อเลือกเป้า / กำหนดค่า X / วาง Field")}</li>
              <li>
                <strong>{t("ปุ่ม \"ใช้สกิล\" & แถบทรัพยากรสุสาน:")}</strong>{" " + t("กดหรือลากจากแถบทรัพยากรสุสานไปที่เป้าหมายได้ทันที")}</li>
              <li>
                <strong>{t("ขั้นประกาศบุก / บล็อก:")}</strong>{" " + t("คลิกครีเจอร์ฝ่ายเราเพื่อเลือกโจมตี หรือลาก/คลิกเพื่อบล็อกตัวบุก")}</li>
              <li>
                <strong>{t("คลิกขวา")}</strong>{" " + t("หรือกด") + " "}<strong>Esc</strong>{" " + t("เพื่อยกเลิกการเล็งเป้าได้ทุกเมื่อ")}</li>
            </ul>
          </section>

          {/* Online PvP & Mobile/Tablet PWA */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-cyan-950/30 border border-cyan-400/45 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-cyan-300">
                <Wifi className="w-4 h-4" />
                <span>{t("โหมดแบทเทิลออนไลน์ (Online PvP)")}</span>
              </div>
              <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
                <li>
                  <strong>Quick Match:</strong>{" " + t("จับคู่กับผู้เล่นออนไลน์ รองรับพรีเซ็ต 33 เด็คและเด็คจัดเอง เด็คละ 40 ใบ", "Match with an online player using one of 33 presets or a custom deck, 40 cards per deck.")}</li>
                <li>
                  <strong>{t("Private Room 6 หลัก:")}</strong>{" " + t("สร้างห้องส่วนตัวรับรหัส 6 ตัวส่งให้เพื่อน หรือกรอกรหัสเพื่อเข้าร่วมห้องทันที")}</li>
                <li>
                  <strong>{t("Reconnect 60 วินาที:")}</strong>{" " + t("หากเน็ตหลุดหรือรีเฟรชหน้า ระบบจะต่อกลับเข้าแมตช์เดิมให้อัตโนมัติภายใน 60 วินาที")}</li>
                <li>
                  <strong>Turn Timer &amp; Fog-of-War:</strong>{" " + t("เซิร์ฟเวอร์คุมเวลาเทิร์น (60 วิ / 25 วิช่วง Combat) และซ่อนการ์ดบนมือคู่ต่อสู้อย่างปลอดภัย")}</li>
              </ul>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-400/45 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-amber-300">
                <Smartphone className="w-4 h-4" />
                <span>{t("การเล่นบนมือถือ & แท็บเล็ต (PWA)")}</span>
              </div>
              <ul className="text-xs space-y-1 list-disc list-inside text-tavern-parchment/85">
                <li>
                  <strong>Tap-to-Inspect:</strong>{" " + t("แตะการ์ดบนมือ ครีเจอร์บนสนาม หรือ Field เพื่อเปิดแผ่นดูรายละเอียดและกดปุ่ม") + " "}<em>{t("ร่ายการ์ด / โจมตี / บล็อก / ใช้สกิล")}</em>
                </li>
                <li>
                  <strong>{t("ลากขึ้นเพื่อร่าย:")}</strong>{" " + t("บนหน้าจอสัมผัสสามารถลากการ์ดจากมือขึ้นเหนือสนามเพื่อวางช่องหรือเล็งเป้าได้ทันที")}</li>
                <li>
                  <strong>Portrait &amp; Landscape:</strong>{" " + t("ปรับเลย์เอาต์อัตโนมัติทั้งแนวตั้ง (Portrait) และแนวนอนบนมือถือ (Compact Landscape)")}</li>
                <li>
                  <strong>{t("ติดตั้งเป็นแอป (PWA):")}</strong>{" " + t("เลือก") + " "}<em>Add to Home Screen</em>{" " + t("บน iOS/Android เพื่อเล่นเต็มหน้าจอเหมือนแอปเกม")}</li>
              </ul>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
