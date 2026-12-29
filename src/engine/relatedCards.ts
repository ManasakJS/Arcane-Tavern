import { findCardDef, getAllCards, getCollectibleCards } from './cardRegistry';
import { hiddenLegacyCardIds } from './deckVisibility';
import {XINGLING_COMBO_IDS,XINGLING_DISCIPLE_IDS,XINGLING_MANUAL_ID,XINGLING_CATACLYSM_ID,GBR_SWORD} from './gbrBlueIds';
import { ERESA_DAY, ERESA_NIGHT, LEVIATHAN_ID, LEVIATHAN_PIECES } from './glojoConfirmed';
import { EVANGELINE, EVANGELINE_DAY, VALERIAN_DAY } from './purpleEvangeline';
import type { CardDefinition, CardEffect } from './types';

export type RelatedCardRole =
  | 'SUMMON'
  | 'HAND'
  | 'DECK'
  | 'GRAVEYARD'
  | 'TRANSFORM';

export interface RelatedCardEntry {
  card: CardDefinition;
  role: RelatedCardRole;
  count?: number;
  noteTh?: string;
  noteEn?: string;
}

export interface RelatedCardPool {
  id: string;
  titleTh: string;
  titleEn: string;
  pickNoteTh?: string;
  pickNoteEn?: string;
  cards: CardDefinition[];
}

export interface RelatedCardGroup {
  id: string;
  titleTh: string;
  titleEn: string;
  subtitleTh?: string;
  subtitleEn?: string;
  direct: RelatedCardEntry[];
  pools: RelatedCardPool[];
}

export interface CardRelatedInfo {
  groups: RelatedCardGroup[];
}

const VALERIAN_NIGHT = 'dec12-black-086';
const GRAVE_SKELETON = 'dec12-black-002';
const SKELETON_TITAN = 'black-v2-skeleton-titan';
const MANOR_DISH_IDS = [
  'dec12-black-085',
  'dec12-black-082',
  'dec12-black-084',
  'dec12-black-083',
] as const;
const VAMPIRE_PET_IDS = [
  'ccr-black-062',
  'ccr-black-019',
  'ex-black-004',
  'black-v2-107',
  'black-v2-132',
  'black-v2-133',
] as const;
const DAY_NIGHT_PAIRS: ReadonlyArray<{
  nightId: string;
  dayId: string;
}> = [
  { nightId: VALERIAN_NIGHT, dayId: VALERIAN_DAY },
  { nightId: EVANGELINE, dayId: EVANGELINE_DAY },
  { nightId: ERESA_NIGHT, dayId: ERESA_DAY },
];

function resolveCard(cardId: string): CardDefinition | undefined {
  const def = findCardDef(cardId);
  if (!def || def.retired || hiddenLegacyCardIds.has(def.id)) return undefined;
  return def;
}

function sortCardsByCost(cards: readonly CardDefinition[]): CardDefinition[] {
  return [...cards].sort(
    (a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'th'),
  );
}

function getManorRewardPool(parity: 0 | 1, excludeId?: string): CardDefinition[] {
  return sortCardsByCost(
    getCollectibleCards().filter(
      (c) =>
        !c.retired &&
        !hiddenLegacyCardIds.has(c.id) &&
        c.rarity !== 'LEGENDARY' &&
        c.name.includes('คฤหาสน์แวมไพร์') &&
        c.cost > 0 &&
        c.cost <= 40 &&
        !c.manaCost.hasX &&
        c.cost % 2 === parity &&
        c.id !== excludeId,
    ),
  );
}

function pushUniqueDirect(
  list: RelatedCardEntry[],
  entry: RelatedCardEntry,
): void {
  const existing = list.find(
    (e) => e.card.id === entry.card.id && e.role === entry.role,
  );
  if (existing) {
    if (entry.count !== undefined && (existing.count ?? 0) < entry.count) {
      existing.count = entry.count;
    }
    return;
  }
  list.push(entry);
}

