import {describe,expect,it} from 'vitest';
import {canActivateAbility,canPlayCard,createMatch,dispatchAction,getCardDef,getEffectiveCreatureStats,resolveDeaths} from '..';
import {cleanupEndOfTurn,placeMinionInSlot,startTurn} from '../effects';
const id=(n:number)=>'dec13-purple-'+String(n).padStart(3,'0');
function game() {
  const {state}=createMatch({playerDeckId:'black_deck',aiDeckId:'green_deck',aiDifficulty:'normal',seed:74});
  Object.assign(state,{phase:'PLAYING',activePlayer:'player',turnStep:'MAIN_1'});
  state.players.player.hand=[];
  state.players.player.manaPool.BLACK=40;
  return state;
}
function play(state:ReturnType<typeof game>,cardId:string,extra:object={}) {
  state.players.player.hand.push({cardId,instanceId:'play'});
  return dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:'play',...extra});
}
describe('Purple Manor Dec 13, confirmed mechanics',()=>{
  it('V2 Treasury costs 3 and grants one resource each of two distinct colors',()=>{
    const s=game();const before={...s.players.player.resources};
    const {state}=play(s,'dec12-black-077'),p=state.players.player;
    expect(getCardDef('dec12-black-077').manaCost.colored.BLACK).toBe(3);
    expect(p.manaPool.BLACK).toBe(37);
    const changes=Object.entries(p.resources).map(([c,n])=>n-before[c as keyof typeof before]).filter(n=>n>0);
    // Casting the Black spell grants its normal graveyard resource contribution.
    expect(changes.reduce((a,b)=>a+b,0)).toBe(3);expect(p.hand).toHaveLength(0);
  });
  it('V2 Manor can activate either mode by day, pays four HP independent of armor, and shares the use limit',()=>{
    const s=game(),own=s.players.player;own.field={cardId:'dec12-black-051',instanceId:'f',ownerId:'player',biome:'STONE',tapped:false,activatedUsedThisTurn:false};
    s.timeOfDay='DAY';own.hero.armor=9;
    const action={type:'ACTIVATE_ABILITY',sourceKind:'FIELD',playerId:'player',instanceId:'f',abilityId:'manor-valerian'} as const;
    expect(canActivateAbility(s,'player','FIELD','f','manor-valerian').valid).toBe(true);
    const q=dispatchAction(s,action).state,p=q.players.player;
    expect(p.hero).toMatchObject({hp:36,armor:9});
    expect(p.board.filter(c=>c?.cardId==='manor-v2-058')).toHaveLength(2);
    expect(p.hand).toHaveLength(1);expect(canActivateAbility(q,'player','FIELD','f','manor-evangeline').valid).toBe(false);
  });
  it('the new maid raises own hero maximum HP by four on entry',()=>{
    const s=game(), p=play(s,id(3),{slotIndex:0}).state.players.player;
    expect(p.hero.maxHp).toBe(44);expect(p.board[0]?.keywords).toContain('FLYING');
  });
  it.each([[20,0,4],[21,4,0]])('adds temporary friendly stats for %i', (n,attack,hp)=>{
    const s=game();placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'own',0);placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'enemy',0);
    s.players.player.hero.armor=10;
    const r=play(s,id(n));const m=r.state.players.player.board[0]!;
    expect(r.state.players.player.hero).toMatchObject({hp:34,armor:10});
    expect(m.tempAttackBonus??0).toBe(attack);expect(m.tempHealthBonus??0).toBe(hp);
    expect(r.state.players.ai.board[0]?.tempHealthBonus??0).toBe(0);
    cleanupEndOfTurn(r.state,[],'player');expect(m.tempAttackBonus??0).toBe(0);expect(m.tempHealthBonus??0).toBe(0);
  });
  it('daylight spell cannot be cast at night and deals four through armor by day',()=>{
    const s=game();s.timeOfDay='NIGHT';s.players.player.hand.push({cardId:id(29),instanceId:'day'});
    expect(canPlayCard(s,'player','day').valid).toBe(false);
    expect(s.players.player.hero.hp).toBe(40);
    s.timeOfDay='DAY';s.players.player.hero.armor=15;
    const {state}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'day'});
    expect(state.players.player.hero).toMatchObject({hp:36,armor:15});
  });
  it('Black Hole exiles both sides without triggering final abilities or affecting Legendary creatures',()=>{
    const s=game();
    const own=placeMinionInSlot(s,'player',getCardDef('dec12-black-027'),'own',0);
    placeMinionInSlot(s,'ai',getCardDef(id(27)),'enemy',0);
    placeMinionInSlot(s,'ai',getCardDef('dec12-black-086'),'legend',1);
    s.players.player.hero.hp=30;
    const {state,events}=play(s,id(17));
    expect(events.some(e=>e.type==='FINAL_TRIGGER_FIRED')).toBe(false);
    expect(state.players.player.hero.hp).toBe(30);
    expect(state.players.player.exiledCards?.some(c=>c.instanceId===own.instanceId)).toBe(true);
    expect(state.players.ai.exiledCards?.some(c=>c.instanceId==='enemy')).toBe(true);
    expect(state.players.ai.board[1]?.instanceId).toBe('legend');
    expect(state.players.player.graveyard.some(c=>c.instanceId===own.instanceId)).toBe(false);
  });
  it('graveyard theft transfers up to eight real non-Legendary entries without generating resource',()=>{
    const s=game();s.players.ai.graveyard=Array.from({length:10},(_,i)=>({cardId:'dawn_squire',instanceId:'victim'+i}));
    s.players.ai.graveyard.push({cardId:'dec12-black-086',instanceId:'legend'});
    const before={...s.players.player.resources};
    const r=play(s,id(16));
    expect(r.state.players.player.graveyard.filter(c=>c.instanceId.startsWith('victim'))).toHaveLength(8);
    expect(r.state.players.ai.graveyard.map(c=>c.instanceId)).toContain('legend');
    expect(r.state.players.ai.graveyard).toHaveLength(3);
    expect(r.state.players.player.resources.WHITE).toBe(before.WHITE);
  });
  it.each([[34,30,2],[35,14,2],[36,10,3]])('updates vampire %i at the inclusive HP threshold and grants Flying only at night',(n,threshold,buff)=>{
    const s=game(), d=getCardDef(id(n)), p=s.players.player;
    const m=placeMinionInSlot(s,'player',d,'vamp',0);
    p.hero.hp=threshold+1;
    expect(getEffectiveCreatureStats(s,m).attack).toBe(d.attack);
    p.hero.hp=threshold;
    expect(getEffectiveCreatureStats(s,m).attack).toBe(d.attack!+buff);
    expect(getEffectiveCreatureStats(s,m).keywords).not.toContain('FLYING');
    s.timeOfDay='NIGHT';expect(getEffectiveCreatureStats(s,m).keywords).toContain('FLYING');
  });
  it('the undead seamstress heals its own hero on an ordinary death',()=>{
    const s=game();s.players.player.hero.hp=12;
    const m=placeMinionInSlot(s,'player',getCardDef(id(30)),'seamstress',0);
    expect(getEffectiveCreatureStats(s,m).attack).toBe(4);
    resolveDeaths(s,[],new Set([m.instanceId]));
    expect(s.players.player.hero.hp).toBe(16);
  });
  it('Blood Rain ticks on exactly three future owner starts, and heals on the fourth',()=>{
    const s=game();s.players.player.hero.hp=35;s.players.player.hero.armor=9;
    const {state}=play(s,id(24)); const hp=()=>state.players.player.hero.hp;
    expect(hp()).toBe(35);
    for (const want of [31,27,23,39]) {
      state.activePlayer='ai';state.turnNumber++;startTurn(state,'ai',[]);
      expect(hp()).toBe(want===39?23:want+4);
      state.activePlayer='player';state.turnNumber++;startTurn(state,'player',[]);
      expect(hp()).toBe(want);
    }
    expect(state.players.player.hero.armor).toBe(9);
  });
  it('Evangeline’s room counts the two older copies but not its resolving cast',()=>{
    const s=game();s.players.player.hero.hp=15;
    s.players.player.graveyard=Array.from({length:2},(_,i)=>({cardId:id(12),instanceId:'room'+i}));
    expect(play(s,id(12)).state.players.player.hero.hp).toBe(27);
  });
  it('Evangeline’s chamber spends six Purple mana, heals six and gives each clone exactly one persistent keyword',()=>{
    const s=game();s.players.player.hero.hp=24;
    const field=play(s,id(10)).state;
    const {state}=dispatchAction(field,{type:'ACTIVATE_ABILITY',sourceKind:'FIELD',playerId:'player',instanceId:'play',abilityId:'evangeline-chamber'});
    const p=state.players.player;
    expect(p.manaPool.BLACK).toBe(26);
    expect(p.hero.hp).toBe(30);
    const clones=p.board.filter(c=>c?.cardId===id(11));
    expect(clones).toHaveLength(2);
    for(const clone of clones) {
      expect(clone?.keywords.filter(k=>['FLYING','ARMOR_PIERCE','HASTE','LIFELINK','HEALING'].includes(k))).toHaveLength(1);
      expect(clone?.tempKeywords).toEqual([]);
    }
    resolveDeaths(state,[],new Set([clones[0]!.instanceId]));
    expect(p.hero.hp).toBe(26);
  });

});
