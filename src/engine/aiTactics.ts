import { canAffordManaCost, getMinimumX, withInstanceManaCost } from './mana';
import { estimateOpponentReplyPressure, type OpponentReplyPressure } from './botOpponentReads';
import { limitReplayFeature, replayScoreAdjustment, type BotReplayCandidate, type BotReplayProfile } from './botReplayProfile';
import { findCardDefView as findCardDef } from './cardRegistry';
import { handleConfirmAttackers, handleConfirmBlockers, handleEnterCombat, resolveCombatDamage } from './combat';
import { dispatchAction } from './reducer';
import { getBoardMinions, getEffectiveCreatureStats } from './positioning';
import { isFrozen, type AiDifficulty, type CardInstance, type GameAction, type GameState, type MinionInstance, type PlayerId } from './types';
import { canAttackCreature, canBlockAttacker, getOpponentId } from './validation';

type Blocks = Record<string, string[]>;
type BlockPolicy = (state: GameState, difficulty: AiDifficulty, side: PlayerId) => Blocks;
type AttackPolicy = (state: GameState, difficulty: AiDifficulty) => string[];

// A known non-Instant stands in for every unrevealed card. Keep zone counts
// (fatigue and hand size still matter), but never inspect their identities/order.
function hiddenSlots(length: number, zone: string): CardInstance[] {
  return Array.from({ length }, (_, i) => ({ cardId: 'squire_token', instanceId: 'forecast-' + zone + '-' + i }));
}

function publicCombatView(state: GameState): GameState {
  const mask = (side: PlayerId) => {
    const player = state.players[side];
    return {
      ...player,
      deck: hiddenSlots(player.deck.length, side + '-deck'),
      hand: hiddenSlots(player.hand.length, side + '-hand'),
    };
  };
  return {
    ...state,
    rngState: Math.imul(state.turnNumber + 1, 0x45d9f3b) >>> 0,
    players: { ai: mask('ai'), player: mask('player') },
  };
}

function readForecastBoard(state:GameState) {
  const boards={ai:getBoardMinions(state.players.ai),player:getBoardMinions(state.players.player)};
  const effective=new Map<MinionInstance,ReturnType<typeof getEffectiveCreatureStats>>();
  return {boards,stats(m:MinionInstance){
    const prior=effective.get(m);
    if(prior)return prior;
    const value=getEffectiveCreatureStats(state,m);effective.set(m,value);
    return value;
  }};
}
type ForecastBoard=ReturnType<typeof readForecastBoard>;

function positionValue(state: GameState, side: PlayerId, board:ForecastBoard): number {
  const p = state.players[side];
  let value = p.hero.hp * (side==='ai'?1.35:2.35) + Math.min(24, p.hero.armor) * 1.15 + Math.min(0, p.hero.hp - 12) * 2.05;
  value += Math.min(8, p.hand.length) * 1.5 + Math.min(16, p.hero.maxHp - 40) * 0.24;
  for (const m of board.boards[side]) {
    const stats = board.stats(m);
    value += 2.6 + Math.max(0, stats.attack) * 1.6 + Math.max(0, stats.health) * 0.67 +
      stats.armor * 0.5 - (m.tapped ? 0.35 : 0) - (isFrozen(m.statuses) ? 1.5 : 0);
    if (stats.keywords.includes('FLYING')) value += 1.4;
    if (stats.keywords.includes('DEATHTOUCH') || stats.keywords.includes('FIRST_STRIKE')) value += 1.1;
    if (findCardDef(m.cardId)?.activatedAbility) value += 1.4;
    value -= m.statuses.bleeding * 0.42 + m.statuses.burn * 0.5 + m.statuses.poison * 0.38;
  }
  return value;
}

