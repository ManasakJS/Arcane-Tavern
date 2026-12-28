import {describe, expect, it} from 'vitest';
import {getAllCards,getAllDecks,getCardDef,getCollectibleCards,dispatchAction,type CardDefinition,type GameAction,type GameState,type PlayerId} from '..';
import {buildCardScenario} from '../cardPractice';
import {canPlayCard,getBoardSlotPairOptions,getMultiCreatureSelections,getValidTargetsForCard} from '../validation';
import {applyDamage,healTarget,placeMinionInSlot,resolveDeaths,resolveEffects,resolveWhiteEndTurn} from '../effects';
import {awardForestReclaimLethal,resolveStatusEndOfTurn} from '../status';
import {setWhiteZone} from '../whiteTime';
import {getEffectiveCreatureStats} from '../positioning';
import {resolveCombatDamage} from '../combat';
import sheet from './white-glojo-audit.json';

const white = getAllCards().filter(c=>c.color==='WHITE'&&!c.retired&&!c.id.startsWith('dec13-eden-'));
const playable = white.filter(c=>c.collectible);
const id=(row:number)=>'dec11-white-'+String(row).padStart(3,'0');
function manaFor(state:GameState,amount:number) {
  state.players.player.manaPool.WHITE=amount;
  state.players.player.maxManaPool.WHITE=amount;
  state.players.player.tappedLands.WHITE=0;
}
function fixture(card:CardDefinition) {
  const s=buildCardScenario(card,7);
  const p=s.players.player;
  p.hero.hp=card.whiteHeroHpBelow===undefined?22:card.whiteHeroHpBelow-1;
  for(const team of ['player','ai'] as const) for(const m of s.players[team].board) if(m) {
    m.maxHealth=8;m.health=3;m.armor=1;
    Object.assign(m.statuses,{burn:1,bleeding:1,bleedingDamage:[2],poison:2,laceration:1,vulnerable:1,wet:1,freeze:1});
  }
  s.timeOfDay=card.effects.some(e=>e.type==='SET_TIME_OF_DAY'&&e.timeOfDay==='NIGHT')?'DAY':
    card.effects.some(e=>e.type==='SET_TIME_OF_DAY'&&e.timeOfDay==='DAY')?'NIGHT':'DAY';
  if(card.id==='w7-white-037'){
    p.board[0]=null;placeMinionInSlot(s,'player',getCardDef('w7-white-035'),'audit-chime',0);
  }
  return s;
}
function add(s:GameState,n:number,side:PlayerId,slot:number,instanceId:string) {
 return placeMinionInSlot(s,side,getCardDef(id(n)),instanceId,slot);
}
describe('White source and legal-cast audit',()=>{
 it.each(sheet.rows)('matches GLOJO row $row: $name',row=>{
  const c=getCardDef(id(row.row)),tier={ขาว:'COMMON',ฟ้า:'RARE',ม่วง:'EPIC',ส้ม:'LEGENDARY',โทเคน:'COMMON'} as Record<string,string>;
  const cost=({11:3,21:0,22:0,23:0,41:8,43:6,52:16,55:10,56:1} as Record<number,number>)[row.row]??row.cost;
  const stats=({3:'Sorcery',11:'2/1',34:'Altar',55:'7/5',56:'1/2'} as Record<number,string>)[row.row]??row.stats;
  expect(c.cost).toBe(cost);
  expect(c.rarity).toBe(row.row===9?'EPIC':row.row===24?'RARE':row.row===41?'LEGENDARY':tier[row.rarity]);
  expect(c.collectible).toBe(row.rarity!=='โทเคน'&&![21,22,23,58].includes(row.row));
  expect(c.manaCost).toEqual({colored:cost?{WHITE:cost}:{},generic:0});
  expect(c.colors).toEqual(['WHITE']);
  if(stats.includes('/')) {
    const [atk,hp]=stats.split('/').map(Number);
    expect([c.type,c.attack,c.health]).toEqual(['CREATURE',atk,hp]);
  } else expect(c.type).toBe(stats.toUpperCase());
 });
 it('has 45 active legacy White cards, excluding all retired W7 and generated tokens',()=>{
  expect(playable.filter(c=>!c.id.startsWith("w7-white-")&&!c.id.startsWith("core-white-v2-"))).toHaveLength(45);
  expect(playable.filter(c=>c.id.startsWith("w7-white-"))).toHaveLength(0);
  expect(white.filter(c=>!c.collectible&&!c.id.startsWith('core-white-v2-')).map(c=>c.id)).toEqual([id(9),id(21),id(22),id(23),id(58),id(64),'dec12-gray-012','gray-v2-049']);
  expect(getCollectibleCards().filter(c=>sheet.removals.includes(c.name))).toHaveLength(0);
  const locked=new Set(white.filter(c=>!c.collectible).map(c=>c.id));
  expect(getAllDecks().some(d=>d.cardIds.some(x=>locked.has(x)))).toBe(false);
 });
 it.each(playable.map(c=>[c.id,c] as const))('%s rejects short or wrong mana and resolves a legal action',(_,card)=>{
  const s=fixture(card),p=s.players.player, instanceId=p.hand[0]!.instanceId;
  const xValue=card.manaCost.hasX?2:0;
  // All extra lands are off-color and must not cover the shortfall.
  const cost=card.cost+xValue;
  if(cost>0) {
    manaFor(s,cost-1);
    expect(canPlayCard(s,'player',instanceId,xValue).valid).toBe(false);
    manaFor(s,0);
    expect(canPlayCard(s,'player',instanceId,xValue).valid).toBe(false);
  }
  manaFor(s,cost);
  const arrange:GameAction={type:'PLAY_CARD',playerId:'player',instanceId,xValue};
  if(card.type==='CREATURE')arrange.slotIndex=2;
  else if(card.boardSlotPair)arrange.boardSlotPair=getBoardSlotPairOptions('player',card.boardSlotPair)[0];
  else if(card.multiCreatureTargets)arrange.targets=getMultiCreatureSelections(s,'player',instanceId)[0];
  else if(card.targetRequirement!=='NONE')arrange.target=getValidTargetsForCard(s,'player',instanceId)[0];
  if(card.type==='CREATURE'&&card.targetRequirement!=='NONE')arrange.target=getValidTargetsForCard(s,'player',instanceId)[0];
  if(card.cleanseModes?.length)arrange.castMode=card.cleanseModes[0]!.status;
  const result=dispatchAction(s,arrange);
  expect(result.state.players.player.hand.some(c=>c.instanceId===instanceId)).toBe(false);
  expect(result.state.players.player.manaPool.WHITE).toBe(0);
  expect(result.events.some(e=>e.type==='SPELL_CAST'||e.type==='FIELD_PLAYED'||e.type==='MINION_SUMMONED')).toBe(true);
 });
});

