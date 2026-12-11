import { describe, expect, it } from 'vitest';
import { computeNextAiAction, createEmptyManaPool, createMatch, dispatchAction, getCardDef } from '@/engine';
import { placeMinionInSlot } from '@/engine/effects';
import type { AiDifficulty, GameState, PlayerId } from '@/engine/types';

function fixture(difficulty: AiDifficulty = 'hard', side: PlayerId = 'ai'): GameState {
  const s = createMatch({ playerDeckId:'red_deck', aiDeckId:'white_deck', aiDifficulty:difficulty, seed:143 }).state;
  s.phase = 'PLAYING'; s.activePlayer = side; s.turnStep = 'MAIN_1'; s.roundNumber = 5;
  for (const p of Object.values(s.players)) {
    p.hand = []; p.board = p.board.map(() => null);
    p.manaPool = createEmptyManaPool();
  }
  return s;
}

function add(s: GameState, side: PlayerId, card: string, id: string, slot:number, atk: number, hp: number, tapped=false) {
  const m=placeMinionInSlot(s,side,getCardDef(card),id,slot)!;
  m.summoningSickness=false; m.tapped=tapped; m.attack=atk; m.health=hp; m.maxHealth=hp; m.armor=0;
  return m;
}

describe('public tactical bot planning', () => {
  it('Normal keeps its ground blocker back against a lethal counterattack', () => {
    let s=fixture('normal');
    s.players.ai.hero.hp=5;
    add(s,'ai','sky_griffin','flyer',0,2,2);
    add(s,'ai','iron_golem','guard',1,2,4);
    add(s,'player','iron_golem','counter',0,5,5,true);
    s=dispatchAction(s,{ type:'ENTER_COMBAT',playerId:'ai' }).state;
    expect(computeNextAiAction(s)).toEqual({type:'CONFIRM_ATTACKERS',playerId:'ai',attackerInstanceIds:['flyer']});
  });

  it('Hard finds group-attack-buff lethal when the solo attackers look too weak', () => {
    let s=fixture();
    s.players.player.hero.hp=4;
    add(s,'ai','ex-red-013','pack',0,1,1);
    add(s,'ai','iron_golem','a',1,1,1);
    add(s,'ai','iron_golem','b',2,1,1);
    add(s,'player','iron_golem','guard',0,4,6);
    s=dispatchAction(s,{ type:'ENTER_COMBAT',playerId:'ai' }).state;
    const move=computeNextAiAction(s);
    expect(move).toMatchObject({type:'CONFIRM_ATTACKERS',attackerInstanceIds:['pack','a','b']});
    expect(()=>dispatchAction(s,move!)).not.toThrow();
  });

  it('never uses the identities of the opposing hand or either deck in combat forecasts', () => {
    let s=fixture();
    add(s,'ai','sky_griffin','flyer',0,2,2);
    add(s,'ai','iron_golem','guard',1,2,4);
    add(s,'player','iron_golem','heavy',0,5,5);
    s=dispatchAction(s,{ type:'ENTER_COMBAT',playerId:'ai' }).state;
    s.players.player.hand = [{cardId:'lightning_bolt',instanceId:'original-hidden'}];
    const before=JSON.stringify(s);
    const result=computeNextAiAction(s);
    expect(JSON.stringify(s)).toBe(before);
    const changed={...s,players:{
      ai:{...s.players.ai,deck:s.players.ai.deck.map(c=>({...c,cardId:'different-hidden-ai'}))},
      player:{...s.players.player,hand:[{cardId:'different-hidden-hand',instanceId:'another'}],deck:s.players.player.deck.map(c=>({...c,cardId:'different-hidden-deck'}))},
    }};
    expect(computeNextAiAction(changed)).toEqual(result);
  });
});

describe('main phase decisions', () => {
  it('Normal looks for an early creature instead of keeping an all-removal opening', async () => {
    const { computeAiMulligan } = await import('@/engine');
    const s=fixture('normal');
    s.players.ai.hand=['lightning_bolt','searing_ignition','lightning_bolt']
      .map((cardId,i)=>({cardId,instanceId:'h'+i}));
    expect(computeAiMulligan(s)).toHaveLength(2);
  });

  it('Hard values two affordable plays over a single top-scoring cast', async () => {
    const {scoreTwoPlayPlan}=await import('../aiStrategy');
    const cheap={manaCost:{colored:{WHITE:1},generic:0},x:0,score:15,addsCreature:true};
    const paired={manaCost:{colored:{BLUE:1},generic:0},x:0,score:14,addsCreature:true};
    const costly={manaCost:{colored:{WHITE:1,BLUE:1},generic:0},x:0,score:20,addsCreature:true};
    const options=[cheap,paired,costly];
    const mana={...createEmptyManaPool(),WHITE:1,BLUE:1};
    const score=(x:typeof options[number],slots=2)=>scoreTwoPlayPlan(x,options,mana,createEmptyManaPool(),['WHITE','BLUE'],slots);
    expect(score(cheap)).toBeGreaterThan(score(costly));
    expect(score(cheap,1)).toBeLessThan(score(costly,1));
  });

  it('Hard casts a legal finishing Instant instead of entering combat first', () => {
    const s=fixture('hard');
    add(s,'ai','sky_griffin','flyer',0,1,2);
    s.players.player.hero.hp=3;
    s.players.ai.manaPool={...createEmptyManaPool(),RED:3};
    s.players.ai.hand=[{instanceId:'finish',cardId:'lightning_bolt'}];
    const a=computeNextAiAction(s);
    expect(a).toMatchObject({type:'PLAY_CARD',instanceId:'finish',target:{kind:'HERO',playerId:'player'}});
    expect(dispatchAction(s,a!).state.winner).toBe('AI_WIN');
  });
});
