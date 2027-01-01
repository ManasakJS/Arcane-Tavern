import type {Keyword, StatusKind} from '@/engine/types';

export type GuideEntry = {id:string; name:string; thai:string; th:string; en:string};
const term=(id:string,name:string,thai:string,th:string,en:string):GuideEntry=>({id,name,thai,th,en});

// Match the engine enums, including keywords which can be granted during battle.
// CHARGE is an internal alias of HASTE and is shown only once.
export const GUIDE_KEYWORDS = {
  FLYING: term('FLYING','Flying','บิน','บล็อกได้เฉพาะครีเชอร์ที่มี Flying หรือ Reach','Only creatures with Flying or Reach can block it.'),
  REACH: term('REACH','Reach','สอยอากาศ','บล็อกครีเชอร์ที่มี Flying ได้','Can block Flying creatures.'),
  TRAMPLE: term('TRAMPLE','Trample','เหยียบย่ำ','ดาเมจต่อสู้ส่วนเกินจากตัวบล็อกทะลุถึงฮีโร่ แต่ส่วนนี้ไม่มอบ Bleeding','Excess combat damage spills onto the enemy hero but cannot apply Bleeding.'),
  FIRST_STRIKE: term('FIRST_STRIKE','First Strike','จู่โจมก่อน','สร้างดาเมจต่อสู้ก่อน หากศัตรูตายจะไม่โดนสวนกลับ','Deals combat damage first; a defeated enemy cannot strike back.'),
  VIGILANCE: term('VIGILANCE','Vigilance','เฝ้าระวัง','เมื่ออยู่ช่องริม Flank (0 หรือ 6) โจมตีได้โดยไม่ติด Tap','Attacks without tapping while in either Flank slot (0 or 6).'),
  LIFELINK: term('LIFELINK','Lifelink','ดูดเลือด','ฟื้น HP ฮีโร่ผู้ควบคุมเท่าดาเมจต่อสู้ที่ทำถึง HP','Heals the controlling hero for combat HP damage dealt.'),
  HEALING: term('HEALING','Healing','ฟื้นตัว','เมื่อโจมตีหรือบล็อก ฟื้น HP ตัวเองครึ่งหนึ่งของดาเมจที่ทำถึง HP ปัดลง ไม่ฟื้นหากได้รับดาเมจถึงตาย','Heals itself for half the combat HP damage dealt, rounded down; cannot heal through lethal damage.'),
  HASTE: term('HASTE','Haste','ฉับพลัน','โจมตีและใช้สกิลที่ต้อง Tap ได้ตั้งแต่เทิร์นที่ลงสนาม','May attack and use Tap abilities the turn it enters. Also called Charge.'),
  CHARGE: term('CHARGE','Charge','ฉับพลัน','ชื่อเดิมของ Haste','Alias for Haste.'),
  WALL: term('WALL','Wall','กำแพง','สั่งโจมตีไม่ได้ แต่บล็อกได้','Cannot declare attacks; can block.'),
  TITAN: term('TITAN','Titan','ไททัน','ลงทับครีเชอร์ฝ่ายเราได้ ตัวที่ถูกทับตายโดยไม่เกิด Final Trigger; ล็อกช่องฝ่ายเราอีก 1 ช่องจนไททันออกสนาม และบล็อกผู้โจมตีได้สูงสุด 2 ตัว','May replace an ally without its Final Trigger; locks one additional allied slot while present and can block up to two attackers.'),
  FINAL_TRIGGER: term('FINAL_TRIGGER','Final Trigger','เสียงสุดท้าย','ทำงานเมื่อครีเชอร์ตายหรือ Field ถูกทำลายตามเงื่อนไขการ์ด การเรียกครีเชอร์มาก่อนทริกเกอร์ดาเมจ และการตายใหม่จากดาเมจทีละฮิตแทรกได้ก่อนฮิตถัดไป','On creature death or Field destruction, resolve its printed effect. Summon triggers precede damage triggers; deaths during separate damage hits resolve before the next hit.'),
  ETB: term('ETB','ETB','เข้าสนาม','ทำงานเมื่อครีเชอร์หรือ Field ลงสนามตามเงื่อนไข; การย้ายช่องไม่ใช่การลงสนามใหม่','Enters-the-battlefield effect; moving slots does not trigger it again.'),
  UNTIRING: term('UNTIRING','Untiring','ไม่เหน็ดเหนื่อย','ป้องกัน Sleep จากการเปลี่ยนกลางวัน/กลางคืน','Prevents Sleep from day/night changes.'),
  UNTAPPABLE: term('UNTAPPABLE','Untappable','ไม่ถูก Tap','ไม่สามารถถูกทำให้ Tap จึงใช้สกิลที่ต้องจ่ายด้วยการ Tap ไม่ได้','Cannot become tapped, and cannot pay a Tap activation cost.'),
  ARMOR_PIERCE: term('ARMOR_PIERCE','Armor Pierce','เจาะเกราะ','ดาเมจต่อสู้ข้ามเกราะไปยัง HP','Combat damage bypasses armor.'),
  DEATHTOUCH: term('DEATHTOUCH','Deathtouch','พิษสังหาร','ดาเมจต่อสู้ถึง HP ครีเชอร์ ทำลายครีเชอร์นั้น','Combat damage reaching a creature’s HP destroys that creature.'),
  INFLICT_BLEED: term('INFLICT_BLEED','Inflict Bleeding','ทำให้เลือดไหล','เมื่อดาเมจต่อสู้ถึง HP เป้าหมายได้รับ Bleeding เพิ่ม 1 สแต็ก','Applies one extra Bleeding stack on combat HP damage.'),
  INFLICT_POISON: term('INFLICT_POISON','Inflict Poison','ทำให้ติดพิษ','เมื่อดาเมจต่อสู้ถึง HP เป้าหมายได้รับ Poison เพิ่ม 1','Applies one extra Poison on combat HP damage.'),
  PREDATOR: term('PREDATOR','Predator (X)','ผู้ล่า','เมื่อครีเชอร์ศัตรูเสีย HP จากดาเมจ ผู้ล่าทำงานตามการ์ด ปกติหนึ่งรอบต่อเทิร์น และจำกัดจำนวนครั้ง X ต่อตัว','When an enemy creature takes HP damage, your Predators trigger as printed, normally once per turn and up to X uses per creature.'),
  COMBO: term('COMBO','Combo','ผสานการ์ด','การ์ดชิ้นส่วนที่ระบุครบอยู่บนมือจะรวมเป็นการ์ดใหม่ตามเงื่อนไขของชุดนั้น','The specified pieces combine into a new card when the set’s hand requirements are met.'),
} satisfies Record<Keyword, GuideEntry>;

