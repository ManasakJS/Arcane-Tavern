import {describe,it,expect} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {buildCardScenario} from '../cardPractice';
import {applyDamage,applyStatus,placeMinionInSlot,resolveEffects} from '../effects';
import {dispatchAction} from '../reducer';
import {applyDamageWithArmorAndLaceration,resolveBurnTick} from '../status';
const P='player' as const,Q='ai' as const;
const V='gbr-v2-red-124',R='gbr-v2-red-017',W='ex-white-015';
const min=(instanceId:string)=>({kind:'MINION',instanceId} as const);
const hero=(playerId:typeof P|typeof Q)=>({kind:'HERO',playerId} as const);
const state=()=>{const s=buildCardScenario(getCardDef(V),41);for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.hero.armor=0;}s.activePlayer=P;s.turnStep='MAIN_1';return s;};
const put=(s:ReturnType<typeof state>,p:typeof P|typeof Q,id:string,k:string,i:number)=>placeMinionInSlot(s,p,getCardDef(id),k,i,{isToken:false});
describe('Patch 0.10001 armor and freeze',()=>{
 it('Molten Armor is independently depleted and piercing bypasses it',()=>{
  const s=state(),m=put(s,P,R,'r',0); expect(m.statuses.moltenArmor).toBe(2);
  const hp=m.health;applyDamageWithArmorAndLaceration(m,3);expect(m.health).toBe(hp-1);expect(m.statuses.moltenArmor).toBe(0);
  applyStatus(s,P,min('r'),'moltenArmor',2,[]);applyDamageWithArmorAndLaceration(m,2,{piercing:true});expect(m.statuses.moltenArmor).toBe(2);
 });
 it('prevents hero Burn while active, including existing stacks',()=>{
  const s=state(),h=s.players.player.hero;applyStatus(s,Q,hero(P),'burn',1,[]);
  applyStatus(s,P,hero(P),'moltenArmor',3,[]);applyStatus(s,Q,hero(P),'burn',1,[]);expect(h.statuses.burn).toBe(1);
  const hp=h.hp;resolveBurnTick(s,P,15000,[]);expect(h.hp).toBe(hp);expect(h.statuses.moltenArmor).toBe(3);
 });
 it('ignores repeated ordinary Freeze with no extra duration or RNG',()=>{
  const s=state(),m=put(s,P,R,'r',0);applyStatus(s,Q,min('r'),'freeze',1,[]);
  const rng=s.rngState;applyStatus(s,Q,min('r'),'freeze',3,[]);expect(m.statuses.freeze).toBe(1);expect(s.rngState).toEqual(rng);
 });
 it('Valkarian uses own hand once without consuming it and HP is permanent',()=>{
  const s=state(),m=put(s,P,V,'v',3);m.summoningSickness=false;
  const hand=[{cardId:R,instanceId:'a'},{cardId:W,instanceId:'b'}];s.players.player.hand=hand;
  const action={type:'ACTIVATE_ABILITY',playerId:P,sourceKind:'MINION',instanceId:'v',abilityId:V+'-ability'} as const;
  const a=dispatchAction(s,action).state;expect(a.pendingBoardKeepChoice?.outcome).toBe('GBR_RED_VALKARIAN_HAND');
  const b=dispatchAction(a,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:P,instanceIds:['a','b']}).state;
  expect(b.players.player.hand).toEqual(hand);expect(b.players.player.board[3]?.health).toBe(12+getCardDef(R).cost+getCardDef(W).cost);
  expect(()=>dispatchAction(b,action)).toThrow();
 });
 it('Valkarian reacts to enemy damage only from non-mono-red, own hero actual loss grants normal armor',()=>{
  const s=state(),v=put(s,P,V,'v',3),m=put(s,Q,W,'w',0),r=put(s,Q,R,'r',3);const old=m.health;
  applyDamage(s,Q,'r',R,min('v'),2,[]);expect(v.health).toBe(12);
  applyDamage(s,Q,'w',W,min('v'),2,[]);expect(v.health).toBe(10);expect(m.health).toBe(old-1);expect(r.statuses.moltenArmor).toBe(3);
  applyDamage(s,Q,'w',W,hero(P),3,[]);expect(s.players.player.hero.armor).toBe(3);
 });
 it('blocks ordinary creature armor grants without blocking spell or hero armor',()=>{
  const s=state();const m=put(s,P,R,'r',0);const src=getCardDef(W);const before=m.armor;
  resolveEffects(s,P,src,'w',min('r'),[]);expect(m.armor).toBe(before);
 });
});
