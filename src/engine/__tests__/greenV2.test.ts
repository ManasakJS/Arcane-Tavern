import { describe,expect,it } from 'vitest';
import {createCardPractice} from '../cardPractice';
import {applyDamage,dispatchAction,getCardDef,getEffectiveCreatureStats,placeMinionInSlot} from '..';
import {triggerPredators} from '../predator';
import {KING_HEDGEHOG,HEDGEHOG_HAVEN,GREAT_WOLF_HUNT,NATURAL_SELECTION,monoGreenCreaturePool} from '../greenV2';

function fixture(id:string){
  const s=createCardPractice(id,42)!;
  s.players.player.manaPool.GREEN=60;
  Object.values(s.players).forEach(p=>p.board.fill(null));
  return s;
}
function play(s:ReturnType<typeof fixture>){return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId}).state;}
describe('GBR Green v2 sheet mechanics',()=>{
  it('triggers Predator only on enemy HP damage once per turn but forced triggers are independent',()=>{
    const s=fixture(NATURAL_SELECTION);
    const crocodile=placeMinionInSlot(s,'player',getCardDef('glo-grn-008'),'croc',0);
    const bear=placeMinionInSlot(s,'player',getCardDef('glo-grn-020'),'bear',1);
    const foe=placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'foe',3);
    foe.health=30;foe.armor=2;
    const target={kind:'MINION',instanceId:'foe'} as const;
    const base={health:crocodile.maxHealth,attack:bear.attack};
    applyDamage(s,'player',undefined,undefined,target,2,[]);
    expect(crocodile.predatorUses??0).toBe(0);
    applyDamage(s,'player',undefined,undefined,target,1,[]);
    expect(crocodile.maxHealth).toBe(base.health+2);
    expect(bear.attack).toBe(base.attack+1);
    applyDamage(s,'player',undefined,undefined,target,1,[]);
    expect(bear.attack).toBe(base.attack+1);
    triggerPredators(s,'player',[],true);
    expect(bear.attack).toBe(base.attack+2);
    expect(crocodile.maxHealth).toBe(base.health+2);
  });
  it('mills only one eligible creature and adds nine Meat to the deck without granting death credit',()=>{
    const s=fixture(GREAT_WOLF_HUNT),p=s.players.player;
    p.deck=[{instanceId:'victim',cardId:'dec13-green-002'},{instanceId:'legend',cardId:KING_HEDGEHOG},{instanceId:'spell',cardId:NATURAL_SELECTION}];
    const a=play(s).players.player;
    expect(a.graveyard.some(c=>c.instanceId==='victim')).toBe(true);
    expect(a.deck.filter(c=>c.cardId==='dec13-green-007')).toHaveLength(9);
    expect(a.deck.some(c=>c.instanceId==='legend')).toBe(true);
    expect(a.deck.some(c=>c.instanceId==='spell')).toBe(true);
    expect(a.deck.some(c=>c.instanceId==='victim')).toBe(false);
  });
  it('makes ten exact-pool cards, excluding Legendaries, with enhanced Infection excluding Common',()=>{
    const pool=new Set(monoGreenCreaturePool().map(c=>c.id));
    for(const enhanced of [false,true]){
      const s=fixture(NATURAL_SELECTION);
      s.players.player.hand=s.players.player.hand.slice(0,1);
      s.players.player.hand[0]!.infection=enhanced?20:0;
      const a=play(s).players.player.hand;
      expect(a).toHaveLength(10);
      expect(a.every(c=>pool.has(c.cardId))).toBe(true);
      if(enhanced)expect(a.every(c=>['EPIC','RARE'].includes(getCardDef(c.cardId).rarity ?? 'COMMON'))).toBe(true);
    }
  });
  it('discounts Haven, swaps the existing king preserving Tap, and reduces attack per live Bleeding stack',()=>{
    const s=fixture(HEDGEHOG_HAVEN),p=s.players.player;
    const king=placeMinionInSlot(s,'player',getCardDef(KING_HEDGEHOG),'king',6);
    king.tapped=true;
    placeMinionInSlot(s,'player',getCardDef('dec13-green-002'),'already-center',3);
    const enemy=placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'foe',3);
    enemy.attack=8;enemy.statuses.bleeding=2;enemy.statuses.bleedingDamage=[1,1];
    const a=play(s),q=a.players.player;
    expect(q.board[3]).toMatchObject({instanceId:'king',tapped:true});
    expect(q.board[6]?.instanceId).toEqual('already-center');
    expect(q.manaPool.GREEN).toBe(52);
    expect(getEffectiveCreatureStats(a,a.players.ai.board[3]!).attack).toBe(6);
    a.turnNumber++;
    expect(getEffectiveCreatureStats(a,a.players.ai.board[3]!).attack).toBe(8);
    expect(p.board[6]?.instanceId).toBe('king');
  });
});
