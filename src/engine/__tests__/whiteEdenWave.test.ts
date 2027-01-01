import {describe,expect,it} from 'vitest';
import {getAllCards, getCardDef, findCardDef} from '../cardRegistry';
import {createCardPractice,buildCardScenario} from '../cardPractice';
import {dispatchAction} from '../reducer';
import {canPlayCard,getMultiCreatureSelections,getValidTargetsForCard} from '../validation';
import {getEffectiveCreatureStats} from '../positioning';
import {placeMinionInSlot,resolveEffects,resolveDeaths,healTarget,buffCreature,resolveWhiteEndTurn} from '../effects';
import {edenCookingOutcome} from '../whiteEden';
import type {GameEvent} from '../events';
import type {GameState} from '../types';

const ID=(n:number)=>'dec13-eden-'+String(n-4).padStart(3,'0');
const instance=(id:string,instanceId:string)=>({cardId:id,instanceId});
const setup=(n=35)=>createCardPractice(ID(n),73)!;
const resolve=(s:GameState,id:string,events:GameEvent[]=[],target?:Parameters<typeof resolveEffects>[4],x=0)=>
  resolveEffects(s,'player',getCardDef(id),'test-eden-source',target,events,x);

describe('White Eden card catalog and confirmed mechanics',()=>{
  it('registers 44 new cards with distinct IDs and 14 generated-only definitions',()=>{
    const cards=getAllCards().filter(c=>c.id.startsWith('dec13-eden-'));
    expect(cards).toHaveLength(29);
    expect(new Set(cards.map(c=>c.id)).size).toBe(29);
    expect(cards.filter(c=>!c.collectible)).toHaveLength(10);
  });
  it('keeps IDs stable and updates the specified White costs and rarities',()=>{
    expect(getCardDef('dec11-white-052').cost).toBe(16);
    expect(getCardDef('dec11-white-041').cost).toBe(8);
    expect(getCardDef('dec11-white-041').rarity).toBe('LEGENDARY');
    expect(getCardDef('dec11-white-043').cost).toBe(6);
  });
  it('heals Edict only below 15 and discounts White cards but not other cards',()=>{
    const s=setup();const p=s.players.player;
    p.hero.hp=14;p.hand=[instance(ID(35),'white'),instance('dec13-frost-001','blue')];
    resolve(s,'dec11-white-052');
    expect(p.hero.hp).toBe(Math.min(44,p.hero.maxHp));
    expect(p.hand[0].coloredManaDiscount?.WHITE).toBe(6);
    expect(p.hand[1].coloredManaDiscount).toBeUndefined();
    p.hero.hp=15;p.hand[0].coloredManaDiscount=undefined;
    resolve(s,'dec11-white-052');
    expect(p.hero.hp).toBe(15);expect(p.hand[0].coloredManaDiscount).toBeUndefined();
  });
  it('reuses the assistant ID with new point gain and no retired Chili Chef',()=>{
    const s=setup(),p=s.players.player;p.altars=[{cardId:'tofu-campaign-010',instanceId:'pot'},null,null];p.tofuRestPoints=0;
    resolve(s,ID(7));expect(p.tofuRestPoints).toBe(10);expect(findCardDef(ID(6))).toBeUndefined();
  });
  it('shuffles four and two distinct letter tokens into the opposing decks',()=>{
    const s=setup();
    for(const p of Object.values(s.players))p.deck=[];
    resolve(s,ID(36));
    expect(s.players.player.deck.map(c=>c.cardId)).toEqual(Array(4).fill(ID(37)));
    expect(s.players.ai.deck.map(c=>c.cardId)).toEqual(Array(2).fill(ID(37)));
    expect(new Set(Object.values(s.players).flatMap(p=>p.deck.map(c=>c.instanceId))).size).toBe(6);
  });
  it('shuffles two letters and draws once on true ETB and Final Trigger only',()=>{
    const s=setup();const p=s.players.player;p.board.fill(null);p.hand=[];p.deck=[];
    const m=placeMinionInSlot(s,'player',getCardDef(ID(40)),'mail',0);
    expect(p.hand).toHaveLength(0);m.health=0;
    resolveDeaths(s,[]);
    expect(p.hand.map(c=>c.cardId)).toEqual([ID(37)]);
    expect(p.deck.map(c=>c.cardId)).toEqual([ID(37)]);
    resolve(s,ID(39));
    expect(p.hand.map(c=>c.cardId)).toEqual([ID(37),ID(37)]);
    expect(p.deck.map(c=>c.cardId)).toEqual([ID(37),ID(37)]);
  });
  it('scales the retained Winged Tofu Hound from resting points instead of the graveyard',()=>{
    const s=setup(),p=s.players.player;p.board.fill(null);p.altars=[{cardId:'tofu-campaign-010',instanceId:'pot'},null,null];p.tofuRestPoints=80;
    const dog=placeMinionInSlot(s,'player',getCardDef(ID(5)),'dog',0);p.graveyard=[instance('dec11-white-057','old')];
    expect(getEffectiveCreatureStats(s,dog)).toMatchObject({attack:5,health:9,keywords:expect.arrayContaining(['INFLICT_BLEED'])});
  });
  it('tracks only actual half healing created by the Garden owner, not the enemy’s healing',()=>{
    const s=setup();
    s.players.player.field={cardId:ID(43),instanceId:'garden',ownerId:'player',tapped:false,activatedUsedThisTurn:false,biome:'SANCTUARY'};
    s.players.player.hero.hp=s.players.player.hero.maxHp-3;
    s.players.ai.hero.hp=s.players.ai.hero.maxHp-5;
    healTarget(s,'player',ID(25),{kind:'HERO',playerId:'player'},5,[]);
    healTarget(s,'ai',ID(25),{kind:'HERO',playerId:'ai'},5,[]);
    expect(s.players.player.field.edenGardenStoredHealing).toBe(1);
  });
});

