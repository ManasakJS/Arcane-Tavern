import type { CardDefinition, CardRarity, ManaColor } from '@/engine/types';
import raw from './source-cards.json';
import clears from './clear-cards.json';

const palette = {
  เหลือง: ['YELLOW', 'gold', '#e5b658'],
  เขียว: ['GREEN', 'nature', '#55b477'],
  ฟ้า: ['BLUE', 'frost', '#5ecbee'],
  แดง: ['RED', 'fire', '#ef704f'],
  ขาว: ['WHITE', 'holy', '#eee3c9'],
  ดำ: ['BLACK', 'shadow', '#9764cc'],
  เทา: ['GRAY', 'temporal', '#acbfd1'],
} as const;
export const glojoColors = Object.values(palette).map(p => p[0]);
export const glojoRarities = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY'] as const;
const rarityCopies: Record<CardRarity,number> = { COMMON:4, RARE:3, EPIC:2, LEGENDARY:1 };

export const reviewCards = [...raw,...clears].map(entry => {
  if (!Object.hasOwnProperty.call(palette, entry.color)) throw Error(`Unknown GLOJO color: ${entry.id}`);
  const [color, theme, accentColor] = palette[entry.color as keyof typeof palette];
  const rarity = entry.rank.toUpperCase() as CardRarity;
  if (!glojoRarities.includes(rarity) || entry.copies !== rarityCopies[rarity]) throw Error(`Invalid GLOJO rarity: ${entry.id}`);
  const pendingTiming = entry.type.startsWith('เวท');
  const type = entry.type === 'Creature' ? 'CREATURE' : entry.type === 'Instant' ? 'INSTANT' : 'SORCERY';
  // Source specifies total cost and color, not an exact colored-pip split.
  const pips = Math.min(1, entry.cost);
  const card: CardDefinition = {
    id:entry.id.toLowerCase(),name:entry.name,nameEn:entry.name,description:entry.effect,
    cost:entry.cost, manaCost:{colored:{[color]:pips},generic:entry.cost-pips},
    color,colors:[color],rarity,type,keywords:[],targetRequirement:'NONE',effects:[],
    collectible:false,art:{theme,accentColor,emblem:theme,bgGradient:`linear-gradient(160deg,${accentColor} 0%,#1d1626 82%)`},
    ...(entry.atk !== null && entry.hp !== null ? {attack:entry.atk,health:entry.hp} : {}),
  };
  return { card, copyLimit:entry.copies, pendingTiming, set:entry.set, note:entry.note, source:entry.source };
});
export function filterReviewCards(color: ManaColor | '', rarity: CardRarity | '', query: string) {
  const q = query.trim().toLowerCase();
  return reviewCards.filter(({card}) => (!color || card.color === color) && (!rarity || card.rarity === rarity) &&
    (!q || card.name.toLowerCase().includes(q) || card.id.includes(q)));
}
