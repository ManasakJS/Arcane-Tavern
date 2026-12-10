import {
  createEmptyManaPool, createEmptyStatuses, createMatch, dispatchAction, getCardDef,
  DAY_NIGHT_CYCLE_TURNS, DECK_SIZE, BURN_TARGET_TURN_INTERVAL_MS, type GameAction, type GameState, type ManaColor,
  type MinionInstance, type PlayerId, type TargetRef,
} from '@/engine';

export type Copy = readonly [th: string, en: string];
export type Control = `hand:${string}` | `lane:${number}` | `enemy:${number}` | `mana:${ManaColor}` | `resource:${ManaColor}` | 'command' | 'enemyHero' | 'field' | 'x:2' | 'graveyard';
type Run = (s: GameState) => GameState;
type Lesson = { id: string; control: Control; title: Copy; detail: Copy; button?: Copy; run?: Run };
export type Guide = { index: number; state: GameState };

const red = 'RED' as const;
const enemyHero: TargetRef = { kind: 'HERO', playerId: 'ai' };
const act = (a: GameAction): Run => s => dispatchAction(s, a).state;
const play = (instanceId: string, extra: Partial<Extract<GameAction, {type:'PLAY_CARD'}>> = {}): Run =>
  act({ type:'PLAY_CARD', playerId:'player', instanceId, ...extra });
const chain = (...runs: Run[]): Run => s => runs.reduce((state, run) => run(state), s);
const hand = (id: string) => ({instanceId:id,cardId:id,ownerId:'player' as const});
const fromBoard = (s: GameState, side: PlayerId, slot: number) => {
  const card = s.players[side].board[slot];
  if (!card) throw new Error('Missing tutorial creature in slot '+slot);
  return card;
};
const resource = (color: ManaColor, target?: TargetRef): Run =>
  act({type:'USE_GRAVEYARD_RESOURCE',playerId:'player',color,target});
const passPlayer: Run = s => s.phase === 'PLAYING' && s.turnStep === 'COMBAT_TRICKS' ? act({type:'PASS_COMBAT_TRICKS',playerId:'player'})(s) : s;
const end = (playerId: PlayerId) => act({type:'END_TURN',playerId});
const pick = (playerId: PlayerId, color: ManaColor) => act({type:'PICK_TURN_MANA',playerId,color});

function creature(cardId: string, side: PlayerId, slotIndex: number, instanceId: string): MinionInstance {
  const def=getCardDef(cardId);
  return {instanceId,cardId,ownerId:side,slotIndex,attack:def.attack!,health:def.health!,maxHealth:def.health!,baseAttack:def.attack!,baseHealth:def.health!,armor:def.baseArmor??0,
    keywords:[...def.keywords],tempAttackBonus:0,tempHealthBonus:0,tempKeywords:[],statuses:createEmptyStatuses(),tapped:false,
    summoningSickness:false,activatedUsedThisTurn:false,combatWear:def.combatWear};
}

