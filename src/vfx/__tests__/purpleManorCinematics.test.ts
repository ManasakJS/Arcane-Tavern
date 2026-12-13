import {describe,expect,it} from 'vitest';
import { createMatch, dispatchAction, getCardDef, type GameEvent } from '@/engine';
import { placeMinionInSlot } from '@/engine/effects';
import { evangelineShifts, EVANGELINE_HUMAN, EVANGELINE_VAMPIRE, PURPLE_BLACK_HOLE } from '../purpleManorCinematics';
import { planSpellShowcase } from '../spellShowcase';

const match = () => createMatch({playerDeckId:'variant_black_manor',aiDeckId:'green_deck',aiDifficulty:'normal',seed:5}).state;

describe('Purple Manor cinematic routing', () => {
  it('plays only for both directions of an existing Evangeline transformation', () => {
    const old = match();
    placeMinionInSlot(old,'ai',getCardDef(EVANGELINE_HUMAN),'evangeline',2);
    const vampire=structuredClone(old);
    vampire.players.ai.board[2]!.cardId=EVANGELINE_VAMPIRE;
    expect(evangelineShifts(old,vampire)).toEqual([{instanceId:'evangeline',intoNight:true}]);
    expect(evangelineShifts(vampire,old)).toEqual([{instanceId:'evangeline',intoNight:false}]);
    expect(evangelineShifts(old,structuredClone(old))).toEqual([]);
    expect(evangelineShifts(match(),vampire)).toEqual([]);
    expect(evangelineShifts(vampire,{...old, matchId:'different'})).toEqual([]);
  });

  it('sends both exiled non-Legendary creatures, and no survivor, to the Black Hole', () => {
    const start=match();
    start.phase='PLAYING';start.activePlayer='player';start.turnStep='MAIN_1';
    start.players.player.manaPool.BLACK=30;
    start.players.player.hand=[{instanceId:'spell',cardId:PURPLE_BLACK_HOLE}];
    placeMinionInSlot(start,'player',getCardDef('dec11-grn-nestguard-hydra'),'own',1);
    placeMinionInSlot(start,'ai',getCardDef('dawn_squire'),'foe',1);
    placeMinionInSlot(start,'ai',getCardDef('dec12-black-033'),'survivor',2);
    const {events}=dispatchAction(start,{type:'PLAY_CARD',playerId:'player',instanceId:'spell'});
    const cast=events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
    expect(cast).toBeDefined();
    expect(events.filter(e=>e.type==='CREATURE_LEFT_BOARD').map(e=>e.destination)).toEqual(['EXILE','EXILE']);
    expect(events.some(e=>e.type==='DAMAGE_DEALT'||e.type==='MINION_DIED'||e.type==='MINION_SUMMONED')).toBe(false);
    const points=new Map([['own',{x:150,y:460}],['foe',{x:640,y:200}],['survivor',{x:500,y:200}]]);
    const cues=planSpellShowcase(getCardDef(PURPLE_BLACK_HOLE),cast,{
      board:side=>({x:400,y:side==='player'?420:220,width:640}),
      hero:()=>null,
      target:ref=>ref.kind==='MINION'?points.get(ref.instanceId)??null:null,
    },events);
    expect(cues).toHaveLength(1);
    expect(cues[0]).toMatchObject({cardId:PURPLE_BLACK_HOLE,cinematic:'purpleBlackHole',doomInfall:[points.get('own'),points.get('foe')]});
  });
});