/** Public-only next-turn threat estimate: enemy untaps; creatures we tapped cannot block yet. */
function retaliationRisk(state: GameState,board=readForecastBoard(state)): number {
  const ai = state.players.ai;
  const covers = board.boards.ai
    .filter(m => !m.tapped && !isFrozen(m.statuses) && !findCardDef(m.cardId)?.cannotBlock &&
      (m.cannotFightThroughTurn ?? -1) < state.turnNumber + 1)
    .map(m=>({id:m.instanceId,s:board.stats(m)}))
    .sort((a,b)=>Number(a.s.keywords.includes('REACH')||a.s.keywords.includes('FLYING'))-
      Number(b.s.keywords.includes('REACH')||b.s.keywords.includes('FLYING')));
  const used = new Set<string>();
  const threats = board.boards.player
    .filter(m => !isFrozen(m.statuses) && (m.cannotFightThroughTurn ?? -1) < state.turnNumber + 1)
    .map(m => board.stats(m))
    .filter(t=>!t.keywords.includes('WALL')&&t.attack>0)
    .map(t=>({t,legal:t.keywords.includes('FLYING')?
      covers.filter(b=>b.s.keywords.includes('FLYING')||b.s.keywords.includes('REACH')):covers}))
    .sort((a,b) => a.legal.length - b.legal.length || b.t.attack - a.t.attack);
  let incoming = 0;
  for (const {t,legal} of threats) {
    const cover = legal.find(m => !used.has(m.id));
    if (!cover) { incoming += t.attack; continue; }
    used.add(cover.id);
    if (t.keywords.includes('TRAMPLE')) incoming += Math.max(0,t.attack-cover.s.health-cover.s.armor);
  }
  const hpAfter = ai.hero.hp - Math.max(0,incoming-ai.hero.armor);
  const risk = Math.max(0,incoming-ai.hero.armor) * 1.1;
  return hpAfter <= 0 ? 60 + risk : hpAfter <= 5 ? risk + (6-hpAfter)*2 : risk;
}

/** Public preflight: could the next turn seriously hurt even before estimating
 * blocks? Rescue turns use the detailed plan; quiet turns keep the fast scorer.
 */
export function shouldDeepenCounterattack(state: GameState): boolean {
  const own=state.players.ai, enemy=state.players.player;
  const nextTurn=state.turnNumber+1;
  if ([own,enemy].some(p=>p.pendingMeteors?.some(m=>m.dueTurn<=nextTurn))) return true;
  if (own.hero.hp<=10 && (enemy.field || own.field || enemy.phasedOut.length>0)) return true;
  if (own.hero.hp<=4 && (own.hero.statuses.poison>0 || own.hero.statuses.burn>0)) return true;
  let piercing=0, regular=0;
  for (const enemyUnit of getBoardMinions(enemy)) {
    if (enemyUnit.statuses.innateFreeze || (enemyUnit.cannotFightThroughTurn??-1)>=nextTurn) continue;
    const stats=getEffectiveCreatureStats(state,enemyUnit);
    if (stats.attack<=0 || stats.keywords.includes('WALL')) continue;
    const hit=stats.attack+own.hero.statuses.laceration;
    if (stats.keywords.includes('ARMOR_PIERCE')) piercing+=hit;
    else regular+=hit;
  }
  // No need to simulate cleanup and assignments on safe, low-pressure turns.
  const upper=piercing+Math.max(0,regular-own.hero.armor);
  return upper>0 && upper>=Math.max(1,own.hero.hp-4);
}

/** Estimate next-turn HP damage from the public board, after real cleanup/untap.
 * We model at most one defender per attacker; this deliberately does not assume an
 * opponent spell, hidden draw, or that a multi-block always wins a trade.
 */
