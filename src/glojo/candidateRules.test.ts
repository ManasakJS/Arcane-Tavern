import { getBoardSlotPairOptions } from '../engine/validation';
import { describe, expect, it } from 'vitest';
import candidates from '../data/glojo-cards.json';
import {
  createEmptyManaPool, createEmptyStatuses, createMatch, dispatchAction, getCardDef, placeMinionInSlot, resolveDeaths, getAllCards, getAdjacentMoveSlots, getMultiCreatureSelections,
  type GameState, type MinionInstance, type TargetRef,
} from '@/engine';

function makeState():GameState {
  const created=createMatch({playerDeckId:'yellow_deck',aiDeckId:'black_deck',seed:8,aiDifficulty:'normal'}).state;
  const heroPool=Object.fromEntries(Object.keys(createEmptyManaPool()).map(color=>[color,20])) as GameState['players']['player']['manaPool'];
  const card=getCardDef('iron_golem');
  const minion=(ownerId:'ai'|'player'):MinionInstance=>({
    instanceId:`test-${ownerId}`,cardId:card.id,ownerId,slotIndex:2,attack:4,health:6,maxHealth:6,baseAttack:4,baseHealth:6,armor:0,
    keywords:[],tempAttackBonus:0,tempHealthBonus:0,tempKeywords:[],statuses:createEmptyStatuses(),
    tapped:false,summoningSickness:false,activatedUsedThisTurn:false,
  });
  created.phase='PLAYING';
  created.turnStep='MAIN_1';
  created.timeOfDay='DAY';
  created.firstPlayer=created.activePlayer='player';
  created.players.player.manaPool=heroPool;
  created.players.player.maxManaPool={...heroPool};
  created.players.player.board[2]=minion('player');
  created.players.ai.board[2]=minion('ai');
  created.players.player.hero.hp=25;
  return created;
}

