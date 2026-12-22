import {findCardDef,getRandomCollectibleCards} from './cardRegistry';
import {addCardToGraveyard,allocInstanceId,applyStatus,findMinionOnBoard,resolveEffects} from './effects';
import type {GameEvent} from './events';
import {getBoardMinions,getEffectiveCreatureStats,isBoardSlotOpen} from './positioning';
import {nextInt,shuffleWithRng} from './rng';
import type {CardDefinition,CardEffect,GameState,PlayerId,TargetRef} from './types';
import {getOpponentId} from './validation';

export const KING_HEDGEHOG='dec11-grn-king-hedgehog';
export const HEDGEHOG_HAVEN='gbr-v2-green-150';
export const GREAT_WOLF_HUNT='gbr-v2-green-122';
export const NATURAL_SELECTION='gbr-v2-green-151';
type GreenEffect=Extract<CardEffect,{type:'GREEN_V2'}>;
const roll=(state:GameState,n:number)=>{const r=nextInt(state.rngState,n);state.rngState=r.nextState;return r.value;};
export function nonLegendaryDeckCreatures(s:GameState,owner:PlayerId){
  return s.players[owner].deck.filter(c=>{const d=findCardDef(c.cardId);return d?.type==='CREATURE'&&d.rarity!=='LEGENDARY';});
}
export function monoGreenCreaturePool(){
  return getRandomCollectibleCards().filter(c=>c.type==='CREATURE' && c.colors.length===1&&c.colors[0]==='GREEN'&&(c.manaCost.colored.GREEN??0)>0&&c.manaCost.generic===0&&c.rarity!=='LEGENDARY');
}
export function resolveGreenV2(s:GameState,owner:PlayerId,card:CardDefinition,source:string,target:TargetRef|undefined,effect:GreenEffect,events:GameEvent[]){
  const p=s.players[owner],enemy=s.players[getOpponentId(owner)];
  if(effect.mode==='BLEED_ALL'||effect.mode==='BLEED_TAPPED'){
    const pool=getBoardMinions(enemy).filter(m=>getEffectiveCreatureStats(s,m).health>0&&(!m.diveState||m.diveState.level!=='ABYSSAL')&&(effect.mode==='BLEED_ALL'||m.tapped&&!m.diveState));
    let targets=pool;
    if(effect.mode==='BLEED_TAPPED'){
      if(!pool.length)return;
      const picks=shuffleWithRng(pool,s.rngState);s.rngState=picks.nextState;targets=picks.items.slice(0,2);
    }
    for(const m of targets) applyStatus(s,owner,{kind:'MINION',instanceId:m.instanceId},'bleeding',1,events,undefined,undefined,{damagePerStack:1});
    return;
  }
  if(effect.mode==='REMOVE_FLYING'){
    if(target?.kind!=='MINION')return;
    const found=findMinionOnBoard(s,target.instanceId);
    if(found?.ownerId!==enemy.id||found.minion.diveState)return;
    // A permanent suppression beats innate, equipment, and aura Flying consistently.
    found.minion.greenFlyingRemoved=true;
    found.minion.keywords=found.minion.keywords.filter(k=>k!=='FLYING');
    found.minion.tempKeywords=found.minion.tempKeywords.filter(k=>k!=='FLYING');
    return;
  }
  if(effect.mode==='GREAT_WOLF_HUNT'){
    const pool=nonLegendaryDeckCreatures(s,owner);
    if(!pool.length)return;
    const victim=pool[roll(s,pool.length)]!;
    p.deck=p.deck.filter(c=>c.instanceId!==victim.instanceId);
    addCardToGraveyard(s,owner,victim,events,false);
    resolveEffects(s,owner,card,source,undefined,events,0,[{type:'SHUFFLE_GENERATED_CARDS',cardId:'dec13-green-007',count:9}]);
    return;
  }
  if(effect.mode==='HEDGEHOG_HAVEN'){
    const king=getBoardMinions(p).find(m=>m.cardId===KING_HEDGEHOG&&!m.diveState&&getEffectiveCreatureStats(s,m).health>0);
    if(king&&king.slotIndex!==3&&isBoardSlotOpen(p,3)&&isBoardSlotOpen(p,king.slotIndex)&&!p.board[3]?.diveState){
      const from=king.slotIndex,swap=p.board[3];p.board[from]=swap??null;p.board[3]=king;king.slotIndex=3;if(swap)swap.slotIndex=from;
    }
    // This is a turn-duration aura: new stacks are included, removed stacks stop reducing ATK.
    p.hedgehogHavenThroughTurn=s.turnNumber;
    return;
  }
  if(effect.mode==='NATURAL_SELECTION'){
    const pool=monoGreenCreaturePool();
    const entries=(effect.enhanced?[['RARE',50],['EPIC',50]]:[['COMMON',70],['RARE',20],['EPIC',10]]) as ['RARE'|'EPIC'|'COMMON',number][];
    const weighted=entries.map(([rarity,weight])=>({pool:pool.filter(c=>c.rarity===rarity),weight})).filter(x=>x.pool.length);
    const total=weighted.reduce((sum,x)=>sum+x.weight,0);
    if(!total)return;
    for(let i=0;i<10;i++){
      let n=roll(s,total);
      const picked=weighted.find(x=>{n-=x.weight;return n<0;})!;
      p.hand.push({cardId:picked.pool[roll(s,picked.pool.length)]!.id,instanceId:allocInstanceId(s),createdToken:true});
    }
  }
}
