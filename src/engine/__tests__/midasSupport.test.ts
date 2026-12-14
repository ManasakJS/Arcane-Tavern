import {describe,expect,it} from 'vitest';
import {computeNextAiAction} from '../ai';
import {resolveCombatDamage} from '../combat';
import {getCardDef} from '../cardRegistry';
import {applyDamage,placeMinionInSlot,resolveDeaths,startTurn} from '../effects';
import {midasCombatDamageBonus,midasRedeployDestinations} from '../midasSupport';
import {createMatch,dispatchAction,getBoardKeepChoiceCandidates} from '../reducer';
import {resolveCombatWear} from '../status';
import type {GameAction, GameState, PlayerId} from '../types';
import {canActivateAbility,canAttackCreature,canPlayCard} from '../validation';
import {projectStateForSeat,remapActionFromClient} from '../../../server/projection';

const id=(row:number)=>'dec13-midas-'+String(row).padStart(3,'0');
function fixture() {
  const s=createMatch({playerDeckId:'yellow_deck', aiDeckId:'red_deck', aiDifficulty:'normal',seed:7541}).state;
  Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',activePlayer:'player',turnNumber:4,timeOfDay:'DAY'});
  for(const p of Object.values(s.players)){p.manaPool.YELLOW=p.maxManaPool.YELLOW=40;p.hand=[];}
  return s;
}
function put(s:GameState,owner:PlayerId,pos:number,cardId:string) {
  return placeMinionInSlot(s,owner,getCardDef(cardId),owner+pos,pos);
}
function cast(s:GameState,row:number,opts:Pick<Extract<GameAction,{type:'PLAY_CARD'}>,'target'|'slotIndex'>={}) {
  const instanceId='play:'+row;
  s.players[s.activePlayer].hand.push({instanceId,cardId:id(row)});
  return dispatchAction(s,{type:'PLAY_CARD',playerId:s.activePlayer,instanceId,...opts});
}
const choose=(s:GameState,...instanceIds:string[])=>dispatchAction(s,{
  type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:s.pendingBoardKeepChoice!.playerId,instanceIds,
});
function act(s:GameState,p:PlayerId,row:number,instanceId:string,target?:Extract<GameAction,{type:'ACTIVATE_ABILITY'}>['target']){
  return dispatchAction(s,{type:'ACTIVATE_ABILITY',sourceKind:row===52?'FIELD':'MINION',playerId:p,instanceId,
    abilityId:id(row)+'-tap',target});
}