export const GUIDE_STATUSES = {
  poison: term('poison','Poison','พิษ','ครีเชอร์เริ่มนับ 3 เทิร์นของเจ้าของ; พิษเพิ่มย่นเวลา (ต่ำสุด 1) ตายเมื่อหมดตอนจบเทิร์น ฮีโร่รับดาเมจทะลุเกราะ 1 ต่อจบเทิร์นและลดพิษ 1','Creatures start a three-owner-turn death countdown; extra Poison shortens it (minimum one). Heroes take one piercing damage at their end turn and lose one Poison.'),
  bleeding: term('bleeding','Bleeding','เลือดไหล','แต่ละสแต็กล็อกดาเมจ ⅓ ของดาเมจจริงหรือ ATK ตามแหล่งกำเนิด (ปัดลง ขั้นต่ำ 1) หรือค่าที่การ์ดระบุ ใช้เมื่อโจมตี บล็อก หรือ Tap (สแต็กใหม่ระหว่างบล็อกไม่ถูกใช้ทันทีตอน Tap กลับ); ฮีโร่ใช้ตอนจบเทิร์นตนเอง ครบ 4 สแต็กเกิด Laceration ทันที','Each stack stores one third of actual damage or ATK as applicable (rounded down, minimum one), or the printed amount. Attack, block or Tap consumes creature stacks; newly applied stacks during a block are not consumed by returning tapped. Heroes consume at own end turn. Four stacks convert immediately.'),
  laceration: term('laceration','Laceration','ฉีกขาด','ครบ Bleeding 4 สแต็ก รวมดาเมจทั้ง 4 +2 ทะลุเกราะทันที; เวทที่ใส่ Laceration โดยตรงใช้ดาเมจที่ระบุตอนเริ่มเทิร์นเจ้าของ','Four Bleeding stacks immediately deal their total plus two through armor. Direct Laceration effects resolve at the affected owner’s turn start.'),
  burn: term('burn','Burn → Combustion','เผาไหม้ → ปะทุ','1 สแต็กมี 3 ติ๊ก ติ๊กละ 1 ดาเมจทุก 15 วิในเทิร์นฝ่ายที่ติด / 10 วิอีกฝ่าย ครบ 4 สแต็กปะทุเป็นติ๊กที่เหลือรวม +2 (สูงสุด 14 ก่อนตัวคูณ) กัน Burn ซ้ำ 5 เทิร์นของฝ่ายที่ติด','Each stack has three ticks of one damage: every 15s on the affected side’s turn, every 10s otherwise. Four stacks combust for remaining ticks +2 (max 14 before modifiers), then prevent Burn on that target for five owner turns.'),
  wet: term('wet','Wet','เปียกน้ำ','อยู่ 2 เทิร์นของฝ่ายที่ติด แยกอายุแต่ละสแต็ก ไม่เพิ่มโอกาส Freeze','Each stack lasts two affected-owner turns; does not increase Freeze chance.'),
  freeze: term('freeze','Freeze','แช่แข็ง','ห้ามโจมตี บล็อก หรือใช้สกิล Tap ตามระยะเวลาที่ติด; เมื่อครบเทิร์นแช่แข็งแรก สร้างดาเมจ 2 ต่อ Wet 1 แล้วลบ Wet ที่ใช้','Prevents attacking, blocking and Tap abilities. After the first affected-owner frozen turn, deal two damage per Wet stack and consume those stacks.'),
  sleep: term('sleep','Sleep','หลับ','ห้ามโจมตีแต่ยังบล็อกได้; สลับ Day/Night ทำให้หลับ 1 เทิร์น ยกเว้น Untiring; ระยะเวลาอาจต่างตามการ์ด','Cannot attack but may block. Day/night changes cause one turn of Sleep unless Untiring; some cards apply their own durations.'),
  vulnerable: term('vulnerable','Vulnerable','เปราะบาง','ครีเชอร์รับดาเมจสองเท่า ไม่ใช้กับฮีโร่','Creatures take double damage; heroes are unaffected.'),
  weakened: term('weakened','Weakened','อ่อนกำลัง','หาร ATK หลังบัฟ/ดีบัฟด้วย 2 ปัดลง ขั้นต่ำ 1; คืนค่าปกติเมื่อหมดสถานะ','Halves modified ATK, rounded down, minimum one; modifiers remain when it expires.'),
  bloodMark: term('bloodMark','Blood Mark','ตราโลหิต','สะสมบนเป้าหมาย เมื่อถูก Blood Drain ผ่านการบล็อกหรือดาเมจถึง HP หรือเอฟเฟกต์ที่ระบุ จะใช้ตราทั้งหมดเพื่อฟื้น HP ฮีโร่ผู้ใช้เท่าจำนวนตรา','Stacks on the target. Blood Drain consumes all marks on a legal block or HP damage; healing the user’s hero by that count. Explicitly authorized effects follow their own text.'),
  moltenArmor: term('molten-armor','Molten Armor','เกราะหลอมเหลว','เกราะแยกจากเกราะปกติ เมื่อยังมีเกราะอยู่ การสร้างดาเมจแก่ครีเชอร์มอบ Burn 1; ฮีโร่ที่มีเกราะนี้ไม่รับผล Burn','Separate shield; while active, damage to creatures applies 1 Burn. Heroes with this shield are protected against Burn.'),
  spore: term('spore','Spore','สปอร์','ครีเชอร์มีเครื่องหมายสปอร์ได้ 1; เมื่อมันตายลงสุสาน การ์ด Infection ที่อยู่บนมือเจ้าของขณะนั้นเพิ่ม 1 และอาจได้ผลเสริมตามการ์ด','One mark per creature. When it dies into a graveyard, Infection cards already in its owner’s hand each gain one progress; other effects may apply.'),
} satisfies Record<StatusKind, GuideEntry>;

