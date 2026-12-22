import type {CardInstance} from './types';

export const CARRION_RAT = 'ccr-black-040';
export const GRAVE_MIASMA = 'ccr-black-042';
export const SPIRIT_POT = 'ccr-black-088';
export const PUPPETEER = 'dec12-black-020';
export const GRAVE_SKELETON = 'dec12-black-002';
export const WRATHBOUND = 'core-refresh-blk-020';

export const blackNecropolisCost=(uses=0)=>[2,4,8,10][Math.min(3,Math.max(0,uses))]!;

export const harvestCastLimit = (id:string) => id===CARRION_RAT || id===SPIRIT_POT ? 2 : 1;

// Explicit creature IDs independent of mana color. A living vampire hunter or
// animal does not become Undead merely by having a Purple mana pip or name.
const undeadAndDarkness = new Set([
 'skeleton_token','abyssal_martyr','vampire_initiate','crypt_boneweaver','shadow_reaper',
 'dreadlord_malakor','ccr-black-018','ccr-black-022','ccr-black-047','ccr-black-062',
 'ccr-black-063','ccr-black-092',WRATHBOUND,
 'dec12-black-002','dec12-black-003','dec12-black-007','dec12-black-011','dec12-black-012',
 PUPPETEER,'dec12-black-032','dec12-black-3201','dec12-black-3202','dec12-black-033',
 'black-v2-skeleton-titan','black-v2-054','black-v2-102','black-v2-105','black-v2-106','black-v2-107','black-v2-130','black-v2-131','black-v2-132','black-v2-133','black-v2-134','black-v2-158','dec12-black-035','dec12-black-038','dec12-black-043','dec12-black-044','dec12-black-045',
 'dec12-black-046','dec12-black-047','dec12-black-050','dec12-black-053','dec12-black-054',
 'dec12-black-055','dec12-black-056','dec12-black-058','dec12-black-059','dec12-black-060',
 'dec12-black-061','dec12-black-062','dec12-black-063','dec12-black-080','dec12-black-086','manor-v2-005','dec13-purple-002','manor-v2-013','manor-v2-014','manor-v2-060',
 'dec12-purple-eresa-night','dec13-purple-001','dec13-purple-003','dec13-purple-004',
 'dec13-purple-006','dec13-purple-007','dec13-purple-009','dec13-purple-011',
 'dec13-purple-018','dec13-purple-030','dec13-purple-034','dec13-purple-035','dec13-purple-036',
 'ex-black-021','ex-multi-020',
]);
export const isUndeadOrDarkness=(id:string)=>undeadAndDarkness.has(id);
export const potBurialDormant=(card:CardInstance)=>card.cardId===SPIRIT_POT && !card.potBuriedWithoutCast;
