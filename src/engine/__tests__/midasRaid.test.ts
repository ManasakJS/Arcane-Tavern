import {describe,expect,it} from 'vitest';
import {createMatch,dispatchAction} from '../reducer';
import {armMidasRaid,finishMidasRaidTurn,hasMidasRaid} from '../midasRaid';
import {applyDamage,placeMinionInSlot,resolveDeaths,resolveEffects} from '../effects';
import {getCardDef} from '../cardRegistry';

const volley='dec13-midas-045';
const citizen=getCardDef('dec13-midas-050');
function setup() {
  const s=createMatch({playerDeckId:'yellow_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:21}).state;
  Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',activePlayer:'player',turnNumber:5,timeOfDay:'DAY'});
  s.players.player.manaPool.YELLOW=s.players.player.maxManaPool.YELLOW=40;
  s.players.player.hand=[];
  s.players.player.resources.YELLOW=0;
  return s;
}
describe('Midas raid kill attribution',()=>{
  it('grants exactly two scrap for a lethal yellow spell cast, not for an ally or a nonlethal hit',()=>{
    const s=setup();
    const victim=placeMinionInSlot(s,'ai',citizen,'enemy',0);
    const ally=placeMinionInSlot(s,'player',citizen,'ally',0);
    s.players.player.hand.push({instanceId:'raid-in-hand',cardId:'dec13-midas-049'});
    const armed=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'raid-in-hand'}).state;
    expect(armed.players.player.midasRaidThroughTurn).toBe(s.turnNumber+2);
    // Keep the stage's first cast and its ordinary resource effect separate from the later trigger assertions.
    s.players.player.midasRaidThroughTurn=armed.players.player.midasRaidThroughTurn;
    const allyEvents:Parameters<typeof resolveDeaths>[1]=[];
    applyDamage(s,'player','raid',volley,{kind:'MINION',instanceId:ally.instanceId},5,allyEvents);
    resolveDeaths(s,allyEvents);
    expect(allyEvents.some(e=>e.type==='RESOURCE_GAINED'&&e.sourceCardId==='dec13-midas-049')).toBe(false);
    const afterAlly=s.players.player.resources.YELLOW;
    applyDamage(s,'player','raid',volley,{kind:'MINION',instanceId:victim.instanceId},1,[]);
    resolveDeaths(s,[]);
    expect(s.players.player.resources.YELLOW).toBe(afterAlly);
    s.players.player.hand.push({instanceId:'verify-volley',cardId:volley});
    const cmd={type:'PLAY_CARD',playerId:'player',instanceId:'verify-volley',
      target:{kind:'MINION',instanceId:victim.instanceId}} as const;
    const {state,events}=dispatchAction(s,cmd);
    s.players.player.midasRaidThroughTurn=undefined;
    const baseline=dispatchAction(s,cmd).state.players.player.resources.YELLOW;
    expect(state.players.player.resources.YELLOW).toBe(baseline+2);
    expect(events.some(e=>e.type==='RESOURCE_GAINED'&&e.color==='YELLOW'&&e.amount===2)).toBe(true);
  });
  it('covers direct destruction and expires before the fourth global turn, with no credit for a non-card death',()=>{
    const s=setup();
    armMidasRaid(s,'player',3,'GLOBAL');s.turnNumber=7;
    let victim=placeMinionInSlot(s,'ai',citizen,'first',0);
    const marks=resolveEffects(s,'player',getCardDef(volley),'spell',{kind:'MINION',instanceId:victim.instanceId},
      [],0,[{type:'DESTROY_MINION'}]);
    resolveDeaths(s,[],marks);
    expect(s.players.player.resources.YELLOW).toBe(2);
    victim=placeMinionInSlot(s,'ai',citizen,'status',0);
    victim.health=0;
    resolveDeaths(s,[]);
    expect(s.players.player.resources.YELLOW).toBe(2);
    s.turnNumber=8;
    expect(hasMidasRaid(s,'player')).toBe(false);
    victim=placeMinionInSlot(s,'ai',citizen,'expired',0);
    applyDamage(s,'player','raid',volley,{kind:'MINION',instanceId:victim.instanceId},10,[]);
    resolveDeaths(s,[]);
    expect(s.players.player.resources.YELLOW).toBe(2);
  });
  it('credits a mixed card only when its printed Yellow pips strictly exceed all other colors',()=>{
    const s=setup();
    armMidasRaid(s,'player',3,'GLOBAL');
    for (const [cardId,expected] of [['chronomech_scout',0],['ex-multi-025',2]] as const) {
      const victim=placeMinionInSlot(s,'ai',citizen,'victim:'+cardId,0);
      applyDamage(s,'player','spell',cardId,{kind:'MINION',instanceId:victim.instanceId},10,[]);
      resolveDeaths(s,[]);
      expect(s.players.player.resources.YELLOW).toBe(expected);
    }
  });
  it('can instead expire on owner-turn counting without draining time during the opponent’s turn',()=>{
    const s=setup();
    armMidasRaid(s,'player',3,'OWNER');
    for(let i=0;i<3;i++){
      expect(hasMidasRaid(s,'player')).toBe(true);
      finishMidasRaidTurn(s,'ai');
      expect(s.players.player.midasRaidOwnerTurns).toBe(3-i);
      finishMidasRaidTurn(s,'player');
    }
    expect(hasMidasRaid(s,'player')).toBe(false);
  });
});
