import {tofuChoiceValid,tofuModeOptions,tofuCookSelectionPreview} from '@/engine/tofuCampaign';
import {withInstanceManaCost} from '@/engine/mana';
import {myrOptions} from '../engine/millionYearCampaign';
import {isWhiteCoreModeChoice,whiteCoreModeOptions,whiteCoreModeLabel,isWhiteCorePrivateChoice,whiteCoreChoiceLabels} from '@/engine/whiteCoreChoices';
import {isGbrRedHandChoice} from '@/engine/redGbr';
import {isBatchTwentyTwoHand,leechModeLabels} from '@/engine/batchTwentyTwo';
import {pansaModeLabels} from '@/engine/pansaGrove';
import {isFifteenRend} from '@/engine/batchFifteen';
import {isDeckOrder,orderKind,scoutModes} from '@/engine/refreshChoices';
import {CITADEL_SLOT_PREFIX,citadelSealSlots} from '@/engine/citadelOrders';
import {batchNineGraveCards,isBatchNineGrave,printedCost} from '@/engine/batchNineChoices';
import {getHydraGraveChoiceCandidates,getW7GraveChoiceCandidates} from '../engine/reducer';
import {EXCALIBUR_WAVE} from '../engine/midasQueen';
import {MIDAS_REDEPLOY_SLOT,midasRedeployDestinations} from '../engine/midasSupport';
import {GRAY_SLOT_PREFIX,grayFreeReturnSlots} from '../engine/grayCore';
import {grayModeOptions} from '../engine/grayModeChoice';
import {useEffect, useRef, useState} from 'react';
import {getBoardKeepChoiceBounds, getBoardKeepChoiceCandidates, getCardDef, getEffectiveCreatureStats, type GameState} from '@/engine';
import {findCardDef} from '@/engine/cardRegistry';
import {cardText, useLocale} from '@/i18n/Locale';
import {useGameStore} from '@/store/useGameStore';
import {CardView} from './CardView';
import {fateCoinArt} from '@/vfx/fateOfSun';
import {grayV2TimelineLabels,grayV2TimelineOptions,type GrayV2TimelinePower} from '@/engine/grayV2Timeline';
import {grayV2TimelinePowerPresentation} from './grayV2TimelinePresentation';

