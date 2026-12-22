import {describe, expect, it} from 'vitest';
import {createEmptyManaPool, createMatch, dispatchAction, getAllDecks, getCardDef, getCollectibleCards, placeMinionInSlot} from '@/engine';
import {validateDeckSubmission} from '../../../server/deckValidator';
import {applyOnDamageStatuses} from "../combat";
import {resolveStatusEndOfTurn, resolveEndOfTurnPoison} from "../status";
import {getEffectiveCreatureStats} from "../positioning";
import {createCardPractice} from '../cardPractice';

const mana = {...createEmptyManaPool(), RED: 12, YELLOW: 12, GREEN: 12};
function spell(id: string) {
  const {state} = createMatch({playerDeckId:'yellow_deck', aiDeckId:'black_deck', aiDifficulty:'normal', seed:42});
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.players.player.manaPool = {...mana};
  state.players.player.hand = [{instanceId:'cast',cardId:id}];
  return state;
}

describe('GLOJO PDF card revision', () => {
  it('revises card definitions without changing protected cards', () => {
    expect(getCardDef('lightning_bolt').rarity).toBe('RARE');
    expect(getCardDef('glo-grn-013')).toMatchObject({health:5,attack:5});
    expect(getCardDef('glo-yel-004').combatWear).toEqual({attackDelta:0,healthDelta:-1});
    expect(getCardDef('glo-grn-014').rarity).toBe('LEGENDARY');
    expect(getCardDef('glo-grn-029').effects.map(effect=>effect.type)).toEqual(['HEAL_HERO','SUMMON_TOKEN']);
  });

  it('hides the requested cards, including Legendary, without breaking existing saved-deck IDs', () => {
    const removed = [
      'aegis_paladin_marshal',
      'bloodflame_reaver',
      'cinder_pyromancer',
      'ex-multi-027',
      'ex-red-003',
      'ex-red-010',
      'ex-red-012',
      'ex-red-021',
      'ex-red-024',
      'ex-red-027',
      'ex-red-031',
      'fire_elemental',
      'glo-clr-yel-03',
      'glo-ctl-red-02',
      'glo-ctl-red-08',
      'glo-ctl-red-09',
      'glo-ctl-red-12',
      'glo-ctl-red-13',
      'glo-ctl-red-14',
      'glo-ctl-yel-15',
      'glo-yel-025',
      'inferno_hellkite',
      'sunfang_warden',
      'volcanic_caldera_field',
      'wildfire_behemoth',
    ];
    const activeIds = new Set(getCollectibleCards().map(card => card.id));
    const starterIds = getAllDecks().find(deck => deck.id === 'red_deck')!.cardIds;
    for (const id of removed) {
      expect(getCardDef(id).retired, id).toBe(true);
      expect(activeIds.has(id), id).toBe(false);
      expect(() => validateDeckSubmission({ deckId: 'retired-card', cardIds: [id, ...starterIds.slice(1)] }))
        .toThrow(/has been retired/);
    }
    expect(activeIds.has('dreadlord_malakor')).toBe(false)
    expect(activeIds.has('dec12-black-033')).toBe(true);
  });

  it.each([
    ['glo-ctl-blk-03', 'รอยเข็มยาพิษ'],
    ['glo-ctl-blk-12', 'คมเคียวไร้เกราะ'],
  ])('retires %s without deleting its definition', (id, name) => {
    expect(getCardDef(id)).toMatchObject({ id, name, retired: true });
    expect(getCollectibleCards().some(card => card.id === id)).toBe(false);
    expect(createCardPractice(id)).toBeNull();
    for (const preset of getAllDecks()) expect(preset.cardIds).not.toContain(id);
    const savedDeck = getAllDecks().find(deck => deck.id === 'black_deck')!;
    const legacyCards = [id, ...savedDeck.cardIds.slice(1)];
    expect(() => validateDeckSubmission({ deckId: 'legacy-custom-deck', cardIds: legacyCards }))
      .toThrow(/has been retired/);
    expect(legacyCards[0]).toBe(id);
  });

  it('makes every preset legal after retirement and copy cap changes', () => {
    const caps = {COMMON:4, RARE:3, EPIC:2, LEGENDARY:1};
    expect(getCardDef('ex-red-002').retired).toBe(true);
    for (const deck of getAllDecks()) {
      expect(deck.cardIds).toHaveLength(40);
      const counts = new Map<string,number>();
      for (const id of deck.cardIds) {
        const card = getCardDef(id);
        expect(card.collectible && !card.retired, id).toBe(true);
        const next = (counts.get(id)??0)+1;
        counts.set(id,next);
        expect(next, id).toBeLessThanOrEqual(caps[card.rarity??'COMMON']);
      }
    }
  });

  it('does not let the X spell target a hero and does not spend time on Searing Ignition', () => {
    expect(() => dispatchAction(spell('blaze_x_invocation'), {type:'PLAY_CARD',playerId:'player',instanceId:'cast',target:{kind:'HERO',playerId:'ai'},xValue:2})).toThrow();
    const state = spell('searing_ignition');
    const hp = state.players.ai.hero.hp;
    const cast = dispatchAction(state, {type:'PLAY_CARD',playerId:'player',instanceId:'cast',target:{kind:'HERO',playerId:'ai'}}).state;
    expect(cast.players.ai.hero.hp).toBe(hp-1);
    expect(cast.clock.remainingMs.player).toBe(state.clock.remainingMs.player);
  });
});

