import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef,getRandomCollectibleCards} from '../cardRegistry';
import {dispatchAction,endTurnOnTimeout} from '../reducer';
import {placeMinionInSlot,resolveEffects} from '../effects';
import {canPlayCard} from '../validation';
import {getEffectiveCreatureStats} from '../positioning';
import {finishGrayV2Afk} from '../grayV2';
import {projectEventsForSeat} from '../../../server/projection';
import type {PlayerId,GameState} from '../types';
import type {GameEvent} from '../events';
const id=(n:number)=>'gray-v2-'+String(n).padStart(3,'0');
const setup=()=>{const s=createCardPractice(id(21),7)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.deck=[];p.graveyard=[];p.field=null;}s.turnNumber=8;return s;};
function spawn(s:GameState,side:PlayerId,card:string,slot:number){const key='v2-'+side+'-'+slot;placeMinionInSlot(s,side,getCardDef(card),key,slot);const m=s.players[side].board[slot]!;m.enteredBoardAtTurn=s.turnNumber-1;return m;}
function cast(s:GameState,card:string,target?:{kind:'MINION';instanceId:string}){const e:GameEvent[]=[];resolveEffects(s,'player',getCardDef(card),'v2-cast',target,e);return e;}
describe('Gray V2 batch one concrete outcomes',()=>{
 it('returns exact public card definitions, tokens are not draftable',()=>{
  const p=getCardDef('dec12-gray-012'),t=getCardDef(id(49)),thanks=getCardDef('gray-v2-thanks');
  expect(p).toMatchObject({color:'WHITE',cost:0,attack:1,health:2,collectible:false});
  expect(t).toMatchObject({color:'WHITE',cost:0,attack:0,health:3,keywords:['WALL'],collectible:false});
  expect(thanks).toMatchObject({cost:40,collectible:false,effects:[],description:'ขอบคุณที่เสียเวลา'});
  expect(getRandomCollectibleCards().some(c=>[p.id,t.id,thanks.id,'dec12-gray-031','dec12-gray-036'].includes(c.id))).toBe(false);
 });
 it.each([[-1,2,1],[0,0,0],[1,1,2]])('minute hand compares exact clock (%i)',(diff,a,h)=>{
   const s=setup(),m=spawn(s,'ai',id(21),0);s.clock.remainingMs.player=s.clock.remainingMs.ai+diff;
   const before=getEffectiveCreatureStats(s,m);cast(s,id(29),{kind:'MINION',instanceId:m.instanceId});
   expect(getEffectiveCreatureStats(s,m).attack-before.attack).toBe(a);expect(getEffectiveCreatureStats(s,m).maxHealth-before.maxHealth).toBe(h);
 });
 it('wave deals 1 to Gray cost and 2 to other colors on both boards',()=>{
  const s=setup(),gray=spawn(s,'player',id(21),0),other=spawn(s,'ai','dec12-gray-012',0);
  const e=cast(s,id(74));expect(e.filter(x=>x.type==='DAMAGE_DEALT').map(x=>x.amount)).toEqual([1,2]);
  expect(gray.health).toBe(5);expect(other.health).toBe(0);
 });
 it('clock cost cards reject insufficient time and spend the actual cost',()=>{
  const s=createCardPractice(id(30),4)!;s.clock.remainingMs.player=14_999;expect(canPlayCard(s,'player',s.players.player.hand[0].instanceId).valid).toBe(false);
  s.clock.remainingMs.player=50_000;const target=s.players.ai.board.find(Boolean)!;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId,target:{kind:'MINION',instanceId:target.instanceId}});
  expect(r.state.clock.remainingMs.player).toBe(35_000);
 });
 it('two passenger summons are real tokens',()=>{const s=setup();cast(s,id(39));expect(s.players.player.board.filter(Boolean).map(m=>m!.cardId)).toEqual(['dec12-gray-012','dec12-gray-012']);});
 it('opponent turn only instant is not legal in own main',()=>{const s=createCardPractice(id(34),4)!;expect(canPlayCard(s,'player',s.players.player.hand[0].instanceId).valid).toBe(true);s.turnStep='MAIN_1';s.activePlayer='player';s.combat=null;expect(canPlayCard(s,'player',s.players.player.hand[0].instanceId).valid).toBe(false);});
 it('AFK tracks manual and timeout, skips forced and just-entered creatures, rewards caps',()=>{
  const s=setup(),p=s.players.player,cat=spawn(s,'player',id(12),0),bear=spawn(s,'player',id(64),1),guard=spawn(s,'player',id(13),2),fresh=spawn(s,'player',id(12),3);fresh.enteredBoardAtTurn=s.turnNumber;
  const time=s.clock.remainingMs.player;const e:GameEvent[]=[];finishGrayV2Afk(s,'player',true,e);expect(cat.maxHealth).toBe(4);expect(bear.attack).toBe(5);expect(fresh.maxHealth).toBe(3);expect(s.clock.remainingMs.player).toBe(time+15_000);
  expect(projectEventsForSeat(e,'ai').find(e=>e.type==='GRAY_V2_AFK_COMPLETED')).toMatchObject({playerId:'ai',mode:'manual'});
  for(let i=0;i<5;i++){s.turnNumber+=2;finishGrayV2Afk(s,'player',false,[]);}
  expect(cat.maxHealth).toBe(6);expect(bear.attack).toBe(8);expect(bear.maxHealth).toBe(9);expect(s.clock.remainingMs.player).toBe(time+45_000);expect(guard.grayV2AfkUses).toBe(3);
  p.grayV2ActedAtTurn=s.turnNumber;finishGrayV2Afk(s,'player',true,[]);expect(p.grayV2LastOwnTurnWasAfk).toBe(false);
  s.turnNumber+=2;p.grayAfkOwnerTurnsRemaining=2;finishGrayV2Afk(s,'player',true,[]);expect(p.grayV2LastOwnTurnWasAfk).toBe(false);
 });
 it('actual reducer marks play as activity; voluntary or timeout ending with no act qualifies',()=>{
  const s=setup();const m=spawn(s,'player',id(12),0);s.players.player.hand=[{cardId:id(31),instanceId:'spell'}];s.players.player.manaPool.GRAY=10;s.players.player.maxManaPool.GRAY=10;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell'});expect(r.state.players.player.grayV2ActedAtTurn).toBe(s.turnNumber);
  const end=dispatchAction(r.state,{type:'END_TURN',playerId:'player'});expect(end.state.players.player.grayV2LastOwnTurnWasAfk).toBe(false);
  expect(end.state.players.player.board[0]?.maxHealth).toBe(m.maxHealth);
  const q=setup();spawn(q,'player',id(12),0);const z=endTurnOnTimeout(q,'player');expect(z.state.players.player.grayV2LastOwnTurnWasAfk).toBe(true);expect(z.events.find(e=>e.type==='GRAY_V2_AFK_COMPLETED')).toMatchObject({mode:'timeout'});
 });
 it('idle timeout and manual end qualify once; played-card timeout does not phase the frog or award AFK',()=>{
  for(const mode of ['manual','timeout','active-timeout'] as const){
   const s=setup();const frog=spawn(s,'player','dec13-time-016',0);spawn(s,'player',id(12),1);
   s.players.player.hand=[{cardId:id(31),instanceId:'activity'}];s.players.player.manaPool.GRAY=10;s.players.player.maxManaPool.GRAY=10;
   const base=mode==='active-timeout'?dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'activity'}).state:s;
   const out=mode==='manual'?dispatchAction(base,{type:'END_TURN',playerId:'player'}):endTurnOnTimeout(base,'player');
   const eligible=mode!=='active-timeout';
   expect(out.state.players.player.grayV2LastOwnTurnWasAfk).toBe(eligible);
   expect(out.events.filter(e=>e.type==='GRAY_V2_AFK_COMPLETED')).toHaveLength(eligible?1:0);
   expect(out.state.players.player.phasedOut.filter(e=>e.minion.instanceId===frog.instanceId)).toHaveLength(eligible?1:0);
   if(eligible)expect(out.state.players.player.phasedOut.find(e=>e.minion.instanceId===frog.instanceId)?.minion.grayV2AfkUses).toBe(1);
  }
 });
 it('blanket layers each trigger three times, sleep reward uses prior turn, beds summon at most three independently',()=>{
  const s=setup(),m=spawn(s,'player',id(21),0);cast(s,id(28));cast(s,id(28));cast(s,id(38));cast(s,id(38));
  const hp=s.players.player.hero.hp=10;
  for(let i=0;i<4;i++){s.turnNumber+=2;finishGrayV2Afk(s,'player',true,[]);}
  expect(m.maxHealth).toBe(12);expect(m.grayV2BlanketLayers).toEqual([]);
  expect(s.players.player.board.filter(x=>x?.cardId===id(49))).toHaveLength(6);
  cast(s,id(36));expect(s.players.player.hero.hp).toBe(hp+6);
 });
});