function collectFromEffects(
  effects: readonly CardEffect[] | undefined,
  sourceCard: CardDefinition,
  direct: RelatedCardEntry[],
  pools: RelatedCardPool[],
): void {
  if (!effects?.length) return;

  for (const eff of effects) {
    switch (eff.type) {
      case 'SUMMON_TOKEN': {
        const token = resolveCard(eff.tokenCardId);
        if (token) {
          pushUniqueDirect(direct, {
            card: token,
            role: 'SUMMON',
            count: eff.count,
          });
        }
        break;
      }
      case 'ADD_GENERATED_CARD_TO_HAND':
      case 'ADD_HAND_CARD_IF_SOURCE': {
        const gen = resolveCard(eff.cardId);
        if (gen) {
          pushUniqueDirect(direct, {
            card: gen,
            role: 'HAND',
            count: 'count' in eff ? eff.count : 1,
          });
        }
        break;
      }
      case 'SHUFFLE_GENERATED_CARDS':
      case 'SHUFFLE_GENERATED_INTO_DECK':
      case 'BOTTOM_GENERATED':
      case 'WHITE_BOTTOM_GENERATED': {
        const gen = resolveCard(eff.cardId);
        if (gen) {
          pushUniqueDirect(direct, {
            card: gen,
            role: 'DECK',
            count: 'count' in eff ? eff.count : 1,
          });
        }
        break;
      }
      case 'ADD_GENERATED_CARD_TO_GRAVEYARD':
      case 'BONE_DIGESTION': {
        const gen = resolveCard(eff.cardId);
        if (gen) {
          pushUniqueDirect(direct, {
            card: gen,
            role: 'GRAVEYARD',
            count: 'count' in eff ? eff.count : undefined,
          });
        }
        break;
      }
      case 'SKELETON_QUEEN_CALL': {
        const titan = resolveCard(SKELETON_TITAN);
        if (titan) {
          pushUniqueDirect(direct, {
            card: titan,
            role: 'SUMMON',
            noteTh: 'เต็มช่องว่าง',
            noteEn: 'Fill open slots',
          });
        }
        break;
      }
      case 'SHUFFLE_RANDOM_NAMED_CARDS':
      case 'GENERATE_RANDOM_NAMED_CARD': {
        const excluded = new Set(
          'excludedCardIds' in eff ? (eff.excludedCardIds ?? []) : [],
        );
        const matches = sortCardsByCost(
          getAllCards().filter(
            (c) =>
              !c.retired &&
              !hiddenLegacyCardIds.has(c.id) &&
              !excluded.has(c.id) &&
              c.id !== sourceCard.id &&
              c.name.includes(eff.nameIncludes),
          ),
        );
        if (matches.length) {
          const isDeck = eff.type === 'SHUFFLE_RANDOM_NAMED_CARDS';
          const count = 'count' in eff ? eff.count : 1;
          pools.push({
            id: `named-${eff.nameIncludes}-${pools.length}`,
            titleTh: isDeck
              ? `สุ่มสับเข้าเด็ค (ชื่อมี "${eff.nameIncludes}")`
              : `สุ่มรับขึ้นมือ (ชื่อมี "${eff.nameIncludes}")`,
            titleEn: isDeck
              ? `Random shuffle to deck ("${eff.nameIncludes}")`
              : `Random card to hand ("${eff.nameIncludes}")`,
            pickNoteTh: `สุ่ม ${count} ใบจาก ${matches.length} แบบ`,
            pickNoteEn: `Random ${count} of ${matches.length}`,
            cards: matches,
          });
        }
        break;
      }
      case 'BLACK_MANOR_V2': {
        switch (eff.mode) {
          case 'MANOR_EVEN_REWARD': {
            const evenPool = getManorRewardPool(0, sourceCard.id);
            if (evenPool.length) {
              pools.push({
                id: 'manor-even-reward',
                titleTh: 'การ์ดคฤหาสน์แวมไพร์ (ค่าร่ายเลขคู่)',
                titleEn: 'Vampire Manor cards (even cost)',
                pickNoteTh: `สุ่มรับขึ้นมือ 1 จาก ${evenPool.length} ใบ`,
                pickNoteEn: `Random 1 of ${evenPool.length} to hand`,
                cards: evenPool,
              });
            }
            break;
          }
          case 'MANOR_ODD_REWARD': {
            const oddPool = getManorRewardPool(1, sourceCard.id);
            if (oddPool.length) {
              pools.push({
                id: 'manor-odd-reward',
                titleTh: 'การ์ดคฤหาสน์แวมไพร์ (ค่าร่ายเลขคี่)',
                titleEn: 'Vampire Manor cards (odd cost)',
                pickNoteTh: `สุ่มรับขึ้นมือ 1 จาก ${oddPool.length} ใบ`,
                pickNoteEn: `Random 1 of ${oddPool.length} to hand`,
                cards: oddPool,
              });
            }
            break;
          }
          case 'VAMPIRE_PETS': {
            const pets = sortCardsByCost(
              VAMPIRE_PET_IDS.map(resolveCard).filter((c): c is CardDefinition => Boolean(c)),
            );
            if (pets.length) {
              pools.push({
                id: 'vampire-pets-pool',
                titleTh: 'พูลสัตว์แวมไพร์ที่สุ่มเรียก',
                titleEn: 'Random Vampire Pets pool',
                pickNoteTh: `สุ่มเรียก 4 ตัวจาก ${pets.length} ชนิด`,
                pickNoteEn: `Summon 4 random of ${pets.length}`,
                cards: pets,
              });
            }
            break;
          }
          case 'BLOOD_ARMY': {
            const token = resolveCard('black-v2-158');
            if (token) {
              pushUniqueDirect(direct, {
                card: token,
                role: 'SUMMON',
                count: 7,
                noteTh: 'สูงสุด 7 ตัว',
                noteEn: 'Up to 7',
              });
            }
            break;
          }
          case 'MAD_PATIENTS': {
            const token = resolveCard('black-v2-130');
            if (token) {
              pushUniqueDirect(direct, {
                card: token,
                role: 'SUMMON',
                count: 7,
                noteTh: 'สูงสุด 7 ตัว',
                noteEn: 'Up to 7',
              });
            }
            break;
          }
          case 'ZOMBIE_EXPERIMENT': {
            const token = resolveCard('black-v2-131');
            if (token) {
              pushUniqueDirect(direct, {
                card: token,
                role: 'SUMMON',
                count: 4,
                noteTh: 'ลงฝั่งศัตรูก่อน',
                noteEn: 'Enemy board first',
              });
            }
            break;
          }
          case 'NECROPOLIS_CALL': {
            const skel = resolveCard(GRAVE_SKELETON);
            if (skel) {
              pushUniqueDirect(direct, {
                card: skel,
                role: 'SUMMON',
                count: 2,
                noteTh: 'กลางคืน 2 / กลางวัน 1',
                noteEn: 'Night 2 / Day 1',
              });
            }
            break;
          }
          case 'GUARD_RITUAL': {
            const skel = resolveCard(GRAVE_SKELETON);
            if (skel) {
              pushUniqueDirect(direct, {
                card: skel,
                role: 'SUMMON',
                count: 4,
              });
            }
            break;
          }
          case 'MANOR_BUTLER_ATTACK': {
            const hench = resolveCard('manor-v2-060');
            const hound = resolveCard('manor-v2-061');
            if (hench) pushUniqueDirect(direct, { card: hench, role: 'SUMMON', count: 2 });
            if (hound) pushUniqueDirect(direct, { card: hound, role: 'SUMMON', count: 2 });
            break;
          }
          case 'MANOR_HEAD_MAID_MOBILIZE': {
            const maid = resolveCard('manor-v2-025');
            const guard = resolveCard('manor-v2-014');
            if (maid) pushUniqueDirect(direct, { card: maid, role: 'SUMMON', count: 4 });
            if (guard) {
              pushUniqueDirect(direct, {
                card: guard,
                role: 'SUMMON',
                count: 1,
                noteTh: 'เมื่อมีหัวหน้าสาวรับใช้',
                noteEn: 'With Head Maid',
              });
            }
            break;
          }
          case 'MANOR_ENTRANCE': {
            const greeter = resolveCard('dec12-black-080');
            if (greeter) {
              pushUniqueDirect(direct, {
                card: greeter,
                role: 'SUMMON',
                count: 2,
                noteTh: '+0/+1 ถาวร',
                noteEn: '+0/+1 permanent',
              });
            }
            break;
          }
          case 'MANOR_PREPARE_ROYALS': {
            const armor = resolveCard('dec12-black-079');
            const dress = resolveCard('dec13-purple-008');
            if (armor) {
              pushUniqueDirect(direct, {
                card: armor,
                role: 'DECK',
                noteTh: 'ร่าย 8 (x2) / ร่าย 15 (x1)',
                noteEn: 'Cost 8 (x2) / 15 (x1)',
              });
            }
            if (dress) {
              pushUniqueDirect(direct, {
                card: dress,
                role: 'DECK',
                noteTh: 'ร่าย 7 (x2) / ร่าย 15 (x1)',
                noteEn: 'Cost 7 (x2) / 15 (x1)',
              });
            }
            break;
          }
          case 'MANOR_PRIVATE_DINNER': {
            const dishes = MANOR_DISH_IDS.map(resolveCard).filter(
              (c): c is CardDefinition => Boolean(c),
            );
            if (dishes.length) {
              pools.push({
                id: 'manor-private-dinner',
                titleTh: 'เมนูอาหารที่เลือกรับขึ้นมือได้',
                titleEn: 'Selectable dinner dishes',
                pickNoteTh: 'จ่าย 5 หรือ 4 เพื่อรับ 2 เมนู',
                pickNoteEn: 'Pay 5 or 4 to receive 2 dishes',
                cards: dishes,
              });
            }
            break;
          }
          case 'MANOR_CHEF_ORDER': {
            const soup = resolveCard('dec12-black-048');
            if (soup) {
              pushUniqueDirect(direct, {
                card: soup,
                role: 'HAND',
                count: 1,
                noteTh: 'รอ 1 เทิร์นเรา',
                noteEn: '1 owner turn',
              });
            }
            const dishes = MANOR_DISH_IDS.map(resolveCard).filter(
              (c): c is CardDefinition => Boolean(c),
            );
            if (dishes.length) {
              pools.push({
                id: 'manor-chef-dishes',
                titleTh: 'เมนูพิเศษ (สุ่มรับหลังรอ 2 เทิร์นเรา)',
                titleEn: 'Special dishes (random after 2 owner turns)',
                pickNoteTh: `สุ่ม 1 จาก ${dishes.length} เมนู`,
                pickNoteEn: `Random 1 of ${dishes.length}`,
                cards: dishes,
              });
            }
            break;
          }
          default:
            break;
        }
        break;
      }
      default:
        break;
    }
  }
}

