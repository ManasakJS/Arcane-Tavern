import {describe,it,expect} from 'vitest';
import {getCardDef,getCollectibleCards} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {placeMinionInSlot,applyDamage,resolveDeaths} from '../effects';
import {syncEvangelineForms} from '../purpleEvangeline';
import {dispatchAction} from '../reducer';
import {canActivateAbility} from '../validation';
import {withInstanceManaCost} from '../mana';
const VAL='dec12-black-086',DAY='manor-v2-005',EVA='dec13-purple-001',EVA_DAY='dec13-purple-002';
describe('Manor V2 royal forms',()=>{
 it('Valerian changes day/night in place and keeps damage, vulnerability and buffs without new ETB',()=>{
  const s=createCardPractice('ccr-black-042',1)!;s.players.player.board.fill(null);s.timeOfDay='NIGHT';
  const m=placeMinionInSlot(s,'player',getCardDef(VAL),'royal',0);
  m.health-=3;m.attack+=2;m.maxHealth+=2;m.health+=2;m.statuses.bloodMark=2;m.tapped=true;
  s.timeOfDay='DAY';expect(syncEvangelineForms(s)).toBe(true);
  expect(m.cardId).toBe(DAY);expect(m.instanceId).toBe('royal');expect(m.attack).toBe(12);expect(m.maxHealth).toBe(12);expect(m.health).toBe(9);expect(m.statuses.bloodMark).toBe(2);expect(m.statuses.innateVulnerable).toBe(true);expect(m.statuses.burn).toBe(0);expect(m.tapped).toBe(true);
  expect(getCardDef(DAY).bloodDrain).toBe(true);
  s.timeOfDay='NIGHT';syncEvangelineForms(s);expect(m.cardId).toBe(VAL);expect(m.health).toBe(14);
 });
 it('Evangeline day Craft 18 works twice and form changes do not reset the count',()=>{
  const s=createCardPractice('ccr-black-042',2)!;s.players.player.board.fill(null);s.timeOfDay='DAY';
  const p=s.players.player,m=placeMinionInSlot(s,'player',getCardDef(EVA_DAY),'eva',0);
  p.graveyard=Array.from({length:6},(_,i)=>({cardId:'black-v2-152',instanceId:'g'+i}));
  const ab=getCardDef(EVA_DAY).activatedAbility!;
  const act=(state:typeof s,card:string)=>{const q=dispatchAction(state,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:m.instanceId,abilityId:ab.id}).state;return dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[card]}).state;};
  let q=act(s,'g0');q.timeOfDay='NIGHT';syncEvangelineForms(q);q.timeOfDay='DAY';syncEvangelineForms(q);q=act(q,'g1');
  expect(q.players.player.board.filter(x=>x?.cardId==='manor-v2-014')).toHaveLength(2);
  expect(canActivateAbility(q,'player','MINION',m.instanceId,ab.id).valid).toBe(false);
 });
 it.each(['manor-valerian','manor-evangeline'] as const)('Manor %s pays 4 HP and shares the once-per-turn limit, summons correct servants',ability=>{
  const s=createCardPractice('ccr-black-042',2)!;const p=s.players.player;p.board.fill(null);p.hand=[];p.hero.hp=20;
  const even=ability==='manor-valerian',other=even?'manor-evangeline':'manor-valerian';
  p.field={cardId:'dec12-black-051',instanceId:'field',ownerId:'player',biome:'STONE',tapped:false,activatedUsedThisTurn:false};
  const q=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'field',abilityId:ability}).state;
  const a=q.players.player;expect(a.hero.hp).toBe(16);
  expect(a.board.filter(m=>m?.cardId===(even?'manor-v2-058':'manor-v2-059'))).toHaveLength(2);
  expect(a.manorValerianCostDelta).toBe(even?-2:-4);
  expect(a.hand).toHaveLength(1);
  const reward=getCardDef(a.hand[0]!.cardId);
  expect(reward.name).toContain('คฤหาสน์แวมไพร์');expect(reward.cost%2).toBe(even?0:1);expect(reward.cost).toBeGreaterThan(0);
  expect(canActivateAbility(q,'player','FIELD','field',other).valid).toBe(false);
  const servant=a.board.find(Boolean)!;servant.health=0;resolveDeaths(q,[]);expect(a.manorEvangelineCostDelta).toBe(even?2:1);
 });
 it.each(['manor-valerian','manor-evangeline'] as const)('Manor %s never generates Legendary cards, even with no royal present',ability=>{
  const parity=ability==='manor-valerian'?0:1;
  const candidates=getCollectibleCards().filter(c=>c.name.includes('คฤหาสน์แวมไพร์')&&c.cost>0&&c.cost<=40&&!c.manaCost.hasX&&c.cost%2===parity&&c.rarity!=='LEGENDARY');
  const expected=new Set(candidates.map(c=>c.id)),seen=new Set<string>();
  for(let seed=1;seed<=160;seed++){
   const s=createCardPractice('ccr-black-042',seed)!;const p=s.players.player;
   p.board.fill(null);p.hand=[];p.deck=[];p.graveyard=[];p.hero.hp=20;
   p.field={cardId:'dec12-black-051',instanceId:'field',ownerId:'player',biome:'STONE',tapped:false,activatedUsedThisTurn:false};
   const q=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'field',abilityId:ability}).state;
   const hand=q.players.player.hand;
   expect(hand, 'seed '+seed).toHaveLength(1);
   expect(getCardDef(hand[0]!.cardId).rarity,'seed '+seed+' rolled '+hand[0]!.cardId).not.toBe('LEGENDARY');
   expect(expected.has(hand[0]!.cardId)).toBe(true);
   seen.add(hand[0]!.cardId);
  }
  expect(seen.size).toBeGreaterThan(2);
 });
 it('Evangeline blood servant marks only real HP damage, including enemy hero',()=>{
  const s=createCardPractice('ccr-black-042',3)!;s.players.ai.board.fill(null);s.players.player.board.fill(null);
  placeMinionInSlot(s,'player',getCardDef('manor-v2-059'),'servant',0);
  const foe=placeMinionInSlot(s,'ai',getCardDef('dec12-black-043'),'foe',0);foe.armor=2;
  applyDamage(s,'player','servant','manor-v2-059',{kind:'MINION',instanceId:'foe'},1,[]);expect(foe.statuses.bloodMark??0).toBe(0);
  applyDamage(s,'player','servant','manor-v2-059',{kind:'MINION',instanceId:'foe'},2,[]);expect(foe.statuses.bloodMark).toBe(1);
  s.players.ai.hero.armor=0;applyDamage(s,'player','servant','manor-v2-059',{kind:'HERO',playerId:'ai'},1,[]);expect(s.players.ai.hero.statuses.bloodMark).toBe(1);
 });
 it('printed costs 40, no old maid/name discount and no forced day Burn; night ability pays seven and marks all foes including hero',()=>{
  const s=createCardPractice('ccr-black-042',3)!;const p=s.players.player;p.board.fill(null);s.players.ai.board.fill(null);
  p.hand=[{cardId:'dec12-black-044',instanceId:'maid'}];p.hero.hp=20;s.timeOfDay='NIGHT';
  for(const id of [VAL,EVA])expect(withInstanceManaCost(getCardDef(id),{},s,'player').cost).toBe(40);
  const m=placeMinionInSlot(s,'player',getCardDef(EVA),'eva',0);const foe=placeMinionInSlot(s,'ai',getCardDef('dec12-black-002'),'foe',0);
  const q=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:m.instanceId,abilityId:getCardDef(EVA).activatedAbility!.id}).state;
  expect(q.players.player.hero.hp).toBe(13);expect(q.players.ai.hero.statuses.bloodMark).toBe(1);expect(q.players.ai.board[foe.slotIndex]?.statuses.bloodMark).toBe(1);
  expect(q.players.player.board[0]?.tapped).toBe(false);
 });
});