import {advanceGrayPugs} from '../grayChaos';
import {nextRandom,nextInt} from '../rng';
import {returnPhasedCreatures,startTurn} from '../effects';
function seedPair(a:(v:number)=>boolean,b:(v:number)=>boolean=()=>true){
 for(let seed=1;seed<100000;seed++){const x=nextRandom(seed),y=nextRandom(x.nextState);if(a(x.value)&&b(y.value))return seed;}throw Error('no seed');
}
describe('Phase and owner-turn Gray V2',()=>{
 it.each([18,19])('ETB choice is real, phase %i gets correct return stats and no ETB repeat',n=>{
   const s=createCardPractice(id(n),11)!;const instance=s.players.player.hand[0].instanceId;
   const play=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:instance,slotIndex:3});
   expect(play.state.pendingBoardKeepChoice?.eligibleInstanceIds).toContain('gray-v2-phase-3');
   const r=dispatchAction(play.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['gray-v2-phase-3']});
   expect(r.state.players.player.phasedOut[0]).toMatchObject({turnsRemaining:3,bonusAttack:n===18?2:3,bonusHealth:n===18?2:1});
   for(let j=0;j<3;j++){r.state.turnNumber+=2;returnPhasedCreatures(r.state,'player',[],'START');}
   const m=r.state.players.player.board.find(x=>x?.instanceId===instance)!;expect(m).toBeTruthy();expect(m.attack).toBe(n===18?2:5);expect(m.maxHealth).toBe(n===18?5:3);expect(m.keywords.includes('REACH')).toBe(n===18);
 });
 it('cat grants persistent scent to selected Pug; Pug reward is return-only and scent sets 20%',()=>{
   const s=setup(),p=spawn(s,'player','dec12-gray-053',0);spawn(s,'player','dec13-time-004',1);
   cast(s,'dec13-time-004',{kind:'MINION',instanceId:p.instanceId});expect(p.grayV2CatScent).toBe(true);s.players.player.board[1]=null;
   s.rngState=seedPair(x=>x<.8,y=>y<.05);advanceGrayPugs(s,'player',[]);expect(s.players.player.hand).toHaveLength(0);
   s.turnNumber+=2;s.rngState=seedPair(x=>x<.2,y=>y>.05&&y<.2);advanceGrayPugs(s,'player',[]);
   expect(s.players.player.board[0]?.grayV2CatScent).toBe(true);expect(s.players.player.hand).toHaveLength(1);expect(getCardDef(s.players.player.hand[0].cardId).rarity).toBe('EPIC');
 });
 it('rabbit cannot leave and return on same start; successful return grants exact recorded reward',()=>{
  const s=setup();spawn(s,'player',id(58),0);s.rngState=seedPair(x=>x<.8);const old=s.clock.remainingMs.player;
  advanceGrayPugs(s,'player',[]);expect(s.players.player.phasedOut).toHaveLength(1);expect(s.clock.remainingMs.player).toBe(old);
  s.turnNumber+=2;s.rngState=seedPair(x=>x<.3,y=>y>=.95);advanceGrayPugs(s,'player',[]);
  expect(s.players.player.phasedOut).toHaveLength(0);expect(s.clock.remainingMs.player-old).toBe(120_000);
 });
 it('monkey rolls a fair D6 and on 1–2 waits then rolls only 3–6',()=>{
  const s=setup(),m=spawn(s,'player',id(16),0);
  for(let seed=1;;seed++){const r=nextInt(seed,6);if(r.value<2){s.rngState=seed;break;}}
  resolveEffects(s,'player',getCardDef(id(16)),m.instanceId,undefined,[]);
  const entry=s.players.player.phasedOut[0];expect(entry.turnsRemaining).toBeGreaterThanOrEqual(1);
  for(let j=0;j<2;j++)returnPhasedCreatures(s,'player',[],'START');
  const returned=s.players.player.board[0]!;expect([3,4]).toContain(returned.attack);expect([4,5]).toContain(returned.health);expect(returned.grayV2ReturnReward).toBeUndefined();
 });
 it('inspector gets two actual cards only after successful return',()=>{
  const s=setup(),m=spawn(s,'player',id(59),0);s.players.player.deck=Array.from({length:4},(_,i)=>({instanceId:'draw-'+i,cardId:'dawn_squire'}));
  resolveEffects(s,'player',getCardDef(id(59)),m.instanceId,undefined,[]);const n=s.players.player.phasedOut[0].turnsRemaining;
  for(let j=0;j<n-1;j++){returnPhasedCreatures(s,'player',[],'START');expect(s.players.player.hand).toHaveLength(0);}
  returnPhasedCreatures(s,'player',[],'START');expect(s.players.player.hand).toHaveLength(2);
  returnPhasedCreatures(s,'player',[],'START');expect(s.players.player.hand).toHaveLength(2);
 });
});
it('Dice Cat uses real 10-second cost and disables only after rolling six; Ticket Collector resets chance on a win',()=>{
 const s=setup(),cat=spawn(s,'player',id(15),0),ticket=spawn(s,'player',id(17),1);
 const act=(m:typeof cat,card:string)=>({type:'ACTIVATE_ABILITY' as const,playerId:'player' as const,sourceKind:'MINION' as const,instanceId:m.instanceId,abilityId:card+'-luck'});
 const choose=(limit:number,pred:(n:number)=>boolean)=>{for(let seed=1;;seed++){if(pred(nextInt(seed,limit).value))return seed;}};
 s.rngState=choose(6,n=>n<5);const before=s.clock.remainingMs.player;
 let r=dispatchAction(s,act(cat,id(15)));expect(r.state.clock.remainingMs.player).toBe(before-10000);expect(r.state.players.player.board[0]?.grayV2LuckWins??0).toBe(0);
 expect(()=>dispatchAction(r.state,act(cat,id(15)))).toThrow();r.state.players.player.board[0]!.activatedUsedThisTurn=false;
 r.state.rngState=choose(6,n=>n===5);r=dispatchAction(r.state,act(cat,id(15)));
 expect(r.state.players.player.board[0]).toMatchObject({grayV2LuckWins:1,attack:3,health:4});
 r.state.players.player.board[0]!.activatedUsedThisTurn=false;expect(()=>dispatchAction(r.state,act(cat,id(15)))).toThrow();
 r.state.rngState=choose(100,n=>n>=25);r=dispatchAction(r.state,act(ticket,id(17)));expect(r.state.players.player.board[1]?.grayV2LuckFailures).toBe(1);
 r.state.players.player.board[1]!.activatedUsedThisTurn=false;r.state.rngState=choose(100,n=>n>=25&&n<50);r=dispatchAction(r.state,act(ticket,id(17)));
 expect(r.state.players.player.board[1]).toMatchObject({grayV2LuckWins:1,grayV2LuckFailures:0,attack:4,health:6});
});

