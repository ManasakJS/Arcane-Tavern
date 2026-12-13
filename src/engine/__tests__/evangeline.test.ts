import {describe,expect,it} from 'vitest';
import {createMatch,dispatchAction,getCardDef,withInstanceManaCost,canPlayCard} from '..';
import {applyDamage,applyStatus,placeMinionInSlot,startTurn} from '../effects';
import {syncEvangelineForms} from '../purpleEvangeline';
import {projectStateForSeat} from '../../../server/projection';
const i=(n:number)=>'dec13-purple-'+String(n).padStart(3,'0');
const prince='dec12-black-086',maid='dec12-black-044';
function game(){
  const {state:s}=createMatch({playerDeckId:'variant_black_manor',aiDeckId:'green_deck',aiDifficulty:'normal',seed:30});
  s.phase='PLAYING';s.activePlayer='player';s.turnStep='MAIN_1';
  s.players.player.manaPool.BLACK=40;s.players.player.hand=[];s.players.player.deck=[];s.players.player.graveyard=[];
  return s;
}
function cast(s:ReturnType<typeof game>,n:number,more:object={}){
  const instanceId='test:'+n+':'+s.nextInstanceNum;
  s.players.player.hand.push({cardId:i(n),instanceId});
  return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId,...more});
}
const cost=(s:ReturnType<typeof game>,id=i(1))=>withInstanceManaCost(getCardDef(id),{fixedManaPip:undefined},s,'player').cost;
describe('Evangeline and the Manor',()=>{
  it('cost counts only our qualifying zones, permits >40, and layers expire individually on our starts',()=>{
    let s=game();
    const wife={cardId:i(1),instanceId:'wife'};
    s.players.player.deck.push(wife);
    s.players.ai.hand=[{cardId:maid,instanceId:'enemy-maid'}];
    expect(cost(s)).toBe(30);
    s=cast(s,13).state;
    expect(cost(s)).toBe(60);
    expect(cost(projectStateForSeat(s,'player'))).toBe(60);
    s.turnNumber++;s.activePlayer='ai';startTurn(s,'ai',[]);
    expect(cost(s)).toBe(60);
    s.turnNumber++;s.activePlayer='player';startTurn(s,'player',[]);s.turnStep='MAIN_1';
    s.players.player.manaPool.BLACK=40;
    s=cast(s,14).state;
    expect(s.players.player.evangelineCostTurns).toEqual([9,10]);
    expect(cost(s)).toBe(120);
    s.players.player.evangelineCostTurns=[1,2];
    s.turnNumber++;startTurn(s,'player',[]);
    expect(cost(s)).toBe(60);
    s.turnNumber++;startTurn(s,'player',[]);
    expect(cost(s)).toBe(30);
  });
  it('applies uncapped reductions and increases together before clamping the cost',()=>{
    const s=game();
    s.players.player.deck=Array.from({length:35},(_,n)=>({cardId:n<4?maid:i(3),instanceId:'support'+n}));
    expect(cost(s)).toBe(3);
    s.players.player.evangelineCostTurns=[9,10];
    expect(cost(s)).toBe(12);
  });
  it('the other spell effects still run if our Evangeline is absent',()=>{
    const s=game();s.players.player.hand.push({cardId:maid,instanceId:'maid'});
    s.players.player.deck.push({cardId:prince,instanceId:'prince'});
    const result=cast(s,13).state.players.player;
    expect(result.hand.map(c=>c.cardId)).toEqual([prince]);expect(result.deck.map(c=>c.cardId)).toEqual([maid]);
    expect(result.evangelineCostTurns).toBeUndefined();
  });
  it('head maid performs ETB, using deck first and granting +2 HP only to grave copies',()=>{
    const s=game();
    s.players.player.deck=[{cardId:i(3),instanceId:'d'}];
    s.players.player.graveyard=[{cardId:i(3),instanceId:'g',handHealthBonus:1}];
    const p=cast(s,4,{slotIndex:0}).state.players.player;
    expect(p.hand).toMatchObject([{instanceId:'d'},{instanceId:'g',handHealthBonus:3}]);
    expect(p.hand[0].handHealthBonus).toBeUndefined();
  });
  it('the resignation locks final prices and removes maids in all four zones without requiring Evangeline',()=>{
    const s=game(), p=s.players.player;
    p.deck=[{cardId:prince,instanceId:'val'},{cardId:maid,instanceId:'deck-maid'}];
    p.graveyard=[{cardId:maid,instanceId:'grave-maid'}];p.hand=[{cardId:maid,instanceId:'hand-maid'}];
    p.evangelineCostTurns=[10,5];p.evangelineMaidDiscount=7;
    placeMinionInSlot(s,'player',getCardDef(maid),'field-maid',0);
    const next=cast(s,38).state;
    expect(next.players.player.exiledCards?.filter(c=>c.cardId===maid)).toHaveLength(4);
    expect(cost(next)).toBe(30);expect(cost(next,prince)).toBe(90);
    expect(next.players.player.evangelineCostTurns).toBeUndefined();
  });
  it('same creature changes to day and back, preserving damage and instance and without firing ETB',()=>{
    const s=game();s.timeOfDay='DAY';
    const out=cast(s,1,{slotIndex:0});
    expect(out.events.some(e=>e.type==='BATTLECRY_TRIGGERED')).toBe(false);
    const next=out.state,m=next.players.player.board[0]!;
    expect(m).toMatchObject({cardId:i(2),baseAttack:10,baseHealth:10});
    const ref={kind:'MINION',instanceId:m.instanceId} as const;
    applyDamage(next,'ai',undefined,undefined,ref,3,[]);
    m.attack+=2;next.timeOfDay='NIGHT';
    expect(syncEvangelineForms(next)).toBe(true);
    expect(m).toMatchObject({cardId:i(1),attack:22,health:17});
    applyStatus(next,'ai',ref,'burn',3,[]);
    applyStatus(next,'ai',ref,'poison',3,[]);
    expect(m.statuses.burn).toBe(0);expect(m.statuses.poison).toBe(0);
    next.timeOfDay='DAY';expect(syncEvangelineForms(next)).toBe(true);expect(m).toMatchObject({cardId:i(2),attack:12,health:7});
  });
  it('coffin adds 10 permanent Purple cost to the returned real Valerian',()=>{
    const s=game();
    placeMinionInSlot(s,'player',getCardDef(prince),'prince-on-field',0);
    const r=cast(s,37).state;
    const val=r.players.player.deck.find(c=>c.instanceId==='prince-on-field');
    expect(val?.coloredManaDiscount?.BLACK).toBe(-10);expect(r.players.player.board[0]).toBeNull();
  });
  it('boundaries do not permit playing the human form as a standalone card',()=>{
    const s=game();s.players.player.hand=[{cardId:i(2),instanceId:'human'}];
    expect(canPlayCard(s,'player','human').valid).toBe(false);
  });
});
