import { describe, expect, it } from 'vitest';
import { dispatchAction,getCardDef,type PlayerId } from '@/engine';
import { buildCardScenario,createCardPractice } from '@/engine/cardPractice';
import { projectEventsForSeat } from '../../../server/projection';
import { COSMIC_RESET_ID,planCosmicReset,cosmicResetTile } from '../cosmicReset';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';

const card=getCardDef(COSMIC_RESET_ID);
const hero=(s:PlayerId)=>({x:s==='player'?40:850,y:s==='player'?520:120});
const clock=(s:PlayerId)=>({x:s==='player'?358:181,y:68});
const anchors={hero,clock,board:()=>null,target:()=>null};
describe('Cosmic clock exchange visuals',()=>{
  it.each(['gray-life','gray-time'] as const)('waits for %s and highlights only the correct recipient in both seats',mode=>{
    expect(createCardPractice(card.id,10)).toBeNull(); // historical spell, not available in current Collection
    const s=buildCardScenario(card,10);
    const played=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId});
    const cast=played.events.find(e=>e.type==='SPELL_CAST')!;
    expect(planSpellShowcase(card,cast,anchors,played.events)).toEqual([]);
    expect(played.events.some(e=>e.type==='COSMIC_CLOCK_RESET_RESOLVED')).toBe(false);
    const result=dispatchAction(played.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[mode]});
    for(const seat of ['player','ai'] as const){
      const batch=seat==='player'?result.events:projectEventsForSeat(result.events,'ai');
      const reset=batch.find(e=>e.type==='COSMIC_CLOCK_RESET_RESOLVED')!;
      expect(reset).toMatchObject({playerId:seat,mode,hp:mode==='gray-life'?40:12,clockMs:mode==='gray-life'?141000:900000});
      const cue=planCosmicReset(reset,anchors)!;
      expect(cue).toMatchObject({cinematic:'cosmicReset',from:mode==='gray-life'?clock(seat):hero(seat),
        resetTo:mode==='gray-life'?hero(seat):clock(seat)});
      expect(spellMotionLifetime(cue,true)).toBe(390);
    }
    expect(result.state.players.ai.hero).toEqual(s.players.ai.hero);
    expect(result.state.players.player.board).toEqual(s.players.player.board);
    expect(result.events.some(e=>e.type==='DAMAGE_DEALT'||e.type==='HEALING_DONE')).toBe(false);
  });
});

it('keeps the same rewind frame at HD page boundaries and during low-resolution fallback',()=>{
 expect(cosmicResetTile(17,[true,true])).toEqual({sheet:0,x:1536,y:2160,w:768,h:432});
 expect(cosmicResetTile(18,[true,true])).toEqual({sheet:1,x:0,y:0,w:768,h:432});
 expect(cosmicResetTile(18,[true,false])).toEqual({sheet:-1,x:0,y:648,w:384,h:216});
});