describe('GLOJO PDF outcomes and deck compatibility', () => {
  const target = (instanceId: string) => ({kind:'MINION',instanceId} as const);
  const play = (state: ReturnType<typeof spell>, args: Partial<Extract<import('@/engine').GameAction,{type:'PLAY_CARD'}>> = {}) =>
    dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',...args});

  it('applies Burn on entry to the Blazing Rat and not to either hero', () => {
    const state = play(spell('glo-pdf-red-rat'),{slotIndex:0}).state;
    expect(state.players.player.board[0]).toMatchObject({attack:3,health:5,statuses:{burn:1}});
    expect(state.players.player.hero.statuses.burn).toBe(0);
    expect(state.players.ai.hero.statuses.burn).toBe(0);
  });

  it('moves a creature to a far slot without replaying ETB or clearing status', () => {
    const s = spell('glo-ctl-yel-03');
    placeMinionInSlot(s,'player',getCardDef('glo-grn-005'),'deer',0);
    s.players.player.board[0]!.statuses.wet = 1;
    const before = s.players.player.resources.GREEN;
    placeMinionInSlot(s,'player',getCardDef('glo-grn-005'),'deer-2',2);
    const begun=play(s).state;
    const choose=(state:typeof s,instanceIds:string[])=>dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds});
    const picked=choose(begun,['deer','deer-2']).state;
    const moved=choose(picked,['midas-slot-6']).state;
    const res=choose(moved,['midas-slot-5']);
    expect(res.state.players.player.board[6]).toMatchObject({instanceId:'deer',statuses:{wet:1}});
    expect(res.state.players.player.board[0]).toBeNull();
    expect(res.state.players.player.resources.GREEN).toBe(before);
  });

  it('uses deterministic distinct random targets for Firebrush without damaging either hero', () => {
    const s=spell('glo-ctl-red-03');
    for (let i=0;i<4;i++) placeMinionInSlot(s,'ai',getCardDef('glo-grn-007'),'foe-'+i,i);
    const actual=play(s), replay=play(s);
    expect(actual).toEqual(replay);
    expect(actual.state.players.ai.hero.hp).toBe(s.players.ai.hero.hp);
    expect(actual.state.players.ai.board.slice(0,4).map(m=>m?.health).sort()).toEqual([4,4,4,5]);
  });

  it('shuffles exactly two vanilla echoes of the chosen ally into the deck', () => {
    const s=spell('glo-grn-025');
    placeMinionInSlot(s,'player',getCardDef('glo-grn-005'),'deer',3);
    const a=play(s,{target:target('deer')});
    const copies=a.state.players.player.deck.filter(c=>c.cardId==='glo-echo-glo-grn-005');
    expect(copies).toHaveLength(2);
    expect(new Set(copies.map(c=>c.instanceId)).size).toBe(2);
    const echo=getCardDef(copies[0].cardId);
    expect(echo).toMatchObject({collectible:false,attack:1,health:2,keywords:[],effects:[]});
    expect(a.state.players.player.hand.some(c=>copies.some(v=>v.instanceId===c.instanceId))).toBe(false);
  });

  it('requires a board deficit for Shield Signal and gives its yellow tokens Combat Wear', () => {
    const s=spell('glo-pdf-yel-shields');
    expect(()=>play(s)).toThrow();
    placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'golem',0);
    const board=play(s).state.players.player.board.filter(Boolean);
    expect(board).toHaveLength(2);
    for(const token of board) {
      expect(token).toMatchObject({cardId:'glo-pdf-tok-shield',attack:0,health:4});
      expect(token?.combatWear).toBeDefined();
    }
  });

  it('leaves a retired card in existing saved lists but refuses an online match until it is replaced', () => {
    const ids = [...getAllDecks().find(d=>d.id==='red_deck')!.cardIds];
    ids[0]='ex-red-002';
    expect(()=>validateDeckSubmission({deckId:'custom-glojo-check',cardIds:ids})).toThrow(/has been retired/);
    expect(ids[0]).toBe('ex-red-002');
  });
});

