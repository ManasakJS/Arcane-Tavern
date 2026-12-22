import {describe,it,expect} from 'vitest';
import {getCardDef,getRandomCollectibleCards} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {resolveEffects} from '../effects';
// Independently transcribed V2 sheet rows whose definitions already existed.
// Does not substitute for effect behavior tests.
const expected = [
[11,"dec12-black-002",0,"CREATURE","1/1","COMMON",true,"STANDARD"],
[12,"dec12-black-042",1,"CREATURE","1/2","COMMON",true,"STANDARD"],
[18,"ccr-black-018",3,"CREATURE","2/2","COMMON",true,"STANDARD"],
[19,"ccr-black-019",3,"CREATURE","2/1","COMMON",true,"STANDARD"],
[20,"core-refresh-blk-020",3,"CREATURE","2/1","COMMON",true,"STANDARD"],
[21,"ccr-black-021",3,"CREATURE","1/2","COMMON",true,"STANDARD"],
[22,"ccr-black-022",2,"CREATURE","1/1","COMMON",true,"STANDARD"],
[28,"ccr-black-028",3,"SORCERY",null,"COMMON",true,"STANDARD"],
[33,"ccr-black-033",4,"SORCERY",null,"COMMON",true,"STANDARD"],
[34,"ccr-black-034",2,"SORCERY",null,"COMMON",true,"STANDARD"],
[35,"ccr-black-035",4,"SORCERY",null,"COMMON",true,"STANDARD"],
[36,"ccr-black-036",4,"SORCERY",null,"COMMON",true,"STANDARD"],
[37,"ccr-black-037",6,"SORCERY",null,"COMMON",true,"STANDARD"],
[38,"ccr-black-038",6,"SORCERY",null,"COMMON",true,"STANDARD"],
[39,"ccr-black-039",6,"SORCERY",null,"COMMON",true,"STANDARD"],
[40,"ccr-black-040",2,"SORCERY",null,"COMMON",true,"STANDARD"],
[41,"ccr-black-041",4,"SORCERY",null,"COMMON",true,"STANDARD"],
[42,"ccr-black-042",2,"INSTANT",null,"COMMON",true,"STANDARD"],
[43,"ccr-black-043",4,"SORCERY",null,"COMMON",true,"STANDARD"],
[44,"ccr-black-044",5,"SORCERY",null,"COMMON",true,"STANDARD"],
[45,"ccr-black-045",2,"SORCERY",null,"COMMON",true,"STANDARD"],
[46,"ccr-black-046",0,"CREATURE","0/1","COMMON",false,"STANDARD"],
[47,"ccr-black-047",0,"CREATURE","3/3","COMMON",false,"STANDARD"],
[55,"dec12-black-012",3,"CREATURE","2/2","RARE",true,"STANDARD"],
[56,"dec12-black-011",3,"CREATURE","2/2","RARE",true,"STANDARD"],
[59,"dec12-black-020",5,"CREATURE","3/3","RARE",true,"STANDARD"],
[62,"ccr-black-062",3,"CREATURE","2/3","RARE",true,"STANDARD"],
[63,"ccr-black-063",3,"CREATURE","2/2","RARE",true,"STANDARD"],
[70,"dec13-purple-032",3,"SORCERY",null,"RARE",true,"STANDARD"],
[71,"murder_blade",3,"INSTANT",null,"RARE",true,"STANDARD"],
[73,"ccr-black-073",6,"SORCERY",null,"RARE",true,"STANDARD"],
[74,"ccr-black-074",2,"SORCERY",null,"RARE",true,"STANDARD"],
[75,"ccr-black-075",3,"SORCERY",null,"RARE",true,"STANDARD"],
[77,"core-refresh-blk-077",2,"SORCERY",null,"RARE",true,"STANDARD"],
[80,"ccr-black-080",3,"SORCERY",null,"RARE",true,"STANDARD"],
[81,"ccr-black-081",6,"SORCERY",null,"RARE",true,"STANDARD"],
[82,"ccr-black-082",4,"SORCERY",null,"RARE",true,"STANDARD"],
[83,"ccr-black-083",5,"SORCERY",null,"RARE",true,"STANDARD"],
[84,"ccr-black-084",6,"SORCERY",null,"RARE",true,"STANDARD"],
[85,"dec13-purple-016",6,"SORCERY",null,"RARE",true,"STANDARD"],
[86,"ccr-black-086",4,"SORCERY",null,"RARE",true,"STANDARD"],
[88,"ccr-black-088",4,"SORCERY",null,"RARE",true,"STANDARD"],
[89,"dec13-purple-025",4,"SORCERY",null,"RARE",true,"STANDARD"],
[90,"dec12-black-008",3,"SORCERY",null,"RARE",true,"STANDARD"],
[91,"ccr-black-091",2,"SORCERY",null,"RARE",true,"STANDARD"],
[92,"ccr-black-092",0,"CREATURE","4/4","RARE",false,"STANDARD"],
[93,"ccr-black-093",2,"CREATURE","1/1","RARE",false,"STANDARD"],
[117,"dec12-black-017",3,"SORCERY",null,"EPIC",true,"STANDARD"],
[124,"dec12-black-028",8,"SORCERY",null,"EPIC",true,"STANDARD"],
[153,"dec13-purple-017",30,"INSTANT",null,"LEGENDARY",true,"STANDARD"]
] as const;
describe('Black V2 remaining existing definitions',()=>{
 it.each(expected)('row %i — %s has the specified cost, type, stats, rarity and visibility',(_row,id,cost,type,stats,rarity,collectible,set)=>{
  const d=getCardDef(id);
  expect(d.cost).toBe(cost);expect(d.type).toBe(type);expect(d.rarity).toBe(rarity);
  if(stats)expect(`${d.attack}/${d.health}`).toBe(stats);
  expect(d.collectible).toBe(collectible);expect(d.cardSet??'STANDARD').toBe(set);
  expect(d.retired??false).toBe(false);
 });
 it('row 44 generates three to five distinct Standard collectible Common creatures, not token-only or campaign cards',()=>{
  const d=getCardDef('ccr-black-044');const pool=new Set(getRandomCollectibleCards().filter(c=>c.type==='CREATURE'&&c.rarity==='COMMON').map(c=>c.id));
  for(let seed=1;seed<20;seed++){
   const s=createCardPractice(d.id,seed)!;s.players.player.graveyard=[];
   resolveEffects(s,'player',d,'mix',undefined,[]);
   const ids=s.players.player.graveyard.map(c=>c.cardId);
   expect(ids.length).toBeGreaterThanOrEqual(3);expect(ids.length).toBeLessThanOrEqual(5);
   expect(new Set(ids).size).toBe(ids.length);expect(ids.every(id=>pool.has(id))).toBe(true);
  }
 });
});
