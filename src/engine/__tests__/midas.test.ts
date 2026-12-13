import {describe, expect, it} from 'vitest';
import {createMatch, dispatchAction, getCardDef, getEffectiveCreatureStats, withInstanceManaCost, nextInt, resolveDeaths, resolveEffects, startTurn, cleanupEndOfTurn, type CardInstance} from '..';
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
  it('converts exact Scrap into a sourced gauntlet and applies it once',()=>{
    const s=game();s.players.player.resources.YELLOW=12;
    const ally=placeMinionInSlot(s,'player',getCardDef('glo-yel-010'),'ally',0);
    const next=cast(s,2);
    const gauntlet=next.players.player.hand.find(c=>c.cardId===id(3))!;
    expect(next.players.player.resources.YELLOW).toBe(2); // the cast itself yields its normal graveyard Scrap
    const resolved=dispatchAction(next,{type:'PLAY_CARD',playerId:'player',instanceId:gauntlet.instanceId,target:{kind:'MINION',instanceId:'ally'}}).state;
    expect(resolved.players.player.board[0]?.attack).toBe(ally.attack+12);
    expect(resolved.players.player.board[0]?.maxHealth).toBe(ally.maxHealth+12);
  });
  it('substitutes a Letter with no Scrap and discounts all copies of Midas',()=>{
    const s=game();const next=cast(s,2);
    const letters=next.players.player.hand.filter(c=>c.cardId===id(28));
    expect(letters).toHaveLength(1);
    const king:CardInstance={cardId:id(1),instanceId:'king'};
    expect(withInstanceManaCost(getCardDef(id(1)),king,next,'player').cost).toBe(23);
    expect(withInstanceManaCost(getCardDef(id(1)),king,next,'ai').cost).toBe(24);
    next.players.player.resources.YELLOW=20;
    const after=cast(next,5);
    expect(withInstanceManaCost(getCardDef(id(1)),king,after,'player').cost).toBe(3);
  });
  it('uses all Scrap but only buffs Midas with the mana overflow',()=>{
    const s=game();s.players.player.resources.YELLOW=30;
    const next=cast(s,1,{slotIndex:0});
    expect(next.players.player.manaPool.YELLOW).toBe(40);
    expect(next.players.player.resources.YELLOW).toBe(0);
    expect(next.players.player.board[0]?.attack).toBe(24);
  });
  it('automatically combines four small ore cards when a Miner adds the fourth',()=>{
    const s=game();s.players.player.hand=Array.from({length:3},(_,i)=>({cardId:id(9),instanceId:'ore'+i}));
    const next=cast(s,8,{slotIndex:0});
    expect(next.players.player.hand.map(c=>c.cardId)).toEqual([id(10)]);
    expect(next.players.player.board[0]?.combatWear).toMatchObject({attackDelta:-2,healthDelta:-2});
  });
  it('rolls for the Confidant after mana refresh and remembers the exact refund',()=>{
    const s=game(); const p=s.players.player;
    p.maxManaPool.YELLOW=8; p.manaPool.YELLOW=0;
    const minion=placeMinionInSlot(s,'player',getCardDef(id(21)),'confidant',0);
    s.rngState=Array.from({length:100},(_,n)=>n+1).find(n=>nextInt(n,100).value<50)!;
    const queue:Parameters<typeof startTurn>[2]=[];
    startTurn(s,'player',queue);
    expect(s.players.player.manaPool.YELLOW).toBe(7);
    expect(s.players.player.board[0]?.midasBonusRefund).toBe(1);
    expect(minion.instanceId).toBe('confidant');
  });
  it('expires unspent minted mana when the global turn ends',()=>{
    const s=game(); s.players.player.manaPool.YELLOW=5;
    s.rngState=Array.from({length:100},(_,n)=>n+1).find(n=>nextInt(n,100).value<50)!;
    const events:Parameters<typeof resolveEffects>[5]=[];
    resolveEffects(s,'player',getCardDef(id(10)),'ore',undefined,events);
    expect(s.players.player.manaPool.YELLOW).toBe(9);
    cleanupEndOfTurn(s,events,'player');
    expect(s.players.player.manaPool.YELLOW).toBe(5);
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
  it('offers a legal zero choice or swaps only our printed yellow Wear units for Miners',()=>{
    const s=game();
    placeMinionInSlot(s,'player',getCardDef(id(6)),'our-worker',0);
    placeMinionInSlot(s,'ai',getCardDef(id(6)),'enemy-worker',0);
    placeMinionInSlot(s,'player',getCardDef('ember_goblin'),'other-color',2);
    const pending=cast(s,11);
    const select=(instanceIds:string[])=>dispatchAction(pending,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds}).state;
    expect(()=>select(['enemy-worker'])).toThrow();
    expect(()=>select(['other-color'])).toThrow();
    const letter=select([]);
    expect(letter.players.player.hand.some(c=>c.cardId===id(28))).toBe(true);
    const miner=select(['our-worker']);
    expect(miner.players.player.graveyard.some(c=>c.instanceId==='our-worker')).toBe(false);
    expect(miner.players.ai.board[0]?.instanceId).toBe('enemy-worker');
    expect(miner.players.player.board.some(c=>c?.cardId===id(8))).toBe(true);
    expect(miner.players.player.hand.some(c=>c.cardId===id(9))).toBe(true);
  });
  it('clears all Scrap on a failed fifth blind cast in a match',()=>{
    const s=game();
    s.players.player.resources.YELLOW=17;
    s.players.player.graveyard=Array.from({length:4},(_,i)=>({cardId:id(19),instanceId:'blind'+i}));
    const next=cast(s,19);
    expect(next.players.player.resources.YELLOW).toBe(0);
    expect(next.players.player.hand.some(c=>c.cardId===id(28))).toBe(true);
    expect(next.players.player.graveyard.filter(c=>c.cardId===id(19))).toHaveLength(5);
  });
  it('applies both Ring branches atomically using empty slot risk',()=>{
    const s=game();
    const board=Array.from({length:7},(_,i)=>placeMinionInSlot(s,'player',getCardDef(id(6)),'midas-board'+i,i));
    const buffed=cast(s,26);
    expect(buffed.players.player.board.map(c=>c?.attack)).toEqual(board.map(c=>c.attack+2));
    const sparse=game();const one=placeMinionInSlot(sparse,'player',getCardDef(id(6)),'only-one',0);
    sparse.rngState=Array.from({length:100},(_,i)=>i+1).find(n=>nextInt(n,100).value<90)!;
    const failed=cast(sparse,26);
    expect(failed.players.player.board[0]?.attack).toBe(one.attack);
    expect(failed.players.player.hand.some(c=>c.cardId===id(28))).toBe(true);
  });
  it('lets only the hand snapshot pay with Crown mana',()=>{
    const s=game(), p=s.players.player;
    p.manaPool.YELLOW=0;
    p.hand.push({cardId:id(6),instanceId:'before-crown'});
    const next=cast(s,34);
    const mine=next.players.player;
    expect(mine.manaPool.YELLOW).toBe(40);
    mine.hand.push({cardId:id(6),instanceId:'after-crown'});
    expect(()=>dispatchAction(next,{type:'PLAY_CARD',playerId:'player',instanceId:'after-crown',slotIndex:0})).toThrow(/mana/i);
    const eligible=dispatchAction(next,{type:'PLAY_CARD',playerId:'player',instanceId:'before-crown',slotIndex:0}).state;
    expect(eligible.players.player.manaPool.YELLOW).toBe(37);
    expect(eligible.players.player.midasCrownGrants?.[0]?.remaining).toBe(37);
    expect(eligible.players.player.midasCrownGrants?.[0]?.eligibleIds).toEqual([]);
    cleanupEndOfTurn(eligible,[],'player');
    expect(eligible.players.player.manaPool.YELLOW).toBe(0);
  });
  it('does not turn refunded Crown mana into general mana',()=>{
    const s=game(),p=s.players.player;
    p.manaPool.YELLOW=0;p.deckColors=['YELLOW'];p.hand.push({cardId:id(23),instanceId:'box-before'},{cardId:id(6),instanceId:'old-miner'});
    let t=cast(s,34);
    t=dispatchAction(t,{type:'PLAY_CARD',playerId:'player',instanceId:'box-before'}).state;
    expect(t.players.player.midasCrownGrants?.[0]?.remaining).toBe(36);
    t=dispatchAction(t,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['midas-empty-refund']}).state;
    expect(t.players.player.manaPool.YELLOW).toBe(40);
    expect(t.players.player.midasCrownGrants?.[0]?.remaining).toBe(40);
    expect(t.players.player.midasCrownGrants?.[0]?.eligibleIds).toEqual(['old-miner']);
  });
  it('does not allow Avarice without twelve Scrap and Midas Looks Away is a Common Sorcery',()=>{
    const s=game();
    expect(()=>cast(s,27)).toThrow();
    expect(getCardDef(id(19))).toMatchObject({rarity:'COMMON',type:'SORCERY'});
  });
});
