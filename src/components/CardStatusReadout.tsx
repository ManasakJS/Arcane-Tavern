import {Shield} from 'lucide-react';
import {xinglingModesUsed,XINGLING_MODE_COUNT} from '@/engine/gbrBlueIds';
import {creatureFreezeChance} from '@/engine/status';
import {findCardDef} from '@/engine/cardRegistry';
import type { CardDefinition, CardInstance, CombatWear, FieldInstance, GameState, MinionInstance, StatusEffects, TimeOfDay } from '@/engine/types';
import { blackNecropolisCost } from '@/engine/batchNineteen';
import { creatureSleepStacks } from '@/engine/greenHydraQueen';
import { isW7Card, W7_FAITH_MAX, W7_RING_CYCLE, type W7State } from '@/engine/w7Mechanics';
import { useLocale } from '@/i18n/Locale';

type Tone = 'rose' | 'amber' | 'sky' | 'emerald' | 'violet' | 'slate';
type StatusItem = { id: string; label: string; tone: Tone; help?: [string, string] };
type CardStatusProps = {
  card: CardDefinition; minion?: MinionInstance; hand?: CardInstance; field?: FieldInstance;
  statuses?: StatusEffects; armor?: number; combatWear?: CombatWear;
  w7?: W7State; timeOfDay?: TimeOfDay; gameState?: GameState;
};

const palettes: Record<Tone, string> = {
  rose: 'bg-rose-950/95 border-rose-400/75 text-rose-100',
  amber: 'bg-amber-950/95 border-amber-400/75 text-amber-100',
  sky: 'bg-sky-950/95 border-sky-400/75 text-sky-100',
  emerald: 'bg-emerald-950/95 border-lime-500/75 text-lime-100',
  violet: 'bg-violet-950/95 border-violet-400/75 text-violet-100',
  slate: 'bg-slate-950/95 border-slate-400/75 text-slate-100',
};

const item = (id: string, label: string, tone: Tone, help?: [string, string]): StatusItem =>
  ({ id, label, tone, help });