describe('Gray V2 pending effects',()=>{
 it('Void Ticket counts only the target owner’s starts, exiles if board full, cannot select legendary',()=>{
   const s=setup(),m=spawn(s,'ai',id(21),0);
   const legend=spawn(s,'ai','dec13-time-007',1);
   s.players.player.hand=[{instanceId:'ticket',cardId:id(72)}];s.players.player.manaPool.GRAY=10;
   expect(()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'ticket',target:{kind:'MINION',instanceId:legend.instanceId}})).toThrow();
   s.players.ai.board[1]=null;
   cast(s,id(72),{kind:'MINION',instanceId:m.instanceId});
   const entry=s.players.ai.phasedOut[0],n=entry.turnsRemaining;
   expect(n).toBeGreaterThanOrEqual(1);expect(n).toBeLessThanOrEqual(6);expect(entry.exileIfBoardFull).toBe(true);
   for(let i=0;i<7;i++)spawn(s,'ai',id(21),i);
   returnPhasedCreatures(s,'player',[],'START');expect(entry.turnsRemaining).toBe(n);
   for(let i=0;i<n-1;i++)returnPhasedCreatures(s,'ai',[],'START');
   const e:GameEvent[]=[];returnPhasedCreatures(s,'ai',e,'START');
   expect(s.players.ai.phasedOut).toHaveLength(0);expect(e).toContainEqual(expect.objectContaining({type:'CREATURE_LEFT_BOARD',instanceId:m.instanceId,destination:'EXILE'}));
 });
 it('AFK Armor and Blast track independently, skip cast turn and schedule blast once at next owner start',()=>{
   const s=setup(),p=s.players.player,old=p.hero.armor;cast(s,id(118));cast(s,id(119));p.grayV2ActedAtTurn=s.turnNumber;
   finishGrayV2Afk(s,'player',true,[]);expect(p.hero.armor).toBe(old);
   for(let i=0;i<3;i++){s.turnNumber+=2;finishGrayV2Afk(s,'player',true,[]);}
   expect(p.hero.armor).toBe(old+9);expect(p.grayV2AfkJobs).toEqual([]);
   expect(p.scheduledBlueEffects).toContainEqual(expect.objectContaining({cardId:id(118),dueTurn:s.turnNumber+2,ownerOnly:true,effects:[{type:'AOE_ENEMY_MINIONS',amount:8}]}));
   const victim=spawn(s,'ai',id(21),0);
   s.turnNumber++;s.activePlayer='ai';startTurn(s,'ai',[]);expect(victim.health).toBe(6);
   s.turnNumber++;s.activePlayer='player';const e:GameEvent[]=[];startTurn(s,'player',e);
   expect(e.some(x=>x.type==='DAMAGE_DEALT'&&x.amount===8)).toBe(true);
   expect(s.players.player.scheduledBlueEffects).toHaveLength(0);finishGrayV2Afk(s,'player',true,[]);expect(s.players.player.hero.armor).toBe(old+9);
 });
});

