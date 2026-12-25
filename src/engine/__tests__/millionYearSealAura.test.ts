import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot} from '../effects';
import {dispatchAction} from '../reducer';
import {getEffectiveCreatureStats as stats} from '../positioning';
import {HYDRA_QUEEN_DAY,hasHydraQueenAura} from '../greenHydraQueen';
import {MIDAS_QUEEN_ID,getActiveCombatWear,isQueenDamageReduced} from '../midasQueen';
import {chooseMyr} from '../millionYearCampaign';
import type {GameState, MinionInstance} from '../types';

const fixture=()=>{const s=createCardPractice('million-year-011',27)!;s.players.player.board.fill(null);s.players.ai.board.fill(null);return s;};
const place=(s:GameState,id:string,slot:number)=>placeMinionInSlot(s,'ai',getCardDef(id),'fixture-'+slot,slot);
const seal=(s:GameState,m:MinionInstance)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId,target:{kind:'MINION',instanceId:m.instanceId}}).state;
const release=(s:GameState,m:MinionInstance)=>{m.myrSeal={hp:1,attempts:2};s.players.ai.manaPool.GREEN=9;chooseMyr(s,{owner:'ai',cardId:'million-year-011',source:m.instanceId,kind:'seal',options:['pay/mana/6/GREEN']},'pay/mana/6/GREEN',[]);};
describe('Amber prison source suppression',()=>{
 it('actual cast disables adjacent aura, release restores it while another source keeps buffing the sealed target',()=>{
   const s=fixture(),m=place(s,'banner_captain',2),ally=place(s,'million-year-034',3);place(s,'banner_captain',1);
   const before=stats(s,ally), beforeOwn=stats(s,m);
   const r=seal(s,m),sealed=r.players.ai.board[2]!,nextAlly=r.players.ai.board[3]!;
   expect(sealed.myrSeal).toBeDefined();
   expect(stats(r,nextAlly).attack).toBe(before.attack-1);
   expect(stats(r,nextAlly).maxHealth).toBe(before.maxHealth-1);
   expect(stats(r,sealed).maxHealth).toBe(beforeOwn.maxHealth);
   release(r,sealed);expect(sealed.myrSeal).toBeUndefined();
   expect(stats(r,nextAlly)).toEqual(before);
 });
 it('actual cast disables Hydra Queen special resource aura until prison releases',()=>{
   const s=fixture(),q=place(s,HYDRA_QUEEN_DAY,3);
   expect(hasHydraQueenAura(s,'ai')).toBe(true);
   const r=seal(s,q),sealed=r.players.ai.board[3]!;
   expect(hasHydraQueenAura(r,'ai')).toBe(false);
   release(r,sealed);expect(hasHydraQueenAura(r,'ai')).toBe(true);
 });
 it('Midas Queen cannot suppress allied Combat Wear or reduce damage while sealed',()=>{
   const s=fixture(),q=place(s,MIDAS_QUEEN_ID,2),ally=place(s,'million-year-034',3);
   ally.combatWear={attackDelta:-1,healthDelta:0};
   expect(getActiveCombatWear(s,ally)).toBeUndefined();
   const r=seal(s,q),sealed=r.players.ai.board[2]!;
   expect(sealed.myrSeal).toBeDefined();expect(isQueenDamageReduced(sealed)).toBe(false);
   expect(getActiveCombatWear(r,r.players.ai.board[3]!)).toBeDefined();
 });
});
