import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {applyOnDamageStatuses} from '../combat';
import {withInstanceManaCost} from '../mana';
import {applyStatus,placeMinionInSlot,resolveEffects} from '../effects';
import { buildLegacyCardScenario as createCardPractice } from './legacyCardScenario';
import type {GameEvent} from '../events';

const id=(n:number)=>'dec13-frost-'+String(n).padStart(3,'0');
const fixture=(n=6)=>createCardPractice(id(n),1300)!;
const instance=(cardId:string,instanceId:string)=>({cardId,instanceId});

describe('Dec 13 water/frost release',()=>{
  it('registers the 23 stable definitions, including 6 generated non-collectibles',()=>{
    const all=Array.from({length:23},(_,i)=>getCardDef(id(i+1)));
    expect(all.map(a=>a.id)).toHaveLength(23);
    expect(all.filter(a=>!a.collectible).map(a=>a.id)).toEqual([6,11,17,19,21,23].map(id));
  });
  it('dual manuals adds eight of each blade and discounts this turn only',()=>{
    const s=fixture(); const events:GameEvent[]=[];
    s.players.player.hand=[];
    resolveEffects(s,'player',getCardDef(id(6)),'cast',undefined,events);
    for (const blade of ['dec11-blue-046',id(21)]) {
      const added=s.players.player.hand.filter(x=>x.cardId===blade);
      expect(added).toHaveLength(8);
      expect(withInstanceManaCost(getCardDef(blade),added[0],s,'player').cost).toBe(0);
      expect(withInstanceManaCost(getCardDef(blade),added[0],{...s,turnNumber:s.turnNumber+1},'player').cost).toBe(getCardDef(blade).cost);
    }
  });
  it('Qingling applies Wet 4 + Freeze 1 to enemy hero if combat hits HP, not armor only',()=>{
    const s=fixture(1); const events:GameEvent[]=[];
    const q=placeMinionInSlot(s,'player',getCardDef(id(1)),'qingling',0);
    const t={kind:'HERO',playerId:'ai'} as const;
    applyOnDamageStatuses(s,'player',q,t,0,events);
    expect(s.players.ai.hero.statuses.wet).toBe(0);
    applyOnDamageStatuses(s,'player',q,t,1,events);
    expect(s.players.ai.hero.statuses.wet).toBe(4);
    expect(s.players.ai.hero.statuses.freeze).toBe(1);
  });
  it('the frost knife does not add a second Freeze and damages instead',()=>{
    const s=fixture(21); const events:GameEvent[]=[]; const t={kind:'HERO',playerId:'ai'} as const;
    const before=s.players.ai.hero.hp;
    applyStatus(s,'player',t,'freeze',1,events);
    resolveEffects(s,'player',getCardDef(id(21)),'cast',t,events);
    expect(s.players.ai.hero.hp).toBe(before-1);
    expect(s.players.ai.hero.statuses.freeze).toBe(1);
  });
  it('swiftness updates an existing stable card without a second collectible',()=>{
    const original=getCardDef('dec12-blue-023');
    expect(original.type).toBe('SORCERY');
    expect(original.keywords).toContain('COMBO');
    const s=fixture();s.players.player.graveyard=[instance(id(21),'blade')];s.players.ai.board.fill(null);
    resolveEffects(s,'player',original,'cast',undefined,[]);
    expect(s.players.player.graveyard).toEqual([]);
  });
});

import {dispatchAction} from '../reducer';
import {endTurnDiscardCount,getEndTurnHandLimit} from '../endTurnHandLimit';
import {canActivateAbility,canPlayCard,getAdjacentMoveSlots,getValidTargetsForCard,isValidMultiCreatureSelection} from '../validation';
import {combineFrostHand, FROST_WATER_KNIFE as W, FROST_ICE_KNIFE as F, getFrostAbilityCost, getFrostAvatarOptions, settleFrostStoneTurn} from '../frostWave';
import {resolveDeaths} from '../effects';
import type { GameState,MinionInstance } from '../types';