import {advanceGrayV2Jobs} from '../grayV2';
import {creatureSleepStacks} from '../greenHydraQueen';
describe('Gray V2 scheduled choices and grave costs',()=>{
 it('Alarm counts only next two owner turns then grants +2/+2 once',()=>{
   const s=setup(),m=spawn(s,'player',id(21),0);cast(s,id(20),{kind:'MINION',instanceId:m.instanceId});
   expect(creatureSleepStacks(m)).toBe(1);finishGrayV2Afk(s,'player',true,[]);
   expect(m.grayV2Alarm?.turns).toBe(2);s.turnNumber+=2;finishGrayV2Afk(s,'player',true,[]);
   expect(m.grayV2Alarm?.turns).toBe(1);s.turnNumber+=2;finishGrayV2Afk(s,'player',true,[]);
   expect(creatureSleepStacks(m)).toBe(0);expect(m.attack).toBe(3);expect(m.maxHealth).toBe(8);
 });
 it('station keeper generates an eligible common on next own start only, twice maximum',()=>{
   const s=setup(),m=spawn(s,'player',id(63),0);
   for(let i=0;i<3;i++){s.turnNumber+=2;finishGrayV2Afk(s,'player',true,[]);}
   expect(m.grayV2AfkUses).toBe(2);expect(s.players.player.scheduledBlueEffects).toHaveLength(2);
   const d=getCardDef(id(63));resolveEffects(s,'player',d,m.instanceId,undefined,[],0,[{type:'GRAY_V2',action:'AFK_COMMON_REWARD'}]);
   const c=getCardDef(s.players.player.hand[0].cardId);expect(c).toMatchObject({rarity:'COMMON',type:'CREATURE'});expect(c.cost).toBeLessThanOrEqual(2);
 });
 it('appointment buffs the later occupant, not the original, only once; knight supports up to two empty slots',()=>{
   const s=setup();spawn(s,'player',id(21),0);cast(s,id(71));
   const r=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['gray-v2-slot-0']}).state;
   r.players.player.board[0]=null;const replacement=spawn(r,'player',id(21),0);
   r.turnNumber+=2;advanceGrayV2Jobs(r,'player',[]);expect(replacement.attack).toBe(1);
   r.turnNumber+=2;advanceGrayV2Jobs(r,'player',[]);expect(replacement.attack).toBe(4);advanceGrayV2Jobs(r,'player',[]);expect(replacement.attack).toBe(4);
   cast(r,id(104));expect(r.pendingBoardKeepChoice?.eligibleInstanceIds).not.toContain('gray-v2-slot-0');
   const z=dispatchAction(r,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['gray-v2-slot-1','gray-v2-slot-2']}).state;
   expect(z.players.player.grayV2SlotJobs).toHaveLength(2);
 });
 it('tickets exile physically chosen cards from either grave and award exact elapsed time',()=>{
   const s=setup();s.players.player.graveyard=[{instanceId:'a',cardId:id(21)}];s.players.ai.graveyard=[{instanceId:'b',cardId:id(21)}];cast(s,id(40));
   const t=s.clock.remainingMs.player,r=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['a','b']}).state;
   expect(r.players.player.graveyard).toHaveLength(0);expect(r.players.ai.graveyard).toHaveLength(0);
   expect(r.clock.remainingMs.player).toBe(t+20_000);
 });
 it('capsule delays actual chosen count; auction rejects insufficient cards and grants Gray Rare',()=>{
   const s=setup(),p=s.players.player;p.graveyard=Array.from({length:5},(_,i)=>({instanceId:'g'+i,cardId:id(21)}));cast(s,id(80));
   const r=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['g0','g1']}).state,t=r.clock.remainingMs.player;
   r.turnNumber+=2;advanceGrayV2Jobs(r,'player',[]);expect(r.clock.remainingMs.player).toBe(t);
   r.turnNumber+=2;advanceGrayV2Jobs(r,'player',[]);expect(r.clock.remainingMs.player).toBe(t+30_000);
   r.players.player.hand=[{instanceId:'auction',cardId:id(120)}];r.players.player.manaPool.GRAY=10;
   expect(canPlayCard(r,'player','auction').valid).toBe(false);
   r.players.player.graveyard.push({instanceId:'g5',cardId:id(21)});cast(r,id(120));
   expect(()=>dispatchAction(r,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['g2']})).toThrow();
   const z=dispatchAction(r,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['g2','g3','g4','g5']}).state;
   expect(getCardDef(z.players.player.hand[z.players.player.hand.length-1]!.cardId).rarity).toBe('RARE');
   expect(getCardDef(z.players.player.hand[z.players.player.hand.length-1]!.cardId).colors).toContain('GRAY');
 });
});

it('Night Shift Owl privately chooses before normal draw, bottoms the other, caps at two',()=>{
 const s=setup(),m=spawn(s,'player',id(62),0),p=s.players.player;
 for(let i=0;i<3;i++){s.turnNumber+=2;finishGrayV2Afk(s,'player',true,[]);}
 expect(m.grayV2AfkUses).toBe(2);expect(p.grayV2OwlPending).toBe(2);
 p.deck=['a','b','c','d','e'].map(instanceId=>({instanceId,cardId:id(21)}));
 s.turnNumber+=2;s.activePlayer='player';startTurn(s,'player',[]);
 expect(s.players.player.hand).toHaveLength(0);
 expect(s.pendingBoardKeepChoice?.privateCards?.map(c=>c.instanceId)).toEqual(['a','b']);
 const first=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['b']}).state;
 expect(first.players.player.hand.map(c=>c.instanceId)).toEqual(['b']);
 expect(first.pendingBoardKeepChoice?.privateCards?.map(c=>c.instanceId)).toEqual(['c','d']);
 const second=dispatchAction(first,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['c']}).state;
 expect(second.players.player.hand.map(c=>c.instanceId)).toEqual(['b','c','e']);expect(second.players.player.deck.map(c=>c.instanceId)).toEqual(['a','d']);
 expect(second.pendingBoardKeepChoice).toBeUndefined();expect(second.players.player.grayV2OwlPending).toBe(0);
});

