import type { ColorIdentityDefinition, ManaColor, TargetRequirement } from '../engine/types';

export const MANA_COLORS: Record<ManaColor, ColorIdentityDefinition> = {
  YELLOW: {
    id: 'YELLOW',
    name: 'เหลือง',
    nameEn: 'Yellow',
    aiTitle: 'แม่ทัพปราการสุริยัน (AI)',
    subtitle: 'นักรบมนุษย์ การสึกหรอ เกราะ และการต่อสู้ทางกายภาพ',
    themeColor: '#eab308',
    frameGradient: 'linear-gradient(135deg, #422006 0%, #a16207 55%, #facc15 100%)',
    accentColor: '#fde047',
    starterDeckId: 'yellow_deck',
    emblem: 'shield',
  },
  WHITE: {
    id: 'WHITE',
    name: 'ขาว',
    nameEn: 'White',
    aiTitle: 'อัครเทวทูตแห่งแสง (AI)',
    subtitle: 'ทวยเทพ การฟื้นฟูชีวิต เพิ่ม Max HP และความสงบกลางวัน',
    themeColor: '#e2e8f0',
    frameGradient: 'linear-gradient(135deg, #334155 0%, #94a3b8 55%, #f8fafc 100%)',
    accentColor: '#fef9c3',
    starterDeckId: 'white_deck',
    emblem: 'sun',
  },
  BLUE: {
    id: 'BLUE',
    name: 'ฟ้า',
    nameEn: 'Blue',
    aiTitle: 'จอมเวทกระแสน้ำ (AI)',
    subtitle: 'เปียกน้ำ แช่แข็ง เร่งมานา และสลับค่าสถานะ',
    themeColor: '#0284c7',
    frameGradient: 'linear-gradient(135deg, #0c2638 0%, #1d4ed8 55%, #38bdf8 100%)',
    accentColor: '#38bdf8',
    starterDeckId: 'blue_deck',
    emblem: 'frost',
  },
  BLACK: {
    id: 'BLACK',
    name: 'ดำ',
    nameEn: 'Black',
    aiTitle: 'จ้าวรัตติกาล (AI)',
    subtitle: 'เสี่ยงแลกเลือด เสียงสุดท้าย และพลังแห่งรัตติกาล',
    themeColor: '#7e22ce',
    frameGradient: 'linear-gradient(135deg, #181024 0%, #581c87 55%, #a855f7 100%)',
    accentColor: '#a855f7',
    starterDeckId: 'black_deck',
    emblem: 'shadow',
  },
  RED: {
    id: 'RED',
    name: 'แดง',
    nameEn: 'Red',
    aiTitle: 'ขุนศึกเพลิงผลาญ (AI)',
    subtitle: 'เผาไหม้ต่อเนื่อง ระเบิดเพลิง และจู่โจมฉับพลัน',
    themeColor: '#dc2626',
    frameGradient: 'linear-gradient(135deg, #450a0a 0%, #991b1b 55%, #ef4444 100%)',
    accentColor: '#ef4444',
    starterDeckId: 'red_deck',
    emblem: 'fireball',
  },
  GREEN: {
    id: 'GREEN',
    name: 'เขียว',
    nameEn: 'Green',
    aiTitle: 'ผู้พิทักษ์ป่าใหญ่ (AI)',
    subtitle: 'อสูรยักษ์ จ้าวเวหา และพลังเหยียบย่ำ',
    themeColor: '#16a34a',
    frameGradient: 'linear-gradient(135deg, #0b291e 0%, #15803d 55%, #22c55e 100%)',
    accentColor: '#22c55e',
    starterDeckId: 'green_deck',
    emblem: 'wolf_leader',
  },
  GRAY: {
    id: 'GRAY',
    name: 'เทา',
    nameEn: 'Gray',
    aiTitle: 'ผู้เฝ้ามองกาลเวลา (AI)',
    subtitle: 'ควบคุมเวลา เฟสหายตัว มังกร และจักรกลอนาคต',
    themeColor: '#64748b',
    frameGradient: 'linear-gradient(135deg, #0f172a 0%, #475569 55%, #cbd5e1 100%)',
    accentColor: '#cbd5e1',
    starterDeckId: 'gray_deck',
    emblem: 'hourglass',
  },
};

export interface ResourceMeta {
  color: ManaColor;
  id: string;
  name: string;
  nameEn: string;
  cost: number;
  maxUsesPerTurn: number;
  targetRequirement: TargetRequirement;
  description: string;
  icon: string;
  accentColor: string;
}

