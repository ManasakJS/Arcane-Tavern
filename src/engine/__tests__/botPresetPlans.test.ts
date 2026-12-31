import { expect,it } from 'vitest';
import { createMatch, computeNextAiAction, createEmptyManaPool, dispatchAction, getCardDef, getAllDecks } from '..';
import { placeMinionInSlot } from '../effects';
import { getPresetBotPlan } from '../botPresetPlans';
import plans from '../../data/bot-preset-plans.json';
import type { AiDifficulty, GameState } from '../types';

function scene(deckId:string,difficulty:AiDifficulty='normal'):GameState {
 const s=createMatch({playerDeckId:'red_deck',aiDeckId:deckId,aiDifficulty:difficulty,seed:123}).state;
 s.phase='PLAYING';s.activePlayer='ai';s.turnStep='MAIN_1';s.roundNumber=5;
 for(const p of Object.values(s.players)) {p.board.fill(null);p.hand=[];p.resources=createEmptyManaPool();p.manaPool=createEmptyManaPool();}
 return s;
}

it('has a pinned, actionable bot plan for every preset roster',()=>{
 const list=getAllDecks();
 expect(Object.keys(plans).sort()).toEqual(list.map(d=>d.id).sort());
 for(const d of list){
  const p=getPresetBotPlan(d.id);
  expect(p?.styles.length,d.id).toBeGreaterThan(0);
  expect(p?.keyCards.length,d.id).toBeGreaterThanOrEqual(2);
  expect(d.cardIds,d.id).toEqual(expect.arrayContaining([...p!.keyCards]));
 }
 expect(getPresetBotPlan('a-custom-deck')).toBeUndefined();
});

it.each(['normal','hard'] as const)('Frozen Rites sacrifices Snow Mage to freeze a primed enemy (%s)',difficulty=>{
 const s=scene('variant_blue_black_frozen_rites',difficulty);
 s.players.ai.manaPool.BLACK=9;
 s.players.ai.hand=[{cardId:'dec12-black-022',instanceId:'rite'}];
 placeMinionInSlot(s,'ai',getCardDef('dec12-black-002'),'expendable',0);
 placeMinionInSlot(s,'ai',getCardDef('dec11-blue-015'),'mage',1);
 const enemy=placeMinionInSlot(s,'player',getCardDef('iron_golem'),'enemy',0);
 enemy.statuses.wet=2;
 const a=computeNextAiAction(s);
 expect(a).toMatchObject({type:'PLAY_CARD',instanceId:'rite',target:{kind:'MINION',instanceId:'mage'}});
 expect(dispatchAction(s,a!).events.some(e=>e.type==='FINAL_TRIGGER_FIRED'&&e.sourceInstanceId==='mage')).toBe(true);
});

it('Yellow Citadel develops another ally before using its permanent board buff',()=>{
 const s=scene('yellow_deck');
 s.players.ai.manaPool.YELLOW=10;
 s.players.ai.hand=[{cardId:'dec12-yellow-035',instanceId:'order'},{cardId:'glo-yel-001',instanceId:'recruit'}];
 placeMinionInSlot(s,'ai',getCardDef('glo-yel-001'),'existing',0);
 const first=computeNextAiAction(s);
 expect(first).toMatchObject({type:'PLAY_CARD',instanceId:'recruit'});
 const after=dispatchAction(s,first!).state;
 expect(computeNextAiAction(after)).toMatchObject({type:'PLAY_CARD',instanceId:'order'});
});

it('Hard choice does not depend on hidden hand identities or hidden future draws',()=>{
 const s=scene('variant_black_manor','hard');
 s.players.ai.manaPool.BLACK=8;
 s.players.ai.hand=[{cardId:'dec12-black-044',instanceId:'maid'},{cardId:'dec12-black-050',instanceId:'driver'}];
 s.players.player.hand=[{cardId:'lightning_bolt',instanceId:'hidden'}];
 const move=computeNextAiAction(s);
 for(const p of Object.values(s.players))p.deck=p.deck.map(c=>({...c,cardId:'squire_token'}));
 s.players.player.hand=[{cardId:'squire_token',instanceId:'hidden'}];
 expect(computeNextAiAction(s)).toEqual(move);
});

it('Frozen Rites spreads Wet to a second threat instead of stacking more on its primed target', () => {
 const s=scene('variant_blue_black_frozen_rites');
 s.players.ai.manaPool.BLUE=3;
 s.players.ai.hand=[{cardId:'dec11-blue-001',instanceId:'wet'}];
 placeMinionInSlot(s,'ai',getCardDef('dec11-blue-015'),'mage',0);
 const enemy=placeMinionInSlot(s,'player',getCardDef('iron_golem'),'primed',0);
 enemy.statuses.wet=2; enemy.attack=12;
 const second=placeMinionInSlot(s,'player',getCardDef('iron_golem'),'dry',1);
 second.attack=5;
 expect(computeNextAiAction(s)).toMatchObject({type:'PLAY_CARD',instanceId:'wet',
   target:{kind:'MINION',instanceId:'dry'}});
});