/** New, per-creature counters; never use player-level Faith/Ring as creature stacks. */
export function getNewCreatureStatuses(card: CardDefinition, m: MinionInstance, gameState?: GameState): StatusItem[] {
  const result: StatusItem[] = [];
  if(gameState&&m.gbrRedWillBreakTurn===gameState.turnNumber&&(m.gbrRedWillBreakAmount??0)>0)result.push(item('red-will-break',`Break Their Will −${m.gbrRedWillBreakAmount} ATK`,'rose',['ลด ATK ตามสัดส่วน HP ที่เสียไป จนจบเทิร์น','ATK reduced proportionally to missing HP until end of turn']));
  if(card.id==='gbr-v2-red-124')result.push(item('valkarian-discard',`Discard ${m.gbrRedValkarianDiscarded??0}/4`,'rose',['ทิ้งสะสมได้ 4 ใบตลอดการอยู่บนสนาม','Lifetime discard cap while on board']));
  if(m.myrEgg)result.push(item('myr-egg',`Hatch ${m.myrEgg.remainingTurns}/${m.myrEgg.initialTurns}`,'emerald',['นับทุกจบเทิร์น','Counts every turn end']));
  if(m.millionYearRaptorEggTurns!==undefined)result.push(item('myr-raptor-egg',`Hatch ${m.millionYearRaptorEggTurns}/2`,'emerald',['นับต้นเทิร์นของเจ้าของ','Counts owner turn starts']));
  if(m.myrSeal)result.push(item('myr-seal',`Prison ${m.myrSeal.hp} · ${m.myrSeal.attempts}T`,'amber',['ผนึกจองจำ: ปิดความสามารถและรอทุบ','Amber Prison: abilities suppressed until broken']));
  if(m.myrRest||m.myrStrike)result.push(item('myr-rest',m.myrStrike?'Rest · Ready':'Resting','slate'));
  if(m.millionYearDevourMarks?.length)result.push(item('myr-devour',`Hunt ×${m.millionYearDevourMarks.length}`,'rose'));
  if(m.grayV2Alarm)result.push(item("gray-v2-alarm",`Sleep · ${m.grayV2Alarm.turns}T`,"slate",["ตื่นแล้ว +2/+2","Gain +2/+2 on waking"]));
  if(card.id==='dec12-gray-058'){const used=[0,1,2,3,4,5,6].filter(i=>((m.grayV2BrideMask??0)&(1<<i))!==0).length;result.push(item('gray-bride-cycle',`AFK ${used}/7`,'slate',['ผล AFK ที่ออกแล้วในรอบนี้','AFK results already used in this cycle']));}
  const afk=card.grayV2AfkReward;
  if(afk)result.push(item('gray-v2-afk',`AFK ${m.grayV2AfkUses??0}${afk.maxUses!==undefined?'/'+afk.maxUses:''}`,'slate',['จบเทิร์นโดยไม่เล่นการ์ด ใช้สกิล จ่ายทรัพยากร หรือประกาศโจมตี','End a turn without playing, activating, paying a resource or attacking']));
  if(card.id==='gray-v2-015')result.push(item('dice-cat',`D6 ${(m.grayV2LuckWins??0)>0?'Spent':'Ready'}`,'slate'));
  if(card.id==='gray-v2-017')result.push(item('ticket-luck',`Luck ${m.grayV2LuckWins??0}/2 · ${Math.min(100,25+25*(m.grayV2LuckFailures??0))}%`,'slate'));
  if(m.grayV2CatScent)result.push(item('gray-v2-cat-scent','Cat Scent · Epic 20%','slate',['เมื่อหมาปั๊กกลับลงสนามสำเร็จ','Only when Pug successfully returns']));
  if(m.grayV2BlanketLayers?.length)result.push(item('gray-v2-blanket',`AFK Blanket ${m.grayV2BlanketLayers.join('+')}`,'slate',['จำนวนครั้งที่เหลือของผ้าห่มแต่ละใบ','Remaining triggers for each blanket']));
  if ((m.w7Sin ?? 0) > 0) result.push(item('sin', `Sin ${m.w7Sin}/3`, 'rose'));
  if(m.coreWhiteZeroThroughTurn!==undefined)result.push(item('core-white-zero-atk','Judgment · ATK 0','amber'));
  if(m.coreWhiteSpiritOriginalId)result.push(item('spirit-form','Spirit · '+(findCardDef(m.coreWhiteSpiritOriginalId)?.name??m.coreWhiteSpiritOriginalId),'sky',['ปิดความสามารถเดิม ตายหลังบล็อกครั้งแรก','Original abilities disabled; dies after first block']));
  if(m.coreWhiteNoAttackThroughTurn!==undefined)result.push(item('core-no-attack','Sin · No attack','rose'));
  if(m.coreWhitePriestDueTurn!==undefined)result.push(item('priest-trial','Trial · turn #'+m.coreWhitePriestDueTurn,'amber'));
  if(m.coreWhiteOath)result.push(item('core-oath',`Oath ${m.coreWhiteOath.remaining}/${['FLAG','SPEAR','ARMY'].includes(m.coreWhiteOath.kind)?2:3}`,'amber',['ห้ามตัวนี้โจมตี นับเทิร์นเราที่เหลือ','This creature must not attack; remaining owner turns']));
  if(m.coreWhiteOathHealing)result.push(item('core-oath-healing',`Oath Heal +${m.coreWhiteOathHealing}`,'amber'));
  // Virtue is a public player pact tied to one battlefield instance, not a card-wide stack.
  if (card.id === 'core-white-v2-116' && gameState) {
    const pact = gameState.players[m.ownerId].coreWhitePacts?.find(p =>
      p.targetId === m.instanceId && p.sourceId === m.instanceId && p.cardId === card.id);
    if (pact) {
      const turns = Math.max(0, Math.floor((pact.throughTurn - gameState.turnNumber) / 2) + 1);
      if (pact.kind === 'VIRTUE_HEAL') result.push(item('virtue', `Virtue ① · ${pact.progress}/12 HP`, 'amber', [
        `คู่แข่งเลือกข้อ 1: ฟื้น HP ฮีโร่คู่แข่งจริง · เหลือ ${turns} เทิร์นของคู่แข่ง`,
        `Opponent chose 1: restore actual HP to the opposing hero · ${turns} opponent turns left`,
      ]));
      if (pact.kind === 'VIRTUE_DRAW') result.push(item('virtue', `Virtue ② · ${turns}T`, 'amber', [
        `คู่แข่งเลือกข้อ 2: งดจั่วเพิ่ม · เหลือ ${turns} เทิร์นของเจ้าของ (จั่วตามปกติได้)`,
        `Opponent chose 2: no extra draws · ${turns} owner turns left (normal draws allowed)`,
      ]));
      if (pact.kind === 'VIRTUE_DAMAGE') result.push(item('virtue', `Virtue ③ · ${turns}T`, 'amber', [
        `คู่แข่งเลือกข้อ 3: ไม่ทำความเสียหายถึง HP ฮีโร่คู่แข่ง · เหลือ ${turns} เทิร์นของเจ้าของ`,
        `Opponent chose 3: no damage to opposing hero HP · ${turns} owner turns left`,
      ]));
    }
  }
  if (m.w7Oath) {
    const oath = m.w7Oath;
    const condition = {
      SELF_ATTACK: ['ครีเชอร์นี้ไม่โจมตี', 'This creature does not attack'],
      OWNER_ATTACK: ['ฝ่ายเราไม่ประกาศโจมตี', 'Owner declares no attackers'],
      SELF_DAMAGE: ['ครีเชอร์นี้ไม่รับความเสียหาย', 'This creature takes no damage'],
    }[oath.kind];
    result.push(item('oath', 'Oath', 'amber', [
      `${condition[0]} · จบเทิร์น #${oath.dueTurn}`, `${condition[1]} · due end of turn #${oath.dueTurn}`,
    ]));
  }
  if ((m.w7DamageWard ?? 0) > 0) result.push(item('damage-ward', `Damage Ward ${m.w7DamageWard}`, 'amber'));
  if ((m.w7PreventDamage ?? 0) > 0) result.push(item('prevention', `Prevention ${m.w7PreventDamage}`, 'amber'));
  if ((m.w7Burden?.remaining ?? 0) > 0) result.push(item('burden', `Burden ${m.w7Burden!.remaining}`, 'amber'));
  if ((m.w7LastMomentHeal ?? 0) > 0) result.push(item('last-moment', `Last Moment ${m.w7LastMomentHeal}`, 'amber'));
  if ((m.statuses.bloodMark ?? 0) > 0) result.push(item('blood-mark', `Blood Mark ${m.statuses.bloodMark}`, 'rose'));
  if((m.statuses.moltenArmor??0)>0)result.push(item('molten-armor',`Molten Armor ${m.statuses.moltenArmor}`,'rose'));
  if ((m.statuses.spore ?? 0) > 0) result.push(item('spore', `Spore ${m.statuses.spore}`, 'emerald'));
  if (m.cardId==='million-year-006') result.push(item('endure',`Endure ${m.myrEndureUses??0}/3`,'emerald'));
  if (card.predator) result.push(item('predator', `Predator ${m.predatorUses ?? 0}/${card.predator.limit}`, 'emerald',
    ['จำนวนครั้งที่ใช้งานแล้ว', 'Triggers used']));
  if (m.predatorFrenzy) result.push(item('frenzy', `Frenzy ${m.predatorFrenzy === 'READY' ? 'Ready' : 'Spent'}`, 'emerald'));
  if(card.id==='dec11-blue-035')result.push(item('arcane-bank',`Mana Bank ${m.gbrBlueBank??0}/100`,'sky'));
  if(card.id==='gbr-v2-blue-151')result.push(item('xingling-modes',`Modes ${xinglingModesUsed(m.gbrXinglingMask)}/${XINGLING_MODE_COUNT}`,'sky'));
  if(card.id==='gbr-v2-blue-017')result.push(item('buoy-uses',`Buoy ${m.activatedUseCount??0}/3`,'sky'));
  if (m.diveState) result.push(item('dive', m.diveState.level === 'ABYSSAL' ? 'Abyssal' : 'Deep Dive', 'sky'));
  if(card.id.startsWith('gbr-v2-red-')){
    if(['014','055','058','093','094','126'].includes(card.id.slice(-3)))result.push(item('red-afterburn',m.gbrRedAfterburnDone?'Afterburn · Spent':'Afterburn · Ready','amber'));
    if(['094','126'].includes(card.id.slice(-3)))result.push(item('red-inferno',m.gbrRedInfernoDone?'Inferno · Triggered':'Inferno · Ready','amber'));
  }
  const lockedBurn=m.statuses.burnStacks?.filter(k=>k.gbrSolarLock).length??0;
  if(lockedBurn)result.push(item('solar-burn',`Solar Burn ${lockedBurn}`,'amber',['ลบล้างไม่ได้จนถึงกลางคืน','Cannot be removed until night']));
  if (m.soulHarvestSpent && !m.natureFinalLife) result.push(item('soul-harvest-life','Soul Harvest · Last Life','violet'));
  return result;
}