export const RESOURCE_META: Record<ManaColor, ResourceMeta> = {
  YELLOW: {
    color: 'YELLOW',
    id: 'scrap',
    name: 'อะไหล่',
    nameEn: 'Scrap',
    cost: 2,
    maxUsesPerTurn: 1,
    targetRequirement: 'NONE',
    description: 'จ่ายอะไหล่ 2 หน่วย: เพิ่ม Armor ให้ฮีโร่ฝ่ายตัวเอง +2 (ใช้ได้ 1 ครั้ง/เทิร์น)',
    icon: 'cog',
    accentColor: '#facc15',
  },
  GREEN: {
    color: 'GREEN',
    id: 'fertilizer',
    name: 'ปุ๋ย',
    nameEn: 'Fertilizer',
    cost: 1,
    maxUsesPerTurn: 2,
    targetRequirement: 'FRIENDLY_MINION',
    description: 'จ่ายปุ๋ย 1 หน่วย: เพิ่ม ATK +1 ให้สิ่งมีชีวิตฝ่ายตัวเอง 1 ตัว (ใช้ได้ 2 ครั้ง/เทิร์น)',
    icon: 'leaf',
    accentColor: '#4ade80',
  },
  BLUE: {
    color: 'BLUE',
    id: 'water_drop',
    name: 'หยดน้ำ',
    nameEn: 'Water Drop',
    cost: 1,
    maxUsesPerTurn: 2,
    targetRequirement: 'FRIENDLY_MINION',
    description: 'จ่ายหยดน้ำ 1 หน่วย: เพิ่ม HP +1 และ Max HP +1 ให้สิ่งมีชีวิตฝ่ายตัวเอง 1 ตัว (ใช้ได้ 2 ครั้ง/เทิร์น)',
    icon: 'droplet',
    accentColor: '#38bdf8',
  },
  RED: {
    color: 'RED',
    id: 'flame',
    name: 'เปลวไฟ',
    nameEn: 'Flame',
    cost: 1,
    maxUsesPerTurn: 2,
    targetRequirement: 'ANY_MINION',
    description: 'จ่ายเปลวไฟ 1 หน่วย: สร้างความเสียหาย 1 หน่วยแก่ครีเชอร์เป้าหมายหรือฮีโร่ศัตรู (ใช้ได้ 2 ครั้ง/เทิร์น และเล็งฮีโร่ได้ 1 ครั้ง)',
    icon: 'flame',
    accentColor: '#f87171',
  },
  BLACK: {
    color: 'BLACK',
    id: 'corpse',
    name: 'ซากศพ',
    nameEn: 'Corpse',
    cost: 2,
    maxUsesPerTurn: 1,
    targetRequirement: 'NONE',
    description: 'จ่ายซากศพ 2 หน่วย: จั่วการ์ด 1 ใบ และรับความเสียหาย 2 หน่วยแก่ฮีโร่ตัวเอง (ใช้ได้ 1 ครั้ง/เทิร์น)',
    icon: 'skull',
    accentColor: '#c084fc',
  },
  WHITE: {
    color: 'WHITE',
    id: 'light',
    name: 'แสง',
    nameEn: 'Light',
    cost: 2,
    maxUsesPerTurn: 1,
    targetRequirement: 'NONE',
    description: 'จ่ายแสง 2 หน่วย: ฟื้นฟู HP ฮีโร่ฝ่ายตัวเอง +2 (ไม่เกิน Max HP, ใช้ได้ 1 ครั้ง/เทิร์น)',
    icon: 'sparkles',
    accentColor: '#fef9c3',
  },
  GRAY: {
    color: 'GRAY',
    id: 'time',
    name: 'เวลา',
    nameEn: 'Time',
    cost: 2,
    maxUsesPerTurn: 1,
    targetRequirement: 'NONE',
    description: 'จ่ายเวลา 2 หน่วย: เพิ่มเวลาการแข่งขันของตัวเอง +10 วินาที (ใช้ได้ 1 ครั้ง/เทิร์น)',
    icon: 'hourglass',
    accentColor: '#cbd5e1',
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
    id: 'yw_bastion',
    name: 'ปราการศักดิ์สิทธิ์',
    nameEn: 'Sunward Bastion',
    colors: ['YELLOW', 'WHITE'],
    subtitle: 'ทัพนักรบเกราะเหล็ก ผสานการฟื้นฟูและเพิ่ม Max HP แห่งเทวทูต',
    accentColor: '#fde047',
    frameGradient: 'linear-gradient(135deg, #422006 0%, #a16207 55%, #f8fafc 100%)',
    signatureCardId: 'dec11-white-055',
  },
  {
    id: 'wu_aegis',
    name: 'อีจิสผู้พิทักษ์',
    nameEn: 'Aegis Conclave',
    colors: ['WHITE', 'BLUE'],
    subtitle: 'ฟื้นฟูยั่งยืน คุมจังหวะแช่แข็ง และจั่วการ์ดด้วยพลัง X',
    accentColor: '#7dd3fc',
    frameGradient: 'linear-gradient(135deg, #334155 0%, #0369a1 55%, #f8fafc 100%)',
    signatureCardId: 'dec11-blue-035',
  },
  {
    id: 'ub_abyss',
    name: 'ห้วงลึกนิรันดร์',
    nameEn: 'Abyssal Syndicate',
    colors: ['BLUE', 'BLACK'],
    subtitle: 'คุมสนามยามราตรี แช่แข็ง และเสียงสุดท้ายแห่งความตาย',
    accentColor: '#818cf8',
    frameGradient: 'linear-gradient(135deg, #082f49 0%, #4c1d95 55%, #38bdf8 100%)',
    signatureCardId: 'dec11-blue-038',
  },
  {
    id: 'br_bloodflame',
    name: 'โลหิตอัคคี',
    nameEn: 'Bloodflame Cult',
    colors: ['BLACK', 'RED'],
    subtitle: 'สังเวย HP และเผาไหม้ต่อเนื่อง ปิดเกมด้วยระเบิดเพลิง',
    accentColor: '#fb7185',
    frameGradient: 'linear-gradient(135deg, #2e0622 0%, #991b1b 55%, #a855f7 100%)',
    signatureCardId: 'dec12-black-032',
  },
  {
    id: 'rg_wildfire',
    name: 'พงไพรอัคคี',
    nameEn: 'Wildfire Clans',
    colors: ['RED', 'GREEN'],
    subtitle: 'อสูรยักษ์ Trample ผสานแผลฉกรรจ์และเปลวไฟเผาผลาญ',
    accentColor: '#fb923c',
    frameGradient: 'linear-gradient(135deg, #450a0a 0%, #15803d 55%, #f97316 100%)',
    signatureCardId: 'worldspine_behemoth',
  },
  {
    id: 'gw_sunfang',
    name: 'เขี้ยวสุริยัน',
    nameEn: 'Sunfang Order',
    colors: ['GREEN', 'WHITE'],
    subtitle: 'อสูรศักดิ์สิทธิ์แห่งป่าใหญ่ ฟื้นฟูพลังชีวิตและเกราะหมู่',
    accentColor: '#bef264',
    frameGradient: 'linear-gradient(135deg, #0b291e 0%, #a16207 55%, #4ade80 100%)',
    signatureCardId: 'dec11-white-051',
  },
  {
    id: 'yg_chronomech',
    name: 'จักรกลกาลเวลา',
    nameEn: 'Chronomech Vanguard',
    colors: ['YELLOW', 'GRAY'],
    subtitle: 'นักรบแห่งอนาคต ผสานเกราะเหล็กและเทคโนโลยีข้ามกาลเวลา',
    accentColor: '#cbd5e1',
    frameGradient: 'linear-gradient(135deg, #422006 0%, #475569 55%, #facc15 100%)',
    signatureCardId: 'dec12-gray-026',
  },
  {
    id: 'gg_primordial',
    name: 'อสูรดึกดำบรรพ์',
    nameEn: 'Primordial Epoch',
    colors: ['GREEN', 'GRAY'],
    subtitle: 'ไดโนเสาร์โบราณและมังกรข้ามมิติเวลาอันทรงพลัง',
    accentColor: '#6ee7b7',
    frameGradient: 'linear-gradient(135deg, #0b291e 0%, #334155 55%, #22c55e 100%)',
    signatureCardId: 'dec12-gray-031',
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
  return (['YELLOW', 'WHITE', 'BLUE', 'BLACK', 'RED', 'GREEN', 'GRAY'] as const).map(
    (color) => getColorDef(color),
  );
}

export function getStarterDeckForColor(color: ManaColor): string {
  return getColorDef(color).starterDeckId;
}

export function getResourceMeta(color: ManaColor): ResourceMeta {
  const meta = RESOURCE_META[color];
  if (!meta) {
    throw new Error(`Resource meta not found for color: "${color}"`);
  }
  return { ...meta };
}
