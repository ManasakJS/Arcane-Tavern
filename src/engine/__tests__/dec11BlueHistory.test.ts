import {describe, expect, it} from 'vitest';
import {applyStatus, canPlayCard, createMatch, dispatchAction, getCardDef, placeMinionInSlot, spendPlayerMana, withInstanceManaCost} from '..';
import {projectStateForSeat} from '../../../server/projection';

function setup() {
  const {state:s}=createMatch({playerDeckId:'blue_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:73});
  s.phase='PLAYING'; s.turnStep='MAIN_1'; s.activePlayer='player';
  for (const p of [s.players.player,s.players.ai]) {
    p.manaPool.BLUE=20;
    p.maxManaPool.BLUE=20;
  }
  s.players.player.hand=[{cardId:'dec11-blue-059',instanceId:'giant'},{cardId:'dec11-blue-060',instanceId:'snow'}];
  return s;
}
describe('December blue match-history discounts',()=>{
  it('counts actual blue paid on each seat, not opponents or other colors; UI cost and casting agree',()=>{
    const s=setup();
    spendPlayerMana(s,'ai',{colored:{BLUE:12},generic:0},0,[]);
    spendPlayerMana(s,'player',{colored:{BLUE:5},generic:0},0,[]);
    expect(s.players.ai.blueManaSpent).toBe(12);
    expect(s.players.player.blueManaSpent).toBe(5);
    const g=s.players.player.hand[0];
    const def=getCardDef(g.cardId);
    expect(def.cost).toBe(40);
    expect(withInstanceManaCost(def,g,s,'player').cost).toBe(35);
    expect(canPlayCard(s,'player','giant').valid).toBe(false);
    s.players.player.blueManaSpent=30;
    expect(canPlayCard(s,'player','giant').valid).toBe(true);
    const next=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'giant',slotIndex:2}).state;
    expect(next.players.player.manaPool.BLUE).toBe(5);
    expect(next.players.player.blueManaSpent).toBe(40);
    expect(projectStateForSeat(next,'ai').players.ai.blueManaSpent).toBe(40);
    expect(withInstanceManaCost(def,g,next,'player').cost).toBe(0);
  });
  it('counts every application to creatures on both sides, not Freeze to heroes or number of stacks per application',()=>{
    const s=setup();
    const p=placeMinionInSlot(s,'player',getCardDef('dec11-blue-002'),'p',0);
    const a=placeMinionInSlot(s,'ai',getCardDef('dec11-blue-002'),'a',0);
    applyStatus(s,'player',{kind:'MINION',instanceId:a.instanceId},'freeze',2,[]);
    applyStatus(s,'player',{kind:'MINION',instanceId:a.instanceId},'freeze',1,[]);
    applyStatus(s,'ai',{kind:'MINION',instanceId:p.instanceId},'freeze',1,[]);
    applyStatus(s,'ai',{kind:'HERO',playerId:'player'},'freeze',1,[]);
    expect(s.creatureFreezeApplications).toBe(3);
    expect(projectStateForSeat(s,'ai').creatureFreezeApplications).toBe(3);
    const snow=s.players.player.hand[1];
    expect(withInstanceManaCost(getCardDef(snow.cardId),snow,s,'player').cost).toBe(17);
    s.players.player.manaPool.BLUE=17;
    expect(canPlayCard(s,'player','snow').valid).toBe(true);
    const next=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'snow',slotIndex:1}).state;
    expect(next.players.player.manaPool.BLUE).toBe(0);
  });
});
