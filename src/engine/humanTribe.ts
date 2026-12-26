import type {CardDefinition} from './types';
// Explicitly identified human characters, verified against their authored card art.
// Do not infer species from class, title, color, or generic creature type.
const humanCardIds=new Set([
 'dawn_squire','aegis_bastion_guard','sanctum_armorer','citadel_shieldbearer','sunblade_knight','scrap_forgemaster','banner_captain','dawn_vanguard','ironclad_templar','aegis_paladin_marshal','dawn_chorister','radiant_cleric','cloud_seer','astral_scholar','frost_mage','moonfall_spellweaver','cinder_pyromancer','chrono_apprentice','hourglass_acolyte','temporal_rift_mage','war_hornblower',
 'ex-white-004','ex-white-012','ex-white-014','ex-blue-003','ex-blue-012','ex-blue-013','ex-blue-018','ex-gray-006','ex-gray-015','ex-neutral-001','ex-neutral-003','ex-neutral-011','ex-neutral-013','ex-neutral-015','ex-neutral-026','ex-neutral-028',
 'gbr-v2-blue-017','dec11-blue-032','ccr-blue-019','dec11-blue-014','dec11-blue-015','dec11-blue-047','dec13-frost-014','gbr-v2-blue-070','ccr-blue-071','ccr-blue-072','dec12-blue-016','dec13-frost-020','ccr-blue-112','ccr-blue-114','dec11-blue-035','gbr-v2-blue-151',
 'glo-yel-001','glo-yel-002','glo-yel-003','glo-yel-004','glo-yel-005','glo-yel-006','glo-yel-007','glo-yel-008','glo-yel-009','glo-yel-010','glo-yel-011','glo-yel-012','glo-yel-013','glo-yel-014','glo-yel-015','glo-yel-016','glo-yel-017','glo-yel-018','glo-yel-019','glo-yel-020','glo-yel-021','glo-yel-022','glo-yel-023','glo-pdf-yel-crew','glo-pdf-yel-catapult-crew',
 'ccr-yellow-009','ccr-yellow-010','ccr-yellow-045','ccr-yellow-046','ccr-yellow-050','ccr-yellow-053','ccr-yellow-055','ccr-yellow-056','ccr-yellow-057','ccr-yellow-058','ccr-yellow-059','dec13-midas-050','dec13-midas-051','dec13-midas-039','dec13-midas-041','dec13-midas-042','dec13-midas-043','dec13-midas-046','dec13-midas-025',
]);
export const isHumanCreature=(def:CardDefinition|undefined)=>!!def&&def.type==='CREATURE'&&!def.retired&&humanCardIds.has(def.id);