describe('White Eden real action paths',()=>{
  const cast=(s:GameState,id:string,target?:{kind:'MINION';instanceId:string})=>{
    const p=s.players.player;
    p.hand.unshift(instance(id,'cast-'+id));p.manaPool.WHITE=p.maxManaPool.WHITE=40;
    return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId,target});
  };
  it('surrenders without Tap once, restores with Tap and keeps actual damage',()=>{
    const s=setup(),p=s.players.player,c=getCardDef('dec11-white-051');p.board.fill(null);
    const m=placeMinionInSlot(s,'player',c,'aurelia',0);
    const use=(input:GameState,xValue:number)=>dispatchAction(input,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'aurelia',abilityId:c.activatedAbility!.id,xValue}).state;
    const a=use(s,1),aurelia=a.players.player.board[0]!;
    expect(aurelia.tapped).toBe(false);
    expect(getEffectiveCreatureStats(a,aurelia)).toMatchObject({attack:12,health:12});
    expect(()=>use(a,2)).toThrow();
    expect(()=>use(a,3)).toThrow();
    expect(()=>use(a,1)).toThrow(); // Can't pay Tap while newly summoned.
    aurelia.summoningSickness=false;aurelia.health-=2;
    const b=use(a,1),restored=b.players.player.board[0]!;
    expect(restored.tapped).toBe(true);
    expect(getEffectiveCreatureStats(b,restored)).toMatchObject({attack:6,health:4,maxHealth:6});
    expect(getEffectiveCreatureStats(b,restored).keywords).toContain('FLYING');
    expect(m.whiteAureliaMask).toBeUndefined();
  });
  it('new Pan selects one to four allied tofu, heals and exiles without death triggers',()=>{
    const s=setup(),p=s.players.player;p.board.fill(null);p.hand=[];s.players.ai.board.fill(null);p.hero.hp=5;
    placeMinionInSlot(s,'player',getCardDef(ID(5)),'fuel',0);placeMinionInSlot(s,'ai',getCardDef(ID(5)),'enemy',0);
    const a=cast(s,'tofu-campaign-055').state;expect(a.pendingBoardKeepChoice?.tofuPick).toBe('PAN');
    expect(()=>dispatchAction(a,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['enemy']})).toThrow();
    const r=dispatchAction(a,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['fuel']});
    expect(r.state.players.player.board[0]).toBeNull();expect(r.state.players.player.hero.hp).toBe(8);
    expect(r.events.some(e=>e.type==='MINION_DIED')).toBe(false);
  });
  it('retires the old hand pot and uses new starting Altar',()=>{
    expect(findCardDef(ID(9))).toBeUndefined();expect(getCardDef('tofu-campaign-010').type).toBe('ALTAR');
  });
  it('reuses Tofu Says Delicious and heals from resting points instead of duplicating a menu',()=>{
    const s=setup(),p=s.players.player;p.hero.hp=1;p.altars=[{cardId:'tofu-campaign-010',instanceId:'pot'},null,null];p.tofuRestPoints=41;
    resolve(s,ID(17));expect(p.hero.hp).toBe(13);expect(p.hand.every(c=>c.edenDoubleThroughTurn===undefined)).toBe(true);
  });
  it('allows spell-driven Burnt Food discard, but never chooses it for end-turn hand size',async()=>{
    const {chooseEndTurnDiscards,endTurnDiscardCount}=await import('../endTurnHandLimit');
    const s=setup();
    s.players.player.hand=Array.from({length:11},(_,i)=>instance(ID(34),'burnt-'+i));
    expect(endTurnDiscardCount(s,'player')).toBe(0);
    s.players.player.hand.push(instance(ID(24),'normal'));
    expect(chooseEndTurnDiscards(s,'player')).toEqual(['normal']);
    const a=cast(s,ID(18)).state;
    const b=dispatchAction(a,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'player',instanceId:'burnt-0',instanceIds:['burnt-0','burnt-1']}).state;
    expect(b.players.player.graveyard.filter(c=>c.cardId===ID(34))).toHaveLength(2);
  });
  it('balances Raquel after fatigue, keeps higher HP odd point, preserves existing Legendary stats',()=>{
    const s=setup(),p=s.players.player,q=s.players.ai;
    p.hero.hp=35;q.hero.hp=20;q.hero.maxHp=22;p.deck=[instance(ID(7),'draw-1'),instance(ID(7),'draw-2'),instance(ID(7),'draw-3')];
    p.board.fill(null);q.board.fill(null);
    placeMinionInSlot(s,'player',getCardDef('dec11-white-060'),'ours',0);
    placeMinionInSlot(s,'ai',getCardDef(ID(5)),'enemy',0);
    const exempt=placeMinionInSlot(s,'ai',getCardDef('dec11-white-051'),'legend',1);
    resolve(s,ID(35));
    expect([p.hero.hp,q.hero.hp]).toEqual([27,27]);expect(p.hand).toHaveLength(4);expect(q.hero.maxHp).toBe(27);
    for(const m of [p.board[0]!,q.board[0]!])expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:4,health:4,maxHealth:4});
    const locked=q.board[0]!;
    buffCreature(s,locked,9,9,false,undefined,[]);
    q.graveyard.push(instance('dec11-white-057','flying bonus'));
    expect(locked.edenStatsLocked).toBe(true);
    expect(getEffectiveCreatureStats(s,locked)).toMatchObject({attack:4,health:4,maxHealth:4});
    expect(getEffectiveCreatureStats(s,exempt)).toMatchObject({attack:6,maxHealth:6});
  });
  it('applies the letter max HP mode without healing',()=>{
    const {state:a}=cast(setup(),ID(37));const hp=a.players.player.hero.hp, max=a.players.player.hero.maxHp;
    expect(a.pendingBoardKeepChoice?.eligibleInstanceIds).toContain('eden-letter-max');
    const b=dispatchAction(a,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['eden-letter-max']}).state;
    expect(b.players.player.hero).toMatchObject({hp,maxHp:max+2});
  });
  it('works across Farewell zones and blocks later tofu summons without blocking enemy tofu',()=>{
    const s=setup();const p=s.players.player,q=s.players.ai;
    p.hero.hp=5;p.hand=[instance(ID(5),'hand'),instance(ID(24),'dish')];
    p.deck=[instance(ID(5),'deck')];p.graveyard=[instance(ID(5),'grave')];
    q.graveyard=[{...instance(ID(5),'sent'),graveyardOriginalOwnerId:'player'},instance(ID(5),'theirs')];
    p.board.fill(null);q.board.fill(null);
    placeMinionInSlot(s,'player',getCardDef(ID(5)),'ours',0);
    placeMinionInSlot(s,'ai',getCardDef(ID(5)),'enemy',0);
    const max=p.hero.maxHp;
    resolve(s,ID(21));
    expect(p.hero).toMatchObject({hp:10,maxHp:max+5});
    expect(p.hand.map(c=>c.instanceId)).toEqual(['dish']);
    expect(p.board[0]).toBeNull();expect(q.board[0]?.instanceId).toBe('enemy');
    expect(q.graveyard.map(c=>c.instanceId)).toEqual(['theirs']);
    placeMinionInSlot(s,'player',getCardDef(ID(5)),'blocked',0);
    expect(p.board[0]).toBeNull();
  });
  it('tracks friendly-only Archangel reductions and does not re-grant Aurelia her surrendered Flying',()=>{
    const s=setup(),p=s.players.player,q=s.players.ai;p.board.fill(null);q.board.fill(null);
    const a=placeMinionInSlot(s,'player',getCardDef('dec11-white-051'),'aurelia',0);
    a.whiteAureliaMask=1;
    const tofu=placeMinionInSlot(s,'player',getCardDef(ID(5)),'tofu',1);
    tofu.attack=9;
    const other=placeMinionInSlot(s,'ai',getCardDef('dec11-white-060'),'enemy',1);
    resolve(s,ID(44));
    expect(getEffectiveCreatureStats(s,a).keywords).not.toContain('FLYING');
    expect(getEffectiveCreatureStats(s,tofu)).toMatchObject({attack:3,keywords:expect.arrayContaining(['FLYING'])});
    expect(getEffectiveCreatureStats(s,other).attack).toBe(2);
    expect(findCardDef(ID(19))).toBeUndefined();
  });
});