const cards = ['ember_goblin','lightning_bolt','volcanic_burst','blaze_x_invocation','volcanic_caldera_field','ocean_archipelago_field','searing_ignition'] as const;
function match() {
  const {state:s}=createMatch({playerDeckId:'practice-player',aiDeckId:'practice-ai',
    playerDeckCardIds:Array.from({length:DECK_SIZE},(_,i)=>cards[i%cards.length]),
    aiDeckCardIds:Array.from({length:DECK_SIZE},()=> 'glo-yel-001'),
    playerColors:['RED','BLUE'],aiColor:'YELLOW',seed:42,aiDifficulty:'normal'});
  s.firstPlayer=s.activePlayer='player';
  s.players.player.hand=[hand('ember_goblin'),hand('lightning_bolt'),hand('volcanic_burst')];
  s.players.player.deck[0]={...s.players.player.deck[0],cardId:'blaze_x_invocation'};
  s.players.ai.hand=[]; // The practice opponent follows a fixed script.
  return s;
}
const opening: Run = chain(
  act({type:'CONFIRM_MULLIGAN',playerId:'player',replaceInstanceIds:['volcanic_burst']}),
  act({type:'CONFIRM_MULLIGAN',playerId:'ai',replaceInstanceIds:[]}),
);
const defense: Run = s => {
  const n=structuredClone(s);
  n.players.ai.board[3]=creature('glo-yel-001','ai',3,'practice-squire');
  n.players.player.board[3]=creature('aegis_bastion_guard','player',3,'practice-guard');
  return chain(end('player'),pick('ai','YELLOW'),act({type:'ENTER_COMBAT',playerId:'ai'}),
    act({type:'CONFIRM_ATTACKERS',playerId:'ai',attackerInstanceIds:['practice-squire']}))(n);
};
const casting: Run = s => {
  const n=structuredClone(s);
  n.players.player.hand=cards.slice(1).map(hand);
  n.players.player.manaPool={...createEmptyManaPool(),RED:16,BLUE:10};
  n.players.player.maxManaPool={...n.players.player.manaPool};
  n.players.player.resources={YELLOW:2,BLUE:1,GREEN:1,RED:2,WHITE:2,BLACK:2,GRAY:2};
  n.players.player.board[2]=creature('chrono_apprentice','player',2,'practice-apprentice');
  n.players.ai.board[1]=creature('sky_griffin','ai',1,'practice-field-target');
  n.players.ai.board[4]={...creature('iron_golem','ai',4,'practice-sorcery-target'),armor:1};
  n.players.ai.board[5]=creature('iron_golem','ai',5,'practice-x-target');
  n.players.ai.field={instanceId:'practice-opponent-field',cardId:'golden_citadel_field',ownerId:'ai',biome:'CITADEL',tapped:false,activatedUsedThisTurn:false};
  n.players.ai.hero.hp=14;
  n.players.ai.hero.armor=1;
  n.players.player.hero.hp=25;
  return chain(end('ai'),pick('player','RED'))(n);
};
const night: Run = s => {
  const n=structuredClone(s);
  n.timeOfDay='DAY';
  n.dayNightTurnsElapsed=DAY_NIGHT_CYCLE_TURNS-1;
  return end('player')(n);
};
const finish: Run = s => chain(pick('ai','YELLOW'),end('ai'),pick('player','RED'))(s);