describe('GLOJO cards are castable in the integrated engine',()=>{
  it.each(candidates.filter(x=>x.collectible && !('retired' in x && x.retired)))('can cast $id in the integrated registry',({id})=>{
    const card=getCardDef(id);
    const s=makeState();
    if (card.graveResourceCost) s.players.player.resources[card.graveResourceCost.color] = card.graveResourceCost.amount;
    s.players.player.hand=[{instanceId:'card-to-test',cardId:id}];
    if(card.effects.some(e=>e.type==='MIDAS_REDEPLOY'))
      placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'second-relocate',4);
    if(card.effects.some(e=>e.type==='HYDRA_GRAVE_DAMAGE'))
      s.players.player.graveyard=[{instanceId:'candidate-hydra',cardId:'dec11-grn-hydra-one-head'}];
    let target:TargetRef|undefined;
    if(card.targetRequirement==='ENEMY_MINION'||card.targetRequirement==='ANY_MINION')target={kind:'MINION',instanceId:'test-ai'};
    if(card.targetRequirement==='FRIENDLY_MINION')target={kind:'MINION',instanceId:'test-player'};
    if(card.targetRequirement==='ANY')target={kind:'HERO',playerId:'ai'};
    if(card.targetRequirement==='FRIENDLY')target={kind:'HERO',playerId:'player'};
    const filter=card.creatureTargetFilter;
    if(filter && target?.kind==='MINION') {
      const side=target.instanceId==='test-ai' ? 'ai' : 'player';
      const minion=s.players[side].board[2]!;
      if(filter.maxCurrentHp!==undefined) minion.health=Math.min(minion.health,filter.maxCurrentHp);
      if(filter.minAttack!==undefined) minion.attack=Math.max(minion.attack,filter.minAttack);
      if(filter.damaged) minion.health=Math.min(minion.health,minion.maxHealth-1);
      if(filter.adjacentFriendly) s.players[side].board[3]={...minion,instanceId:'test-adjacent-neighbor',slotIndex:3,statuses:{...minion.statuses}};
      if(filter.atMostHalfHp) minion.health=Math.min(minion.health,Math.floor(minion.maxHealth/2));
      if(filter.requiredStatus) minion.statuses[filter.requiredStatus]=1;
      if(filter.requiredAnyStatuses?.length) minion.statuses[filter.requiredAnyStatuses[0]]=1;
      if(filter.requiredKeyword) minion.keywords.push(filter.requiredKeyword);
      if(filter.hasActivatedAbility) minion.cardId='astral_scholar';
      if(filter.maxPrintedCost!==undefined) minion.cardId='glo-yel-001';
      if(filter.tapped) minion.tapped=true;
      if(filter.noArmor) minion.armor=0;
      if(filter.center) {s.players[side].board[2]=null;minion.slotIndex=3;s.players[side].board[3]=minion;}
      if(filter.flank) {s.players[side].board[2]=null;minion.slotIndex=0;s.players[side].board[0]=minion;}
      if(filter.declaredAttacker) {
        s.activePlayer='ai';s.turnStep='COMBAT_TRICKS';
        s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:[minion.instanceId],blockers:{[minion.instanceId]:[]},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
      }
    }
    if(card.castWindow==='COMBAT_TRICKS' && s.turnStep!=='COMBAT_TRICKS') {
      s.activePlayer='ai';s.turnStep='COMBAT_TRICKS';
      s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:['test-ai'],blockers:{'test-ai':['test-player']},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
    }
    if (card.minEnemyBoardLead) s.players.ai.board[3]={...s.players.ai.board[2]!,instanceId:'extra-opponent',slotIndex:3};
    const multi=card.multiCreatureTargets;
    if (multi?.orderedRoles?.primary.filter?.requiredStatus) s.players.ai.board[2]!.statuses[multi.orderedRoles.primary.filter.requiredStatus]=1;
    const grown=s.players[card.targetRequirement==='FRIENDLY_MINION'?'player':'ai'];
    if(multi) {
      const first=grown.board[2]!;
      if(first) {
        for(let i=1;i<Math.max(multi.min,card.minEnemyAttackers??1,1+(multi.minEnemyBoardLead??0),2);i++) {
          const id=`test-extra-${i}`;
          grown.board[2+i]={...first,instanceId:id,slotIndex:2+i,statuses:{...first.statuses}};
          if(s.combat?.attackers.includes(first.instanceId)) {
            s.combat.attackers.push(id);
            s.combat.blockers[id]=[];
          }
        }
      }
    }
    const selection=multi ? getMultiCreatureSelections(s,'player','card-to-test')[0] : undefined;
    const adjacent=card.effects.some(e=>e.type==='MOVE_CREATURE_ADJACENT')&&target ? getAdjacentMoveSlots(s,target,card)[0] : undefined;
    const result=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'card-to-test',...(multi?{targets:selection}:card.boardSlotPair ? {boardSlotPair:getBoardSlotPairOptions('player',card.boardSlotPair)[0]} : {target}),
      ...(card.cleanseModes?{castMode:card.cleanseModes[0].status}:{}),
      ...(card.type==='CREATURE'?{slotIndex:3}:adjacent!==undefined?{slotIndex:adjacent}:{})});
    expect(result.state.players.player.hand.some(c=>c.instanceId==='card-to-test')).toBe(false);
    const eventState=result.state.pendingBoardKeepChoice?.outcome==='HYDRA_GRAVE'?
      dispatchAction(result.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['candidate-hydra']}) : result;
    expect(eventState.events.some(e=>e.type===(card.type==='CREATURE'?'MINION_SUMMONED':card.type==='FIELD'?'FIELD_PLAYED':'SPELL_CAST'))).toBe(true);
  });
});

