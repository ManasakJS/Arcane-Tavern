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