import {projectStateForSeat} from '../../../server/projection';
it('timetable exchanges at most three original nonlegendary hand cards for same rarity',()=>{
 const s=setup(),p=s.players.player;
 p.hand=[{instanceId:'l',cardId:'dec13-time-007'},...Array.from({length:4},(_,i)=>({instanceId:'a'+i,cardId:id(21)}))];cast(s,id(92));
 expect(p.hand).toHaveLength(5);expect(p.hand.some(c=>c.instanceId==='l')).toBe(true);expect(p.deck).toHaveLength(3);
 expect(p.hand.filter(c=>c.instanceId!=='l').every(c=>getCardDef(c.cardId).rarity==='COMMON')).toBe(true);
});
it('dice swordsman rolls three seeded dice with exact stats',()=>{
 const s=setup(),m=spawn(s,'player',id(102),0);const x=nextInt(s.rngState,6),y=nextInt(x.nextState,6),z=nextInt(y.nextState,6);
 resolveEffects(s,'player',getCardDef(id(102)),m.instanceId,undefined,[]);
 expect(m.attack).toBe(x.value+z.value+2);expect(m.health).toBe(y.value+z.value+2);expect(m.maxHealth).toBe(m.health);
});
it('luggage holds the actual opposing card, hides identity from caster, returns on exact turn',()=>{
 const s=setup(),p=s.players.ai;p.hand=[{instanceId:'private',cardId:id(21)}];cast(s,id(121));
 expect(p.hand).toHaveLength(0);const due=p.grayV2Luggage![0].dueTurn;
 expect(projectStateForSeat(s,'player').players.ai.grayV2Luggage?.[0].card.instanceId).not.toBe('private');
 expect(projectStateForSeat(s,'player').players.ai.grayV2Luggage?.[0].card.cardId).not.toBe(id(21));
 expect(projectStateForSeat(s,'ai').players.player.grayV2Luggage?.[0].card.instanceId).toBe('private');
 s.turnNumber=due-1;advanceGrayV2Jobs(s,'ai',[]);expect(p.hand).toHaveLength(0);
 s.turnNumber=due;advanceGrayV2Jobs(s,'player',[]);expect(p.hand).toMatchObject([{instanceId:'private',cardId:id(21)}]);expect(p.grayV2Luggage).toHaveLength(0);
});
it.each([{symbol:0,unique:1},{symbol:1,unique:1},{symbol:2,unique:1},{symbol:3,unique:1},{symbol:0,unique:2},{symbol:0,unique:3}])('slot machine exact outcome $symbol / $unique',({symbol,unique})=>{
 const s=setup(),m=spawn(s,'player',id(21),0),enemy=spawn(s,'ai',id(21),0);s.players.player.deck=Array.from({length:3},(_,i)=>({instanceId:'draw'+i,cardId:id(21)}));
 for(let seed=1;seed<100000;seed++){const a=nextInt(seed,4),b=nextInt(a.nextState,4),c=nextInt(b.nextState,4);if(new Set([a.value,b.value,c.value]).size===unique&&(unique!==1||a.value===symbol)){s.rngState=seed;break;}}
 const t=s.clock.remainingMs.player,e=cast(s,id(126));
 expect(e.find(x=>x.type==='GRAY_V2_SLOTS_ROLLED')).toBeTruthy();expect(enemy.health).toBe(unique===2?5:6);
 expect(s.clock.remainingMs.player-t).toBe(unique===1&&symbol===0?60000:0);
 expect(m.attack).toBe(unique===1&&symbol===2?2:1);
 expect(s.players.player.hand).toHaveLength(unique===1&&symbol===1?2:unique===1&&symbol===3?1:0);
});

