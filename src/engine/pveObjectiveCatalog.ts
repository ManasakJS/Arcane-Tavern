import type { ArtTheme, CardDefinition } from './types';

export interface PveObjectiveSpec {
  kind: 'duel' | 'escort' | 'survive' | 'defeat' | 'hold';
  label: string;
  description: string;
  goal: number;
  unit?: {cardId:string; count?:number};
  slots?: readonly (readonly number[])[];
  blocks?: boolean;
  deadline?: number;
  meteor?: number;
  startsWithEnemy?:string;
}

const duel = (label: string, detail: string, meteor?: number):PveObjectiveSpec => ({
  kind:'duel', label, goal:1, description: detail + ' ชนะการดวลกับ NPC', ...(meteor && {meteor}),
});
const escort = (label:string, unit:string, goal:number, count=1):PveObjectiveSpec => ({
  kind:'escort', label, goal, unit:{cardId:'pve-unit-'+unit,count},
  description:`คุ้มกันยูนิตภารกิจ${count>1?'ทั้ง '+count+' ตัว':''}ให้อยู่บนสนามจนครบ ${goal} เทิร์นของ NPC แล้วชนะการดวลกับ NPC`,
});
const survive = (label:string, goal:number, detail='', meteor?:number):PveObjectiveSpec => ({
  kind:'survive',label,goal,description:`${detail ? detail+' ' : ''}ให้ฮีโร่รอดจนครบ ${goal} เทิร์นของ NPC และชนะการดวลกับ NPC`,
  ...(meteor && {meteor}),
});
const defeat = (label:string, unit:string, deadline?:number):PveObjectiveSpec => ({
  kind:'defeat',label,goal:1,unit:{cardId:'pve-unit-'+unit},deadline,
  description:`นำยูนิตเป้าหมายออกจากสนามอย่างถาวร${deadline?'ก่อนหมด '+deadline+' เทิร์นของ NPC':''} และชนะการดวลกับ NPC`,
});
const hold = (label:string, goal:number, slots:readonly (readonly number[])[], detail:string):PveObjectiveSpec => ({
  kind:'hold', label, goal, slots,
  description:`มีครีเชอร์ของคุณอยู่${detail}เมื่อจบเทิร์นของคุณครบ ${goal} ครั้ง และชนะการดวลกับ NPC`,
});
const block = (label:string, goal:number):PveObjectiveSpec => ({
  kind:'hold',label,goal,blocks:true,description:`ยืนยันการบล็อกด้วยครีเชอร์ที่อยู่ช่องริมซ้ายหรือริมขวา ${goal} ครั้ง และชนะการดวลกับ NPC`,
});
const left = [0,1,2], right=[4,5,6], flank=[0,6], center=[3];
const byChapter: Record<string,readonly PveObjectiveSpec[]> = {
  white:[
    escort('คุ้มกันตะเกียงฝึกซ้อม','lantern',3),
    defeat('หยุดเงาก่อนถึงหอระฆัง','bell-shadow',4),
    duel('ดวลหน่วยฮีล','รับมือการฟื้นฟูและการป้องกันของเด็ควิหาร'),
    escort('พาผู้ลี้ภัยผ่านจุดตรวจ','refugee',4,2),
    escort('ปกป้องผู้ลี้ภัยจากตัวลวง','refugee',5,2),
    escort('รักษาหน่วยหามเปล','medic',5),
    survive('ตั้งรับการโจมตีทางอากาศ',5,'เตรียมแนวรับมือยูนิตบินของ NPC'),
    escort('รักษาพยานให้รอด','witness',5),
    duel('รับมือผู้พิทักษ์เวหาวิหาร','บอสย่อยใช้ยูนิตบินและการฮีลเป็นจังหวะ'),
    escort('อพยพผู้ลี้ภัยผ่านทางออก','refugee',7,2),
  ],
  yellow:[
    block('ฝึกบล็อกจากช่องริม',2),
    escort('คุ้มกันช่างซ่อมประตู','engineer',4),
    duel('เจาะแนวรับเชื่อมโล่','จัดตำแหน่งเพื่อข้ามแนวป้องกันของ NPC'),
    escort('ประคองเสมียนผ่านการไล่ล่า','clerk',5),
    defeat('หยุดเครื่องยิงให้ทัน','catapult',4),
    duel('ดวลผ่านแนวกำแพง','รับมือครีเชอร์แนวกำแพงและเด็คเสริมเกราะ'),
    escort('คุ้มกันพลเรือนหน้าแนวเหล็ก','refugee',5,2),
    hold('เปิดแนวผ่านท่าเรือ',3,[left,right],'ทั้งกลุ่มช่องซ้ายและขวา'),
    hold('ตั้งแนวโล่สามช่วง',3,[left,center,right],'ครบแนวซ้าย กลาง และขวา'),
    hold('ประคองทางอพยพฝ่าแนว Wall',5,[left,center,right],'ครบแนวซ้าย กลาง และขวา'),
  ],
  blue:[
    escort('พาเรือพ้นเขตน้ำตื้น','boat',3),
    hold('คุมช่องทางน้ำทั้งสองฝั่ง',2,[left,right],'ทั้งกลุ่มช่องซ้ายและขวา'),
    defeat('ทำลายกำแพงน้ำแข็งที่ขวางลูกเรือ','ice'),
    escort('ประคองเรือขณะเคลื่อนตัว','boat',4),
    defeat('หยุดผู้บุกรุกแห่งทะเลลึก','sea-giant',6),
    escort('รักษาท้ายเรือให้พ้นอันตราย','boat',5),
    escort('พาเรือพ้นเขตบอสยักษ์น้ำแข็ง','boat',6),
    survive('อยู่รอดในเขตน้ำแข็ง',6,'เด็ค NPC สลับแนวรับและผลน้ำแข็ง'),
    duel('เจาะคอมโบมีดน้ำบิน','ระวังการคอมโบ Wet และมีดน้ำบินของบอสย่อย'),
    escort('คุ้มกันเรือจนผ่านด่านน้ำแข็ง','boat',7),
  ],
  green:[
    escort('ปกป้องไข่ไฮดร้าคนละช่อง','egg',3,2),
    survive('รักษาแนวรบผ่านแรงกดดัน Bleeding',4,'ป้องกันไม่ให้เอฟเฟกต์ Bleeding ปิดการต่อสู้'),
    duel('หยุดคอมโบสุสานของฝ่ายพงไพร','วางแผนรอบคอมโบสุสานและการสังเวยของ NPC'),
    escort('คุ้มกันไข่จากไฮดร้าหลายรุ่น','egg',5,2),
    hold('เปิดช่องหนีจากเด็คปุ๋ย',3,[flank],'ในอย่างน้อยหนึ่งช่องริมสุด'),
    duel('คุมภัยจากครีเชอร์ใหญ่และบัฟจากมือ','ตัดจังหวะตั้งตัวของเด็คเสริมค่าสถานะ'),
    survive('ตั้งรับเด็คบุกหนักเจาะเกราะ',6,'รักษา HP ผ่านการโจมตีของ NPC'),
    hold('ครองช่องกลางท่ามกลาง Bleeding',4,[center],'ในช่องกลาง'),
    duel('รับมือ Trample และกองกำลังพงไพร','บอสย่อยบัฟทั้งสนามและใช้ Trample'),
    escort('ปกป้องรังไฮดร้า','egg',7,2),
  ],
  red:[
    survive('เอาตัวรอดจาก Flame และ Burn',3),
    escort('คุ้มกันช่างจากแรงกดดันของไฟ','engineer',4),
    hold('รักษาแนวซ้ายและขวาผ่านพื้นที่ไฟ',3,[left,right],'ทั้งกลุ่มช่องซ้ายและขวา'),
    survive('ประคองฮีโร่ผ่านการเผาต่อเนื่อง',5),
    defeat('หยุดเตาสะสมทรัพยากร','furnace',5),
    survive('เอาตัวรอดจากอุกกาบาต',5,'อุกกาบาตจะตกในเทิร์นที่ 4 ทำความเสียหาย 10 แก่ครีเชอร์ทั้งสองฝั่ง',4),
    // The retired Phoenix pair remains an internal stage-only dependency, never deckable.
    {...survive('รับมือไข่และการคืนชีพของฟีนิกซ์',6,'ไข่ฟีนิกซ์อยู่บนสนามตั้งแต่ต้น เมื่อแตกจะกลายเป็นฟีนิกซ์'),startsWithEnemy:'red-rework-phoenix-egg'},
    escort('รักษาเอกสารผ่านเด็คไฟเร่งคอมโบ','ledger',6),
    duel('รับมือ Flame ที่แปะ Burn','บอสย่อยเน้นผล Burn'),
    duel('ดวลบอสท่ามกลางอุกกาบาต','อุกกาบาตจะตกในเทิร์นที่ 5 ทำความเสียหาย 10 แก่ครีเชอร์ทั้งสองฝั่ง',5),
  ],
  purple:[
    duel('ดวลเด็คสุสานพื้นฐาน','ตั้งจังหวะให้พร้อมก่อน NPC ประกอบคอมโบจากสุสาน'),
    escort('คุ้มกันข้ารับใช้','servant',4),
    duel('รับมือการส่งครีเชอร์กลับเข้าเด็ค','จับจังหวะใช้การ์ดก่อน NPC ส่งครีเชอร์ออกจากสนาม'),
    escort('รักษาสมุดบัญชีผ่านการจั่วแลก HP','ledger',5),
    duel('หยุดกองโครงกระดูกจากใต้เด็ค','คุมพื้นที่ไม่ให้กองกระดูกสะสมกองกำลัง'),
    defeat('หยุดแท่นสะสมซาก','bones',6),
    escort('คุ้มกันครีเชอร์พยาน','witness',6),
    duel('จัดการการคืนชีพของคู่ต่อสู้','บอสย่อยใช้เด็คฟื้นคืนชีพ'),
    duel('ดวลเอเรซาและร่างแปรเปลี่ยน','วางแผนเปลี่ยนจังหวะเมื่อการ์ดเอเรซาสลับร่าง'),
    duel('ดวลเจ้าแห่งคฤหาสน์','ระวังคอมโบข้ารับใช้และสายเลือดของบอส'),
  ],
  gray:[
    escort('คุ้มครองผู้โดยสารระหว่างนับถอยหลัง','passenger',3),
    hold('ประคองตำแหน่งผู้โดยสาร',2,[left,right],'ทั้งกลุ่มช่องซ้ายและขวา'),
    defeat('หยุดแกนตัวนับ','counter',5),
    survive('อยู่รอดผ่านเทิร์นคู่และคี่',5,'ใช้จังหวะให้ตรงกับเด็คกาลเวลาของ NPC'),
    defeat('ทำลายแกนเร่งตัวนับ','counter',6),
    escort('คุ้มกันผู้โดยสารหลายช่อง','passenger',5,3),
    duel('รับมือ Phasing และ Echoes','วางแผนให้เผื่อการกลับเข้าช่องของยูนิตที่หายชั่วคราว'),
    defeat('นำผู้คุมออกจากสนามแบบถาวร','phase-warden',7),
    escort('รักษาหลักยึดกาลเวลา','anchor',7),
    escort('ประคองรอยแยกจนถึงระฆัง','anchor',8),
  ],
};
const specs = new Map<string,PveObjectiveSpec>(Object.entries(byChapter).flatMap(([chapter,list]) =>
  list.map((spec,index)=>[`${chapter}-${String(index+1).padStart(2,'0')}`,spec] as const)));
