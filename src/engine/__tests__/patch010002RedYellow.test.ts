import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot,resolveEffects} from '../effects';
import {gbrRedOverheat} from '../redGbr';
const blank=()=>{const s=createCardPractice('gbr-v2-red-034',53)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.field=null;}return s;};
describe('Patch 0.10002 Red and Yellow',()=>{
 it.each([[19,2],[61,6],[57,4],[60,5],[58,6],[56,1],[92,4],[96,8],[91,4],[98,1]])('red %s costs %s',(n,cost)=>{
  expect(getCardDef('gbr-v2-red-'+String(n).padStart(3,'0')).cost).toBe(cost);
 });
 it('magus stays 4/3 and Warhammer buffs only friendly hand',()=>{
  const s=blank(),mage=getCardDef('gbr-v2-red-092'),hammer=getCardDef('gbr-v2-red-060');
  expect([mage.attack,mage.health]).toEqual([4,3]);
  expect(hammer.emberMoltenArmor).toBe(3);
  s.players.player.hand=[{cardId:mage.id,instanceId:'friendly'}];
  s.players.ai.hand=[{cardId:mage.id,instanceId:'enemy'}];
  resolveEffects(s,'player',hammer,'dead',undefined,[],0,hammer.finalTrigger);
  expect(s.players.player.hand[0].handAttackBonus).toBe(5);
  expect(s.players.ai.hand[0].handAttackBonus).toBeUndefined();
 });
 it('Overheat Warchief gains permanent two HP and armor spell total six HP',()=>{
  const s=blank(),w=getCardDef('gbr-v2-red-052'),armor=getCardDef('gbr-v2-red-098');
  const m=placeMinionInSlot(s,'player',w,'w',0);
  const hp=s.players.player.hero.hp;
  resolveEffects(s,'player',w,m.instanceId,undefined,[]);
  gbrRedOverheat(s,'player',w,m.instanceId,undefined,[]);
  expect(m.maxHealth).toBe(3);
  const ref={kind:'MINION' as const,instanceId:m.instanceId};
  resolveEffects(s,'player',armor,'armor',ref,[]);
  gbrRedOverheat(s,'player',armor,'armor',ref,[]);
  expect(m.maxHealth).toBe(9);
  expect(s.players.player.hero.hp).toBe(hp);
 });
 it('barrage hits only selected creature, volley hits all enemies scaling with own Reach',()=>{
  const s=blank(),d=getCardDef('gbr-v2-red-126'),barrage=getCardDef('glo-pdf-yel-barrage'),volley=getCardDef('dec13-midas-045');
  expect(barrage.manaCost).toEqual({colored:{YELLOW:8},generic:0});
  expect(barrage.targetRequirement).toBe('ENEMY_MINION');expect(volley.targetRequirement).toBe('NONE');
  const a=placeMinionInSlot(s,'player',d,'ally',0);a.keywords.push('REACH');
  const x=placeMinionInSlot(s,'ai',d,'x',0),y=placeMinionInSlot(s,'ai',d,'y',1);
  x.keywords.push('REACH');for(const m of [a,x,y]) m.health=m.maxHealth=30;
  resolveEffects(s,'player',barrage,'spell',{kind:'MINION',instanceId:x.instanceId},[]);
  expect([a.health,x.health,y.health]).toEqual([30,22,30]);
  resolveEffects(s,'player',volley,'volley',undefined,[]);
  expect([a.health,x.health,y.health]).toEqual([30,19,27]);
 });
});
