import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {canActivateAbility} from '../validation';
describe('Black V2 Necropolis independent abilities',()=>{
 it('taps for 4 corpses then can Corpsecraft 8 on same tapped Field; second use in turn is forbidden',()=>{
  const s=createCardPractice('ccr-black-042',21)!;
  const p=s.players.player;p.board.fill(null);p.resources.BLACK=4;p.graveyard=Array.from({length:4},(_,i)=>({cardId:'ccr-black-042',instanceId:'grave'+i}));
  p.field={cardId:'black-v2-079',instanceId:'field',ownerId:'player',biome:'STONE',tapped:false,activatedUsedThisTurn:false};
  const def=getCardDef(p.field.cardId),small=def.activatedAbility!,big=def.secondaryActivatedAbility!;
  const act=(state:typeof s,abilityId:string)=>dispatchAction(state,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'field',abilityId}).state;
  let q=act(s,small.id);expect(q.players.player.field?.tapped).toBe(true);expect(q.players.player.resources.BLACK).toBe(0);expect(q.players.player.board.filter(m=>m?.cardId==='dec12-black-002')).toHaveLength(1);
  expect(canActivateAbility(q,'player','FIELD','field',big.id).valid).toBe(true);
  q=act(q,big.id);q=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['grave0','grave1','grave2','grave3']}).state;
  expect(q.players.player.board.some(m=>m?.cardId==='ccr-black-018')).toBe(true);expect(q.players.player.field?.tapped).toBe(true);
  expect(canActivateAbility(q,'player','FIELD','field',big.id).valid).toBe(false);
 });
});
