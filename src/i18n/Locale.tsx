import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { CardDefinition } from '../engine/types';
import cardDescriptions from './card-descriptions.en.json';
import cardDetails from './card-details.en.json';
import menu from './menu.en.json';

export type Locale = 'th' | 'en';
export const localeKey = 'arcane-ui-language';
const labels: Readonly<Record<string, string>> = { ...menu, ...cardDetails };
const descriptions: Readonly<Record<string, string>> = cardDescriptions;
const resourceNamesEn: Readonly<Record<string, string>> = {
  อะไหล่: 'Scrap',
  ปุ๋ย: 'Fertilizer',
  หยดน้ำ: 'Water Drop',
  เปลวไฟ: 'Flame',
  ซากศพ: 'Corpse',
  แสง: 'Light',
  เวลา: 'Time',
};
const dynamicEnPatterns: ReadonlyArray<[RegExp, (...groups: string[]) => string]> = [
  [
    /^ไม่สามารถทำลายการ์ดระดับ (.+) ได้ \(จำกัดสูงสุด (.+)\)$/,
    (_, rarity, maxRarity) => `Cannot destroy ${rarity} cards (max ${maxRarity}).`,
  ],
  [
    /^ไม่สามารถทำลายยูนิตค่าร่าย (\d+) ได้ \(จำกัดค่าร่ายสูงสุด (\d+)\)$/,
    (_, cost, maxCost) => `Cannot destroy a ${cost}-cost unit (max cost ${maxCost}).`,
  ],
  [
    /^เป้าหมายต้องมี HP ปัจจุบันไม่เกิน (\d+)$/,
    (_, hp) => `Target must have ${hp} current HP or less.`,
  ],
  [
    /^เป้าหมายต้องมี ATK ปัจจุบันตั้งแต่ (\d+) ขึ้นไป$/,
    (_, atk) => `Target must have at least ${atk} current ATK.`,
  ],
  [
    /^เป้าหมายต้องติดสถานะ (.+)$/,
    (_, status) => `Target must have the ${status} status.`,
  ],
  [
    /^เป้าหมายต้องติดอย่างน้อยหนึ่งสถานะ: (.+)$/,
    (_, statuses) => `Target must have at least one status: ${statuses}.`,
  ],
  [
    /^เป้าหมายต้องมี ([A-Z_]+)$/,
    (_, keyword) => `Target must have ${keyword}.`,
  ],
  [
    /^ยังไม่สามารถเปลี่ยนช่วงเวลากลางวัน\/กลางคืนได้ \(คูลดาวน์อีก (\d+) รอบ\)$/,
    (_, rounds) =>
      `Cannot change Day/Night yet (${rounds} ${rounds === '1' ? 'round' : 'rounds'} cooldown remaining).`,
  ],
  [
    /^ใช้ทรัพยากร (.+) ครบจำนวนต่อเทิร์นแล้ว$/,
    (_, name) => `Reached the per-turn limit for ${resourceNamesEn[name] ?? name}.`,
  ],
  [
    /^ทรัพยากร (.+) ไม่เพียงพอ \(ต้องการ (\d+)\)$/,
    (_, name, cost) => `Not enough ${resourceNamesEn[name] ?? name} (requires ${cost}).`,
  ],
];

function translateDynamicEn(th: string): string | null {
  for (const [pattern, format] of dynamicEnPatterns) {
    const match = pattern.exec(th);
    if (match) return format(...match);
  }
  return null;
}

export const translate = (locale: Locale, th: string, en?: string) => {
  if (locale !== 'en') return th;
  if (en !== undefined) return en;
  if (Object.prototype.hasOwnProperty.call(labels, th)) return labels[th];
  return translateDynamicEn(th) ?? th;
};

const blockedCreatureArmorTextIds = new Set(['ex-white-015','ex-white-024','ex-gray-015','ex-gray-026','ex-multi-001','ex-multi-018','ex-multi-023','ex-neutral-011','ex-neutral-026','dec13-ember-004']);
export function cardText(locale: Locale, card: CardDefinition) {
  return {
    name: locale === 'en' ? card.nameEn || card.name : card.name,
    description: (locale === 'en'
      ? card.descriptionEn ?? (Object.prototype.hasOwnProperty.call(descriptions, card.id)
        ? descriptions[card.id] : card.description)
      : card.description) + (blockedCreatureArmorTextIds.has(card.id)
        ? (locale==='en'?'\n⚠ Disabled: ordinary Armor grants to creatures.':'\n⚠ ปิดใช้เฉพาะผลมอบเกราะธรรมดาแก่ครีเชอร์')
        : ''),
  };
}

const LocaleContext = createContext<{ locale: Locale; setLocale: (locale: Locale) => void }>({
  locale: 'th', setLocale: () => {},
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(() => {
    try { return localStorage.getItem(localeKey) === 'en' ? 'en' : 'th'; }
    catch { return 'th'; }
  });
  useEffect(() => {
    document.documentElement.lang = locale;
    try { localStorage.setItem(localeKey, locale); } catch { /* session only */ }
  }, [locale]);
  return <LocaleContext.Provider value={{ locale, setLocale }}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const { locale, setLocale } = useContext(LocaleContext);
  return { locale, setLocale, t: (th: string, en?: string) => translate(locale, th, en) };
}
