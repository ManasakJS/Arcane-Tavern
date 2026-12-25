import {describe,expect,it} from 'vitest';
import {getAllCards} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {canPlayCard,getMultiCreatureSelections,getValidTargetsForCard} from '../validation';
import {getFreeBoardSlots} from '../positioning';
import {dispatchAction} from '../reducer';

describe('Million Year real Collection practice',()=>{
  for(const card of getAllCards().filter(c=>c.id.startsWith('million-year-')&&!c.retired)){
    it(card.id+' '+card.name,()=>{
      const s=createCardPractice(card.id,812)!;
      if(card.id==='million-year-004'){
        expect(s.players.player.myrAmber).toBeTruthy();
        let current=s,green=0;
        for(let i=0;i<5;i++){
          const result=dispatchAction(current,{type:'PLAY_CARD',playerId:'player',instanceId:current.players.player.hand[0].instanceId});
          green+=result.events.reduce((sum,event)=>sum+(event.type==='RESOURCE_GAINED'&&event.playerId==='player'&&event.color==='GREEN'?event.amount:0),0);
          current=result.state;
        }
        expect(current.players.player.myrAmber?.green).toBe(green%10);
        expect(current.players.player.deck.some(c=>c.coloredManaDiscount&&['million-year-042','million-year-043','million-year-026'].includes(c.cardId))).toBe(true);
        return;
      }
      if(card.id==='million-year-token-amber-prison'){
        const spell=s.players.player.hand[0];
        expect(spell.cardId).toBe('million-year-011');
        const target=getValidTargetsForCard(s,'player',spell.instanceId)[0];
        expect(target?.kind).toBe('MINION');
        const result=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:spell.instanceId,target});
        expect(result.state.players.ai.board.some(m=>m?.myrSeal?.hp===6)).toBe(true);
        return;
      }
      const inHand=s.players.player.hand[0];
      const slotIndex=card.type==='CREATURE'?getFreeBoardSlots(s.players.player)[0]:undefined;
      const check=canPlayCard(s,'player',inHand.instanceId,undefined,slotIndex);
      expect(check.valid,check.reason).toBe(true);
      const target=check.requiresTarget&&!card.multiCreatureTargets?getValidTargetsForCard(s,'player',inHand.instanceId)[0]:undefined;
      const targets=card.multiCreatureTargets?getMultiCreatureSelections(s,'player',inHand.instanceId)[0]:undefined;
      const castMode=card.w7CastModes?.[0]?.id;
      const result=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inHand.instanceId,slotIndex,target,targets,castMode});
      expect(result.events.some(e=>e.type==='CARD_PLAYED'&&e.cardId===card.id)).toBe(true);
      if(card.type==='CREATURE'&&card.keywords.includes('ETB'))expect(result.events.some(e=>e.type==='BATTLECRY_TRIGGERED'&&e.cardId===card.id)).toBe(true);
    });
  }
});
