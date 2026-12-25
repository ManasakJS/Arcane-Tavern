import type {SpellCue} from './spellShowcase';
import type {GrayResultLine} from './grayResultSummary';
import {millionYearSummary} from './millionYearVfx';
const n=(th:string,en:string,value:number):GrayResultLine=>[th+' '+value,en+' '+value];
const line=(th:string,en:string):GrayResultLine=>[th,en];
/** Public native marks only: never infer an RNG outcome or inspect hidden cards.
 * Secondary target-only cues deliberately do not reopen the summary. */
export function grokResultLines(c:SpellCue):GrayResultLine[]{
 if((c.cinematic==='legendaryMeteor'||c.cinematic==='arcaneCodex')&&c.grayResult?.length)return c.grayResult;
 if(c.cinematic==='millionYear'&&c.millionYearMark){const m=c.millionYearMark;return millionYearSummary(m).map(x=>line(x,x));}
 if(c.armoryMark){const m=c.armoryMark;return [line(m.returned?'คืนครีเชอร์ 1 ตัวเข้ามือเจ้าของ':'ไม่ได้คืนครีเชอร์',m.returned?'Return 1 creature to its owner':'No creature returned'),n('เจ้าของจั่ว','Owner draws',m.drawn)];}
 if(c.riceMark){const m=c.riceMark;return [m.amount&&m.color?line('มานา '+m.color+' +'+m.amount+' จนจบเทิร์น',m.color+' mana +'+m.amount+' until end of turn'):line('ไม่ได้รับมานา','No mana gained')];}
 if(c.cinematic==='sevenCities')return [...(c.ledgerArmorValues??[]).map((v,i)=>n('ฮีโร่ '+(i+1)+' เกราะ +','Hero '+(i+1)+' armor +',v)),n('จั่วการ์ด','Draw cards',c.ledgerDraws?.length??0)];
 if(c.farewellMark){const m=c.farewellMark;return [n('นำเต้าหู้ออก','Tofu exiled',m.count),n('Max HP +','Max HP +',m.maxGain),n('ฟื้น HP','Heal HP',m.heal)];}
 if(c.sunDiceFace!==undefined)return [n('ผลลูกเต๋า','Die result',c.sunDiceFace)];
 if(c.fateCoin)return [line(c.fateCoin.result==='heads'?'เหรียญออกหัว':'เหรียญออกก้อย',c.fateCoin.result==='heads'?'Heads':'Tails')];
 if(c.cinematic==='purpleBlackHole'&&c.doomInfall)return [n('การ์ดที่ถูกนำออก','Cards exiled',c.doomInfall.length)];
 if(c.naturalSelection)return [n('ได้รับการ์ด','Cards gained',c.naturalSelection.tiers.length)];
 if(c.wildGathering)return [n('ได้รับการ์ด','Cards gained',c.wildGathering.tiers.length)];
 if(c.groveMark)return [line('เรียกครีเชอร์สำเร็จ','Creature summoned'),n('ค่าจ่าย','Cost paid',c.groveMark.cost)];
 if(c.barrowMark)return [n('จำนวนที่ใช้','Amount used',c.barrowMark.count),n('รางวัล','Rewards',c.barrowMark.rewards.length)];
 if(c.havenMark)return [n('เป้าหมายที่ได้รับผล','Affected targets',c.havenMark.penalties.length)];
 if(c.wrathMark)return [n('เป้าหมายที่ได้รับผล','Affected targets',c.wrathMark.hits.length)];
 if(c.wildWrathMark)return [n('ครีเชอร์ที่ได้รับบัฟ','Creatures buffed',c.wildWrathMark.buffs.length)];
 if(c.excaliburMark)return [n('เป้าหมาย','Targets',c.excaliburMark.targets.length)];
 if(c.mobilizeMark)return [n('ครีเชอร์ที่เรียก','Creatures summoned',c.mobilizeMark.summons.length),n('ครีเชอร์ที่ได้รับบัฟ','Creatures buffed',c.mobilizeMark.buffs.length)];
 if(c.imperialMark)return [n('จั่วการ์ด','Draw cards',c.imperialMark.count)];
 if(c.noRetreatMark)return [n('ครีเชอร์ที่ได้รับบัฟ','Creatures buffed',c.noRetreatMark.buffs.length)];
 if(c.kingMark)return [n('ทรัพยากรที่ได้รับ','Resources gained',c.kingMark.amount)];
 if(c.monumentMark&&c.monumentMark.mode==='enter')return [line('วางอนุสาวรีย์สำเร็จ','Monument established')];
 if(c.castleMark){const m=c.castleMark;return m.mode==='enter'?[line('วางปราสาทสำเร็จ','Castle established')]:[line(m.success?'สำเร็จ':'ไม่สำเร็จ',m.success?'Success':'No success'),n('ครีเชอร์ที่เรียก','Creatures summoned',m.slots.length)];}
 if(c.madnessMark){const m=c.madnessMark;return [n('HP ที่จ่าย','HP paid',m.hpPaid),n('ครีเชอร์ที่ได้รับบัฟ','Creatures buffed',m.buffs.length)];}
 if(c.swordMark){const m=c.swordMark;return [n('นำการ์ดออก','Cards exiled',m.exiled),n('สร้างความเสียหาย','Damage',m.damage),n('เกราะที่ได้รับ','Armor gained',m.armor)];}
 if(c.armyMark)return [n('ครีเชอร์ที่เรียก','Creatures summoned',c.armyMark.summons.length),n('ครีเชอร์ที่ได้รับบัฟ','Creatures buffed',c.armyMark.buffs.length)];
 if(c.bloodArmyMark){const m=c.bloodArmyMark;return [n('HP ที่จ่าย','HP paid',m.hpPaid),n('ครีเชอร์ที่เรียก','Creatures summoned',m.summons.length),n('HP ที่คืน','HP refunded',m.refund)];}
 if(c.restlessMark)return [n('ครีเชอร์ที่กลับมา','Creatures returned',c.restlessMark.returned.length),n('ครีเชอร์ที่ได้รับบัฟ','Creatures buffed',c.restlessMark.buffs.length)];
 if(c.manorMark){const m=c.manorMark;return m.mode==='enter'?[line('วางคฤหาสน์สำเร็จ','Manor established')]:[n('HP ที่จ่าย','HP paid',m.hpPaid),n('ครีเชอร์ที่เรียก','Creatures summoned',m.slots.length),n('การ์ดที่ได้รับ','Cards gained',m.rewardCount)];}
 if(c.necropolisMark&&c.necropolisMark.mode==='enter')return [line('วางนครสุสานสำเร็จ','Necropolis established')];
 if(c.edictMark)return [n('ฟื้น HP','Heal HP',c.edictMark.heal)];
 if(c.gardenMark&&c.gardenMark.mode!=='bank')return [n('ฟื้น HP','Heal HP',c.gardenMark.heal),n('สถานะ Garden','Garden stacks',c.gardenMark.after)];
 if(c.judgmentMark)return c.judgmentMark.rows.map(m=>line((m.side==='player'?'เรา':'คู่แข่ง')+' ดาเมจ '+m.damage+' · ฟื้น '+m.healed,(m.side==='player'?'You':'Opponent')+' damage '+m.damage+' · heal '+m.healed));
 if(c.sphereHits)return [n('จำนวนเป้าหมายที่ถูกโจมตี','Hit targets',c.sphereHits.length)];
 if(c.cinematic==='solarWall')return [line('กำแพงแสงดวงตะวันเริ่มทำงาน','Solar wall activated')];
 if(c.cinematic==='hellSun')return [line('แสงตะวันแห่งนรกเริ่มทำงาน','Hell sun activated')];
 return [];
}