describe('White audit: demonstrated gameplay regressions',()=>{
 it('Sanctuary Boundaries prevents Wet/Freeze status damage as well as ordinary damage',()=>{
  const s=fixture(getCardDef(id(42))),m=add(s,25,'player',3,'safe');
  m.statuses.wet=2;m.statuses.freeze=1;
  setWhiteZone(s,'player',3,'BOUNDARY','player',id(42),3);
  resolveStatusEndOfTurn(s,'player',[]);
  expect(m.health).toBe(5);
  expect(m.statuses.wet).toBe(0);
 });
 it('Dome banks actual healing from Forest Reclaim, without stealing any health',()=>{
  const s=fixture(getCardDef(id(44))),m=add(s,44,'player',3,'dome');
  s.players.ai.hero.hp=35;
  add(s,53,'ai',3,'remiel');
  awardForestReclaimLethal(s,'ai',[]);
  expect(s.players.ai.hero.hp).toBe(37);
  expect(m.whiteDomeCharges).toBe(1);
 });
 it('Arel snapshots its real attack before an adjacent altar falls in the same death step',()=>{
  const s=fixture(getCardDef(id(55)));s.activePlayer='ai';
  const m=add(s,55,'player',1,'arel'),g=add(s,22,'player',0,'altar');
  s.players.player.hero.hp=20;
  expect(getEffectiveCreatureStats(s,m).attack).toBe(8);
  resolveDeaths(s,[],new Set([m.instanceId,g.instanceId]));
  expect(s.players.player.hero.hp).toBe(28);
 });
 it('keeps a creature alive on effective HP while Cathedral adjacency still shields it',()=>{
  const s=fixture(getCardDef(id(22)));s.activePlayer='ai';
  add(s,22,'player',0,'altar');
  const m=add(s,2,'player',1,'singer');
  m.health=1;
  applyDamage(s,'ai',undefined,undefined,{kind:'MINION',instanceId:m.instanceId},2,[]);
  resolveDeaths(s,[]);
  expect(s.players.player.board[1]?.instanceId).toBe(m.instanceId);
  expect(getEffectiveCreatureStats(s,m).health).toBe(1);
 });
 it('an expired wing-restraint no longer blocks a card from gaining Flying',()=>{
  const s=fixture(getCardDef(id(49))),m=add(s,11,'player',3,'flier');
  const turn=s.turnNumber;
  resolveEffects(s,'player',getCardDef(id(49)),'bargain',undefined,[]);
  expect(getEffectiveCreatureStats(s,m).keywords).not.toContain('FLYING');
  expect(getEffectiveCreatureStats(s,m).maxHealth).toBe(4);
  s.turnNumber=turn+3;
  expect(getEffectiveCreatureStats(s,m).keywords).toContain('FLYING');
  expect(getEffectiveCreatureStats(s,m).maxHealth).toBe(2);
 });
 it('Remiel does not double the health paid as a cost',()=>{
  const s=fixture(getCardDef(id(53)));add(s,53,'player',0,'remiel');
  const before=s.players.player.hero.hp;
  resolveEffects(s,'player',getCardDef(id(53)),'source',undefined,[],0,[{type:'PAY_HP',amount:3}]);
  expect(s.players.player.hero.hp).toBe(before-3);
 });
 it('authored White text agrees that restored Flying removes Aurelia’s +6/+6',()=>{
  const c=getCardDef(id(51));
  expect(c.description).not.toContain('ถาวร');
  expect(c.description).toContain('คืน Flying');
 });
 it('ignores over-healing while preserving exact healing amount on a full-health target',()=>{
  const s=fixture(getCardDef(id(44))),d=add(s,44,'player',3,'dome');
  const hero={kind:'HERO',playerId:'player'} as const;
  s.players.player.hero.hp=39;
  healTarget(s,'player',id(7),hero,12,[]);
  healTarget(s,'player',id(7),hero,12,[]);
  expect(d.whiteDomeCharges??0).toBe(0);
  expect(s.players.player.hero.hp).toBe(40);
 });
});

