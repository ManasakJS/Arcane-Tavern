import { describe, expect, it } from 'vitest';
import { getCardDef } from '../cardRegistry';
import { placeMinionInSlot } from '../effects';
import { createMatch, dispatchAction } from '../reducer';
import { nextInt } from '../rng';
import type { GameState, PlayerId } from '../types';

const BRIDE='dec12-gray-058', CHAOS='dec12-gray-059';
function seedFor(first:number,second:number):number {
  const pool=[1,2,3,4,5,6].filter(mode=>mode!==first);
  for(let seed=1;seed<10000;seed++){
    const a=nextInt(seed,6);
    if(a.value+1===first && pool[nextInt(a.nextState,5).value]===second) return seed;
  }
  throw new Error('No reproducible seed');
}
const add=(s:GameState,owner:PlayerId,id:string,slot:number,card='dawn_squire') =>
  placeMinionInSlot(s,owner,getCardDef(card),id,slot);
function setup(first:number,second:number, place=true) {
  const s=createMatch({playerDeckId:'gray_deck',aiDeckId:'blue_deck',aiDifficulty:'normal',seed:42}).state;
  Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',activePlayer:'player',turnNumber:8,rngState:seedFor(first,second)});
  for(const p of Object.values(s.players)){
    p.board.fill(null);p.hand=[];p.graveyard=[];p.manaPool.GRAY=35;p.manaPool.WHITE=20;p.resources.GRAY=20;
    p.deck=Array.from({length:6},(_,i)=>({instanceId:p.id+'-d'+i,cardId:'dawn_squire'}));
  }
  if(place)add(s,'player','bride',3,BRIDE);
  s.rngState=seedFor(first,second);
  return s;
}
const end=(s:GameState,playerId:PlayerId='player') =>dispatchAction(s,{type:'END_TURN',playerId});