it('keeps at least 22 distinct slots against every earlier roster for each new combo deck',()=>{
  const decks=getAllDecks();
  for(const [index,deck] of decks.entries()){
    if(index<62)continue;
    for(const other of decks.slice(0,index)){
      const remaining=other.cardIds.slice();
      for(const id of deck.cardIds){
        const slot=remaining.indexOf(id);
        if(slot>=0)remaining.splice(slot,1);
      }
      expect(remaining.length,deck.id+' / '+other.id).toBeGreaterThanOrEqual(22);
    }
  }
});

it.each(['normal','hard'] as const)('chooses a killable Burn target and saves a friendly board from Overheat (%s)',difficulty=>{
  const s=scene('variant_red_ignition',difficulty), p=s.players.ai;
  p.manaPool.RED=10;
  p.hand=[{instanceId:'judge',cardId:'dec13-ember-009'}];
  placeMinionInSlot(s,'player',getCardDef('iron_golem'),'other',0);
  const victim=placeMinionInSlot(s,'player',getCardDef('spark_striker'),'marked',1);
  victim.statuses.burn=2;
  expect(computeNextAiAction(s)).toMatchObject({type:'PLAY_CARD',instanceId:'judge',target:{instanceId:'marked'}});
  p.hand=[{instanceId:'storm',cardId:'dec13-ember-015'}];
  for(let i=0;i<4;i++)placeMinionInSlot(s,'ai',getCardDef('spark_striker'),'ally'+i,i);
  const action=computeNextAiAction(s);
  expect(action).toMatchObject({type:'PLAY_CARD',instanceId:'storm'});
  expect(action).not.toHaveProperty('overheat');
});

it('does not waste active Blade Rain without knives and can resolve it when supplied',()=>{
  const s=scene('variant_blue_fusion','hard'), p=s.players.ai;
  p.manaPool.BLUE=6;
  p.hand=[{instanceId:'rain',cardId:'ccr-blue-084'}];
  for(let i=0;i<3;i++)placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'target'+i,i);
  expect(computeNextAiAction(s)).not.toMatchObject({type:'PLAY_CARD',instanceId:'rain'});
  for(let i=0;i<3;i++)p.hand.push({instanceId:'knife'+i,cardId:'dec13-frost-021'});
  const cast=computeNextAiAction(s)!;
  expect(cast).toMatchObject({type:'PLAY_CARD'});
  expect(['rain','knife0','knife1','knife2']).toContain(cast.type==='PLAY_CARD'?cast.instanceId:null);
  expect(dispatchAction(s,{type:'PLAY_CARD',playerId:'ai',instanceId:'rain'}).state.players.ai.hand).toHaveLength(0);
});

it('uses a Final trigger to feed Cave Bear and follows up with Vultures',()=>{
  const s=scene('variant_black_green_wake','hard'), p=s.players.ai;
  p.manaPool.GREEN=6;p.manaPool.BLACK=2;
  p.hand=[{instanceId:'rite',cardId:'blood_ritual'},{instanceId:'vultures',cardId:'glo-grn-021'}];
  placeMinionInSlot(s,'ai',getCardDef('glo-grn-020'),'bear',0);
  placeMinionInSlot(s,'ai',getCardDef('ex-multi-012'),'wolf',1);
  const first=computeNextAiAction(s)!;
  expect(first).toMatchObject({type:'PLAY_CARD',instanceId:'rite',target:{instanceId:'wolf'}});
  const after=dispatchAction(s,first).state;
  const next=computeNextAiAction(after)!;
  expect(next.type).toBe('PLAY_CARD');
  if(next.type==='PLAY_CARD')expect(after.players.ai.hand.find(c=>c.instanceId===next.instanceId)?.cardId).toBe('glo-grn-021');
  expect(dispatchAction(after,next).state.players.ai.board.filter(m=>m?.cardId==='glo-tok-grn-raven')).toHaveLength(1);
});

it('prioritizes an unblocked flyer for clock investment',()=>{
  const s=scene('variant_white_gray_sky','hard');
  s.players.ai.manaPool.GRAY=2;
  s.players.ai.hand=[{instanceId:'time',cardId:'time_investment'}];
  placeMinionInSlot(s,'player',getCardDef('iron_golem'),'guard',0);
  for(const [i,card] of ['dec12-gray-002','sky_griffin'].entries()){
    const m=placeMinionInSlot(s,'ai',getCardDef(card),card,i);
    m.summoningSickness=false;m.tapped=false;
  }
  expect(computeNextAiAction(s)).toMatchObject({type:'PLAY_CARD',instanceId:'time',target:{instanceId:'sky_griffin'}});
});


it('freezes the sole anti-air blocker to open lethal instead of a larger ground unit',()=>{
  const s=scene('variant_blue_green_stings','hard');
  s.players.ai.manaPool.BLUE=2;
  s.players.ai.hand=[{instanceId:'ice',cardId:'dec11-blue-010'}];
  s.players.player.hero.hp=2;
  const flyer=placeMinionInSlot(s,'ai',getCardDef('sky_griffin'),'flyer',0);
  flyer.summoningSickness=false;flyer.tapped=false;
  placeMinionInSlot(s,'player',getCardDef('ex-neutral-012'),'reach',0).tapped=false;
  const big=placeMinionInSlot(s,'player',getCardDef('iron_golem'),'big',1);
  big.attack=8; big.health=9; big.maxHealth=9;big.tapped=false;
  expect(computeNextAiAction(s)).toMatchObject({type:'PLAY_CARD',instanceId:'ice',target:{instanceId:'reach'}});
});