export function BoardKeepChoiceModal({state}: {state: GameState}) {
  const {locale,t} = useLocale();
  const confirm = useGameStore(s => s.resolveBoardKeepChoice);
  const isOnline = useGameStore(s => s.gameMode === 'ONLINE');
  const ready = useGameStore(s => !s.isAnimating && (s.gameMode !== 'ONLINE' || s.online.connectionStatus === 'CONNECTED'));
  const serverSeconds = useGameStore(s => s.turnSecondsLeft);
  const [selected, setSelected] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (typeof node.showModal === 'function') node.showModal();
    else node.setAttribute('open','');
    return () => {
      if (typeof node.close === 'function') node.close();
      else node.removeAttribute('open');
    };
  }, []);
  useEffect(() => {
    if (!submitted) return;
    const retry = window.setTimeout(() => setSubmitted(false), 3000);
    return () => window.clearTimeout(retry);
  }, [submitted]);

  const pending = state.pendingBoardKeepChoice;
  if (!pending) return null;
  const mine = pending.playerId === 'player';
  const {min,max} = getBoardKeepChoiceBounds(state,'player');
  const candidates = mine ? getBoardKeepChoiceCandidates(state,'player') : [];
  const deckOrder=isDeckOrder(pending.outcome),split=pending.outcome==='DECK_SPLIT';
  const scoutMode=pending.outcome==='SCOUT_MODE',scoutResult=pending.outcome==='SCOUT_RESULT';
  const privateCards=mine?pending.privateCards??[]:[];
  const valkarianHp=pending.outcome==='GBR_RED_VALKARIAN_HAND'?privateCards.filter(c=>selected.includes(c.instanceId)).reduce((n,c)=>n+printedCost(c),0):0;
  const nature=pending.outcome==='NATURE',golem=pending.outcome==='GOLEM',graveMark=pending.outcome==='GRAVE_MARK';
  const hydra=pending.outcome==='HYDRA_GRAVE';
  const craft=pending.outcome==='CORPSECRAFT'||golem||pending.outcome==='CORPSE_RECAST';
  const bank=pending.outcome==='BONE_BANK';
  const infection=pending.outcome==='INFECTION_GRAVE';
  const swap=pending.outcome==='SWAP_TWO_HEALTH';
  const w7Return=pending.outcome==='W7_RETURN',w7Buff=pending.outcome==='W7_BUFF';
  const grave=w7Return||hydra||isBatchNineGrave(pending.outcome);
  const hydraCards = !mine?[]:w7Return?getW7GraveChoiceCandidates(state,'player'):hydra?getHydraGraveChoiceCandidates(state,'player'):grave?batchNineGraveCards(state,'player',pending.outcome):[];
  const total=hydraCards.filter(c=>selected.includes(c.instanceId)).reduce((n,c)=>n+printedCost(c),0);
  const gray=pending.outcome==='GRAY_PHASE_SLOT';
  const grayAppointment=pending.outcome==='GRAY_V2_SLOT',grayGrave=pending.outcome==='GRAY_V2_GRAVE',grayOwl=pending.outcome==='GRAY_V2_OWL',grayPick=pending.outcome==='GRAY_V2_PICK',grayOrder=pending.outcome==='GRAY_V2_ORDER';
  const citadelEnemySlots=pending.outcome==='CITADEL_LOCK';
  const tribute=pending.outcome==='CITADEL_TRIBUTE';
  const fort=pending.outcome==='CITADEL_FORT';
  const reserve=pending.outcome==='CITADEL_RESERVE';
  const midasSlot=pending.outcome==='MIDAS_REDEPLOY_SLOT';
  const midasPair=pending.outcome==='MIDAS_REDEPLOY_PAIR';
  const village=pending.outcome==='MIDAS_VILLAGE_EXILE';
  const slots=pending.outcome==='WHITE_BOUNDARY_SLOT'||gray||midasSlot||citadelEnemySlots||grayAppointment;
  const slotBoard=state.players[citadelEnemySlots||pending.casterCardId==="gray-v2-122"?'ai':'player'].board;
  const selectable=grayAppointment?(pending.eligibleInstanceIds??[]).map(id=>Number(id.slice('gray-v2-slot-'.length))):citadelEnemySlots?citadelSealSlots(state,'player'):gray?grayFreeReturnSlots(state,'player'):midasSlot?midasRedeployDestinations(state,'player'):state.players.player.board.map((_,i)=>i);
  const slotPrefix=grayAppointment?'gray-v2-slot-':citadelEnemySlots?CITADEL_SLOT_PREFIX:gray?GRAY_SLOT_PREFIX:midasSlot?MIDAS_REDEPLOY_SLOT:'white-slot-';
  const eresa=pending.outcome==='ERESA_HP_BUFF';
  const hatchMode=pending.outcome==='LEECH_BREED_MODE',handChoice=grayOrder||grayPick||grayOwl||grayGrave||isWhiteCorePrivateChoice(pending.outcome)||isBatchTwentyTwoHand(pending.outcome)||isGbrRedHandChoice(pending.outcome);
  const pansaMode=pending.outcome==='PANSA_MODE';
  const timelineSetup=pending.outcome==='GRAY_V2_TIMELINE_SETUP';
  const timelineStep=state.players.player.grayV2Timeline?.powers.length??0;
  const timelineOptions=grayV2TimelineOptions;
  const modeChoice=timelineSetup||isWhiteCoreModeChoice(pending.outcome)||pending.outcome==='GRAY_MODE_CHOICE'||pansaMode||hatchMode;
  const excalibur=pending.outcome==='EXCALIBUR_CHOICE';
  const options=pending.tofuPick==='FOOD_MODE'||pending.tofuPick==='REFRESH'?tofuModeOptions(pending):timelineSetup?timelineOptions.filter(o=>pending.eligibleInstanceIds?.includes(o.id)):isWhiteCoreModeChoice(pending.outcome)?whiteCoreModeOptions(pending.outcome,pending.eligibleInstanceIds??[]):hatchMode?leechModeLabels():pansaMode?pansaModeLabels(pending.pansaMask??0,pending.eligibleInstanceIds??[]):pending.myr?myrOptions(pending.myr.options,pending.myr.kind):modeChoice?grayModeOptions(pending.casterCardId).filter(o=>pending.eligibleInstanceIds?.includes(o.id)??true):[];
  const ignissaUpkeep=modeChoice&&pending.casterCardId==='dec13-ember-012';
  const fateChoice=modeChoice&&pending.casterCardId==='gbr-v2-red-134';
  const gachaChoice=modeChoice&&pending.casterCardId==='gray-v2-124';
  const gachaPaid=pending.grayV2GachaPaid??0;
  const title = pending.tofuPick==='COOK'?t('เลือกวัตถุดิบ Cook','Choose cooking ingredients'):pending.tofuPick==='FULL_COURSE'?t('Cook ฟูลคอร์ส — เครื่องปรุง 4, Food 2, เต้าหู้ 2','Full Course: 4 seasonings, 2 foods, 2 tofu'):pending.tofuPick==='PAN'?t('เลือกเต้าหู้ 1–4 ตัวที่จะนำออก','Choose 1–4 tofu to exile'):pending.tofuPick==='ZERO_WASTE'?t('เลือก Food ในสุสาน 2–8 ใบ (เลขคู่)','Choose 2–8 Food cards (even)'):pending.tofuPick==='RICE'?t('เลือกครีเชอร์ 1–3 ตัวเพื่อ +1/+1','Choose 1–3 creatures to gain +1/+1'):pending.tofuPick==='FOOD_MODE'||pending.tofuPick==='REFRESH'?t('เลือกผลของอาหาร','Choose food effect'):pending.outcome==='GBR_RED_VALKARIAN_HAND'?t(`เลือกทิ้งการ์ดบนมือ 1–${pending.limit} ใบ`,`Discard 1–${pending.limit} cards from hand`):timelineSetup?t('กำหนดพลังที่เวลาเหลือ '+(grayV2TimelineLabels[timelineStep]??''),'Assign power at '+(grayV2TimelineLabels[timelineStep]??'')):pending.outcome==="GRAY_V2_TARGET"?t("เลือกครีเชอร์ศัตรูสำหรับดาเมจเทิร์นหน้า","Choose an enemy creature for next-turn damage"):grayOrder?t("เรียงการ์ดจากบนสุดตามลำดับที่กด","Click cards in desired top-to-bottom order"):grayPick?t("เลือกการ์ด 1 ใบ","Choose one card"):grayOwl?t('เลือก 1 ใบขึ้นมือ อีกใบลงใต้เด็ค','Choose one for hand; the other goes to deck bottom'):grayAppointment?t('เลือกช่องสำหรับนัดหมายในอนาคต','Choose slots for the future appointment'):grayGrave?t('เลือกการ์ดจากสุสานที่จะนำออกจากเกม','Choose grave cards to exile'):isWhiteCoreModeChoice(pending.outcome)?t(whiteCoreModeLabel(pending.outcome,pending.whiteOffer).th,whiteCoreModeLabel(pending.outcome,pending.whiteOffer).en):isWhiteCorePrivateChoice(pending.outcome)?t(whiteCoreChoiceLabels[pending.outcome].th,whiteCoreChoiceLabels[pending.outcome].en):pending.outcome==='MANOR_MARK_THREE'?(pending.casterCardId==='ccr-black-022'?t('ETB คนรับใช้แวมไพร์: เลือกศัตรู 1 ตัว','Vampire Attendant ETB: choose one enemy creature'):t('เลือกครีเชอร์ศัตรูสูงสุด 3 ตัว','Choose up to three enemy creatures')):pending.outcome==='SPIRIT_BLIND_ATTACKERS'?t('เลือกผู้โจมตีศัตรู 2 ตัว','Choose two enemy attackers'):w7Return?t('เลือกครีเชอร์สีขาวจากสุสาน','Choose a White creature from your graveyard'):w7Buff?t('เลือกครีเชอร์ที่จะได้รับพร','Choose creatures to bless'):hatchMode?t('เลือกวิธีรับปลิงแวมไพร์','Choose how to hatch Vampire Leeches'):handChoice?(pending.outcome==='MANOR_CREATE_MAIDS'?t('เลือกมนุษย์จากสุสานสูงสุด 3 ใบ','Choose up to three Humans from graveyard'):pending.outcome==='MANOR_CALL_DECK'?t('เลือกการ์ดคฤหาสน์แวมไพร์จากเด็ค 1 ใบ','Choose one Vampire Manor card from deck'):pending.outcome==='MANOR_BUTLER_DECK'?t('เลือกครีเชอร์คฤหาสน์จากเด็คสูงสุด 2','Choose up to two Manor creatures from deck'):pending.outcome==='MANOR_CLUMSY_HAND'?t('เลือกครีเชอร์คฤหาสน์จากมือ 1 ใบ','Choose one Manor creature in hand'):pending.outcome==='MANOR_OFFER_VAL'?t('เลือกการ์ดค่าร่ายเลขคี่จากสุสานสูงสุด 5','Choose up to five odd-cost grave cards'):pending.outcome==='MANOR_OFFER_EVA'?t('เลือกการ์ดค่าร่ายเลขคู่จากสุสานสูงสุด 5','Choose up to five even-cost grave cards'):pending.outcome==='SPIRIT_BLIND_GRAVE'?t('เลือก Soul Harvest 2 ใบในสุสาน','Choose two Soul Harvest cards in graveyard'):pending.outcome==='GRAVE_DEAL_ACCEPT'?t('เลือกการ์ด 4 ใบจากสุสานคู่แข่ง','Choose four cards from the enemy graveyard'):pending.outcome==='CORPSE_DOLL_HAND'?t('เลือกครีเชอร์ในมือ 2 ใบ','Choose two creatures in hand'):pending.outcome==='VAMPIRE_SEARCH_DECK'?t('เลือกแวมไพร์จากเด็คสูงสุด 2 ใบ','Choose up to two Vampires from deck'):pending.outcome==='SKELETON_SWORD_GRAVE'?t('เลือกครีเชอร์โครงกระดูกจากสุสาน','Choose Skeleton creatures from graveyard'):pending.outcome==='APE_BLOW_HAND'?t('เลือกสัตว์ค่าร่าย 8 ขึ้นไปจากมือ','Choose an Animal costing 8 or more'):t('เลือกแวมไพร์ในมือ 2 ใบ','Choose 2 Vampires in hand')):pansaMode?t('เรียกพรรษายักษ์เพิ่ม','Summon another Giant Pansa'):pending.outcome==='PANSA_EXILE'?t('เลือกการ์ดจากสุสานเพื่อจ่าย','Choose graveyard cards to pay'):pending.outcome==='ANIMAL_GRAVE'?t('เลือกครีเชอร์เขียวล้วน 8, 16 หรือ 24 ใบ','Choose 8, 16, or 24 mono-Green creatures'):pending.outcome==='HEROIC_DISCOUNT'?t('เลือกการ์ดเหลืองในมือ 2 ใบ','Choose exactly two Yellow cards in hand'):pending.outcome==='GRAVE_OFFERING'?t('เลือกการ์ดค่าร่ายต่ำกว่าจากเด็ค','Choose one cheaper card from your deck'):pending.outcome==='CARRION_RAT'?t('เลือกครีเชอร์ในสุสานที่จะนำออก','Choose a creature to exile from your graveyard'):pending.outcome==='ABYSSAL_STRIKE'?t('เลือกเป้าหมายบนผิวน้ำ','Choose a surfaced enemy'):pending.outcome==='BONE_ARMOR'?t('เลือกโครงกระดูกสุสานสูงสุด 6 ใบ','Choose up to 6 Grave Skeletons'):isFifteenRend(pending.outcome)?t('เลือกมีดจากสุสาน','Choose knives from your graveyard'):deckOrder?t('เลือกการ์ดจากบนสุดของเด็ค','Choose from the top of your deck'):scoutMode?t('เลือกสิ่งที่จะลาดตระเวน','Choose what to scout'):scoutResult?t('ผลการลาดตระเวน','Scout report'):nature?t('เลือกครีเชอร์ Nature ที่จ่ายไหว','Choose an affordable Nature creature'):golem?t('เลือกค่าร่ายรวม 4 เพื่อเรียกโกเล็ม','Choose at least 4 cost to summon Putrid Golem'):graveMark?t('เลือกครีเชอร์ศัตรูที่ต้องการทำเครื่องหมาย','Choose an enemy creature to mark'):tribute?t('เลือกวีรชนจากสุสานได้สูงสุด 2 ใบ','Choose up to two fallen creatures'):fort?t('เลือกทหารกองหนุนที่จะเพิ่มพลัง','Choose reinforcements to upgrade'):reserve?t('เลือกครีเชอร์เหนื่อยล้า 2 ตัวกลับมือ','Return two tapped creatures to hand'):citadelEnemySlots?t('เลือกช่องว่างฝ่ายตรงข้าม','Choose empty enemy slots'):infection?t('เลือกครีเชอร์เขียวล้วนจากสุสาน 8 ใบ','Choose eight mono-Green creatures from the graveyard'):craft?t('เลือกการ์ดจ่าย Corpsecraft','Choose cards for Corpsecraft'):bank?t('ธนาคารกระดูก: เลือก 1–3 ใบ','Bank of Bones: choose one to three'):swap?t('เลือกครีเชอร์สองตัวเพื่อสลับ HP','Choose two creatures to swap HP'):hydra ? t('เลือกการ์ดไฮดร้าในสุสาน','Choose Hydra cards from your graveyard') : pending.outcome==='MIDAS_COMMAND'?t('เลือกครีเชอร์สึกหรอ 0–5 ตัว','Choose 0–5 creatures with Wear'):excalibur?t('เลือกผลของ Excalibur','Choose the effect of Excalibur'):midasPair?t('เลือกครีเชอร์ฝ่ายเรา 2 ตัว','Choose two friendly creatures')
    :midasSlot?t('เลือกช่องว่างที่จะย้ายไป','Choose an empty destination')
    :village?t('เลือกครีเชอร์ค่าร่าย 0 ฝั่งเราสองตัว','Choose two friendly zero-cost creatures')
    :gachaChoice?t('ตู้กาชาแห่งชั่วโมง','Hour Gacha Machine')
    :fateChoice?t('ทายเหรียญ: หัวหรือก้อย','Predict the coin: heads or tails')
    :ignissaUpkeep?t('เพลิงนิรันดร์: เลือกค่าเลี้ยงดู','Eternal Flame: choose upkeep')
    :modeChoice?t('เลือกผลของการ์ด','Choose an effect'):gray?t('เลือกช่องให้ครีเชอร์กลับลงสนาม','Choose where your phased creature returns'):eresa?t('เลือกครีเชอร์ฝ่ายเราให้ได้รับ +0/+4','Choose a friendly creature to receive +0/+4'):slots?t('เลือกช่องเขตแดนฝั่งเรา','Choose your sanctuary slot'):pending.outcome==='WHITE_REDUCE_UNSELECTED'?t('เลือกครีเชอร์ที่ไม่ถูกลด ATK','Choose a creature to keep its ATK'):pending.outcome === 'BOTTOM_ORDER' ? t('เรียงการ์ดใต้เด็ค', 'Order cards at the bottom of your deck')
    : pending.outcome === 'BOTTOM_SELECTED' ? t('เลือกครีเชอร์ส่งใต้เด็ค','Choose a creature to put under your deck')
    : (pending.outcome === 'BOUNCE_HIGHEST' || pending.outcome === 'BOUNCE_NONLEGENDARY') ? t('เลือกครีเชอร์กลับขึ้นมือ','Choose a creature to return to your hand')
    : pending.outcome === 'EXILE_SELECTED_DRAW' ? t('เลือกครีเชอร์ที่จะนำออกจากเกม','Choose creatures to exile')
    : pending.outcome === 'DAMAGE_UNSELECTED' ? t('เลือกครีเชอร์ที่จะกันดาเมจ','Choose a creature to protect')
    : t('เลือกครีเชอร์ที่จะเก็บไว้','Choose creatures to keep');
  const sourceCard=mine&&pending.casterCardId?findCardDef(pending.casterCardId):undefined;
  const sourceText=sourceCard?cardText(locale,sourceCard):undefined;
  const seconds = isOnline ? serverSeconds : Math.ceil(state.clock.turnRemainingMs / 1000);
  return <dialog ref={dialog} aria-labelledby="board-keep-title" aria-modal="true"
    onCancel={e => e.preventDefault()}
    className="w-[calc(100%-1rem)] max-w-4xl max-h-[90dvh] overflow-y-auto tavern-dialog tavern-wood-bg rounded-2xl border-2 border-tavern-gold-bright text-tavern-parchment p-4 backdrop:bg-black/75">
    <h2 id="board-keep-title" className="font-display font-extrabold text-lg text-tavern-gold-bright">
      {mine ? title :
        t('รออีกฝ่ายเลือก', 'Waiting for the other side to choose')}
    </h2>
    <p className="text-sm mt-1 mb-2">{pending.tofuPick==='COOK'?t('เลือกวัตถุดิบดีอย่างน้อย 2 ใบ ของมั่วเพิ่มโอกาสพิสดาร เมนูห้ามนำมาปรุง','Choose at least two valid ingredients; junk raises bizarre-dish probability; menus are forbidden.'):pending.tofuPick==='FULL_COURSE'?t('เลือกวัตถุดิบครบ 8 ใบ ไม่ใช้ใบเดียวซ้ำ','Choose eight distinct ingredients.'):pending.tofuPick==='PAN'?t('นำออกจากเกม ฟื้นฮีโร่ 3 HP ต่อตัว','Exile; heal your hero 3 HP per creature.'):pending.tofuPick==='ZERO_WASTE'?t('นำออกจากเกมและสุ่มสำเนาหนึ่งใบต่อสองใบ','Exile; receive one random copy per two.'):pending.tofuPick==='RICE'?t('แต่ละตัวได้รับ +1/+1','Each gains +1/+1.'):pending.tofuPick==='FOOD_MODE'||pending.tofuPick==='REFRESH'?t('เลือกผลที่ต้องการ','Choose the desired effect.'):pending.outcome==='GBR_RED_VALKARIAN_HAND'?t(`ทิ้งการ์ดที่เลือกลงสุสาน วัลคาเรียนได้รับ +0/+${valkarianHp} ถาวรตามค่าร่ายเดิมรวม`,`Discard selected cards to the graveyard. Valkarian permanently gains +0/+${valkarianHp} from their printed costs.`):isWhiteCoreModeChoice(pending.outcome)?t(whiteCoreModeLabel(pending.outcome,pending.whiteOffer).detailTh,whiteCoreModeLabel(pending.outcome,pending.whiteOffer).detailEn):isWhiteCorePrivateChoice(pending.outcome)?t(whiteCoreChoiceLabels[pending.outcome].detailTh,whiteCoreChoiceLabels[pending.outcome].detailEn):pending.outcome==='MANOR_MARK_THREE'?t('มอบ Blood Mark 1 ต่อตัว','Give Blood Mark 1 to each'):pending.outcome==='SPIRIT_BLIND_ATTACKERS'?t('ยกเลิกการโจมตีและ Tap หลังเลือก Soul Harvest 2 ใบ','Cancel and tap after selecting two Soul Harvest cards'):w7Return?t('คืนลงช่องว่าง HP 1 ติด Tap ไม่มี ETB และออกจากเกมเมื่อออกสนาม','Return in an empty slot with 1 HP, tapped, without ETB; exile upon leaving.'):w7Buff?t('ครีเชอร์ที่เลือก +1/+1 ถาวร'+(pending.w7Untap?' และ Untap':''),'Selected creatures get permanent +1/+1'+(pending.w7Untap?' and untap':'')):hatchMode?t('เรียกลงสนามได้เท่าที่มีช่องว่าง','Summon only as many as there are open slots.'):handChoice?(pending.outcome==='MANOR_CREATE_MAIDS'?t('นำออกจากเกมและเรียกเมดตามจำนวนที่เลือก','Exile chosen Humans and summon one Maid per card'):pending.outcome==='MANOR_CALL_DECK'?t('นำใบที่เลือกขึ้นมือแล้วสับเด็ค','Add chosen card to hand and shuffle'):pending.outcome==='MANOR_BUTLER_DECK'?t('รับขึ้นมือ +0/+2 แล้วสับเด็ค','Add to hand with +0/+2, then shuffle'):pending.outcome==='MANOR_CLUMSY_HAND'?t('สับกลับเด็คแล้วจั่วตามเงื่อนไข','Shuffle it back and draw the specified cards'):pending.outcome==='MANOR_OFFER_VAL'?t('นำออกจากเกม ลดค่าร่ายวาเลเรียนใบละ 2','Exile to reduce Valerian’s cost by 2 each'):pending.outcome==='MANOR_OFFER_EVA'?t('นำออกจากเกม ลดค่าร่ายเอวานเจลีนใบละ 2','Exile to reduce Evangeline’s cost by 2 each'):pending.outcome==='SPIRIT_BLIND_GRAVE'?t('นำ 2 ใบออกจากเกมเพื่อยกเลิกการโจมตี','Exile two cards to cancel the attacks'):pending.outcome==='GRAVE_DEAL_ACCEPT'?t('ย้าย 4 ใบมาสุสานเรา สละ HP 8 แล้วฟื้น HP คู่แข่ง 8','Transfer four cards, pay 8 HP and heal opponent 8 HP'):pending.outcome==='CORPSE_DOLL_HAND'?t('ทิ้งทั้งสองใบเพื่อสร้างตุ๊กตาซากศพ','Discard both to create the Corpse Doll'):pending.outcome==='VAMPIRE_SEARCH_DECK'?t('ค่าร่ายรวมไม่เกิน 8','Combined printed cost at most 8'):pending.outcome==='SKELETON_SWORD_GRAVE'?t('นำใบที่เลือกออกจากเกม ทำดาเมจเท่าจำนวนใบ','Exile selected cards and deal damage equal to their count'):pending.outcome==='APE_BLOW_HAND'?t('ทิ้งใบที่เลือกและทำดาเมจเท่ากับ ATK','Discard it and deal damage equal to its ATK.'):t('สับทั้ง 2 ใบกลับเข้าเด็ค','Shuffle both cards into your deck.')):pansaMode?t('เลือกจ่ายหรือหยุดได้ หลังจ่ายราคาถัดไปจะเพิ่มเป็นสองเท่า','Pay or stop. The next price doubles after each payment.'):pending.outcome==='ANIMAL_GRAVE'?t('8 ใบรับเวทพื้นป่า • 16 ใบรับเวทสัตว์ป่า • 24 ใบรับทั้งสอง','8 cards: Forest Floor. 16: Wild Beasts. 24: both.'):pending.outcome==='HEROIC_DISCOUNT'?t('ลดค่าร่ายเหลือง 2 ต่อใบ ค่าร่ายรวมต่ำสุด 1','Reduce Yellow mana by 2 per card; minimum total cost 1.'):pending.outcome==='GRAVE_OFFERING'?t('นำใบที่เลือกขึ้นมือ แล้วสับเด็ค','Put the chosen card into your hand, then shuffle.'):pending.outcome==='CARRION_RAT'?t('เพิ่มโครงกระดูกสุสาน 3 ใบ','Add 3 Grave Skeletons to your graveyard.'):pending.outcome==='ABYSSAL_STRIKE'?t('ทำดาเมจ 3 หน่วย','Deal three damage.'):pending.outcome==='BONE_ARMOR'?t('ได้เกราะ 1 ต่อใบที่นำออก','Gain one armor per card exiled.'):isFifteenRend(pending.outcome)?t('มีดที่เลือกจะถูกนำออกจากเกม','Exile the chosen knives.'):deckOrder?(split?t('ครีเชอร์และเวทอย่างละไม่เกิน 1 ใบ','Up to one creature and one spell.'):t('เลือกได้สูงสุด 3 ใบ ที่เหลือสับกลับเข้าเด็ค','Take up to three. Shuffle the rest into your deck.')):scoutMode?t('คู่ต่อสู้จะไม่เห็นผลที่คุณดู','Only you see the report.'):scoutResult?t('ข้อมูลนี้เห็นเฉพาะคุณ','Only you can see these cards.'):nature?t('จ่ายตามค่าร่าย ไม่เปิด ETB และนำออกเมื่อเสียชีวิต','Pay its printed cost. No ETB. Exile on death.'):graveMark?t('เมื่อตายจะลงสุสานเรา แต่ฝ่ายเดิมยังได้ทรัพยากร','It goes to your graveyard when it dies; its controller gains resources normally.'):tribute?t('รับเกราะเท่าค่าร่ายรวมของใบที่เลือก','Gain armor equal to their combined printed cost.'):fort?t(`จ่ายอะไหล่ ${selected.length*2} เพื่อให้ตัวที่เลือก +1/+1 ถาวร`,`Pay ${selected.length*2} Scrap to give selected Soldiers +1/+1 permanently.`):reserve?t('กลับมือ 2 ตัว แล้วเรียกพลโล่หนักแบบ Untap 2 ตัว','Return two creatures, then summon two untapped Heavy Shieldbearers.'):citadelEnemySlots?t('ล็อกจนถึงเริ่มเทิร์นถัดไปของเรา','Lock until your next turn begins.'):infection?t('นำใบที่เลือกออกจากเกม สุ่มเพิ่ม Infection ทีละ 1 รวม 8 ครั้ง','Exile the chosen cards. Randomly add 1 Infection eight times.'):craft?t(`ค่าร่ายรวม ${total}/${pending.graveCost} • นำใบที่เลือกออกจากเกม`,`Total cost ${total}/${pending.graveCost} • Exile the chosen cards`):bank?t('เลือกโครงกระดูกในสุสานเรา ครบ 3 ใบรับทรัพยากรม่วง 4','Choose Skeletons from your graveyard. Three grant four Corpses.'):swap?t('เลือกได้ทั้งสองฝั่ง ยกเว้น Legendary','Choose from either side, excluding Legendary creatures.'):hydra ? t('นำเฉพาะใบที่เลือกออกจากเกม ไม่ทำดาเมจใส่ฮีโร่','Only the chosen cards are exiled. Hero targets are not affected.') : pending.outcome==='MIDAS_COMMAND'?t('เลือก 0 ตัวเพื่อรับจดหมาย หรือแลกตัวที่เลือกเป็นนักขุดเหมือง','Choose zero for a Letter, or trade chosen creatures for Miners.'):excalibur?t('กวาดศัตรูที่ไม่ใช่ Legendary หรือเลือก Legendary ศัตรู 1 ตัว','Destroy all non-Legendary enemies or choose one enemy Legendary.'):midasPair?t('เลือกตามลำดับที่จะย้าย','Choose in the order they should move.')
      :midasSlot?t('ครีเชอร์ตัวที่ '+(pending.midasSecondMove?2:1),'Creature '+(pending.midasSecondMove?2:1))
      :village?t('ครีเชอร์ที่เลือกจะถูกนำออกจากเกม ไม่ลงสุสาน','Exile both creatures without sending them to a graveyard.')
      :gachaChoice?t(`จ่ายสะสม ${gachaPaid} วินาที • รอบต่อไปโอกาส Epic ${Math.min(100,gachaPaid+10)}% หากหยุดรับ Rare`,`Paid ${gachaPaid}s • next Epic chance ${Math.min(100,gachaPaid+10)}%. Stop for a Rare.`)
      :fateChoice?t('รอทั้งสองฝ่ายเลือกแล้วจึงเปิดผล • ถูก: ศัตรูรับ 9 ดาเมจ • ผิด: ครีเชอร์ฝ่ายเรารับ 9 ดาเมจ','Both guesses lock before the reveal. Correct: 9 damage to enemy creatures. Wrong: 9 damage to own creatures.')
      :ignissaUpkeep?t('จ่าย Flame 2 หรือให้ฮีโร่เราติด Burn 1 สแต็ก','Pay 2 Flame or apply one Burn stack to your hero.')
      :timelineSetup?mine?t('เลือกพลังสำหรับเวลานี้ พลังแต่ละอย่างจะทำงานได้ครั้งเดียวเมื่อเวลาของเราลดถึงจุดที่กำหนด','Assign one power for this milestone. Each fires once when your clock reaches its assigned time.'):t('รออีกฝ่ายกำหนดพลัง','Waiting for their assignment.'):modeChoice?t('เลือกหนึ่งผลตามข้อความการ์ด','Choose one of the listed outcomes.'):eresa?t('เอเรซามอบ +0/+4 ให้ครีเชอร์ที่เลือก 1 ตัว','Eresa gives +0/+4 to the single selected creature.'):slots?t('เลือกช่องว่างได้','Empty slots are allowed.'):pending.outcome==='WHITE_REDUCE_UNSELECTED'?t('ครีเชอร์ที่ไม่ถูกเลือกจะเสีย ATK 4 จนจบเทิร์น','Unselected creatures lose 4 ATK this turn.'):pending.outcome === 'BOTTOM_ORDER' ? t('คลิกตามลำดับที่ต้องการจั่วเจอ (ใบแรกอยู่ด้านบนของกลุ่มที่ส่งใต้เด็ค)','Select in the order you want to draw them (first comes first).')
      : pending.outcome === 'BOTTOM_SELECTED' ? t('เลือกครีเชอร์ ATK ตั้งแต่ 4 ขึ้นไป','Choose a creature with at least 4 ATK.')
      : pending.outcome === 'BOUNCE_NONLEGENDARY' ? t('เลือกครีเชอร์ของคุณที่ไม่ใช่โทเคนหรือระดับตำนาน','Choose one of your non-token, non-Legendary creatures.')
      : pending.outcome === 'BOUNCE_HIGHEST' ? t('เลือกจากครีเชอร์ที่ไม่ใช่โทเคนและมี ATK สูงที่สุด','Choose among your highest-ATK non-token creatures.')
      : pending.outcome === 'EXILE_SELECTED_DRAW' ? t('เลือกครีเชอร์ฝ่ายเรา 1–4 ตัวเพื่อนำออกจากเกม รับ Flame 6 หน่วย กระตุ้น Final Trigger แล้วจั่ว 3 ใบ ถ้าไม่เลือกจะไม่ได้ผล','Exile one to four friendly creatures, gain 6 Flame and trigger their Final Triggers, then draw 3. Choose none to skip.')
      : pending.outcome === 'DAMAGE_UNSELECTED' ? t(`หลังทั้งสองฝั่งเลือกแล้ว ครีเชอร์ตัวอื่นจะรับดาเมจ ${pending.damage ?? 0} หน่วย`,
        `After both sides choose, all other creatures take ${pending.damage ?? 0} damage.`)
      : pending.outcome === 'DESTROY'
      ? t('เมื่อทั้งสองฝั่งเลือกแล้ว ครีเชอร์ที่ไม่ได้เลือกจะถูกทำลายพร้อมกัน', 'After both sides choose, all unselected creatures are destroyed together.')
      : pending.outcome === 'PHASE'
        ? t('ครีเชอร์ที่ไม่ได้เลือกจะออกจากสนามชั่วคราวพร้อมกัน แล้วคืนเมื่อเริ่มเทิร์นถัดไปของเจ้าของ', 'Unselected creatures phase out together and return at the start of their owners’ next turns.')
      : t('เมื่อทั้งสองฝั่งเลือกแล้ว ครีเชอร์ที่ไม่ได้เลือกจะกลับมือเจ้าของพร้อมกัน', 'After both sides choose, all unselected creatures return to their owners’ hands together.')}</p>
    {mine&&pending.grayV2WheelTarget&&<p className="text-sm font-bold">{t("เป้าหมายที่สุ่มได้: ","Rolled target: ")}{state.players.ai.board.find(m=>m?.instanceId===pending.grayV2WheelTarget)?.cardId?cardText(locale,getCardDef(state.players.ai.board.find(m=>m?.instanceId===pending.grayV2WheelTarget)!.cardId)).name:"—"}</p>}
    <p className="text-xs tabular-nums">{t('เวลาเหลือ','Time remaining')}: {seconds} {t('วินาที','sec')}</p>
    {mine && <>
      {pending.tofuPick==='COOK'&&(()=>{const preview=tofuCookSelectionPreview(state,'player',selected);return <div className="text-sm rounded-lg border border-amber-500/40 bg-black/20 p-2">{t('วัตถุดิบ','Ingredients')} {preview.ingredients.length} · {t('ของมั่ว','Junk')} {preview.junk.length} · {t('โอกาสพิสดาร','Bizarre dish chance')} {Math.round(preview.pEclect*100)}% · A {preview.min} / B {preview.max}</div>;})()}
      {modeChoice&&sourceText&&<div className="mt-2 rounded-lg border border-tavern-gold/30 bg-black/30 p-3 text-sm">
        <div className="font-bold text-tavern-gold-bright">{sourceText.name}</div>
        <div className="mt-1 whitespace-pre-line leading-relaxed">{sourceText.description}</div>
      </div>}
      {timelineSetup&&timelineStep>0&&<ol aria-label={t('พลังที่กำหนดแล้ว','Assigned powers')} className="my-2 grid gap-1 text-xs sm:grid-cols-2">
        {state.players.player.grayV2Timeline?.powers.map((power,stage)=>{
          const info=grayV2TimelinePowerPresentation(power,stage);
          return <li key={power} className="rounded-md border border-amber-500/40 bg-black/30 p-2">
            <b className="block text-amber-200">{grayV2TimelineLabels[stage]} · {t(info.th,info.en)}</b>
            <span>{t(info.detailTh,info.detailEn)}</span>
          </li>;
        })}
      </ol>}
      {!scoutResult&&!scoutMode&&<p className="text-sm mt-2">{min === max
        ? (timelineSetup?t('เลือก 1 พลัง','Choose one power'):modeChoice?t('เลือก 1 ผล','Choose one effect'):grave||deckOrder?t(`เลือก ${max} ใบ`, `Choose exactly ${max} cards`):t(`เลือก ${max} ตัว`, `Choose exactly ${max}`))
        : grave||deckOrder ? t(`เลือกได้สูงสุด ${max} ใบ`, `Choose up to ${max} cards`) : t(`เลือกได้สูงสุด ${max} ตัว`, `Choose up to ${max}`)} · {selected.length}/{max}</p>}
      <div className="flex flex-wrap gap-2 justify-center my-3">
        {excalibur && <button type="button" disabled={submitted} aria-pressed={selected[0]===EXCALIBUR_WAVE}
          className="block w-full max-w-sm min-h-11 rounded-lg border border-amber-500 p-2 aria-pressed:bg-amber-800"
          onClick={()=>setSelected([EXCALIBUR_WAVE])}>{t('ทำลายศัตรูที่ไม่ใช่ Legendary ทั้งหมด','Destroy all non-Legendary enemies')}</button>}
        {options.map(option=>{
          const detail=timelineSetup?grayV2TimelinePowerPresentation(option.id as GrayV2TimelinePower,timelineStep):
            'detailTh' in option && 'detailEn' in option && typeof option.detailTh==='string' && typeof option.detailEn==='string' && option.detailTh ? {detailTh:option.detailTh,detailEn:option.detailEn}:undefined;
          return <button type="button" key={option.id} disabled={submitted||(gachaChoice&&option.id==='gray-gacha-pay'&&state.clock.remainingMs.player<10_000)} aria-pressed={selected[0]===option.id}
          className={fateChoice?'w-[calc(50%-0.5rem)] max-w-40 min-h-11 rounded-xl border border-amber-500/70 bg-black/30 p-2 font-bold aria-pressed:bg-amber-900 aria-pressed:ring-2 aria-pressed:ring-amber-200':(timelineSetup||detail)?'block w-full max-w-sm min-h-11 rounded-lg border border-amber-500 p-3 text-left aria-pressed:bg-amber-800 aria-pressed:ring-2 aria-pressed:ring-amber-200':'block w-full max-w-sm min-h-11 rounded-lg border border-amber-500 p-2 aria-pressed:bg-amber-800'}
          onClick={()=>setSelected([option.id])}>{fateChoice&&<img src={fateCoinArt[option.id==='gbr-heads'?'heads':'tails']} alt="" width={112} height={112} className="mx-auto mb-2 w-full max-w-28 aspect-square object-contain"/>}{detail?<><span className="block font-bold text-amber-100">{t(option.th,option.en)}</span><span className="mt-1 block text-sm leading-relaxed">{t(detail.detailTh,detail.detailEn)}</span></>:t(option.th,option.en)}</button>;})}
        {slots && slotBoard.map((m,i)=><button key={i} type="button" disabled={submitted || !selectable.includes(i) || ((citadelEnemySlots||grayAppointment)&&selected.length>=max&&!selected.includes(slotPrefix+i))} aria-pressed={selected.includes(slotPrefix+i)} onClick={()=>setSelected(ids=>!citadelEnemySlots&&!grayAppointment?[slotPrefix+i]:ids.includes(slotPrefix+i)?ids.filter(id=>id!==slotPrefix+i):[...ids,slotPrefix+i])}
          className="rounded-lg border border-amber-500 p-2 aria-pressed:bg-amber-800">{i+1} · {m?cardText(locale,getCardDef(m.cardId)).name:t('ว่าง','Empty')}</button>)}
        {scoutMode && scoutModes.map((id,i)=><button key={id} type="button" aria-pressed={selected.includes(id)}
          className="min-h-11 rounded-lg border border-amber-500 px-3 aria-pressed:bg-amber-800"
          onClick={()=>setSelected([id])}>{i===0?t('ค่าร่ายต่ำสุด','Cheapest'):t('ค่าร่ายสูงสุด','Most expensive')}</button>)}
        {(deckOrder||scoutResult||handChoice) && privateCards.map(card=>{
          const kept=selected.includes(card.instanceId),kind=orderKind(card);
          const coating=pending.midasPick==='COAT'?withInstanceManaCost(getCardDef(card.cardId),card,state,'player').cost:undefined;
          const forbidden=(split&&(!kind||privateCards.some(other=>selected.includes(other.instanceId)&&orderKind(other)===kind))) || (pending.outcome==='VAMPIRE_SEARCH_DECK' && privateCards.filter(other=>selected.includes(other.instanceId)).reduce((n,c)=>n+printedCost(c),0)+printedCost(card)>8);
          return scoutResult?<div key={card.instanceId}><CardView card={getCardDef(card.cardId)} size="xs"/></div>:
            <button key={card.instanceId} type="button" aria-label={cardText(locale,getCardDef(card.cardId)).name}
              className="rounded-xl ring-amber-400 focus-visible:ring-2 aria-pressed:ring-2 disabled:opacity-45"
              aria-pressed={kept} disabled={submitted||!kept&&(selected.length>=max||forbidden)}
              onClick={()=>setSelected(ids=>kept?ids.filter(id=>id!==card.instanceId):[...ids,card.instanceId])}>
              {grayOrder&&kept&&<span className="block font-bold text-amber-300">#{selected.indexOf(card.instanceId)+1}</span>}<CardView card={coating===undefined?getCardDef(card.cardId):withInstanceManaCost(getCardDef(card.cardId),card,state,'player')} size="xs" selected={kept}/>{coating!==undefined&&<span className="block text-xs font-bold text-amber-300">{t('ค่าร่าย','Cost')} {coating} → {coating*2}</span>}
            </button>;
        })}
        {hydraCards.map((card,i) => {
          const def=getCardDef(card.cardId);
          const kept=selected.includes(card.instanceId);
          return <button type="button" key={card.instanceId}
            disabled={submitted || (!kept && selected.length >= max)} aria-pressed={kept}
            aria-label={`${cardText(locale,def).name} #${i+1}`}
            className="relative rounded-xl ring-offset-black ring-offset-2 ring-amber-400 focus-visible:ring-2 aria-pressed:ring-2 disabled:opacity-45"
            onClick={() => setSelected(current => kept ? current.filter(id => id!==card.instanceId) : [...current,card.instanceId])}>
            <CardView card={def} size="xs" selected={kept}/>
          </button>;
        })}
        {!grave && !slots && !modeChoice && !scoutMode && !scoutResult && !deckOrder && !handChoice && candidates.map(minion => {
          const def = getCardDef(minion.cardId);
          const stats = getEffectiveCreatureStats(state,minion);
          const kept = selected.includes(minion.instanceId);
          return <button type="button" key={minion.instanceId}
            disabled={submitted || (!excalibur && !kept && selected.length >= max)} aria-pressed={kept}
            aria-label={`${cardText(locale,def).name} #${minion.slotIndex+1}, ${stats.attack}/${stats.health}`}
            className="relative rounded-xl ring-offset-black ring-offset-2 ring-amber-400 focus-visible:ring-2 aria-pressed:ring-2 disabled:opacity-45"
            onClick={() => setSelected(current => kept ? current.filter(id => id !== minion.instanceId) : excalibur ? [minion.instanceId] : [...current,minion.instanceId])}>
            <CardView card={def} size="xs" selected={kept} attackOverride={stats.attack}
              healthOverride={stats.health} maxHealthOverride={stats.maxHealth} armorOverride={stats.armor}/>
            <span className="block pt-1 text-[10px] text-tavern-parchment">{(pending.outcome === 'BOTTOM_ORDER' || midasPair) && kept ? `(${selected.indexOf(minion.instanceId)+1}) ` : ''}{swap?(minion.ownerId==='player'?t('ฝ่ายเรา','Ally'):t('ฝ่ายตรงข้าม','Enemy'))+' ':''}#{minion.slotIndex+1}</span>
          </button>;
        })}
      </div>
      <button type="button" disabled={!!pending.tofuPick&&!tofuChoiceValid(state,'player',pending,selected)||state.activePlayer==='player'&&state.players.player.grayV2AutoTurn===state.turnNumber || !ready || submitted || (gachaChoice&&selected[0]==='gray-gacha-pay'&&state.clock.remainingMs.player<10_000) || (pending.outcome==='ANIMAL_GRAVE' && ![8,16,24].includes(selected.length)) || selected.length < min || selected.length > max || (craft && selected.length>0 && total<(pending.graveCost??0))}
        className="w-full sm:w-auto min-h-11 px-5 rounded-lg bg-amber-300 text-stone-950 font-bold disabled:opacity-45"
        onClick={() => {setSubmitted(true);confirm(selected);}}>
        {submitted ? t('กำลังยืนยัน…','Confirming…') : pending.tofuPick&&['COOK','FULL_COURSE','ZERO_WASTE'].includes(pending.tofuPick)&&!selected.length?t('ยกเลิก','Cancel'):scoutResult?t('ปิด','Close'):craft&&!selected.length?t('ยกเลิก','Cancel'):t('ยืนยันการเลือก','Confirm choice')}
      </button>
    </>}
  </dialog>;
}
