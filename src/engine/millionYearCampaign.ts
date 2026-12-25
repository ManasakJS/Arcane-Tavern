import type { CardDefinition as Def, CardInstance as Card, GameState as State, MinionInstance as Unit, PlayerId as Side, TargetRef as Target, Keyword, ManaColor, CardRarity } from './types';
import type { GameEvent } from './events';
import { getCardDef, findCardDef } from './cardRegistry';
import { getBoardMinions, getEffectiveCreatureStats as stats, chooseTitanLockSlot, isBoardSlotOpen } from './positioning';
import { nextInt, shuffleWithRng } from './rng';
import { createDinosaurEgg, advanceDinosaurEgg, rollEggRarity, digEggChance, type DinosaurEgg } from './millionYearEggRules';
import { allocInstanceId, allocEventId, placeMinionInSlot, findMinionOnBoard, chooseFreeBoardSlot, drawCards, spendPlayerMana, spendSupplementalResource, addCardToGraveyard, buffCreature, applyDamage, applyStatus, setCreatureTapped, resolveDeaths, resolveEffects, phaseCreature, exileCreature, checkHeroDeath,checkClockExpiration,applySearingCenter,grantFirstFlankEntry } from './effects';
import { applyOnDamageStatuses } from './combat';
import { spendGrayCardTime } from './grayCore';
import { recordPermanentExile } from './grayTimeline';
import { getOpponentId, hasKeyword } from './validation';
import cfg from '../data/million-year-egg-rules.json';
type Events = GameEvent[];
function myrVisual(s:State,p:Side,e:Events|undefined,cardId:string,mode:Extract<GameEvent,{type:'MILLION_YEAR_RESOLVED'}>['mode'],details:Omit<Extract<GameEvent,{type:'MILLION_YEAR_RESOLVED'}>,'id'|'type'|'playerId'|'cardId'|'mode'>={}){e?.push({id:allocEventId(s),type:'MILLION_YEAR_RESOLVED',playerId:p,cardId,mode,...details});}
export type Job = {
    kind: 'dig' | 'eggs' | 'pack' | 'tracks' | 'jaw' | 'power' | 'hunt' | 'tail' | 'slam';
    left: number;
    target?: string;
    party?: string[];
    slots?: number[];
    side?: Side;
};
export type MyrChoice = {
    kind: string;
    target?: string;
    options: string[];
    first?: number;
    party?: string[];
};
export const id = (n: number) => 'million-year-' + String(n).padStart(3, '0');
const tok = (s: string) => 'million-year-token-' + s;
export const eggId = tok('dino-egg'), raptorEgg = tok('raptor-egg');
const special = ['mosasaurus', 'baryonyx', 'megaraptor', 'amargasaurus'].map(tok);
const sides: Side[] = ['player', 'ai'];
const list = (s: State, p: Side) => getBoardMinions(s.players[p]).filter(m => m.health > 0 && !m.diveState);
const both = (s: State) => sides.flatMap(p => list(s, p));
const unit = (s: State, key?: string) => key ? findMinionOnBoard(s, key)?.minion : undefined;
const ref = (m: Unit): Target => ({ kind: 'MINION', instanceId: m.instanceId });
const dino = (c: Card | Unit) => findCardDef(c.cardId)?.tribe === 'DINOSAUR';
const raptor = (m: Unit) => dino(m) && /แร[ป็พ]+เตอร์/.test(getCardDef(m.cardId).name) && m.cardId !== raptorEgg;
function roll(s: State, n: number) { const r = nextInt(s.rngState, n); s.rngState = r.nextState; return r.value; }
function random<T>(s: State, values: readonly T[]) { if (!values.length)
    throw Error('ไม่มีเป้าหมายให้สุ่ม'); return values[roll(s, values.length)]!; }
function sample<T>(s: State, values: readonly T[], count: number) { const a = [...values], result: T[] = []; while (a.length && result.length < count)
    result.push(a.splice(roll(s, a.length), 1)[0]); return result; }
function make(s: State, cardId: string): Card { return { cardId, instanceId: allocInstanceId(s), ...(!getCardDef(cardId).collectible && { createdToken: true }) }; }
function mix(s: State, p: Side, cards: Card[]) { if (!cards.length)
    return; const side = s.players[p]; const r = shuffleWithRng([...side.deck, ...cards], s.rngState); side.deck = r.items; s.rngState = r.nextState; side.hiddenZoneEpoch = (side.hiddenZoneEpoch ?? 0) + 1; }