export function projectHardCounterattack(state: GameState): number {
  if (state.activePlayer !== 'ai' || !['MAIN_1', 'MAIN_2'].includes(state.turnStep) ||
      state.pendingDrawHandChoice || state.pendingBoardKeepChoice) return 0;
  if (!getBoardMinions(state.players.player).length &&
      !state.players.player.phasedOut.length && !state.players.player.field &&
      !state.players.ai.field && !state.players.player.pendingMeteors?.length) return 0;

  const next = dispatchAction(publicCombatView(state), {type:'END_TURN', playerId:'ai'}).state;
  const hero = next.players.ai.hero;
  if (next.winner === 'PLAYER_WIN') return Math.max(1, state.players.ai.hero.hp);
  if (next.winner || next.pendingBoardKeepChoice || next.pendingDrawHandChoice) return 0;
  const position: GameState = {...next,turnStep:'MAIN_1'};
  const blockers = getBoardMinions(next.players.ai)
    .filter(m => !m.tapped && !isFrozen(m.statuses) && !findCardDef(m.cardId)?.cannotBlock)
    .map(m => ({m,s:getEffectiveCreatureStats(position,m)}));
  const threats = getBoardMinions(next.players.player)
    .filter(m => canAttackCreature(position,'player',m.instanceId).valid)
    .map(m => ({m,s:getEffectiveCreatureStats(position,m)}))
    .filter(({s}) => s.attack > 0);
  const lines = threats.map(({m,s})=>{
    const pierces=s.keywords.includes('ARMOR_PIERCE');
    return {attack:s.attack,pierces,covers:blockers.map(({m:blocker,s:defender})=>{
      if (!canBlockAttacker(blocker,m,position)) return null;
      if (!s.keywords.includes('TRAMPLE')) return 0;
      const armor=pierces?0:defender.armor;
      const hp=s.keywords.includes('DEATHTOUCH')?1:defender.health;
      const vulnerability=blocker.statuses.vulnerable>0||blocker.statuses.innateVulnerable?2:1;
      const takes=Math.max(1,Math.ceil((hp+armor)/vulnerability)-blocker.statuses.laceration);
      return Math.max(0,s.attack-takes);
    })};
  });
  const cache = new Map<string,number>();
  function minimumDamage(i:number,used:number,armor:number):number {
    const line=lines[i];
    if (!line) return 0;
    const key=i+':'+used+':'+armor;
    const prior=cache.get(key);
    if (prior!==undefined) return prior;
    const score=(raw:number, mask:number)=>{
      const hit=raw>0?raw+hero.statuses.laceration:0;
      return (line.pierces?hit:Math.max(0,hit-armor)) +
        minimumDamage(i+1,mask,line.pierces?armor:Math.max(0,armor-hit));
    };
    let best=score(line.attack,used);
    for (let j=0;j<line.covers.length && best>0;j++) {
      const raw=line.covers[j], bit=1<<j;
      if (raw!==null && !(used&bit))best=Math.min(best,score(raw,used|bit));
    }
    cache.set(key,best);
    return best;
  }
  const startDamage=state.players.ai.hero.hp-hero.hp;
  return Math.max(0,startDamage + minimumDamage(0,0,Math.min(hero.armor,lines.reduce((sum,l)=>sum+l.attack+hero.statuses.laceration,0))));
}

function hardRetaliationRisk(state:GameState):number {
  if (!['MAIN_1','MAIN_2'].includes(state.turnStep) || state.pendingDrawHandChoice || state.pendingBoardKeepChoice) {
    return retaliationRisk(state);
  }
  const incoming=projectHardCounterattack(state);
  const hpAfter=state.players.ai.hero.hp-incoming;
  return hpAfter<=0?90+incoming*1.4:incoming*1.4+Math.max(0,7-hpAfter)*2;
}

export function forecastScore(state: GameState, counterattack: boolean | 'hard'): number {
  if (state.winner === 'AI_WIN') return 100000;
  if (state.winner === 'PLAYER_WIN') return -100000;
  if (state.winner === 'DRAW') return 0;
  const board=readForecastBoard(state);
  return positionValue(state,'ai',board) - positionValue(state,'player',board) -
    (counterattack === 'hard' ? hardRetaliationRisk(state) : counterattack ? retaliationRisk(state,board) : 0);
}

function simulateBlocks(projected: GameState, blocks: Blocks): GameState {
  if (projected.turnStep !== 'DECLARE_BLOCKERS' || !projected.combat || projected.pendingBoardKeepChoice ||
    projected.pendingDrawHandChoice || projected.phase !== 'PLAYING') return projected;
  const result = handleConfirmBlockers(projected,{
    type:'CONFIRM_BLOCKERS',playerId:projected.combat.defendingPlayer,assignments:blocks,
  });
  if (result.state.turnStep === 'COMBAT_TRICKS' && !result.state.pendingBoardKeepChoice &&
    !result.state.pendingDrawHandChoice) {
    resolveCombatDamage(result.state,result.events);
  }
  return result.state;
}