describe('GLOJO green follow-up', () => {
  const cast = (state: ReturnType<typeof spell>, target?: import('@/engine').TargetRef) =>
    dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',target}).state;

  it('grants temporary Poison, ticks on the creature owner’s turn only, and poisons on combat damage', () => {
    const s=spell('toxic_spore_burst');
    placeMinionInSlot(s,'player',getCardDef('glo-grn-006'),'ally',2);
    const a=cast(s,{kind:'MINION',instanceId:'ally'});
    const ally=a.players.player.board[2]!;
    const poisoned = () => getEffectiveCreatureStats(a,ally).keywords.includes('INFLICT_POISON');
    expect(getCardDef('toxic_spore_burst')).toMatchObject({type:'SORCERY',rarity:'RARE'});
    expect(poisoned()).toBe(true);
    applyOnDamageStatuses(a,'player',ally,{kind:'HERO',playerId:'ai'},1,[]);
    expect(a.players.ai.hero.statuses.poison).toBe(1);
    resolveStatusEndOfTurn(a,'player',[]);
    expect(poisoned()).toBe(true);
    resolveStatusEndOfTurn(a,'ai',[]);
    resolveEndOfTurnPoison(a,'ai',[]);
    expect(poisoned()).toBe(true);
    resolveStatusEndOfTurn(a,'player',[]);
    expect(poisoned()).toBe(false);
    expect(a.players.ai.hero.statuses.poison).toBe(0);
  });

  it('separates the Sorcery and Field, reducing only bleeding enemies', () => {
    const id='glo-pdf-grn-canopy-veil';
    const s=spell(id);
    const card=getCardDef('glo-grn-006');
    const bleed=placeMinionInSlot(s,'ai',card,'foe-bleeding',1);
    placeMinionInSlot(s,'ai',card,'foe-normal',2);
    bleed.statuses.bleeding=1;
    const a=cast(s);
    expect(getCardDef(id).name).toBe(getCardDef('emerald_canopy_field').name);
    expect(getCardDef(id).type).not.toBe(getCardDef('emerald_canopy_field').type);
    expect(getEffectiveCreatureStats(a,a.players.ai.board[1]!).attack).toBe(0);
    expect(getEffectiveCreatureStats(a,a.players.ai.board[2]!).attack).toBe(2);
  });

  it('gives each enemy creature a one-damage Bleeding stack, without immediate damage or hitting the hero', () => {
    const s=spell('glo-pdf-grn-thornlash');
    placeMinionInSlot(s,'ai',getCardDef('glo-grn-007'),'foe-a',1);
    placeMinionInSlot(s,'ai',getCardDef('glo-grn-007'),'foe-b',6);
    placeMinionInSlot(s,'player',getCardDef('glo-grn-007'),'ally',1);
    const a=cast(s);
    for(const i of [1,6]) expect(a.players.ai.board[i]).toMatchObject({health:5,statuses:{bleeding:1,bleedingDamage:[1]}});
    expect(a.players.ai.hero.statuses.bleeding).toBe(0);
    expect(a.players.player.board[1]?.statuses.bleeding).toBe(0);
  });
});