describe('Gray V2 future deliveries and wagers',()=>{
 it('letter preserves original selection position; delayed card returns only on that owner turn',()=>{
   const s=setup(),p=s.players.player;p.deck=['a','b','c','d'].map(instanceId=>({instanceId,cardId:id(21)}));cast(s,id(45));
   expect(s.pendingBoardKeepChoice?.privateCards?.map(c=>c.instanceId)).toEqual(['a','b','c']);
   const r=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['b']}).state;
   expect(r.players.player.deck.map(c=>c.instanceId)).toEqual(['d','a','c']);expect(r.players.player.grayV2Deliveries?.[0].dueTurn).toBe(r.turnNumber+4);
   r.turnNumber+=2;advanceGrayV2Jobs(r,'player',[]);expect(r.players.player.hand).toHaveLength(0);
   r.turnNumber+=2;advanceGrayV2Jobs(r,'player',[]);expect(r.players.player.hand[0].instanceId).toBe('b');
 });
 it('parcel and pillow offer eligible private choices, preserve exact selected instance',()=>{
   const s=setup();cast(s,id(46));const choices=s.pendingBoardKeepChoice!.privateCards!;
   expect(choices).toHaveLength(3);expect(choices.every(c=>getCardDef(c.cardId).rarity==='COMMON'&&getCardDef(c.cardId).colors.includes('GRAY'))).toBe(true);
   expect(projectStateForSeat(s,'ai').pendingBoardKeepChoice?.privateCards).toBeUndefined();
   const r=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[choices[0].instanceId]}).state;
   expect(r.players.player.grayV2Deliveries?.[0].card.coloredManaDiscount).toMatchObject({GRAY:1});expect(r.players.player.grayV2Deliveries?.[0].card.instanceId).toBe(choices[0].instanceId);
   cast(r,id(89));expect(r.pendingBoardKeepChoice?.privateCards?.every(c=>getCardDef(c.cardId).rarity==='RARE')).toBe(true);
   const chosen=r.pendingBoardKeepChoice!.privateCards![0];const out=dispatchAction(r,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[chosen.instanceId]}).state;
   expect(out.players.player.hand[0].instanceId).toBe(chosen.instanceId);
 });
 it('platform closure selects only empty enemy slots and keeps them locked',()=>{
   const s=setup();spawn(s,'ai',id(21),2);cast(s,id(122));
   expect(s.pendingBoardKeepChoice?.eligibleInstanceIds).not.toContain('gray-v2-slot-2');
   const r=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['gray-v2-slot-0','gray-v2-slot-1']}).state;
   expect(r.players.ai.slotLockedThroughTurn).toEqual({0:s.turnNumber+4,1:s.turnNumber+4});
   expect(r.players.player.slotLockedThroughTurn).toBeUndefined();
 });
 it('wager uses exact clock amount not extra mana; cannot exceed time or six minutes',()=>{
   const s=setup(),p=s.players.player;p.hand=[{cardId:id(154),instanceId:'wager'}];p.manaPool.GRAY=p.maxManaPool.GRAY=12;s.clock.remainingMs.player=400000;
   const play={type:'PLAY_CARD',playerId:'player',instanceId:'wager',timeMode:'HEADS'} as const;
   expect(()=>dispatchAction(s,{...play,xValue:361})).toThrow();
   const shortClock={...s,clock:{...s.clock,remainingMs:{...s.clock.remainingMs,player:18_900}}};
   expect(()=>dispatchAction(shortClock,{...play,xValue:19})).toThrow();
   expect(()=>dispatchAction(shortClock,{...play,xValue:0})).toThrow();
   expect(()=>dispatchAction(shortClock,{...play,xValue:12.5})).toThrow();
   expect(Math.abs(dispatchAction(shortClock,{...play,xValue:18}).state.clock.remainingMs.player-18_900)).toBe(18_000);
   const expected=nextInt(s.rngState,100).value<50?60_000:-60_000;
   const r=dispatchAction(s,{...play,xValue:60});
   expect(r.state.clock.remainingMs.player).toBe(400000+expected);expect(r.state.players.player.manaPool.GRAY).toBe(0);
   expect(r.events.find(e=>e.type==='GRAY_V2_WAGER_ROLLED')).toMatchObject({seconds:60,guess:'HEADS'});
 });
});

import {grayV2OnAttack} from '../grayV2';
it('future exile removes matching attacker immediately, otherwise at second caster start',()=>{
 const s=setup(),m=spawn(s,'ai',id(21),0),n=spawn(s,'ai',id(21),1);
 cast(s,id(73),{kind:'MINION',instanceId:m.instanceId});cast(s,id(73),{kind:'MINION',instanceId:n.instanceId});
 s.turnNumber++;grayV2OnAttack(s,'ai',[m.instanceId],[]);expect(s.players.ai.board[0]).toBeNull();expect(s.players.ai.board[1]).not.toBeNull();
 s.turnNumber++;advanceGrayV2Jobs(s,'player',[]);expect(s.players.ai.board[1]).not.toBeNull();
 s.turnNumber+=2;advanceGrayV2Jobs(s,'player',[]);expect(s.players.ai.board[1]).toBeNull();
});
it('box stores one of two actual drawn instances and playing its paired card returns exactly it',()=>{
 const s=setup(),p=s.players.player;p.deck=['a','b','c'].map(instanceId=>({instanceId,cardId:id(31)}));cast(s,id(76));
 expect(p.hand).toHaveLength(1);const job=p.grayV2Boxes![0];expect(p.hand[0].instanceId).toBe(job.pairId);
 expect(projectStateForSeat(s,'ai').players.ai.grayV2Boxes).toBeUndefined();
 p.manaPool.GRAY=p.maxManaPool.GRAY=5;const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:job.pairId}).state;
 expect(r.players.player.hand.some(c=>c.instanceId===job.card.instanceId)).toBe(true);expect(r.players.player.grayV2Boxes).toHaveLength(0);
});
it('wheel confirms the shown target without charge, holds through next enemy turn',()=>{
 const s=setup();const m=spawn(s,'ai',id(21),0);cast(s,id(81));const before=s.clock.remainingMs.player;
 expect(s.pendingBoardKeepChoice?.grayV2WheelTarget).toBe(m.instanceId);
 const r=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['gray-wheel-keep']}).state;
 expect(r.players.ai.board[0]).toMatchObject({tapped:true,skipUntapOwnerTurns:1});expect(r.clock.remainingMs.player).toBe(before);
 r.turnNumber++;r.activePlayer='ai';startTurn(r,'ai',[]);expect(r.players.ai.board[0]?.tapped).toBe(true);
 r.turnNumber++;r.activePlayer='player';advanceGrayV2Jobs(r,'player',[]);expect(r.players.ai.board[0]?.tapped).toBe(false);
});
it('future order exact time cost, chooses color and produces matching nonlegendary delayed card',()=>{
 const s=setup(),p=s.players.player;p.hand=[{instanceId:'order',cardId:id(87)}];p.manaPool.GRAY=10;s.clock.remainingMs.player=200000;
 const result=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'order'});
 expect(result.state.clock.remainingMs.player).toBe(155000);
 const r=dispatchAction(result.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['gray-order-BLUE']}).state;
 const job=r.players.player.grayV2Deliveries![0],d=getCardDef(job.card.cardId);
 expect(d.colors).toContain('BLUE');expect(d.rarity).not.toBe('LEGENDARY');expect(job.dueTurn-r.turnNumber).toBeGreaterThanOrEqual(2);expect(job.dueTurn-r.turnNumber).toBeLessThanOrEqual(8);
});

