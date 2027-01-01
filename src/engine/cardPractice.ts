import {tofuCardId,TOFU_POT_ID,TOFU_KITCHEN_ID} from './tofuCampaignRules';
import { MIDAS_MINE_ID,MIDAS_CASTLE_ID,MIDAS_KING_ID,MIDAS_QUEEN_ID,MIDAS_SMALL_GOLD_ID,MIDAS_LARGE_GOLD_ID } from './midasCampaignRules';
import {initAmber,announceAmberStart,eggId} from './millionYearCampaign';
import {createDinosaurEgg} from './millionYearEggRules';
import {prepareManorV2Practice} from './manorV2Practice';
import {createW7State,isW7Card} from './w7Mechanics';
import {FROST_WATER_KNIFE,FROST_ICE_KNIFE,FROST_WATER_SWORD} from './frostWave';
import { findCardDef, getAllDecks, getCardDef } from './cardRegistry';
import { placeMinionInSlot } from './effects';
import { createMatch } from './reducer';
import { MANA_COLOR_ORDER } from './mana';
import type { CardDefinition, GameState } from './types';

/** Build a disposable local fixture, then use the regular reducer for every play. */
export function createCardPractice(cardId: string, seed?: number): GameState | null {
  const card = findCardDef(cardId);
  return card && !card.retired ? buildCardScenario(card, seed) : null;
}

