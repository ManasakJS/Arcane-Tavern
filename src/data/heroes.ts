import type { HeroClass, HeroClassDefinition } from '../engine/types';

export const HERO_CLASSES: Record<HeroClass, HeroClassDefinition> = {
  MAGE: {
    id: 'MAGE',
    name: 'จอมเวท',
    nameEn: 'Mage',
    aiTitle: 'จอมเวทโรงเตี๊ยม',
    subtitle: 'เจ้าแห่งเปลวเพลิงและเวทมนตร์อาร์เคน',
    themeColor: '#3b82f6',
    frameGradient: 'linear-gradient(135deg, #172554 0%, #1d4ed8 55%, #38bdf8 100%)',
    accentColor: '#60a5fa',
    starterDeckId: 'mage_starter',
    heroPower: {
      id: 'fireblast',
      name: 'ลูกไฟพิฆาต',
      nameEn: 'Fireblast',
      cost: 2,
      description: 'สร้างความเสียหาย 1 หน่วยแก่เป้าหมายใดก็ได้',
      targetRequirement: 'ANY',
      effectType: 'DAMAGE',
      amount: 1,
      vfxElement: 'fire',
    },
  },
  WARRIOR: {
    id: 'WARRIOR',
    name: 'นักรบ',
    nameEn: 'Warrior',
    aiTitle: 'ขุนศึกโรงเตี๊ยม',
    subtitle: 'เกราะเหล็กกล้าและการจู่โจมอันดุดัน',
    themeColor: '#dc2626',
    frameGradient: 'linear-gradient(135deg, #450a0a 0%, #991b1b 55%, #f59e0b 100%)',
    accentColor: '#f59e0b',
    starterDeckId: 'warrior_starter',
    heroPower: {
      id: 'armor_up',
      name: 'ตั้งโล่ป้องกัน',
      nameEn: 'Armor Up!',
      cost: 2,
      description: 'ได้รับเกราะป้องกัน (Armor) +2 หน่วย',
      targetRequirement: 'NONE',
      effectType: 'ARMOR',
      amount: 2,
      vfxElement: 'iron',
    },
  },
  PRIEST: {
    id: 'PRIEST',
    name: 'นักบวช',
    nameEn: 'Priest',
    aiTitle: 'นักบวชโรงเตี๊ยม',
    subtitle: 'ผู้พิทักษ์แห่งแสงและการฟื้นฟูพลังชีวิต',
    themeColor: '#eab308',
    frameGradient: 'linear-gradient(135deg, #3a2e0d 0%, #854d0e 55%, #fef08a 100%)',
    accentColor: '#fde047',
    starterDeckId: 'priest_starter',
    heroPower: {
      id: 'lesser_heal',
      name: 'ฟื้นฟูแสงศักดิ์สิทธิ์',
      nameEn: 'Lesser Heal',
      cost: 2,
      description: 'ฟื้นฟูพลังชีวิต 2 หน่วยแก่เป้าหมายใดก็ได้',
      targetRequirement: 'ANY',
      effectType: 'HEAL',
      amount: 2,
      vfxElement: 'holy',
    },
  },
};

export function getHeroClassDef(heroClass: HeroClass): HeroClassDefinition {
  const def = HERO_CLASSES[heroClass];
  if (!def) {
    throw new Error(`Hero class not found: "${heroClass}"`);
  }
  return {
    ...def,
    heroPower: { ...def.heroPower },
  };
}

export function getAllHeroClasses(): HeroClassDefinition[] {
  return (['MAGE', 'WARRIOR', 'PRIEST'] as const).map((heroClass) =>
    getHeroClassDef(heroClass),
  );
}
