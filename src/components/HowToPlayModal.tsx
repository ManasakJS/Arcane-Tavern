import { useLocale } from '../i18n/Locale';
import React, { useEffect, useState } from 'react';
import {
  X,
  Wind, Crosshair, ChevronsUp, Zap, Eye, Heart, Skull, Flame, Sparkles, Droplet, AlertTriangle, Snowflake, Clock,
  Swords,
  MousePointerClick,
  Shield,
  Sun,
  Moon,
  Compass,
  Gem,
  Wifi,
  Smartphone,
} from '@/components/ArcaneIcons';
import { useGameStore } from '@/store/useGameStore';
import { RESOURCE_META } from '@/data/colors';
import { DECK_SIZE, END_TURN_HAND_LIMIT, MAX_MANA_PER_COLOR, STARTING_HERO_HP } from '@/engine/types';
import { MAX_COPIES_BY_RARITY } from '@/engine/deckRules';
import { GUIDE_KEYWORDS, GUIDE_STATUSES, GUIDE_BOARD_STATES, GUIDE_COLOR_GROUPS, type GuideEntry } from './gameGuide';

export const HowToPlayModal: React.FC = () => {
  const { t } = useLocale();
  const open = useGameStore((s) => s.howToPlayOpen);
  const setOpen = useGameStore((s) => s.setHowToPlayOpen);
  const [search,setSearch]=useState('');

  useEffect(() => {
    if (!open) {setSearch('');return;}
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  const keywords = Object.values(GUIDE_KEYWORDS).filter(kw=>kw.id!=='CHARGE');
  const statuses = [...Object.values(GUIDE_STATUSES), ...GUIDE_BOARD_STATES];
  const query = search.trim().toLocaleLowerCase();
  const matches = (entry:GuideEntry) => !query || [entry.name,entry.thai,entry.th,entry.en,entry.id].some(value=>value.toLocaleLowerCase().includes(query));
  const visibleStatuses=statuses.filter(matches), visibleKeywords=keywords.filter(matches);
  const groups=GUIDE_COLOR_GROUPS.map(group=>({...group,entries:group.entries.filter(matches)})).filter(group=>group.entries.length);
  const icons:Record<string,React.ReactNode>={
    FLYING:<Wind className="text-sky-300"/>,REACH:<Crosshair className="text-emerald-300"/>,TRAMPLE:<ChevronsUp className="text-lime-300"/>,
    FIRST_STRIKE:<Zap className="text-amber-300"/>,VIGILANCE:<Eye className="text-yellow-200"/>,LIFELINK:<Heart className="text-rose-300"/>,
    HEALING:<Heart className="text-amber-300"/>,HASTE:<Flame className="text-orange-300"/>,WALL:<Shield className="text-stone-300"/>,
    TITAN:<Shield className="text-cyan-300"/>,FINAL_TRIGGER:<Sparkles className="text-fuchsia-300"/>,ETB:<Sparkles className="text-indigo-300"/>,
    UNTIRING:<Sun className="text-cyan-300"/>,UNTAPPABLE:<Shield className="text-cyan-300"/>,ARMOR_PIERCE:<Swords className="text-stone-300"/>,
    DEATHTOUCH:<Skull className="text-violet-300"/>,INFLICT_BLEED:<Droplet className="text-rose-300"/>,INFLICT_POISON:<Skull className="text-emerald-300"/>,
    PREDATOR:<Crosshair className="text-emerald-300"/>,COMBO:<Sparkles className="text-amber-300"/>,
    poison:<Skull className="text-emerald-300"/>,bleeding:<Droplet className="text-rose-300"/>,laceration:<Swords className="text-rose-300"/>,
    burn:<Flame className="text-orange-300"/>,wet:<Droplet className="text-sky-300"/>,freeze:<Snowflake className="text-cyan-300"/>,
    sleep:<Clock className="text-indigo-300"/>,wear:<AlertTriangle className="text-amber-200"/>,vulnerable:<Crosshair className="text-rose-300"/>,
    weakened:<Swords className="text-violet-300"/>,bloodMark:<Droplet className="text-rose-300"/>,spore:<Sparkles className="text-emerald-300"/>,
    armor:<Shield className="text-sky-300"/>,tapped:<Clock className="text-slate-300"/>,
  };
  const cards=(entries:GuideEntry[],columns:string)=>(
    <div className={`grid grid-cols-1 ${columns} gap-2`}>
      {entries.map(entry=><article key={entry.id} data-guide-entry={entry.id}
        className="p-2.5 rounded-xl bg-black/30 border border-tavern-gold/25 space-y-1 min-w-0">
        <h4 className="font-bold text-xs text-tavern-parchment break-words flex items-center gap-1.5"><span className="shrink-0 [&>svg]:w-3.5 [&>svg]:h-3.5" aria-hidden="true">{icons[entry.id]??<Sparkles className="text-tavern-gold-bright"/>}</span>{t(`${entry.name} (${entry.thai})`,entry.name)}</h4>
        <p className="text-xs text-tavern-parchment/80 leading-relaxed break-words">{t(entry.th,entry.en)}</p>
      </article>)}
    </div>
  );
  const colorClasses:Record<string,string>={WHITE:'border-amber-200/50 text-amber-200',GREEN:'border-emerald-500/50 text-emerald-300',BLUE:'border-sky-500/50 text-sky-300',BLACK:'border-violet-500/50 text-violet-300',RED:'border-rose-500/50 text-rose-300',YELLOW:'border-yellow-500/50 text-yellow-200',GRAY:'border-slate-400/50 text-slate-200'};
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
          >{t("คู่มือการเล่น Project Arcane TCG", "Project Arcane TCG — Game Guide")}</h2>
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
          <p className="text-xs text-tavern-parchment/80">{t('กฎปัจจุบันของเกม • ข้อความและข้อยกเว้นเฉพาะการ์ดมีผลเหนือกฎทั่วไป','Current game rules • Specific card text and exceptions take precedence over general rules.')}</p>
          {/* 1. Life, Armor & 7-Color Mana */}
          <section className="space-y-2">
            <h3 className="font-bold text-base text-tavern-gold-bright flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-sky-300" />
              <span>{t("1. พลังชีวิต 40, เกราะ และมานา 7 สี", "1. 40 Life, Armor & Seven Mana Colors")}</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-black/30 border border-tavern-gold/30 space-y-1">
                <div className="font-bold text-rose-300">{t(`${STARTING_HERO_HP} Life และระบบเกราะ (ไม่ฮีลตอนจบเทิร์น)`, `${STARTING_HERO_HP} Life & Armor (no end-turn healing)`)}</div>
                <p className="leading-relaxed text-tavern-parchment/85">{t("ฮีโร่เริ่มเกมด้วย")} <strong>{STARTING_HERO_HP} Life</strong>.{' '}
                  {t("ดาเมจบนครีเจอร์จะค้างข้ามเทิร์นและไม่ฟื้นฟูเองตอนจบเทิร์น ต้องใช้สกิลหรือทรัพยากรฟื้นฟู!", "Damage on creatures persists across turns. Use abilities or resources to heal them.")}</p>
              </div>
              <div className="p-3 rounded-xl bg-black/30 border border-tavern-gold/30 space-y-1">
                <div className="font-bold text-sky-300">{t("มานา 7 สี: เหลือง ขาว ฟ้า ดำ แดง เขียว เทา","7 mana colors: Yellow, White, Blue, Black, Red, Green, Gray")}</div>
                <p className="leading-relaxed text-tavern-parchment/85">{t("มานาแยก 7 สี (สูงสุด") + " "}<strong>{t(`${MAX_MANA_PER_COLOR} ต่อสี (ก่อนผลการ์ด)`,`${MAX_MANA_PER_COLOR} per color before card effects`)}</strong>{t(") ช่วงต้นเทิร์นเข้าสู่")}{' '}
                  <strong>Mana Pick</strong>{" " + t("เพื่อเลือกเพิ่มลูกแก้วมานา: รอบ 1–9 เพิ่ม")}{' '}
                  <strong>+1</strong>{t(", รอบ 10–19") + " "}<strong>+2</strong>{t(", รอบ 20–29")}{' '}
                  <strong>+3</strong>{t(", รอบ 30+") + " "}<strong>+4</strong>{" " + t("เติมมานาตามค่าสูงสุดตอนเริ่มเทิร์น; กำหนดสีตามค่าร่าย (ไร้สีคือจ่ายด้วยสีใดก็ได้ ไม่ใช่มานาสีที่ 8)","Mana refills to your maximum at turn start. Generic costs can be paid with any mana color; they are not an eighth color.")}</p>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-black/30 border border-tavern-gold/30 text-xs space-y-1">
              <h4 className="font-bold text-amber-200">{t('เด็คและการ์ดบนมือ','Deck & hand')}</h4>
              <p>{t(`เด็ค ${DECK_SIZE} ใบ • Common ${MAX_COPIES_BY_RARITY.COMMON}, Rare ${MAX_COPIES_BY_RARITY.RARE}, Epic ${MAX_COPIES_BY_RARITY.EPIC}, Legendary ${MAX_COPIES_BY_RARITY.LEGENDARY} ใบต่อชื่อ • จั่วเกิน ${END_TURN_HAND_LIMIT} ได้ แต่จบเทิร์นต้องเลือกทิ้งให้เหลือ ${END_TURN_HAND_LIMIT} (เว้นแต่ผลการ์ด) • จั่วจากเด็คว่างจะเสีย HP แบบ Fatigue เพิ่มขึ้นทีละครั้ง`,`Deck: ${DECK_SIZE} cards. Copies per card: Common ${MAX_COPIES_BY_RARITY.COMMON}, Rare ${MAX_COPIES_BY_RARITY.RARE}, Epic ${MAX_COPIES_BY_RARITY.EPIC}, Legendary ${MAX_COPIES_BY_RARITY.LEGENDARY}. Draw above ${END_TURN_HAND_LIMIT}, discard down at end turn unless a card changes the limit. Empty-deck draws cause increasing Fatigue damage.`)}</p>
              <p>{t('การ์ด Retired ไม่สามารถจัดเด็คหรือเปิดจากแพ็กได้; Token/การ์ดสร้างพิเศษรับผ่านเอฟเฟกต์ที่ระบุ','Retired cards cannot be added to decks or opened in packs; tokens and generated cards come from specified effects.')}</p>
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
                <strong>{t("1 ช่อง Field ต่อฝั่ง:")}</strong>{" " + t("วางการ์ด Field เพื่อใช้ Aura และสกิลตามการ์ด (ลง Field ใหม่จะแทนที่อันเดิมตามกฎ) ปัจจุบันฉากสนามใช้วิหารหลัก ไม่เปลี่ยนภูมิประเทศตาม Field","Field cards grant their printed Aura and abilities; a new Field replaces the previous one by rule. The current arena retains the main temple scene rather than changing biome.")}</li>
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
                <strong>{t("Chess Clock 15:00 & เทิร์นละ 1:30:")}</strong>{" " + t("แต่ละฝ่ายมีเวลารวม 15 นาทีและแถบเตือนเทิร์น 1:30; โหมดบอทหยุดระหว่างดูคู่มือ/สุสาน/แอนิเมชัน แต่ PvP ใช้เวลาจากเซิร์ฟเวอร์","Each side has 15 minutes and a 1:30 turn guideline. Bot mode pauses while viewing the guide/graveyard or playing animations; PvP uses the server clock.")}</li>
              <li>
                <strong>Mana Pick → Main 1 → Declare Attackers → Blockers → Combat Tricks → Main 2:</strong>{" " + t("Creature / Field / Sorcery ร่ายใน Main ของเรา; Instant ใช้ใน Main หรือ Combat Tricks เมื่อได้สิทธิ์ จากนั้นแก้ผลต่อสู้และ Main 2 ก่อนจบเทิร์น","Play Creature / Field / Sorcery in your Main phases. Instants also work during Combat Tricks with priority. Resolve combat, then Main 2 and end turn.")}</li>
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
              <p className="leading-relaxed text-tavern-parchment/85">{t("ทุกครั้งที่การ์ดลง") + " "}<strong>{t("สุสาน")}</strong>{" " + t("ที่มีสิทธิ์ให้ทรัพยากร จะให้ทรัพยากรตามสีการ์ด ไม่ใช่ทุกกรณีที่การ์ดลงสุสาน เช่น การนำออกจากเกมไม่ใช่การลงสุสาน","Eligible cards entering a graveyard grant their color resource; not every graveyard entry is eligible, and exile is not a graveyard entry.")}</p>
              <p>{t("เมื่อการ์ดมีสิทธิ์ให้ทรัพยากร ใช้ค่าร่ายบนการ์ด: 0–7 ได้ 1, 8–11 ได้ 2, 12–15 ได้ 3, 16–19 ได้ 4, 20–23 ได้ 5, 24–29 ได้ 6, ตั้งแต่ 30 ได้ 7", "For eligible cards, use printed cost: 0–7 grants 1, 8–11 grants 2, 12–15 grants 3, 16–19 grants 4, 20–23 grants 5, 24–29 grants 6, and 30 or more grants 7.")}</p>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="font-bold text-base text-tavern-gold-bright">{t('การใช้ทรัพยากรพื้นฐาน','Base resource actions')}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Object.values(RESOURCE_META).map(meta=><div key={meta.id} className="p-2 rounded-lg bg-black/25 border border-tavern-gold/25 text-xs">
                <h4 className="font-bold" style={{color:meta.accentColor}}>{meta.nameEn} · {t(meta.name,meta.nameEn)}</h4>
                <p>{t(meta.description, ({
                  YELLOW:'Spend 2 Scrap: grant your hero +2 Armor. Once per turn.',
                  GREEN:'Spend 1 Fertilizer: grant an allied creature +1 ATK. Twice per turn.',
                  BLUE:'Spend 1 Water Drop: grant an allied creature +1 HP and +1 max HP. Twice per turn.',
                  RED:'Spend 1 Flame: deal 1 damage to a creature or enemy hero. Twice per turn (hero once).',
                  BLACK:'Spend 2 Corpses: draw 1 and your hero takes 2 damage. Once per turn.',
                  WHITE:'Spend 2 Light: heal your hero 2 HP, within max HP. Once per turn.',
                  GRAY:'Spend 2 Time: add 10s to your match clock. Once per turn.',
                })[meta.color])}</p>
              </div>)}
            </div>
            <p className="text-xs text-tavern-parchment/70">{t('ค่าปกติอาจเปลี่ยนตาม Field / การ์ด / ตัวปรับแต่งของแมตช์', 'Base values may be modified by fields, cards, or match modifiers.')}</p>
          </section>

          {/* Searchable current glossary */}
          <section className="space-y-2">
            <label htmlFor="guide-keyword-search" className="block font-bold text-tavern-gold-bright">{t('ค้นหาสถานะ คีย์เวิร์ด และกลไก','Search statuses, keywords and mechanics')}</label>
            <div className="flex gap-2">
              <input id="guide-keyword-search" type="search" value={search} onChange={e=>setSearch(e.currentTarget.value)}
                placeholder={t('เช่น Burn, Soul Harvest, คำสาบาน','e.g. Burn, Soul Harvest, Oath')}
                className="min-w-0 flex-1 p-2.5 rounded-lg bg-black/40 border border-tavern-gold/40 text-tavern-parchment focus:outline-none focus:ring-2 focus:ring-amber-300"/>
              {search&&<button type="button" onClick={()=>setSearch('')} className="rounded-lg border border-tavern-gold/45 px-3 min-h-11">{t('ล้าง','Clear')}</button>}
            </div>
            {query&&<p role="status" className="text-xs text-tavern-parchment/80">{t(`พบ ${visibleStatuses.length+visibleKeywords.length+groups.reduce((n,g)=>n+g.entries.length,0)} รายการ`,`${visibleStatuses.length+visibleKeywords.length+groups.reduce((n,g)=>n+g.entries.length,0)} results`)}</p>}
          </section>
          {!!visibleStatuses.length&&<section className="space-y-2">
            <h3 className="font-bold text-base text-tavern-gold-bright">{t('6. สถานะและสภาพของการ์ด','6. Statuses & board states')} ({statuses.length})</h3>
            {cards(visibleStatuses,'sm:grid-cols-2')}
          </section>}
          {!!visibleKeywords.length&&<section className="space-y-2">
            <h3 className="font-bold text-base text-tavern-gold-bright">{t('7. คีย์เวิร์ดหลัก','7. Core keywords')} ({keywords.length})</h3>
            {cards(visibleKeywords,'sm:grid-cols-3')}
          </section>}
          {!!groups.length&&<section className="space-y-3">
            <h3 className="font-bold text-base text-tavern-gold-bright">{t('8. กลไกเฉพาะสีและชุดการ์ด','8. Color & card-set mechanics')}</h3>
            {groups.map(group=><div key={group.id} className={`border rounded-xl p-2.5 space-y-2 ${colorClasses[group.id]}`}>
              <h4 className="font-bold text-sm">{t(group.th,group.en)}</h4>
              {cards(group.entries,'sm:grid-cols-2')}
            </div>)}
          </section>}
          {query&&!visibleStatuses.length&&!visibleKeywords.length&&!groups.length&&<p className="text-sm text-tavern-parchment/75">{t('ไม่พบคำที่ค้นหา','No matching entries')}</p>}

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
                  <strong>Quick Match:</strong>{" " + t("PvP รับทอง: เข้าสู่ระบบ เลือกเด็คที่ผ่านกฎ 40 ใบ แล้วค้นหาคู่แข่งอัตโนมัติโดยไม่ต้องใส่รหัสห้อง", "Ranked PvP: sign in, select a valid 40-card deck, then find an opponent without a room code.")}</li>
                <li>
                  <strong>{t("Private Room: เล่นกับเพื่อน","Private Room: play with friends")}</strong>{" " + t("สร้างห้องแล้วส่งรหัสให้เพื่อน (เว็บปัจจุบัน 12 ตัว; โหมดเซิร์ฟเวอร์เดิม 6 ตัว) หรือกรอกรหัสเพื่อเข้าร่วม","Create a room and share its code (current web: 12 characters; legacy server mode: six), or enter the code to join.")}</li>
                <li>
                  <strong>{t("Reconnect (Ranked):","Reconnect (Ranked):")}</strong>{" " + t("เซิร์ฟเวอร์ Ranked เก็บแมตช์ให้กลับเข้าได้ภายใน 60 วินาทีเมื่อหลุด; ห้องเพื่อนใช้การเชื่อมต่ออีกแบบ","The Ranked server allows reconnecting to an interrupted match within 60 seconds; private rooms use a separate connection mode.")}</li>
                <li>
                  <strong>Turn Timer &amp; Fog-of-War:</strong>{" " + t("เซิร์ฟเวอร์คุมเวลาเทิร์น 90 วิ และ Combat Tricks / Mulligan 30 วิ ตามการตั้งค่าแมตช์; ซ่อนมือคู่แข่ง ดู Ping ในการต่อสู้ Ranked","Server controls the 90s turn and 30s Combat Tricks / Mulligan timers under default settings. Opponent hand is hidden; Ranked battles show Ping.")}</li>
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
