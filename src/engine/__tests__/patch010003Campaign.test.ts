import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {buffCreature, placeMinionInSlot, resolveEffects, resolveDeaths, startTurn} from '../effects';
import {dispatchAction} from '../reducer';
import {chooseMyr, eggId, myrStart, noteAmber} from '../millionYearCampaign';
import type {GameEvent} from '../events';

const fieldId='million-year-003', amberId='million-year-004';
const egg='dec11-grn-hydra-egg',hydra='dec11-grn-hydra-one-head';
function game(card:string,seed=1) {
  const s=createCardPractice(card,seed)!;
  for(const p of Object.values(s.players)){p.board.fill(null);p.field=null;p.hand=[];p.deck=[];p.graveyard=[];p.altars=[null,null,null];}
  return s;
}
function field(seed=1) {
  const s=game(fieldId,seed);
  s.players.player.hand.push({instanceId:'field',cardId:fieldId});
  return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'field'}).state;
}
function chooseField(s:ReturnType<typeof field>,choice:'time'|'hand'|'fossil') {
  const events:GameEvent[]=[];
  chooseMyr(s,{owner:'player',cardId:fieldId,source:'field',kind:'field-action',options:[choice]},choice,events);
  return events.find((e):e is Extract<GameEvent,{type:'MILLION_YEAR_RESOLVED'}>=>e.type==='MILLION_YEAR_RESOLVED');
}
describe('Patch 0.10003 campaign and green',()=>{
  it('Jurassic no longer accelerates merely by casting a Green-Gray card',()=>{
    const s=field(),p=s.players.player;
    p.hand=[{cardId:eggId,instanceId:'egg',myrEgg:{initialTurns:8,remainingTurns:7}},{cardId:'million-year-042',instanceId:'cast'}];
    const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}).state;
    expect(r.players.player.hand.find(c=>c.instanceId==='egg')?.myrEgg?.remainingTurns).toBe(7);
  });
  it('Jurassic time bonus pays another 45 seconds only when affordable, advances twice more and adds four Green resources',()=>{
    let bonusCaseSeen=false;
    for(let seed=1;seed<=100&&!bonusCaseSeen;seed++){
      const s=field(seed),p=s.players.player;
      s.clock.remainingMs.player=200000;p.resources.GREEN=0;p.hand=[{cardId:eggId,instanceId:'egg',myrEgg:{initialTurns:8,remainingTurns:7}}];
      const e=chooseField(s,'time');
      if(e?.bonus!=='GREEN')continue;
      expect(s.clock.remainingMs.player).toBe(110000);
      expect(p.resources.GREEN).toBe(4);
      expect(p.hand[0].myrEgg?.remainingTurns).toBe(4);
      const short=field(seed);short.clock.remainingMs.player=60000;short.players.player.resources.GREEN=0;
      short.players.player.hand=[{cardId:eggId,instanceId:'egg',myrEgg:{initialTurns:8,remainingTurns:7}}];
      expect(chooseField(short,'time')?.bonus).toBeUndefined();
      expect(short.clock.remainingMs.player).toBe(15000);
      expect(short.players.player.hand[0].myrEgg?.remainingTurns).toBe(6);
      expect(short.players.player.resources.GREEN).toBe(0);
      bonusCaseSeen=true;
    }
    expect(bonusCaseSeen).toBe(true);
  });
  it('Jurassic Green bonus charges exactly ten more and awards resin, not extra graveyard Amber',()=>{
    let bonusCaseSeen=false;
    for(let seed=1;seed<=100&&!bonusCaseSeen;seed++){
      const s=field(seed),p=s.players.player;
      p.resources.GREEN=20;p.hand=[{cardId:'million-year-034',instanceId:'dinosaur'}];
      if(chooseField(s,'hand')?.bonus!=='RESIN')continue;
      expect(p.resources.GREEN).toBe(0);
      expect(p.hand[0]).toMatchObject({handAttackBonus:2,handHealthBonus:2});
      expect(p.hand[1].cardId).toBe('million-year-047');
      expect(p.graveyard).toHaveLength(0);
      const short=field(seed);short.players.player.resources.GREEN=10;short.players.player.hand=[{cardId:'million-year-034',instanceId:'dinosaur'}];
      expect(chooseField(short,'hand')?.bonus).toBeUndefined();
      expect(short.players.player.hand[0]).toMatchObject({handAttackBonus:1,handHealthBonus:1});
      expect(short.players.player.hand).toHaveLength(1);
      bonusCaseSeen=true;
    }
    expect(bonusCaseSeen).toBe(true);
  });
  it('Jurassic fossil bonus gives Amber Feast without spending additional Amber or adding time',()=>{
    let bonusCaseSeen=false;
    for(let seed=1;seed<=100&&!bonusCaseSeen;seed++){
      const s=field(seed),p=s.players.player;
      const before=s.clock.remainingMs.player;
      p.graveyard=Array.from({length:5},(_,i)=>({cardId:'million-year-041',instanceId:'amber'+i}));
      if(chooseField(s,'fossil')?.bonus!=='FEAST')continue;
      expect(p.graveyard).toHaveLength(1);
      expect(p.hand.some(c=>c.cardId==='million-year-025')).toBe(true);
      expect(s.clock.remainingMs.player).toBe(before);
      bonusCaseSeen=true;
    }
    expect(bonusCaseSeen).toBe(true);
  });
  it('Amber thresholds preserve remainder, cross level 6 and buff only allied Dinosaurs +1/+2',()=>{
    const s=game(amberId),p=s.players.player;
    p.myrAmber={last:180000,time:0,green:0,level:8,started:true};s.clock.remainingMs.player=99000;
    const d=placeMinionInSlot(s,'player',getCardDef('million-year-034'),'d',0);
    const enemy=placeMinionInSlot(s,'ai',getCardDef('million-year-034'),'enemy',0);
    const initial={a:d.attack,h:d.maxHealth},other={a:enemy.attack,h:enemy.maxHealth};
    p.hand=[{cardId:'million-year-034',instanceId:'held'}];
    noteAmber(s,'player',16,[]);
    expect(p.myrAmber).toMatchObject({time:1000,green:1,level:6});
    expect(d.attack-initial.a).toBe(1);expect(d.maxHealth-initial.h).toBe(2);
    expect(enemy.attack).toBe(other.a);expect(enemy.maxHealth).toBe(other.h);
    expect(p.hand[0]).toMatchObject({handAttackBonus:1,handHealthBonus:2});
  });
  it('Altar retains independent resin instances, releases each only at its own due owner turn',()=>{
    let s=game('million-year-047');
    s.players.player.hand=[{cardId:'million-year-047',instanceId:'a'},{cardId:'million-year-047',instanceId:'b'}];
    s=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'a'}).state;
    const initial=s.turnNumber;
    for(const side of ['player','ai'] as const)s.players[side].deck=Array.from({length:8},(_,i)=>({cardId:'million-year-042',instanceId:side+i}));
    s.turnNumber=initial+1;s.activePlayer='ai';startTurn(s,'ai',[]);
    s.turnNumber=initial+2;s.activePlayer='player';startTurn(s,'player',[]);s.turnStep='MAIN_1';
    s=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'b'}).state;
    expect(s.players.player.altars?.filter(Boolean).map(a=>a?.instanceId)).toEqual(['a','b']);
    for(let i=3;i<=6;i++){
      s.turnNumber=initial+i;s.activePlayer=i%2?'ai':'player';startTurn(s,s.activePlayer,[]);
      // startTurn may settle during action; generic dispatch also settles altar completion
      const p=s.players.player;
      expect(p.graveyard.filter(c=>c.cardId==='million-year-041')).toHaveLength(i<4?0:i<6?6:12);
    }
    expect(s.players.player.scheduledBlueEffects?.some(e=>e.cardId==='million-year-047')).toBe(false);
  });
  it('Diplodocus follows the enemy instance and never hits its replacement',()=>{
    const s=game('million-year-038');
    const d=placeMinionInSlot(s,'player',getCardDef('million-year-038'),'d',0);
    const v=placeMinionInSlot(s,'ai',getCardDef('million-year-034'),'victim',0);
    v.health=v.maxHealth=20;v.armor=0;
    resolveEffects(s,'player',getCardDef(d.cardId),d.instanceId,{kind:'MINION',instanceId:v.instanceId},[],0,[{type:'MYR',num:38,mode:'DELAY'}]);
    s.players.ai.board[0]=null;
    const replacement=placeMinionInSlot(s,'ai',getCardDef('million-year-034'),'replacement',0);replacement.health=replacement.maxHealth=20;replacement.armor=0;
    myrStart(s,'player',[]);
    expect(replacement.health).toBe(20);
  });
  it.each([1,2])('Hydra Egg hatches immediately when ATK reaches at least one (delta %i), on either side',delta=>{
    for(const side of ['player','ai'] as const){
      const s=game(egg),p=s.players[side],events:GameEvent[]=[];
      const e=placeMinionInSlot(s,side,getCardDef(egg),'incubating',0);
      buffCreature(s,e,delta,0,false,undefined,events);
      expect(p.board[0]).toMatchObject({instanceId:'incubating',cardId:hydra,baseAttack:1,attack:1,baseHealth:1,health:1,createdToken:true});
      expect(p.graveyard).toHaveLength(0);
      expect(events.some(e=>e.type==='FINAL_TRIGGER_FIRED')).toBe(false);
    }
  });
  it('Unhatched Hydra Egg death no longer creates a token; One-Headed Hydra costs one Green',()=>{
    const s=game(egg),p=s.players.player,events:GameEvent[]=[];
    const e=placeMinionInSlot(s,'player',getCardDef(egg),'incubating',0);e.health=0;
    resolveDeaths(s,events);
    expect(p.graveyard.some(c=>c.cardId===hydra)).toBe(false);
    expect(getCardDef(hydra)).toMatchObject({cost:1,manaCost:{colored:{GREEN:1},generic:0},collectible:false});
  });
  it('Mega Raptor applies six independently rolled Bleeding stacks only to foes with one-third ATK damage',()=>{
    const s=game('million-year-token-megaraptor');
    const r=placeMinionInSlot(s,'player',getCardDef('million-year-token-megaraptor'),'raptor',0);
    r.attack=9;
    const ally=placeMinionInSlot(s,'player',getCardDef('million-year-034'),'ally',1);
    for(let i=0;i<7;i++){const m=placeMinionInSlot(s,'ai',getCardDef('million-year-034'),'enemy'+i,i);m.health=m.maxHealth=50;m.armor=0;}
    const events:GameEvent[]=[];
    resolveEffects(s,'player',getCardDef(r.cardId),r.instanceId,undefined,events);
    expect(ally.statuses.bleeding).toBe(0);
    expect(events.filter(e=>e.type==='STATUS_APPLIED'&&e.status==='bleeding')).toHaveLength(6);
    for(const m of s.players.ai.board)expect(m?.statuses.bleedingDamage?.every(d=>d===3)??true).toBe(true);
  });
});