describe('GLOJO confirmed Green cards', () => {
  const play = (s: ReturnType<typeof spell>, args: Partial<Extract<import('@/engine').GameAction,{type:'PLAY_CARD'}>> = {}) =>
    dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',...args});
  const put = (s: ReturnType<typeof spell>, owner: 'player'|'ai', id: string, slot=0) =>
    placeMinionInSlot(s,owner,getCardDef('glo-grn-007'),id,slot)!;

  it('spends fertilizer in groups of three for +1/+1 with no healing', () => {
    const s=spell('glo-ctl-grn-12');
    s.players.player.resources.GREEN=10;
    s.players.player.hero.hp=20;
    const ally=put(s,'player','ally'), enemy=put(s,'ai','enemy');
    ally.health-=3; enemy.health-=3;
    const {state:result,events}=play(s);
    // The eight-mana spell also grants the normal +2 when it enters the graveyard.
    expect(events).toContainEqual(expect.objectContaining({type:'RESOURCE_USED',costPaid:6,remaining:4}));
    expect(result.players.player.resources.GREEN).toBe(6);
    expect(result.players.player.board[0]).toMatchObject({tempAttackBonus:2,tempHealthBonus:2,health:ally.health+2});
    expect(result.players.ai.board[0]!.health).toBe(enemy.health);
    expect(result.players.player.hero.hp).toBe(20);
    s.players.player.resources.GREEN=3;
    expect(play(s).state.players.player.hero.hp).toBe(20);
    s.players.player.resources.GREEN=1;
    expect(()=>play(s)).toThrow();
    s.players.player.resources.GREEN=0;
    expect(()=>play(s)).toThrow();
  });

  it('Onslaught may hit the same surviving creature repeatedly but never hits a hero', () => {
    const fixture=spell('glo-pdf-grn-hydra-onslaught');
    fixture.players.player.graveyard=[
      {instanceId:'a',cardId:'glo-grn-014'},
      {instanceId:'b',cardId:'glo-grn-007'},
      {instanceId:'x',cardId:'dec11-grn-hydra-one-head'},
      {instanceId:'field',cardId:'dec13-green-012'},
    ];
    fixture.players.ai.graveyard=[{instanceId:'z',cardId:'glo-grn-014'}];
    put(fixture,'ai','eligible');
    const enemy = fixture.players.ai.board.find(m=>m?.instanceId==='eligible')!;
    enemy.armor=0;
    enemy.health=2;
    const {state: pending}=play(fixture);
    const {state:result,events}=dispatchAction(pending,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['a','x','field']});
    expect(result.players.player.graveyard.some(c=>['a','x','field'].includes(c.instanceId))).toBe(false);
    expect(result.players.player.graveyard.some(c=>c.instanceId==='b')).toBe(true);
    expect(result.players.ai.graveyard.some(c=>c.instanceId==='z')).toBe(true);
    expect(result.players.ai.hero.hp).toBe(fixture.players.ai.hero.hp);
    expect(events.filter(e=>e.type==='DAMAGE_DEALT').map(e=>e.target)).toEqual([
      {kind:'MINION',instanceId:'eligible'},{kind:'MINION',instanceId:'eligible'},
    ]);
  });

  it('draws a highest-cost creature independently for each side, and actually pays the discounted price later', () => {
    const s=spell('glo-pdf-grn-clash-titans');
    s.players.player.deck=[{instanceId:'cheap',cardId:'glo-grn-007'},{instanceId:'gorilla',cardId:'glo-grn-013'}];
    s.players.ai.deck=[{instanceId:'their-gorilla',cardId:'glo-grn-013'}];
    const result=play(s).state;
    expect(result.players.player.hand[0]).toMatchObject({instanceId:'gorilla',coloredManaDiscount:{GREEN:2}});
    expect(result.players.ai.hand.some(c=>c.instanceId==='their-gorilla' && c.coloredManaDiscount?.GREEN===2)).toBe(true);
    expect(result.players.player.deck.map(c=>c.instanceId)).toEqual(['cheap']);
    result.turnNumber+=4;
    result.players.player.manaPool.GREEN=8;
    const summon=play(result,{instanceId:'gorilla',slotIndex:0}).state;
    expect(summon.players.player.manaPool.GREEN).toBe(0);
  });

  it('randomizes highest-cost ties, includes spells and preserves hidden hand metadata in PvP', async () => {
    const {projectStateForSeat}=await import('../../../server/projection');
    const s=spell('glo-pdf-grn-clash-titans');
    s.players.player.deck=[
      {instanceId:'not-creature',cardId:'glo-pdf-grn-clash-titans'},
      {instanceId:'a',cardId:'glo-grn-013'},{instanceId:'b',cardId:'glo-grn-013'},
    ];
    s.players.ai.deck=[{instanceId:'wrong-type',cardId:'glo-pdf-grn-clash-titans'}];
    const picks=new Set(Array.from({length:20},(_,i)=>{
      s.rngState=123456789*i+42;
      const result=play(s).state;
      const [card]=result.players.player.hand;
      expect(play(s).state).toEqual(result);
      expect(result.players.ai.deck).toEqual([]);
      expect(result.players.ai.hand.some(c=>c.instanceId==='wrong-type'&&c.coloredManaDiscount?.GREEN===2)).toBe(true);
      const opponentView=projectStateForSeat(result,'ai');
      expect(opponentView.players.ai.hand[0]).toMatchObject({cardId:'hidden_card'});
      expect(opponentView.players.ai.hand[0].coloredManaDiscount).toBeUndefined();
      expect(projectStateForSeat(result,'player').players.player.hand[0].coloredManaDiscount).toEqual({GREEN:2});
      return card.instanceId;
    }));
    expect([...picks].sort()).toEqual(['a','b']);
  });

  it('keeps a drawn discount when the same creature is returned to hand', async () => {
    const {bounceCreature}=await import('../effects');
    const s=spell('glo-grn-013');
    s.players.player.hand[0].coloredManaDiscount={GREEN:2};
    const onBoard=play(s,{slotIndex:0}).state;
    bounceCreature(onBoard,'cast',[]);
    expect(onBoard.players.player.hand[0]).toMatchObject({instanceId:'cast',coloredManaDiscount:{GREEN:2}});
  });

  it('uses a real Silverback when available, and generates a 6/6 with Haste otherwise', () => {
    const s=spell('glo-pdf-grn-gorilla-mate');
    s.players.player.deck=[{instanceId:'silverback',cardId:'glo-grn-013'}];
    expect(play(s,{slotIndex:0}).state.players.player.hand[0]).toMatchObject({instanceId:'silverback',coloredManaDiscount:{GREEN:2}});
    s.players.player.deck=[];
    const [{cardId,coloredManaDiscount}]=play(s,{slotIndex:0}).state.players.player.hand;
    expect(getCardDef(cardId)).toMatchObject({attack:6,health:6,keywords:['HASTE'],collectible:false});
    expect(coloredManaDiscount).toEqual({GREEN:2});
  });

  it('adds Banana on entry and Fruit on death as distinct non-collectible Instants', async () => {
    const {resolveDeaths}=await import('../effects');
    const s=spell('glo-pdf-grn-orangutan');
    s.players.player.hand.push({instanceId:'in-hand',cardId:'glo-grn-007'});
    const entered=play(s,{slotIndex:0}).state;
    expect(entered.players.player.hand.filter(c=>c.cardId==='glo-pdf-tok-banana')).toHaveLength(2);
    const banana=entered.players.player.hand.find(c=>c.cardId==='glo-pdf-tok-banana')!;
    const fed=play(entered,{instanceId:banana.instanceId}).state;
    expect(fed.players.player.hand.find(c=>c.instanceId==='in-hand')?.handAttackBonus).toBe(1);
    resolveDeaths(fed,[],new Set(['cast']));
    expect(fed.players.player.hand.filter(c=>c.cardId==='glo-pdf-tok-fruit')).toHaveLength(2);
    fed.players.player.hero.hp=31;
    const fruit=fed.players.player.hand.find(c=>c.cardId==='glo-pdf-tok-fruit')!;
    const healed=play(fed,{instanceId:fruit.instanceId,target:{kind:'HERO',playerId:'player'}}).state;
    expect(healed.players.player.hero.hp).toBe(33);
    for(const id of ['glo-pdf-tok-banana','glo-pdf-tok-fruit']) {
      expect(getCardDef(id)).toMatchObject({type:'INSTANT',collectible:false});
    }
  });
});