import {drawCards,resolveDeaths} from '../effects';
it('Ilontime chooses 1–6 and final trigger pays actual elapsed owner turns',()=>{
 const s=setup(),p=s.players.player;p.hand=[{instanceId:'ilon',cardId:'dec12-gray-026'}];p.manaPool.GRAY=p.maxManaPool.GRAY=10;
 const a=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'ilon',slotIndex:3}).state;
 expect(a.pendingBoardKeepChoice?.eligibleInstanceIds).toContain('gray-v2-phase-6');
 const r=dispatchAction(a,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['gray-v2-phase-2']}).state;
 for(let i=0;i<2;i++){r.turnNumber+=2;returnPhasedCreatures(r,'player',[],'START');}
 const m=r.players.player.board.find(m=>m?.instanceId==='ilon')!;
 expect(m).toMatchObject({attack:8,maxHealth:8,grayV2PhaseActual:2});expect(m.keywords).toContain('UNTIRING');
 const t=r.clock.remainingMs.player;m.health=0;resolveDeaths(r,[]);
 expect(r.clock.remainingMs.player).toBe(t+40_000);
});
it('chess timetable uses exact reordered top deck and discounts first creature only',()=>{
 const s=setup(),p=s.players.player;p.deck=[{instanceId:'a',cardId:id(21)},{instanceId:'b',cardId:id(31)},{instanceId:'c',cardId:id(21)},{instanceId:'d',cardId:id(21)},{instanceId:'e',cardId:id(21)},{instanceId:'f',cardId:id(21)}];cast(s,id(128));
 const r=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['b','c','e','a','d']}).state;
 expect(r.players.player.deck.map(c=>c.instanceId)).toEqual(['b','c','e','a','d','f']);
 drawCards(r,'player',3,[]);expect(r.players.player.hand[0].coloredManaDiscount).toBeUndefined();expect(r.players.player.hand[1].coloredManaDiscount).toMatchObject({GRAY:2});expect(r.players.player.hand[2].coloredManaDiscount).toBeUndefined();
});
it('fate wheel uses recorded outcome and exact D6 roll',()=>{
 const s=setup(),m=spawn(s,'player',id(21),0);for(let seed=1;seed<10000;seed++){if(nextInt(seed,5).value===4){s.rngState=seed;break;}}
 const a=nextInt(s.rngState,5),b=nextInt(a.nextState,6),e=cast(s,id(152));
 expect(e.find(x=>x.type==='GRAY_V2_FATE_ROLLED')).toMatchObject({outcome:4,pips:b.value+1});
 expect(m.attack).toBe(1+b.value+1);expect(m.maxHealth).toBe(6+b.value+1);
});
it('advance clock also shifts new Gray countdowns without advancing global turn',()=>{
 const s=setup(),p=s.players.player;p.grayV2Deliveries=[{card:{instanceId:'future',cardId:id(21)},dueTurn:s.turnNumber+6,cardId:id(46)}];p.grayV2SlotJobs=[{slot:0,dueTurn:s.turnNumber+4,cardId:id(71)}];const t=s.turnNumber;
 cast(s,'dec12-gray-045');expect(s.turnNumber).toBe(t);expect(p.grayV2Deliveries[0].dueTurn).toBe(t+4);expect(p.grayV2SlotJobs[0].dueTurn).toBe(t+2);
});

import {grayV2RedistributeCosts} from '../grayV2';
import {withInstanceManaCost} from '../mana';
import {finishGrayAfkOwnerTurn,isGrayAfk} from '../grayClockControl';
it('jackpot discounts 7 mana per 7 previous cards played and resolves exactly seven unique effects',()=>{
 const s=setup(),p=s.players.player;const d=getCardDef(id(153)),instance={instanceId:'jackpot',cardId:id(153),grayV2CostShift:0};
 s.stats.cardsPlayed.player=41;expect(withInstanceManaCost(d,instance,s,'player').cost).toBe(42);
 s.stats.cardsPlayed.player=42;expect(withInstanceManaCost(d,instance,s,'player').cost).toBe(35);
 p.deck=Array.from({length:12},(_,i)=>({instanceId:'d'+i,cardId:id(21)}));p.hand=Array.from({length:7},(_,i)=>({instanceId:'h'+i,cardId:id(21)}));
 const e=cast(s,id(153));const result=e.find(x=>x.type==='GRAY_V2_JACKPOT_RESOLVED');
 expect(result?.type==='GRAY_V2_JACKPOT_RESOLVED'&&[...result.order].sort((a,b)=>a-b)).toEqual([1,2,3,4,5,6,7]);
});
it('redistribution has exact equal aggregate cost changes without letting the increase create new reduction eligibility',()=>{
 const s=setup(),p=s.players.player;p.hand=Array.from({length:7},(_,i)=>({instanceId:'hand'+i,cardId:id(21)}));
 expect(grayV2RedistributeCosts(s,'player')).toEqual({increase:7,decrease:7});
 expect(p.hand.reduce((n,c)=>n+(c.grayV2CostShift??0),0)).toBe(0);
});
it('mall rolls up to 3 times, points on success, exact Thanks token on 1',()=>{
 const s=setup(),p=s.players.player;p.field={cardId:id(125),instanceId:'mall',ownerId:'player',biome:'CHRONOS',tapped:false,activatedUsedThisTurn:false};
 for(let seed=1;seed<1000;seed++)if(nextInt(seed,6).value===5){s.rngState=seed;break;}
 const action={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'mall',abilityId:'gray-v2-125-roll'} as const;
 const r=dispatchAction(s,action).state;expect(r.players.player.field?.grayV2MallPoints).toBe(6);
 for(let seed=1;seed<1000;seed++)if(nextInt(seed,6).value===0){r.rngState=seed;break;}
 const z=dispatchAction(r,action).state;expect(z.players.player.field).toBeNull();expect(z.players.player.hand.some(c=>c.cardId==='gray-v2-thanks')).toBe(true);
});
it('Bride work delegates AI, earns AFK, gives 6 generic-cost rewards after correct owner turns',()=>{
 const s=setup(),p=s.players.player;spawn(s,'player','dec12-gray-058',0);cast(s,id(142));
 expect(p.grayV2BrideAfkTurnsRemaining).toBe(2);expect(isGrayAfk(s,'player')).toBe(false);expect(p.grayV2AutoTurn).toBe(s.turnNumber);
 finishGrayV2Afk(s,'player',true,[]);expect(p.grayV2LastOwnTurnWasAfk).toBe(true);
 finishGrayAfkOwnerTurn(s,'player');expect(p.hand).toHaveLength(0);finishGrayAfkOwnerTurn(s,'player');
 expect(isGrayAfk(s,'player')).toBe(false);expect(p.hand.map(c=>getCardDef(c.cardId).rarity)).toEqual(['COMMON','COMMON','RARE','RARE','EPIC','EPIC']);expect(p.hand.every(c=>c.coreWhiteGenericCost===2)).toBe(true);
});
it('bouquet requires both sides have a target and grants clock/+1+1 only per actual exit',()=>{
 const s=setup(),p=s.players.player,m=spawn(s,'player','dec12-gray-058',0);spawn(s,'player',id(21),1);spawn(s,'ai',id(21),0);
 const t=s.clock.remainingMs.player,u=s.clock.remainingMs.ai;cast(s,id(141));
 expect(p.board[1]).toBeNull();expect(s.players.ai.board[0]).toBeNull();expect(m.attack).toBe(2);expect(m.maxHealth).toBe(8);
 expect(s.clock.remainingMs.player-t).toBe(30000);expect(s.clock.remainingMs.ai-u).toBe(30000);
});

