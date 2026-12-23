import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {resolveEffects,placeMinionInSlot,resolveDeaths,cleanupEndOfTurn} from '../effects';
import {getEffectiveCreatureStats} from '../positioning';
import {dispatchAction} from '../reducer';
import type {TargetRef} from '../types';
const id=(n:number)=>'core-white-v2-'+String(n).padStart(3,'0');
const fixture=()=>{const s=createCardPractice('dec11-white-025',17)!;for(const p of Object.values(s.players)){p.board.fill(null);p.deck=[];p.hand=[];p.hero.hp=20;}return s;};
const use=(s:ReturnType<typeof fixture>, n:number,target?:TargetRef)=>{
 const def=getCardDef(id(n));return resolveEffects(s,'player',def,'white-core-test',target,[]);
};
describe('White core V2, new basic spells',()=>{
 it.each([[28,2,0],[29,0,0]] as const)('temporary blessing W%i does not permanently change printed stats', (n,atk,hp)=>{
  const s=fixture(),m=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a',0);
  use(s,n,{kind:'MINION',instanceId:m.instanceId});
  expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:2+atk,maxHealth:5+hp});
  if(n===29)expect(m.tempKeywords).toContain('FLYING');
  cleanupEndOfTurn(s,[],'player');
  expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:2,maxHealth:5});
  expect(m.tempKeywords).not.toContain('FLYING');
 });
 it.each([[30,4,'SORCERY'],[79,3,'INSTANT']] as const)('W%i permanent health buff with distinct rarity speed', (n,hp,type)=>{
  const s=fixture(),m=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a',0);
  expect(getCardDef(id(n)).type).toBe(type);
  use(s,n,{kind:'MINION',instanceId:'a'});
  expect(m.maxHealth).toBe(5+hp);expect(m.health).toBe(5+hp);
  expect(getCardDef(id(79)).name).not.toBe(getCardDef(id(30)).name);
 });
 it('W31 destroys small creatures on both boards but not Legendary or ATK 4+',()=>{
  const s=fixture();
  placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a',0);
  placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'b',0);
  const c=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'big',1);c.attack=4;
  const d=placeMinionInSlot(s,'ai',getCardDef('dec11-white-055'),'legend',1);d.attack=2;
  const destroyed=use(s,31);
  resolveDeaths(s,[],destroyed);
  expect(s.players.player.board[0]).toBeNull();expect(s.players.ai.board[0]).toBeNull();
  expect(s.players.player.board[1]?.instanceId).toBe(c.instanceId);
  expect(s.players.ai.board[1]?.instanceId).toBe(d.instanceId);
 });
 it('W35 draws exactly one card and W42 heals four hero HP',()=>{
  const s=fixture(),p=s.players.player;p.deck=[{cardId:'dec11-white-025',instanceId:'draw'}];
  use(s,35);expect(p.hand.map(c=>c.instanceId)).toEqual(['draw']);
  use(s,42);expect(p.hero.hp).toBe(24);
 });
 it.each([[39,['bleeding','poison','spore']],[40,['wet','freeze','burn']]] as const)('W%i cleanses the statuses and heals two, including hero targets', (n,statuses)=>{
  const s=fixture(),p=s.players.player,enemy=s.players.ai.hero;
  const m=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a',0);m.health=1;
  for(const k of statuses){p.hero.statuses[k]=1;m.statuses[k]=1;enemy.statuses[k]=1;}
  use(s,n,{kind:'HERO',playerId:'player'});use(s,n,{kind:'MINION',instanceId:'a'});
  for(const k of statuses){expect(p.hero.statuses[k]).toBe(0);expect(m.statuses[k]).toBe(0);expect(enemy.statuses[k]).toBe(1);}
  expect(p.hero.hp).toBe(22);expect(m.health).toBe(3);
 });
 it('W44 summons two existing sentinels; W48 heals either side and is generated-only',()=>{
  const s=fixture();use(s,44);
  expect(s.players.player.board.filter(m=>m?.cardId==='dec11-white-025')).toHaveLength(2);
  expect(getCardDef(id(48)).collectible).toBe(false);
  use(s,48,{kind:'HERO',playerId:'ai'});expect(s.players.ai.hero.hp).toBe(22);
 });
 it('registers correct target and mana requirements',()=>{
  const s=createCardPractice(id(31),17)!;
  const p=s.players.player;p.hand=[{cardId:id(31),instanceId:'cast'}];p.manaPool.WHITE=5;p.maxManaPool.WHITE=5;
  const o=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}).state;
  expect(o.players.player.manaPool.WHITE).toBe(0);
  expect(getCardDef(id(39)).targetRequirement).toBe('FRIENDLY');
  expect(getCardDef(id(40)).cost).toBe(0);
 });
});