function execute(n:number,owner:GameState,events:GameEvent[]=[],x=0, target?:Parameters<typeof resolveEffects>[4]){
  return resolveEffects(owner,'player',getCardDef(id(n)),'frost-source',target,events,x);
}
function board(s:GameState,side:'player'|'ai',i:number,base='dawn_squire'):MinionInstance {
  return placeMinionInSlot(s,side,getCardDef(base),side+i,i);
}
function wet(s:GameState,m:MinionInstance,n=2){applyStatus(s,'player',{kind:'MINION',instanceId:m.instanceId},'wet',n,[]);}
function mana(s:GameState,max:number,current=max){s.players.player.maxManaPool.BLUE=max;s.players.player.manaPool.BLUE=current;s.players.player.tappedLands.BLUE=Math.max(0,max-current);}

describe('water and frost card mechanics',()=>{
  it('Winter Speed attributes its own freeze then deals damage to the same frozen creature on the next hit',()=>{
    const s=fixture(22);
    s.players.player.board.fill(null);s.players.ai.board.fill(null);
    const foe=placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'winter-foe',0,{bonusHealth:12});
    const hero=s.players.ai.hero.hp;
    s.players.player.graveyard=[instance(W,'water'),instance(F,'ice')];
    s.players.ai.graveyard=[instance(F,'opposing-blade')];
    const events:GameEvent[]=[];
    execute(22,s,events);
    const own=events.filter(e=>(e.type==='STATUS_APPLIED'||e.type==='DAMAGE_DEALT')&&e.sourceCardId===id(22));
    expect(own).toEqual([
      expect.objectContaining({type:'STATUS_APPLIED',status:'freeze',amount:1,sourceInstanceId:'frost-source',target:{kind:'MINION',instanceId:foe.instanceId}}),
      expect.objectContaining({type:'DAMAGE_DEALT',amount:1,sourceInstanceId:'frost-source',target:{kind:'MINION',instanceId:foe.instanceId}}),
    ]);
    expect(s.players.ai.graveyard).toContainEqual(instance(F,'opposing-blade'));
    expect(s.players.ai.hero.hp).toBe(hero);
  });
  it.each([[id(4),id(5),id(6)],[id(10),'dec12-blue-018',id(11)],[id(18),'dec12-blue-019',id(19)],[id(22),'dec12-blue-023',id(23)]])('combines %s and %s into %s, one copy per pair, without discarding', (a,b,c)=>{
    const s=fixture();const p=s.players.player;
    p.graveyard=[];p.hand=[instance(a,'a'),instance('dawn_squire','keep'),instance(b,'b'),instance(a,'leftover')];
    combineFrostHand(s,'player','b');
    expect(p.hand.map(x=>x.cardId)).toEqual([c,'dawn_squire',a]);
    expect(p.hand[0].coloredManaDiscount).toEqual({[getCardDef(c).color]:1});
    expect(p.graveyard).toHaveLength(0);
  });
  it('the two separate manuals grant only their own 8 blades',()=>{
    const s=fixture();s.players.player.hand=[];
    execute(4,s);expect(s.players.player.hand.map(c=>c.cardId)).toEqual(Array(8).fill(W));
    s.players.player.hand=[];execute(5,s);expect(s.players.player.hand.map(c=>c.cardId)).toEqual(Array(8).fill(F));
  });
  it('two Combo tutors skip non-Combo cards and apply discount only to the actual pairing',()=>{
    const s=fixture();const p=s.players.player;
    p.hand=[instance(id(4),'wa')];p.deck=[instance('dawn_squire','ignored'),instance(id(5),'match'),instance(id(10),'storm'),instance(id(18),'deluge')];
    execute(8,s);
    expect(p.hand).toHaveLength(1);expect(p.hand[0]).toMatchObject({cardId:id(6),coloredManaDiscount:{BLUE:1}});
    execute(9,s);
    expect(p.hand.map(c=>c.cardId)).toEqual([id(6),id(10),id(18)]);
    expect(p.deck.map(c=>c.cardId)).toEqual(['dawn_squire']);
  });
  it('on-field academy changes the discard threshold and scales its Tap cost and outputs',()=>{
    const s=fixture(2);mana(s,28);
    const p=s.players.player;
    const def=getCardDef(id(2));const ability=def.activatedAbility!;
    const played=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0].instanceId});
    const q=played.state.players.player;
    expect(getEndTurnHandLimit(played.state,'player')).toBe(14);
    expect(q.maxManaPool.BLUE).toBe(30);
    let cursor=played.state;
    for(let i=0;i<7;i++){
      const owner=cursor.players.player;const f=owner.field!;
      f.tapped=false;f.activatedUsedThisTurn=false;
      mana(cursor,30);
      expect(getFrostAbilityCost(ability,f)?.colored.BLUE).toBe(Math.min(20,2+i*3));
      const before=owner.hand.length;
      cursor=dispatchAction(cursor,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:f.instanceId,abilityId:ability.id}).state;
      expect(cursor.players.player.hand.length-before).toBe(2*Math.min(6,2+i));
      expect(canActivateAbility(cursor,'player','FIELD',f.instanceId,ability.id).valid).toBe(false);
    }
    expect(endTurnDiscardCount(cursor,'player')).toBe(cursor.players.player.hand.length-14);
    cursor.players.player.hand.push(instance('dec11-blue-053','replacement'));mana(cursor,30);
    cursor=dispatchAction(cursor,{type:'PLAY_CARD',playerId:'player',instanceId:'replacement'}).state;
    expect(getEndTurnHandLimit(cursor,'player')).toBe(10);
    expect(cursor.players.player.maxManaPool.BLUE).toBe(28);
  });
  it('Qingling discards all eligible blade types, keeps other cards, and uses at most twice per turn with no tap',()=>{
    let s=fixture(1);const q=board(s,'player',0,id(1));const a=getCardDef(q.cardId).activatedAbility!;
    s.players.ai.board.fill(null);
    s.players.player.graveyard=[];
    s.players.player.hand=[instance(W,'w1'),instance(F,'f1'),instance('dec12-blue-021','s1'),instance(W,'w2'),instance('dawn_squire','keep')];
    const action={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:q.instanceId,abilityId:a.id} as const;
    const first=dispatchAction(s,action);s=first.state;
    expect(s.players.player.hand.map(c=>c.instanceId)).toEqual(['keep']);
    expect(s.players.player.graveyard.map(c=>c.instanceId)).toEqual(['w1','f1','s1','w2']);
    expect(first.events.filter(e=>e.type==='STATUS_APPLIED'&&e.target.kind==='HERO'&&e.target.playerId==='ai')).toHaveLength(4);
    expect(s.players.player.board[0]?.tapped).toBe(false);
    expect(canActivateAbility(s,'player','MINION',q.instanceId,a.id).valid).toBe(false);
    s.players.player.hand.push(instance(F,'second'));
    s=dispatchAction(s,action).state;
    s.players.player.hand.push(instance(F,'third'));
    expect(canActivateAbility(s,'player','MINION',q.instanceId,a.id).valid).toBe(false);
    s.turnNumber+=2;
    expect(canActivateAbility(s,'player','MINION',q.instanceId,a.id).valid).toBe(true);
  });
  it.each([[18,9],[19,8],[20,8]])('card %s uses only Blue mana', (cardNumber,cost)=>{
    const card=getCardDef(id(cardNumber));
    expect(card.color).toBe('BLUE');
    expect(card.manaCost.colored).toEqual({BLUE:cost});
  });
  it('Harmony attributes a creature-only first status without dealing damage or tagging the hero',()=>{
    const s=fixture(23);
    s.players.player.board.fill(null);s.players.ai.board.fill(null);
    const foe=board(s,'ai',0);
    s.players.player.graveyard=[instance(F,'blade')];
    const hp=s.players.ai.hero.hp;
    const events:GameEvent[]=[];execute(23,s,events);
    const statuses=events.filter(e=>e.type==='STATUS_APPLIED');
    expect(statuses).toEqual([expect.objectContaining({sourceInstanceId:'frost-source',sourceCardId:id(23),
      target:{kind:'MINION',instanceId:foe.instanceId},amount:1})]);
    expect(foe.statuses.wet+foe.statuses.freeze).toBe(1);
    expect(events.some(e=>e.type==='DAMAGE_DEALT')).toBe(false);
    expect(s.players.ai.hero.hp).toBe(hp);
  });
  it('Harmony starts at 2, grows by 1 per enemy kill, and hits the enemy hero separately with capped statuses',()=>{
    const s=fixture(23);const events:GameEvent[]=[];
    s.players.ai.board.fill(null);s.players.player.board.fill(null);
    s.players.player.graveyard=Array.from({length:7},(_,i)=>instance(F,'blade'+i));
    for(let i=0;i<7;i++){const m=board(s,'ai',i);m.health=1;m.armor=0;wet(s,m);}
    const hp=s.players.ai.hero.hp;
    execute(23,s,events);
    expect(events.filter(e=>e.type==='MINION_DIED'&&e.ownerId==='ai')).toHaveLength(7);
    expect(events.flatMap(e=>e.type==='DAMAGE_DEALT'&&e.target.kind==='MINION'?[e.amount]:[])).toEqual([2,3,4,5,6,7,8]);
    const shots=events.filter(e=>e.type==='STATUS_APPLIED'&&e.target.kind==='HERO'&&e.target.playerId==='ai');
    expect(shots).toHaveLength(7);
    expect(s.players.ai.hero.statuses.freeze).toBe(1);
    expect(s.players.ai.hero.statuses.wet).toBe(6);
    expect(s.players.ai.hero.hp).toBe(hp);
    expect(s.players.player.graveyard).toHaveLength(0);
  });
  it('Harmony does not add hero statuses above existing caps and does not shoot on a nonlethal hit',()=>{
    const s=fixture(23);const events:GameEvent[]=[];
    s.players.ai.board.fill(null);s.players.player.graveyard=[instance(F,'ice')];
    const hero={kind:'HERO',playerId:'ai'} as const;
    applyStatus(s,'player',hero,'wet',6,[]);
    applyStatus(s,'player',hero,'freeze',1,[]);
    const m=board(s,'ai',0);m.health=1;m.armor=0;wet(s,m);
    execute(23,s,events);
    expect(events.filter(e=>e.type==='STATUS_APPLIED'&&e.target.kind==='HERO')).toHaveLength(0);
    expect(s.players.ai.hero.statuses.wet).toBe(6);
    expect(s.players.ai.hero.statuses.freeze).toBe(1);
    const survivor=board(s,'ai',0,id(1));wet(s,survivor);
    s.players.player.graveyard.push(instance(F,'ice2'));
    execute(23,s,events);
    expect(survivor.health).toBe(23);
    expect(events.filter(e=>e.type==='STATUS_APPLIED'&&e.target.kind==='HERO')).toHaveLength(0);
  });
  it('Blade-Dance Training taps only legal allied creatures and grants two knives per tap',()=>{
    const s=fixture(3);s.players.player.board.fill(null);s.players.ai.board.fill(null);s.players.player.hand=[];
    const usable=board(s,'player',0);usable.summoningSickness=false;
    const frozen=board(s,'player',1);frozen.summoningSickness=false;frozen.statuses.freeze=1;
    const tapped=board(s,'player',2);tapped.tapped=true;
    const sickness=board(s,'player',3);
    const enemy=board(s,'ai',0);enemy.summoningSickness=false;
    execute(3,s);
    expect(usable.tapped).toBe(true);expect(frozen.tapped).toBe(false);expect(sickness.tapped).toBe(false);expect(enemy.tapped).toBe(false);
    expect(s.players.player.hand).toHaveLength(2);
    expect(s.players.player.hand[0].cardId).toBe(s.players.player.hand[1].cardId);
  });
  it('the blue stone schedules its reward and expires its own temporary mana',()=>{
    const s=fixture(7);const p=s.players.player;mana(s,10,4);
    execute(7,s);
    const e=p.scheduledBlueEffects?.find(e=>e.cardId===id(7));
    expect(e).toMatchObject({ownerOnly:true,dueTurn:s.turnNumber+4});
    resolveEffects(s,'player',getCardDef(id(7)),'stone',undefined,[],0,e?.effects);
    expect(p.manaPool.BLUE).toBe(6);
    p.blueManaSpent=1;p.manaPool.BLUE=5;
    settleFrostStoneTurn(s,'player',[]);
    expect(p.maxManaPool.BLUE).toBe(12);
    expect(p.manaPool.BLUE).toBe(4);
    expect(p.frostStoneReward).toBeUndefined();
  });
  it.each([[10,6,0],[11,6,6],[18,0,14],[19,14,14],[20,0,0]])('row %s adds the exact blade payload to own graveyard', (n,ice,water)=>{
    const s=fixture(n);s.players.ai.board.fill(null);s.players.ai.graveyard=[];s.players.player.graveyard=[];execute(n,s);
    expect(s.players.player.graveyard.filter(c=>c.cardId===F)).toHaveLength(ice);
    expect(s.players.player.graveyard.filter(c=>c.cardId===W)).toHaveLength(water);
    expect(s.players.ai.graveyard).toHaveLength(0);
  });
  it('a Frost Storm can repeat on the same lone creature; an already-Frozen target takes damage',()=>{
    const s=fixture(10);s.players.ai.board.fill(null);
    const m=board(s,'ai',0,id(1));const events:GameEvent[]=[];
    execute(10,s,events);
    expect(m.statuses.freeze).toBe(1);
    expect(events.filter(e=>e.type==='DAMAGE_DEALT')).toHaveLength(5);
  });
  it('the Instant grants a combat-only dual status response that expires on turn advance',()=>{
    const s=fixture(12);const m=board(s,'player',0);const r={kind:'MINION',instanceId:m.instanceId} as const;const hero={kind:'HERO',playerId:'ai'} as const;
    execute(12,s,[],0,r);
    applyOnDamageStatuses(s,'player',m,hero,1,[]);
    expect(s.players.ai.hero.statuses).toMatchObject({wet:1,freeze:1});
    s.turnNumber++;
    applyOnDamageStatuses(s,'player',m,hero,1,[]);
    expect(s.players.ai.hero.statuses).toMatchObject({wet:1,freeze:1});
  });
  it('Sword Rain casts its knives through legal target rules and does not touch other cards',()=>{
    const s=fixture(13);s.players.ai.board.fill(null);board(s,'ai',3,id(1));
    s.players.player.hand=[instance(W,'w'),instance(F,'f'),instance('dawn_squire','keep')];
    const ev:GameEvent[]=[];
    execute(13,s,ev);
    expect(s.players.player.hand.map(c=>c.instanceId)).toEqual(['keep']);
    expect(ev.filter(e=>e.type==='SPELL_CAST').map(e=>e.cardId)).toEqual([W,F]);
    const water=ev.find(e=>e.type==='SPELL_CAST'&&e.cardId===W);
    expect(water).toMatchObject({target:{kind:'MINION',instanceId:'ai3'}});
  });
  it.each([['CURRENT_MANA',1],['MAX_MANA',2]] as const)('the Dancer payment %s updates its corresponding pool and grants %s knives',(paymentMode,count)=>{
    const s=fixture(14);const m=board(s,'player',0,id(14));m.summoningSickness=false;mana(s,14);
    const resolved=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:m.instanceId,abilityId:getCardDef(m.cardId).activatedAbility!.id,paymentMode});
    const p=resolved.state.players.player;
    expect(p.hand.filter(c=>c.cardId===F)).toHaveLength(count);
    expect(p.maxManaPool.BLUE).toBe(paymentMode==='MAX_MANA'?11:14);expect(p.manaPool.BLUE).toBe(11);
    expect(p.board[0]?.tapped).toBe(true);
  });
  it('Wet movement supports empty slots and qualifying swaps, never a dry target',()=>{
    const s=fixture(15);s.players.ai.board.fill(null);const a=board(s,'ai',0),b=board(s,'ai',2),c=board(s,'ai',4);
    const d=getCardDef(id(15));wet(s,a);wet(s,b);const r={kind:'MINION',instanceId:a.instanceId} as const;
    expect(getAdjacentMoveSlots(s,r,d)).toEqual([1,2,3,5,6]);
    const out=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId,target:r,slotIndex:2});
    expect(out.state.players.ai.board[0]?.instanceId).toBe(b.instanceId);
    expect(out.state.players.ai.board[2]?.instanceId).toBe(a.instanceId);
    expect(out.state.players.ai.board[4]?.instanceId).toBe(c.instanceId);
  });
  it('Water Avatar selection validates both costs and refunds 4 max mana per actual death',()=>{
    const s=fixture(16);s.players.player.board.fill(null);mana(s,20);
    s.players.player.resources.BLUE=5;
    expect(getFrostAvatarOptions(s,'player')).toContain(11);
    const instanceId=s.players.player.hand[0].instanceId;
    expect(canPlayCard(s,'player',instanceId,12).valid).toBe(false);
    const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId,xValue:11});
    const p=r.state.players.player;
    expect(p.maxManaPool.BLUE).toBe(12);expect(p.manaPool.BLUE).toBe(4);expect(p.resources.BLUE).toBe(2); // 5 spent, then the cast card contributes 2 as normal on entering the graveyard.
    const avatars=p.board.filter(m=>m?.cardId===id(17))!;
    expect(avatars).toHaveLength(2);
    for(const m of avatars)if(m){expect(m.attack).toBe(4);expect(m.health).toBe(5);}
    avatars[0]!.health=0;resolveDeaths(r.state,[]);
    expect(p.maxManaPool.BLUE).toBe(16);
  });
  it('Harbor Undertow targets both sides, up to two with Wet 2+, but never legendary',()=>{
    const s=createCardPractice('dec11-blue-008',11)!;s.players.player.board.fill(null);s.players.ai.board.fill(null);
    const mine=board(s,'player',0),enemy=board(s,'ai',1),legend=board(s,'ai',0,id(1));wet(s,mine);wet(s,enemy);wet(s,legend);
    const hand=s.players.player.hand[0].instanceId;
    const targets=getValidTargetsForCard(s,'player',hand);
    expect(targets).toHaveLength(2);expect(isValidMultiCreatureSelection(s,'player',hand,targets.filter(x=>x.kind==='MINION'))).toBe(true);
    const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:hand,targets:targets.filter(x=>x.kind==='MINION')});
    expect(r.state.players.ai.board[0]?.instanceId).toBe(legend.instanceId);
    expect(r.state.players.ai.board[1]).toBeNull();expect(r.state.players.player.board[0]).toBeNull();
  });
  it('Frostwater Knife Master (dec13-frost-020) saves its knife effect for the Tap ability', () => {
    const s = fixture(20);
    s.players.player.board.fill(null);
    s.players.ai.board.fill(null);
    s.players.player.graveyard = [];
    mana(s, 10, 10);
    const enemy1 = board(s, 'ai', 0);
    enemy1.health = 5;
    enemy1.maxHealth = 5;
    const enemy2 = board(s, 'ai', 2);
    enemy2.health = 2;
    enemy2.maxHealth = 2;
    const handId = s.players.player.hand[0].instanceId;

    const res = dispatchAction(s, { type: 'PLAY_CARD', playerId: 'player', instanceId: handId, slotIndex: 0 });
    expect(res.events.some(e => e.type === 'BATTLECRY_TRIGGERED' && e.cardId === id(20))).toBe(false);
    expect(res.state.players.player.graveyard.filter(c => c.cardId === F)).toHaveLength(0);
    expect(res.state.players.ai.board[0]?.health).toBe(5);
    expect(res.state.players.ai.board[0]?.statuses.freeze).toBe(0);
    expect(res.state.players.ai.board[2]?.health).toBe(2);
    expect(res.state.players.player.board[0]).toMatchObject({attack:8,health:3});
  });
});
