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

it('Hard projects piercing damage past hero armor but respects a legal Reach blocker', async () => {
  const tactics = await import('../aiTactics');
  const s = fixture();
  s.players.ai.hero.armor = 10;
  const flyer = add(s,'player','sky_griffin','strike',0,5,4,true);
  flyer.keywords = ['FLYING','ARMOR_PIERCE'];
  const guard = add(s,'ai','iron_golem','guard',0,1,4);
  guard.keywords = [];
  expect(tactics.projectHardCounterattack(s)).toBe(5);
  guard.keywords.push('REACH');
  expect(tactics.projectHardCounterattack(s)).toBe(0);
});

it('Normal saves a Bolt rather than spending it on a lone harmless wall', () => {
  const s = fixture('normal');
  s.players.ai.manaPool.RED=1;
  s.players.ai.hand=[{cardId:'lightning_bolt',instanceId:'bolt'}];
  const wall=add(s,'player','iron_golem','wall',0,0,3);
  wall.keywords=['WALL'];
  expect(computeNextAiAction(s)).toMatchObject({type:'END_TURN'});
});

it('Normal removes the immediate threat instead of a bigger creature that cannot attack', () => {
  const s = fixture('normal');
  s.players.ai.hero.hp=5;
  s.players.ai.manaPool.RED=1;
  s.players.ai.hand=[{cardId:'lightning_bolt',instanceId:'bolt'}];
  const frozen=add(s,'player','iron_golem','frozen-giant',0,14,3);
  frozen.statuses.innateFreeze=true;
  add(s,'player','iron_golem','lethal',1,5,3);
  expect(computeNextAiAction(s)).toMatchObject({type:'PLAY_CARD',instanceId:'bolt',
    target:{kind:'MINION',instanceId:'lethal'}});
});

it('Hard holds its only Reach creature against an otherwise lethal piercing flyer', () => {
  let s=fixture();
  s.players.ai.hero.hp=4;
  s.players.ai.hero.armor=10;
  const guard=add(s,'ai','iron_golem','guard',0,2,4);
  guard.keywords=['REACH'];
  add(s,'ai','iron_golem','ground',1,3,3).keywords=[];
  const enemy=add(s,'player','sky_griffin','counter',0,5,4,true);
  enemy.keywords=['FLYING','ARMOR_PIERCE'];
  s=dispatchAction(s,{type:'ENTER_COMBAT',playerId:'ai'}).state;
  expect(computeNextAiAction(s)).toMatchObject({type:'CONFIRM_ATTACKERS',attackerInstanceIds:['ground']});
});

it('Hard spends the deep-search budget on credible danger, not a quiet board', async () => {
  const { shouldDeepenCounterattack } = await import('../aiTactics');
  const s=fixture();
  s.players.ai.hero.hp=5;
  s.players.ai.hero.armor=10;
  const threat=add(s,'player','sky_griffin','counter',0,7,4,true);
  threat.keywords=['FLYING'];
  expect(shouldDeepenCounterattack(s)).toBe(false);
  threat.keywords.push('ARMOR_PIERCE');
  expect(shouldDeepenCounterattack(s)).toBe(true);
  threat.statuses.innateFreeze=true;
  expect(shouldDeepenCounterattack(s)).toBe(false);
});

it('Hard checks a due public board-clearing spell without spending time on a distant timer', async () => {
  const { shouldDeepenCounterattack } = await import('../aiTactics');
  const s=fixture();
  s.players.ai.hero.hp=8;
  s.players.player.pendingMeteors=[{dueTurn:s.turnNumber+1,amount:10,cardId:'red-rework-meteor',sourceInstanceId:'meteor'}];
  expect(shouldDeepenCounterattack(s)).toBe(true);
  s.players.player.pendingMeteors[0].dueTurn=s.turnNumber+4;
  expect(shouldDeepenCounterattack(s)).toBe(false);
});

it('replans using newly legal options rather than reusing the initial action list', async () => {
  const { planVisibleTurn }=await import('../aiTactics');
  const s=fixture('normal');
  s.players.ai.manaPool.RED=1;
  s.players.player.hero.hp=3;
  s.players.ai.hand=[{cardId:'lightning_bolt',instanceId:'bolt'}];
  s.players.ai.manaPool.RED=0;
  s.players.ai.maxManaPool.RED=1;
  s.players.ai.manaPickedThisTurn=false;
  s.turnStep='MANA_PICK';
  const a={type:'PICK_TURN_MANA',playerId:'ai',color:'RED'} as const;
  const b={type:'PICK_TURN_MANA',playerId:'ai',color:'BLUE'} as const;
  const ranks=[{action:b,score:12},{action:a,score:10}];
  const move=planVisibleTurn(s,ranks,'normal',
    after=>after.players.ai.manaPool.RED>0
      ? [{action:{type:'PLAY_CARD',playerId:'ai',instanceId:'bolt',target:{kind:'HERO',playerId:'player'}},score:180}] : [],
    () => [], () => ({}));
  expect(move).toEqual(a);
});

it('Hard sees two payable Bolts as a single lethal line rather than removing a creature',()=>{
  const s=fixture();
  s.players.player.hero.hp=6;
  s.players.ai.hand=[
    {instanceId:'bolt-a',cardId:'lightning_bolt'},
    {instanceId:'bolt-b',cardId:'lightning_bolt'},
  ];
  s.players.ai.manaPool.RED=2;
  add(s,'player','iron_golem','threat',0,7,3);
  const first=computeNextAiAction(s);
  expect(first).toMatchObject({ type:'PLAY_CARD',target:{kind:'HERO',playerId:'player'} });
  const after=dispatchAction(s,first!).state;
  const second=computeNextAiAction(after);
  expect(second).toMatchObject({ type:'PLAY_CARD',target:{kind:'HERO',playerId:'player'} });
  expect(dispatchAction(after,second!).state.winner).toBe('AI_WIN');
});

it('Hard does not sacrifice survival for an imaginary second Bolt it cannot afford',()=>{
  const s=fixture();
  s.players.ai.hero.hp=4;s.players.player.hero.hp=6;
  s.players.ai.hand=[
    {instanceId:'bolt-a',cardId:'lightning_bolt'},
    {instanceId:'bolt-b',cardId:'lightning_bolt'},
  ];
  s.players.ai.manaPool.RED=1;
  add(s,'player','iron_golem','lethal-ground',0,5,3);
  expect(computeNextAiAction(s)).toMatchObject({
    type:'PLAY_CARD',target:{kind:'MINION',instanceId:'lethal-ground'},
  });
});

it('Hard values a defensive Bolt over a large ground creature when a flyer threatens lethal',()=>{
  const s=fixture();
  s.players.ai.hero.hp=4;
  s.players.ai.manaPool.RED=8;
  s.players.ai.hand=[{instanceId:'expensive',cardId:'red-rework-giant-fire-scorpion'},
    {instanceId:'defense',cardId:'lightning_bolt'}];
  add(s,'player','sky_griffin','lethal-flyer',0,5,3,true);
  expect(computeNextAiAction(s)).toMatchObject({
    type:'PLAY_CARD',instanceId:'defense',target:{kind:'MINION',instanceId:'lethal-flyer'},
  });
});