/** Seed engine rule scenarios independently of Collection eligibility. */
export function buildCardScenario(card: CardDefinition, seed?: number): GameState {
  const cardId = card.id;
  const colors = card.colors.length ? card.colors : ['GRAY'] as const;
  const decks = getAllDecks();
  const home = decks.find(d => d.colors.includes(colors[0])) ?? decks[0];
  const visitor = decks.find(d => !d.colors.includes(colors[0])) ?? decks[0];
  const { state } = createMatch({
    playerDeckId: home.id, aiDeckId: visitor.id,
    playerDeckCardIds: home.cardIds, aiDeckCardIds: visitor.cardIds,
    playerColor: colors[0], playerColors: [...colors],
    aiDifficulty: 'normal', seed,
  });
  Object.assign(state, { phase: 'PLAYING', turnStep: 'MAIN_1', turnNumber: 1, firstPlayer: 'player', activePlayer: 'player' });
  state.clock.activeClockPlayer = 'player';
  // Practice isolates the selected card; do not inherit unrelated start-of-game contracts from preset decks.
  for(const seat of Object.values(state.players)){delete seat.grayV2Timeline;delete seat.myrAmber;seat.altars=[null,null,null];}

  state.timeOfDay = card.onlyPlayableAt ?? card.activatedAbility?.onlyAt ?? state.timeOfDay;
  const player = state.players.player;
  if(cardId==="gray-v2-153")state.stats.cardsPlayed.player=42;
  if(cardId==="gray-v2-116")state.turnNumber=5;
  if (isW7Card(cardId)) player.w7 = {...createW7State(),faith:6};
  if(card.id==='dec12-gray-033'){
    player.hero.hp=14;state.players.ai.hero.hp=27;state.permanentExileCount=4;
    for(const side of ['player','ai'] as const)state.players[side].exiledCards=['dawn_squire','glo-grn-016'].map(cardId=>({cardId,instanceId:`c${state.nextInstanceNum++}`}));
  }
  if(card.id==='dec12-gray-029'){
    player.hero.hp=23;
    state.clock.remainingMs.player=281_000;
  }
  if (card.id === 'dec12-black-034' || card.id === 'dec13-purple-010') player.hero.hp = player.hero.maxHp - 8;
  player.hand = [{ instanceId: `c${state.nextInstanceNum++}`, cardId }];
  if(cardId==='gray-v2-093')player.hand[0].timeReturnX=3;
  if(cardId==='gray-v2-155'){player.altars=[player.hand.shift()!,null,null];player.grayV2Timeline={powers:['ROAR','JESTER','IDLE','GIANTS'],fired:0};}
  const practiceCard=(id:string)=>({cardId:id,instanceId:`c${state.nextInstanceNum++}`});
  if(cardId==='dec13-frost-001'||cardId==='dec13-frost-013'){
    player.hand.push(...[FROST_WATER_KNIFE,FROST_ICE_KNIFE].flatMap(id=>[practiceCard(id),practiceCard(id)]));
  }
  if(['dec13-frost-023'].includes(cardId)){
    player.graveyard.push(...[FROST_WATER_KNIFE,FROST_ICE_KNIFE,FROST_WATER_SWORD].flatMap(id=>Array.from({length:3},()=>practiceCard(id))));
  }
  if(cardId==='dec13-frost-008'||cardId==='dec13-frost-009') {
    player.hand.push(practiceCard('dec13-frost-004'));
    player.deck.unshift(practiceCard('dec13-frost-005'),practiceCard('dec13-frost-010'));
  }
  if(cardId==='gray-v2-120')player.graveyard.push(practiceCard('dawn_squire'),practiceCard('gray-v2-012'));
  if(cardId==='ccr-yellow-104')player.graveyard.push(practiceCard('glo-yel-007'),practiceCard('glo-yel-010'),practiceCard('ccr-yellow-010'));
  if(cardId==='ccr-blue-058'){player.hand[0].reservedWaterHeal=7;player.hero.hp=22;}
  if(cardId==='glo-grn-028'||cardId==='ccr-green-110')player.deck.unshift(practiceCard('ccr-green-099'));
  if(cardId==='ccr-green-118'){
    player.graveyard.push(...Array.from({length:8},()=>practiceCard('ccr-green-023')));
    player.hand.push(practiceCard('ccr-green-081'),practiceCard('ccr-green-084'));
  }
  if(cardId==='ccr-blue-044'){
    player.deck.unshift(practiceCard('dec12-black-002'),practiceCard('ccr-yellow-026'),practiceCard('ccr-yellow-028'));
  }
  if(['ccr-blue-132','ccr-blue-133','ccr-blue-140'].includes(cardId)){
    const ids=cardId==='ccr-blue-132'?[FROST_WATER_KNIFE]:cardId==='ccr-blue-133'?[FROST_ICE_KNIFE]:[FROST_WATER_KNIFE,FROST_ICE_KNIFE];
    player.graveyard.push(...ids.flatMap(id=>Array.from({length:7},()=>practiceCard(id))));
  }
  if(cardId==='ccr-black-083')player.graveyard.push(practiceCard('ccr-blue-132'),practiceCard('ccr-yellow-037'));
  if(cardId==='ccr-blue-084')player.hand.push(practiceCard(FROST_WATER_KNIFE),practiceCard(FROST_ICE_KNIFE),practiceCard(FROST_WATER_KNIFE),practiceCard('dawn_squire'));
  if(cardId==='ccr-green-112') player.hand.push(practiceCard('ccr-green-099'));
  if(cardId==='ccr-black-084') player.hand.push(practiceCard('vampire_initiate'),practiceCard('dec12-black-007'));
  if(cardId==='ccr-black-021'||cardId==='ccr-black-058') {
    player.graveyard.push(practiceCard('dec12-black-002'),practiceCard('ccr-green-070'),practiceCard('ccr-black-058'),practiceCard('ccr-black-058'));
  }
  if(cardId==='ccr-black-074') player.graveyard.push(...Array.from({length:3},()=>practiceCard('dec12-black-002')));
  if(cardId==='ccr-black-086') player.hand.push(practiceCard('core-refresh-blk-077'),practiceCard('dawn_squire'));
  if(cardId==='ccr-green-103'){
    player.graveyard.push({...practiceCard(cardId),pansaGrowth:7});
    player.hand=[practiceCard('emerald_canopy_field'),practiceCard('glo-ctl-grn-12')];
  }
  if(cardId==='ccr-green-104')player.graveyard.push(practiceCard(cardId));
  if(cardId==='ccr-green-148'){
    player.resources.GREEN=36;
    player.graveyard.push(...Array.from({length:24},()=>practiceCard('ccr-green-023')));
  }
  if(cardId==='ccr-green-149')player.graveyard.push(...Array.from({length:24},()=>practiceCard('ccr-green-023')));
  if(cardId==='ccr-blue-088') player.hand.push(practiceCard('ccr-blue-112'),practiceCard('dawn_squire'));
  if(card.graveyardCardX)player.graveyard.push(...Array.from({length:6},()=>practiceCard(card.graveyardCardX!)));
  if(card.effects.some(e=>e.type==='PURPLE_SIDE'&&e.action==='RISK_HEALING'))player.hero.hp=15;
  if(cardId==='dec13-green-007'){
    player.hero.hp=player.hero.maxHp-6;
    player.hand=[practiceCard('arcane_conduit')];
  }
  if(cardId==='glo-ctl-grn-12') player.hero.hp=player.hero.maxHp-8;
  if(cardId==='dec13-green-001') player.deck.push(practiceCard('dec13-green-012'));
  if(cardId==='dec13-eden-005')for(let i=0;i<4;i++)player.hand.push(practiceCard('dec13-eden-001'));
  if(cardId==='dec13-eden-013')player.hand.push(practiceCard('dec13-eden-018'));
  if(cardId==='dec13-eden-014')player.hand.push(practiceCard('dec13-eden-030'),practiceCard('dec13-eden-001'));
  if(card.tofuCampaignRow){
    const row=card.tofuCampaignRow;
    player.altars=[practiceCard(TOFU_POT_ID),null,null];player.tofuRestPoints=row===11?120:row===10?0:row===25?10:100;
    if(row===10)player.hand=player.hand.filter(c=>c.cardId!==TOFU_POT_ID);
    if(row===7||row===9||row===35||row===36||row===37||row===38||(row>=64&&row<=68)){
      player.hand.push(...[35,36,37,38,39,40,71,72].map(r=>practiceCard(tofuCardId(r))));
      if(row!==9)player.field={cardId:TOFU_KITCHEN_ID,instanceId:practiceCard(TOFU_KITCHEN_ID).instanceId,ownerId:'player',biome:'SANCTUARY',tapped:false,activatedUsedThisTurn:false};
    }
    if(row===56)player.hand.push(...[86,87,88,89,90,91,92,61,62,63,32,33,34,16].map(r=>practiceCard(tofuCardId(r))));
    if(row===58)player.graveyard.push(...[86,87,88,89,90,91,92,61].map(r=>practiceCard(tofuCardId(r))));
    if(row>=39&&row<=41){const color=row===39?'BLUE':row===40?'YELLOW':'RED';player.maxManaPool[color]=2;player.manaPool[color]=2;}
    player.hero.hp=Math.min(player.hero.hp,player.hero.maxHp-12);
  }
  if(cardId==='dec13-eden-011')for(let i=0;i<8;i++)player.deck.unshift(practiceCard('dec11-white-057'));
  if(cardId==='dec13-eden-012') {
    player.graveyard.push(practiceCard('dec11-white-057'),practiceCard('dec11-white-057'));
    state.players.ai.graveyard.push(practiceCard('dec11-white-057'));
  }
  if(cardId==='dec13-eden-039')player.hero.hp=24;
  if(cardId==='dec13-ember-001'||cardId==='dec13-ember-003'||cardId==='dec13-ember-009'||cardId==='dec13-ember-012'||cardId==='dec13-ember-018'){
    state.players.ai.hero.statuses.burn=2;player.hero.statuses.burn=2;
  }
  if(cardId==='dec13-ember-011')for(let i=0;i<5;i++)player.graveyard.push(practiceCard('dec13-ember-001'));
  if(cardId==='dec13-ember-022')player.hero.hp=8;
  if(cardId.startsWith('midas-campaign-')||[MIDAS_KING_ID,MIDAS_QUEEN_ID,MIDAS_CASTLE_ID,'dec13-midas-034'].includes(cardId)){
    player.midasCampaignDeck=true;player.midasYellowManaPaid=160;if(cardId===MIDAS_KING_ID)player.midasKingCost=12;player.midasRebel=8;player.resources.YELLOW=20;
    player.altars=[{cardId:MIDAS_MINE_ID,instanceId:`c${state.nextInstanceNum++}`},null,null];
    if(cardId===MIDAS_MINE_ID){player.hand=player.hand.filter(c=>c.cardId!==MIDAS_MINE_ID);player.midasRebel=0;}
    if(cardId!==MIDAS_CASTLE_ID&&card.midasRequirement?.includes('ปราสาท')){player.field={cardId:MIDAS_CASTLE_ID,instanceId:`c${state.nextInstanceNum++}`,ownerId:'player',biome:'CITADEL',tapped:false,activatedUsedThisTurn:false};player.midasMoltenGold=20;}
    if(cardId===MIDAS_CASTLE_ID||cardId==='midas-campaign-006'||cardId==='midas-campaign-008'||cardId==='midas-campaign-021')player.hand.push(practiceCard(MIDAS_SMALL_GOLD_ID),practiceCard(MIDAS_SMALL_GOLD_ID),practiceCard(MIDAS_LARGE_GOLD_ID));
    if(cardId!==MIDAS_MINE_ID&&cardId!=='midas-campaign-040'){
      if(!player.board[0])placeMinionInSlot(state,'player',getCardDef('midas-campaign-035'),`c${state.nextInstanceNum++}`,0);
      if(!player.board[1])placeMinionInSlot(state,'player',getCardDef('midas-campaign-036'),`c${state.nextInstanceNum++}`,1);
      player.deck.unshift(practiceCard('midas-campaign-017'),practiceCard('midas-campaign-036'),practiceCard(MIDAS_CASTLE_ID));
      player.graveyard.push(practiceCard('midas-campaign-035'),practiceCard('midas-campaign-036'));
    }
  }
  if(cardId==='dec13-midas-003')player.hand[0].midasGauntletBonus=12;
  if(cardId==='dec13-midas-015')player.hand.push(practiceCard('dawn_squire'),practiceCard('dawn_squire'));
  if(cardId==='dec13-midas-012')player.field={
    cardId:'dec13-midas-013',instanceId:`c${state.nextInstanceNum++}`,ownerId:'player',biome:'CITADEL',tapped:false,activatedUsedThisTurn:false,
  };

  if(card.whiteHeroHpBelow!==undefined) {
    player.hero.hp=card.whiteHeroHpBelow-1;
    const legendary=findCardDef('dec11-white-051');
    if(legendary) player.hand.push({instanceId:`c${state.nextInstanceNum++}`,cardId:legendary.id});
  }
  if(card.id==='dec11-white-063') for(let i=0;i<6;i++)
    player.graveyard.push({cardId:'dec11-white-064',instanceId:`c${state.nextInstanceNum++}`});

  player.manaPickedThisTurn = true;
  for (const color of MANA_COLOR_ORDER) {
    player.maxManaPool[color] = player.manaPool[color] = Math.max(20,card.manaCost.colored[color]??0);
    player.resources[color] = 8;
  }
  for (const color of state.players.ai.deckColors) {
    state.players.ai.maxManaPool[color] = state.players.ai.manaPool[color] = 5;
  }
  if(cardId==='dec13-midas-027')player.resources.YELLOW=12;
  player.graveyard.push(...player.deck.splice(0, 3));
  if(card.tofuCampaignRow===22||card.tofuCampaignRow===23)player.deck.unshift(practiceCard(TOFU_KITCHEN_ID));
  if(card.tofuCampaignRow===48||card.tofuCampaignRow===49)player.deck.unshift(practiceCard(tofuCardId(card.tofuCampaignRow===48?71:81)));
  if (card.soulHarvestThreshold) {
    player.graveyard.push({...practiceCard(cardId),soulHarvestSouls:card.soulHarvestThreshold,
      ...(cardId==='ccr-black-088' && {potBuriedWithoutCast:true})});
  }
  state.players.ai.graveyard.push(...state.players.ai.deck.splice(0, 3));
  if (cardId==='dec13-green-007') player.deck.unshift(practiceCard(cardId),practiceCard(cardId),practiceCard('dec13-green-002'));
  // Both sides have legal creature targets, with the center/front pair still open.
  const practiceCopies = card.effects.find(e=>e.type==='SWORD_GRAVE_DISARM'||e.type==='SKELETON_QUEEN_CALL'||e.type==='WATER_SWORD_SPEED');
  if (practiceCopies) {
    const count=practiceCopies.type==='SKELETON_QUEEN_CALL'?4:practiceCopies.count;
    for(let i=0;i<count;i++) {
      const cardId=practiceCopies.type==='SKELETON_QUEEN_CALL'?'dec12-black-002':practiceCopies.type==='WATER_SWORD_SPEED' && i%2===1 ? practiceCopies.knifeCardId : practiceCopies.cardId;
      player.graveyard.push({instanceId:`c${state.nextInstanceNum++}`,cardId});
    }
  }
  if(card.effects.some(e=>e.type==='SKELETON_ARMY_FROM_GRAVE')) {
    for(let i=0;i<4;i++)player.graveyard.push(practiceCard('dec12-black-002'));
  }
  if (card.effects.some(e => e.type === 'HYDRA_GRAVE_DAMAGE')) {
    player.graveyard = ['dec11-grn-hydra-one-head', 'dec11-grn-hydra-one-head', 'dawn_squire',
      'dec11-grn-twinhead-hydra', 'dec11-grn-hydra-one-head']
      .map(cardId => ({ cardId, instanceId: `c${state.nextInstanceNum++}` }));
  }
  if(card.id==='dec12-gray-059'){
    // Demonstrate actual field and graveyard pulls with one stable eligible zone per side.
    player.graveyard=[];
    state.players.ai.graveyard=['dawn_squire','glo-grn-016','dawn_squire']
      .map(cardId=>({cardId,instanceId:`c${state.nextInstanceNum++}`}));
  }
  const maidEffect=card.effects.find(e=>e.type==='RECYCLE_MANOR_MAID'||e.type==='PROUD_MANOR_MAIDS'||e.type==='LAZY_MANOR_MAIDS');
  if (card.id==='dec12-black-050') player.deck.unshift({instanceId:`c${state.nextInstanceNum++}`,cardId:'dec12-black-051'});
  if (maidEffect?.type==='RECYCLE_MANOR_MAID' && maidEffect.chance!==undefined)
    player.deck.unshift({instanceId:`c${state.nextInstanceNum++}`,cardId:'dec12-black-065'});
  const target = getCardDef('glo-grn-016');
  for (const side of ['player', 'ai'] as const) {
    state.players[side].mulliganDone = true;
    const slots = side==='player'&&card.id==='dec13-eden-004'?[0,2,4,6]:card.id === 'glo-clr-gry-03' ? [0,2,4,6] : (card.id === 'dec12-black-034'||card.id==='dec13-purple-017') ? [0,3,6]
      : side==='ai'&&card.id==='glo-ctl-yel-12'?[0,1,5,6]
      : side==='player'&&card.id==='dec11-white-024'?[1,5]:[0,6];
    for (const slot of slots) {
      const isWhiteTarget=side==='player'&&card.creatureTargetFilter?.requiredManaColor==='WHITE';
      const isMaid=side==='player' && maidEffect!==undefined;
      const isSafeLegendary=((card.id==='dec12-black-034'||card.id==='dec13-purple-017')&&slot===3)||(card.id==='dec12-gray-059'&&side==='ai');
      const tofuFixture = side==='player'&&(slot===0||card.id==='dec13-eden-004')&&(['dec13-eden-004','dec13-eden-008','dec13-eden-009','dec13-eden-010','dec13-eden-015','dec13-eden-017','dec13-eden-002'].includes(cardId)||card.creatureTargetFilter?.requiredNameIncludes==='เต้าหู้');
      const def=side==='player'&&slot===0&&card.creatureTargetFilter?.requiredCardId ? getCardDef(card.creatureTargetFilter.requiredCardId)
        :side==='player'&&slot===0&&cardId.startsWith('dec13-ember-')?getCardDef('dec13-ember-001')
        :tofuFixture?getCardDef('dec11-white-057')
        :isSafeLegendary?getCardDef('dec11-grn-king-hedgehog')
        :side==='ai' && (card.id==='dec13-green-022'||card.id==='dec13-green-004') && slot===0 ? getCardDef('dec13-green-002')
        :isWhiteTarget?getCardDef('dec11-white-025'):isMaid?getCardDef(maidEffect.cardId):side==='player'&&cardId.startsWith('gbr-v2-red-')?getCardDef('gbr-v2-red-019'):target;
      const m=placeMinionInSlot(state, side, def, `c${state.nextInstanceNum++}`, slot, {isToken:!isWhiteTarget&&!isMaid&&!isSafeLegendary&&!(side==='player'&&(cardId.startsWith('gbr-v2-red-')||(slot===0&&cardId.startsWith('dec13-ember-'))))});
      if(cardId.startsWith('dec13-ember-')&&side==='ai'&&slot===0)m.statuses.burn=2;
      if(cardId==='dec13-eden-015'&&tofuFixture)m.edenAttackLoweredFrom=m.attack+2;
      if(card.id==='glo-clr-grn-03'&&slot===0){
        m.statuses.bleeding=1;
        m.statuses.bleedingDamage=[1];
      }
      if(side==='player'&&card.id==='dec11-white-006') m.statuses.burn=2;
      if(side==='player'&&card.id==='dec11-white-063') m.health=Math.max(1,m.maxHealth-3);
    }
  }
  // Show the effect with real eligible targets; a practice match must not make
  // a working card look inert simply because its printed prerequisite is absent.
  const enemy=state.players.ai;
  if(card.tofuCampaignRow&&[24,50,53,55,63,78,79,81].includes(card.tofuCampaignRow)){
    player.board[0]=null;const named=[24,53,81].includes(card.tofuCampaignRow)?48:71;
    const m=placeMinionInSlot(state,'player',getCardDef(tofuCardId(named)),practiceCard(tofuCardId(named)).instanceId,0);m.summoningSickness=false;m.tapped=false;
  }
  if(cardId==='glo-grn-026'){
    for(const m of player.board)if(m){m.summoningSickness=false;m.tapped=false;m.health=m.maxHealth=4;}
  }
  if(cardId==='glo-ctl-grn-09'||cardId==='dec13-green-022'||cardId==='dec11-blue-011'){
    const m=enemy.board[0];if(m){if(!m.keywords.includes('FLYING'))m.keywords.push('FLYING');m.health=m.maxHealth=5;}
  }
  if(cardId==='glo-ctl-grn-04')for(const m of enemy.board)if(m)m.tapped=true;
  if(cardId==='glo-grn-028'){
    player.board[0]=null;
    placeMinionInSlot(state,'player',getCardDef('glo-grn-020'),practiceCard('glo-grn-020').instanceId,0);
  }
  if(cardId==='ccr-green-041'&&player.board[0]){
    const m=player.board[0];m.maxHealth=5;m.health=2;m.survivedCombatHpDamage=true;
  }
  if(cardId==='ccr-green-082')player.graveyard.push(practiceCard('glo-grn-005'));
  if(cardId==='gbr-v2-blue-070')player.deck.unshift(practiceCard('dec11-blue-047'));
  if(cardId==='dec11-blue-066'){
    enemy.hero.statuses.burn=2;
    for(const m of [...player.board,...enemy.board])if(m)m.statuses.burn=2;
    player.hero.statuses.burn=2;
  }
  if(cardId==='dec11-blue-027'){
    for(const m of player.board)if(m){m.statuses.wet=1;m.statuses.wetTurns=[2];}
    player.hand.push(practiceCard('ccr-blue-046'));
  }
  if(card.salvageSpell&&cardId.startsWith('ccr-blue-')){
    const flank=cardId==='ccr-blue-094';
    const adjacentSlots=flank?[1]:[2,4];
    if(flank){player.board[0]=null;if(enemy.board[0])enemy.board[0].summoningSickness=false;}
    for(const slot of adjacentSlots){
      const m=placeMinionInSlot(state,'player',getCardDef(cardId==='ccr-blue-126'?'ccr-blue-113':'ccr-blue-114'),practiceCard('ccr-blue-114').instanceId,slot);
      m.summoningSickness=false;m.tapped=false;
    }
    if(!flank&&!enemy.board[3]){
      const m=placeMinionInSlot(state,'ai',getCardDef('glo-grn-016'),practiceCard('glo-grn-016').instanceId,3);
      m.summoningSickness=false;m.tapped=false;
    }
  }
  if(cardId==='ccr-blue-112'){
    if(player.board[0])player.board[0].health=player.board[0].maxHealth=3;
    if(enemy.board[0])enemy.board[0].health=enemy.board[0].maxHealth=7;
  }
  if(cardId==='ccr-black-040')player.graveyard.push(practiceCard('dawn_squire'));
  if(cardId==='dec13-ember-022'||cardId==='ccr-yellow-026'){
    state.turnStep='COMBAT_TRICKS';
    state.combat={attackingPlayer:'player',defendingPlayer:'ai',attackers:[player.board[0]!.instanceId],blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
  }
  if (cardId==='ccr-yellow-106') {
    const target=state.players.ai.board.find(m=>m!==null);
    if (target) target.tapped=true;
  }
  if (cardId==='ccr-yellow-050') {
    const target=state.players.ai.board.find(m=>m!==null);
    if (target) target.keywords.push('FLYING');
  }
  if(cardId==='ccr-blue-035'||cardId==='ccr-blue-098'){
    const target=state.players.ai.board.find(m=>m!==null);
    if(target){target.health=target.maxHealth=8;target.statuses.wet=2;target.statuses.wetTurns=[2,2];target.statuses.freeze=1;}
  }
  if(cardId==='ccr-yellow-074'){
    const blocker=player.board.find(m=>m!==null)!;
    const attacker=state.players.ai.board.find(m=>m!==null)!;
    state.activePlayer='ai';
    state.turnStep='COMBAT_TRICKS';
    state.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:[attacker.instanceId],
      blockers:{[attacker.instanceId]:[blocker.instanceId]},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
  }
  if(cardId==='ccr-blue-082'||cardId==='ccr-blue-083'){
    const target=state.players.ai.board.find(m=>m!==null);
    if(target) target.statuses.freeze=1;
    if(cardId==='ccr-blue-083'){
      for(const target of state.players.ai.board.filter(m=>m!==null).slice(0,2)) target.statuses.freeze=1;
    }
  }
  if (cardId==='dec13-frost-015'||cardId==='dec11-blue-008') {
    const examples=state.players.ai.board.filter(Boolean).slice(0,3);
    for (const creature of examples) if(creature){creature.statuses.wet=2;creature.statuses.wetTurns=[2,2];}
  }
  if(cardId==='dec13-frost-003')for(const m of player.board)if(m){m.tapped=false;m.summoningSickness=false;}
  if(['ccr-blue-096','ccr-blue-097','ccr-blue-103'].includes(cardId)){
    if(cardId!=='ccr-blue-097')for(let n=0;n<6;n++)player.hand.push(practiceCard(FROST_WATER_KNIFE));
    if(cardId!=='ccr-blue-096')for(let n=0;n<6;n++)player.hand.push(practiceCard(FROST_ICE_KNIFE));
  }
  if(cardId==='ccr-black-019')state.timeOfDay='NIGHT';
  if(cardId==='ccr-black-061')player.hero.hp=17;
  if(cardId==='ccr-yellow-109') for(const m of player.board)if(m)m.tapped=true;
  if(cardId==='glo-ctl-yel-05'){
    player.board.fill(null);
    for(const index of [1,2,6]) placeMinionInSlot(state,'player',getCardDef('ccr-yellow-010'),`c${state.nextInstanceNum++}`,index);
  }
  if(cardId==='glo-ctl-yel-11'||card.opponentTurnOnly){
    const defenders=player.board.filter(m=>m!==null);
    const attackers=state.players.ai.board.filter(m=>m!==null);
    state.activePlayer='ai';
    state.turnStep='COMBAT_TRICKS';
    state.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:attackers.map(m=>m.instanceId),
      blockers:Object.fromEntries(attackers.map((m,i)=>[m.instanceId,[defenders[i].instanceId]])),
      blockedSnapshot:Object.fromEntries(attackers.map(m=>[m.instanceId,true])),priorityPlayer:'player',tricksPassedBy:[]};
  }
  if (cardId==='ccr-yellow-057') player.board.filter(m=>m!==null).forEach(m=>{m.tapped=true;});
  if (cardId==='ccr-black-041') player.hand.push({cardId:'dawn_squire',instanceId:`c${state.nextInstanceNum++}`});
  if (cardId==='ccr-green-078') player.deck.unshift({cardId:'ccr-green-147',instanceId:`c${state.nextInstanceNum++}`});
  if (cardId==='ccr-blue-141') player.deck.unshift({cardId,instanceId:`c${state.nextInstanceNum++}`});
  if (cardId==='ccr-yellow-078') player.field={cardId:'gbr-v2-blue-162',instanceId:`c${state.nextInstanceNum++}`,ownerId:'player',biome:'STONE',tapped:true,activatedUsedThisTurn:false};
  if (cardId==='ccr-yellow-111') player.deck.unshift(...Array.from({length:4},()=>({cardId:'dawn_squire',instanceId:`c${state.nextInstanceNum++}`})));
  if (cardId==='ccr-blue-041') player.hand.push(...['ccr-blue-046','ccr-blue-072'].map(cardId=>({cardId,instanceId:`c${state.nextInstanceNum++}`})));
  if (cardId==='ccr-blue-095') player.graveyard.push(...['dec11-blue-046','dec13-frost-021'].flatMap(cardId=>Array.from({length:3},()=>({cardId,instanceId:`c${state.nextInstanceNum++}` }))));
  if (cardId==='ccr-black-087') player.graveyard.push({cardId:'core-refresh-blk-020',instanceId:`c${state.nextInstanceNum++}`});
  if (cardId==='ccr-yellow-064') player.graveyard.push({cardId,instanceId:`c${state.nextInstanceNum++}`});
  if (cardId==='ccr-blue-046') player.deck.unshift(...['ccr-blue-019','ccr-blue-024'].map(cardId=>({cardId,instanceId:`c${state.nextInstanceNum++}`})));
  if (cardId==='ccr-blue-072') player.deck.unshift({cardId:'ccr-blue-045',instanceId:`c${state.nextInstanceNum++}`});
  if(cardId==='ccr-blue-071')
    player.deck.unshift({cardId:'dec13-frost-014',instanceId:`c${state.nextInstanceNum++}`});
  if(cardId==='ccr-green-043')
    player.graveyard.push({cardId:'ccr-green-039',instanceId:`c${state.nextInstanceNum++}`});
  if(cardId==='ccr-yellow-102')
    player.board.filter(m=>m!==null).forEach(m=>{m.health=Math.max(1,m.maxHealth-3);});
  if(cardId==='ccr-green-038'){
    player.manaPool.GREEN = Math.max(0,player.maxManaPool.GREEN - 2);
    player.tappedLands.GREEN = 2;
  }
  if(cardId==='dec13-frost-016')player.resources.BLUE=Math.max(6,player.resources.BLUE);
  if(cardId==='gbr-v2-green-150'){
    player.board[6]=null;
    placeMinionInSlot(state,'player',getCardDef('dec11-grn-king-hedgehog'),'gbr-haven-king',6);
    state.players.ai.board.filter(m=>m!==null).forEach(m=>{m.statuses.bleeding=1;m.statuses.bleedingDamage=[1];});
  }
  // GBR v2: seed the precise prerequisite rather than bypassing normal validation.
  const redRow = cardId.startsWith('gbr-v2-red-') ? Number(cardId.slice(-3)) : 0;
  const addGrave = (id:string,n:number) => { for(let i=0;i<n;i++) player.graveyard.push(practiceCard(id)); };
  if(cardId==='ccr-green-085'){
    player.graveyard=['dec11-grn-twinhead-hydra','glo-grn-014','dec11-grn-hydra-one-head','dec11-grn-twinhead-hydra','glo-grn-014','dec11-grn-hydra-one-head','dawn_squire'].map(practiceCard);
    for(const m of enemy.board)if(m){m.health=m.maxHealth=20;m.armor=0;}
  }
  if([26,53].includes(redRow)){enemy.hero.armor=5;if(redRow===53)player.hero.armor=5;}
  if(redRow===45&&player.board[0]){player.board[0].statuses.wet=2;player.board[0].statuses.wetTurns=[2,2];player.board[0].statuses.freeze=1;}
  if([70,85].includes(redRow))for(const side of ['player','ai'] as const){
    const m=placeMinionInSlot(state,side,getCardDef('iron_golem'),practiceCard('iron_golem').instanceId,3);
    m.health=m.maxHealth=12;
  }
  if(redRow===76)player.deck.unshift(practiceCard('gbr-v2-red-085'));
  if(redRow===66) player.hand.push(practiceCard('gbr-v2-red-013'),practiceCard('gbr-v2-red-015'));
  if(redRow===73) addGrave('gbr-v2-red-013',4);
  if(redRow===75) addGrave('gbr-v2-red-020',4);
  if(redRow===77) player.hero.armor=8;
  if(redRow===111) addGrave('gbr-v2-red-051',7);
  if(redRow===124) player.hand.push(...['gbr-v2-red-013','gbr-v2-red-015','gbr-v2-red-017','gbr-v2-red-019','gbr-v2-red-020'].map(practiceCard));
  if([61,97,104,109,110].includes(redRow)) player.field={
    cardId:'gbr-v2-red-085',instanceId:`c${state.nextInstanceNum++}`,ownerId:'player',biome:'VOLCANO',tapped:false,activatedUsedThisTurn:false,
  };
  if([69,93,94,95,105,115,126].includes(redRow))
    state.players.ai.board.filter(m=>m!==null).forEach(m=>{m.statuses.burn=2;});
  if([78,79].includes(redRow)){
    const attacker=player.board[0]!,blocker=state.players.ai.board[0]!;
    blocker.keywords.push('WALL');
    state.turnStep='COMBAT_TRICKS';
    state.combat={attackingPlayer:'player',defendingPlayer:'ai',attackers:[attacker.instanceId],
      blockers:{[attacker.instanceId]:[blocker.instanceId]},blockedSnapshot:{[attacker.instanceId]:true},priorityPlayer:'player',tricksPassedBy:[]};
  }
  if(redRow===80) state.players.ai.board.filter(m=>m!==null).forEach(m=>m.keywords.push('FIRST_STRIKE'));
  if(['gbr-v2-blue-100','gbr-v2-blue-101'].includes(cardId))
    player.hand.push(practiceCard(cardId.endsWith('100')?'gbr-v2-blue-101':'gbr-v2-blue-100'));
  if(['gbr-v2-blue-129','gbr-v2-blue-130'].includes(cardId)) {
    player.graveyard.push(...[FROST_WATER_KNIFE,FROST_ICE_KNIFE].flatMap(id=>Array.from({length:5},()=>practiceCard(id))));
  }
  if(cardId==='gbr-v2-blue-151') player.resources.BLUE=20;
  // White V2 practice uses actual legal preconditions, not bypasses.
  if(cardId==='core-white-v2-036')player.deck.unshift(practiceCard('dec11-white-056'),practiceCard('dec11-white-025'));
  if(cardId==='core-white-v2-037')player.hand.push(practiceCard('dec11-white-056'),practiceCard('core-white-v2-035'));
  if(cardId==='core-white-v2-093'||cardId==='core-white-v2-134')player.graveyard.push(practiceCard('dec11-white-025'),practiceCard('dec11-white-019'),practiceCard('dec11-white-051'));
  if(cardId==='core-white-v2-127')enemy.coreWhiteLastHeroDamage={turn:state.turnNumber-1,ids:enemy.board.filter(m=>m!==null).map(m=>m.instanceId)};
  if(cardId==='core-white-v2-128')enemy.coreWhiteLastAttackers={turn:state.turnNumber-1,ids:enemy.board.filter(m=>m!==null).slice(0,2).map(m=>m.instanceId)};
  if(cardId==='core-white-v2-157'){player.coreWhiteCardDamage=9;player.coreWhiteFriendlyHeal=4;enemy.coreWhiteCardDamage=12;enemy.coreWhiteFriendlyHeal=3;}
  if(['core-white-v2-033','core-white-v2-097','core-white-v2-116','core-white-v2-138'].includes(cardId))enemy.hero.hp=20;
  // Million Year uses real card instances and normal reducer validation.
  if(cardId.startsWith('million-year-')){
    const place=(side:'player'|'ai',id:string,slot:number)=>{
      state.players[side].board[slot]=null;
      const m=placeMinionInSlot(state,side,getCardDef(id),practiceCard(id).instanceId,slot);
      m.summoningSickness=false;return m;
    };
    if(cardId==='million-year-004'){
      initAmber(state);
      player.hand=Array.from({length:5},()=>practiceCard('million-year-041'));
      announceAmberStart(state,[]);
      player.resources.GREEN=player.resources.GRAY=0;
    }
    if(cardId==='million-year-token-amber-prison'){
      player.hand=[practiceCard('million-year-011')];
      player.manaPool.GREEN=player.manaPool.GRAY=20;
    }
    if(cardId==='million-year-010')place('player','million-year-019',0);
    if(cardId==='million-year-016')player.hand.push(practiceCard('million-year-018'));
    if(cardId==='million-year-018'){
      const result=createDinosaurEgg(state.rngState);state.rngState=result.nextState;
      player.deck.unshift({...practiceCard(eggId),createdToken:true,myrEgg:result.egg});
    }
    if(cardId==='million-year-023'){
      player.board.fill(null);
      place('player','million-year-020',2);place('player','million-year-019',3);place('player','million-year-034',4);
    }
    if(cardId==='million-year-040')place('player','million-year-035',0);
    if(cardId===eggId){
      const result=createDinosaurEgg(state.rngState);state.rngState=result.nextState;
      player.hand[0].myrEgg=result.egg;
    }
    if(cardId==='million-year-008'){
      player.board.fill(null);place('player','million-year-019',0);
      player.hand.push(practiceCard('million-year-020'));
      player.deck.unshift(practiceCard('million-year-034'));
    }
    if(cardId==='million-year-009')for(let slot=0;slot<7;slot++){
      const m=place('ai','iron_golem',slot);m.health=m.maxHealth=12;m.armor=0;
    }
    if(cardId==='million-year-014'){
      player.board.fill(null);place('player','million-year-008',0);place('player','million-year-009',3);
    }
    if(cardId==='million-year-017'||cardId==='million-year-035'){
      player.board.fill(null);place('player','million-year-035',0);place('player','million-year-035',6);
    }
    if(cardId==='million-year-021'||cardId==='million-year-024'){
      const m=place('ai','iron_golem',0);m.health=m.maxHealth=12;m.armor=0;
    }
    if(cardId==='million-year-025'){
      player.graveyard.push(...Array.from({length:9},()=>practiceCard('million-year-041')));
      player.resources.GREEN=player.resources.GRAY=0;
    }
    if(cardId==='million-year-027'||cardId==='million-year-028'){
      player.deck.unshift(practiceCard('million-year-034'),practiceCard('million-year-019'),practiceCard('dec13-time-007'));
    }
    if(cardId==='million-year-029'){
      player.board.fill(null);const m=place('player','million-year-020',0);m.attack=8;m.health=m.maxHealth=20;
      for(const slot of [0,3,6]){const enemyMinion=place('ai','million-year-034',slot);enemyMinion.armor=0;}
      player.hero.hp=20;
    }
    if(cardId==='million-year-037'){
      const ally=place('player','million-year-022',0);ally.attack=8;
      const m=place('ai','iron_golem',0);m.health=m.maxHealth=12;m.armor=0;
    }
    if(cardId==='million-year-045'){
      const m=place('ai','million-year-020',0);m.health=m.maxHealth=8;
      player.hero.hp=20;
    }
    if(cardId==='million-year-token-ancient-dino-meat'||cardId==='million-year-token-ancient-dino-meat-cooked'){
      player.hero.hp=20;const m=place('player','million-year-009',0);m.health=1;
    }
    if(cardId==='million-year-token-ankylosaurus-tail')place('ai','million-year-034',0);
  }
  prepareManorV2Practice(state,card);
  if(cardId==='gray-v2-116')for(const m of enemy.board)if(m)m.enteredBoardAtTurn=1;
  return state;
}
