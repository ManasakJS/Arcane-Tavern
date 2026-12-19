import {expect,it} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {dispatchAction} from '@/engine/reducer';
import {getCardDef} from '@/engine';
import {planSpellShowcase} from '../spellShowcase';

it('paints Soul Exchange from the deck normally and from the graveyard on Harvest',()=>{
 const cardId='core-refresh-blk-077';
 const card=getCardDef(cardId);
 const makeState=()=>createCardPractice(cardId,42)!;
 const deck={x:40,y:610}, grave={x:95,y:610}, drawn={x:280,y:730};
 const anchors={hero:()=>null,board:()=>null,target:()=>null,deck:()=>deck,graveyard:()=>grave,draw:()=>drawn};
 for(const fromGrave of [false,true]){
  const s=makeState();
  const entry=s.players.player[fromGrave?'graveyard':'hand'].find(c=>c.cardId===cardId)!;
  const {events}=dispatchAction(s,{type:fromGrave?'CAST_SOUL_HARVEST':'PLAY_CARD',playerId:'player',instanceId:entry.instanceId});
  const cast=events.find(e=>e.type==='SPELL_CAST')!;
  expect(planSpellShowcase(card,cast,anchors,events)).toMatchObject([
    {kind:'ritual',motif:'shadow',signature:'insight',from:fromGrave?grave:deck,at:drawn}
  ]);
 }
});
