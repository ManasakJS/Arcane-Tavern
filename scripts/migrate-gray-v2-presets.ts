/** Dry-run until all Gray V2 definitions are reviewed. Apply with --write only after final audit. */
import {readFileSync,writeFileSync} from 'node:fs';
import {getAllCards,findCardDef} from '../src/engine/cardRegistry';
import type {CardDefinition,ManaColor} from '../src/engine/types';
const root=new URL('../src/data/',import.meta.url);
const read=<T>(file:string)=>JSON.parse(readFileSync(new URL(file,root),'utf8')) as T;
const write=(file:string,value:unknown)=>writeFileSync(new URL(file,root),JSON.stringify(value,null,2)+'\n');
type Deck={id:string;name?:string;npc?:string;description?:string;descriptionEn?:string;colors:ManaColor[];cardIds:string[];styles?:string[];keyCards?:string[]};
type Plan={styles:string[];keyCards:string[];roster:string};
const gray=read<CardDefinition[]>('gray-v2-cards.json');
const retire=new Set(read<string[]>('gray-v2-retired.json'));
const tokens=new Set(['dec12-gray-012','dec12-gray-031','dec12-gray-036']);
const unavailable=new Set([...retire,...tokens]);
const active=getAllCards().filter(c=>c.collectible&&!c.retired&&!unavailable.has(c.id)&&!c.graveyardOnly);
const activeIds=new Set(active.map(c=>c.id)),newIds=new Set(gray.filter(c=>c.collectible).map(c=>c.id));
const caps={COMMON:4,RARE:3,EPIC:2,LEGENDARY:1} as const;
const words=(s?:string)=>new Set((s??'').toLowerCase().match(/afk|phase|clock|time|draw|armor|wall|flying|mana|สุสาน|เวลา|เฟส|เกราะ|จั่ว|มานา|หลับ|รถไฟ|นาฬิกา/g)??[]);
const styles=(c:CardDefinition)=>words(c.description+' '+(c.descriptionEn??'')+' '+c.keywords.join(' '));
const overlap=(a:Set<string>,b:Set<string>)=>[...a].filter(x=>b.has(x)).length;
function migrate(deck:Deck){
 const planned=deck.cardIds.some(id=>unavailable.has(id));if(!planned)return null;
 const count=new Map<string,number>(),oldChoices=new Map<string,string>(),changed:{from:string;to:string}[]=[];
 const old=deck.cardIds.map(id=>findCardDef(id));
 const slots=deck.cardIds.map((id,i)=>{
   const d=old[i],n=count.get(id)??0;
   if(!activeIds.has(id)||!d||n>=caps[d.rarity])return null;
   count.set(id,n+1);return id;
 });
 const allowed=active.filter(c=>c.colors.every(color=>deck.colors.includes(color)));
 const keys=words(deck.name??deck.npc);
 for(let i=0;i<slots.length;i++){
   if(slots[i])continue;
   const before=old[i],from=deck.cardIds[i],beforeStyles=before?styles(before):keys;
   const ranked=allowed.filter(c=>(count.get(c.id)??0)<caps[c.rarity]).map(c=>{
     const sameType=before?.type===c.type,rarity=before?.rarity===c.rarity;
     const score=(sameType?45:0)+(rarity?22:0)-Math.abs((before?.cost??4)-c.cost)*4
       +overlap(beforeStyles,styles(c))*7+overlap(keys,styles(c))*3
       +((before?.colors??[]).some(color=>c.colors.includes(color))?10:0)
       +(newIds.has(c.id)?9:0)+(oldChoices.get(from)===c.id?15:0)-(count.get(c.id)??0);
     return {c,score};
   }).sort((a,b)=>b.score-a.score||a.c.id.localeCompare(b.c.id));
   const choice=ranked[0]?.c;if(!choice)throw Error('No legal replacement for '+deck.id+' '+from);
   slots[i]=choice.id;count.set(choice.id,(count.get(choice.id)??0)+1);oldChoices.set(from,choice.id);changed.push({from,to:choice.id});
 }
 const ids=slots as string[];
 if(ids.length!==40||ids.some(id=>!activeIds.has(id)))throw Error('Invalid replacement '+deck.id);
 const distinct=[...new Set(ids)];
 const oldKeys=deck.keyCards??[];
 const keyCards=[...new Set([...oldKeys.map(k=>ids.includes(k)?k:oldChoices.get(k)).filter((k):k is string=>!!k&&ids.includes(k)),...distinct.filter(id=>newIds.has(id)),...distinct])].slice(0,Math.max(2,oldKeys.length||4));
 return {deck:{...deck,cardIds:ids,...(deck.keyCards&&{keyCards})},changed,keyCards,oldChoices};
}
// Targeted, idempotent roster repairs following the retirement substitution pass.
// Each target count is a minimum: reruns leave already-repaired lists unchanged.
// Keep the existing base Gray list, other colors, and PvE rosters untouched.
type PresetRepair={replacements:readonly [from:string,to:string,targetCount:number][];keyCards?:string[];description?:string;descriptionEn?:string};
const presetRepairs:Record<string,PresetRepair>={
 pair_blue_gray:{replacements:[['gray-v2-089','gray-v2-018',1],['dec12-gray-054','gray-v2-019',1]]},
 pair_black_gray:{replacements:[['gray-v2-089','dec13-time-016',1]]},
 variant_gray_phasing:{
   replacements:[['gray-v2-012','gray-v2-018',1],['gray-v2-089','gray-v2-103',1]],
   keyCards:['dec12-gray-003','gray-v2-018','dec12-gray-008','dec12-gray-022','gray-v2-103'],
   description:'ใช้โล่เวลาและคนปลูกต้นเวลาเฟสครีเชอร์เพื่อสะสมบัฟ เว้นช่องว่างให้ตัวกลับและใช้วิศวกรรางเวลาเรียกตัวที่เฟสกลับทันที',
   descriptionEn:'Phase creatures with Temporal Shield and Time Tree Planter, leave lanes for buffed returns, and use Time Rail Engineer to return phased allies early.',
 },
 variant_gray_clockbank:{
   replacements:[['gray-v2-021','gray-v2-127',2],['gray-v2-012','gray-v2-017',1],['gray-v2-016','dec13-time-001',1]],
   keyCards:['gray-v2-127','gray-v2-013','dec13-time-001','dec12-gray-032'],
   description:'สะสมเวลาและใช้ธนาคารหอนาฬิกายักษ์ช่วยจ่ายค่าร่ายเวลา ใช้ยามสัปหงกและลูกเต๋าเวลาเติมเวลาสำหรับสัญญาของโครนอส',
   descriptionEn:'Use the Grand Clocktower Bank to subsidize time payments, refill with Drowsy Gatekeeper and Time Dice, then fund the Chronos treaty.',
 },
 variant_gray_train:{
   replacements:[['gray-v2-021','gray-v2-103',1]],
   keyCards:['gray-v2-125','gray-v2-103','gray-v2-021','dec12-gray-003'],
   description:'สะสมแต้มที่ห้างความโลภแห่งกาลเวลาเพื่อลุ้นรถไฟข้ามกาล เว้นช่องให้รถไฟและใช้โล่เวลากับวิศวกรรางเวลาช่วยคุมการกลับสนาม',
   descriptionEn:'Build points at Time Greed Arcade for a chance to generate the Across-Time Train. Leave lanes open and manage returning allies with Temporal Shield and Time Rail Engineer.',
 },
 variant_gray_seconds:{
   replacements:[['gray-v2-021','gray-v2-015',1],['gray-v2-021','gray-v2-017',1],
     ['gray-v2-021','gray-v2-058',1],['gray-v2-021','gray-v2-062',1],
     ['dec12-gray-008','gray-v2-102',1],['dec13-time-012','gray-v2-030',1]],
   keyCards:['gray-v2-015','gray-v2-017','gray-v2-033','dec12-gray-001','gray-v2-013','dec13-time-007'],
   description:'ลงทุนเวลากับแมวหมุนสร้อยลูกเต๋าและนักสะสมตั๋วโชค เร่งมานาด้วยนาฬิกาพกเก่าและเวทเร่งกาล เติมเวลาด้วยยามสัปหงกเพื่อปลุกมังกรหลับ',
   descriptionEn:'Spend seconds on Dice Collar Cat and Lucky Ticket Collector, ramp with Old Pocket Watch and Accelerate Temporal Mana, then use Drowsy Gatekeeper to fund the Sleeping Dragon.',
 },
 variant_white_gray_sky:{
   replacements:[['gray-v2-013','gray-v2-115',1]],
   keyCards:['gray-v2-115','gray-v2-033','dec11-white-011','dec13-eden-044','dec11-white-012','dec13-time-010'],
   description:'เร่งมานาและสะสมเวลาด้วยนาฬิกาพกเก่าและยามสัปหงก ใช้เกราะลูกเต๋าเสี่ยงทายบัฟครีเชอร์บินให้แข็งแกร่งถาวร',
   descriptionEn:'Ramp and bank time with Old Pocket Watch and Drowsy Gatekeeper; permanently grow unblocked flyers with Dice Fortune Armor.',
 },
};
const activeById=new Map(active.map(c=>[c.id,c]));
function repairPreset(deck:Deck){
 const recipe=presetRepairs[deck.id];if(!recipe)return null;
 const ids=[...deck.cardIds],changed:{from:string;to:string}[]=[];
 for(const [from,to,target] of recipe.replacements){
   const card=activeById.get(to);
   if(!card||!card.colors.every(color=>deck.colors.includes(color))||target>caps[card.rarity])
     throw Error('Invalid Gray preset repair target '+deck.id+' '+to);
   while(ids.filter(id=>id===to).length<target){
     // Swap the last occurrence to keep the opening list's ordering stable.
     const i=ids.lastIndexOf(from);if(i<0)throw Error('Missing Gray preset repair donor '+deck.id+' '+from);
     ids[i]=to;changed.push({from,to});
   }
 }
 const descriptions={
   ...(recipe.description&&{description:recipe.description}),...(recipe.descriptionEn&&{descriptionEn:recipe.descriptionEn}),
 };
 if(!changed.length&&Object.entries(descriptions).every(([k,v])=>deck[k as 'description'|'descriptionEn']===v))return null;
 return {deck:{...deck,...descriptions,cardIds:ids},changed};
}
function verifyPresets(decks:Deck[]){
 const counts=decks.map(d=>{
   const seen=new Map<string,number>();
   const cards=d.cardIds.map(id=>{
     const card=activeById.get(id);if(!card)throw Error('Unavailable preset card '+d.id+' '+id);
     const next=(seen.get(id)??0)+1;seen.set(id,next);
     if(next>caps[card.rarity]||!card.colors.every(color=>d.colors.includes(color))||
       Object.entries(card.manaCost.colored).some(([color,pips])=>pips>0&&!d.colors.includes(color as ManaColor)))
       throw Error('Invalid preset color/copy limit '+d.id+' '+id);
     return card;
   });
   if(cards.length!==40||seen.size<20||cards.filter(c=>c.type==='CREATURE').length<20)
     throw Error('Preset size/diversity/creatures invalid '+d.id);
   for(const color of d.colors){
     const own=cards.filter(c=>c.color===color);
     if(own.length<8||own.filter(c=>c.type==='CREATURE'&&c.cost<=3).length<4)
       throw Error('Preset color presence/early creatures invalid '+d.id+' '+color);
   }
   return seen;
 });
 for(const [i,a] of decks.entries())for(let j=i+1;j<decks.length;j++){
   const b=decks[j];
   const comboRoster=j>=62;
   if(!comboRoster&&(a.colors.length!==b.colors.length||!a.colors.every(color=>b.colors.includes(color))))continue;
   const shared=[...counts[i]].reduce((n,[id,count])=>n+Math.min(count,counts[j].get(id)??0),0);
   const maxShared=comboRoster?18:22;
   if(shared>maxShared)throw Error('Presets overlap by '+shared+' copies (limit '+maxShared+'): '+a.id+' / '+b.id);
 }
}
function hash(ids:string[]){let h=2166136261;for(const ch of [...ids].sort().join('|'))h=Math.imul(h^ch.charCodeAt(0),16777619);return(h>>>0).toString(16).padStart(8,'0');}
const decks=read<Deck[]>('decks.json'),pve=read<Deck[]>('pve-npc-decks.json'),plans=read<Record<string,Plan>>('bot-preset-plans.json');
const report:{id:string;kind:string;changed:{from:string;to:string}[]}[]=[];
const next=decks.map(deck=>{
 const r=migrate(deck),repaired=repairPreset(r?.deck??deck);
 const nextDeck=repaired?.deck??r?.deck??deck;
 const recipe=presetRepairs[deck.id];
 const plan=plans[deck.id],ids=nextDeck.cardIds,distinct=[...new Set(ids)];
 const requestedKeys=recipe?.keyCards;
 const changed=[...(r?.changed??[]),...(repaired?.changed??[])];
 if(!r&&!repaired&&!requestedKeys)return deck;
 const keyCards=requestedKeys??[...new Set([...plan.keyCards.map(k=>ids.includes(k)?k:r?.oldChoices.get(k)).filter((k):k is string=>!!k&&ids.includes(k)),...(r?.keyCards??[]),...distinct])].slice(0,Math.max(2,plan.keyCards.length));
 if(keyCards.some(id=>!ids.includes(id)))throw Error('Preset repair lost key card '+deck.id);
 plans[deck.id]={...plan,keyCards,roster:hash(ids)};
 if(changed.length)report.push({id:deck.id,kind:'preset',changed});
 return nextDeck;
});
const nextPve=pve.map(deck=>{const r=migrate(deck);if(!r)return deck;report.push({id:deck.id,kind:'pve',changed:r.changed});return r.deck;});
console.log(JSON.stringify({definitions:gray.length,retirementIds:retire.size,report},null,2));
if(process.argv.includes('--write')||process.argv.includes('--write-presets')){
 if(gray.length!==104)throw Error('Gray V2 not complete; refusing to migrate actual preset files');
 verifyPresets(next);
 write('decks.json',next);write('bot-preset-plans.json',plans);
 if(process.argv.includes('--write'))write('pve-npc-decks.json',nextPve);
}
