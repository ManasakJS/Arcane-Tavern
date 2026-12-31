import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot,buffCreature,resolveEffects} from '../effects';
import {getEffectiveCreatureStats} from '../positioning';
const fresh=()=>{const s=createCardPractice('ccr-green-074',12)!;s.players.player.board.fill(null);s.players.ai.board.fill(null);return s;};
describe('Patch 0.10005 eggs and Necropolis',()=>{
 it('raptor only accelerates from ATK, retaining HP bonus',()=>{
  const s=fresh(),id='million-year-token-raptor-egg';const m=placeMinionInSlot(s,'player',getCardDef(id),'egg',0);expect(m.millionYearRaptorEggTurns).toBe(2);buffCreature(s,m,0,5,false,undefined,[]);expect(m.millionYearRaptorEggTurns).toBe(2);const hp=m.maxHealth;buffCreature(s,m,1,1,false,undefined,[]);expect(m.millionYearRaptorEggTurns).toBe(1);expect(m.attack).toBe(0);expect(m.maxHealth).toBe(hp+1);buffCreature(s,m,1,0,false,undefined,[]);expect(m.cardId).not.toBe(id);
 });
 it('dinosaur egg counts accumulated positive ATK in pairs only',()=>{
  const s=fresh(),id='million-year-token-dino-egg';const m=placeMinionInSlot(s,'player',getCardDef(id),'egg',0);m.myrEgg={initialTurns:10,remainingTurns:10};buffCreature(s,m,0,5,false,undefined,[]);expect(m.myrEgg.remainingTurns).toBe(10);buffCreature(s,m,1,1,false,undefined,[]);expect(m.myrEgg.remainingTurns).toBe(10);buffCreature(s,m,1,0,false,undefined,[]);expect(m.myrEgg.remainingTurns).toBe(9);buffCreature(s,m,2,1,false,undefined,[]);expect(m.myrEgg.remainingTurns).toBe(8);
 });
 it('Hydra hatch retains excess ATK',()=>{
  const s=fresh(),m=placeMinionInSlot(s,'player',getCardDef('dec11-grn-hydra-egg'),'hydra',0);buffCreature(s,m,5,0,false,undefined,[]);expect(m.cardId).not.toBe('dec11-grn-hydra-egg');expect(m.attack).toBe(5);expect(m.health).toBe(1);
 });
 it('Epic Necropolis aura applies to both sides and caps at +1/+4',()=>{
  const s=fresh(),p=s.players.player;const m=placeMinionInSlot(s,'ai',getCardDef('dec12-black-002'),'skeleton',0);const before=getEffectiveCreatureStats(s,m);p.field={cardId:'black-v2-125',instanceId:'city',ownerId:'player',biome:'STONE',tapped:false,activatedUsedThisTurn:false,necropolisDeaths:36};const after=getEffectiveCreatureStats(s,m);expect(after.attack-before.attack).toBe(1);expect(after.health-before.health).toBe(4);
 });
 it('Rare Necropolis converts failed skeleton summons to permanent buffs',()=>{
  const s=fresh(),p=s.players.player;p.field={cardId:'black-v2-079',instanceId:'city',ownerId:'player',biome:'STONE',tapped:false,activatedUsedThisTurn:false};for(let i=0;i<7;i++)placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'m'+i,i);const total=()=>p.board.reduce((n,m)=>n+(m?.attack??0)+(m?.maxHealth??0),0);const before=total();resolveEffects(s,'player',getCardDef('black-v2-079'),'city',undefined,[],0,[{type:'SUMMON_TOKEN',tokenCardId:'dec12-black-002',count:2}]);expect(total()-before).toBe(2);
 });
});
