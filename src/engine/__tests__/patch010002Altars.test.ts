import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {drawCards,placeMinionInSlot,startTurn} from '../effects';
import {initAmber} from '../millionYearCampaign';
import {projectStateForSeat} from '../../../server/projection';
import {isBoardSlotAvailable} from '../positioning';
const setup=()=>{const s=createCardPractice('gbr-v2-red-034',53)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.deck=[];p.graveyard=[];p.field=null;p.altars=[null,null,null];p.maxManaPool.WHITE=p.manaPool.WHITE=20;p.maxManaPool.BLUE=p.manaPool.BLUE=20;}s.activePlayer='player';s.turnStep='MAIN_1';return s;};
describe('Patch 0.10002 Altar lifecycle',()=>{
 it('moves the start-of-game Amber into any free Altar without locking creatures',()=>{
  const s=setup(),p=s.players.player;
  const m=placeMinionInSlot(s,'player',getCardDef('gbr-v2-red-019'),'center',3);
  p.deck=[{cardId:'million-year-004',instanceId:'amber'}];
  p.altars![0]={cardId:'core-white-v2-138',instanceId:'other'};
  initAmber(s);
  expect(p.altars![1]).toMatchObject({cardId:'million-year-004',instanceId:'amber'});
  expect(p.board[3]).toBe(m);p.board[3]=null;expect(isBoardSlotAvailable(p,3)).toBe(true);
 });
 it('places an ordinary Altar before resolving effects and prevents casting when full',()=>{
  const s=setup(),p=s.players.player;
  p.hand=[{cardId:'core-white-v2-138',instanceId:'peace'}];
  const out=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'peace'}).state;
  expect(out.players.player.altars![0]).toMatchObject({instanceId:'peace'});
  expect(out.players.player.graveyard.some(c=>c.instanceId==='peace')).toBe(false);
  expect(s.players.player.altars![0]).toBeNull();
  const mirrored=projectStateForSeat(out,'ai');expect(mirrored.players.ai.altars![0]).toMatchObject({instanceId:'peace',cardId:'core-white-v2-138'});
  out.players.player.altars=[{cardId:'core-white-v2-138',instanceId:'a'},{cardId:'core-white-v2-138',instanceId:'b'},{cardId:'core-white-v2-138',instanceId:'c'}];
  out.players.player.hand.push({cardId:'core-white-v2-138',instanceId:'extra'});
  const before=out.players.player.manaPool.WHITE;
  expect(()=>dispatchAction(out,{type:'PLAY_CARD',playerId:'player',instanceId:'extra'})).toThrow();
  expect(out.players.player.manaPool.WHITE).toBe(before);
 });
 it('Grade F goes to Altar, loses 2 maximum Blue mana per owner start, and full fallback loses 8 immediately',()=>{
  const s=setup(),p=s.players.player;p.deck=[{cardId:'ccr-blue-141',instanceId:'f'}];
  drawCards(s,'player',1,[]);
  expect(p.altars![0]).toMatchObject({cardId:'ccr-blue-141',instanceId:'f'});
  expect(p.maxManaPool.BLUE).toBe(20);
  for(let i=0;i<4;i++){s.turnNumber+=2;startTurn(s,'player',[]);}
  expect(s.players.player.maxManaPool.BLUE).toBe(12);
  expect(s.players.player.altars![0]).toBeNull();
  expect(s.players.player.graveyard.some(c=>c.instanceId==='f')).toBe(true);
  const t=setup(),b=t.players.player;b.altars=[{cardId:'core-white-v2-138',instanceId:'a'},{cardId:'core-white-v2-138',instanceId:'b'},{cardId:'core-white-v2-138',instanceId:'c'}];b.deck=[{cardId:'ccr-blue-141',instanceId:'full'}];
  drawCards(t,'player',1,[]);expect(b.maxManaPool.BLUE).toBe(12);expect(b.graveyard.some(c=>c.instanceId==='full')).toBe(true);
 });
});