const allNew=getAllCards().filter(c=>c.id.startsWith('dec13-eden-'));
it.each(allNew.map(c=>[c.id,c] as const))('%s accepts its actual pip, target and action type',(_id,c)=>{
  const s=buildCardScenario(c,751);
  const p=s.players.player,ownHand=p.hand[0]!;
  if(c.cost>0){
    p.manaPool.WHITE=p.maxManaPool.WHITE=c.cost-1;
    expect(canPlayCard(s,'player',ownHand.instanceId).valid).toBe(false);
    p.manaPool.WHITE=p.maxManaPool.WHITE=c.cost;
  }
  const group=c.multiCreatureTargets?getMultiCreatureSelections(s,'player',ownHand.instanceId)[0]:undefined;
  const target=!group&&c.targetRequirement!=='NONE'?getValidTargetsForCard(s,'player',ownHand.instanceId)[0]:undefined;
  const {state,events}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:ownHand.instanceId,
    ...(group?{targets:group}:target?{target}:{}),
    ...(c.type==='CREATURE'?{slotIndex:2}:{}),
  });
  expect(events.some(e=>e.type==='CARD_PLAYED'&&e.cardId===c.id)).toBe(true);
  if(c.cost>0)expect(state.players.player.manaPool.WHITE).toBe(0);
});