export const GUIDE_BOARD_STATES = [
  term('armor','Armor','เกราะ','รับดาเมจก่อน HP ยกเว้นดาเมจเจาะเกราะหรือผลเฉพาะการ์ด','Absorbs damage before HP unless pierced or a card specifies otherwise.'),
  term('tapped','Tap / Untap','เหนื่อยล้า / พร้อมใช้','ครีเชอร์ที่ Tap ไม่พร้อมโจมตี บล็อก หรือจ่าย Tap; ปกติ Untap เมื่อเริ่มเทิร์นเจ้าของ','Tapped creatures cannot attack, block or pay Tap costs; normally untap at their turn start.'),
  term('sickness','Summoning Sickness','เพิ่งลงสนาม','ไม่โจมตีหรือกดสกิลที่ต้อง Tap ในเทิร์นที่ลงสนาม เว้นแต่ Haste; บล็อกได้เมื่อถึงตาคู่แข่งตามกฎปกติ','Cannot attack or pay Tap abilities on the entry turn unless Haste; may block on the opposing turn if eligible.'),
  term('wear','Combat Wear','สึกหรอ','ลด ATK หรือ Max HP ถาวรหลังโจมตี/บล็อกตามการ์ด โทเคนสีเหลืองหรือที่สร้างโดยการ์ดเหลืองมีค่า −1/0 หรือ 0/−1 แบบสุ่มถ้าไม่ได้ระบุไว้','Permanent ATK or max HP loss after combat as printed. Yellow tokens and tokens created by Yellow cards independently receive −1/0 or 0/−1 unless specified.'),
  term('evolution','Evolution / Transform','วิวัฒนาการ','เปลี่ยนร่างและสแตตตามเอฟเฟกต์ที่ระบุ ไม่ใช่การฮีลหรือเรียกใหม่เสมอไป','Changes form and stats as specified; not necessarily healing or a new summon.'),
  term('phase','Phase Out','ออกจากสนามชั่วคราว','ออกจากสนามจนถึงกำหนด แล้วกลับตามเงื่อนไข ไม่ใช่ตายหรือร่ายใหม่','Temporarily leaves the board and returns as specified; not death or a new cast.'),
  term('skip-untap','Skip Untap','ข้ามการปลด Tap','ครีเชอร์ข้ามการ Untap ตามจำนวนเทิร์นของเจ้าของที่แสดง','Skips the indicated number of owner-turn untaps.'),
  term('burn-immunity','Burn Immunity','ต้านไฟ','หลัง Combustion เป้าหมายป้องกันการติด Burn ซ้ำห้าเทิร์นของเจ้าของ','After Combustion, prevents reapplying Burn for five owner turns.'),
  term('altar','Altar','แท่นบูชา','ช่องแท่นบูชา 3 ช่องต่อฝ่าย แยกจากช่องครีเชอร์และ Field; เมื่อเงื่อนไขครบหรือผลหมด การ์ดลงสุสาน ช่องเต็มไม่สามารถร่ายได้','Three Altar slots per side, separate from creatures and Field. Completed or expired Altars go to the graveyard; full slots prevent casting.'),
  term('frost-resistance','Frost Resistance','ทนทานความหนาว','เมื่อครีเชอร์หลุดจาก Freeze รับ 1 ขั้น สูงสุด 4 ขั้น โอกาส Freeze ขั้น 0–4 คือ 75%, 50%, 25%, 12%, 5% ตามลำดับ จนออกจากสนาม','Each creature gains one stack on thawing, up to four. Freeze chance at levels 0–4 is 75%, 50%, 25%, 12%, and 5%, respectively, until it leaves the board.'),
  term('ice-prison','Ice Prison / Innate Freeze','คุกน้ำแข็ง / แช่แข็งโดยกำเนิด','มีผลห้ามโจมตีและบล็อกแบบ Freeze; ใช้ระยะเวลาและวิธีปลดตามการ์ด ไม่ใช่ Freeze ทั่วไปที่หมดอายุเองทุกกรณี','Uses Freeze restrictions with card-specific duration or release conditions; not always the usual expiring Freeze.'),
  term('grave-mark','Grave Mark','ตราสุสาน','เมื่อตาย การ์ดลงสุสานฝ่ายที่ทำเครื่องหมายตามเอฟเฟกต์ เจ้าของเดิมยังรับทรัพยากรเมื่อมีสิทธิ์','On death, the card enters the marking side’s graveyard as specified; eligible resources still go to the original owner.'),
  term('last-life','Last Life','ชีวิตสุดท้าย','เมื่อการ์ดที่ระบุออกจากสนามหลังกลับมาแล้ว จะถูกนำออกจากเกมตามกฎของความสามารถ','A returned creature is exiled when it next leaves the board according to its ability.'),
];

