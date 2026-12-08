import type { ColorIdentityDefinition, ManaColor } from '../engine/types';

export const MANA_COLORS: Record<ManaColor, ColorIdentityDefinition> = {
  WHITE: {
    id: 'WHITE',
    name: 'แสงสว่าง',
    nameEn: 'White',
    aiTitle: 'ภาคีแห่งแสง (AI)',
    subtitle: 'พลรบพิทักษ์ ทัพทหาร และพลังรักษาชีวิต',
    themeColor: '#eab308',
    frameGradient: 'linear-gradient(135deg, #422006 0%, #a16207 55%, #f5e6b3 100%)',
    accentColor: '#f5e6b3',
    starterDeckId: 'white_deck',
    emblem: 'sun',
  },
  BLUE: {
    id: 'BLUE',
    name: 'อาร์เคน',
    nameEn: 'Blue',
    aiTitle: 'จอมเวทกระแสน้ำ (AI)',
    subtitle: 'จ้าวเวหา การแท็ปควบคุม และจั่วการ์ด',
    themeColor: '#0284c7',
    frameGradient: 'linear-gradient(135deg, #0c2638 0%, #1d4ed8 55%, #38bdf8 100%)',
    accentColor: '#38bdf8',
    starterDeckId: 'blue_deck',
    emblem: 'frost',
  },
  BLACK: {
    id: 'BLACK',
    name: 'ความมืด',
    nameEn: 'Black',
    aiTitle: 'จ้าวรัตติกาล (AI)',
    subtitle: 'พิษสังหาร ดูดพลังชีวิต และเวททำลายล้าง',
    themeColor: '#7e22ce',
    frameGradient: 'linear-gradient(135deg, #181024 0%, #581c87 55%, #a855f7 100%)',
    accentColor: '#a855f7',
    starterDeckId: 'black_deck',
    emblem: 'shadow',
  },
  RED: {
    id: 'RED',
    name: 'เปลวเพลิง',
    nameEn: 'Red',
    aiTitle: 'ขุนศึกเพลิงผลาญ (AI)',
    subtitle: 'จู่โจมฉับพลัน สายฟ้าฟาด และเผาผลาญ',
    themeColor: '#dc2626',
    frameGradient: 'linear-gradient(135deg, #450a0a 0%, #991b1b 55%, #ef4444 100%)',
    accentColor: '#ef4444',
    starterDeckId: 'red_deck',
    emblem: 'fireball',
  },
  GREEN: {
    id: 'GREEN',
    name: 'พงไพร',
    nameEn: 'Green',
    aiTitle: 'ผู้พิทักษ์ป่าใหญ่ (AI)',
    subtitle: 'เร่งมานา อสูรยักษ์ และพลังเหยียบย่ำ',
    themeColor: '#16a34a',
    frameGradient: 'linear-gradient(135deg, #0b291e 0%, #15803d 55%, #22c55e 100%)',
    accentColor: '#22c55e',
    starterDeckId: 'green_deck',
    emblem: 'wolf_leader',
  },
};

export function getColorDef(color: ManaColor): ColorIdentityDefinition {
  const def = MANA_COLORS[color];
  if (!def) {
    throw new Error(`Mana color not found: "${color}"`);
  }
  return { ...def };
}

export function getAllColors(): ColorIdentityDefinition[] {
  return (['WHITE', 'BLUE', 'BLACK', 'RED', 'GREEN'] as const).map((color) =>
    getColorDef(color),
  );
}

export function getStarterDeckForColor(color: ManaColor): string {
  return getColorDef(color).starterDeckId;
}