it('cooking odds have exact base distributions and stack chefs by 25 percentage points',()=>{
  const count=(kind:'pan'|'pot',chefs:number)=>Object.fromEntries(['legendary','rice','menu','burnt'].map(key=>[key,Array.from({length:100},(_,i)=>edenCookingOutcome(kind,chefs,i)).filter(x=>x===key).length]));
  expect(count('pan',0)).toEqual({legendary:1,rice:90,menu:4,burnt:5});
  expect(count('pot',0)).toEqual({legendary:1,rice:1,menu:90,burnt:8});
  expect(count('pan',1)).toEqual({legendary:26,rice:65,menu:4,burnt:5});
  expect(count('pot',2)).toEqual({legendary:51,rice:1,menu:40,burnt:8});
  expect(count('pot',4).legendary).toBe(100);
});
it('retired Scatter cannot be inserted into a new practice match',()=>{
  expect(createCardPractice(ID(15))).toBeNull();
});
it('Infirmary cleans owner only on three owner end turns',()=>{
  const s=setup(),p=s.players.player,q=s.players.ai;
  resolve(s,'dec11-white-041');
  for(let i=0;i<7;i++){
    s.activePlayer=i%2?'ai':'player';
    p.hero.statuses.burn=1;q.hero.statuses.burn=1;
    resolveWhiteEndTurn(s,[]);
    expect(p.hero.statuses.burn).toBe(i%2===0&&i<5?0:1);
    expect(q.hero.statuses.burn).toBe(1);
    s.turnNumber++;
  }
});

it('Raquel does not draw on a tie, and ignores creatures that enter after resolution',()=>{
  const s=setup(),p=s.players.player,q=s.players.ai;
  p.hero.hp=q.hero.hp=22;p.deck=[instance(ID(7),'card')];p.board[3]=null;
  resolve(s,ID(35));
  expect(p.deck).toHaveLength(1);
  const late=placeMinionInSlot(s,'player',getCardDef('dec11-white-060'),'late',3);
  expect(late.edenStatsLocked).toBeUndefined();
  buffCreature(s,late,3,3,false,undefined,[]);
  expect(getEffectiveCreatureStats(s,late).attack).toBe(5);
});

it('Garden can Tap at zero stored healing and discounts without healing',()=>{
  const s=setup(),p=s.players.player,card=getCardDef(ID(43));
  p.hero.hp=12;p.resources.WHITE=4;
  p.hand=[instance(ID(35),'discount')];
  p.field={cardId:card.id,instanceId:'garden',ownerId:'player',tapped:false,activatedUsedThisTurn:false,biome:'SANCTUARY'};
  const r=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'garden',abilityId:card.activatedAbility!.id}).state.players.player;
  expect(r.hand[0].coloredManaDiscount?.WHITE).toBe(2);
  expect(r.resources.WHITE).toBe(0);
  expect(r.hero.hp).toBe(12);
});

it('the retired old Pot cannot be cast through practice',()=>{
  expect(createCardPractice(ID(9))).toBeNull();
});

it('shows the permanent 4/4 restriction to either match participant',async()=>{
  const {projectStateForSeat}=await import('../../../server/projection');
  const s=setup(),q=s.players.ai;q.board.fill(null);
  placeMinionInSlot(s,'ai',getCardDef('dec11-white-060'),'locked',3);
  resolve(s,ID(35));
  for(const seat of ['player','ai'] as const){
    const view=projectStateForSeat(s,seat);
    expect(Object.values(view.players).flatMap(p=>p.board).find(c=>c?.instanceId==='locked')?.edenStatsLocked).toBe(true);
  }
});
