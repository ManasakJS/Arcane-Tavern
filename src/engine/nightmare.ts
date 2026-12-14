import {findCardDefView as findCard} from './cardRegistry';
import {getBoardMinions,getEffectiveCreatureStats} from './positioning';
import {canAttackCreature,getValidTargetsForCard} from './validation';
import {dispatchAction} from './reducer';
import {forecastScore,alternatives} from './aiTactics';
import {getPresetBotPlan} from './botPresetPlans';
import {getTurnManaGain,canAffordManaCost,getMinimumX,withInstanceManaCost} from './mana';
import type {CardDefinition,GameAction,GameState,PlayerId} from './types';
import {mirror,unmirror} from './botPerspective';

type Policy=(view:GameState)=>GameAction|null;
type Choices=(view:GameState)=>GameAction[];
const priority=(s:GameState)=>s.pendingBoardKeepChoice?.playerId??s.pendingDrawHandChoice?.playerId??
  (s.turnStep==='DECLARE_BLOCKERS'?s.combat?.defendingPlayer:s.turnStep==='COMBAT_TRICKS'?s.combat?.priorityPlayer:s.activePlayer);

function isSweep(c:CardDefinition){
  return c.effects.some(e=>e.type==='AOE_ENEMY_MINIONS'||e.type==='AOE_ALL_ENEMIES'||
    (e.type==='AFFECT_FILTERED_CREATURES'&&e.scope!=='FRIENDLY'&&['DESTROY','DAMAGE'].includes(e.action.kind))||
    (e.type==='RED_EMBER'&&['STORM','CATACLYSM','ECLIPSE'].includes(e.action)));
}
function removal(c:CardDefinition){
  return c.effects.some(e=>e.type==='DESTROY_MINION'||e.type==='BOUNCE_MINION'||e.type==='PUT_CREATURE_UNDER_DECK'||
    (e.type==='DAMAGE'&&e.amount>=3)||(e.type==='APPLY_STATUS'&&e.status==='freeze'));
}

// Rebuild the forecast from both ordered libraries on each decision. Distant cards
// affect matchup priorities, but only the hand and near draws justify holding mana.
function readSide(s:GameState,side:PlayerId){
  const p=s.players[side],keys=getPresetBotPlan(p.deckId)?.keyCards??[];
  let sweep=false,answer=false,bomb=false,air=0,drawValue=0;
  const gain=getTurnManaGain(s.roundNumber+1);
  for(const [index,instance] of [...p.hand,...p.deck].entries()){
    const printed=findCard(instance.cardId);
    if(!printed)continue;
    const turn=Math.max(0,index-p.hand.length+1);
    if(printed.keywords.includes('FLYING'))air+=1/(1+turn);
    if(turn>3)continue;
    const card=withInstanceManaCost(printed,instance,s,side);
    const soon=p.deckColors.some(color=>canAffordManaCost(
      {...p.maxManaPool,[color]:p.maxManaPool[color]+gain},card.manaCost,getMinimumX(card.manaCost)));
    if(turn===1&&soon)drawValue=card.cost+Number(keys.includes(card.id))*4;
    if(!soon||turn>1)continue;
    sweep ||= isSweep(card);
    answer ||= removal(card);
    bomb ||= card.type==='CREATURE'&&(card.rarity==='LEGENDARY'||(card.attack??0)>=6||keys.includes(card.id));
  }
  return {sweep,answer,bomb,air,drawValue,keys};
}

function intent(s:GameState){
  const us=readSide(s,'ai'), them=readSide(s,'player');
  const board=getBoardMinions(s.players.ai),foes=getBoardMinions(s.players.player);
  const safe=s.players.ai.hero.hp+s.players.ai.hero.armor>
    foes.reduce((n,m)=>n+Math.max(0,getEffectiveCreatureStats(s,m).attack),0)+4;
  const hand=s.players.ai.hand;
  const threats=hand.filter(c=>findCard(c.cardId)?.type==='CREATURE');
  return (a:GameAction)=>{
    if(a.type!=='PLAY_CARD')return 0;
    const inst=hand.find(c=>c.instanceId===a.instanceId);
    const c=inst&&findCard(inst.cardId);
    if(!c)return 0;
    let score=0;
    if(c.type==='CREATURE'){
      if(them.air>0&&c.keywords.some(k=>k==='REACH'||k==='FLYING'))score+=Math.min(6,2*them.air/(1+us.air*0.25));
      if(safe&&them.sweep&&board.length>=2&&!c.keywords.includes('HASTE')&&!c.finalTrigger?.length)
        score-=12+Math.min(12,c.cost);
      if(safe&&them.answer&&threats.length>1){
        if(c.rarity==='LEGENDARY'||us.keys.includes(c.id))score-=9;
        else if(c.effects.length||c.finalTrigger?.length)score+=4;
      }
    }
    const target=a.target;
    if(target?.kind==='MINION'){
      const victim=foes.find(m=>m.instanceId===target.instanceId);
      if(victim){
        const key=them.keys.includes(victim.cardId);
        if(key)score+=8;
        if(safe&&them.bomb&&!key&&removal(c)&&getEffectiveCreatureStats(s,victim).attack<=2)score-=11;
      }
    }
    if(c.effects.some(e=>e.type==='DRAW_CARDS'))score+=Math.min(7,us.drawValue);
    return score;
  };
}