export function getPveObjectiveSpec(id:string):PveObjectiveSpec|undefined {
  return specs.get(id);
}

const unit = (
  id:string,name:string,nameEn:string,health:number,attack:number,theme:ArtTheme,emblem:string,description:string,
):CardDefinition => ({
  id:'pve-unit-'+id, name,nameEn, health,attack, type:'CREATURE', color:'COLORLESS',colors:[],rarity:'COMMON',
  cost:0,manaCost:{colored:{},generic:0}, effects:[], keywords:[], targetRequirement:'NONE', collectible:false,
  description, descriptionEn:'A scenario-only unit, not available for deckbuilding.',
  art:{theme,emblem,accentColor:'#dbb571',bgGradient:'linear-gradient(155deg,#181521,#34334c 80%)'},
});
const protect='ยูนิตภารกิจ PvE: ต้องอยู่รอดบนสนาม';
const target='เป้าหมายภารกิจ PvE: นำออกจากสนามอย่างถาวร';
export const pveObjectiveCardDefs:readonly CardDefinition[] = [
  unit('lantern','ตะเกียงฝึกซ้อม','Training Lantern',7,0,'holy','sun',protect),
  unit('bell-shadow','เงาผู้ตีระฆัง','Bell Shadow',4,1,'shadow','moon',target),
  unit('refugee','ผู้ลี้ภัย','Refugee',9,0,'holy','shield',protect),
  unit('medic','หน่วยหามเปล','Stretcher Crew',9,0,'holy','shield',protect),
  unit('witness','พยานผู้รอดชีวิต','Witness',10,0,'holy','shield',protect),
  unit('engineer','ช่างฝึกสนาม','Field Engineer',9,0,'iron','shield',protect),
  unit('clerk','เสมียนส่งสาร','Messenger Clerk',9,0,'gold','shield',protect),
  unit('catapult','เครื่องยิงแนวหน้า','Siege Catapult',6,2,'iron','shield',target),
  unit('boat','เรือผู้อพยพ','Refugee Skiff',11,0,'frost','shield',protect),
  unit('ice','กำแพงน้ำแข็ง','Ice Barrier',5,0,'frost','shield',target),
  unit('sea-giant','ผู้บุกรุกแห่งทะเลลึก','Deepwater Raider',9,3,'frost','shield',target),
  unit('egg','ไข่ไฮดร้าประจำรัง','Nest Hydra Egg',9,0,'nature','leaf',protect),
  unit('furnace','เตาสะสมทรัพยากร','Resource Furnace',7,2,'fire','dragon',target),
  unit('ledger','ผู้ถือเอกสาร','Ledger Bearer',10,0,'iron','shield',protect),
  unit('servant','ข้ารับใช้ผู้ลี้ภัย','Escaping Servant',8,0,'shadow','moon',protect),
  unit('bones','แท่นสะสมซาก','Bone Reliquary',9,2,'shadow','moon',target),
  unit('passenger','ผู้โดยสารหลงทาง','Lost Passenger',10,0,'temporal','shield',protect),
  unit('counter','แกนตัวนับ','Countdown Core',8,1,'temporal','shield',target),
  unit('phase-warden','ผู้คุมรอยแยก','Phase Warden',10,3,'temporal','shield',target),
  unit('anchor','หลักยึดกาลเวลา','Temporal Anchor',13,0,'temporal','shield',protect),
];
