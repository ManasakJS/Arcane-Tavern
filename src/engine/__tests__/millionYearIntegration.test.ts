import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {bounceCreature,placeMinionInSlot,resolveDeaths,returnPhasedCreatures} from '../effects';
import {dispatchAction} from '../reducer';
import {advanceEggs,eggId,myrOptions,myrStart,chooseMyr} from '../millionYearCampaign';
import {getConditionTrackers} from '@/components/ConditionTracker';
import {getCardStatusItems} from '@/components/CardStatusReadout';

describe('Million Year merged runtime edge cases',()=>{
  it('keeps a direct egg’s original countdown, identity and RNG across bounce/recast, then hatches in hand/deck',()=>{
    const s=createCardPractice('million-year-030',45)!;
    const p=s.players.player;p.board.fill(null);
    const egg=placeMinionInSlot(s,'player',getCardDef(eggId),'egg-instance',3);
    expect(egg.myrEgg?.initialTurns).toBeGreaterThan(0);
    egg.myrEgg={initialTurns:12,remainingTurns:4};
    bounceCreature(s,egg.instanceId,[]);
    const held=p.hand.find(c=>c.instanceId===egg.instanceId)!;
    expect(held.myrEgg).toEqual({initialTurns:12,remainingTurns:4});
    advanceEggs(s,'player',[],1);expect(held.myrEgg?.remainingTurns).toBe(3);
    const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:held.instanceId,slotIndex:3}).state;
    expect(r.players.player.board[3]?.myrEgg).toEqual({initialTurns:12,remainingTurns:3});
    bounceCreature(r,'egg-instance',[]);
    const hand=r.players.player.hand.find(c=>c.instanceId==='egg-instance')!;
    advanceEggs(r,'player',[],3);
    expect(hand.cardId).not.toBe(eggId);expect(hand.instanceId).toBe('egg-instance');expect(hand.myrEgg).toBeUndefined();
    expect(getCardDef(hand.cardId).cost).toBeGreaterThan(0);
  });
  it('resets Tyrannosaurus health exactly on the third owner return and fires final once',()=>{
    const s=createCardPractice('million-year-001',11)!;const p=s.players.player;p.board.fill(null);
    const m=placeMinionInSlot(s,'player',getCardDef('million-year-001'),'rex',3);
    m.attack=22;m.tempAttackBonus=3;m.health=0;s.clock.remainingMs.player=121000;
    const events:Parameters<typeof resolveDeaths>[1]=[];resolveDeaths(s,events);
    expect(p.graveyard.some(c=>c.instanceId==='rex')).toBe(false);
    expect(events.filter(e=>e.type==='FINAL_TRIGGER_FIRED'&&e.sourceInstanceId==='rex')).toHaveLength(1);
    expect(p.phasedOut[0].minion.attack).toBe(19);
    p.phasedOut[0].minion.health=3;p.phasedOut[0].minion.maxHealth=18;
    for(let i=0;i<3;i++){returnPhasedCreatures(s,'ai',events,'START');returnPhasedCreatures(s,'player',events,'START');}
    expect(p.board[3]).toMatchObject({instanceId:'rex',attack:19,health:13,maxHealth:13});
    expect(events.some(e=>e.type==='BATTLECRY_TRIGGERED'&&e.sourceInstanceId==='rex')).toBe(false);
  });
  it('Oviraptor secondary Tap uses selected resource payment and delivers two eggs after two actual owner starts',()=>{
    const s=createCardPractice('million-year-018',15)!;
    let r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId,slotIndex:3}).state;
    r.players.player.board[3]!.summoningSickness=false;
    const source=r.players.player.board[3]!.instanceId,resources=r.players.player.resources.GRAY;
    const before=r.players.player.deck.filter(c=>c.cardId===eggId).length;
    r=dispatchAction(r,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:source,abilityId:'myr-BURY'}).state;
    r=dispatchAction(r,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['resource']}).state;
    expect(r.players.player.resources.GRAY).toBe(resources-2);
    expect(r.players.player.board[3]?.tapped).toBe(true);
    myrStart(r,'ai',[]);myrStart(r,'player',[]);
    expect(r.players.player.deck.filter(c=>c.cardId===eggId)).toHaveLength(before);
    myrStart(r,'player',[]);
    expect(r.players.player.deck.filter(c=>c.cardId===eggId)).toHaveLength(before+2);
  });
  it('Diplodocus secondary Tap pays Gray resources and damages the selected creature next owner turn',()=>{
    const s=createCardPractice('million-year-038',17)!;
    let r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId,slotIndex:3}).state;
    const m=r.players.player.board[3]!;m.summoningSickness=false;
    const before=r.players.player.resources.GRAY;
    const victim=placeMinionInSlot(r,'ai',getCardDef('million-year-009'),'marked-target',2);victim.armor=0;
    r=dispatchAction(r,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:m.instanceId,abilityId:'myr-DELAY',target:{kind:'MINION',instanceId:victim.instanceId}}).state;
    expect(r.players.player.resources.GRAY).toBe(before-2);
    expect(r.pendingBoardKeepChoice).toBeUndefined();
    const tracked=r.players.ai.board[2]!;
    r.players.ai.board[2]=null;r.players.ai.board[3]=tracked;tracked.slotIndex=3;
    expect(tracked.health).toBe(10);
    myrStart(r,'ai',[]);expect(tracked.health).toBe(10);
    myrStart(r,'player',[]);expect(tracked.health).toBe(7);
  });
  it('sweep moves a Titan into its own former reservation without self-lock and emits actual movement',()=>{
    const s=createCardPractice('million-year-012',44)!;s.players.player.board.fill(null);s.players.ai.board.fill(null);
    const titan=placeMinionInSlot(s,'player',getCardDef('million-year-008'),'titan',0);
    titan.titanLockedSlot=3;
    const enemy=placeMinionInSlot(s,'ai',getCardDef('million-year-034'),'other',1);
    const events:Parameters<typeof chooseMyr>[3]=[];
    chooseMyr(s,{owner:'player',cardId:'million-year-012',source:'sweep',kind:'sweep',options:['right']},'right',events);
    expect(s.players.player.board[3]?.instanceId).toBe('titan');
    expect(titan.titanLockedSlot).not.toBe(3);
    expect(s.players.ai.board[4]?.instanceId).toBe(enemy.instanceId);
    expect(events.filter(e=>e.type==='CREATURE_MOVED'&&e.instanceId==='titan')).toEqual([0,1,2].map(fromSlot=>expect.objectContaining({type:'CREATURE_MOVED',fromSlot,toSlot:fromSlot+1})));
  });
  it('shows exact egg and seal counters and conceals opponent private eggs from trackers',()=>{
    const s=createCardPractice(eggId,22)!;
    const hand=s.players.player.hand[0];
    expect(getCardStatusItems({card:getCardDef(eggId),hand}).some(x=>x.id==='myr-egg')).toBe(true);
    s.players.ai.hand=[{cardId:eggId,instanceId:'private-ai',myrEgg:{initialTurns:18,remainingTurns:10}}];
    const board=placeMinionInSlot(s,'ai',getCardDef(eggId),'public-egg',3);board.myrEgg={initialTurns:10,remainingTurns:2};
    const sealed=s.players.ai.board[0]!;sealed.myrSeal={hp:3,attempts:2};
    const rows=getConditionTrackers(s);
    expect(rows.some(r=>r.key.includes('private-ai'))).toBe(false);
    expect(rows.find(r=>r.key==='myr-board-egg-public-egg')).toMatchObject({remaining:2,goal:10,progress:8});
    expect(rows.find(r=>r.key==='myr-seal-'+sealed.instanceId)).toMatchObject({remaining:2});
    const labels=myrOptions(['now','wait'],'jaw');expect(labels[1].en).toContain('6 owner turns');expect(labels[1].th).toContain('+12/+0');
  });
});