export function alternatives(state: GameState, base: Blocks, side: PlayerId, limit: number): Blocks[] {
  const attackerSide = getOpponentId(side);
  const ordered = state.combat?.attackers ?? [];
  const assailants = getBoardMinions(state.players[attackerSide]).filter(m => ordered.includes(m.instanceId))
    .sort((a,b)=>getEffectiveCreatureStats(state,b).attack-getEffectiveCreatureStats(state,a).attack);
  const blockers = getBoardMinions(state.players[side]);
  const list: Blocks[] = [base], seen=new Set<string>();
  const add=(x:Blocks)=> {
    if(list.length>=limit) return;
    const key=ordered.map(id=>(x[id]??[]).join(',')).join('|');
    if (!seen.has(key)) { seen.add(key); list.push(x); }
  };
  seen.add(ordered.map(id=>(base[id]??[]).join(',')).join('|'));
  add({});
  if(limit>=8){
    // Try a combined block
    // when no individual defender can trade with the attacker.
    for(const a of assailants){
      const stats=getEffectiveCreatureStats(state,a);
      const legal=blockers.filter(b=>canBlockAttacker(b,a,state));
      const power=(m:MinionInstance)=>getEffectiveCreatureStats(state,m).attack;
      legal.sort((x,y)=>power(y)-power(x));
      if(legal.length<2||power(legal[0])>=stats.health+stats.armor||
        power(legal[0])+power(legal[1])<stats.health+stats.armor)continue;
      const pair=legal.slice(0,2).map(m=>m.instanceId);
      const rest=Object.fromEntries(Object.entries(base).map(([id,ids])=>[id,ids.filter(b=>!pair.includes(b))]));
      add({...rest,[a.instanceId]:pair});
      break;
    }
  }
  // Reassigning one defender can uncover several greedy mistakes, especially
  // when two threats can share only one Reach blocker or a lethal chump.
  for (const a of assailants) {
    for (const b of blockers) {
      if(!canBlockAttacker(b,a,state))continue;
      const changed=Object.fromEntries(Object.entries(base)
        .map(([id,ids])=>[id,ids.filter(i=>i!==b.instanceId)]));
      const prior=changed[a.instanceId]??[];
      if (limit>8 && prior.length>0 && prior.length<3) {
        add({...changed,[a.instanceId]:[...prior,b.instanceId]});
      }
      add({...changed,[a.instanceId]:[b.instanceId]});
      if(list.length>=limit)return list;
    }
  }
  return list;
}

export function planBotBlocks(state: GameState,difficulty: AiDifficulty, baseline: BlockPolicy): Blocks {
  const base=baseline(state,difficulty,'ai');
  if (!state.combat?.attackers.length || !getBoardMinions(state.players.ai).length) return base;
  const projected=publicCombatView(state);
  let best=base,bestValue=-Infinity;
  for (const x of alternatives(projected,base,'ai',difficulty==='hard'?8:4)) {
    try {
      const result=simulateBlocks(projected,x);
      const score=forecastScore(result,false);
      if(score>bestValue) {best=x;bestValue=score;}
    } catch { /* A rejected forecast must never prevent a real, legal action. */ }
  }
  return best;
}

