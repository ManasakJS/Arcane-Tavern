import {describe, expect, it} from 'vitest';
import {createMatch, dispatchAction, getCardDef, getEffectiveCreatureStats, withInstanceManaCost, resolveDeaths} from '..';
import {placeMinionInSlot} from '../effects';
const id=(n:number)=>'dec13-midas-'+String(n).padStart(3,'0');
function game() {
  const s=createMatch({playerDeckId:'yellow_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:29}).state;
  s.phase='PLAYING';s.activePlayer='player';s.turnStep='MAIN_1';
  s.players.player.manaPool.YELLOW=40;
  s.players.player.hand=[];
  return s;
}
type S=ReturnType<typeof game>;
function cast(s:S,n:number,extra:object={}) {
  const instanceId='sheet-'+n+'-'+s.nextInstanceNum;
  s.players.player.hand.push({cardId:id(n),instanceId});
  return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId,...extra}).state;
}
describe('Midas rules on the live game reducer',()=>{
  it('keeps mono-yellow payment and grants permanent First Strike and HP',()=>{
    const s=game(); const ally=placeMinionInSlot(s,'player',getCardDef('glo-yel-010'),'ally',0);
    const next=cast(s,4,{target:{kind:'MINION',instanceId:'ally'}});
    const played=next.players.player.board[0]!;
    expect(next.players.player.manaPool.YELLOW).toBe(36);
    expect(getEffectiveCreatureStats(next,played).keywords).toContain('FIRST_STRIKE');
    expect(played.maxHealth).toBe(ally.maxHealth+4);
  });
  it('drops every Letter and grants all four different treasures for a four-letter pile',()=>{
    const s=game(),p=s.players.player;
    for(const [i,n] of [28,29,31].entries())p.hand.push({cardId:id(n),instanceId:'letter'+i});
    const king=placeMinionInSlot(s,'player',getCardDef(id(1)),'fallen-king',0);
    resolveDeaths(s,[],new Set([king.instanceId]));
    expect(p.hand.map(c=>c.cardId).sort()).toEqual([32,33,34,35].map(id));
    expect(p.graveyard.filter(c=>c.instanceId.startsWith('letter'))).toHaveLength(3);
    const before=p.hand.length;
    const again=placeMinionInSlot(s,'player',getCardDef(id(1)),'king-again',0);
    resolveDeaths(s,[],new Set([again.instanceId]));
    expect(p.hand).toHaveLength(before);
  });
  it('converts a worker in all owned zones into the existing 5/6 Knight when the Crown replaces the Mine',()=>{
    const s=game();const p=s.players.player;
    p.altars=[{cardId:'midas-campaign-004',instanceId:'mine'},null,null];p.midasCampaignDeck=true;
    p.hand.push({cardId:'midas-campaign-035',instanceId:'worker-hand'});
    p.deck.unshift({cardId:'midas-campaign-036',instanceId:'worker-deck'});
    p.graveyard.push({cardId:'midas-campaign-037',instanceId:'worker-grave'});
    placeMinionInSlot(s,'player',getCardDef('midas-campaign-017'),'worker-board',0);
    placeMinionInSlot(s,'ai',getCardDef('midas-campaign-017'),'enemy-worker',0);
    const r=cast(s,34),q=r.players.player;
    expect(q.altars?.[0]?.cardId).toBe(id(34));
    for(const [zone,instanceId] of [[q.hand,'worker-hand'],[q.deck,'worker-deck'],[q.graveyard,'worker-grave']] as const){
      const c=zone.find(c=>c.instanceId===instanceId)!;
      expect(c.cardId).toBe('glo-yel-007');
      expect(withInstanceManaCost(getCardDef(c.cardId),c,r,'player').cost).toBe(3);
    }
    expect(q.board[0]).toMatchObject({cardId:'glo-yel-007',attack:5,health:6});
    expect(r.players.ai.board[0]?.cardId).toBe('midas-campaign-017');
  });
});
