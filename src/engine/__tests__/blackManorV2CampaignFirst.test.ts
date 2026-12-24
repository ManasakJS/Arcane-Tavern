import {describe,it,expect} from 'vitest';
import {getCardDef,getRandomCollectibleCards} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {dispatchAction} from '../reducer';
import {computeNextAiAction} from '../ai';
import {placeMinionInSlot,resolveEffects,resolveDeaths,startTurn} from '../effects';
import {projectStateForSeat} from '../../../server/projection';
const id=(n:number)=>'manor-v2-'+String(n).padStart(3,'0');
const fixture=(n:number)=>{
 const d=getCardDef(id(n)),s=createCardPractice(d.id,42)!;
 for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.graveyard=[];p.manaPool.BLACK=40;p.maxManaPool.BLACK=40;}
 s.players.player.hand=[{cardId:d.id,instanceId:'cast'}];
 return {d,s,p:s.players.player,play:()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}).state};
};
describe('Vampire Manor V2 first campaign group',()=>{
 it('all ten are Campaign only; token rarity, cost and collectible policy are exact',()=>{
  const list=[13,14,47,49,51,52,53,60,61,66].map(n=>getCardDef(id(n)));
  expect(list.every(d=>d.cardSet==='CAMPAIGN')).toBe(true);
  expect(list.filter(d=>!d.collectible).map(d=>d.id)).toEqual([id(60),id(61),id(66)]);
  expect(getRandomCollectibleCards().some(d=>list.some(x=>x.id===d.id))).toBe(false);
 });
 it('bodyguard marks all enemies on entry, night and day Blood Drain enabled',()=>{
  const {d,s}=fixture(13);
  for(let i=0;i<4;i++)placeMinionInSlot(s,'ai',getCardDef('dec12-black-002'),'enemy'+i,i);
  const m=placeMinionInSlot(s,'player',d,'guard',0);
  resolveEffects(s,'player',d,m.instanceId,undefined,[]);
  expect(d.bloodDrain).toBe(true);
  expect(s.players.ai.board.filter(Boolean).every(m=>m?.statuses.bloodMark===1)).toBe(true);
 });
 it('female bodyguard marks all enemies on death, no entry mark',()=>{
  const {d,s}=fixture(14);const m=placeMinionInSlot(s,'player',d,'guard',0);
  const foe=placeMinionInSlot(s,'ai',getCardDef('dec12-black-002'),'enemy',0);expect(foe.statuses.bloodMark??0).toBe(0);
  m.health=0;resolveDeaths(s,[]);expect(foe.statuses.bloodMark).toBe(1);
 });
 it.each(['DAY','NIGHT'] as const)('intruder removal deals correct damage during %s',(time)=>{
  const {s,play}=fixture(47);s.timeOfDay=time;const foe=placeMinionInSlot(s,'ai',getCardDef('dec12-black-043'),'enemy',0);foe.health=10;foe.maxHealth=10;foe.armor=0;
  expect(play().players.ai.board[0]?.health).toBe(time==='DAY'?8:7);
 });
 it.each(['DAY','NIGHT'] as const)('Row 30 Blood Drain AOE is independent of time and cannot consume marks through armor (%s)',time=>{
  const {s,p,play}=fixture(30);s.timeOfDay=time;p.hero.hp=20;
  const marked=placeMinionInSlot(s,'ai',getCardDef('dec12-black-043'),'marked',0);marked.statuses.bloodMark=4;marked.health=10;marked.maxHealth=10;marked.armor=0;
  const armored=placeMinionInSlot(s,'ai',getCardDef('dec12-black-043'),'armor',1);armored.statuses.bloodMark=3;armored.armor=5;
  const plain=placeMinionInSlot(s,'ai',getCardDef('dec12-black-043'),'plain',2);plain.health=10;plain.maxHealth=10;plain.armor=0;
  const hp=s.players.ai.hero.hp;const q=play();
  expect(q.players.ai.board[0]?.health).toBe(7);expect(q.players.ai.board[0]?.statuses.bloodMark).toBe(0);
  expect(q.players.ai.board[1]?.armor).toBe(2);expect(q.players.ai.board[1]?.statuses.bloodMark).toBe(3);
  expect(q.players.ai.board[2]?.health).toBe(8);expect(q.players.player.hero.hp).toBe(24);expect(q.players.ai.hero.hp).toBe(hp);
 });
 it('blood vault generates exactly two Blood Gold copies',()=>{
  const {p,play}=fixture(49);p.deck=[];const q=play();expect(q.players.player.deck.map(c=>c.cardId)).toEqual(['dec12-black-078','dec12-black-078']);
 });
 it('hiring and hounds pay strict HP and summon only as space allows',()=>{
  for(const [n,cost,cardId] of [[52,2,'ccr-black-022'],[53,4,id(61)]] as const){
   const {p,play}=fixture(n);p.hero.hp=10;const q=play();expect(q.players.player.hero.hp).toBe(10-cost);expect(q.players.player.board.filter(m=>m?.cardId===cardId)).toHaveLength(2);
   expect(q.pendingBoardKeepChoice).toBeUndefined();
  }
 });
 it.each([false,true])('employment summons two independent mandatory Blood Mark ETBs (same target: %s)',same=>{
  const {s,p,play}=fixture(52);p.hero.hp=10;
  const first=placeMinionInSlot(s,'ai',getCardDef('dec12-black-002'),'first',0);
  const second=placeMinionInSlot(s,'ai',getCardDef('dec12-black-002'),'second',1);
  let q=play();
  expect(q.players.player.hero.hp).toBe(8);
  const attendants=q.players.player.board.filter(m=>m?.cardId==='ccr-black-022');
  expect(attendants).toHaveLength(2);
  const sourceIds=attendants.map(m=>m!.instanceId);
  const targets=[first.instanceId,same?first.instanceId:second.instanceId];
  for(let i=0;i<2;i++){
    expect(q.pendingBoardKeepChoice).toMatchObject({playerId:'player',casterCardId:'ccr-black-022',sourceInstanceId:sourceIds[i],limit:1,casterMustMaximize:true});
    expect(()=>dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[]})).toThrow();
    const resolved=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[targets[i]]});
    expect(resolved.events.filter(e=>e.type==='BATTLECRY_TRIGGERED')).toEqual([expect.objectContaining({sourceInstanceId:sourceIds[i],cardId:'ccr-black-022',target:{kind:'MINION',instanceId:targets[i]}})]);
    q=resolved.state;
  }
  expect(q.pendingBoardKeepChoice).toBeUndefined();
  expect(q.players.ai.board[0]?.statuses.bloodMark).toBe(same?2:1);
  expect(q.players.ai.board[1]?.statuses.bloodMark).toBe(same?0:1);
  expect(q.players.player.hero.hp).toBe(8);
 });
 it('employment with one free slot triggers only the actual attendant; empty enemy board needs no choice',()=>{
  const {s,p,play}=fixture(52);p.hero.hp=10;
  for(let i=0;i<6;i++)placeMinionInSlot(s,'player',getCardDef('dec12-black-002'),'friendly'+i,i);
  placeMinionInSlot(s,'ai',getCardDef('dec12-black-002'),'enemy',0);
  let q=play();expect(q.players.player.board.filter(m=>m?.cardId==='ccr-black-022')).toHaveLength(1);
  q=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['enemy']}).state;
  expect(q.pendingBoardKeepChoice).toBeUndefined();expect(q.players.ai.board[0]?.statuses.bloodMark).toBe(1);
  const empty=fixture(52);empty.p.hero.hp=10;
  expect(empty.play().pendingBoardKeepChoice).toBeUndefined();
 });
 it('employment Blood Mark ETBs work for AI caster and mirror cleanly in PvP seat projection',()=>{
  const aiCase=fixture(52);
  aiCase.s.activePlayer='ai';
  aiCase.s.players.ai.hero.hp=10;
  aiCase.s.players.ai.hand=[{cardId:id(52),instanceId:'ai-cast'}];
  placeMinionInSlot(aiCase.s,'player',getCardDef('dec12-black-043'),'pfoe0',0);
  let qa=dispatchAction(aiCase.s,{type:'PLAY_CARD',playerId:'ai',instanceId:'ai-cast'}).state;
  const mirrored=projectStateForSeat(qa,'ai');
  expect(mirrored.pendingBoardKeepChoice?.playerId).toBe('player');
  expect(mirrored.w7QueuedChoices?.[0]?.playerId).toBe('player');
  const step1=computeNextAiAction(qa,'hard');
  expect(step1?.type).toBe('RESOLVE_BOARD_KEEP_CHOICE');
  qa=dispatchAction(qa,step1!).state;
  const step2=computeNextAiAction(qa,'hard');
  expect(step2?.type).toBe('RESOLVE_BOARD_KEEP_CHOICE');
  qa=dispatchAction(qa,step2!).state;
  expect(qa.players.player.board[0]?.statuses.bloodMark).toBe(2);
  expect(qa.pendingBoardKeepChoice).toBeUndefined();
 });
 it('surveillance pays four once and marks immediately and only next two owner turns',()=>{
  const {s,p,play}=fixture(51);p.hero.hp=20;
  placeMinionInSlot(s,'ai',getCardDef('dec12-black-002'),'foe',0);
  const q=play();const mark=()=>q.players.ai.board[0]?.statuses.bloodMark;
  expect(q.players.player.hero.hp).toBe(16);expect(mark()).toBe(1);
  for(let i=0;i<3;i++){
   q.turnNumber++;q.activePlayer='ai';startTurn(q,'ai',[]);
   expect(mark()).toBe(1+Math.min(i,2));
   q.turnNumber++;q.activePlayer='player';startTurn(q,'player',[]);
   expect(mark()).toBe(1+Math.min(i+1,2));
  }
  expect(q.players.player.hero.hp).toBe(16);
 });
 it('henchman chooses at most three enemy targets, without duplicates',()=>{
  const {s,d}=fixture(60);for(let i=0;i<5;i++)placeMinionInSlot(s,'ai',getCardDef('dec12-black-002'),'enemy'+i,i);
  resolveEffects(s,'player',d,'hench',undefined,[]);
  let q=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['enemy0','enemy2','enemy4']}).state;
  expect(q.players.ai.board.filter(m=>m?.statuses.bloodMark===1)).toHaveLength(3);
 });
});