export function planBotAttack(state: GameState,difficulty: AiDifficulty, fallback: AttackPolicy, defend: BlockPolicy): string[] {
  const base=fallback(state,difficulty);
  const opposing=getBoardMinions(state.players.player);
  if (!opposing.length) return base;
  const ready=getBoardMinions(state.players.ai).filter(m=>canAttackCreature(state,'ai',m.instanceId).valid);
  if (!ready.length) return base;
  const stats=new Map(ready.map(m=>[m.instanceId,getEffectiveCreatureStats(state,m)]));
  const get=(m:MinionInstance)=>stats.get(m.instanceId)!;
  const attacking=ready.filter(m=>get(m).attack>0);
  if (!attacking.length) return base;
  const deep=difficulty==='hard' && shouldDeepenCounterattack(state);
  // Free attacks need no expensive forecast if even all public retaliation is safe.
  if(!deep && opposing.every(m=>m.tapped||isFrozen(m.statuses))) {
    const hp=state.players.ai.hero.hp+state.players.ai.hero.armor;
    const maxCounter=opposing.reduce((sum,m)=>sum+Math.max(0,getEffectiveCreatureStats(state,m).attack),0);
    if(hp-maxCounter>7) return base;
  }
  const threatRank=(m:MinionInstance)=>get(m).attack*2 +
    (get(m).keywords.includes('VIGILANCE')?5:0)+(get(m).keywords.includes('FLYING')?3:0);
  const projected=publicCombatView(state);
  const start=projected.turnStep==='MAIN_1'
    ? handleEnterCombat(projected,{type:'ENTER_COMBAT',playerId:'ai'}).state : projected;
  const sets:string[][]=[], seen=new Set<string>();
  const crowded=opposing.length+ready.length>=8;
  const budget=deep?(crowded?6:8):difficulty==='hard'?(crowded?4:7):(crowded?3:4);
  const add=(ids:string[])=>{
    const key=[...ids].sort().join('|');
    if(sets.length<budget&&!seen.has(key)){sets.push(ids);seen.add(key);}
  };
  const all=attacking.map(m=>m.instanceId);
  add(base); add(all); add([]);
  if(difficulty==='hard'){
    // Compare taking free damage while leaving the rest of the board up.
    const free=attacking.filter(m=>!opposing.some(b=>canBlockAttacker(b,m,state)));
    if(free.length)add(free.map(m=>m.instanceId));
  }
  const flyingCounter=deep && opposing.some(m=>getEffectiveCreatureStats(state,m).keywords.includes('FLYING'));
  const guardRank=(m:MinionInstance)=>get(m).health+get(m).armor
    + (flyingCounter && (get(m).keywords.includes('REACH') || get(m).keywords.includes('FLYING'))?9:0)
    - (get(m).keywords.includes('VIGILANCE')?10:0);
  const holds=[...attacking].sort((a,b)=>deep?guardRank(b)-guardRank(a):
    Number(get(a).keywords.includes('FLYING'))-Number(get(b).keywords.includes('FLYING')) || get(b).health-get(a).health);
  const riskMode=deep?'hard':true;
  for(const m of holds.slice(0,difficulty==='hard'?2:1))add(all.filter(id=>id!==m.instanceId));
  if(difficulty==='hard'){
    if(deep)add(all.filter(id=>!holds.slice(0,2).some(m=>m.instanceId===id)));
    const threats=[...attacking].sort((a,b)=>threatRank(b)-threatRank(a));
    add(threats.slice(0,Math.ceil(threats.length/2)).map(m=>m.instanceId));
    add(threats.slice(0,1).map(m=>m.instanceId));
    if(!deep)add(all.filter(id=>!holds.slice(0,2).some(m=>m.instanceId===id)));
    add(attacking.filter(m=>get(m).keywords.includes('VIGILANCE')).map(m=>m.instanceId));
  }

  const finalists:{ids:string[];score:number;battle:GameState;greedy?:Blocks}[]=[];
  for(const ids of sets){
    try {
      const battle=handleConfirmAttackers(start,{type:'CONFIRM_ATTACKERS',playerId:'ai',attackerInstanceIds:ids}).state;
      if(battle.turnStep==='DECLARE_BLOCKERS'&&battle.combat&&!battle.pendingBoardKeepChoice&&!battle.pendingDrawHandChoice){
        const greedy=defend(battle,difficulty==='hard'&&!crowded?'hard':'normal','player');
        const score=forecastScore(simulateBlocks(battle,greedy),riskMode);
        finalists.push({ids,score,battle,greedy});
      } else {
        finalists.push({ids,score:forecastScore(battle,riskMode),battle});
      }
    } catch { /* Retain the best legal line if an exotic trigger cannot be forecast. */ }
  }
  finalists.sort((a,b)=>b.score-a.score);
  if(difficulty==='normal') return finalists[0]?.ids ?? base;
  // Only the two strongest attack groups merit extra counterplay simulation.
  // Do not multiply every candidate by every possible legal blocking line.
  for (const line of finalists.slice(0,2)) {
    if (!line.greedy) continue;
    for(const reply of alternatives(line.battle,line.greedy,'player',crowded?2:3).slice(1)){
      try { line.score=Math.min(line.score,forecastScore(simulateBlocks(line.battle,reply),riskMode)); }
      catch { /* The baseline legal reply still stands. */ }
    }
  }
  const compared=finalists.slice(0,2);
  // A good-looking attack can fail after checking more blocking replies. In a
  // dangerous position, keep the verified no-attack line eligible as fallback.
  const hold=deep?finalists.find(line=>line.ids.length===0):undefined;
  if(hold&&!compared.includes(hold))compared.push(hold);
  return compared.sort((a,b)=>b.score-a.score)[0]?.ids ?? base;
}


/** Solve cheap, deterministic spell finishes without inventing a hidden draw
 * or spending the same mana twice. Once a choice appears, normal AI resumes.
 */