describe('Gray #58 AFK Bride',()=>{
  it('is a collectible 6 Gray 0/6 Legendary and grants two different seeded outcomes only to friendly creatures',()=>{
    const s=setup(1,3), a=add(s,'player','ally',1), b=add(s,'ai','enemy',1);
    const out=end(s);
    expect(getCardDef(BRIDE)).toMatchObject({name:'เจ้าสาว AFK',attack:0,health:6,rarity:'LEGENDARY',collectible:true,manaCost:{colored:{GRAY:6},generic:0}});
    const p=out.state.players.player;
    expect(p.board[1]).toMatchObject({health:a.health+4,maxHealth:a.maxHealth+4});
    expect(p.board[3]?.maxHealth).toBe(10);
    expect(p.board[1]?.keywords).toEqual(expect.arrayContaining(['FLYING','HASTE']));
    expect(out.state.players.ai.board[1]?.maxHealth).toBe(b.maxHealth);
    expect(out.state.players.ai.board[1]?.keywords).not.toContain('FLYING');
    expect(end(s)).toEqual(out);
    expect(s.players.player.board[3]?.maxHealth).toBe(6);
  });
  it('exiles exactly four distinct other allies without death or final triggers',()=>{
    const s=setup(2,4);
    for(const i of [0,1,2,4,5]) add(s,'player','ally'+i,i);
    add(s,'ai','enemy',1);
    const out=end(s), p=out.state.players.player;
    const exiledIds=out.events.flatMap(e=>e.type==='CREATURE_LEFT_BOARD'&&e.destination==='EXILE'?[e.instanceId]:[]);
    expect(exiledIds).toHaveLength(4);
    expect(new Set(exiledIds).size).toBe(4);
    expect(exiledIds).not.toContain('bride');
    expect(p.board[3]?.tapped).toBe(true);
    expect(p.board.filter(Boolean)).toHaveLength(2);
    expect(out.state.players.ai.board[1]?.instanceId).toBe('enemy');
    expect(p.graveyard).toHaveLength(0);
    expect(out.events.some(e=>e.type==='MINION_DIED'||e.type==='FINAL_TRIGGER_FIRED')).toBe(false);
  });
  it('modifies the bounced hand card permanently and resolves free Chaos as a separate cast without consuming own hand card or mana',()=>{
    const s=setup(5,6);add(s,'player','ally',2);add(s,'ai','enemy',2);
    s.players.player.hand=[{instanceId:'actual-chaos',cardId:CHAOS}];
    const b=s.players.player.board[3]!;b.attack=5;b.maxHealth=10;b.health=3;b.tempAttackBonus=1;
    const out=end(s), p=out.state.players.player;
    expect(p.hand).toContainEqual(expect.objectContaining({instanceId:'bride',cardId:BRIDE,handAttackBonus:8,handHealthBonus:8}));
    expect(p.hand.some(c=>c.instanceId==='actual-chaos')).toBe(true);
    expect(p.manaPool.GRAY).toBe(35);
    expect(out.events).toContainEqual(expect.objectContaining({type:'SPELL_CAST',playerId:'player',cardId:CHAOS}));
    expect(out.events.filter(e=>e.type==='CREATURE_LEFT_BOARD')).toHaveLength(2);
    expect(p.board.every(m=>m?.cardId!==BRIDE)).toBe(true);
  });
  it('only watches active owner; playing a card (including Bride herself) disqualifies otherwise idle turn',()=>{
    const s=setup(1,3,false);s.players.player.hand=[{instanceId:'new-bride',cardId:BRIDE}];
    const played=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'new-bride',slotIndex:3});
    expect(end(played.state).state.players.player.board[3]?.health).toBe(6);
    const enemyEnd=end({...played.state,activePlayer:'ai'},'ai');
    expect(enemyEnd.state.players.player.board[3]?.maxHealth).toBe(6);
    const again:GameState={...enemyEnd.state,turnNumber:10,activePlayer:'player',turnStep:'MAIN_1' as const,rngState:seedFor(1,3)};
    expect(end(again).state.players.player.board[3]?.maxHealth).toBe(10);
  });
  it('does not reward a turn ended automatically by the game clock',()=>{
    const s=setup(1,3);
    s.clock.activeClockPlayer='player';s.clock.turnRemainingMs=5;s.clock.remainingMs.player=60_000;
    const timed=dispatchAction(s,{type:'TICK_CLOCK',deltaMs:6});
    expect(timed.state.activePlayer).toBe('ai');
    expect(timed.state.players.player.board[3]?.maxHealth).toBe(6);
  });

  it('treats successful grave resource use as a deliberate turn action',()=>{
    const s=setup(1,3);
    const used=dispatchAction(s,{type:'USE_GRAVEYARD_RESOURCE',playerId:'player',color:'GRAY'});
    expect(used.events.some(e=>e.type==='RESOURCE_USED')).toBe(true);
    expect(end(used.state).state.players.player.board[3]?.maxHealth).toBe(6);
  });

  it('permits mana pick and confirming an empty attacker list; rejects a real declaration as idle',()=>{
    const s=setup(1,3);s.turnStep='MANA_PICK';s.players.player.deckColors=['GRAY','WHITE'];
    const mana=dispatchAction(s,{type:'PICK_TURN_MANA',playerId:'player',color:'GRAY'});
    const entered=dispatchAction(mana.state,{type:'ENTER_COMBAT',playerId:'player'});
    const noAttack=dispatchAction(entered.state,{type:'CONFIRM_ATTACKERS',playerId:'player',attackerInstanceIds:[]});
    expect(end(noAttack.state).state.players.player.board[3]?.maxHealth).toBe(10);

    const s2=setup(1,3),a=add(s2,'player','ally',1);a.summoningSickness=false;
    const entered2=dispatchAction(s2,{type:'ENTER_COMBAT',playerId:'player'});
    const attacked=dispatchAction(entered2.state,{type:'CONFIRM_ATTACKERS',playerId:'player',attackerInstanceIds:['ally']});
    const afterCombat={...attacked.state,turnStep:'MAIN_2' as const,combat:null,rngState:seedFor(1,3)};
    expect(end(afterCombat).state.players.player.board[3]?.maxHealth).toBe(6);
  });
});