function give(s: State, p: Side, c: Card) { s.players[p].hand.push(c); }
function job(s: State, p: Side, j: Job) { s.players[p].myrJobs = [...(s.players[p].myrJobs ?? []), j]; }
function removeGrave(s: State, p: Side, c: Card, e: Events, exile = true) {
    const q = s.players[p];
    q.graveyard = q.graveyard.filter(x => x.instanceId !== c.instanceId);
    if (exile)
        recordPermanentExile(s, p, c, false);
    e.push({ type: 'GRAVEYARD_UPDATED', id: allocEventId(s), playerId: p, count: q.graveyard.length, removedCardIds: [c.cardId] });
}
function spawn(s: State, p: Side, cardId: string, e: Events, slot = chooseFreeBoardSlot(s.players[p]), eggWeights?:DinosaurEgg['fixedWeights']) {
    if (slot === undefined || s.players[p].board[slot] || !isBoardSlotOpen(s.players[p], slot))
        return;
    return placeMinionInSlot(s, p, getCardDef(cardId), allocInstanceId(s), slot, { isToken: true, ...(cardId===eggId&&{myrEgg:rollNewMyrEgg(s,undefined,eggWeights)}) }, e);
}
function buff(s: State, m: Unit, a: number, h: number, e: Events, keywords: Keyword[] = [], temp = false) { buffCreature(s, m, a, h, temp, keywords, e); }
function boost(c: Card) { c.handAttackBonus = (c.handAttackBonus ?? 0) + 1; c.handHealthBonus = (c.handHealthBonus ?? 0) + 1; }
function evolve(s: State, m: Unit, intoCardId: string, e: Events) {
    resolveEffects(s, m.ownerId, getCardDef(m.cardId), m.instanceId, undefined, e, 0, [{ type: 'EVOLVE_CREATURE', intoCardId }]);
}
export function rollNewMyrEgg(s:State,dig?:CardRarity,weights?:DinosaurEgg['fixedWeights']):DinosaurEgg {
    const result=createDinosaurEgg(s.rngState,dig,weights);
    s.rngState=result.nextState;
    return result.egg;
}
function egg(s: State, dig?: CardRarity, weights?: DinosaurEgg['fixedWeights']): Card {
    return {...make(s,eggId),myrEgg:rollNewMyrEgg(s,dig,weights)};
}
function addEggs(s: State, p: Side, n: number) { mix(s, p, Array.from({ length: n }, () => egg(s))); }
function inPlay(s: State, p: Side) { const side = s.players[p]; return [...side.hand, ...side.deck, ...getBoardMinions(side)].filter(x => x.cardId === eggId); }
export function advanceEggs(s: State, p: Side, e: Events, n = 1, limit?: number) {
    const candidates = inPlay(s, p);
    const selected = limit === undefined ? candidates : sample(s,candidates,limit);
    for (const c of selected) {
        const clock = c.myrEgg ?? rollNewMyrEgg(s);
        c.myrEgg = advanceDinosaurEgg(clock, n);
        if (c.myrEgg.remainingTurns)
            continue;
        if (!c.myrHatch) {
            const r = rollEggRarity(c.myrEgg, s.rngState);
            s.rngState = r.nextState;
            c.myrHatch = random(s, cfg.pools[r.rarity]);
        }
        const result = c.myrHatch;
        if ('slotIndex' in c) {
            if (result === id(8)) {
                const open = chooseTitanLockSlot(s.players[p], c.slotIndex);
                if (open === undefined)
                    continue;
                // Reserve only after the actual transformation succeeds.
                evolve(s,c,result,e);
                if(c.cardId!==result)continue;
                c.titanLockedSlot=open;
            }else{
                evolve(s,c,result,e);
                if(c.cardId!==result)continue;
            }
        }
        else {
            c.cardId = result;
            if (getCardDef(result).collectible)
                delete c.createdToken;
            else
                c.createdToken = true;
            delete c.coloredManaDiscount;
            delete c.fixedManaPip;
        }
        delete c.myrEgg;
        delete c.myrHatch;
    }
    return selected.length;
}
export function myrEnd(s: State, p: Side, e: Events) {
    if (!sides.some(side => inPlay(s, side).length)) return;
    advanceEggs(s, p, e);
    advanceEggs(s, getOpponentId(p), e);
    resolveDeaths(s, e);
}
function dig(s: State, p: Side, j: Job, e: Events) {
    const g = s.players[p].graveyard, source = g.find(c => c.instanceId === j.target);
    if (!source) {
        ask(s, p, id(16), j.target ?? '', 'digStop', ['stopped']);
        return;
    }
    const pool = g.filter(x => x !== source);
    if (pool.length) {
        const c = random(s, pool), level = getCardDef(c.cardId).rarity ?? 'COMMON';
        removeGrave(s, p, c, e);
        if (digEggChance(level, roll(s, 100)))
            mix(s, p, [egg(s, level)]);
        if (j.left > 1) {
            job(s, p, { ...j, left: j.left - 1 });
            return;
        }
    }
    removeGrave(s, p, source, e, false);
    mix(s, p, [source]);
}
function discounted(s: State, cardId: string) {
    const c = make(s, cardId), colors = getCardDef(cardId).colors;
    c.coloredManaDiscount = { [random(s, colors)]: 1 };
    return c;
}
function deliver(s: State, p: Side, j: Job, e: Events) {
    const foe = s.players[getOpponentId(p)], m = unit(s, j.target);
    if (j.kind === 'dig') {
        dig(s, p, j, e);
        return;
    }
    if (j.left > 1) {
        job(s, p, { ...j, left: j.left - 1 });
        return;
    }
    switch (j.kind) {
        case 'eggs':
            addEggs(s, p, 2);
            break;
        case 'pack':
            spawn(s, p, id(17), e, 3);
            break;
        case 'tracks':
            for (const number of [41, 44])
                give(s, p, discounted(s, id(number)));
            break;
        case 'jaw':
            if (m)
                buff(s, m, 12, 0, e);
            break;
        case 'power':
            if (m)
                buff(s, m, 1, 1, e);
            break;
        case 'hunt':
            if (m)
                hunt(s, j.party ?? [], m, true, e);
            break;
        case 'tail': {
            const victim = s.players[j.side!].board[j.slots![0]];
            if (victim)
                applyDamage(s, p, undefined, id(38), ref(victim), 3, e);
            break;
        }
        case 'slam':
            for (const slot of j.slots!) {
                const other = foe.board[slot];
                if (other) {
                    setCreatureTapped(s, other.ownerId, other, true, e);
                    if (other.tapped)
                        other.skipUntapOwnerTurns = Math.max(1, other.skipUntapOwnerTurns ?? 0);
                }
                else
                    foe.slotLockedThroughTurn = { ...foe.slotLockedThroughTurn, [slot]: Math.max(foe.slotLockedThroughTurn?.[slot] ?? 0, s.turnNumber + 3) };
            }
            break;
    }
}
export function myrStart(s: State, p: Side, e: Events) {
    const side = s.players[p], pending = side.myrJobs ?? [];
    if (side.myrJobs)
        delete side.myrJobs;
    for (const k of sides)
        if (s.players[k].field?.cardId === id(3))
            renewDiscount(s, k);
    for (const m of list(s, p)) {
        if (m.myrRest) {
            delete m.myrRest;
            m.myrStrike = true;
        }
        if (m.myrSeal)
            askSeal(s, m, e);
    }
    for (const j of pending)
        deliver(s, p, j, e);
    resolveDeaths(s, e);
}
const labels: Record<string, string> = {
    stopped: 'หยุดคุ้ยไข่แล้ว เพราะโอวิแรปเตอร์ออกจากสุสาน', now: 'รับผลทันที', wait: 'รอรับผล', green: 'เพิ่ม Max Mana เขียว 2', gray: 'เพิ่ม Max Mana เทา 2', both: 'รอ 6 เทิร์น รับทั้งสองสี',
    left: 'เลื่อนไปทางซ้าย 3 ช่อง', right: 'เลื่อนไปทางขวา 3 ช่อง', pass: 'ไม่ทุบในเทิร์นนี้', mana: 'จ่ายมานา 2', resource: 'จ่ายทรัพยากร 2'
};
const manaColors: ManaColor[] = ['GREEN', 'GRAY', 'WHITE', 'BLUE', 'RED', 'BLACK', 'YELLOW'];
const thai = ['เขียว', 'เทา', 'ขาว', 'ฟ้า', 'แดง', 'ม่วง', 'เหลือง'];
export function myrOptions(keys: readonly string[], kind = '') {
    const outcomes: Record<string, string[]> = {
        jaw: ['รับ +12/−6 ทันที', 'รอ 6 เทิร์นเรา รับ +12/+0'],
        bite: ['ทำดาเมจ 6 ทันที', 'รอ 2 เทิร์นเรา ทำดาเมจ 8'],
        hunt: ['โจมตีทันที ฆ่าได้ให้ +1/+1', 'รอ 1 เทิร์นเรา รับ +1/+2 แล้วโจมตี'],
        tracks: ['รับไดโนเสาร์ Common 2 ใบ', 'รอ 2 เทิร์นเรา รับอำพันและสัญญาณ']
    };
    const english:Record<string,string>={stopped:'Excavation stopped: Oviraptor left the graveyard',now:'Resolve now',wait:'Resolve later',green:'+2 Green Max Mana',gray:'+2 Gray Max Mana',both:'Wait 6 owner turns for both colors',left:'Shift left 3 slots',right:'Shift right 3 slots',pass:'Do not break this turn',mana:'Pay 2 mana',resource:'Pay 2 resources'};
    const englishOutcomes:Record<string,string[]>={jaw:['Gain +12/−6 now','Wait 6 owner turns: +12/+0'],bite:['Deal 6 damage now','Wait 2 owner turns: deal 8 damage'],hunt:['Attack now; +1/+1 per kill','Wait 1 owner turn; +1/+2 then attack'],tracks:['Gain 2 Common Dinosaurs','Wait 2 owner turns: gain Amber and Signal']};
    return keys.map(key => {
        const [tag, n, cost, color] = key.split('/');
        let th = outcomes[kind]?.[key === 'now' ? 0 : 1] ?? labels[key] ?? key;
        let en=englishOutcomes[kind]?.[key==='now'?0:1]??english[key]??key;
        if (tag === 'slot' || tag === 'foe')
            th = (tag === 'slot' ? 'ช่องเรา ' : 'ช่องคู่แข่ง ') + (Number(n) + 1);
        if (tag === 'pair')
            th = 'ช่อง ' + (Number(n) + 1) + ' กับ ' + (Number(cost) + 1);
        if (tag === 'hand')
            th = 'โอวิแรปเตอร์ในมือลำดับที่ ' + (Number(n) + 1);
        if (tag === 'pay')
            th = (n === 'mana' ? 'มานา' : 'ทรัพยากร') + thai[manaColors.indexOf(color as ManaColor)] + ' ' + cost + ' • ทุบ ' + (cost === '6' ? 1 : 2) + ' ครั้ง';
        if (tag === 'amber')
            th = 'นำอำพันออก ' + n + ' ใบ';
        if (tag === 'rare')
            th = getCardDef(special[Number(n)]).name;
        if(tag==='slot'||tag==='foe')en=(tag==='slot'?'Your slot ':'Enemy slot ')+(Number(n)+1);
        if(tag==='pair')en='Slots '+(Number(n)+1)+' and '+(Number(cost)+1);
        if(tag==='hand')en='Oviraptor in hand #'+(Number(n)+1);
        if(tag==='pay')en='Pay '+cost+' '+color+' '+(n==='mana'?'mana':'resources')+' • break '+(cost==='6'?1:2);
        if(tag==='amber')en='Exile '+n+' Amber';
        if(tag==='rare')en=getCardDef(special[Number(n)]).nameEn;
        return { id: key, th, en };
    });
}
export type Prompt = MyrChoice & {
    owner: Side;
    cardId: string;
    source: string;
};
function open(s: State, pr: Prompt) {
    s.pendingBoardKeepChoice = { casterId: pr.owner, playerId: pr.owner, sourceInstanceId: pr.source, casterCardId: pr.cardId,
        limit: 1, outcome: 'GRAY_MODE_CHOICE', casterMustMaximize: true, opponentMustMaximize: true,
        eligibleInstanceIds: pr.options, myr: pr };
}
export function nextMyrChoice(s: State) {
    if (s.phase !== 'PLAYING' || s.pendingBoardKeepChoice || s.pendingDrawHandChoice || !s.myrQueue?.length)
        return;
    const [first, ...rest] = s.myrQueue;
    s.myrQueue = rest;
    open(s, first);
}
function ask(s: State, p: Side, cardId: string, source: string, kind: string, options: string[], extra: Partial<Pick<Prompt, 'target' | 'first' | 'party'>> = {}) {
    if (!options.length)
        return;
    const query = { owner: p, cardId, source, kind, options, ...extra };
    s.myrQueue = [...(s.myrQueue ?? []), query];
    nextMyrChoice(s);
}
function askSeal(s: State, m: Unit, e: Events) {
    const side = s.players[m.ownerId], keys: string[] = [];
    for (const method of ['mana', 'resource'])
        for (const k of manaColors)
            for (const price of [9, 6]) {
                if ((method === 'mana' ? side.manaPool : side.resources)[k] >= price)
                    keys.push('pay/' + method + '/' + price + '/' + k);
            }
    if (keys.length)
        ask(s, m.ownerId, id(11), m.instanceId, 'seal', [...keys, 'pass']);
    else
        paySeal(s, m, 'pass', e);
}
function paySeal(s: State, m: Unit, key: string, e: Events) {
    if (!m.myrSeal)
        return;
    let { hp, attempts } = m.myrSeal;
    if (key !== 'pass') {
        const [, kind, amt, raw] = key.split('/'), k = raw as ManaColor, n = Number(amt), p = s.players[m.ownerId];
        if(!['mana','resource'].includes(kind)||![6,9].includes(n)||!manaColors.includes(k))throw Error('ค่าทุบไม่ถูกต้อง');
        if ((kind === 'mana' ? p.manaPool : p.resources)[k] < n)
            throw Error('จ่ายค่าทุบไม่พอ');
        if (kind === 'mana')
            spendPlayerMana(s, m.ownerId, { colored: { [k]: n }, generic: 0 }, 0, e);
        else
            spendSupplementalResource(s, m.ownerId, k, n, e);
        hp -= n === 9 ? 2 : 1;
    }
    if (hp <= 0) {
        delete m.myrSeal;
        return;
    }
    if (--attempts === 0) {
        const kill = new Set([m.instanceId]);
        resolveDeaths(s, e, kill, undefined, kill);
    }
    else
        m.myrSeal = { hp, attempts };
}
function land(s: State, m: Unit, t: Unit, e: Events, atk: number) {
    const damage = applyDamage(s, m.ownerId, m.instanceId, m.cardId, ref(t), atk, e, { combatAttack: true, piercing: hasKeyword(m, 'ARMOR_PIERCE', s) });
    applyOnDamageStatuses(s, m.ownerId, m, ref(t), damage, e);
}
function fight(s: State, m: Unit, t: Unit, e: Events, counter = true) {
    if (!m || !t || m === t || m.health <= 0 || t.health <= 0 || !unit(s, m.instanceId) || !unit(s, t.instanceId))
        return false;
    const a = stats(s, m), b = stats(s, t);
    const firstA=hasKeyword(m,'FIRST_STRIKE',s),firstB=hasKeyword(t,'FIRST_STRIKE',s);
    if(counter&&firstB&&!firstA){
        land(s,t,m,e,b.attack);
        if(stats(s,m).health>0&&unit(s,m.instanceId))land(s,m,t,e,a.attack);
    }else{
        land(s,m,t,e,a.attack);
        if(counter&&(!firstA||firstB||stats(s,t).health>0))land(s,t,m,e,b.attack);
    }
    const died = stats(s, t).health <= 0;
    resolveDeaths(s, e, undefined, 'COMBAT');
    return died;
}
function hunt(s: State, party: string[], enemy: Unit, wait: boolean, e: Events) {
    const members = party.map(k => unit(s, k)).filter((m): m is Unit => !!m && raptor(m));
    if (wait)
        for (const member of members)
            buff(s, member, 1, 2, e);
    for (const m of members)
        if (fight(s, m, enemy, e)) {
            if (!wait)
                for (const a of members)
                    if (unit(s, a.instanceId))
                        buff(s, a, 1, 1, e);
            break;
        }
}
function sweep(s: State, p: Side, delta: number, e: Events) {
    const moving = both(s).map(m => ({ m, to: m.slotIndex + delta }));
    const dead = new Set<string>();
    for (const { m, to } of moving) {
        if (to < 0)
            exileCreature(s, m.instanceId, e);
        if (to > 6)
            dead.add(m.instanceId);
    }
    // Clear casualties first. Recalculate destinations after any replacement summons.
    if (dead.size)
        resolveDeaths(s, e, dead);
    const moved:Unit[]=[];
    for (const owner of [p, getOpponentId(p)]) {
        const side = s.players[owner], row = moving.filter(x => x.m.ownerId === owner && unit(s, x.m.instanceId) === x.m);
        row.sort((a, b) => delta * (b.to - a.to));
        for (const { m, to } of row) {
            if(to<0||to>6||side.board[to])continue;
            // Existing Titan reservations are board rules, not a second creature.
            // If its destination is its own reserved slot, re-reserve elsewhere;
            // never leave a Titan occupying its own reservation.
            const ownLock=m.titanLockedSlot;
            if(ownLock===to)delete m.titanLockedSlot;
            if(!isBoardSlotOpen(side,to)){if(ownLock===to)m.titanLockedSlot=ownLock;continue;}
            const from=m.slotIndex;
            side.board[from]=null;
            side.board[to]=m;
            m.slotIndex=to;
            if(ownLock===to){
                const lock=chooseTitanLockSlot(side,to);
                if(lock===undefined){side.board[to]=null;side.board[from]=m;m.slotIndex=from;m.titanLockedSlot=ownLock;continue;}
                m.titanLockedSlot=lock;
            }
            moved.push(m);
            e.push({type:'CREATURE_MOVED',id:allocEventId(s),ownerId:owner,instanceId:m.instanceId,cardId:m.cardId,fromSlot:from,toSlot:to});
        }
    }
    for(const m of moved){applySearingCenter(s,m,e);grantFirstFlankEntry(s,m,e);}
    resolveDeaths(s,e);
}
function slotChoices(ms: Unit[]) { return ms.map(m => 'slot/' + m.slotIndex); }
function digSources(s: State, p: Side) {
    const q = s.players[p];
    return [...slotChoices(list(s, p).filter(m => m.cardId === id(18))), ...q.hand.flatMap((c, i) => c.cardId === id(18) ? ['hand/' + i] : [])];
}
function amber(s: State, p: Side) { return s.players[p].graveyard.filter(c => c.cardId === id(41)); }
export function chooseMyr(s: State, pr: Prompt, key: string, e: Events) {
    if (!pr.options.includes(key))
        throw Error('ตัวเลือกไม่ถูกต้อง');
    const { owner: p, kind, target, source } = pr, side = s.players[p], m = unit(s, target), [tag, at, b] = key.split('/'), slot = Number(at);
    switch (kind) {
        case 'jaw':
            if (m) {
                if (key === 'now')
                    buff(s, m, 12, -6, e);
                else
                    job(s, p, { kind, left: 6, target });
            }
            break;
        case 'sweep':
            sweep(s, p, key === 'left' ? -3 : 3, e);
            break;
        case 'dig': {
            const c = tag === 'hand' ? side.hand[slot] : side.board[slot];
            if (c?.cardId !== id(18))
                break;
            if (tag === 'hand') {
                side.hand.splice(slot, 1);
                addCardToGraveyard(s, p, c, e);
            }
            else
                resolveDeaths(s, e, new Set([c.instanceId]));
            if (side.graveyard.some(x => x.instanceId === c.instanceId))
                job(s, p, { kind: 'dig', left: 10, target: c.instanceId });
            else
                ask(s, p, id(16), c.instanceId, 'digStop', ['stopped']);
            break;
        }
        case 'tracks':
            if (key === 'wait')
                job(s, p, { kind, left: 2 });
            else
                for (let i = 0; i < 2; i++)
                    give(s, p, discounted(s, random(s, cfg.pools.COMMON)));
            break;
        case 'slam':
            job(s, p, { kind, left: 2, slots: [slot, Number(b)] });
            break;
        case 'tail':
            job(s, p, { kind, left: 1, side: tag === 'slot' ? p : getOpponentId(p), slots: [slot] });
            break;
        case 'hunt':
            if (m) {
                if (key === 'now')
                    hunt(s, pr.party ?? [], m, false, e);
                else
                    job(s, p, { kind, left: 1, target, party: pr.party });
            }
            break;
        case 'rare':
            give(s, p, make(s, special[slot]));
            myrVisual(s,p,e,id(3),'field-choice',{instanceId:source,cards:1});
            break;
        case 'seal': {
            const sealed = unit(s, source);
            if (sealed)
                paySeal(s, sealed, key, e);
            break;
        }
        case 'FIND':
        case 'BURY': {
            const color = kind === 'FIND' ? 'GREEN' : 'GRAY';
            if (key === 'resource')
                spendSupplementalResource(s, p, color, 2, e);
            else
                spendPlayerMana(s, p, { colored: { [color]: 2 }, generic: 0 }, 0, e);
            if (kind === 'BURY')
                job(s, p, { kind: 'eggs', left: 2 });
            else {
                const i = side.deck.findIndex(c => c.cardId === eggId);
                if (i >= 0)
                    drawCards(s, p, 1, e, i);
            }
            break;
        }
    }
    resolveDeaths(s, e);
    checkHeroDeath(s, e);
    nextMyrChoice(s);
}
export function renewDiscount(s: State, p: Side) { s.players[p].myrDiscount = random(s, ['GREEN', 'GRAY'] as const); }
export function initAmber(s: State) {
    for (const p of sides) {
        const q = s.players[p];
        if ([...q.deck, ...q.hand].some(c => c.cardId === id(4))) {
            q.myrAmber = { time: 0, green: 0, last: s.clock.remainingMs[p] };
            const size = q.hand.length;
            q.deck = q.deck.filter(c => c.cardId !== id(4));
            q.hand = q.hand.filter(c => c.cardId !== id(4));
            q.hand.push(...q.deck.splice(0, size - q.hand.length));
        }
    }
}
export function announceAmberStart(s:State,e:Events){for(const p of sides)if(s.players[p].myrAmber)myrVisual(s,p,e,id(4),'start');}
export function noteAmber(s: State, p: Side, green = 0,e?:Events) {
    const q = s.players[p], a = q.myrAmber;
    if (!a)
        return;
    const last = s.clock.remainingMs[p], time = a.time + Math.max(0, a.last - last), g = a.green + green;
    q.myrAmber = { time: time % 60000, green: g % 10, last };
    const count = Math.floor(time / 60000) + Math.floor(g / 10);
    if (count){
        mix(s, p, Array.from({ length: count }, () => {
            const n = random(s, [42, 43, 26]), c = make(s, id(n));
            c.coloredManaDiscount = n === 42 ? { GRAY: 2 } : n === 43 ? { GREEN: 2 } : { GREEN: 2, GRAY: 2 };
            return c;
        }));
        myrVisual(s,p,e,id(4),'threshold',{cards:count});
    }
}
export function playedMyr(s: State, p: Side, c: Card, def: Def, e: Events) {
    const q = s.players[p];
    if (q.myrDiscount && def.colors.length === 2 && def.colors.includes('GREEN') && def.colors.includes('GRAY'))
        delete q.myrDiscount;
    if (!q.myrAmber || ![id(42), id(43), id(26)].includes(c.cardId))
        return;
    if (c.cardId === id(42) || c.cardId === id(26) && roll(s, 2) === 0) {
        addEggs(s, p, 1);
        const affected=advanceEggs(s, p, e);
        myrVisual(s,p,e,id(4),'amber-eggs',{cards:1,affected});
    }
    else {
        const cards=drawCards(s, p, 1, e).length;
        const boosted=sample(s, q.hand.filter(dino), 3);boosted.forEach(boost);
        myrVisual(s,p,e,id(4),'amber-buff',{cards,affected:boosted.length});
    }
}
function fieldOptions(s: State, p: Side) {
    const q = s.players[p];
    return [s.clock.remainingMs[p] >= 45000 ? 'time' : '', q.resources.GREEN >= 6 ? 'hand' : '', amber(s, p).length >= 4 ? 'fossil' : ''].filter(Boolean);
}
function field(s: State, p: Side, source: string, e: Events) {
    const options = fieldOptions(s, p);
    if (!options.length)
        return;
    switch (random(s, options)) {
        case 'time':
            spendGrayCardTime(s, p, 45000, e);
            addEggs(s, p, 1);
            myrVisual(s,p,e,id(3),'field-time',{instanceId:source,time:45,cards:1,affected:advanceEggs(s,p,e,1,3)});
            break;
        case 'hand':
            spendSupplementalResource(s, p, 'GREEN', 6, e);
            const boosted=sample(s,s.players[p].hand.filter(dino),6);boosted.forEach(boost);
            myrVisual(s,p,e,id(3),'field-hand',{instanceId:source,green:6,affected:boosted.length});
            break;
        case 'fossil': {
            for (const c of sample(s, amber(s, p), 4))
                removeGrave(s, p, c, e);
            const r = roll(s, 6) + 1;
            if (r === 6)
                ask(s, p, id(3), source, 'rare', sample(s, [0, 1, 2, 3], 3).map(i => 'rare/' + i));
            else
                give(s, p, r <= 2 ? make(s, tok('ancient-dino-meat')) : r <= 4 ? egg(s, undefined, 'FIELD') : make(s, random(s, special)));
            myrVisual(s,p,e,id(3),'field-roll',{instanceId:source,amber:4,roll:r,cards:r===6?0:1,waitingChoice:r===6});
        }
    }
}
export function tryRevive(s: State, m: Unit, e: Events) {
    if (m.cardId !== id(1) || m.myrSeal || m.soulHarvestSpent || m.royalExile || s.clock.remainingMs[m.ownerId] < 120000)
        return false;
    spendGrayCardTime(s, m.ownerId, 120000, e);
    m.attack=Math.max(0,m.attack-m.tempAttackBonus);m.tempAttackBonus=0;
    m.tempHealthBonus=0;m.tempKeywords=[];
    m.health = m.maxHealth = 13;
    m.myrRevivalHp=true;
    e.push({type:'FINAL_TRIGGER_FIRED',id:allocEventId(s),playerId:m.ownerId,sourceInstanceId:m.instanceId,cardId:m.cardId});
    phaseCreature(s, m.instanceId, e, { turns: 3, retryIfBoardFull: true });
    checkClockExpiration(s,e);
    return true;
}
export function beforePhase(s: State, m: Unit, e: Events) {
    for (const a of both(s))
        if (a !== m && a.cardId === id(6) && !a.myrSeal) {
            applyDamage(s, a.ownerId, a.instanceId, a.cardId, ref(m), 3, e);
            if (!unit(s, m.instanceId))
                return false;
            if (stats(s, m).health <= 0) {
                exileCreature(s, m.instanceId, e);
                return false;
            }
        }
    return true;
}
const traits: Keyword[] = ['FIRST_STRIKE', 'VIGILANCE', 'UNTAPPABLE', 'ARMOR_PIERCE', 'INFLICT_BLEED'];
export function myrPredator(s: State, m: Unit, e: Events, triple = false) {
    if (m.myrSeal)
        return;
    if (m.cardId === id(6)) {
        if (triple) {
            m.predatorUses = 3;
            const granted=sample(s, traits, 3);
            phaseCreature(s, m.instanceId, e, { turns: 1, retryIfBoardFull: true });
            if(s.players[m.ownerId].phasedOut.some(entry=>entry.minion===m))m.myrReturnTraits=granted;
        }
        else
            phaseCreature(s, m.instanceId, e, { turns: 1, retryIfBoardFull: true, grantOnReturn: random(s, traits) });
    }
}
export function myrBlocks(s: State, blocks: Record<string, string[]>, e: Events) {
    for (const [k, ids] of Object.entries(blocks)) {
        const m = unit(s, k);
        if (!m || m.myrSeal)
            continue;
        for (const key of ids) {
            const b = unit(s, key);
            if (!b)
                continue;
            if (m.cardId === id(5) && roll(s, 100) < 50) {
                const atk = stats(s, m).attack;
                phaseCreature(s, m.instanceId, e, { turns: 1, retryIfBoardFull: true });
                if (s.players[m.ownerId].phasedOut.some(x => x.minion === m))
                    applyDamage(s, m.ownerId, m.instanceId, m.cardId, ref(b), atk, e);
                break;
            }
            if (m.cardId !== id(7))
                continue;
            const cost = getCardDef(b.cardId).manaCost.colored, high = Math.max(...manaColors.map(c => cost[c] ?? 0));
            if (!high)
                continue;
            const color = random(s, manaColors.filter(c => cost[c] === high));
            const effects: Record<ManaColor, [
                number,
                number,
                Keyword[]
            ]> = {
                YELLOW: [2, 2, []], GREEN: [0, 0, ['ARMOR_PIERCE', 'INFLICT_BLEED']], BLUE: [4, -2, []], RED: [-2, 4, []],
                WHITE: [0, 0, ['FIRST_STRIKE']], BLACK: [0, 0, ['VIGILANCE', 'TRAMPLE']], GRAY: [1, 1, ['ARMOR_PIERCE', 'INFLICT_BLEED', 'FIRST_STRIKE', 'VIGILANCE']]
            };
            const [a, h, kw] = effects[color];
            if (!s.combat) continue;
            const old = s.combat.myrAdaptation?.[k];
            s.combat.myrAdaptation = {
                ...s.combat.myrAdaptation,
                [k]: {attack:(old?.attack ?? 0) + a, health:(old?.health ?? 0) + h, keywords:[...(old?.keywords ?? []), ...kw]}
            };
        }
    }
}
function chase(s: State, m: Unit, t: Unit, e: Events) {
    if (s.myrBusy || m === t || m.tapped || m.myrSeal || m.health <= 0)
        return;
    s.myrBusy = true;
    try {
        let victim = t;
        for (;;) {
            const kills = m.myrChase?.turn === s.turnNumber ? m.myrChase.count : 0;
            if (kills >= 3 || !unit(s, m.instanceId) || !unit(s, victim.instanceId))
                break;
            m.myrChase = { turn: s.turnNumber, count: kills + 1 };
            land(s, m, victim, e, stats(s, m).attack);
            if (stats(s, victim).health > 0 || kills >= 2)
                break;
            const next = both(s).filter(a => a !== m && a !== victim && stats(s, a).health > 0);
            if (!next.length)
                break;
            victim = random(s, next);
        }
    }
    finally {
        delete s.myrBusy;
    }
}
export function myrDamage(s: State, t: Unit, e: Events) {
    if (s.myrBusy || t.health <= 0)
        return;
    for (const m of both(s)) {
        if (m.cardId !== id(2) || m === t || m.tapped || m.myrSeal || m.myrHurt?.[t.ownerId] === s.turnNumber)
            continue;
        m.myrHurt = { ...m.myrHurt, [t.ownerId]: s.turnNumber };
        chase(s, m, t, e);
    }
}
export function takeStrike(s: State, key?: string) {
    const m = unit(s, key);
    if (!m?.myrStrike || m.myrSeal)
        return;
    delete m.myrStrike;
    return m;
}
export function copyVictim(s: State, m: Unit, t: Unit, e: Events) {
    if (t.myrSeal || stats(s, t).health > 0)
        return;
    const kw = stats(s, t).keywords.filter(k => !['ETB', 'FINAL_TRIGGER'].includes(k) && !m.keywords.includes(k));
    if (kw.length)
        buff(s, m, 0, 0, e, [random(s, kw)]);
    const fx = getCardDef(t.cardId).finalTrigger;
    if (fx?.length)
        resolveEffects(s, m.ownerId, getCardDef(t.cardId), m.instanceId, undefined, e, 0, fx);
}
function pairs(indices: number[]) { return indices.flatMap((a, i) => indices.slice(i + 1).map(b => 'pair/' + a + '/' + b)); }
const row = [0, 1, 2, 3, 4, 5, 6];
export function myrRequirement(s: State, p: Side, key: string) {
    if (key === id(16) && !digSources(s, p).length)
        return 'ต้องมีโอวิแรปเตอร์นักขโมยไข่ในมือหรือสนาม';
    if (key === id(40) && !list(s, p).some(raptor))
        return 'ต้องมีแรปเตอร์ในสนาม';
    if (key === 'myr-FIELD' && !fieldOptions(s, p).length)
        return 'ไม่มีค่าจ่ายสำหรับ Field';
    if (key === 'myr-FIND' || key === 'myr-BURY') {
        const color = key === 'myr-FIND' ? 'GREEN' : 'GRAY', q = s.players[p];
        if (q.resources[color] < 2 && q.manaPool[color] < 2)
            return 'มานาหรือทรัพยากรไม่พอ';
        if (key === 'myr-FIND' && !q.deck.some(c => c.cardId === eggId))
            return 'ไม่มีไข่ในเด็ค';
    }
}
export function myrTarget(s: State, key: string, t: Target) {
    const m = t.kind === 'MINION' ? unit(s, t.instanceId) : undefined;
    if (key === id(10) && (!m || !dino(m)))
        return 'ต้องเลือกไดโนเสาร์';
    if (key === id(11) && m?.myrSeal)
        return 'เป้าหมายถูกผนึกแล้ว';
    if (key === id(23) && m && !list(s, m.ownerId).some(a => Math.abs(a.slotIndex - m.slotIndex) === 1))
        return 'ต้องมีตัวข้างเคียง';
    return null;
}
function apex(s: State, p: Side, e: Events) {
    const pack: Unit[] = [];
    for (const n of [17, 18, 19, 20, 21, 22]) {
        const m = spawn(s, p, id(n), e);
        if (!m)
            continue;
        pack.push(m);
        const foes = list(s, getOpponentId(p));
        if (n === 18 || n === 21 && foes.length)
            resolveEffects(s, p, getCardDef(m.cardId), m.instanceId, n === 21 ? ref(random(s, foes)) : undefined, e);
    }
    const fighters = sample(s, pack.filter(m => unit(s, m.instanceId)), 6);
    const count = fighters.length;
    for (let i = 0; i + 1 < count; i += 2)
        fight(s, fighters[i], fighters[i + 1], e);
    if (fighters.filter(t => t.health <= 0).length >= 3) {
        const winner = spawn(s, p, id(6), e);
        if (winner)
            myrPredator(s, winner, e, true);
    }
}
function devour(s: State, m: Unit, e: Events) {
    const side = s.players[m.ownerId], base = stats(s, m), fought: Unit[] = [];
    let atk = 0, hp = 0;
    for (const k of [m.slotIndex - 1, m.slotIndex + 1]) {
        const other = side.board[k];
        if (!other || other.diveState)
            continue;
        const st = stats(s, other);
        fought.push(other);
        if (fight(s, m, other, e)) {
            atk += st.attack;
            hp += st.health;
        }
        if (!unit(s, m.instanceId)) {
            for (const a of fought)
                if (unit(s, a.instanceId))
                    buff(s, a, Math.floor(base.attack / 2), Math.floor(base.health / 2), e);
            return;
        }
    }
    if (atk || hp)
        buff(s, m, atk, hp, e);
}
export function resolveMyr(s: State, p: Side, def: Def, source: string, target: Target | undefined, e: Events, n: number, mode: string) {
    const q = s.players[p], foe = getOpponentId(p), m = unit(s, source), t = target?.kind === 'MINION' ? unit(s, target.instanceId) : undefined;
    const choose = (kind: string, options: string[], party?: string[]) => ask(s, p, def.id, source, kind, options, { target: t?.instanceId, party });
    if (mode === 'REST') {
        if (m)
            m.myrRest = true;
        return;
    }
    if (mode === 'FIELD') {
        field(s, p, source, e);
        return;
    }
    if (mode === 'FIND' || mode === 'BURY') {
        const k = mode === 'FIND' ? 'GREEN' : 'GRAY';
        choose(mode, [...(q.manaPool[k] >= 2 ? ['mana'] : []), ...(q.resources[k] >= 2 ? ['resource'] : [])]);
        return;
    }
    if (mode === 'HIT') {
        if (t)
            applyDamage(s, p, source, def.id, ref(t), 2, e);
        return;
    }
    if (mode === 'DELAY') {
        choose('tail', row.flatMap(i => ['slot/' + i, 'foe/' + i]));
        return;
    }
    switch (n) {
        case 1:
            if(m){
                const bands=new Map<number,Unit[]>();
                for(const a of both(s).filter(a=>a!==m)){
                    const attack=stats(s,a).attack;
                    bands.set(attack,[...(bands.get(attack)??[]),a]);
                }
                for(const attack of [...bands.keys()].sort((a,b)=>a-b)){
                    const group=bands.get(attack)!;
                    const ordered=group.length>1?sample(s,group,group.length):group;
                    for(const a of ordered){
                        if(!unit(s,source)||s.winner)break;
                        const killed=fight(s,m,a,e);
                        if(killed&&a.ownerId!==p&&(unit(s,source)||q.phasedOut.some(x=>x.minion.instanceId===source&&x.minion.myrRevivalHp)))buff(s,m,2,2,e);
                    }
                    if(!unit(s,source)||s.winner)break;
                }
            }
            break;
        case 2:
            if (m) {
                s.myrBusy = true;
                try {
                    for (const a of both(s))
                        if (a !== m)
                            applyDamage(s, p, source, def.id, ref(a), 2, e);
                }
                finally {
                    delete s.myrBusy;
                }
                const prey = both(s).filter(a => a !== m).sort((a, b) => stats(s, b).attack - stats(s, a).attack)[0];
                if (prey)
                    chase(s, m, prey, e);
            }
            break;
        case 10:
            if (t && dino(t))
                choose('jaw', ['now', 'wait']);
            break;
        case 11:
            if (t)
                t.myrSeal = { hp: getCardDef(t.cardId).rarity === 'LEGENDARY' ? 3 : 6, attempts: 3 };
            break;
        case 12:
            choose('sweep', ['left', 'right']);
            break;
        case 13:
            for (const _ of drawCards(s, p, 4, e))
                if (roll(s, 100) < 60)
                    give(s, p, egg(s));
            break;
        case 15:
            apex(s, p, e);
            break;
        case 16:
            choose('dig', digSources(s, p));
            break;
        case 18:
            addEggs(s, p, 3);
            break;
        case 23:
            if (t)
                devour(s, t, e);
            break;
        case 30:
            for (let i = 0; i < 2; i++) {
                spawn(s,p,eggId,e,undefined,'MYSTERY_PILE');
            }
            break;
        case 31:
            for (let i = 0; i < 4; i++) {
                if (spawn(s, p, id(35), e))
                    continue;
                const group = list(s, p).filter(raptor);
                if (group.length)
                    buff(s, random(s, group), 1, 1, e);
            }
            job(s, p, { kind: 'pack', left: 3 });
            break;
        case 32:
            choose('slam', pairs(row));
            break;
        case 33:
            addEggs(s, p, 8);
            break;
        case 39:
            if (t) {
                buff(s, t, 2, 0, e, [], true);
                job(s, p, { kind: 'power', left: 1, target: t.instanceId });
            }
            break;
        case 40:
            if (t)
                choose('hunt', ['now', 'wait'], sample(s, list(s, p).filter(raptor), 3).map(a => a.instanceId));
            break;
        case 48:
            choose('tracks', ['now', 'wait']);
            break;
        case 108:
        case 109:
            for (let i = 0; i < 6; i++) {
                const foes = list(s, foe);
                if (!foes.length)
                    break;
                const a = random(s, foes);
                applyDamage(s, p, source, def.id, ref(a), 1, e);
                if (a.health > 0 && roll(s, 100) < cfg.statusChance) {
                    if (n === 108) {
                        applyStatus(s, p, ref(a), 'wet', 1, e);
                        applyStatus(s, p, ref(a), 'freeze', 1, e);
                    }
                    else
                        applyStatus(s, p, ref(a), 'burn', 1, e);
                }
            }
            break;
        case 110:
            if (m && t)
                applyStatus(s, p, ref(t), 'bleeding', 2, e, stats(s, m).attack);
            break;
    }
}
