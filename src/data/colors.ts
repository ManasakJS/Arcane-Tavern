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

export interface LandInfo {
  name: string;
  nameEn: string;
  emblem: string;
}

export const LAND_INFO: Record<ManaColor, LandInfo> = {
  WHITE: {
    name: 'ทุ่งราบสุริยัน',
    nameEn: 'Plains',
    emblem: 'sun',
  },
  BLUE: {
    name: 'เกาะธารอาร์เคน',
    nameEn: 'Island',
    emblem: 'frost',
  },
  BLACK: {
    name: 'หนองบึงรัตติกาล',
    nameEn: 'Swamp',
    emblem: 'shadow',
  },
  RED: {
    name: 'ขุนเขาอัคคี',
    nameEn: 'Mountain',
    emblem: 'fireball',
  },
  GREEN: {
    name: 'ป่าดงพงไพร',
    nameEn: 'Forest',
    emblem: 'wolf_leader',
  },
};

export interface GuildPairMeta {
  id: string;
  name: string;
  nameEn: string;
  colors: [ManaColor, ManaColor];
  subtitle: string;
  accentColor: string;
  frameGradient: string;
  signatureCardId: string;
}

export const GUILD_PAIRS: GuildPairMeta[] = [
  {
    id: 'wu_aegis',
    name: 'อีจิสผู้พิทักษ์',
    nameEn: 'Aegis Conclave',
    colors: ['WHITE', 'BLUE'],
    subtitle: 'เกราะเหล็กเวท แท็ปควบคุม และจั่วการ์ดด้วยพลัง X',
    accentColor: '#7dd3fc',
    frameGradient: 'linear-gradient(135deg, #422006 0%, #0369a1 55%, #f5e6b3 100%)',
    signatureCardId: 'aegis_archmage',
  },
  {
    id: 'ub_abyss',
    name: 'ห้วงลึกนิรันดร์',
    nameEn: 'Abyssal Syndicate',
    colors: ['BLUE', 'BLACK'],
    subtitle: 'คุมสนามยามราตรี สูบพลังชีวิต และปลุกชีพจากสุสาน',
    accentColor: '#818cf8',
    frameGradient: 'linear-gradient(135deg, #082f49 0%, #4c1d95 55%, #38bdf8 100%)',
    signatureCardId: 'abyssal_tideweaver',
  },
  {
    id: 'br_bloodflame',
    name: 'โลหิตอัคคี',
    nameEn: 'Bloodflame Cult',
    colors: ['BLACK', 'RED'],
    subtitle: 'สังเวยกองทัพ เผาผลาญฉับพลัน และกระหน่ำดาเมจไม่หยุดยั้ง',
    accentColor: '#fb7185',
    frameGradient: 'linear-gradient(135deg, #2e0622 0%, #991b1b 55%, #a855f7 100%)',
    signatureCardId: 'bloodflame_reaver',
  },
  {
    id: 'rg_wildfire',
    name: 'พงไพรอัคคี',
    nameEn: 'Wildfire Clans',
    colors: ['RED', 'GREEN'],
    subtitle: 'เร่งมานาไว อสูร Trample ยักษ์ใหญ่ และสถานะบาดแผลฉกรรจ์',
    accentColor: '#fb923c',
    frameGradient: 'linear-gradient(135deg, #450a0a 0%, #15803d 55%, #f97316 100%)',
    signatureCardId: 'wildfire_behemoth',
  },
  {
    id: 'gw_sunfang',
    name: 'เขี้ยวสุริยัน',
    nameEn: 'Sunfang Order',
    colors: ['GREEN', 'WHITE'],
    subtitle: 'จัดทัพกลางสนาม เสริมเกราะหมู่ และอสูรศักดิ์สิทธิ์แห่งแสง',
    accentColor: '#bef264',
    frameGradient: 'linear-gradient(135deg, #0b291e 0%, #a16207 55%, #4ade80 100%)',
    signatureCardId: 'sunfang_warden',
  },
];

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
