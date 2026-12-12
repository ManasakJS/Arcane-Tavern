import { findCardDef } from './cardRegistry';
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

function positionValue(state: GameState, side: PlayerId): number {
  const p = state.players[side];
  let value = p.hero.hp * (side==='ai'?1.35:2.35) + Math.min(24, p.hero.armor) * 1.15 + Math.min(0, p.hero.hp - 12) * 2.05;
  value += Math.min(8, p.hand.length) * 1.5 + Math.min(16, p.hero.maxHp - 40) * 0.24;
  for (const m of getBoardMinions(p)) {
    const stats = getEffectiveCreatureStats(state, m);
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
function retaliationRisk(state: GameState): number {
  const ai = state.players.ai;
  const enemy = state.players.player;
  const covers = getBoardMinions(ai)
    .filter(m => !m.tapped && !isFrozen(m.statuses) && !findCardDef(m.cardId)?.cannotBlock &&
      (m.cannotFightThroughTurn ?? -1) < state.turnNumber + 1)
    .map(m=>({id:m.instanceId,s:getEffectiveCreatureStats(state,m)}))
    .sort((a,b)=>Number(a.s.keywords.includes('REACH')||a.s.keywords.includes('FLYING'))-
      Number(b.s.keywords.includes('REACH')||b.s.keywords.includes('FLYING')));
  const used = new Set<string>();
  const threats = getBoardMinions(enemy)
    .filter(m => !isFrozen(m.statuses) && (m.cannotFightThroughTurn ?? -1) < state.turnNumber + 1)
    .map(m => getEffectiveCreatureStats(state,m))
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

function forecastScore(state: GameState, counterattack: boolean): number {
  if (state.winner === 'AI_WIN') return 100000;
  if (state.winner === 'PLAYER_WIN') return -100000;
  if (state.winner === 'DRAW') return 0;
  return positionValue(state,'ai') - positionValue(state,'player') -
    (counterattack ? retaliationRisk(state) : 0);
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

function alternatives(state: GameState, base: Blocks, side: PlayerId, limit: number): Blocks[] {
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
  // Free attacks need no expensive forecast if even all public retaliation is safe.
  if(opposing.every(m=>m.tapped||isFrozen(m.statuses))) {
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
  const budget=difficulty==='hard'?(crowded?4:7):(crowded?3:4);
  const add=(ids:string[])=>{
    const key=[...ids].sort().join('|');
    if(sets.length<budget&&!seen.has(key)){sets.push(ids);seen.add(key);}
  };
  const all=attacking.map(m=>m.instanceId);
  add(base); add(all); add([]);
  const holds=[...attacking].sort((a,b)=>Number(get(a).keywords.includes('FLYING'))-Number(get(b).keywords.includes('FLYING')) || get(b).health-get(a).health);
  for(const m of holds.slice(0,difficulty==='hard'?2:1))add(all.filter(id=>id!==m.instanceId));
  if(difficulty==='hard'){
    const threats=[...attacking].sort((a,b)=>threatRank(b)-threatRank(a));
    add(threats.slice(0,Math.ceil(threats.length/2)).map(m=>m.instanceId));
    add(threats.slice(0,1).map(m=>m.instanceId));
    add(all.filter(id=>!holds.slice(0,2).some(m=>m.instanceId===id)));
    add(attacking.filter(m=>get(m).keywords.includes('VIGILANCE')).map(m=>m.instanceId));
  }

  const finalists:{ids:string[];score:number;battle:GameState;greedy?:Blocks}[]=[];
  for(const ids of sets){
    try {
      const battle=handleConfirmAttackers(start,{type:'CONFIRM_ATTACKERS',playerId:'ai',attackerInstanceIds:ids}).state;
      if(battle.turnStep==='DECLARE_BLOCKERS'&&battle.combat&&!battle.pendingBoardKeepChoice&&!battle.pendingDrawHandChoice){
        const greedy=defend(battle,difficulty==='hard'&&!crowded?'hard':'normal','player');
        const score=forecastScore(simulateBlocks(battle,greedy),true);
        finalists.push({ids,score,battle,greedy});
      } else {
        finalists.push({ids,score:forecastScore(battle,true),battle});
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
      try { line.score=Math.min(line.score,forecastScore(simulateBlocks(line.battle,reply),true)); }
      catch { /* The baseline legal reply still stands. */ }
    }
  }
  return finalists.slice(0,2).sort((a,b)=>b.score-a.score)[0]?.ids ?? base;
}


// One bounded, public-position comparison for Hard when heuristic scores
// disagree little. Own hand is known; unknown future draws use placeholders.
export function pickHardVisiblePlay(
  state: GameState,
  ranked: readonly {action:GameAction;score:number}[],
): GameAction {
  if(ranked.length<2)return ranked[0].action;
  const masked=publicCombatView(state);
  masked.players.ai.hand=state.players.ai.hand;
  const before=forecastScore(masked,true);
  const candidates=ranked.slice(0,3);
  let best=ranked[0].action,bestScore=-Infinity;
  for(const {action,score} of candidates){
    try {
      const after=dispatchAction(masked,action).state;
      if(after.winner==='AI_WIN')return action;
      const pending=Boolean(after.pendingDrawHandChoice||after.pendingBoardKeepChoice);
      const position=forecastScore(after,true);
      let followupBonus=0;
      if (!pending && !after.winner && after.activePlayer === 'ai' &&
          after.turnStep === state.turnStep && after.turnNumber === state.turnNumber) {
        // Recheck the other known actions in their new state. Reducer rules
        // reject spent mana, removed targets, and changed priorities.
        for (const next of candidates) {
          if (next.action===action) continue;
          try {
            const followup=dispatchAction(after,next.action);
            if (!followup.events.length || followup.state.pendingBoardKeepChoice ||
                followup.state.pendingDrawHandChoice) continue;
            followupBonus=Math.max(followupBonus,
              Math.min(12,(forecastScore(followup.state,true)-position)*0.42));
          } catch { /* This line may no longer be legal after the first action. */ }
        }
      }
      const delta=position-before;
      const grade=(pending?score*0.8:score*0.56+Math.max(-70,Math.min(32,delta))+followupBonus);
      if(grade>bestScore){best=action;bestScore=grade;}
    }catch{ /* Keep comparing legal lines if a simulated card opens an unusual choice. */ }
  }
  return best;
}