describe('Midas support effects',()=>{
  it('moves exactly two distinct friendly creatures while preserving their states and refusing occupied destinations',()=>{
    const s=fixture();
    const a=put(s,'player',0,'glo-yel-010');
    const b=put(s,'player',1,'glo-yel-017');
    const enemy=put(s,'ai',0,'glo-yel-001');
    a.health=1;a.armor=8;a.statuses.burn=2;a.tapped=true;
    b.statuses.bleeding=3;
    let result=cast(s,38);
    expect(result.state.pendingBoardKeepChoice?.outcome).toBe('MIDAS_REDEPLOY_PAIR');
    expect(()=>choose(result.state,a.instanceId,enemy.instanceId)).toThrow();
    expect(()=>choose(result.state,a.instanceId,a.instanceId)).toThrow();
    result=choose(result.state,a.instanceId,b.instanceId);
    expect(midasRedeployDestinations(result.state,'player')).toEqual([2,3,4,5,6]);
    expect(()=>choose(result.state,'midas-slot-1')).toThrow();
    const first=choose(result.state,'midas-slot-4');
    expect(first.state.players.player.board[4]).toMatchObject({instanceId:a.instanceId,health:1,armor:8,tapped:true,statuses:{burn:2}});
    const second=choose(first.state,'midas-slot-0');
    expect(second.state.players.player.board[0]).toMatchObject({instanceId:b.instanceId,statuses:{bleeding:3}});
    expect(second.state.pendingBoardKeepChoice).toBeUndefined();
    expect([...first.events,...second.events].filter(e=>e.type==='MINION_SUMMONED'||e.type==='BATTLECRY_TRIGGERED')).toHaveLength(0);
    expect(s.players.player.board[0]).toBe(a);
  });
  it('blocks the cast when no space and automatically takes a legal AI path around a locked center',()=>{
    let s=fixture();
    s.players.player.hand.push({instanceId:'blocked',cardId:id(38)});
    for(let i=0;i<7;i++)put(s,'player',i,'glo-yel-001');
    expect(canPlayCard(s,'player','blocked').valid).toBe(false);
    s=fixture();s.activePlayer='ai';
    for(let i=0;i<6;i++)put(s,'ai',i,'glo-yel-001');
    s.players.ai.centerLockedThroughTurn=s.turnNumber;
    s=cast(s,38).state;
    const client=projectStateForSeat(s,'ai');
    expect(client.pendingBoardKeepChoice?.playerId).toBe('player');
    const response=remapActionFromClient({type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',
      instanceIds:['ai3','ai1']},'ai');
    s=dispatchAction(s,response).state;
    expect(s.pendingBoardKeepChoice?.midasMoveIds).toEqual(['ai1','ai3']);
    for(let i=0;i<2;i++)s=dispatchAction(s,computeNextAiAction(s,'normal')!).state;
    expect(s.pendingBoardKeepChoice).toBeUndefined();
  });
  it('adds two combat damage, not ATK, only to creatures with both Wall and Reach, in either combat role',()=>{
    const s=fixture();
    const source=put(s,'player',0,id(39));
    const ally=put(s,'player',1,'glo-yel-017');ally.keywords.push('WALL');
    const reachOnly=put(s,'player',2,'glo-yel-017');
    const enemy=put(s,'ai',1,'glo-yel-017');enemy.keywords.push('WALL');
    expect(midasCombatDamageBonus(s,source)).toBe(2);
    expect(canAttackCreature(s,'player',source.instanceId).valid).toBe(false);
    expect(midasCombatDamageBonus(s,ally)).toBe(2);
    expect(midasCombatDamageBonus(s,reachOnly)).toBe(0);
    expect(midasCombatDamageBonus(s,enemy)).toBe(0);
    const run=(atk:PlayerId,def:PlayerId,attacker:string,blocker:string)=>{
      s.combat={attackingPlayer:atk,defendingPlayer:def,attackers:[attacker],blockers:{[attacker]:[blocker]},blockedSnapshot:{[attacker]:true},priorityPlayer:atk,tricksPassedBy:[]};
      const e:Parameters<typeof resolveCombatDamage>[1]=[];
      resolveCombatDamage(s,e);
      return e;
    };
    const atk=ally.attack;
    const attackRun=run('player','ai',ally.instanceId,enemy.instanceId);
    expect(attackRun).toContainEqual(expect.objectContaining({type:'COMBAT_STRIKE',attackerInstanceId:ally.instanceId,amount:atk+2}));
    expect(source.attack).toBe(8);
    const other=put(s,'ai',3,'glo-yel-017'); other.health=other.maxHealth=26;
    const blockRun=run('ai','player',other.instanceId,source.instanceId);
    expect(blockRun).toContainEqual(expect.objectContaining({type:'DAMAGE_DEALT',sourceInstanceId:source.instanceId,amount:10}));
  });
  it('summons 3 archers with exactly Reach and wear −0/−1, limited by actual empty slots',()=>{
    const s=fixture();
    for(let i=0;i<5;i++)put(s,'player',i,'glo-yel-001');
    const {state}=cast(s,40);
    const archers=state.players.player.board.filter(m=>m?.cardId===id(41));
    expect(archers).toHaveLength(2);
    const archer=archers[0]!;
    expect(archer).toMatchObject({attack:1,health:3,keywords:['REACH'],combatWear:{attackDelta:0,healthDelta:-1}});
    resolveCombatWear(state,archer,'BLOCK',[]);
    expect(archer).toMatchObject({attack:1,health:2});
    resolveCombatWear(state,archer,'ATTACK',[]);
    resolveCombatWear(state,archer,'BLOCK',[]);
    expect(archer.health).toBe(1);
  });
  it('Artificer permanently changes both stats and pays tap only once',()=>{
    const s=fixture();
    const smith=put(s,'player',0,id(42));smith.summoningSickness=false;
    const ally=put(s,'player',1,'glo-yel-017');
    const {state}=act(s,'player',42,smith.instanceId,{kind:'MINION',instanceId:ally.instanceId});
    expect(state.players.player.board[0]).toMatchObject({attack:5,health:5,maxHealth:5,tapped:true});
    expect(state.players.player.board[1]).toMatchObject({attack:ally.attack,maxHealth:ally.maxHealth+2});
    expect(()=>act(state,'player',42,smith.instanceId,{kind:'MINION',instanceId:ally.instanceId})).toThrow();
  });
  it('Commander ETB summons distinct named card IDs once, and the Camp adds exactly five new Squires under the deck',()=>{
    const s=fixture(), before=s.players.player.deck.map(c=>c.instanceId);
    const commander=cast(s,43,{slotIndex:0});
    expect(commander.events.filter(e=>e.type==='BATTLECRY_TRIGGERED')).toHaveLength(1);
    expect(commander.state.players.player.board.filter(Boolean).map(m=>m!.cardId)).toEqual([id(43),id(41),'glo-yel-017','glo-yel-011']);
    const camp=cast(commander.state,44).state.players.player.deck;
    expect(camp.slice(0,-5).map(c=>c.instanceId)).toEqual(before);
    expect(camp.slice(-5).map(c=>c.cardId)).toEqual(Array.from({length:5},()=> 'glo-yel-001'));
    expect(new Set(camp.map(c=>c.instanceId)).size).toBe(camp.length);
  });
  it('adds 3 damage per currently effective Reach from either side to the chosen target only',()=>{
    const s=fixture();
    put(s,'player',0,'glo-yel-017');
    put(s,'ai',0,'glo-yel-017');
    const target=put(s,'ai',1,id(39));
    const {state,events}=cast(s,45,{target:{kind:'MINION',instanceId:target.instanceId}});
    expect(state.players.ai.board[1]?.health).toBe(26-11);
    expect(state.players.ai.board[0]?.health).toBe(s.players.ai.board[0]?.health);
    expect(events.filter(e=>e.type==='DAMAGE_DEALT')).toHaveLength(1);
  });
  it('halves damage from effective Flying sources and shoots only distinct grounded-or-flying eligible targets',()=>{
    const s=fixture();
    const archer=put(s,'player',0,id(46));archer.summoningSickness=false;
    const flier=put(s,'ai',0,id(39));flier.keywords.push('FLYING');
    const grounded=put(s,'ai',1,id(39));
    for(let i=2;i<=5;i++)put(s,'ai',i,id(39)).keywords.push('FLYING');
    expect(applyDamage(s,'ai',flier.instanceId,flier.cardId,{kind:'MINION',instanceId:archer.instanceId},7,[])).toBe(3);
    expect(applyDamage(s,'ai',grounded.instanceId,grounded.cardId,{kind:'MINION',instanceId:archer.instanceId},3,[])).toBe(3);
    const {state,events}=act(s,'player',46,archer.instanceId);
    const shots=events.filter(e=>e.type==='DAMAGE_DEALT');
    expect(shots).toHaveLength(3);
    expect(new Set(shots.map(e=>e.target.kind==='MINION' ? e.target.instanceId : 'hero')).size).toBe(3);
    expect(shots.every(e=>e.amount===4&&e.target.kind==='MINION'&&e.target.instanceId!==grounded.instanceId)).toBe(true);
    expect(state.players.player.board[0]?.tapped).toBe(true);
  });
  it('raises only maximum Yellow and schedules the King’s additional temporary Yellow on the owner’s next turn',()=>{
    let s=fixture();
    s.players.player.manaPool.YELLOW=12;s.players.player.maxManaPool.YELLOW=16;
    s.players.player.manaPool.RED=9;s.players.player.maxManaPool.RED=9;
    s=cast(s,47).state;
    expect(s.players.player.manaPool.YELLOW).toBe(6);
    expect(s.players.player.maxManaPool.YELLOW).toBe(18);
    s.players.player.manaPool.YELLOW=12;
    s=cast(s,48).state;
    expect(s.players.player.manaPool.YELLOW).toBe(4);
    expect(s.players.player.maxManaPool.YELLOW).toBe(22);
    s.turnNumber=5;s.activePlayer='ai';startTurn(s,'ai',[]);
    expect(s.players.player.manaPool.YELLOW).toBe(4);
    s.turnNumber=6;s.activePlayer='player';startTurn(s,'player',[]);
    expect(s.players.player.manaPool.YELLOW).toBe(26);
    expect(s.players.player.maxManaPool.YELLOW).toBe(22);
    expect(s.players.player.manaPool.RED).toBe(9);
    s.turnNumber=8;startTurn(s,'player',[]);
    expect(s.players.player.manaPool.YELLOW).toBe(22);
  });
  it.each(['player','ai'] as const)('Village keeps targets on the caster’s battlefield (%s)',owner=>{
    let s=fixture();
    s.activePlayer=owner;
    const other=owner==='player'?'ai':'player';
    const mine=put(s,owner,0,id(50));const enemy=put(s,other,0,id(51));
    const expensive=put(s,owner,1,'glo-yel-001');
    s.players[owner].hand.push({instanceId:'in-hand',cardId:id(51)});
    s.players[owner].graveyard.push({instanceId:'in-grave',cardId:id(51)});
    s=cast(s,52).state;
    s.players[owner].maxManaPool.YELLOW=15;
    const field=s.players[owner].field!;
    expect(canActivateAbility(s,owner,'FIELD',field.instanceId,id(52)+'-tap').valid).toBe(false);
    const second=put(s,owner,2,id(51));
    s=act(s,owner,52,field.instanceId).state;
    expect(getBoardKeepChoiceCandidates(s,owner).map(m=>m.instanceId)).toEqual([mine.instanceId,second.instanceId]);
    for(const invalid of [enemy.instanceId,expensive.instanceId,'in-hand','in-grave',mine.instanceId]){
      expect(()=>choose(s,mine.instanceId,invalid)).toThrow();
    }
    const after=choose(s,mine.instanceId,second.instanceId);
    expect(after.events.filter(e=>e.type==='CREATURE_LEFT_BOARD'&&e.destination==='EXILE')).toHaveLength(2);
    expect(after.events.some(e=>e.type==='FINAL_TRIGGER_FIRED'||e.type==='RESOURCE_GAINED')).toBe(false);
    expect(after.state.players[owner].maxManaPool.YELLOW).toBe(16);
    expect(after.state.players[other].board[0]?.instanceId).toBe(enemy.instanceId);
    expect(after.state.players[owner].board[1]?.instanceId).toBe(expensive.instanceId);
    expect(canActivateAbility(after.state,owner,'FIELD',field.instanceId,id(52)+'-tap').valid).toBe(false);
  });
  it('registers Auxiliary Archer, Villager, and Farmer as collectible Common creatures',()=>{
    for(const row of [41,50,51])expect(getCardDef(id(row))).toMatchObject({collectible:true,rarity:'COMMON'});
  });
  it('Civilian summoning checks only our combined grave count and does not assign unprinted wear',()=>{
    const s=fixture();
    s.players.player.graveyard=[{instanceId:'grave1',cardId:id(50)},{instanceId:'grave2',cardId:id(51)}];
    s.players.ai.graveyard=[{instanceId:'grave3',cardId:id(50)},{instanceId:'grave4',cardId:id(51)},{instanceId:'grave5',cardId:id(51)}];
    const active=cast(s,53).state;
    const citizens=active.players.player.board.filter(Boolean);
    expect(citizens).toHaveLength(4);
    for (const minion of citizens) expect(minion).toMatchObject({attack:0,health:2,keywords:[]});
    expect(citizens.every(m=>m?.combatWear===undefined)).toBe(true);
    const dead=citizens[0]!;
    resolveDeaths(active,[],new Set([dead.instanceId]));
    expect(active.players.player.graveyard).toContainEqual(expect.objectContaining({instanceId:dead.instanceId,cardId:dead.cardId}));
    s.players.player.graveyard.push({instanceId:'grave6',cardId:id(50)});
    const fizzled=cast(s,53).state;
    expect(fizzled.players.player.board.filter(Boolean)).toHaveLength(0);
  });
});