describe('GLOJO production effect outcomes',()=>{
  const ref=(instanceId:string): TargetRef & {kind:'MINION'}=>({kind:'MINION',instanceId});
  function spell(s:GameState,id:string,args:Partial<Extract<import('@/engine').GameAction,{type:'PLAY_CARD'}>>={}) {
    s.players.player.hand.unshift({cardId:id,instanceId:'spell'});
    return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell',...args});
  }
  function choose(state:GameState,playerId:'player'|'ai', ...instanceIds:string[]) {
    return dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId,instanceIds});
  }
  const creature=(s:GameState, side:'player'|'ai', id:string, slot:number, overrides:Partial<MinionInstance>={})=>
    s.players[side].board[slot]={...s.players[side].board[2]!,...overrides,instanceId:id,slotIndex:slot,statuses:{...createEmptyStatuses(),...overrides.statuses}};

  it('returns only the highest-ATK non-token on both sides, and rejects a non-max target',()=>{
    const s=makeState();
    creature(s,'ai','larger',3,{attack:7});
    creature(s,'ai','best-token',4,{cardId:'glo-tok-grn-hydra-6',attack:20});
    const begun=spell(s,'glo-ctl-blu-15').state;
    const pending=choose(begun,'player','test-player').state;
    expect(pending.players.player.board[2]?.instanceId).toBe('test-player');
    expect(()=>choose(pending,'ai','test-ai')).toThrow();
    expect(()=>choose(pending,'ai','best-token')).toThrow();
    const after=choose(pending,'ai','larger').state;
    expect(after.players.ai.hand.some(c=>c.instanceId==='larger')).toBe(true);
    expect(after.players.ai.board[4]?.instanceId).toBe('best-token');
    expect(after.players.player.hand.some(c=>c.instanceId==='test-player')).toBe(true);
  });

  it('protects each seat’s independently selected creature from the Red board impact',()=>{
    const s=makeState();
    creature(s,'player','ally-extra',3);
    creature(s,'ai','enemy-extra',3);
    const paused=spell(s,'glo-ctl-red-15').state;
    const a=choose(paused,'player','test-player').state;
    expect(a.players.player.board[3]?.health).toBe(6);
    const b=choose(a,'ai','enemy-extra').state;
    expect(b.players.player.board[2]?.health).toBe(6);
    expect(b.players.player.board[3]).toBeNull();
    expect(b.players.ai.board[2]).toBeNull();
    expect(b.players.ai.board[3]?.health).toBe(6);
  });

  it('gives a qualifying enemy both bottom-deck order choices and obeys that order',()=>{
    const s=makeState();
    creature(s,'ai','second',3,{attack:5});
    creature(s,'ai','outside-pair',4,{attack:9});
    const paused=spell(s,'glo-clr-wht-02',{boardSlotPair:{side:'ai',startIndex:2}}).state;
    expect(paused.pendingBoardKeepChoice?.playerId).toBe('ai');
    expect(()=>choose(paused,'ai','second','outside-pair')).toThrow();
    const done=choose(paused,'ai','second','test-ai').state;
    expect(done.players.ai.deck.slice(-2).map(c=>c.instanceId)).toEqual(['second','test-ai']);
    expect(done.players.ai.board[4]?.instanceId).toBe('outside-pair');
  });

  it('only asks the qualifying seat on White daylight clearance',()=>{
    const s=makeState();
    s.players.player.board[2]!.attack=3;
    const cast=spell(s,'glo-clr-wht-03').state;
    expect(cast.pendingBoardKeepChoice?.playerId).toBe('ai');
    expect(choose(cast,'ai','test-ai').state.pendingBoardKeepChoice).toBeUndefined();
    expect(()=>spell({...s,timeOfDay:'NIGHT'},'glo-clr-wht-03')).toThrow();
  });

  it('turns Cycle of Nature into token growth without removing any creature from the graveyard', () => {
    const s=makeState();
    s.players.player.graveyard=[{cardId:'glo-yel-013',instanceId:'dead-creature'}];
    const lifeBefore=s.players.player.hero.hp;
    const cast=spell(s,'glo-grn-029');
    expect(cast.state.pendingBoardKeepChoice).toBeUndefined();
    expect(cast.state.players.player.graveyard).toContainEqual({cardId:'glo-yel-013',instanceId:'dead-creature'});
    expect(cast.state.players.player.board.filter(m=>m?.cardId==='glo-tok-grn-beast')).toHaveLength(2);
    expect(cast.state.players.player.hero.hp-lifeBefore).toBe(3);
    expect(cast.state.players.player.board.some(m=>m?.instanceId==='dead-creature')).toBe(false);
  });

  it('denies only the marked creature’s graveyard resource during the curse window', () => {
    const s=makeState();
    creature(s,'ai','unmarked',3,{cardId:'iron_golem'});
    const cast=spell(s,'glo-ctl-blk-09',{target:ref('test-ai')}).state;
    const events: Parameters<typeof resolveDeaths>[1]=[];
    resolveDeaths(cast,events,new Set(['test-ai','unmarked']));
    expect(cast.players.ai.graveyard.map(c=>c.instanceId)).toEqual(expect.arrayContaining(['test-ai','unmarked']));
    expect(events.filter(e=>e.type==='RESOURCE_GAINED'&&e.playerId==='ai')).toHaveLength(1);
  });

  it('honors normal graveyard resource gains after the mark expires', () => {
    const s=makeState();
    const cast=spell(s,'glo-ctl-blk-09',{target:ref('test-ai')}).state;
    cast.turnNumber += 2;
    const events: Parameters<typeof resolveDeaths>[1]=[];
    resolveDeaths(cast,events,new Set(['test-ai']));
    expect(events.filter(e=>e.type==='RESOURCE_GAINED'&&e.playerId==='ai')).toHaveLength(1);
  });

  it('has no revival effect in any playable card or sub-card', () => {
    const effects=JSON.stringify(getAllCards());
    expect(effects).not.toMatch(/"outcome":"REVIVE"|"type":"MARK_GRAVE_LOCK"/);
  });

  it('hands off only the Green sacrifice’s printed attack and HP, rounded down',()=>{
    const s=makeState();
    creature(s,'player','sacrifice',3,{attack:9,health:9,baseAttack:5,baseHealth:3});
    const done=spell(s,'glo-grn-027',{targets:[ref('sacrifice'),ref('test-player')]}).state;
    expect(done.players.player.board[3]).toBeNull();
    expect(done.players.player.board[2]).toMatchObject({attack:6,health:7});
  });

  it('resolves the clash against one enemy and only rewards surviving allies',()=>{
    const s=makeState();
    creature(s,'player','fragile',3,{attack:4,health:2});
    expect(()=>spell(s,'glo-grn-026',{targets:[ref('test-player'),ref('fragile')]})).toThrow();
    const done=spell(s,'glo-grn-026',{targets:[ref('test-ai'),ref('test-player'),ref('fragile')]}).state;
    expect(done.players.ai.board[2]).toBeNull();
    expect(done.players.player.board[3]).toBeNull();
    expect(done.players.player.board[2]).toMatchObject({attack:5,health:3,maxHealth:7});
  });

  it('copies printed creature identity as a noncollectible vanilla echo only on transition',()=>{
    const s=makeState();
    creature(s,'player','legend',3,{cardId:'glo-yel-023',attack:99,health:99});
    const cast=spell(s,'glo-grn-025',{target:ref('legend')}).state;
    expect(cast.players.player.board.some(m=>m?.cardId==='glo-echo-glo-yel-023')).toBe(false);
    expect(getCardDef('glo-echo-glo-yel-023')).toMatchObject({name:getCardDef('glo-yel-023').name,collectible:false,attack:10,health:12,keywords:[],effects:[]});
  });

  it('buffs hand creatures only and carries that bonus into play',()=>{
    const s=makeState();
    s.players.player.hand=[{instanceId:'in-hand',cardId:'glo-yel-001'},{instanceId:'not-creature',cardId:'glo-dr-01'}];
    const buffed=spell(s,'glo-grn-012',{slotIndex:3}).state;
    expect(buffed.players.player.hand.find(c=>c.instanceId==='in-hand')?.handAttackBonus).toBe(2);
    expect(buffed.players.player.hand.find(c=>c.instanceId==='not-creature')?.handAttackBonus).toBeUndefined();
    const next=dispatchAction(buffed,{type:'PLAY_CARD',playerId:'player',instanceId:'in-hand',slotIndex:4}).state;
    expect(next.players.player.board[4]?.attack).toBe(getCardDef('glo-yel-001').attack!+2);
  });
});