export const GUIDE_COLOR_GROUPS = [
  {id:'WHITE',th:'ขาว • คำสาบานและพร',en:'White • Oaths and blessings',entries:[
    term('oath','Oath / Fulfilled / Broken','คำสาบาน','รักษาข้อห้ามและระยะเวลาที่ระบุ สำเร็จรับรางวัล; ทำผิดรับผล Broken ตามการ์ด','Follow the stated restriction until due; fulfill for the reward, or break it and receive the printed penalty.'),
    term('sin','Sin / Judgment / Faith','บาป / พิพากษา / ศรัทธา','Sin กำหนดข้อห้าม; Judgment ลงโทษเมื่อผิด; Faith มอบรางวัลเมื่อรักษาเงื่อนไขครบตามการ์ด','Sin defines a prohibition; Judgment punishes a breach; Faith rewards completing the stated condition.'),
    term('virtue','Virtue / Blessing','คุณธรรม / พร','ทำความดีหรือจำกัดการกระทำของฝ่ายที่ระบุเพื่อรับ Blessing เช่น ฟื้น HP จริงให้คู่แข่ง; ดูความคืบหน้าในสถานะการ์ด','Complete the specified positive action or restraint for a Blessing, such as restoring actual enemy HP; inspect the card for progress.'),
    term('cook','Cook','ปรุงอาหาร','เลือกวัตถุดิบที่ใช้ได้อย่างน้อย 2 ใบจากมือ นำออกจากเกม แล้วรอผลปรุงตามคะแนนวัตถุดิบและความเสี่ยงจากของเสีย; เมนูสำเร็จไม่ใช่วัตถุดิบ','Exile at least two valid ingredients from hand, then wait for the cooking outcome based on ingredient scores and junk. Finished menus are not ingredients.'),
    term('tofu-points','Resting Tofu','แต้มเต้าหู้พักผ่อน','หม้อเต้าหู้สะสมแต้มเมื่อเต้าหู้ถูกนำออกจากเกมหรือเรียกลงไม่ได้ตามเงื่อนไขของการ์ด; แต้มเปิดผลเพิ่มเติมและใช้จ่ายร่ายการ์ดเฉพาะ','The tofu pot gains points when tofu is exiled or cannot be summoned by specified effects. Points unlock bonuses and pay special card costs.'),
    term('endure','Endure','อดทน','เมื่อรับดาเมจถึง HP แล้วรอด ความสามารถที่ระบุทำงาน เช่น ได้ Flying ถาวร','Survive damage to HP to gain the printed effect, such as permanent Flying.'),
  ]},
  {id:'GREEN',th:'เขียว • วัฏจักรธรรมชาติ',en:'Green • Nature cycle',entries:[
    term('infection','Infection (X)','การติดเชื้อ','สะสมแยกแต่ละใบในมือ เมื่อถึง X แล้วร่ายจะเปิดเอฟเฟกต์เพิ่มเติม/ทดแทนตามการ์ด; Spore คือแหล่งสะสมหลัก','Progress is tracked per card in hand; casting at X enables the printed bonus or replacement effect. Spore is a main source.'),
    term('frenzy','Predator Frenzy','คลั่งล่า','ความสามารถผู้ล่าที่ถูกมอบเพิ่ม เมื่อพร้อมจะทำงานตามเงื่อนไขแล้วใช้ไป','An additional granted Predator trigger; once ready, it resolves and becomes spent.'),
    term('nature','Nature / Hydra','ธรรมชาติ / ไฮดรา','การ์ด Nature และ Hydra มีการเติบโตหรือสร้างร่างเพิ่มตามการ์ด; การ์ดที่คืนชีพแบบ Last Life ไม่เกิด ETB และไม่ให้ทรัพยากร/Final Trigger เมื่อมีข้อกำหนดดังกล่าว','Nature and Hydra cards grow or generate forms as printed. Last Life returns may disable ETB, resources and Final Trigger when specified.'),
  ]},
  {id:'BLUE',th:'ฟ้า • มหาสมุทรและเหมันต์',en:'Blue • Ocean and frost',entries:[
    term('deep-dive','Deep Dive','ดำลึก','อยู่ช่องเดิมแต่เลือกเป็นเป้าหมายโดยตรงไม่ได้ ไม่โจมตี/บล็อกตามปกติ; ยังโดน AoE ได้ ลบ Burn และ Sleep เมื่อดำ','Remains in its slot, normally cannot attack/block or be directly targeted; area effects may still hit. Diving clears Burn and Sleep.'),
    term('abyssal','Abyssal','ห้วงลึก','หลบเป้าหมายและ AoE ปกติ; เมื่อขึ้นฝั่งติด Tap และข้าม Untap ตามกฎการดำน้ำ ผลเฉพาะการ์ดอาจยกเว้น','Avoids normal targeting and area effects; surfacing taps it and skips untap as specified. Individual cards may override this.'),
    term('salvage','Salvage (X)','กู้สมบัติ','เลือกหีบและครีเชอร์ที่ใช้ได้สูงสุด 2 ตัวต่อเทิร์น ตำแหน่งตามหีบ (เจ้าของช่องติดกัน, คู่แข่งช่องตรงข้าม) ดำแล้วลดค่าคงเหลือตามระดับเมื่อกลับ; ฝ่ายที่ทำให้ถึง 0 รับรางวัล','Choose the chest and up to two eligible creatures per turn. Your adjacent slots or the opponent’s matching slot qualify. Diving credits recovery on surfacing; the side reducing the remainder to zero wins.'),
  ]},
  {id:'BLACK',th:'ดำ / ม่วง • สุสานและแวมไพร์',en:'Black / Purple • Graveyard and vampires',entries:[
    term('soul-harvest','Soul Harvest (X)','เก็บเกี่ยววิญญาณ','สะสมเมื่อครีเชอร์ฝ่ายเราตายลงสุสาน หลังการ์ดนี้อยู่ในสุสานแล้ว ครบ X จึงใช้จากสุสานใน Main Phase ตามค่าร่าย/ผลพิเศษ; ปกติใช้ได้หนึ่งครั้ง (บางใบระบุเพิ่ม)','After this card is in your graveyard, your creature deaths entering a grave grant Souls. At X use it from the grave in your Main Phase per its cost and effect; normally one recast, with exceptions.'),
    term('corpsecraft','Corpsecraft (X)','ประกอบซาก','ใช้การ์ดในสุสานตามเงื่อนไขและค่าร่ายรวมอย่างน้อย X เพื่อนำออกจากเกมเป็นค่าความสามารถ ตามจำนวนครั้งที่ระบุ','Use qualifying graveyard cards totaling at least printed cost X, exiling them as payment as specified. Respect its use limit.'),
    term('blood-drain','Blood Drain','ดูดตราโลหิต','บล็อกหรือทำดาเมจถึง HP เป้าหมายที่มี Blood Mark ใช้ตราทั้งหมด ฟื้น HP ฮีโร่ฝ่ายเราเท่าจำนวนตรา','On a legal block or HP damage, consume the target’s Blood Marks to heal your hero by the mark count.'),
    term('blood-contract','Blood Contract','สัญญาโลหิต','เมื่อเปิดใช้สัญญานี้ ทรัพยากรซากศพถูกแทนด้วย Blood ตามเงื่อนไขเฉพาะการ์ด','While this contract is active, Blood replaces Corpses according to the card’s rules.'),
  ]},
  {id:'RED',th:'แดง • เพลิงและความเสี่ยง',en:'Red • Flame and risk',entries:[
    term('overheat','Overheat (X)','ความร้อนเกิน','จ่าย Flame หรือ HP ฮีโร่เต็มจำนวน X เพื่อเปิดผลเพิ่ม ไม่ถือเป็นดาเมจ; บางใบจ่ายได้เฉพาะ HP และต้องเหลืออย่างน้อย 1','Pay all X in Flame or hero HP for the bonus; HP payment is not damage. Some cards require HP only and leave at least one HP.'),
    term('afterburn','Afterburn','เผาต่อ','ทำงานครั้งเดียวเมื่อเริ่มเทิร์นเจ้าของถัดไป ถ้าการ์ดยังอยู่สนาม','Triggers once at the start of its next owner turn if still present.'),
    term('inferno','Inferno','เพลิงนรก','เปิดเงื่อนไขเมื่อฝ่ายศัตรูมี Burn รวมอย่างน้อย 5 สแต็ก แล้วทำผลตามการ์ด','Triggers at five total enemy Burn stacks; resolve the printed effect.'),
    term('solar-burn','Solar Burn','เพลิงสุริยัน','Burn ชนิดล็อก ลบล้างไม่ได้จนถึงกลางคืน ตามเอฟเฟกต์การ์ด','Locked Burn cannot be removed until night, as specified.'),
    term('stored-burn','Stored Burn','สะสมเปลวไฟ','โรงหลอมแห่งดวงอาทิตย์รับ Burn แทนฮีโร่ตามความสามารถ; ถึง 10 สแต็กทำลายตัวเองและทริกเกอร์ระเบิด','Solar Foundry stores Burn instead of the hero when applicable; at ten stacks it destroys itself and triggers its explosion.'),
  ]},
  {id:'YELLOW',th:'เหลือง • แนวรบและเกราะ',en:'Yellow • Formation and armor',entries:[
    term('formation','Flank / Center / Adjacent','ตำแหน่งและแนวรบ','Flank คือช่อง 0,6; Center คือช่อง 3; Adjacent คือช่องข้างติดกัน ผลตามเงื่อนไขการ์ด','Flanks are slots 0 and 6; Center is slot 3; Adjacent means neighboring slots. Apply printed positional effects.'),
    term('heroic','Heroic Points','แต้มวีรชน','สะสมบน Field อนุสาวรีย์วีรชนตามการตายของครีเชอร์ฝ่ายเรา ใช้แต้มเพื่อเปิดผลตามการ์ด','The Heroic Monument Field builds points from allied creature deaths; spend them on its printed effects.'),
    term('midas','Midas','ไมดาส','เอฟเฟกต์รับ Gold จริงจำกัดแมตช์ PvP กับผู้เล่นจริงตามกฎรางวัล ไม่ได้รับจากการทดลองการ์ดหรือบอท','Actual Midas Gold rewards require eligible human PvP, not card practice or bot matches.'),
  ]},
  {id:'GRAY',th:'เทา • กาลเวลา',en:'Gray • Time',entries:[
    term('time-control','Time / AFK / Phase Out','ควบคุมเวลา','การ์ดเทาสามารถเพิ่มเวลาการแข่งขัน ลดเวลา ทำให้ข้ามการกระทำ หรือออกจากสนามชั่วคราวตามข้อความของใบ','Gray cards may add or reduce time, restrict actions, or temporarily phase cards out, as printed.'),
  ]},
];
