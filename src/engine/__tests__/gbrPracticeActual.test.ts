import { describe,expect,it } from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {getMinimumX,withInstanceManaCost} from '../mana';
import {getFreeBoardSlots} from '../positioning';
import {getFrostAvatarOptions,FROST_AVATAR_RITUAL} from '../frostWave';
import {canPlayCard,getValidTargetsForCard,getAdjacentMoveSlots,getMultiCreatureSelections,getBoardSlotPairOptions} from '../validation';
import {dispatchAction} from '../reducer';
import {hasKeyword} from '../validation';
import green from '../../data/gbr-v2-green-cards.json';
import blue from '../../data/gbr-v2-blue-cards.json';
import red from '../../data/gbr-v2-red-cards.json';

describe('GBR green and blue actual Collection practice',()=>{
  const cast=(id:string, target?:{kind:'MINION';instanceId:string})=>{
    const s=createCardPractice(id,435)!;
    const inst=s.players.player.hand.find(c=>c.cardId===id)!;
    return {before:s,after:dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,target}).state};
  };
  it('Stampeding Pack actually triggers a printed Predator',()=>{
    const {before,after}=cast('glo-grn-028');
    expect(after.players.player.board[0]?.attack).toBe((before.players.player.board[0]?.attack??0)+1);
    expect(after.players.player.board[0]?.health).toBe((before.players.player.board[0]?.health??0)+1);
  });
  it('applies Bleeding to the two tapped enemies in the practice match',()=>{
    const {after}=cast('glo-ctl-grn-04');
    expect(after.players.ai.board.filter(m=>m?.statuses.bleeding===1)).toHaveLength(2);
  });
  it('grounding spells remove actual Flying',()=>{
    for(const id of ['glo-ctl-grn-09','dec11-blue-011']){
      const before=createCardPractice(id,435)!;
      const target=before.players.ai.board[0]!;
      expect(hasKeyword(target,'FLYING',before)).toBe(true);
      const inst=before.players.player.hand.find(c=>c.cardId===id)!;
      const after=dispatchAction(before,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,...(id==='glo-ctl-grn-09'?{target:{kind:'MINION' as const,instanceId:target.instanceId}}:{})}).state;
      expect(hasKeyword(after.players.ai.board[0]!,'FLYING',after)).toBe(false);
    }
  });
  it('Water School Apprentice really finds a named dancer',()=>{
    const {after}=cast('gbr-v2-blue-070');
    expect(after.players.player.hand.some(c=>c.cardId==='dec11-blue-047')).toBe(true);
  });
  it.each([['green/blue',[...green,...blue]],['red',red]] as const)('%s: each collectible can be cast using the actual user practice fixture',(_color,rows)=>{
    const failures:string[]=[];
    for(const row of rows.filter(r=>r.collectible)){
      const def=getCardDef(row.id),s=createCardPractice(def.id,435)!;
      try{
        const inst=s.players.player.hand.find(c=>c.cardId===def.id);
        if(!inst)throw Error('missing practice card');
        const effective=withInstanceManaCost(def,inst,s,'player');
        const xValue=effective.manaCost.hasX?(def.id===FROST_AVATAR_RITUAL?getFrostAvatarOptions(s,'player')[0]:def.xMustUseAllOf?Math.min(40,s.players.player.manaPool[def.xMustUseAllOf]):Math.max(1,getMinimumX(effective.manaCost))):undefined;
        let slotIndex=def.type==='CREATURE'?getFreeBoardSlots(s.players.player)[0]:undefined;
        const check=canPlayCard(s,'player',inst.instanceId,xValue,slotIndex);
        if(!check.valid)throw Error(check.reason);
        const target=check.requiresTarget&&!def.multiCreatureTargets?getValidTargetsForCard(s,'player',inst.instanceId)[0]:undefined;
        if(target&&def.effects.some(e=>e.type==='MOVE_CREATURE_ADJACENT'))slotIndex=getAdjacentMoveSlots(s,target,def)[0];
        const targets=def.multiCreatureTargets?getMultiCreatureSelections(s,'player',inst.instanceId)[0]:undefined;
        const boardSlotPair=def.boardSlotPair?getBoardSlotPairOptions('player',def.boardSlotPair,s)[0]:undefined;
        const castMode=def.w7CastModes?.[0]?.id??def.cleanseModes?.[0]?.status;
        const result=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,xValue,slotIndex,target,targets,boardSlotPair,castMode});
        if(!result.events.some(e=>e.type==='CARD_PLAYED'&&e.cardId===def.id))throw Error('missing CARD_PLAYED');
      }catch(e){failures.push(def.id+': '+String(e));}
    }
    expect(failures).toEqual([]);
  });
});