const pair=(th:string,en:string):Copy=>[th,en];
const step=(id:string,control:Control, title:Copy,detail:Copy,run?:Run,button?:Copy):Lesson=>({id,control,title,detail,run,button});
export const lessons: readonly Lesson[] = [
  step('mulligan','hand:volcanic_burst',pair('เลือกการ์ดในมือเริ่มต้น','Choose your opening hand'),pair('แตะปะทุภูเขาไฟเพื่อเปลี่ยนใบนี้ การ์ดค่าร่ายสูงอาจยังใช้ไม่ได้ในเทิร์นแรก','Tap Volcanic Burst to mark it for replacement. Expensive cards may be unplayable on turn one.')),
  step('confirm-hand','command',pair('ยืนยันมือเริ่มต้น','Confirm your starting hand'),pair('ระบบจั่วใบใหม่แทนใบที่เลือก ใบที่ไม่ได้เลือกยังอยู่ในมือ','Draw a replacement for the marked card. Everything else stays in your hand.'),opening,pair('ยืนยันและจั่วแทน','Confirm and replace')),
  step('mana','mana:RED',pair('เลือกมานาสีแดง','Pick red mana'),pair('ต้นเทิร์นเลือกมานาหนึ่งสี เกมมี 7 สี ค่าร่ายที่มีสัญลักษณ์สีต้องจ่ายสีนั้น ส่วนตัวเลขกลางใช้สีไหนก็ได้','Choose one of seven colors at the start of a turn. Colored pips require matching mana; generic costs can use any color.'),pick('player',red)),
  step('select-goblin','hand:ember_goblin',pair('เลือกครีเจอร์ที่จะลงสนาม','Select a creature'),pair('ก็อบลินถ่านไฟใช้มานาแดง 1 และมี Haste จึงโจมตีได้ในเทิร์นที่ลง','Ember Goblin costs one red mana. Haste lets it attack on the turn it enters.')),
  step('place','lane:0',pair('ลงครีเจอร์ที่ช่องริม','Play into a flank'),pair('แต่ละฝั่งมี 7 ช่องครีเจอร์ ช่องริมคือ Flank ทำให้ก็อบลินใบนี้ได้พลังโจมตีเพิ่ม บางใบใช้ช่อง Center หรือส่งออร่าให้ตัวที่อยู่ข้างกัน','Each side has seven creature lanes. This Goblin gets extra attack in a Flank. Other cards use Center or buff adjacent allies.'),play('ember_goblin',{slotIndex:0})),
  step('combat','command',pair('เข้าสู่ช่วงโจมตี','Enter combat'),pair('Main 1 คือช่วงลงการ์ดก่อนสู้ กดเข้าสู่ช่วงโจมตีเมื่อพร้อม','Main 1 is your window to play cards before combat. Enter combat when ready.'),act({type:'ENTER_COMBAT',playerId:'player'}),pair('เข้าสู่ช่วงโจมตี','Enter combat')),
  step('attacker','lane:0',pair('เลือกตัวโจมตี','Choose an attacker'),pair('แตะก็อบลินเพื่อเลือกเป็นตัวโจมตี ครีเจอร์ที่ Tap หรือติด Sleep โจมตีไม่ได้','Select the Goblin. Tapped or Sleeping creatures cannot attack.'),s=>act({type:'TOGGLE_ATTACKER',playerId:'player',instanceId:fromBoard(s,'player',0).instanceId})(s)),
  step('attack','command',pair('ยืนยันการโจมตี','Confirm the attack'),pair('ตอนนี้ฝั่งตรงข้ามไม่บล็อก ดาเมจจึงเข้าฮีโร่ สังเกตพลังชีวิตของคู่ต่อสู้','The opponent has no blocker, so the attack hits their hero. Watch the enemy life total.'),chain(act({type:'CONFIRM_ATTACKERS',playerId:'player'}),act({type:'CONFIRM_BLOCKERS',playerId:'ai'}),passPlayer),pair('ยืนยันโจมตี','Confirm attackers')),
  step('main2','command',pair('Main 2 และจบเทิร์น','Main 2 and end turn'),pair('หลังสู้ยังร่ายการ์ดใน Main 2 ได้ รอบฝึกนี้กดจบเทิร์นเพื่อให้คู่ต่อสู้โจมตีกลับ','You can still play cards in Main 2. End your turn to practice defending against the opponent.'),defense,pair('จบเทิร์น','End turn')),
  step('choose-blocker','lane:3',pair('เลือกตัวบล็อก','Select a blocker'),pair('แตะผู้พิทักษ์ในช่องกลาง ฝ่ายรับเป็นคนจับคู่ตัวบล็อกกับตัวโจมตี','Select the guard in your center lane. The defender assigns blockers to attackers.')),
  step('assign','enemy:3',pair('จับคู่กับตัวโจมตี','Assign the block'),pair('แตะทหารฝึกหัดเพื่อบล็อก หลายตัวช่วยกันบล็อกได้ แต่ Flying ต้องใช้ตัวที่มี Flying หรือ Reach','Tap Trainee Soldier to block. Multiple creatures may block one attacker; Flying needs a blocker with Flying or Reach.'),act({type:'ASSIGN_BLOCKER',playerId:'player',blockerInstanceId:'practice-guard',attackerInstanceId:'practice-squire'})),
  step('block','command',pair('ยืนยันการบล็อก','Confirm blockers'),pair('ดาเมจจะเข้าตัวบล็อกแทนฮีโร่เมื่อไม่มีความสามารถทะลุ และบาดแผลไม่หายเองเมื่อจบเทิร์น','Blocked damage goes to the blocker rather than the hero unless a keyword lets it through. Damage does not automatically heal at turn end.'),act({type:'CONFIRM_BLOCKERS',playerId:'player'}),pair('ยืนยันตัวบล็อก','Confirm blockers')),
  step('next-drill','command',pair('เปิดช่วงฝึกร่ายการ์ด','Start the casting drill'),pair('สนามฝึกเติมมานาและจัดมือไว้ให้ ลองดูค่าร่าย ประเภท และข้อความบนการ์ดก่อนใช้','This drill refills your mana and sets up the hand. Look at each card’s cost, type and rules before casting.'),casting,pair('เริ่มช่วงฝึกเวท','Start casting drill')),
  step('sorcery','hand:volcanic_burst',pair('ร่าย Sorcery ใน Main','Cast a Sorcery in Main'),pair('Sorcery ใช้ได้ในช่วง Main ของเทิร์นตัวเอง เลือกปะทุภูเขาไฟ','Sorceries are played during a Main phase on your own turn. Select Volcanic Burst.')),
  step('sorcery-target','enemy:4',pair('เลือกเป้าหมายและดูเกราะ','Target a creature and watch armor'),pair('แตะครีเชอร์ศัตรูช่อง 5 เกราะรับดาเมจก่อนพลังชีวิต สังเกตตัวเลขทั้งสองหลังโดนเวท','Tap the enemy creature in lane five. Armor absorbs damage before Health is lost; watch both numbers.'),play('volcanic_burst',{target:{kind:'MINION',instanceId:'practice-sorcery-target'}})),
  step('field-red','hand:volcanic_caldera_field',pair('ลง Field และใช้ภูมิประเทศ','Play a Field and change the arena'),pair('Field แต่ละฝั่งมีได้หนึ่งใบ ใบนี้เปลี่ยนสนามและสร้างดาเมจใส่ครีเจอร์ศัตรูตอนลง (ETB) ดูเลือดตัวครีเจอร์ศัตรูช่อง 2 ออร่ายังทำงานตราบที่อยู่บนสนาม','Each side can have one Field. This one changes the arena and damages enemy creatures on entry (ETB): watch the enemy in lane two. Its aura lasts while it remains in play.'),play('volcanic_caldera_field')),
  step('ability','field',pair('กดความสามารถของ Field','Activate a Field ability'),pair('กดความสามารถสะเก็ดเพลิง ต้องจ่ายมานาและ Tap Field พร้อมเลือกศัตรูเป็นเป้าหมาย','Activate Caldera Ember. It costs mana, taps the Field, and needs an enemy target.')),
  step('burn','enemyHero',pair('ใส่สถานะ Burn','Apply Burn'),pair('เลือกฮีโร่ศัตรูเพื่อให้ติด Burn สถานะนี้ทำดาเมจตามเวลา และ Field ภูเขาไฟทำให้ Burn ของศัตรูแรงขึ้น','Target the enemy hero to apply Burn. It deals timed damage; Volcanic Caldera amplifies enemy Burn.'),s=>act({type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:s.players.player.field!.instanceId,abilityId:'caldera_ember',target:enemyHero})(s)),
  step('field-blue','hand:ocean_archipelago_field',pair('แทนที่ Field เดิม','Replace the old Field'),pair('ลงหมู่เกาะมหาสมุทรทับใบเดิม ฝั่งตรงข้ามยังใช้ Field ของเขาได้เหมือนเดิม','Play Ocean Archipelago to replace your existing Field. The opponent keeps their own Field.'),play('ocean_archipelago_field')),
  step('graveyard','graveyard',pair('ดูสุสาน','Inspect the graveyard'),pair('การ์ดที่ลงสุสาน เช่น เวทที่ใช้แล้วและ Field ที่ถูกแทนที่ ให้ทรัพยากรตามสี แตะสุสานเพื่อดูใบที่ลงไป','Spent spells and replaced Fields go to the graveyard and grant resources by color. Tap the pile to inspect it.')),
  step('resource','resource:YELLOW',pair('ใช้ทรัพยากรสุสาน','Spend a graveyard resource'),pair('ทรัพยากรคนละอย่างกับมานา แตะ Scrap เพื่อเพิ่มเกราะ สีอื่นใช้ฮีล บัฟ ยิง จั่ว หรือเพิ่มเวลาได้','Resources are separate from mana. Tap Scrap for armor; other colors can heal, buff, deal damage, draw, or add clock time.'),resource('YELLOW')),
  step('flame-resource','resource:RED',pair('เปลวไฟจากสุสาน','Flame from the graveyard'),pair('เลือก Flame แล้วจึงเลือกเป้าหมายเพื่อทำดาเมจ ไม่เสียมานาแต่เสียทรัพยากร','Select Flame, then pick a target to deal damage. This spends resources, not mana.')),
  step('flame-target','enemy:5',pair('เลือกเป้าหมายของ Flame','Aim Flame'),pair('แตะครีเชอร์ศัตรูช่อง 6 เพื่อทำดาเมจ 1','Tap the enemy creature in lane six to deal one damage.'),resource('RED',{kind:'MINION',instanceId:'practice-x-target'})),
  step('green-resource','resource:GREEN',pair('เพิ่มพลังโจมตีด้วยปุ๋ย','Buff attack with Fertilizer'),pair('แตะปุ๋ย แล้วเลือกครีเจอร์ฝ่ายเราเพื่อเพิ่ม ATK 1','Select Fertilizer and then a friendly creature to grant +1 Attack.')),
  step('green-target','lane:2',pair('เลือกครีเจอร์รับปุ๋ย','Choose a Fertilizer target'),pair('แตะศิษย์กาลเวลาแล้วดูพลังโจมตีเพิ่มขึ้น','Tap Chrono Apprentice and watch its Attack increase.'),resource('GREEN',{kind:'MINION',instanceId:'practice-apprentice'})),
  step('blue-resource','resource:BLUE',pair('เพิ่มเลือดด้วยหยดน้ำ','Boost Health with Water Drop'),pair('หยดน้ำเพิ่มทั้ง HP และ Max HP ให้ครีเจอร์ฝ่ายเรา แตะหยดน้ำก่อน','Water Drop increases a friendly creature’s current and maximum Health. Select it first.')),
  step('blue-target','lane:2',pair('เลือกครีเจอร์รับหยดน้ำ','Choose a Water Drop target'),pair('เลือกศิษย์กาลเวลาอีกครั้ง สังเกตค่าเลือดด้านขวา','Select Chrono Apprentice again and watch the Health value.'),resource('BLUE',{kind:'MINION',instanceId:'practice-apprentice'})),
  step('black-resource','resource:BLACK',pair('ใช้ซากศพเพื่อจั่วการ์ด','Draw with Corpse'),pair('ใช้ซากศพเพื่อจั่ว 1 ใบ ฮีโร่ตัวเองจะโดนดาเมจ 2 ถ้ามีเกราะ เกราะจะรับก่อน','Spend Corpse to draw one card. Your hero takes two damage, which armor can absorb.'),resource('BLACK')),
  step('white-resource','resource:WHITE',pair('ใช้แสงฟื้นพลังชีวิต','Heal with Light'),pair('แตะแสงเพื่อฟื้นพลังชีวิตฮีโร่ 2 หน่วย ไม่เกินพลังชีวิตสูงสุด','Tap Light to heal your hero for two, up to maximum Life.'),resource('WHITE')),
  step('gray-resource','resource:GRAY',pair('เติมเวลานาฬิกา','Add time to your clock'),pair('แตะทรัพยากรเวลาเพื่อเพิ่มเวลาแข่ง 10 วินาที แล้วดูนาฬิกาของเรา','Tap Time to add ten seconds to your match clock.'),resource('GRAY')),
  step('creature-ability','lane:2',pair('ใช้ความสามารถครีเจอร์','Activate a creature ability'),pair('แตะศิษย์กาลเวลาเพื่อใช้ความสามารถของมัน: แลกเวลา 15 วินาทีเป็นพลังโจมตีและพลังชีวิตเพิ่ม','Tap Chrono Apprentice to activate its ability, trading fifteen seconds for more Attack and Health.'),act({type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'practice-apprentice',abilityId:'apprentice_invest'})),
  step('spell-x','hand:blaze_x_invocation',pair('เลือกเวทที่มีค่า X','Select a spell with X'),pair('Blaze Invocation ให้กำหนด X เอง ยิ่งลงทุนมานามาก ดาเมจยิ่งสูง','Blaze Invocation asks you to choose X. Spending more mana increases its damage.')),
  step('choose-x','x:2',pair('กำหนด X = 2','Set X to 2'),pair('จ่ายมานาสีแดง 2 หน่วย ไม่ใช้มานาสีอื่น','Pay two red mana for X. Other colors cannot pay this cost.')),
  step('x-target','enemy:5',pair('ยิงเวท X ใส่ครีเชอร์','Aim the X spell at a creature'),pair('แตะครีเชอร์ศัตรูช่อง 6 เพื่อทำดาเมจ 2 เวทนี้ยิงฮีโร่ไม่ได้','Tap the enemy creature in lane six to deal two damage. This spell cannot target a hero.'),play('blaze_x_invocation',{xValue:2,target:{kind:'MINION',instanceId:'practice-x-target'}})),
  step('clock','hand:searing_ignition',pair('อ่านค่าร่ายและ Burn','Read the mana cost and Burn'),pair('ประกายเผาผลาญทำดาเมจ 1 และให้ Burn 1 โดยไม่สละเวลา ต่างจากความสามารถศิษย์กาลเวลาที่เพิ่งลองใช้','Searing Ignition deals one damage and applies one Burn without spending time, unlike the Chrono Apprentice ability you just tried.')),
  step('clock-target','enemyHero',pair('ร่ายประกายเผาผลาญ','Cast Searing Ignition'),pair('เลือกฮีโร่ฝั่งตรงข้ามเพื่อทำดาเมจ 1 และให้ติด Burn','Target the enemy hero to deal one damage and apply Burn.'),play('searing_ignition',{target:enemyHero})),
  step('burn-tick','command',pair('รอดูดาเมจ Burn','Watch Burn tick'),pair('ดาเมจจาก Burn เกิดเมื่อเวลาผ่านไป บทฝึกไม่เดินนาฬิกาเอง ให้กดจำลองเทิร์นศัตรูผ่าน 15 วินาทีแล้วดูพลังชีวิตของเขา','Burn deals damage as time passes. The practice clock is paused; advance the enemy’s turn fifteen seconds to see them lose Life.'),chain(end('player'),act({type:'TICK_CLOCK',deltaMs:BURN_TARGET_TURN_INTERVAL_MS}),pick('ai','YELLOW'),end('ai'),pick('player','RED')),pair('จำลองผ่าน 15 วินาที','Advance fifteen seconds')),
  step('night','command',pair('เปลี่ยนจากกลางวันเป็นกลางคืน','Let day turn to night'),pair('สนามฝึกตั้งไว้ก่อนเปลี่ยนหนึ่งเทิร์น กดจบเทิร์นเพื่อดูรอบกลางวัน–กลางคืนที่เกิดทุก 10 เทิร์น ครีเจอร์ที่ไม่มี Untiring จะติด Sleep','The drill is set one turn before the shift. End the turn to see the ten-turn cycle flip; creatures without Untiring fall Asleep.'),night,pair('จบเทิร์นและดูการเปลี่ยนเวลา','End turn and watch the shift')),
  step('night-result','command',pair('สังเกตสนามและสถานะ','Inspect the night board'),pair('บางใบได้โบนัสเฉพาะกลางวันหรือกลางคืน นอกจาก Sleep และ Burn ยังมี Bleeding ที่ทำให้เสียเลือดเมื่อต่อสู้, Poison ที่นับถอยหลัง, Wet ที่เพิ่มดาเมจเมื่อ Freeze ครบเทิร์นแรก, Freeze ที่ขัดการโจมตี/บล็อก/ใช้สกิล และ Laceration ที่ทำดาเมจทะลุเกราะ','Some cards gain day or night bonuses. Other statuses include Bleeding, Poison, Wet, Freeze, and Laceration; see the game guide for the full rules.'),finish,pair('ไปช่วงปิดเกม','Continue to the final drill')),
  step('trick','command',pair('ฝึกใช้ Instant ระหว่างต่อสู้','Practice an Instant during combat'),pair('ช่วง Combat Tricks ฝ่ายที่มีสิทธิ์เลือกใช้ Instant หรือผ่านได้ ตอนนี้สนามฝึกจัดจังหวะให้เรามีสิทธิ์ตอบโต้','In Combat Tricks the side with priority may play an Instant or pass. This drill sets up a response window for you.'),s=>{
    const n=structuredClone(s);
    n.players.player.hand=['lightning_bolt','searing_ignition','hellfire_eruption'].map(hand);
    n.players.ai.hand=[];
    n.players.ai.hero.hp=8; n.players.ai.hero.armor=0;
    n.players.player.board[0]=creature('ember_goblin','player',0,'practice-last-goblin');
    return chain(act({type:'ENTER_COMBAT',playerId:'player'}),
      act({type:'CONFIRM_ATTACKERS',playerId:'player',attackerInstanceIds:['practice-last-goblin']}),
      act({type:'CONFIRM_BLOCKERS',playerId:'ai'}))(n);
  },pair('เปิดช่วง Combat Tricks','Open Combat Tricks')),
  step('instant','hand:lightning_bolt',pair('เลือก Instant','Select an Instant'),pair('ต่างจาก Sorcery ตรงที่ Instant ใช้ได้ระหว่าง Combat Tricks เมื่อถึงสิทธิ์ของเรา เลือกสายฟ้าฟาด','Unlike Sorceries, Instants can be cast in Combat Tricks when you have priority. Select Lightning Bolt.')),
  step('instant-target','enemyHero',pair('ร่าย Instant ใส่ฮีโร่','Cast the Instant on the hero'),pair('แตะฮีโร่ฝั่งตรงข้ามเพื่อทำดาเมจ 3 จากนั้นเรายังมีสิทธิ์ผ่านเพื่อเข้าสู่การคิดดาเมจต่อสู้','Target the enemy hero for three damage. You can then pass to resolve the combat damage.'),play('lightning_bolt',{target:enemyHero})),
  step('pass','command',pair('ผ่านและคิดดาเมจต่อสู้','Pass and resolve combat'),pair('กดผ่านแทนการร่ายเพิ่ม เมื่อไม่มีใครตอบโต้ ระบบคิดดาเมจและเข้า Main 2','Pass instead of casting another Instant. Once there is no response, combat resolves and Main 2 begins.'),passPlayer,pair('ผ่าน','Pass')),
  step('final-spell','hand:hellfire_eruption',pair('เลือกเวทปิดเกมใน Main 2','Pick a finisher in Main 2'),pair('เลือกปะทุอเวจีเผาไหม้ การร่าย Sorcery หลังสู้เป็นสิ่งที่ทำได้ใน Main 2','Select Hellfire Eruption. Main 2 lets you cast a Sorcery after combat.')),
  step('win','enemyHero',pair('ปิดเกม','Win the match'),pair('เลือกฮีโร่ฝั่งตรงข้ามให้พลังชีวิตเหลือ 0 ก็ชนะ อีกฝ่ายอาจแพ้เมื่อยอมแพ้หรือหมดเวลาในแมตช์จริง','Target the enemy hero. Reducing their life to zero wins. A real match can also end by concession or running out of time.'),play('hellfire_eruption',{target:enemyHero})),
];

export const startGuide = ():Guide => ({index:0,state:match()});
export const activeLesson = (guide:Guide) => lessons[guide.index];
export function advanceGuide(guide:Guide, id:string):Guide {
  const lesson=activeLesson(guide);
  if (!lesson || lesson.id!==id) return guide;
  const next = lesson.run ? lesson.run(guide.state) : guide.state;
  return {index:guide.index+1,state:next};
}
