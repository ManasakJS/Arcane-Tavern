// @vitest-environment node
import { expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import type {Firestore} from 'firebase-admin/firestore';
import { settle, trade, validOrder } from '../packs';
import { packKinds, emptyInventory, type Order, type Pack } from '../../src/engine/packs';
import { getCardDef, getCollectibleCards } from '../../src/engine/cardRegistry';
import { maxCopiesPerCard } from '../../src/engine/deckRules';

function order(action:Order['action'],kind:Pack='STANDARD',count:1|10=1,version=0):Order {
  return {action,kind,count,version,id:randomUUID()};
}
const init = () => ({inventory:emptyInventory(),gold:500});
it.each([['STANDARD',1,20],['STANDARD',10,190],['RED',1,30],['GRAY',10,290]] as const)('charges %s ×%d exactly once',(k,n,price)=>{
  const o=order('buy',k,n);
  const v=settle(init(),o);
  expect(v.gold).toBe(500-price);
  expect(v.inventory.packs[k]).toBe(n);
  expect(settle(v,o)).toBe(v);
  expect(settle(v,order('buy')).issue).toBe('changed');
});
it.each(packKinds)('opens only eligible cards and guarantees a rare or higher in %s',kind=>{
  const v=settle(init(),order('buy',kind,10));
  const opened=settle(v,order('open',kind,10,1),m=>m-1);
  expect(opened.inventory.packs[kind]).toBe(0);
  const cards=opened.inventory.reveals!.map(d=>getCardDef(d.card));
  expect(cards).toHaveLength(50);
  expect(cards.every(c=>c.collectible&&!c.retired&&(kind==='STANDARD'||kind===c.color))).toBe(true);
  for(let i=4;i<50;i+=5)expect(cards[i].rarity).toBe('RARE');
  for(const [id,n] of Object.entries(opened.inventory.cards)) expect(n).toBeLessThanOrEqual(maxCopiesPerCard(getCardDef(id).rarity));
});
it('keeps balances on rejection and rejects unexpected fields',()=>{
  const v={...init(),gold:19};
  expect(settle(v,order('buy'))).toEqual({...v,issue:'funds'});
  expect(settle(v,order('open'))).toEqual({...v,issue:'stock'});
  expect(validOrder(order('buy'))).toBe(true);
  for(const o of [{gold:0},{action:'grant'},{kind:'MULTI'},{count:-1},{version:1.2}])expect(validOrder({...order('buy'),...o})).toBe(false);
});
it('forces a legendary by pack 30 and credits only exhausted tiers',()=>{
  const v=init();
  v.inventory.packs.RED=1;
  v.inventory.pity=29;
  for(const c of getCollectibleCards().filter(c=>c.color==='RED'))v.inventory.cards[c.id]=maxCopiesPerCard(c.rarity);
  const result=settle(v,order('open','RED'),m=>m-1);
  expect(result.inventory.pity).toBe(0);
  expect(result.gold).toBe(534);
  expect(result.inventory.cards).toEqual(v.inventory.cards);
});
it('saves stock, gold and cards atomically per uid and recovers the last opening',async()=>{
  const store=new Map<string,any>(['a','b'].map(uid=>['users/'+uid,{pveProgress:{clearedStages:2,gold:50},starterGoldGranted:true}]));
  const collection=(key:string)=>({doc:(id:string)=>({key:key+'/'+id,collection:(sub:string)=>collection(key+'/'+id+'/'+sub)})});
  const db={collection,runTransaction:async(fn:Function)=>{
    const writes=new Map<string,any>();
    const r=await fn({get:({key}:any)=>({exists:store.has(key),data:()=>structuredClone(store.get(key))}),
      set:({key}:any,data:any)=>writes.set(key,{...store.get(key),...structuredClone(data)})});
    for(const [k,v] of writes)store.set(k,v);
    return r;
  }} as unknown as Firestore;
  await trade(db,'a',order('buy'));
  const o=order('open','STANDARD',1,1);
  const opened=await trade(db,'a',o);
  expect(await trade(db,'a',o)).toEqual(opened);
  expect(await trade(db,'a')).toEqual(opened);
  expect(store.get('users/a').pveProgress).toEqual({gold:30,clearedStages:2});
  expect(Object.values(opened!.inventory.cards).reduce((a,b)=>a+b,0)).toBe(5);
  expect(await trade(db,'b')).toEqual({...init(),gold:50});
});