export function proveSpellFinish(state:GameState,moves:(state:GameState)=>readonly GameAction[]):GameAction|undefined {
  const opponent=state.players.player.hero;
  if (state.activePlayer!=='ai'||(state.turnStep!=='MAIN_1'&&state.turnStep!=='MAIN_2')||
      opponent.hp+opponent.armor>15||state.pendingDrawHandChoice||state.pendingBoardKeepChoice) return;
  const masked=publicCombatView(state);
  masked.players.ai.hand=state.players.ai.hand;
  const next=(view:GameState,action:GameAction)=>{
    try{return dispatchAction(view,action).state;}catch{return undefined;}
  };
  const projected=moves(masked).slice(0,5).flatMap(action=>{
    const after=next(masked,action);
    return after&&after!==masked?[{action,after}]:[];
  });
  for(const line of projected)if(line.after.winner==='AI_WIN')return line.action;
  for(const {action,after} of projected){
    if(after.phase!=='PLAYING'||after.activePlayer!=='ai'||after.turnStep!==state.turnStep||
        after.pendingDrawHandChoice||after.pendingBoardKeepChoice||
        (after.players.player.hero.hp>=opponent.hp&&after.players.player.hero.armor>=opponent.armor))continue;
    for(const finishing of moves(after).slice(0,5)){
      if(next(after,finishing)?.winner==='AI_WIN')return action;
    }
  }
}

export type RankedTurnAction = {action:GameAction;score:number};
export type ReplayCandidateInspection = {action:GameAction;features:BotReplayCandidate};
type TurnOptions = (state:GameState)=>readonly RankedTurnAction[];

function advanceTurnPlan(
  state:GameState, action:GameAction, attack:AttackPolicy, defend:BlockPolicy,
):GameState {
  let next=dispatchAction(state,action).state;
  if (next.turnStep==='DECLARE_ATTACKERS' && next.activePlayer==='ai') {
    const ids=attack(next,'normal');
    next=handleConfirmAttackers(next,{type:'CONFIRM_ATTACKERS',playerId:'ai',attackerInstanceIds:ids}).state;
  }
  if (next.turnStep==='DECLARE_BLOCKERS' && next.combat?.defendingPlayer==='player') {
    const blocks=defend(next,'normal','player');
    next=simulateBlocks(next,blocks);
  }
  return next;
}

/** Export only normalized comparisons of our legal options. Raw game snapshots,
 * card names, hands, account identifiers and turn IDs are not part of this row.
 */
function replayFeatures(before:GameState, after:GameState, baselineScore:number):BotReplayCandidate {
  const own=after.players.ai, enemy=after.players.player;
  const value=(s:GameState,id:PlayerId)=>getBoardMinions(s.players[id]).reduce((sum,m)=>{
    const body=getEffectiveCreatureStats(s,m);
    return sum+1+body.attack*0.6+body.health*0.4+body.armor*0.25;
  },0);
  const mana=Object.values(own.manaPool).reduce((sum,n)=>sum+n,0);
  return {
    damage:limitReplayFeature((before.players.player.hero.hp-enemy.hero.hp)/10),
    board:limitReplayFeature((value(after,'ai')-value(before,'ai')+value(before,'player')-value(after,'player'))/15),
    manaReserve:limitReplayFeature(mana/6),
    safety:limitReplayFeature((own.hero.hp-before.players.ai.hero.hp+
      (own.hero.armor-before.players.ai.hero.armor)*0.5+
      retaliationRisk(before)-retaliationRisk(after))/15),
    baselineScore,
  };
}

function publicReplyAdjustment(before:GameState,after:GameState,read:OpponentReplyPressure):number {
  if(after.winner)return 0;
  const owned=new Set(getBoardMinions(before.players.ai).map(m=>m.instanceId));
  const deployed=getBoardMinions(after.players.ai).filter(m=>!owned.has(m.instanceId));
  if(!deployed.length)return 0;
  const exposure=Math.min(8,Math.max(...deployed.map(m=>{
    const s=getEffectiveCreatureStats(after,m);
    const premium=(findCardDef(m.cardId)?.activatedAbility?2:0)+s.attack*0.6+s.health*0.2;
    return Math.max(0,premium-s.armor*0.5);
  })));
  const concentration=deployed.length>1?0.65:1;
  const legalResponse=after.players.ai.hand.some(c=>{
    if(c.instanceId.startsWith('forecast-'))return false;
    const card=findCardDef(c.cardId);
    if(card?.type!=='INSTANT')return false;
    const {manaCost}=withInstanceManaCost(card,c,after,'ai');
    return canAffordManaCost(after.players.ai.manaPool,manaCost,getMinimumX(manaCost));
  });
  let adjustment=0;
  for(const {kind,weight} of read.scenarios) {
    if(kind==='RESERVE_INTERACTION') adjustment-=weight*exposure*concentration*(legalResponse?0.65:1);
    if(kind==='SPEND_ON_THREAT' && legalResponse) adjustment+=weight*1.5;
  }
  return adjustment;
}