import {spendGrayCardTime,grayV2BankAdjust,grayV2CardTimeCost} from '../grayCore';
it('bank deposits half elapsed owner time, pays half card costs rounded down, and penalizes only outside 0–60',()=>{
 const s=setup(),p=s.players.player;p.field={cardId:id(127),instanceId:'bank',ownerId:'player',biome:'CHRONOS',tapped:false,activatedUsedThisTurn:false};
 s.clock.ownerTurnElapsedMs={player:41_999,ai:0};p.timeClockStartedAt=0;
 finishGrayV2Afk(s,'player',true,[]);expect(p.field?.grayV2BankSeconds).toBe(20);
 const time=s.clock.remainingMs.player;expect(grayV2CardTimeCost(s,'player',15000)).toBe(8000);
 spendGrayCardTime(s,'player',15000,[],true);expect(s.clock.remainingMs.player).toBe(time-8000);expect(p.field?.grayV2BankSeconds).toBe(13);
 grayV2BankAdjust(s,'player',47,[]);expect(p.field?.grayV2BankSeconds).toBe(60);
 grayV2BankAdjust(s,'player',1,[]);expect(p.field).toBeNull();expect(s.clock.remainingMs.player).toBe(time-188000);
});

import {advanceGrayV2Outside} from '../grayV2';
it('outside time suspends Fields and creatures without exile or HP reset, returns one cheapest each start',()=>{
 const s=setup(),p=s.players.player;const m=spawn(s,'player',id(21),0);spawn(s,'ai',id(12),0);p.field={instanceId:'field',cardId:id(125),ownerId:'player',biome:'CHRONOS',tapped:false,activatedUsedThisTurn:false};p.hero.hp=13;
 const exile=s.permanentExileCount;cast(s,id(149));expect(p.board[0]).toBeNull();expect(p.field).toBeNull();expect(p.grayV2OutsideFields).toHaveLength(1);expect(p.hero.hp).toBe(13);expect(s.permanentExileCount).toBe(exile);
 const a:GameEvent[]=[];advanceGrayV2Outside(s,a);expect(a.find(e=>e.type==='GRAY_V2_OUTSIDE_RETURNED')).toMatchObject({cardId:id(12)});
 const b:GameEvent[]=[];advanceGrayV2Outside(s,b);expect(b.find(e=>e.type==='GRAY_V2_OUTSIDE_RETURNED')).toMatchObject({instanceId:m.instanceId});
 const c:GameEvent[]=[];advanceGrayV2Outside(s,c);expect(c.find(e=>e.type==='GRAY_V2_OUTSIDE_RETURNED')).toMatchObject({instanceId:'field'});expect(p.field?.instanceId).toBe('field');
});

import {phaseCreature} from '../effects';
it('dream gift only opponent turn, Gray Common spell and AFK discount',()=>{
 const s=createCardPractice(id(47),4)!;const p=s.players.player;p.grayV2LastOwnTurnWasAfk=true;
 const c=p.hand[0];expect(s.activePlayer).toBe('ai');
 const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:c.instanceId}).state;
 const got=r.players.player.hand.find(x=>x.instanceId!==c.instanceId)!;const def=getCardDef(got.cardId);
 expect(def.rarity).toBe('COMMON');expect(def.colors).toContain('GRAY');expect(['INSTANT','SORCERY']).toContain(def.type);expect(got.coloredManaDiscount).toMatchObject({GRAY:1});
});
it('rail engineer returns only our phased board and own held cards, no ETB, leaves opponent phase untouched',()=>{
 const s=setup(),p=s.players.player,own=spawn(s,'player',id(21),0),enemy=spawn(s,'ai',id(21),0);
 phaseCreature(s,own.instanceId,[],{turns:5,retryIfBoardFull:true});phaseCreature(s,enemy.instanceId,[],{turns:5,retryIfBoardFull:true});
 p.grayV2Luggage=[{card:{instanceId:'held',cardId:id(31)},dueTurn:s.turnNumber+8}];
 const events=cast(s,id(103));expect(p.board[0]?.instanceId).toBe(own.instanceId);expect(s.players.ai.phasedOut[0]?.minion.instanceId).toBe(enemy.instanceId);
 expect(p.hand.some(c=>c.instanceId==='held')).toBe(true);expect(events.some(e=>e.type==='MINION_SUMMONED')).toBe(false);
});
it('dice armor permanently buffs exact roll',()=>{
 const s=setup(),m=spawn(s,'player',id(21),0);const n=nextInt(s.rngState,6).value+1;
 cast(s,id(115),{kind:'MINION',instanceId:m.instanceId});expect(m.attack).toBe(1+n);expect(m.maxHealth).toBe(6+n);expect(m.tempAttackBonus).toBe(0);
});
