import {getFreeBoardSlots} from './positioning';
import {findCardDef} from './cardRegistry';
import {edenBlocksCard} from './whiteEden';
import type {GameState,PlayerId,CardInstance} from './types';

export const SKELETON_KING_ID='dec12-black-032';

// Stable graveyard order breaks ties. No random draws or client-only choices.
export function royalTargets(s:GameState,side:PlayerId,command:boolean){
  const p=s.players[side], slots=getFreeBoardSlots(p).length;
  if(!slots)return [];
  const limit=command?5:8;
  const candidates=p.graveyard.flatMap(card=>{
    const def=findCardDef(card.cardId);
    if(!def||def.type!=='CREATURE'||def.cost>limit||(!command&&def.rarity==='LEGENDARY')||
       edenBlocksCard(s,side,card.cardId))return [];
    return [{card,cost:def.cost}];
  });
  let best:CardInstance[]=[],score=-1;
  for(const [i,a] of candidates.entries()){
    if(a.cost>score){score=a.cost;best=[a.card];}
    if(command||slots<2)continue;
    for(let j=i+1;j<candidates.length;j++){
      const b=candidates[j],total=a.cost+b.cost;
      if(total<=limit&&(total>score||(total===score&&best.length<2))){
        score=total;best=[a.card,b.card];
      }
    }
  }
  return best;
}