function candidates(s:GameState,base:GameAction,options:Choices){
  const list=[base];
  const add=(move:GameAction)=>{
    if(!list.some(a=>JSON.stringify(a)===JSON.stringify(move)))list.push(move);
  };
  if(base.type==='PICK_TURN_MANA'){
    for(const color of s.players.ai.deckColors)add({...base,color});
  }else if(base.type==='CONFIRM_BLOCKERS'){
    for(const assignments of alternatives(s,base.assignments??{},'ai',5))add({...base,assignments});
  }else if(base.type==='CONFIRM_ATTACKERS'){
    const ready=getBoardMinions(s.players.ai).filter(m=>canAttackCreature(s,'ai',m.instanceId).valid);
    for(const group of [ready,[],ready.filter(m=>getEffectiveCreatureStats(s,m).keywords.includes('FLYING'))])
      add({...base,attackerInstanceIds:group.map(m=>m.instanceId)});
  }else if(s.turnStep==='COMBAT_TRICKS'){
    add({type:'PASS_COMBAT_TRICKS',playerId:'ai'});
  }else if(s.turnStep==='MAIN_1'||s.turnStep==='MAIN_2'){
    const more=options(s);
    for(const a of more.slice(0,3))add(a);
    if(s.turnStep==='MAIN_1'&&getBoardMinions(s.players.ai).some(m=>canAttackCreature(s,'ai',m.instanceId).valid))
      add({type:'ENTER_COMBAT',playerId:'ai'});
    else add({type:'END_TURN',playerId:'ai'});
    for(const a of more){
      if(a.type!=='PLAY_CARD'||!a.target||a.targets||a.boardSlotPair)continue;
      const source=s.players.ai.hand.find(c=>c.instanceId===a.instanceId);
      const card=source&&findCard(source.cardId);
      if(!card||!removal(card))continue;
      for(const target of getValidTargetsForCard(s,'ai',a.instanceId)){
        if(target.kind==='MINION'&&s.players.player.board.some(m=>m?.instanceId===target.instanceId))add({...a,target});
      }
    }
  }
  return list.slice(0,6);
}

// Resolve on copies using the real reducer, including draws, mana picks, tricks
// and death triggers. One alternate opponent reply is enough to punish many traps.
function project(start:GameState,first:GameAction,policy:Policy,options:Choices){
  const horizon=start.turnNumber+(start.players.ai.hand.length+start.players.player.hand.length<=4?5:3);
  const initial=forecastScore(start,false);
  function transition(s:GameState,next:GameState){
    if(next.turnNumber===s.turnNumber||next.winner)return 0;
    return (forecastScore(next,false)-initial)*(next.turnNumber===start.turnNumber+1?0.42:0.25);
  }
  function walk(s:GameState,depth:number,fork:boolean):number{
    let score=0;
    while(!s.winner&&s.turnNumber<horizon&&depth<32){
      const actor=priority(s);
      if(!actor)break;
      const view=actor==='ai'?s:mirror(s);
      const move=policy(view);
      if(!move)break;
      if(fork&&actor==='player'&&view.activePlayer==='ai'&&view.turnStep==='MAIN_1'&&
        !s.pendingBoardKeepChoice&&!s.pendingDrawHandChoice){
        fork=false;
        const replies=options(view).filter(a=>JSON.stringify(move)!==JSON.stringify(a));
        const alt=replies.find(a=>a.type==='PLAY_CARD');
        if(alt){
          try{
            const reply=dispatchAction(s,unmirror(alt)).state;
            const other=transition(s,reply)+walk(reply,depth+1,false);
            return score+Math.min(other,walk(s,depth,false));
          }catch{ /* A speculative alternate can be invalidated by a pending choice. */ }
        }
      }
      const next=dispatchAction(s,actor==='ai'?move:unmirror(move)).state;
      if(next===s)break;
      score+=transition(s,next);
      s=next;
      depth++;
    }
    if(s.winner)return s.winner==='DRAW'?-initial:(s.winner==='AI_WIN'?1:-1)*(10000-depth);
    return score+0.45*(forecastScore(s,false)-initial);
  }
  const after=dispatchAction(start,first).state;
  if(after===start)return -Infinity;
  return transition(start,after)+walk(after,1,true);
}

export function chooseNightmare(s:GameState,base:GameAction,policy:Policy,options:Choices):GameAction{
  if(s.pendingBoardKeepChoice||s.pendingDrawHandChoice||priority(s)!=='ai')return base;
  const moves=candidates(s,base,options);
  if(moves.length===1)return base;
  const bonus=intent(s);
  // Keep the known draw order, without consulting the real random-effect seed.
  const root={...s,rngState:Math.imul(s.turnNumber+1,0x45d9f3b)>>>0};
  let best=base,high=-Infinity;
  for(const move of moves){
    try{
      const value=project(root,move,policy,options);
      // Let proven wins outrank heuristics. Require a clear gain to skip a play.
      const margin=move.type==='END_TURN'?12:0;
      const grade=Math.abs(value)>9000?value:value+bonus(move)+(move===base?7:-margin);
      if(grade>high){best=move;high=grade;}
    }catch{ /* Retain the legal Hard action when a forecast is incomplete. */ }
  }
  return best;
}