describe('Hydra death chain', () => {
  const original = 'glo-grn-014';
  const six = 'glo-tok-grn-hydra-6';
  const three = 'glo-tok-grn-hydra-3';
  const one = 'glo-tok-grn-hydra-1';
  const hydras = (state: GameState, id: string) =>
    state.players.player.board.filter((unit): unit is MinionInstance => unit?.cardId === id);

  it('the original summons two 6/6s, each 6/6 summons two 3/3s, and each 3/3 summons two 1/1s, limited by free slots (GBR G136)', () => {
    const state = makeState();
    const source = placeMinionInSlot(state, 'player', getCardDef(original), 'original-hydra', 3);
    resolveDeaths(state, [], new Set([source.instanceId]));
    const firstSplit = hydras(state, six);
    expect(firstSplit).toHaveLength(2);
    expect(firstSplit.map(unit => [unit.attack, unit.health])).toEqual([[6, 6], [6, 6]]);

    resolveDeaths(state, [], new Set(firstSplit.map(unit => unit.instanceId)));
    const secondSplit = hydras(state, three);
    expect(secondSplit).toHaveLength(4);
    expect(secondSplit.map(unit => [unit.attack, unit.health])).toEqual([[3, 3], [3, 3], [3, 3], [3, 3]]);

    expect(getCardDef(three).finalTrigger).toEqual([{type:'SUMMON_TOKEN',tokenCardId:one,count:2}]);
    const ally=state.players.player.board[2]!;
    expect(ally.cardId).not.toBe(three);
    resolveDeaths(state, [], new Set(secondSplit.map(unit => unit.instanceId)));
    expect(hydras(state, one).map(unit => [unit.attack, unit.health])).toEqual(Array.from({length:6},()=>[1,1]));
    expect(state.players.player.board[2]?.instanceId).toBe(ally.instanceId);
    expect(state.players.player.board.filter(Boolean)).toHaveLength(7);
  });

  it('does not replace allies or spawn off the board if only the dying Hydra slot is free', () => {
    const state = makeState();
    state.players.player.board.forEach((_, index) =>
      placeMinionInSlot(state, 'player', getCardDef(index === 3 ? six : 'iron_golem'), `test-slot-${index}`, index),
    );
    resolveDeaths(state, [], new Set(['test-slot-3']));
    expect(hydras(state, three)).toHaveLength(1);
    expect(hydras(state, 'iron_golem')).toHaveLength(6);
  });
});