function addSpecialCardRelated(
  card: CardDefinition,
  direct: RelatedCardEntry[],
  pools: RelatedCardPool[],
): void {
  // Day/Night transform pairs
  for (const pair of DAY_NIGHT_PAIRS) {
    if (card.id === pair.nightId) {
      const dayForm = resolveCard(pair.dayId);
      if (dayForm) {
        pushUniqueDirect(direct, {
          card: dayForm,
          role: 'TRANSFORM',
          noteTh: 'ร่างตอนกลางวัน',
          noteEn: 'Daytime form',
        });
      }
    } else if (card.id === pair.dayId) {
      const nightForm = resolveCard(pair.nightId);
      if (nightForm) {
        pushUniqueDirect(direct, {
          card: nightForm,
          role: 'TRANSFORM',
          noteTh: 'ร่างตอนกลางคืน',
          noteEn: 'Nighttime form',
        });
      }
    }
  }

  // Evangeline's personal chef (choose 1 of 4 menus)
  if (card.id === 'dec13-purple-009') {
    const dishes = MANOR_DISH_IDS.map(resolveCard).filter(
      (c): c is CardDefinition => Boolean(c),
    );
    if (dishes.length) {
      pools.push({
        id: 'eva-chef-dishes',
        titleTh: 'เมนูอาหารที่เลือกรับขึ้นมือได้',
        titleEn: 'Choose 1 of 4 dishes',
        pickNoteTh: 'Tap เลือก 1 เมนูขึ้นมือ',
        pickNoteEn: 'Tap: choose 1 to hand',
        cards: dishes,
      });
    }
  }

  // Xingling (Water/Frost Grandmaster)
  if (card.id === 'gbr-v2-blue-151') {
    for(const id of XINGLING_DISCIPLE_IDS){const c=resolveCard(id);if(c)pushUniqueDirect(direct,{card:c,role:'SUMMON',count:1});}
    const manual=resolveCard(XINGLING_MANUAL_ID);if(manual)pushUniqueDirect(direct,{card:manual,role:'HAND',count:2});
    const cataclysm=resolveCard(XINGLING_CATACLYSM_ID);if(cataclysm)pushUniqueDirect(direct,{card:cataclysm,role:'HAND',count:1});
    const sword=resolveCard(GBR_SWORD);if(sword)pushUniqueDirect(direct,{card:sword,role:'SUMMON',count:10,noteTh:'ที่ลงไม่ได้ขึ้นมือ',noteEn:'Overflow to hand'});
    const comboCards = sortCardsByCost(
      XINGLING_COMBO_IDS.map(resolveCard).filter((c): c is CardDefinition => Boolean(c)),
    );
    if (comboCards.length) {
      pools.push({
        id: 'xingling-combo-pool',
        titleTh: 'การ์ดคอมโบวารี/เหมันต์ที่รับได้',
        titleEn: 'Water/Frost Combo rewards',
        pickNoteTh: `${comboCards.length} การ์ดคอมโบ`,
        pickNoteEn: `${comboCards.length} combo cards`,
        cards: comboCards,
      });
    }
  }

  // Leviathan -> 4 hand combo pieces
  if (card.id === LEVIATHAN_ID) {
    const pieces = LEVIATHAN_PIECES.map(resolveCard).filter(
      (c): c is CardDefinition => Boolean(c),
    );
    if (pieces.length) {
      pools.push({
        id: 'leviathan-pieces',
        titleTh: 'ชิ้นส่วนคอมโบเลวีอาธานที่สร้างได้',
        titleEn: 'Leviathan combo pieces',
        pickNoteTh: `${pieces.length} ชิ้นส่วนรวมเป็นเลวีอาธานร่ายรำ`,
        pickNoteEn: `${pieces.length} pieces combine in hand`,
        cards: pieces,
      });
    }
  }

  // On-attack token summon
  if (card.onAttackSummonTokenCardId) {
    const token = resolveCard(card.onAttackSummonTokenCardId);
    if (token) {
      pushUniqueDirect(direct, {
        card: token,
        role: 'SUMMON',
        count: 1,
        noteTh: 'เมื่อโจมตี',
        noteEn: 'On attack',
      });
    }
  }
}

