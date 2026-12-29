import {describe,expect,it} from 'vitest';
import blueRows from '../../data/gbr-v2-blue-cards.json';
import {getAllCards,getCardDef} from '../cardRegistry';
import {applyStatus,bounceCreature,findMinionOnBoard,placeMinionInSlot,resolveEffects} from '../effects';
import {dispatchAction} from '../reducer';
import {combineFrostHand,getFrostAbilityCost} from '../frostWave';
import {canActivateAbility,canPlayCard,getAdjacentMoveSlots} from '../validation';
import {getEndTurnHandLimit} from '../endTurnHandLimit';
import {availableXinglingModes,resolveXingling} from '../gbrBlue';
import {XINGLING_COMBO_IDS,XINGLING_DISCIPLE_IDS,XINGLING_MANUAL_ID,XINGLING_CATACLYSM_ID,xinglingModesUsed} from '../gbrBlueIds';
import {grayModeOptions,pickGrayMode} from '../grayModeChoice';
import {buildLegacyCardScenario} from './legacyCardScenario';
import type {GameState,FieldInstance} from '../types';
const g=(n:number)=>'gbr-v2-blue-'+String(n).padStart(3,'0');
const fixture=()=>{const s=buildLegacyCardScenario('ccr-blue-036',101)!;s.players.player.hand=[];s.players.player.board.fill(null);s.players.ai.board.fill(null);s.players.player.field=null;s.players.ai.field=null;return s;};
const inst=(cardId:string,instanceId:string)=>({cardId,instanceId});
const mana=(s:GameState,n:number)=>{s.players.player.maxManaPool.BLUE=n;s.players.player.manaPool.BLUE=n;s.players.player.tappedLands.BLUE=0;};
const field=(s:GameState,id:string):FieldInstance=>s.players.player.field={instanceId:'field',cardId:id,ownerId:'player',biome:'OCEAN',tapped:false,activatedUsedThisTurn:false};

