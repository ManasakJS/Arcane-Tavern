import {describe,expect,it} from 'vitest';
import {canAttackCreature,canBlockAttacker,cleanupEndOfTurn,createMatch,dispatchAction,getCardDef,getEffectiveCreatureStats,placeMinionInSlot} from '@/engine';
import type {GameAction,PlayerId} from '@/engine';
const ref=(instanceId:string)=>({kind:'MINION',instanceId} as const);
function setup(cardId:string){
 const {state:s}=createMatch({playerDeckId:'yellow_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:42});
 s.phase='PLAYING';s.activePlayer='player';s.turnStep='MAIN_1';s.players.player.manaPool.YELLOW=30;
 s.players.player.hand=[{cardId,instanceId:'spell'}];return s;
}
type State=ReturnType<typeof setup>;
const creature=(s:State,owner:PlayerId,id:string,slot=0,def='glo-yel-016')=>placeMinionInSlot(s,owner,getCardDef(def),id,slot);
const play=(s:State,opts:Partial<Extract<GameAction,{type:'PLAY_CARD'}>>={})=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell',...opts}).state;
const activate=(s:State,instanceId:string,abilityId:string,sourceKind:'MINION'|'FIELD'='MINION')=>dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',instanceId,abilityId,sourceKind}).state;
describe('GLOJO Yellow confirmations',()=>{
 it('buffs the adjacent blocker instead of the spearguard',()=>{
  let s=setup('glo-ctl-yel-01');
  const guard=creature(s,'player','guard',0), ally=creature(s,'player','ally',1,'glo-yel-001');
  const foe=creature(s,'ai','foe');foe.attack=0;
  s.activePlayer='ai';s.turnStep='DECLARE_BLOCKERS';
  s.combat={attackingPlayer:'ai',defendingPlayer:'player',priorityPlayer:'player',attackers:['foe'],blockers:{foe:['ally']},tricksPassedBy:[],blockedSnapshot:{}};
  const confirmed=dispatchAction(s,{type:'CONFIRM_BLOCKERS',playerId:'player'});
  expect(confirmed.events).toContainEqual(expect.objectContaining({type:'MINION_BUFFED',targetInstanceId:'ally',healthDelta:1}));
  s=confirmed.state;
  expect(s.players.player.board[0]?.maxHealth).toBe(guard.maxHealth);
  expect(s.players.player.board[1]?.maxHealth).toBe(ally.maxHealth+1);
 });
 it('grants permanent HP at center and only gives the improved formation bonus to adjacent Walls',()=>{
  const s=setup('glo-ctl-yel-06');
  const a=creature(s,'player','a',3,'ex-neutral-025'),b=creature(s,'player','b',2,'ex-neutral-025');
  const c=creature(s,'player','c',5,'ex-neutral-025');creature(s,'player','not-wall',6);
  const buffed=play(s,{target:ref('a')});
  expect(buffed.players.player.board[3]?.maxHealth).toBe(a.maxHealth+6);
  buffed.players.player.hand=[{cardId:'glo-ctl-yel-05',instanceId:'spell'}];
  const formation=play(buffed); cleanupEndOfTurn(formation,[],'player');
  expect(formation.players.player.board[3]?.maxHealth).toBe(a.maxHealth+10);
  expect(formation.players.player.board[2]?.maxHealth).toBe(b.maxHealth+4);
  expect(formation.players.player.board[5]?.maxHealth).toBe(c.maxHealth+3);
 });
 it('uses one shield mode selected by target',()=>{
  const s=setup('glo-ctl-yel-01'),wall=creature(s,'player','wall',3,'ex-neutral-025');
  creature(s,'player','non-wall',4);
  const max=wall.maxHealth, armor=s.players.player.hero.armor;
  expect(()=>play(s,{target:ref('non-wall')})).toThrow();
  expect(play(s,{target:{kind:'HERO',playerId:'player'}}).players.player.hero.armor).toBe(armor+5);
  const target=play(s,{target:ref('wall')}).players.player;
  expect(target.hero.armor).toBe(armor);expect(target.board[3]?.maxHealth).toBe(max+5);
 });
 it('keeps Golden Citadel entry buff and charges scraps on activation',()=>{
  const s=setup('golden_citadel_field'), ally=creature(s,'player','ally');
  const out=play(s), armor=out.players.player.hero.armor;
  expect(out.players.player.board[0]).toMatchObject({attack:ally.attack+1,maxHealth:ally.maxHealth+2});
  expect(()=>activate(out,'spell','citadel_ward','FIELD')).toThrow();
  out.players.player.resources.YELLOW=4;
  const used=activate(out,'spell','citadel_ward','FIELD');
  expect(used.players.player.hero.armor).toBe(armor+6);
  expect(used.players.player.resources.YELLOW).toBe(0);
 });
 it('blocks both combat actions after the prohibition Sorcery',()=>{
  const s=setup('glo-pdf-yel-prohibition');creature(s,'player','ally');creature(s,'ai','foe').summoningSickness=false;
  const out=play(s,{target:ref('foe')});
  expect(canBlockAttacker(out.players.ai.board[0]!,out.players.player.board[0]!,out)).toBe(false);
  out.activePlayer='ai';out.turnNumber++;
  expect(canAttackCreature(out,'ai','foe').valid).toBe(false);
  out.turnNumber++;
  expect(canAttackCreature(out,'ai','foe').valid).toBe(true);
 });
 it('weakens all enemies at ATK 5 or higher only for this turn',()=>{
  const s=setup('glo-ctl-yel-13');
  creature(s,'ai','high-1',0).attack=5;creature(s,'ai','high-2',1).attack=7;
  creature(s,'ai','low',2).attack=4;creature(s,'player','ally').attack=7;
  const o=play(s);
  const atks=()=>o.players.ai.board.slice(0,3).map(m=>getEffectiveCreatureStats(o,m!).attack);
  expect(atks()).toEqual([2,3,4]);
  expect(getEffectiveCreatureStats(o,o.players.player.board[0]!).attack).toBe(7);
  cleanupEndOfTurn(o,[],'player');o.turnNumber++;
  expect(atks()).toEqual([5,7,4]);
 });
 it('discounts only cards already in hand before returning chosen Yellow creatures',()=>{
  const s=setup('glo-clr-yel-02');creature(s,'player','a',0);creature(s,'player','b',6);
  s.players.player.hand.push({cardId:'glo-pdf-yel-barrage',instanceId:'old'});
  const o=play(s,{targets:[ref('a'),ref('b')]});
  expect(o.players.player.hand.find(c=>c.instanceId==='old')?.coloredManaDiscount).toEqual({YELLOW:4});
  expect(o.players.player.hand.filter(c=>['a','b'].includes(c.instanceId)).every(c=>!c.coloredManaDiscount)).toBe(true);
 });
 it('fires only at an enemy on the ground and costs four scraps',()=>{
  const s=setup('glo-ctl-yel-01');
  const gun=creature(s,'player','gun',0,'glo-pdf-yel-catapult-crew');gun.summoningSickness=false;
  const ally=creature(s,'player','ally',1);const ground=creature(s,'ai','ground');const flying=creature(s,'ai','flying',1);
  flying.keywords=['FLYING'];ground.health=10;ground.maxHealth=10;
  expect(()=>activate(s,'gun','catapult_volley')).toThrow();
  s.players.player.resources.YELLOW=4;
  const o=activate(s,'gun','catapult_volley');
  expect(o.players.player.resources.YELLOW).toBe(0);
  expect(o.players.player.board[1]?.health).toBe(ally.health);
  expect(o.players.ai.board[0]?.health).toBe(5);expect(o.players.ai.board[1]?.health).toBe(flying.health);
 });
 it('destroys all allied Walls but counts only tapped Walls for splash against non-Flying enemies',()=>{
  const s=setup('glo-pdf-yel-shield-charge');
  creature(s,'player','wall1',0,'ex-neutral-025').tapped=true;creature(s,'player','wall2',1,'ex-neutral-025').statuses.freeze=1;
  creature(s,'player','ally',2);
  const ground=creature(s,'ai','ground'), fly=creature(s,'ai','flying',1);fly.keywords=['FLYING'];
  const o=play(s);
  expect(o.players.player.board.slice(0,3).map(m=>m?.instanceId)).toEqual([undefined,undefined,'ally']);
  expect(o.players.ai.board[0]?.health).toBe(ground.health-2);expect(o.players.ai.board[1]?.health).toBe(fly.health);
 });
 it('gives only base armor without scraps and only tutors after paying 4',()=>{
  const s=setup('glo-pdf-yel-war-prep');s.players.player.deck=[{instanceId:'find',cardId:'glo-pdf-yel-barrage'}];
  const start=s.players.player.hero.armor;
  const low=play(s);expect(low.players.player.hero.armor).toBe(start+2);expect(low.players.player.hand).toHaveLength(0);
  s.players.player.resources.YELLOW=4;
  const full=play(s);expect(full.players.player.hero.armor).toBe(start+8);
  expect(full.players.player.hand[0]?.instanceId).toBe('find');
 });
});
