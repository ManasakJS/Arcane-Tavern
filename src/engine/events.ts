import type {
  AiDifficulty,
  EndReason,
  FieldBiome,
  Keyword,
  ManaColor,
  ManaPool,
  MatchResult,
  PlayerId,
  StatusKind,
  TargetRef,
  TimeOfDay,
  TurnStep,
} from './types';

export type GameEvent =
  | { id:string; type:"MILLION_YEAR_RESOLVED"; playerId:PlayerId; cardId:string; instanceId?:string; mode:"start"|"threshold"|"amber-eggs"|"amber-buff"|"field-time"|"field-hand"|"field-roll"|"field-choice"|"field-era"; stage?:number; era?:number; cards?:number; affected?:number; roll?:number; waitingChoice?:boolean; time?:number; green?:number; amber?:number; bonus?:'GREEN'|'AMBER'|'TIME'|'RESIN'|'FEAST' }
  | {
      id: string;
      type: 'GAME_STARTED';
      matchId: string;
      firstPlayer: PlayerId;
      playerDeckId: string;
      aiDeckId: string;
      playerColor: ManaColor;
      aiColor: ManaColor;
      playerColors: ManaColor[];
      aiColors: ManaColor[];
      aiDifficulty: AiDifficulty;
    }
  | {
      id: string;
      type: 'MULLIGAN_RESOLVED';
      playerId: PlayerId;
      replacedCount: number;
      newInstanceIds: string[];
    }
  | {
      id: string;
      type: 'TURN_STARTED';
      turnNumber: number;
      roundNumber: number;
      activePlayer: PlayerId;
      timeOfDay: TimeOfDay;
      dayNightTurnsElapsed?: number;
    }
  | {
      id: string;
      type: 'PHASE_CHANGED';
      turnNumber: number;
      from: TurnStep;
      to: TurnStep;
      priorityPlayer: PlayerId;
    }
  | {
      id: string;
      type: 'TURN_MANA_PICKED';
      playerId: PlayerId;
      color: ManaColor;
      amount: number;
      roundNumber: number;
      manaPool: ManaPool;
      maxManaPool: ManaPool;
    }
  | {
      id: string;
      type: 'MANA_UPDATED';
      playerId: PlayerId;
      manaPool: ManaPool;
      maxManaPool: ManaPool;
      tappedLands: ManaPool;
      mana: number;
      maxMana: number;
      tempMana: number;
    }
  | {
      id: string;
      type: 'CARD_DRAWN';
      playerId: PlayerId;
      instanceId: string;
      cardId: string;
      handCount: number;
      deckRemaining: number;
    }
  | {
      id: string;
      type: 'CARD_BURNED';
      playerId: PlayerId;
      instanceId: string;
      cardId: string;
      reason: 'HAND_FULL';
    }
  | {
      id: string;
      type: 'DRAW_HAND_CHOICE_RESOLVED';
      playerId: PlayerId;
      destination: 'DISCARD' | 'BOTTOM' | 'BURY_CREATURE' | 'FORGE_DRILL' | 'HOUSEKEEPER_BOTTOM' | 'GRAY_DRAGON_EYES' | 'END_TURN_DISCARD' | import('./whiteEden').EdenHandChoice;
      discardedCount?: number;
    }
  | {
      id: string;
      type: 'HAND_BURN_EXPIRED';
      playerId: PlayerId;
      count: number;
    }
  | {
      id: string;
      type: 'FATIGUE_DAMAGE';
      playerId: PlayerId;
      fatigueCount: number;
      amount: number;
      remainingHp: number;
    }
  | {
      id: string;
      type: 'CARD_PLAYED';
      playerId: PlayerId;
      instanceId: string;
      cardId: string;
      manaSpent: number;
      target?: TargetRef;
      targets?: TargetRef[];
    }
  | {
      id: string;
      type: 'MINION_SUMMONED';
      royalRite?:'army'|'command'|'return';
      royalSource?:string;
      souls?:number;
      royalReturns?:number;
      playerId: PlayerId;
      instanceId: string;
      cardId: string;
      boardIndex: number;
      slotIndex: number;
      attack: number;
      health: number;
      keywords: Keyword[];
      isToken: boolean;
    }
  | { id:string; type:'FIELD_UNTAPPED'; ownerId:PlayerId; instanceId:string; sourceCardId:string }
  | {
      id: string;
      type: 'FIELD_PLAYED';
      playerId: PlayerId;
      instanceId: string;
      cardId: string;
      biome: FieldBiome;
      replacedCardId?: string;
    }
  | {
      id: string;
      type: 'ABILITY_ACTIVATED';
      playerId: PlayerId;
      sourceKind: 'MINION' | 'FIELD';
      instanceId: string;
      cardId: string;
      abilityId: string;
      xValue?: number;
      target?: TargetRef;
    }
  | {
      id: string;
      type: 'BATTLECRY_TRIGGERED';
      playerId: PlayerId;
      sourceInstanceId: string;
      cardId: string;
      target?: TargetRef;
      targets?: TargetRef[];
    }
  | {
      id: string;
      type: 'FINAL_TRIGGER_FIRED';
      playerId: PlayerId;
      sourceInstanceId: string;
      cardId: string;
    }
  | {
      id: string;
      type: 'METEOR_IMPACT';
      playerId: PlayerId;
      cardId: string;
    }
  | {
      id: string;
      type: 'SCHEDULED_SPELL_IMPACT';
      playerId: PlayerId;
      cardId: string;
    }
  | {
      id: string;
      type: 'SPELL_CAST';
      playerId: PlayerId;
      instanceId: string;
      cardId: string;
      target?: TargetRef;
      targets?: TargetRef[];
    }
  | {
      id: string;
      type: 'COSMIC_CLOCK_RESET_RESOLVED';
      playerId: PlayerId;
      mode: 'gray-life' | 'gray-time';
      hp: number;
      maxHp: number;
      clockMs: number;
    }
  | {id:string;type:'MONUMENT_VFX';playerId:PlayerId;instanceId?:string;mode:'point'|'arm'|'discount'|'buff'|'reward'|'double';points:number;cost?:number;sourceSlot?:number;buffs?:{slot:number;attack:number;health:number}[];discounts?:number[];armor?:number;cardCount?:number}
  | {id:string;type:'MIDAS_CASTLE_RESOLVED';playerId:PlayerId;cardId:string;instanceId:string;small:number;large:number;odds:number;success:boolean;slots:number[]}
  | {id:string; type:'EXCALIBUR_RESOLVED'; playerId:PlayerId; cardId:string; mode:'wave'|'legendary'; destroyed:number[]}
  | {id:string; type:'ROYAL_MOBILIZATION_RESOLVED'; playerId:PlayerId; cardId:string; instanceId:string; summons:number[]; missed:number; buffs:{slot:number;attack:number;health:number}[]}
  | {id:string; type:'IMPERIAL_COMMAND_RESOLVED'; playerId:PlayerId; cardId:string; instanceId:string; drawn:number; discounts:number[]}
  | {id:string;type:'GRAY_V2_LUCK_ROLLED';playerId:PlayerId;sourceInstanceId:string;kind:'DICE_CAT'|'TICKET_LUCK';face?:number;odds?:number;success:boolean}
  | {id:string;type:'GRAY_V2_TIMELINE_TRIGGER';playerId:PlayerId;power:import('./grayV2Timeline').GrayV2TimelinePower;stage:number}
  | {id:string;type:'GRAY_V2_CONTRACT_RESOLVED';playerId:PlayerId;cardId:string;choices:readonly string[]}
  | {id:string;type:'GRAY_V2_AFK_COMPLETED';playerId:PlayerId;mode:'manual'|'timeout'|'forced'}
  | {id:string;type:'LEDGER_RESOLVED';playerId:PlayerId;instanceId:string;armor:{side:PlayerId;amount:number}[];drawn:number}
  | {id:string;type:'ARMORY_RETURN_RESOLVED';playerId:PlayerId;instanceId:string;ownerId:PlayerId;slot:number;returned:boolean;drawn:number}
  | {id:string;type:'FRIED_RICE_RESOLVED';playerId:PlayerId;instanceId:string;color:ManaColor|null;amount:number}
  | {id:string; type:'KING_MANA_RESOLVED'; playerId:PlayerId; cardId:string; mode:'max'|'temporary'; amount:number}
  | { id:string; type:'RESTLESS_DEAD_RESOLVED'; playerId:PlayerId; cardId:string; instanceId:string; returned:{slot:number;attack:number;health:number}[]; overflow:number; buffs:{slot:number;attack:number;health:number}[] }
  | { id:string; type:'BLOOD_ARMY_RESOLVED'; playerId:PlayerId; cardId:string; instanceId:string; hpPaid:number; refund:number; summons:{slot:number;attack:number;health:number}[] }
  | { id:string; type:'SKELETON_SWORD_RESOLVED'; playerId:PlayerId; cardId:string; instanceId:string; target:TargetRef; exiled:number; damage:number; armor:number }
  | { id:string; type:'VAMPIRE_MANOR_RESOLVED'; playerId:PlayerId; cardId:string; instanceId:string; choice:'valerian'|'evangeline'; hpPaid:number; summonSlots:number[]; rewardCount:number }
  | { id:string; type:'NECROPOLIS_ZONE_TRANSFER'; playerId:PlayerId; cardId:string; instanceId:string; mode:'mill'|'draw'|'recycle'; count:number }
  | { id:string; type:'SKELETON_ARMY_RESOLVED'; playerId:PlayerId; cardId:string; instanceId:string; summons:{slot:number}[]; buffs:{slot:number;attack:number;health:number}[] }
  | { id:string; type:'MADNESS_INFUSION_RESOLVED'; playerId:PlayerId; cardId:string; instanceId:string; stage:number; hpPaid:number; outcome:'paid'|'empty'|'ended'; buffs:{slot:number;amount:number}[] }
  | { id:string; type:'FROSTWATER_SWORD_STRUCK'; playerId:PlayerId; cardId:string; instanceId:string; index:number; target:TargetRef; status:'wet'|'freeze'; statusEventId?:string }
  | { id: string; type: 'INFERNAL_PILLAR_ERUPTED'; playerId: PlayerId; ownerId: PlayerId; cardId: string; instanceId: string; slotIndex: number; index:number; power:number }
  | {id:string;type:'GRAY_V2_OUTSIDE_FIELD_PHASED';playerId:PlayerId;instanceId:string;cardId:string}
  | {id:string;type:'GRAY_V2_BOUQUET_RESOLVED';playerId:PlayerId;sourceInstanceId:string;handRemoved:number;boardRemoved:number;graveRemoved:number}
  | {id:string;type:'GRAY_V2_BRIDE_WORK_PROGRESS';playerId:PlayerId;remaining:number;received:number;initial:boolean}
  | {id:string;type:'GRAY_V2_OUTSIDE_RETURNED';playerId:PlayerId;cardId:string;instanceId:string}
  | {id:string;type:'GRAY_V2_MALL_ROLLED';playerId:PlayerId;face:number;points:number;destroyed:boolean}
  | {id:string;type:'GRAY_V2_JACKPOT_RESOLVED';playerId:PlayerId;order:number[];results?:{result:number;count:number;decrease?:number}[]}
  | {id:string;type:'GRAY_V2_FATE_ROLLED';playerId:PlayerId;outcome:number;pips:number}
  | {id:string;type:'GRAY_V2_WAGER_ROLLED';playerId:PlayerId;seconds:number;guess:'HEADS'|'TAILS';result:'HEADS'|'TAILS'}
  | {id:string;type:'GRAY_V2_SLOTS_ROLLED';playerId:PlayerId;symbols:[number,number,number]}
  | { id: string; type: 'SUN_DICE_ROLLED'; playerId: PlayerId; cardId: string; instanceId: string; face: 1|2|3|4|5|6 }
  | { id: string; type: 'FATE_SUN_RESOLVED'; playerId: PlayerId; cardId: string; instanceId: string; result: 'heads'|'tails'; guesses: Record<PlayerId,'heads'|'tails'> }
  | { id: string; type: 'EXILE_TIMELINE_RESTORED'; returned: Record<PlayerId,number> }
  | {
      id: string;
      type: 'TEMPORAL_CHAOS_RESOLVED';
      waves: Array<Array<
        { ownerId: PlayerId; zone: 'BOARD'; instanceId: string } |
        { ownerId: PlayerId; zone: 'GRAVE' }>>;
    }
  | {
      id: string;
      type: 'ATTACKERS_CONFIRMED';
      attackingPlayer: PlayerId;
      attackerInstanceIds: string[];
    }
  | {
      id: string;
      type: 'BLOCKERS_CONFIRMED';
      defendingPlayer: PlayerId;
      blockers: Record<string, string[]>;
    }
  | {
      id: string;
      type: 'CREATURE_TAPPED';
      ownerId: PlayerId;
      instanceId: string;
      tapped: boolean;
    }
  | {id:string;type:'TIME_DRAGON_AWAKENED';playerId:PlayerId;instanceId:string;slotIndex:number}
  | { id: string; type: 'CREATURE_MOVED'; ownerId: PlayerId; instanceId: string;
      cardId: string; fromSlot: number; toSlot: number }
  | { id: string; type: 'CREATURE_LEFT_BOARD'; ownerId: PlayerId; instanceId: string;
      cardId: string; destination: 'DECK_BOTTOM' | 'DECK_SHUFFLE' | 'DISSIPATED' | 'EXILE' | 'GRAVEYARD' }
  | {
      id: string;
      type: 'CREATURE_BOUNCED';
      ownerId: PlayerId;
      instanceId: string;
      cardId: string;
      burned: boolean;
    }
  | {
      id: string;
      type: 'CREATURE_PHASED_OUT';
      ownerId: PlayerId;
      instanceId: string;
      cardId: string;
      turns: number;
      sourceSpellId?: string;
    }
  | {
      id: string;
      type: 'CREATURE_PHASED_IN';
      ownerId: PlayerId;
      instanceId: string;
      cardId: string;
      slotIndex: number;
      attack: number;
      health: number;
      bounced?: boolean;
    }
  | {
      id: string;
      type: 'COMBAT_STRIKE';
      step: 'FIRST_STRIKE' | 'REGULAR';
      attackerInstanceId: string;
      target: TargetRef;
      amount: number;
      isTrampleOverflow?: boolean;
    }
  | {
      id: string;
      type: 'ATTACK_DECLARED';
      playerId: PlayerId;
      attackerInstanceId: string;
      target: TargetRef;
    }
  | {
      id: string;
      type: 'DAMAGE_DEALT';
      sourcePlayerId: PlayerId;
      sourceInstanceId?: string;
      sourceCardId?: string;
      target: TargetRef;
      amount: number;
      armorAbsorbed?: number;
      moltenArmorAbsorbed?:number;
      piercing?: boolean;
      remainingHp: number;
    }
  | {
      id: string;
      type: 'HERO_HP_RESET';
      playerId: PlayerId;
      hp: number;
      maxHp: number;
    }
  | {
      id: string;
      type: 'HEALING_DONE';
      sourcePlayerId: PlayerId;
      sourceCardId?: string;
      target: TargetRef;
      amount: number;
      newHp: number;
    }
  | {
      id: string;
      type: 'ARMOR_GAINED' | 'ARMOR_REMOVED';
      sourcePlayerId: PlayerId;
      target: TargetRef;
      amount: number;
      newArmor: number;
    }
  | {
      id: string;
      type: 'STATUS_APPLIED';
      sourcePlayerId: PlayerId;
      sourceCardId?: string;
      sourceInstanceId?: string;
      target: TargetRef;
      status: StatusKind;
      amount: number;
      totalStacks: number;
    }
  | {
      id: string;
      type: 'STATUS_REMOVED';
      sourcePlayerId: PlayerId;
      target: TargetRef;
      status: StatusKind;
      amount: number;
      totalStacks: number;
      innateFreeze?: true;
    }
  | {
      id: string;
      type: 'STATUS_TRIGGERED';
      playerId: PlayerId;
      target: TargetRef;
      status: StatusKind;
      amount: number;
      remainingHp: number;
    }
  | {
      id: string;
      type: 'STATUS_EVOLVED';
      playerId: PlayerId;
      target: TargetRef;
      fromStatus: StatusKind;
      toStatus: 'laceration' | 'combustion';
      stacks: number;
      totalStacks: number;
      damage?: number;
    }
  | {
      id: string;
      type: 'POISON_LETHAL';
      ownerId: PlayerId;
      instanceId: string;
      cardId: string;
    }
  | {
      id: string;
      type: 'COMBAT_WEAR_APPLIED';
      ownerId: PlayerId;
      instanceId: string;
      attackDelta: number;
      healthDelta: number;
      newAttack: number;
      newHealth: number;
      newMaxHealth: number;
    }
  | {
      id: string;
      type: 'TIME_OF_DAY_CHANGED';
      from: TimeOfDay;
      to: TimeOfDay;
      roundNumber: number;
      turnNumber?: number;
      reason: 'AUTO_CYCLE' | 'CARD_EFFECT';
    }
  | {
      id: string;
      type: 'GRAVEYARD_UPDATED';
      playerId: PlayerId;
      count: number;
      addedCardIds?: string[];
      removedCardIds?: string[];
    }
  | {
      id: string;
      type: 'RESOURCE_GAINED';
      playerId: PlayerId;
      color: ManaColor;
      amount: number;
      newTotal: number;
      sourceCardId?: string;
    }
  | {
      id: string;
      type: 'RESOURCE_USED';
      playerId: PlayerId;
      color: ManaColor;
      costPaid: number;
      remaining: number;
      usesThisTurn: number;
      removedByOpponent?: true;
      target?: TargetRef;
    }
  | {
      id: string;
      type: 'CLOCK_UPDATED';
      remainingMs: Record<PlayerId, number>;
      ownerTurnElapsedMs?: Record<PlayerId, number>;
      turnRemainingMs: number;
      activeClockPlayer: PlayerId | null;
    }
  | {
      id: string;
      type: 'MINION_BUFFED';
      playerId: PlayerId;
      targetInstanceId: string;
      attackDelta: number;
      healthDelta: number;
      newAttack: number;
      newHealth: number;
      newMaxHealth: number;
      grantedKeywords?: Keyword[];
      temporary?: boolean;
      /** Actual penalty source, only emitted for Solar Wall combat declarations. */
      solarWall?: {canceled:boolean};
    }
  | {
      id: string;
      type: 'MINION_DIED';
      harvestedBy?:string[];
      royalFate?:'exile'|'waiting';
      ownerId: PlayerId;
      instanceId: string;
      cardId: string;
      boardIndex: number;
      slotIndex: number;
    }
  | {
      id: string;
      type: 'END_OF_TURN_CLEANUP';
      turnNumber: number;
      healedCount: number;
      clearedBuffCount: number;
    }
  | {
      id: string;
      type: 'GAME_OVER';
      winner: Exclude<MatchResult, null>;
      reason: EndReason;
      turnNumber: number;
    };

export type GameEventType = GameEvent['type'];
