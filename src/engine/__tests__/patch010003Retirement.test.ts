import {describe,it,expect} from 'vitest';
import {getCardDef,getAllDecks,getCollectibleCards,getRandomCollectibleCards} from '../cardRegistry';
import {isDeckCardAvailable,isCollectionCardVisible} from '../deckVisibility';
import {maxCopiesPerCard} from '../deckRules';
import {createCardPractice} from '../cardPractice';
import {resolveEffects,placeAltar,settleAltars,cloneGameState} from '../effects';
import {projectStateForSeat} from '../../../server/projection';
import {validateDeckSubmission} from '../../../server/deckValidator';
import retired from '../../data/patch010003-retired.json';
import npc from '../../data/pve-npc-decks.json';

describe('Patch 0.10003 neutral and retirement',()=>{
 it('preserves all retired IDs but removes them from collectible, deck and reward pools',()=>{
  expect(retired).toHaveLength(19);
  for(const id of retired){
   const c=getCardDef(id);
   expect(c.retired,id).toBe(true);
   expect(isDeckCardAvailable(c),id).toBe(false);
   expect(isCollectionCardVisible(c),id).toBe(false);
  }
  for(const c of [...getCollectibleCards(),...getRandomCollectibleCards()])expect(retired.includes(c.id)).toBe(false);
 });
 it('all 76 preset and 70 NPC decks retain 40 entries, no newly retired IDs or copy overflow',()=>{
  const presets=getAllDecks();
  for(const d of presets)expect(validateDeckSubmission({deckId:d.id,cardIds:d.cardIds}).cardIds,d.id).toHaveLength(40);
  const decks=[...presets,...npc];
  expect(decks).toHaveLength(146);
  for(const d of decks){
   expect(d.cardIds,d.id).toHaveLength(40);
   const count=new Map<string,number>();
   for(const id of d.cardIds){
    const c=getCardDef(id);
    expect(retired.includes(id),d.id+' '+id).toBe(false);
    count.set(id,(count.get(id)??0)+1);
    expect(count.get(id)).toBeLessThanOrEqual(maxCopiesPerCard(c.rarity));
   }
  }
 });
 it.each(['player','ai'] as const)('Aldan draws 2 and gives its owner 6 / opponent 2 armor (%s)',owner=>{
  const s=createCardPractice('ex-neutral-033',53)!;
  const c=getCardDef('ex-neutral-033'),p=s.players[owner],q=s.players[owner==='player'?'ai':'player'];
  expect(c).toMatchObject({cost:6,manaCost:{generic:6,colored:{}},attack:4,health:5});
  p.hero.armor=q.hero.armor=0;p.hand=[];p.deck=[{cardId:'ex-neutral-008',instanceId:'a'},{cardId:'ex-neutral-008',instanceId:'b'}];
  resolveEffects(s,owner,c,'aldan',undefined,[]);
  expect(p.hand.map(c=>c.instanceId)).toEqual(['a','b']);
  expect(p.hero.armor).toBe(6);expect(q.hero.armor).toBe(2);
  expect(getCardDef('ex-neutral-008').manaCost.generic).toBe(3);
 });
 it.each(['player','ai'] as const)('Colossus gives only our hero 4 armor (%s)',owner=>{
  const s=createCardPractice('ex-neutral-034',11)!;
  const c=getCardDef('ex-neutral-034'),p=s.players[owner],q=s.players[owner==='player'?'ai':'player'];
  p.hero.armor=q.hero.armor=0;
  expect(c).toMatchObject({cost:8,attack:4,health:7,keywords:expect.arrayContaining(['REACH','ETB'])});
  resolveEffects(s,owner,c,'colossus',undefined,[]);
  expect(p.hero.armor).toBe(4);expect(q.hero.armor).toBe(0);
 });
 it('keeps separate scheduled altar instances and frees each exactly once',()=>{
  const s=createCardPractice('ex-neutral-033',53)!;const p=s.players.player;
  p.altars=[null,null,null];p.graveyard=[];p.scheduledBlueEffects=[];
  placeAltar(p,{cardId:'million-year-047',instanceId:'a'});placeAltar(p,{cardId:'million-year-047',instanceId:'b'});
  p.scheduledBlueEffects=[{turns:4,dueTurn:s.turnNumber+4,ownerOnly:true,cardId:'million-year-047',sourceInstanceId:'a',effects:[]}];
  settleAltars(s,[]);
  expect(p.altars?.[0]?.remaining).toBe(2);expect(p.altars?.[1]).toBeNull();
  expect(p.graveyard.filter(c=>c.instanceId==='b')).toHaveLength(1);
  settleAltars(s,[]);expect(p.graveyard.filter(c=>c.instanceId==='b')).toHaveLength(1);
  p.scheduledBlueEffects=[];settleAltars(s,[]);expect(p.altars?.every(x=>x===null)).toBe(true);
 });
 it('clones and redacts private altar tracking IDs and mirrors public seat data',()=>{
  const s=createCardPractice('ex-neutral-033',53)!;
  s.players.player.altars=[{cardId:'gbr-v2-red-117',instanceId:'a',gbrRedSide:'player',gbrRedDrawIds:['p-secret'],gbrRedCommand:{player:{remaining:2,played:1,ids:['p-id']},ai:{remaining:1,played:2,ids:['q-id']}}},null,null];
  const clone=cloneGameState(s);clone.players.player.altars![0]!.gbrRedCommand!.player!.ids.push('x');
  expect(s.players.player.altars![0]!.gbrRedCommand!.player!.ids).toEqual(['p-id']);
  const a=projectStateForSeat(s,'player').players.player.altars![0]!;
  expect(a.gbrRedCommand?.player?.ids).toEqual(['p-id']);expect(a.gbrRedCommand?.ai?.ids).toEqual([]);
  const b=projectStateForSeat(s,'ai').players.ai.altars![0]!;
  expect(b.gbrRedSide).toBe('ai');expect(b.gbrRedDrawIds).toBeUndefined();
  expect(b.gbrRedCommand?.player).toMatchObject({played:2,ids:['q-id']});expect(b.gbrRedCommand?.ai?.ids).toEqual([]);
 });
});
