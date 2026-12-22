import { describe, expect, it } from 'vitest';
import { createMatch, dispatchAction, getCardDef } from '@/engine';
import { placeMinionInSlot, resolveDeaths } from '@/engine/effects';
import { computeProjectedPlayOptions } from '../../../server/playOptions';
import { getFreeBoardSlots } from '@/engine/positioning';

const ID='dec11-blue-065';
function ready(){
  const {state}=createMatch({playerDeckId:'blue_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:23});
  state.phase='PLAYING';state.activePlayer='player';state.turnStep='MAIN_1';
  state.players.player.manaPool.BLUE=40;
  state.players.player.hand=[{instanceId:'titan',cardId:ID}];
  return state;
}
function summon(s:ReturnType<typeof ready>,slotIndex=3){
  return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'titan',slotIndex});
}
describe('Titan',()=>{
  it('keeps Reach and Wall, has the Titan tag and matches GBR B152 0/65 for 40 Blue',()=>{
    expect(getCardDef(ID)).toMatchObject({attack:0,health:65,cost:40,manaCost:{colored:{BLUE:40}},keywords:['WALL','REACH','TITAN']});
    const underfunded=ready();underfunded.players.player.manaPool.BLUE=39;
    expect(()=>summon(underfunded)).toThrow();
  });
  it('replaces an allied creature on a full board, with exactly one death and no Final Trigger',()=>{
    const s=ready();
    for(let i=0;i<7;i++)placeMinionInSlot(s,'player',getCardDef(i===3?'abyssal_martyr':'dawn_squire'),'ally'+i,i);
    placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'enemy',3);
    const option=computeProjectedPlayOptions(s,'player').playableHand.find(c=>c.instanceId==='titan');
    expect(option).toMatchObject({valid:true,freeSlots:[0,1,2,3,4,5,6]});
    const {state,events}=summon(s);
    expect(state.players.player.board[3]?.instanceId).toBe('titan');
    expect(state.players.ai.board[3]?.instanceId).toBe('enemy');
    expect(state.players.player.graveyard.some(c=>c.instanceId==='ally3')).toBe(true);
    expect(events.filter(e=>e.type==='MINION_DIED')).toMatchObject([{instanceId:'ally3'}]);
    expect(events.some(e=>e.type==='FINAL_TRIGGER_FIRED')).toBe(false);
    expect(state.players.player.manaPool.BLUE).toBe(0);
  });
  it('reserves from opposite edges for successive Titans and releases only their own slots',()=>{
    const {state}=summon(ready());
    const second=placeMinionInSlot(state,'player',getCardDef(ID),'titan2',4);
    expect(second.titanLockedSlot).toBe(6);
    resolveDeaths(state,[],new Set(['titan']));
    expect(getFreeBoardSlots(state.players.player)).toContain(0);
    expect(getFreeBoardSlots(state.players.player)).not.toContain(6);
    const third=placeMinionInSlot(state,'player',getCardDef(ID),'titan3',2);
    expect(third.titanLockedSlot).toBe(0);
  });
  it('reserves exactly one extra allied slot and releases it when the Titan leaves',()=>{
    const {state}=summon(ready());
    expect(state.players.player.board[3]?.titanLockedSlot).toBe(0);
    expect(getFreeBoardSlots(state.players.player)).toHaveLength(5);
    expect(getFreeBoardSlots(state.players.ai)).toHaveLength(7);
    resolveDeaths(state,[],new Set(['titan']));
    expect(getFreeBoardSlots(state.players.player)).toHaveLength(7);
  });
});


function blockSetup(){
  const {state}=summon(ready());
  state.turnStep='DECLARE_BLOCKERS';state.activePlayer='ai';state.timeOfDay='NIGHT';
  for(let i=0;i<3;i++){
    const a=placeMinionInSlot(state,'ai',getCardDef('dawn_squire'),'attack'+i,i);
    a.attack=3;
  }
  state.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:['attack0','attack1','attack2'],blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
  return state;
}
describe('Titan blocking',()=>{
  it('assigns two distinct attackers, rejects a third, and supports unassigning one',()=>{
    let s=blockSetup();
    const assign=(id:string)=>dispatchAction(s,{type:'ASSIGN_BLOCKER',playerId:'player',blockerInstanceId:'titan',attackerInstanceId:id});
    s=assign('attack0').state;
    s=assign('attack1').state;
    expect(s.combat?.blockers).toMatchObject({attack0:['titan'],attack1:['titan']});
    expect(()=>assign('attack2')).toThrow('Titan can block up to two');
    s=assign('attack0').state;
    s=assign('attack2').state;
    expect(s.combat?.blockers).toMatchObject({attack0:[],attack1:['titan'],attack2:['titan']});
  });
  it('checks the same limit in a single confirmation and applies two strikes to the Titan, one to its hero',()=>{
    const s=blockSetup();
    const hp=s.players.player.hero.hp;
    const confirm=(assignments:Record<string,string[]>)=>dispatchAction(s,{type:'CONFIRM_BLOCKERS',playerId:'player',assignments});
    expect(()=>confirm({attack0:['titan'],attack1:['titan'],attack2:['titan']})).toThrow('two distinct attackers');
    expect(()=>confirm({attack0:['titan','titan']})).toThrow('two distinct attackers');
    const out=confirm({attack0:['titan'],attack1:['titan']});
    expect(out.state.players.player.board[3]?.health).toBe(59);
    expect(out.state.players.player.hero.hp).toBe(hp-3);
  });
});
