import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {dispatchAction,getBoardKeepChoiceBounds} from '../reducer';
import {getCardDef} from '../cardRegistry';
import {canPlayCard} from '../validation';
import {placeMinionInSlot,resolveDeaths} from '../effects';
const pick=(state:ReturnType<typeof setup>['s'],instanceIds:string[])=>dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds});
const setup=(id:string)=>{
 const s=createCardPractice(id,221)!;const p=s.players.player,e=s.players.ai;
 const card=p.hand.find(c=>c.cardId===id)!;
 return {s,p,e,card,cast:(target?:string)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId,...(target&&{target:{kind:'MINION',instanceId:target}})})};
};
const instances=(ids:string[])=>ids.map((cardId,i)=>({cardId,instanceId:'sample-'+i}));
const deckIds=['glo-yel-001','glo-yel-002','ccr-yellow-034','ccr-yellow-037','ccr-yellow-010','glo-yel-001','glo-yel-002','ccr-yellow-110'];
describe('Batch fourteen web rules',()=>{
 it('Muster generates two verified recruit pool cards',()=>{
  const {cast,p}=setup('ccr-yellow-037');
  const initial=new Set(p.hand.map(c=>c.instanceId));
  const added=cast().state.players.player.hand.filter(c=>!initial.has(c.instanceId));
  expect(added).toHaveLength(2);
  expect(added.every(c=>deckIds.slice(0,2).includes(c.cardId))).toBe(true);
 });
 it('Plans permits up to 3 actual top-seven instances, retaining and shuffling the rest',()=>{
  const {p,cast}=setup('ccr-yellow-103');p.deck=instances(deckIds);
  const s=cast().state; expect(getBoardKeepChoiceBounds(s,'player')).toEqual({min:0,max:3});
  expect(()=>pick(s,['sample-7'])).toThrow();
  const out=pick(s,['sample-0','sample-3','sample-6']).state.players.player;
  expect(out.hand.slice(-3).map(c=>c.instanceId)).toEqual(['sample-0','sample-3','sample-6']);
  expect(out.deck.map(c=>c.instanceId).sort()).toEqual(['sample-1','sample-2','sample-4','sample-5','sample-7']);
 });
 it('Ledger rejects two creatures and accepts a creature and a spell',()=>{
  const {p,cast}=setup('ccr-yellow-107');p.deck=instances(deckIds);
  const s=cast().state;
  expect(()=>pick(s,['sample-0','sample-1'])).toThrow();
  expect(pick(s,['sample-0','sample-2']).state.players.player.hand.slice(-2).map(c=>c.cardId)).toEqual(['glo-yel-001','ccr-yellow-034']);
 });
 it('Puppeteer requires printed cost four while preserving unrelated grave cards',()=>{
  const {p,cast}=setup('ccr-black-037');p.board.fill(null);
  p.graveyard=instances(['glo-yel-001','ccr-yellow-037','ccr-yellow-010']);
  const s=cast().state;
  expect(()=>pick(s,['sample-1'])).toThrow();
  const o=pick(s,['sample-0','sample-1']).state.players.player;
  expect(o.board.some(c=>c?.cardId==='dec12-black-043')).toBe(true);
  expect(o.graveyard.some(c=>c.instanceId==='sample-2')).toBe(true);
  expect(o.graveyard.some(c=>c.instanceId==='sample-0'||c.instanceId==='sample-1')).toBe(false);
 });
 it('Putrid Golem’s V2 direct HP cost is never lethal',()=>{
  const {s,p,card,cast}=setup('ccr-black-037');p.board.fill(null);p.hero.hp=4;
  p.graveyard=instances(['ccr-yellow-110']);
  expect(canPlayCard(s,'player',card.instanceId).valid).toBe(false);
  p.hero.hp=5;
  const out=pick(cast().state,['sample-0']).state;
  expect(out.players.player.hero.hp).toBe(1);
  expect(out.winner).toBeUndefined();
 });
 it('Bone Artificer is a 2/2 with exactly two paid activations and no Final Trigger',()=>{
  const c=getCardDef('dec12-black-012');
  expect(c).toMatchObject({attack:2,health:2,activatedAbility:{corpsecraft:3,usesPerInstance:2}});
  expect(c.finalTrigger??[]).toHaveLength(0);
 });
 it('Scouts shows only the requested extreme',()=>{
  const {e,cast}=setup('ccr-yellow-034');e.hand=instances(deckIds);
  const o=pick(cast().state,['scout-high']).state;
  expect(o.pendingBoardKeepChoice?.privateCards?.map(c=>c.cardId)).toEqual(['ccr-yellow-110','ccr-yellow-037']);
  expect(pick(o,[]).state.pendingBoardKeepChoice).toBeUndefined();
 });
 it('marked death goes to caster grave but retains original controller and resource',()=>{
  const {s,e,cast}=setup('ccr-black-043');e.board.fill(null);
  const m=placeMinionInSlot(s,'ai',getCardDef('glo-yel-001'),'marked-creature',2);
  const o=pick(cast().state,[m.instanceId]).state;
  o.players.ai.board[2]!.health=0;
  const events:Parameters<typeof resolveDeaths>[1]=[];resolveDeaths(o,events);
  expect(o.players.player.graveyard).toContainEqual(expect.objectContaining({instanceId:m.instanceId,graveyardOriginalOwnerId:'ai'}));
  expect(events).toContainEqual(expect.objectContaining({type:'RESOURCE_GAINED',playerId:'ai'}));
 });
});
describe('Private reads, second life and stored marks',()=>{
 it('Watchman taps exactly once per turn even if an outside effect untaps it',()=>{
  const {s,p,e}=setup('ccr-yellow-058');p.board.fill(null);e.hand=instances(deckIds);
  const w=placeMinionInSlot(s,'player',getCardDef('ccr-yellow-058'),'watch',2);w.summoningSickness=false;
  const activate={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',abilityId:'citadel-scout',instanceId:'watch'} as const;
  const q=dispatchAction(s,activate).state;
  expect(q.players.player.board[2]?.tapped).toBe(true);
  expect(q.pendingBoardKeepChoice?.privateCards).toHaveLength(1);
  const out=pick(q,[]).state;out.players.player.board[2]!.tapped=false;
  expect(()=>dispatchAction(out,activate)).toThrow();
 });
 it('Nature pays the second cost, rejects outsiders and Legendary, skips ETB and exiles with no Final Trigger',()=>{
  const {p,cast}=setup('ccr-green-082');p.board.fill(null);p.manaPool.GREEN=18;
  p.graveyard=instances(['glo-grn-004','dec13-green-013','dec13-green-001','glo-yel-001']);
  const q=cast().state;
  expect(()=>pick(q,['sample-2'])).toThrow();
  expect(()=>pick(q,['sample-3'])).toThrow();
  const out=pick(q,['sample-1']);
  expect(out.state.players.player.manaPool.GREEN).toBe(6);
  expect(out.events.some(e=>e.type==='BATTLECRY_TRIGGERED')).toBe(false);
  const returned=out.state.players.player.board.find(m=>m?.instanceId==='sample-1')!;
  expect(returned.natureFinalLife).toBe(true);returned.health=0;
  const events:Parameters<typeof resolveDeaths>[1]=[];resolveDeaths(out.state,events);
  expect(events).not.toContainEqual(expect.objectContaining({type:'FINAL_TRIGGER_FIRED',sourceInstanceId:'sample-1'}));
  expect(events).not.toContainEqual(expect.objectContaining({type:'RESOURCE_GAINED',sourceCardId:'dec13-green-013'}));
  expect(out.state.players.player.graveyard.some(c=>c.instanceId==='sample-1')).toBe(false);
 });
 it('ready Soul Harvest uses the same enemy picker and cannot be cast from grave twice',()=>{
  const {s,p,e}=setup('ccr-black-043');e.board.fill(null);
  const m=placeMinionInSlot(s,'ai',getCardDef('glo-yel-001'),'marked-creature',2);
  p.graveyard=[{cardId:'ccr-black-043',instanceId:'ready-mark',soulHarvestSouls:6}];
  const a={type:'CAST_SOUL_HARVEST',playerId:'player',instanceId:'ready-mark'} as const;
  const q=dispatchAction(s,a).state;
  expect(pick(q,[m.instanceId]).state.players.ai.board[2]?.graveClaimedBy).toBe('player');
  expect(q.players.player.graveyard.some(c=>c.instanceId==='ready-mark')).toBe(false);
 });
 it('Blood in the Shuffle privately marks just one actual creature and applies it on normal entry',()=>{
  const {e,cast}=setup('ccr-black-045');e.deck=instances(['ccr-yellow-034','glo-yel-001','ccr-yellow-037']);
  const result=cast();const q=result.state;
  expect(q.players.ai.deck.map(c=>c.hiddenDeckBloodMarks??0)).toEqual([0,2,0]);
  expect(result.events.some(e=>e.type==='STATUS_APPLIED')).toBe(false);
  const enemy=q.players.ai;
  enemy.hand=[enemy.deck.splice(1,1)[0]!];enemy.board.fill(null);q.activePlayer='ai';enemy.manaPickedThisTurn=true;
  enemy.manaPool.YELLOW=4;
  const out=dispatchAction(q,{type:'PLAY_CARD',playerId:'ai',instanceId:'sample-1',slotIndex:3}).state;
  expect(out.players.ai.board[3]?.statuses.bloodMark).toBe(2);
 });
});
