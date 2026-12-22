import type { CardRarity } from '../src/engine/types';
import { randomInt } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { getCollectibleCards } from '../src/engine/cardRegistry';
import { packKinds, packPrice, refund, emptyInventory, type Order, type Inventory, type PackView } from '../src/engine/packs';
import { accountProgress } from './repositories/accountProgress';
import type { PlayerProfile } from './repositories/types';

const catalog = getCollectibleCards().filter(card => !card.id.startsWith('w7-white-'));
export function validOrder(value:unknown):value is Order {
  const o = value as Order;
  return !!o && Object.keys(o).length === 5 && (o.action === 'buy' || o.action === 'open')
    && packKinds.includes(o.kind) && (o.count === 1 || o.count === 10)
    && Number.isSafeInteger(o.version) && o.version >= 0
    && typeof o.id === 'string' && /^[a-f0-9-]{36}$/i.test(o.id);
}

export function settle(view:PackView, order:Order, roll:(max:number)=>number = randomInt):PackView {
  const {kind,count,action} = order;
  const prev = view.inventory;
  if (prev.version !== order.version) {
    const last = prev.last;
    if (last && last.id === order.id && last.version === order.version && last.kind === kind &&
        last.count === count && last.action === action) return view;
    return {...view, issue:'changed'};
  }
  const stock = prev.packs[kind] ?? 0;
  const price = packPrice(kind,count);
  let gold = view.gold;
  if (action === 'buy' && gold < price) return {...view,issue:'funds'};
  if (action === 'open' && stock < count) return {...view,issue:'stock'};
  const inv:Inventory = {...prev,version:prev.version+1,last:order,
    packs:{...prev.packs,[kind]:stock+(action === 'buy'?count:-count)}};
  if (action === 'buy') return {inventory:inv,gold:gold-price};

  const pool = catalog.filter(c=>kind === 'STANDARD' || c.color === kind);
  inv.cards = {...prev.cards};
  inv.reveals = [];
  for (let i=0;i<count;i++) {
    let rare = false, legendary = false;
    for (let j=0;j<5;j++) {
      const n = roll(100);
      const tier:CardRarity = n<2 || (j===4 && !legendary && inv.pity>=29) ? 'LEGENDARY'
        : n<10 ? 'EPIC' : n<35 || (j===4 && !rare) ? 'RARE' : 'COMMON';
      rare ||= tier !== 'COMMON';
      legendary ||= tier === 'LEGENDARY';
      const choices = pool.filter(c=>(c.rarity ?? 'COMMON') === tier);
      if (!choices.length) throw new Error('Pack tier unavailable');
      const available = choices.filter(c=>(inv.cards[c.id] ?? 0)===0);
      const options = available.length ? available : choices;
      const card = options[roll(options.length)].id;
      const credit = available.length ? 0 : refund[tier];
      if (!credit) inv.cards[card] = (inv.cards[card] ?? 0)+1;
      gold += credit;
      inv.reveals.push({card,gold:credit});
    }
    inv.pity = legendary ? 0 : inv.pity+1;
  }
  if (!Number.isSafeInteger(gold)) throw new Error('Invalid balance');
  return {inventory:inv,gold};
}

// The inventory version serializes orders across devices and prevents replay of old requests.
export async function trade(db:Firestore, uid:string, order?:Order) {
  const profile = db.collection('users').doc(uid);
  const bag = profile.collection('collection').doc('packs');
  return db.runTransaction(async tx=>{
    const [user,stored] = await Promise.all([tx.get(profile),tx.get(bag)]);
    if (!user.exists) return null;
    const {pveProgress} = accountProgress(user.data() as PlayerProfile);
    const inventory = stored.exists ? stored.data() as Inventory : emptyInventory();
    const view = {gold:pveProgress.gold,inventory};
    if (!order) return view;
    const result = settle(view,order);
    if (result.inventory !== inventory) {
      const now = Date.now();
      if (order.action === 'open') {
        const {version, reveals} = result.inventory;
        if (reveals?.length !== order.count * 5) throw new Error('Incomplete pack results');
        const history = profile.collection('packHistory').doc(version + '-' + order.id);
        tx.set(history, {
          openedAt: now, orderId: order.id, version, kind: order.kind, count: order.count,
          goldBefore: view.gold, goldAfter: result.gold, refundedGold: result.gold - view.gold,
          reveals,
        });
      }
      tx.set(bag,result.inventory);
      tx.set(profile,{starterGoldGranted:true,pveProgress:{...pveProgress,gold:result.gold},updatedAt:now},{merge:true});
    }
    return result;
  });
}