/** Bounded plans include both main phases and combat when reachable. Never use
 * identities of hidden cards, even when a simulated draw moves into our hand.
 */
export function planVisibleTurn(
  state:GameState, first:readonly RankedTurnAction[], difficulty:AiDifficulty,
  options:TurnOptions, attack:AttackPolicy, defend:BlockPolicy,
  profile?:BotReplayProfile, inspect?:(candidate:ReplayCandidateInspection)=>void,
):GameAction {
  const masked=publicCombatView(state);
  masked.players.ai.hand=state.players.ai.hand;
  const before=forecastScore(masked,true);
  const budget=difficulty==='hard'?4:3;
  const read=difficulty==='hard'?estimateOpponentReplyPressure(masked,'ai'):undefined;
  const emergency=difficulty==='hard' && shouldDeepenCounterattack(state);
  const candidates=first.slice(0,difficulty==='hard'?(emergency?4:3):2);
  let best=candidates[0].action,bestGrade=-Infinity,bestSafety=-1;
  for(const {action,score} of candidates){
    try{
      let position=advanceTurnPlan(masked,action,attack,defend);
      if(position===masked)continue;
      let immediate=forecastScore(position,true);
      const delta=immediate-before;
      let followup=0;
      for(let step=1;step<budget;step++){
        if(position.winner || position.activePlayer!=='ai'|| position.turnNumber!==state.turnNumber||
            position.pendingDrawHandChoice || position.pendingBoardKeepChoice) break;
        const [choice]=options(position);
        if(!choice)break;
        if(choice.action.type==='PLAY_CARD'&&choice.action.instanceId.startsWith('forecast-'))break;
        // End turn is the horizon: do not assume an unknown draw, or let an
        // opponent action sneak into a plan whose only job is to rank this turn.
        if(choice.action.type==='END_TURN')break;
        let after:GameState;
        try { after=advanceTurnPlan(position,choice.action,attack,defend); }
        catch { break; }
        if(after===position)break;
        const next=forecastScore(after,true);
        followup+=(next-immediate)*(step===1?0.64:0.4);
        immediate=next;
        position=after;
      }
      if(position.winner==='AI_WIN' && !inspect) return action;
      if(position.winner==='PLAYER_WIN') continue;
      // Only use a hard survival veto in a public crisis. The ordinary
      // multi-ply policy remains the tie-breaker among nonlethal positions.
      const safetyBase=action.type==='END_TURN'?masked:position;
      const safe=emergency && safetyBase.activePlayer==='ai' &&
        (safetyBase.turnStep==='MAIN_1'||safetyBase.turnStep==='MAIN_2') &&
        !safetyBase.pendingBoardKeepChoice&&!safetyBase.pendingDrawHandChoice
          ? Number(projectHardCounterattack(safetyBase)<safetyBase.players.ai.hero.hp) : 1;
      const baseline=position.winner==='AI_WIN'?160:
        score*0.68+Math.max(-60,Math.min(28,delta))+Math.max(-24,Math.min(18,followup))+(read?publicReplyAdjustment(masked,position,read):0);
      const featureRow=profile||inspect?replayFeatures(masked,position,baseline):undefined;
      if(inspect&&featureRow)inspect({action,features:featureRow});
      const grade=baseline+(featureRow?replayScoreAdjustment(profile,featureRow):0);
      if(safe>bestSafety||(safe===bestSafety&&grade>bestGrade)){best=action;bestGrade=grade;bestSafety=safe;}
    }catch{ /* Trust the immediate legal ranking when a forecast cannot complete. */ }
  }
  return best;
}