describe('White condition and targeting edges',()=>{
 it.each([1,2,3])('Twilight Angel clears countdown poison entirely when activated (%s)',n=>{
  const s=fixture(getCardDef(id(19))),m=add(s,25,'player',3,'patient');
  m.statuses.poison=n;m.statuses.burn=1;m.statuses.bleeding=1;m.statuses.spore=1;m.health=1;
  const angel=add(s,19,'player',2,'angel');angel.summoningSickness=false;
  s.players.player.manaPool.WHITE=4;
  const result=dispatchAction(s,{type:'ACTIVATE_ABILITY',sourceKind:'MINION',playerId:'player',instanceId:angel.instanceId,abilityId:getCardDef(id(19)).activatedAbility!.id,target:{kind:'MINION',instanceId:m.instanceId}}).state;
  expect(result.players.player.board[3]?.statuses).toMatchObject({poison:0,bleeding:0,spore:0,burn:1});
  expect(result.players.player.board[3]?.health).toBe(3);
 });
 it('healing spells reject opposing targets and offensive warnings reject friendly targets',()=>{
  for(const [n,side] of [[7,'ai'],[16,'player']] as const){
   const s=fixture(getCardDef(id(n))),m=add(s,25,side,3,'wrong');
   expect(()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId,target:{kind:'MINION',instanceId:m.instanceId}})).toThrow();
  }
  const s=fixture(getCardDef(id(19))),enemy=add(s,25,'ai',3,'wrong'),angel=add(s,19,'player',2,'angel');
  angel.summoningSickness=false;s.players.player.manaPool.WHITE=4;
  expect(()=>dispatchAction(s,{type:'ACTIVATE_ABILITY',sourceKind:'MINION',playerId:'player',instanceId:angel.instanceId,abilityId:getCardDef(id(19)).activatedAbility!.id,target:{kind:'MINION',instanceId:enemy.instanceId}})).toThrow();
 });
 it('draws one qualifying mono-white card without drawing a higher-cost or multicolored card',()=>{
  const s=fixture(getCardDef(id(61)));
  s.players.player.hand=[];
  s.players.player.deck=[{cardId:id(25),instanceId:'high'},{cardId:'ex-multi-026',instanceId:'mixed'},{cardId:id(2),instanceId:'white'}];
  resolveEffects(s,'player',getCardDef(id(61)),'servant',undefined,[]);
  expect(s.players.player.hand.map(x=>x.instanceId)).toEqual(['white']);
  expect(s.players.player.deck.map(x=>x.instanceId)).toEqual(['high','mixed']);
 });
 it('Call of Light gives Reach per card instance, including on the next turn',()=>{
  const s=fixture(getCardDef(id(17))),m=add(s,2,'player',2,'first'),other=add(s,2,'player',3,'second');
  resolveEffects(s,'player',getCardDef(id(17)),'request',{kind:'MINION',instanceId:m.instanceId},[]);
  s.turnNumber+=2;
  expect(getEffectiveCreatureStats(s,m).keywords).toContain('REACH');
  expect(getEffectiveCreatureStats(s,other).keywords).not.toContain('REACH');
 });
 it('does not allow Return to Light to bury a Legendary and heals from the printed cost',()=>{
  const s=fixture(getCardDef(id(29))),m=add(s,25,'player',2,'ordinary'),l=add(s,51,'player',3,'legendary');
  const instanceId=s.players.player.hand[0]!.instanceId;
  expect(getValidTargetsForCard(s,'player',instanceId)).not.toContainEqual({kind:'MINION',instanceId:l.instanceId});
  const a=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId,target:{kind:'MINION',instanceId:m.instanceId}});
  expect(a.state.players.player.board[2]).toBeNull();
  expect(a.state.players.player.deck[a.state.players.player.deck.length-1]?.instanceId).toBe(m.instanceId);
  expect(a.state.players.player.hero.hp).toBe(s.players.player.hero.hp+3);
 });
 it('Priest and Cathedral modify Light, while Cathedral activation spends Light not mana',()=>{
  let s=fixture(getCardDef(id(28)));
  s.players.player.resources.WHITE=8;
  resolveEffects(s,'player',getCardDef(id(13)),'priest',undefined,[]);
  expect(s.players.player.resources.WHITE).toBe(9);
  expect(s.players.player.whiteResourceHealBonus).toBe(1);
  s=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId}).state;
  expect(s.players.player.whiteResourceHealBonus).toBe(3);
  const field=s.players.player.field!;
  const before=s.players.player.manaPool.WHITE, life=s.players.player.hero.maxHp;
  const act={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:field.instanceId,abilityId:getCardDef(id(28)).activatedAbility!.id} as const;
  const low={...s,players:{...s.players,player:{...s.players.player,resources:{...s.players.player.resources,WHITE:3}}}};
  expect(()=>dispatchAction(low,act)).toThrow();
  const out=dispatchAction(s,act).state;
  expect(out.players.player.resources.WHITE).toBe(5);
  expect(out.players.player.manaPool.WHITE).toBe(before);
  expect(out.players.player.hero.maxHp).toBe(life+3);
 });
 it('Daylight illuminates only the selected slot and ends after three global turns',()=>{
  const s=fixture(getCardDef(id(27)));s.timeOfDay='NIGHT';
  const lit=add(s,2,'ai',2,'lit'),other=add(s,2,'ai',3,'other');
  const a=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId,boardSlotPair:{side:'ai',startIndex:2}}).state;
  expect(getEffectiveCreatureStats(a,a.players.ai.board[2]!).attack).toBe(lit.attack+1);
  expect(getEffectiveCreatureStats(a,a.players.ai.board[3]!).attack).toBe(other.attack);
  a.turnNumber+=3;
  expect(getEffectiveCreatureStats(a,a.players.ai.board[2]!).attack).toBe(lit.attack);
 });
 it('injured Cathedral archer replaces Reach only after surviving HP damage, and keeps Flying after healing',()=>{
  const s=fixture(getCardDef(id(33))),m=add(s,33,'player',3,'archer');
  const t={kind:'MINION',instanceId:m.instanceId} as const;
  applyDamage(s,'ai',undefined,undefined,t,1,[]);
  healTarget(s,'player',id(7),t,10,[]);
  const kw=getEffectiveCreatureStats(s,m).keywords;
  expect(kw).toContain('FLYING');expect(kw).not.toContain('REACH');
 });
 it('allows the Eden edict only below 15 life and heals and permanently discounts white cards currently in hand',()=>{
  const s=fixture(getCardDef(id(52))),p=s.players.player;
  const initial=p.hand[0]!.instanceId;
  p.hero.hp=15;
  expect(canPlayCard(s,'player',initial).valid).toBe(false);
  p.hero.hp=14;
  p.hand.push({cardId:id(25),instanceId:'common'},{cardId:id(55),instanceId:'future-legend'});
  const a=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:initial});
  expect(a.state.players.player.hand.find(c=>c.instanceId==='common')?.coloredManaDiscount?.WHITE).toBe(6);
  expect(a.state.players.player.hand.find(c=>c.instanceId==='future-legend')?.coloredManaDiscount?.WHITE).toBe(6)
  expect(a.state.players.player.hero.hp).toBe(40);
 });
 it('Seven Bells applies across both sides, halves with floor one on allies, and lasts four global turns',()=>{
  const s=fixture(getCardDef(id(54))),ally=add(s,51,'player',2,'ally'),foe=add(s,51,'ai',2,'foe');
  resolveEffects(s,'player',getCardDef(id(54)),'bells',undefined,[]);
  expect(getEffectiveCreatureStats(s,ally).attack).toBe(4);
  expect(getEffectiveCreatureStats(s,foe).attack).toBe(2);
  s.turnNumber+=3;expect(getEffectiveCreatureStats(s,foe).attack).toBe(2);
  s.turnNumber++;expect(getEffectiveCreatureStats(s,foe).attack).toBe(6);
 });
 it('Boundary has a protected slot on both boards, blocks Tap/attacks and expires after three total turns',()=>{
  const s=fixture(getCardDef(id(42)));
  const guard=add(s,19,'player',3,'guard');guard.summoningSickness=false;add(s,45,'ai',3,'foe');
  const start=s.turnNumber;
  const a=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId,boardSlotPair:{side:'player',startIndex:3}}).state;
  const b=dispatchAction(a,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['white-slot-3']}).state;
  const tap={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'guard',abilityId:getCardDef(id(19)).activatedAbility!.id,
    target:{kind:'HERO',playerId:'player'}} as const;
  expect(()=>dispatchAction(b,tap)).toThrow(/Tap/);
  expect(applyDamage(b,'player',undefined,id(16),{kind:'MINION',instanceId:'foe'},3,[])).toBe(0);
  b.turnNumber=start+3;
  expect(applyDamage(b,'player',undefined,id(16),{kind:'MINION',instanceId:'foe'},3,[])).toBe(3);
 });
 it('Butterfly spell removes only Butterfly grave tokens and heals injured creatures before the hero',()=>{
  const s=fixture(getCardDef(id(63))),p=s.players.player,m=add(s,25,'player',2,'hurt');m.health=1;
  p.board[0]=p.board[6]=null;p.hero.hp=30;
  p.graveyard=[{instanceId:'first',cardId:id(64)},{instanceId:'middle',cardId:id(25)},{instanceId:'second',cardId:id(64)},{instanceId:'third',cardId:id(64)}];
  resolveEffects(s,'player',getCardDef(id(63)),'wings',undefined,[]);
  expect(m.health).toBe(5);expect(p.hero.hp).toBe(32);
  expect(p.graveyard.map(c=>c.instanceId)).toEqual(['middle']);
 });
});