export function getCardStatusItems({card, minion: m, hand, field, statuses, armor, combatWear, w7, timeOfDay, gameState}: CardStatusProps): StatusItem[] {
  const result: StatusItem[] = [];
  if (m) result.push(...getNewCreatureStatuses(card, m, gameState));
  const s = statuses ?? m?.statuses;
  if (s) {
    if (s.poison > 0) result.push(item('poison', `Poison ${s.poison}T`, 'emerald'));
    if (s.bleeding > 0) result.push(item('bleeding', `Bleeding ${s.bleeding}`, 'rose'));
    if (s.laceration > 0) result.push(item('laceration', `Laceration ${s.laceration}`, 'rose'));
    if (s.burn > 0) result.push(item('burn', `Burn ${s.burn}`, 'amber', [
      `เหลือ ${s.burnStacks?.reduce((sum, stack) => sum + stack.ticksLeft, 0) ?? s.burn * 3} ครั้ง`,
      `${s.burnStacks?.reduce((sum, stack) => sum + stack.ticksLeft, 0) ?? s.burn * 3} ticks left`,
    ]));
    if ((s.burnImmunityOwnerTurns ?? 0) > 0) result.push(item('burn-immunity', `Burn Immunity ${s.burnImmunityOwnerTurns}T`, 'amber'));
    if(!m&&(s.moltenArmor??0)>0)result.push(item('molten-armor',`Molten Armor ${s.moltenArmor}`,'rose'));
    if(m&&(s.frostResistance??0)>0)result.push(item('frost-resistance',`Frost Resistance ${s.frostResistance}/4 · Freeze ${creatureFreezeChance(s)}%`,'sky'));
    if (s.wet > 0) result.push(item('wet', `Wet ${s.wet}`, 'sky'));
    if (s.innateFreeze || s.freeze > 0) result.push(item('freeze', `Freeze ${s.innateFreeze ? '∞' : s.freeze}`, 'sky'));
    if (s.prisonFreezeThroughTurn !== undefined) result.push(item('ice-prison', 'Ice Prison', 'sky'));
    const sleep = m ? Math.max(creatureSleepStacks(m), s.sleep, card.sleepsDuringDay && timeOfDay === 'DAY' ? 1 : 0) : s.sleep;
    if (sleep > 0) result.push(item('sleep', `Sleep ${sleep}`, 'violet'));
    if (s.vulnerable > 0 || s.innateVulnerable) result.push(item('vulnerable', `Vulnerable ${s.innateVulnerable ? '∞' : s.vulnerable}`, 'rose'));
    if (s.weakened > 0) result.push(item('weakened', `Weakened ${s.weakened}`, 'violet'));
    if (!m && (s.bloodMark ?? 0) > 0) result.push(item('blood-mark', `Blood Mark ${s.bloodMark}`, 'rose'));
    if (!m && (s.spore ?? 0) > 0) result.push(item('spore', `Spore ${s.spore}`, 'emerald'));
  }
  if ((armor ?? m?.armor ?? 0) > 0) result.push(item('armor', `Armor ${armor ?? m?.armor}`, 'sky'));
  if (m) {
    if (m.tapped) result.push(item('tapped','Tapped','slate'));
    if (m.summoningSickness) result.push(item('summoning-sickness','Summoning Sickness','violet'));
    if ((m.skipUntapOwnerTurns ?? 0) > 0) result.push(item('skip-untap', `Skip Untap ${m.skipUntapOwnerTurns}T`, 'violet'));
    if (m.graveClaimedBy !== undefined) result.push(item('grave-mark','Grave Mark','violet'));
    if (m.natureFinalLife) result.push(item('last-life','Last Life','emerald'));
    if (m.schoolBladeWater) result.push(item('water-school','Water School · Wet +2','sky'));
    if (m.schoolBladeIce) result.push(item('ice-school','Ice School · Freeze','sky'));
    if (m.edenStatsLocked) result.push(item('stats-lock','Stats Locked','amber'));
    if (m.whiteDomeCharges !== undefined) result.push(item('dome', `Glass Dome ${m.whiteDomeCharges}`, 'sky'));
    if (m.souls !== undefined) result.push(item('souls', `Souls ${m.souls}/6 · Revivals ${m.royalReturns ?? 0}/3`,'violet'));
    if (m.w7ChimePermanent3) result.push(item('chime3','Chime 3 · Permanent','amber'));
    if (m.w7ChimePermanent7) result.push(item('chime7','Chime 7 · Permanent','amber'));
    if (m.tempAttackBonus || m.tempHealthBonus) {
      const signed=(n:number)=>n>=0?`+${n}`:`${n}`;
      result.push(item('temp-buff',`Temporary ATK ${signed(m.tempAttackBonus ?? 0)} / HP ${signed(m.tempHealthBonus ?? 0)}`,'emerald'));
    }
  }
  if (combatWear && (combatWear.attackDelta || combatWear.healthDelta)) result.push(item('wear', `Combat Wear ${combatWear.attackDelta}/${combatWear.healthDelta}`, 'amber'));
  if(hand&&card.id==='dec12-gray-058'){const used=[0,1,2,3,4,5,6].filter(i=>((hand.grayV2BrideMask??0)&(1<<i))!==0).length;result.push(item('gray-bride-cycle',`AFK ${used}/7`,'slate',['ผล AFK ที่ออกแล้วในรอบนี้','AFK results already used in this cycle']));}
  if(hand?.myrEgg)result.push(item('myr-egg',`Hatch ${hand.myrEgg.remainingTurns}/${hand.myrEgg.initialTurns}`,'emerald',['นับทุกจบเทิร์นแม้อยู่ในมือ','Counts every turn end even in hand']));
  if (hand && card.infectionThreshold) result.push(item('infection', `Infection ${hand.infection ?? 0}/${card.infectionThreshold}`, 'emerald'));
  if (hand && card.soulHarvestThreshold && hand.soulHarvestSouls !== undefined) result.push(item('soul-harvest', `Soul Harvest ${hand.soulHarvestSouls}/${card.soulHarvestThreshold}`, 'violet'));
  if(hand?.gbrRedCommandMark)result.push(item('red-command-mark','Marked for burning','rose'));
  if(hand?.gbrRedExpiryTurn!==undefined)result.push(item('red-expiry',`Expiry turn #${hand.gbrRedExpiryTurn}`,'rose'));
  if (field) {
    if(field.cardId==="gray-v2-090")result.push(item("afk-progress",`AFK ${field.grayV2RestAfks??0}/2`,"slate"));
    if(field.cardId==="gray-v2-125")result.push(item("gray-mall",`Points ${field.grayV2MallPoints??0}/30`,"amber"));
    if(field.cardId==="gray-v2-127")result.push(item("gray-bank",`Bank ${field.grayV2BankSeconds??0}/60s`,"slate"));
    if(field.cardId==='gbr-v2-blue-087')result.push(item('tower-reserve',`Reserve ${field.gbrBlueReserve??0}/10`,'sky'));
    if(field.cardId==='gbr-v2-blue-162')result.push(item('school-cost',`Mana ${Math.min(24,2+3*(field.activatedUseCount??0))} · Hand 24`,'sky'));
    if(field.cardId==='gbr-v2-red-136')result.push(item('solar-stored-burn',`Stored Burn ${field.gbrRedStoredBurn??0}/10`,'amber'));
    if (field.cardId==='black-v2-125') result.push(item('necropolis-cost', `Corpses ${blackNecropolisCost(field.activatedUseCount)}`, 'violet', ['ค่าทรัพยากรของการใช้ความสามารถครั้งถัดไป','Next activation resource cost']));
    if (field.tapped) result.push(item('field-tapped','Tapped','slate'));
    if (field.heroicPoints !== undefined) result.push(item('heroic-points', `Heroic Points ${field.heroicPoints}`, 'amber'));
    if (field.canopyInfection !== undefined) result.push(item('canopy-infection', `Infection ${field.canopyInfection}`, 'emerald'));
  }
  if (w7 && isW7Card(card.id)) {
    result.push(item('faith', `Faith ${w7.faith}/${W7_FAITH_MAX}`, 'amber', ['แต้มของผู้เล่น', 'Player counter']));
    result.push(item('ring', `Ring ${w7.ring}/${W7_RING_CYCLE}`, 'sky', ['แต้มของผู้เล่น', 'Player counter']));
  }
  return result;
}