/**
 * Pure engine metadata extractor returning all tokens summoned, cards generated,
 * random reward pools, and Day/Night alternate forms linked to a card.
 * Multi-option abilities (e.g. `activatedAbility` + `secondaryActivatedAbility`)
 * are returned as separate groups so UIs can present clean tabs without clutter.
 */
export function getCardRelatedInfo(cardId: string): CardRelatedInfo | null {
  const card = findCardDef(cardId);
  if (!card) return null;

  const groups: RelatedCardGroup[] = [];

  // Multi-ability cards (e.g., Vampire Manor, Necropolis) get per-option groups when both produce related cards
  if (card.activatedAbility && card.secondaryActivatedAbility) {
    const primaryDirect: RelatedCardEntry[] = [];
    const primaryPools: RelatedCardPool[] = [];
    collectFromEffects(card.activatedAbility.effects, card, primaryDirect, primaryPools);
    for (const opt of card.activatedAbility.paymentOptions ?? []) {
      collectFromEffects(opt.effects, card, primaryDirect, primaryPools);
    }

    const secondaryDirect: RelatedCardEntry[] = [];
    const secondaryPools: RelatedCardPool[] = [];
    collectFromEffects(card.secondaryActivatedAbility.effects, card, secondaryDirect, secondaryPools);
    for (const opt of card.secondaryActivatedAbility.paymentOptions ?? []) {
      collectFromEffects(opt.effects, card, secondaryDirect, secondaryPools);
    }

    const hasPrimary = primaryDirect.length > 0 || primaryPools.length > 0;
    const hasSecondary = secondaryDirect.length > 0 || secondaryPools.length > 0;

    if (hasPrimary && hasSecondary) {
      groups.push({
        id: card.activatedAbility.id || 'primary',
        titleTh: card.activatedAbility.name,
        titleEn: card.activatedAbility.name,
        subtitleTh: card.activatedAbility.description,
        subtitleEn: card.activatedAbility.description,
        direct: primaryDirect,
        pools: primaryPools,
      });
      groups.push({
        id: card.secondaryActivatedAbility.id || 'secondary',
        titleTh: card.secondaryActivatedAbility.name,
        titleEn: card.secondaryActivatedAbility.name,
        subtitleTh: card.secondaryActivatedAbility.description,
        subtitleEn: card.secondaryActivatedAbility.description,
        direct: secondaryDirect,
        pools: secondaryPools,
      });

      // Also include any base card effects / transforms if present
      const extraDirect: RelatedCardEntry[] = [];
      const extraPools: RelatedCardPool[] = [];
      collectFromEffects(card.effects, card, extraDirect, extraPools);
      collectFromEffects(card.finalTrigger, card, extraDirect, extraPools);
      addSpecialCardRelated(card, extraDirect, extraPools);
      if (extraDirect.length > 0 || extraPools.length > 0) {
        groups.push({
          id: 'base',
          titleTh: 'เอฟเฟกต์พื้นฐาน',
          titleEn: 'Base effects',
          direct: extraDirect,
          pools: extraPools,
        });
      }

      return { groups };
    }
  }

  const direct: RelatedCardEntry[] = [];
  const pools: RelatedCardPool[] = [];
  collectFromEffects(card.effects, card, direct, pools);
  collectFromEffects(card.finalTrigger, card, direct, pools);
  collectFromEffects(card.activatedAbility?.effects, card, direct, pools);
  for (const opt of card.activatedAbility?.paymentOptions ?? []) {
    collectFromEffects(opt.effects, card, direct, pools);
  }
  collectFromEffects(card.secondaryActivatedAbility?.effects, card, direct, pools);
  for (const opt of card.secondaryActivatedAbility?.paymentOptions ?? []) {
    collectFromEffects(opt.effects, card, direct, pools);
  }
  addSpecialCardRelated(card, direct, pools);

  if (direct.length === 0 && pools.length === 0) return null;

  groups.push({
    id: 'default',
    titleTh: 'โทเคนและการ์ดที่เกี่ยวข้อง',
    titleEn: 'Related tokens & cards',
    direct,
    pools,
  });

  return { groups };
}