describe('White end-of-turn, combat, and permanent changes',()=>{
 it.each([false,true])('Reflecting Veil lets hero armor absorb redirected attack even against Armor Pierce (%s)',piercing=>{
  const s=fixture(getCardDef(id(39)));s.activePlayer='ai';
  s.players.player.board.fill(null);s.players.ai.board.fill(null);
  const a=add(s,25,'ai',3,'attacker'),b=add(s,38,'player',3,'blocker');
  a.attack=5; a.armor=2;if(piercing)a.keywords.push("ARMOR_PIERCE");
  s.players.player.hero.hp=24;s.players.player.hero.armor=8;
  s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:['attacker'],blockers:{attacker:['blocker']},blockedSnapshot:{attacker:true},priorityPlayer:'player',tricksPassedBy:[]};
  resolveEffects(s,'player',getCardDef(id(39)),'veil',undefined,[]);
  resolveCombatDamage(s,[]);
  expect(b.health).toBe(8);expect(s.players.player.hero.hp).toBe(24);expect(s.players.player.hero.armor).toBe(3);
  expect(a.health).toBe(2);expect(a.armor).toBe(0);
 });
 it('Night loss of Flying obeys a held Day crest until its deadline',()=>{
  const s=fixture(getCardDef(id(40))),m=add(s,40,'player',3,'held');
  s.timeOfDay='NIGHT';m.heldTime={timeOfDay:'DAY',throughTurn:s.turnNumber+1};
  expect(getEffectiveCreatureStats(s,m).keywords).toContain('FLYING');
  s.turnNumber+=2;
  expect(getEffectiveCreatureStats(s,m).keywords).not.toContain('FLYING');
 });
 it('Taking nonlethal status damage can permanently awaken the Cathedral archer',()=>{
  const s=fixture(getCardDef(id(33))),m=add(s,33,'player',3,'frozen');
  m.statuses.wet=1;m.statuses.freeze=1;
  resolveStatusEndOfTurn(s,'player',[]);
  expect(m.health).toBe(2);
  expect(getEffectiveCreatureStats(s,m).keywords).toContain('FLYING');
  expect(getEffectiveCreatureStats(s,m).keywords).not.toContain('REACH');
 });
 it('Infirmary cleanses on three caster endings, never on an opposing end or after expiration',()=>{
  const s=fixture(getCardDef(id(41)));
  const m=add(s,25,'player',3,'patient');s.players.player.hero.statuses.burn=1;
  resolveEffects(s,'player',getCardDef(id(41)),'infirmary',undefined,[]);
  for(let t=0;t<7;t++){
   m.statuses.bleeding=1;m.statuses.bleedingDamage=[2];s.turnNumber=1+t;s.activePlayer=t%2?'ai':'player';
   resolveWhiteEndTurn(s,[]);
   expect(m.statuses.bleeding).toBe(t%2===0&&t<5?0:1);
  }
  expect(s.players.player.hero.statuses.burn).toBe(0);
 });
 it('The peace covenant rewards both players on the third global ending only',()=>{
  const s=fixture(getCardDef(id(43)));
  for(const p of Object.values(s.players)){p.hero.hp=17;p.hand=[{instanceId:p.id+'spell',cardId:id(7)}];p.deck.push({instanceId:p.id+'draw1',cardId:id(7)},{instanceId:p.id+'draw2',cardId:id(7)});}
  resolveEffects(s,'player',getCardDef(id(43)),'covenant',undefined,[]);
  s.turnNumber=2;resolveWhiteEndTurn(s,[]);expect(s.players.player.hero.hp).toBe(17);
  s.turnNumber=3;resolveWhiteEndTurn(s,[]);
  for(const p of Object.values(s.players)){
   expect(p.hero.hp).toBe(29);expect([undefined,2]).toContain(p.hand[0]?.coloredManaDiscount?.WHITE);expect(p.hand.slice(-2).every(c=>!c.coloredManaDiscount)).toBe(true);
  }
  resolveWhiteEndTurn(s,[]);expect(s.players.player.hero.hp).toBe(29);
 });
 it('Chef requires exactly two Light, can summon only into free slots, and does not spend white mana',()=>{
  const s=fixture(getCardDef(id(60)));
  const c=add(s,60,'player',3,'chef'),p=s.players.player;c.summoningSickness=false;
  add(s,25,'player',2,'filled2');add(s,25,'player',4,'filled4');add(s,25,'player',5,'filled5');
  s.players.player.resources.WHITE=1;
  const act={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:c.instanceId,abilityId:getCardDef(id(60)).activatedAbility!.id} as const;
  expect(()=>dispatchAction(s,act)).toThrow(/resources/);
  p.resources.WHITE=2;
  const out=dispatchAction(s,act).state.players.player;
  expect(out.resources.WHITE).toBe(0);
  expect(out.manaPool.WHITE).toBe(p.manaPool.WHITE);
  expect(out.board.filter(x=>x?.cardId===id(57))).toHaveLength(1);
  expect(out.board[3]?.tapped).toBe(true);
 });
});