export function CompactNewStatusBadges({card, minion, gameState}: {card: CardDefinition; minion: MinionInstance; gameState?: GameState}) {
  const {t} = useLocale();
  return <>{getNewCreatureStatuses(card, minion, gameState).map(status=>(
    <span key={status.id} data-card-status={status.id} title={status.help ? t(...status.help) : status.label}
      className={`px-1 py-0 rounded-full border text-[9px] font-bold shadow whitespace-nowrap ${palettes[status.tone]}`}>
      {status.id==='molten-armor'&&<Shield className="inline w-3 h-3 fill-red-600 text-red-200 mr-0.5"/>}{status.label}
    </span>
  ))}</>;
}

export function CardStatusReadout(props: CardStatusProps) {
  const {t} = useLocale();
  const items = getCardStatusItems(props);
  if (!items.length && !props.minion && !props.field) return null;
  return (
    <section className="card-status-readout rounded-lg bg-black/30 border border-amber-500/25 p-2" aria-label={t('สถานะปัจจุบัน','Current statuses')}>
      <h4 className="text-[11px] font-bold text-amber-200 mb-1.5">{t('สถานะปัจจุบัน','Current statuses')}</h4>
      {items.length ? <div className="flex flex-wrap gap-1" role="list">
        {items.map(status=><span key={status.id} role="listitem" data-card-status={status.id}
          className={`rounded-md px-1.5 py-0.5 border font-semibold text-[11px] leading-tight ${palettes[status.tone]}`}
          title={status.help ? t(...status.help) : status.label}>
          {status.id==='molten-armor'&&<Shield className="inline w-3 h-3 fill-red-600 text-red-200 mr-0.5"/>}{status.label}
          {status.help && (status.id === 'oath' || status.id === 'burn' || status.id === 'virtue') && <small className="block text-[10px] opacity-90">{t(...status.help)}</small>}
        </span>)}
      </div> : <span className="text-[11px] text-slate-300">{t('ไม่มีสถานะ','No active statuses')}</span>}
    </section>
  );
}