describe('GBR v2 Blue card set',()=>{
 it('installs all 108 rows exactly once, preserving generated tokens and restoring two cards',()=>{
  expect(blueRows).toHaveLength(108);
  for(const r of blueRows){
    const d=getCardDef(r.id);expect(getAllCards().filter(c=>c.id===r.id)).toHaveLength(1);
    expect(d).toMatchObject({cost:r.cost,type:r.type,rarity:r.rarity,collectible:r.collectible});
    if(d.type==='CREATURE')expect([d.attack,d.health]).toEqual([r.attack,r.health]);
  }
  expect(getCardDef('ex-blue-006').retired).toBeFalsy();
  expect(getCardDef('aqua_shifter').retired).toBeFalsy();
  expect(getCardDef('dec11-blue-063').collectible).toBe(false);
  expect(getCardDef('dec11-blue-046').retired).toBeFalsy();
 });
 it('B17 spends 2 Water and buffs only three times, no Tap',()=>{
  let s=fixture();const m=placeMinionInSlot(s,'player',getCardDef(g(17)),'buoy',0);
  s.players.player.resources.BLUE=8;
  const act={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:m.instanceId,abilityId:'gbr-blue-buoy'} as const;
  for(let i=0;i<3;i++){
   const b=s.players.player.board[0]!;b.activatedUsedThisTurn=false;
   s=dispatchAction(s,act).state;expect(s.players.player.board[0]!.attack).toBe(i+1);
  }
  expect(s.players.player.resources.BLUE).toBe(2);
  s.players.player.board[0]!.activatedUsedThisTurn=false;expect(canActivateAbility(s,'player','MINION',m.instanceId,act.abilityId).valid).toBe(false);
 });
 it.each([['ccr-blue-049','ccr-blue-050','ccr-blue-056'],['ccr-blue-033','ccr-blue-034','ccr-blue-059'],[g(100),g(101),g(102)],['ccr-blue-096','ccr-blue-097','ccr-blue-103'],['ccr-blue-124','ccr-blue-133','ccr-blue-139'],['ccr-blue-132','ccr-blue-125','ccr-blue-140']])('combines actual material in either order: %s + %s', (a,b,c)=>{
  for(const [x,y] of [[a,b],[b,a]]){const s=fixture();mana(s,30);s.players.player.hand=[inst(x,'a'),inst(y,'b'),inst(x,'spare')];
  combineFrostHand(s,'player');expect(s.players.player.hand.map(i=>i.cardId)).toEqual([c,x]);expect(s.players.player.manaPool.BLUE).toBe(30);}
 });
 it('B54 stacks Wet instead of damage; B22 chooses only one eligible enemy',()=>{
  const s=fixture();const a=placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'a',0),b=placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'b',1);
  const t={kind:'MINION',instanceId:'a'} as const;
  resolveEffects(s,'player',getCardDef('dec11-blue-046'),'knife',t,[]);
  resolveEffects(s,'player',getCardDef('dec11-blue-046'),'knife',t,[]);
  expect(a.statuses.wet).toBe(2);applyStatus(s,'player',{kind:'MINION',instanceId:'b'},'wet',2,[]);
  const d=getCardDef('dec11-blue-015');resolveEffects(s,'player',d,'dead',undefined,[],0,d.finalTrigger!);
  expect(a.statuses.freeze+b.statuses.freeze).toBe(1);
 });
 it('B51 selects only free board edges',()=>{
  const s=fixture();placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'mid',3);
  expect(getAdjacentMoveSlots(s,{kind:'MINION',instanceId:'mid'},getCardDef('ex-blue-010'))).toEqual([0,6]);
 });
 it('B162 stores 24 hand limit and scales output and price',()=>{
  let s=fixture();field(s,g(162));mana(s,40);
  const ab=getCardDef(g(162)).activatedAbility!;
  expect(getEndTurnHandLimit(s,'player')).toBe(24);
  for(let i=0;i<4;i++){
   mana(s,40);const f=s.players.player.field!;f.tapped=false;f.activatedUsedThisTurn=false;s.players.player.hand=[];
   expect(getFrostAbilityCost(ab,f)?.colored.BLUE).toBe(2+3*i);
   s=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:f.instanceId,abilityId:ab.id}).state;
   expect(s.players.player.hand.filter(c=>c.cardId==='dec11-blue-046')).toHaveLength(4+i);
   expect(s.players.player.hand.filter(c=>c.cardId==='dec13-frost-021')).toHaveLength(2+i);
  }
 });
 it('B151 retains 12/24, uses five distinct free no-Tap choices through actual dispatch, and exiles after the fifth',()=>{
  let s=fixture(),p=s.players.player;const def=getCardDef(g(151));
  const m=placeMinionInSlot(s,'player',def,'xing',0);m.summoningSickness=false;
  expect([def.attack,def.health,def.cost]).toEqual([12,24,40]);expect(def.keywords).toContain('REACH');
  applyStatus(s,'ai',{kind:'MINION',instanceId:'xing'},'wet',5,[]);applyStatus(s,'ai',{kind:'MINION',instanceId:'xing'},'freeze',1,[]);
  expect(m.statuses.wet+m.statuses.freeze).toBe(0);
  const modes=grayModeOptions(def.id).map(o=>o.id);
  expect(modes).toEqual(['gbr-xingling-combo','gbr-xingling-summon','gbr-xingling-manual','gbr-xingling-disciples','gbr-xingling-cataclysm']);
  const activate={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'xing',abilityId:def.activatedAbility!.id} as const;
  const choose=(id:string)=>{
   s=dispatchAction(s,activate).state;
   expect(s.pendingBoardKeepChoice?.eligibleInstanceIds).toContain(id);
   s=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[id]}).state;
   p=s.players.player;
  };
  const next=()=>{s.turnNumber++;findMinionOnBoard(s,'xing')!.minion.activatedUsedThisTurn=false;};
  const manaBefore=p.manaPool.BLUE;
  choose(modes[0]!);
  expect(p.hand.filter(c=>XINGLING_COMBO_IDS.some(id=>id===c.cardId)&&getCardDef(c.cardId).rarity==='RARE')).toHaveLength(2);
  expect(p.hand.filter(c=>XINGLING_COMBO_IDS.some(id=>id===c.cardId)&&getCardDef(c.cardId).rarity==='EPIC')).toHaveLength(2);
  expect(p.manaPool.BLUE).toBe(manaBefore);expect(findMinionOnBoard(s,'xing')?.minion.tapped).toBe(false);
  expect(canActivateAbility(s,'player','MINION','xing',activate.abilityId).valid).toBe(false);
  next();choose(modes[2]!);expect(p.hand.filter(c=>c.cardId===XINGLING_MANUAL_ID)).toHaveLength(2);
  next();choose(modes[3]!);for(const id of XINGLING_DISCIPLE_IDS)expect(p.board.filter(c=>c?.cardId===id)).toHaveLength(1);
  next();choose(modes[1]!);expect(p.board.filter(c=>c?.cardId===g(154)).length+p.hand.filter(c=>c.cardId===g(154)).length).toBe(10);
  expect(findMinionOnBoard(s,'xing')).toBeDefined();
  expect(xinglingModesUsed(findMinionOnBoard(s,'xing')?.minion.gbrXinglingMask)).toBe(4);
  next();
  s=dispatchAction(s,activate).state;
  expect(s.pendingBoardKeepChoice?.eligibleInstanceIds).toEqual([modes[4]]);
  expect(pickGrayMode(s,def.id,'player','player')).toBe(modes[4]); // bot / timeout cannot select a spent option.
  expect(()=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[modes[0]!]})).toThrow();
  s=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[modes[4]!]}).state;
  expect(findMinionOnBoard(s,'xing')).toBeUndefined();
  expect(s.players.player.hand.filter(c=>c.cardId===XINGLING_CATACLYSM_ID)).toHaveLength(1);
  expect(s.players.player.exiledCards?.find(c=>c.instanceId==='xing')?.gbrXinglingMask).toBe(59);
 });
 it('B151 ignores the legacy discard bit, preserves remaining mode IDs and same-turn use across a bounce',()=>{
  let s=fixture();const m=placeMinionInSlot(s,'player',getCardDef(g(151)),'xing',0);m.summoningSickness=false;
  m.gbrXinglingMask=1|4|8; // old combo and cataclysm spent; old discard is no longer a mode
  expect(xinglingModesUsed(m.gbrXinglingMask)).toBe(2);
  expect(availableXinglingModes(m,grayModeOptions(g(151))).map(x=>x.id)).toEqual(['gbr-xingling-summon','gbr-xingling-manual','gbr-xingling-disciples']);
  resolveXingling(s,'player','gbr-xingling-manual','xing',[]);
  expect(()=>resolveXingling(s,'player','gbr-xingling-summon','xing',[])).toThrow();
  bounceCreature(s,'xing',[]);mana(s,40);
  s=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'xing',slotIndex:0}).state;
  const played=findMinionOnBoard(s,'xing')!.minion;
  expect(xinglingModesUsed(played.gbrXinglingMask)).toBe(3);
  expect(played.gbrXinglingUsedTurn).toBe(s.turnNumber);
  expect(canActivateAbility(s,'player','MINION','xing','gbr-blue-xingling').valid).toBe(false);
 });
 it('B151 disciple mode summons only into free slots, without inventing extra hand copies',()=>{
  const s=fixture();placeMinionInSlot(s,'ai',getCardDef(g(151)),'xing',0);
  for(let i=1;i<=5;i++)placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'fill-'+i,i);
  resolveXingling(s,'ai','gbr-xingling-disciples','xing',[]);
  expect(s.players.ai.board.filter(c=>c&&XINGLING_DISCIPLE_IDS.some(id=>id===c.cardId))).toHaveLength(1);
  expect(s.players.ai.hand.filter(c=>XINGLING_DISCIPLE_IDS.some(id=>id===c.cardId))).toHaveLength(0);
 });
 it('B87 banks paid mana and spends reserve only on opposing-turn Instants',()=>{
  let s=fixture();const f=field(s,g(87));mana(s,10);
  s=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:f.instanceId,abilityId:'gbr-blue-tower',xValue:6}).state;
  expect(s.players.player.field?.gbrBlueReserve).toBe(6);expect(s.players.player.manaPool.BLUE).toBe(4);
  s.players.player.manaPool.BLUE=0;
  s.players.player.hand=[inst('ccr-blue-083','spell')]; // costs 6
  s.activePlayer='ai';s.turnStep='COMBAT_TRICKS';
  s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:[],blockers:{},priorityPlayer:'player',tricksPassedBy:[],blockedSnapshot:{}};
  expect(canPlayCard(s,'player','spell').valid).toBe(true);
  const cast=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell'});
  expect(cast.state.players.player.field?.gbrBlueReserve).toBe(0);
 });
});
