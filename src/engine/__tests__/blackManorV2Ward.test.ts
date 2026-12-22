import {describe,expect,it} from 'vitest';
import {dispatchAction} from '../reducer';
import {canPlayCard} from '../validation';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {resolveEffects,transferGraveCards} from '../effects';
import type {GameEvent} from '../events';
const fixture=()=>{const s=createCardPractice('ccr-black-042',1)!;s.players.player.graveyard=[];s.players.ai.graveyard=Array.from({length:201},(_,i)=>({cardId:'ccr-black-042',instanceId:'grave'+i}));return s;};
describe('Black V2 grave ward',()=>{
 const deal=()=>{
  const s=fixture();s.players.ai.graveyard=s.players.ai.graveyard.slice(0,6);
  const p=s.players.player;p.hand=[{cardId:'black-v2-126',instanceId:'deal'}];p.manaPool.BLACK=40;p.maxManaPool.BLACK=40;p.hero.hp=20;s.players.ai.hero.hp=20;
  return s;
 };
 it('126 accepted: opponent decides, caster chooses exactly 4, pays 8 direct HP and heals opposing hero',()=>{
  const s=deal();let q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'deal'}).state;
  expect(q.pendingBoardKeepChoice?.playerId).toBe('ai');
  q=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['grave-deal-accept']}).state;
  expect(q.pendingBoardKeepChoice?.playerId).toBe('player');
  q=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['grave0','grave1','grave2','grave3']}).state;
  expect(q.players.player.hero.hp).toBe(12);expect(q.players.ai.hero.hp).toBe(28);
  expect(q.players.player.graveyard.filter(c=>c.graveyardOriginalOwnerId==='ai')).toHaveLength(4);
 });
 it('126 refused: moves up to 8 and inflicts damage for actual transferred count; refuses to cast through a ward',()=>{
  const s=deal();s.players.ai.blackGraveWard=100;
  expect(canPlayCard(s,'player','deal').valid).toBe(false);
  delete s.players.ai.blackGraveWard;
  s.players.player.hero.hp=8;expect(canPlayCard(s,'player','deal').valid).toBe(false);s.players.player.hero.hp=20;
  let q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'deal'}).state;
  q=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['grave-deal-refuse']}).state;
  expect(q.players.player.hero.hp).toBe(14);expect(q.players.ai.hero.hp).toBe(20);
  expect(q.players.player.graveyard.filter(c=>c.graveyardOriginalOwnerId==='ai')).toHaveLength(6);
 });

 it('stacks 100 each cast, blocks transfers under its capacity without consuming it; breaks on oversized transfer',()=>{
  const s=fixture(),e:GameEvent[]=[];
  const d=getCardDef('black-v2-127');
  resolveEffects(s,'ai',d,'ward1',undefined,e);
  resolveEffects(s,'ai',d,'ward2',undefined,e);
  expect(s.players.ai.blackGraveWard).toBe(200);
  const chosen=s.players.ai.graveyard.slice(0,200);
  expect(transferGraveCards(s,'ai','player',chosen,e)).toBe(0);
  expect(s.players.ai.graveyard).toHaveLength(201);expect(s.players.ai.blackGraveWard).toBe(200);
  expect(transferGraveCards(s,'ai','player',s.players.ai.graveyard,e)).toBe(201);
  expect(s.players.ai.blackGraveWard).toBeUndefined();
  expect(s.players.ai.graveyard).toHaveLength(0);
  expect(s.players.player.graveyard.every(c=>c.graveyardOriginalOwnerId==='ai')).toBe(true);
 });
 it('blocks old grave theft, but only protects transfers out of its own graveyard',()=>{
  const s=fixture(),e:GameEvent[]=[];
  s.players.ai.blackGraveWard=100;
  const d=getCardDef('ccr-black-042');
  resolveEffects(s,'player',d,'steal',undefined,e,0,[{type:'STEAL_NON_LEGENDARY_GRAVE_CARDS',count:8}]);
  expect(s.players.ai.graveyard).toHaveLength(201);
  expect(s.players.player.graveyard).toHaveLength(0);
  s.players.player.graveyard.push({cardId:d.id,instanceId:'ours'});
  expect(transferGraveCards(s,'player','ai',s.players.player.graveyard,e)).toBe(1);
 });
});
