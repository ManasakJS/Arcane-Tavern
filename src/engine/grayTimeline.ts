import {noteTofuExile} from './tofuCampaign';
import {recordManorBloodLoss} from './manorBloodContract';
import { findCardDef } from './cardRegistry';
import { allocEventId, drawCards } from './effects';
import type { GameEvent } from './events';
import { shuffleWithRng } from './rng';
import { STARTING_HERO_HP, type CardInstance, type GameState, type PlayerId } from './types';

/** Record one actual, permanent zone exit. The discount includes all valid
 * cards exiled, but generated/noncollectible and grave-only tokens cannot go
 * into a deck. No transient hand deadlines are allowed to follow a restored card. */
export function recordPermanentExile(draft:GameState,zoneOwner:PlayerId,card:CardInstance,recoverable = true):void {
  noteTofuExile(draft,zoneOwner,card);
  const def=findCardDef(card.cardId);
  if (!def) return;
  draft.permanentExileCount=(draft.permanentExileCount??0)+1;
  if (!recoverable || card.soulHarvestSpent || !def.collectible || def.graveyardOnly || def.retired) return;
  const owner=draft.players[card.graveyardOriginalOwnerId??zoneOwner];
  (owner.exiledCards??=[]).push({
    instanceId:card.instanceId,cardId:card.cardId,
    ...(card.coloredManaDiscount && {coloredManaDiscount:{...card.coloredManaDiscount}}),
    ...(card.fixedManaPip && {fixedManaPip:card.fixedManaPip}),
    ...(card.activatedUseCount !== undefined && {activatedUseCount:card.activatedUseCount}),
    ...(card.gbrXinglingMask!==undefined&&{gbrXinglingMask:card.gbrXinglingMask}),
    ...(card.gbrXinglingUsedTurn!==undefined&&{gbrXinglingUsedTurn:card.gbrXinglingUsedTurn}),
    ...(card.handAttackBonus !== undefined && {handAttackBonus:card.handAttackBonus}),
    ...(card.handHealthBonus !== undefined && {handHealthBonus:card.handHealthBonus}),
    ...(card.handHealthPenalty !== undefined && {handHealthPenalty:card.handHealthPenalty}),
  });
}

/** Both heroes reset (not heal/damage). The permanent-exile count survives a
 * release of that archive, and each real instance goes back to its own deck. */
export function restoreExileTimeline(draft:GameState,events:GameEvent[]):void {
  const sides=['player','ai'] as const;
  const returned={player:draft.players.player.exiledCards?.length??0,ai:draft.players.ai.exiledCards?.length??0};
  for(const side of sides){
    const player=draft.players[side];
    const prior=player.hero.hp;player.hero.hp=STARTING_HERO_HP;
    recordManorBloodLoss(draft,side,Math.max(0,prior-player.hero.hp),events);
    player.hero.maxHp=Math.max(player.hero.maxHp,STARTING_HERO_HP);
    events.push({id:allocEventId(draft),type:'HERO_HP_RESET',playerId:side,
      hp:player.hero.hp,maxHp:player.hero.maxHp});

    const deck=[...player.deck,...(player.exiledCards??[])];
    delete player.exiledCards;
    const shuffle=shuffleWithRng(deck,draft.rngState);
    draft.rngState=shuffle.nextState;
    player.deck=shuffle.items;
    // A public exile/re-entry must not let opponent clients track which
    // anonymous deck slot or subsequent hand slot now corresponds to it.
    player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
  }

  events.push({id:allocEventId(draft),type:'EXILE_TIMELINE_RESTORED',returned});
  for(const side of sides){
    const player=draft.players[side];
    const draw=Math.min(player.deck.length,Math.max(0,8-player.hand.length));
    if (draw>0) drawCards(draft,side,draw,events);
  }
}
