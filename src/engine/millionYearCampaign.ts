import type { CardDefinition as Def, CardInstance as Card, GameState as State, MinionInstance as Unit, PlayerId as Side, TargetRef as Target, Keyword, ManaColor, CardRarity } from './types';
import type { GameEvent } from './events';
import { getCardDef, findCardDef } from './cardRegistry';
import { getBoardMinions, getEffectiveCreatureStats as stats, chooseTitanLockSlot, isBoardSlotOpen } from './positioning';
import { nextInt, shuffleWithRng } from './rng';
import { createDinosaurEgg, advanceDinosaurEgg, rollEggRarity, digEggChance, type DinosaurEgg } from './millionYearEggRules';
import { gainResource, placeAltar, allocInstanceId, allocEventId, placeMinionInSlot, findMinionOnBoard, chooseFreeBoardSlot, drawCards, spendPlayerMana, spendSupplementalResource, addCardToGraveyard, buffCreature, applyDamage, applyStatus, setCreatureTapped, resolveDeaths, resolveEffects, phaseCreature, exileCreature, checkHeroDeath,checkClockExpiration,applySearingCenter,grantFirstFlankEntry } from './effects';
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
export function advanceEggs(s: State, p: Side, e: Events, n = 1, limit?: number, boardOnly = false, onlyInstance?:string) {
    const candidates = (boardOnly ? list(s,p).filter(m=>m.cardId===eggId) : inPlay(s, p)).filter(c=>!onlyInstance||c.instanceId===onlyInstance);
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
            const def=getCardDef(result);
            if(def.keywords.includes('ETB')){
                const targets=list(s,getOpponentId(p));
                if(def.targetRequirement==='ENEMY_MINION'){
                    if(targets.length)ask(s,p,def.id,c.instanceId,'amber-etb',targets.map(x=>'foe/'+x.slotIndex));
                }else if(def.targetRequirement==='NONE'){
                    e.push({id:allocEventId(s),type:'BATTLECRY_TRIGGERED',playerId:p,sourceInstanceId:c.instanceId,cardId:def.id});
                    resolveDeaths(s,e,resolveEffects(s,p,def,c.instanceId,undefined,e));
                }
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
    delete s.players[p].myrDiscount;
    for(const owner of sides) for(const m of [...getBoardMinions(s.players[owner]),...s.players[owner].phasedOut.map(x=>x.minion)]) {
        if(m.myrEraBuff && m.myrEraBuff.throughTurn<=s.turnNumber){
            m.attack=Math.max(0,m.attack-m.myrEraBuff.attack);
            m.maxHealth=Math.max(1,m.maxHealth-m.myrEraBuff.health);
            m.health=Math.min(m.health,m.maxHealth);
            delete m.myrEraBuff;
        }
    }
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
            const victim = j.target ? unit(s,j.target) : undefined;
            if (victim?.ownerId===getOpponentId(p) && !victim.diveState && victim.health>0)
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
    delete side.myrDiscount;
    if(side.myrAmber) {
        if(!side.myrAmber.started) startAmber(s,p,e);
        else if(side.myrAmber.level===0) startAmber(s,p,e);
        else lowerAmber(s,p,1,e);
    }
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
    stopped: 'หยุดคุ้ยไข่แล้ว เพราะโอวิแรปเตอร์ออกจากสุสาน', now: 'รับผลทันที', wait: 'รอรับผล', green: 'เพิ่ม Max Mana เขียว 2', gray: 'เพิ่ม Max Mana เทา 2', both: 'รอ 4 เทิร์น รับทั้งสองสี',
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
    const english:Record<string,string>={stopped:'Excavation stopped: Oviraptor left the graveyard',now:'Resolve now',wait:'Resolve later',green:'+2 Green Max Mana',gray:'+2 Gray Max Mana',both:'Wait 4 owner turns for both colors',left:'Shift left 3 slots',right:'Shift right 3 slots',pass:'Do not break this turn',mana:'Pay 2 mana',resource:'Pay 2 resources'};
    const englishOutcomes:Record<string,string[]>={jaw:['Gain +12/−6 now','Wait 6 owner turns: +12/+0'],bite:['Deal 6 damage now','Wait 2 owner turns: deal 8 damage'],hunt:['Attack now; +1/+1 per kill','Wait 1 owner turn; +1/+2 then attack'],tracks:['Gain 2 Common Dinosaurs','Wait 2 owner turns: gain Amber and Signal']};
    return keys.map(key => {
        const [tag, n, cost, color] = key.split('/');
        let th = outcomes[kind]?.[key === 'now' ? 0 : 1] ?? labels[key] ?? key;
        let en=englishOutcomes[kind]?.[key==='now'?0:1]??english[key]??key;
        if(kind==='wheel'){th=key==='spin'?'หมุนวงล้อ':'ไม่หมุน';en=key==='spin'?'Spin':'Skip';}
        if(kind==='field-action'){th=({time:'เสียเวลา 45 วินาที',hand:'จ่ายทรัพยากรเขียว 10',fossil:'นำอำพัน 4 ใบออกจากสุสาน'} as Record<string,string>)[key];en=({time:'Spend 45 seconds',hand:'Spend 10 Green resources',fossil:'Exile 4 Amber'} as Record<string,string>)[key];}
        if(tag==='era'){const names=['ไทรแอสซิก','จูราสสิก','ครีเทเชียส','กาลเวลาแทรกแซง'];th=names[Number(n)]+' • '+(cost==='reroll'?'เสียเวลา 30 วินาทีเพื่อหมุนใหม่':'รับผล');en=['Triassic','Jurassic','Cretaceous','Time intervenes'][Number(n)]+' • '+(cost==='reroll'?'Spend 30 seconds to reroll':'Accept');}
        if (tag === 'slot' || tag === 'foe')
            th = (tag === 'slot' ? 'ช่องเรา ' : 'ช่องคู่แข่ง ') + (Number(n) + 1);
        if (tag === 'pair')
            th = 'ช่อง ' + (Number(n) + 1) + ' กับ ' + (Number(cost) + 1);
        if (tag === 'hand' && n !== undefined)
            th = 'โอวิแรปเตอร์ในมือลำดับที่ ' + (Number(n) + 1);
        if (tag === 'pay')
            th = (n === 'mana' ? 'มานา' : 'ทรัพยากร') + thai[manaColors.indexOf(color as ManaColor)] + ' ' + cost + ' • ทุบ ' + (cost === '6' ? 1 : 2) + ' ครั้ง';
        if (tag === 'amber')
            th = 'นำอำพันออก ' + n + ' ใบ';
        if (tag === 'rare')
            th = getCardDef(special[Number(n)]).name;
        if(tag==='slot'||tag==='foe')en=(tag==='slot'?'Your slot ':'Enemy slot ')+(Number(n)+1);
        if(tag==='pair')en='Slots '+(Number(n)+1)+' and '+(Number(cost)+1);
        if(tag==='hand'&&n!==undefined)en='Oviraptor in hand #'+(Number(n)+1);
        if(tag==='pay')en='Pay '+cost+' '+color+' '+(n==='mana'?'mana':'resources')+' • break '+(cost==='6'?1:2);
        if(tag==='amber')en='Exile '+n+' Amber';
        if(tag==='rare')en=getCardDef(special[Number(n)]).nameEn;
        // Cost/choice labels are kept separate from the visible gameplay result.
        // In particular the bare field-action "hand" is not a hand/<index> source.
        let detailTh = '', detailEn = '';
        const set=(thai:string,english:string)=>{detailTh=thai;detailEn=english;};
        if(kind==='field-action'){
            if(key==='time')set('สับไข่ไดโนเสาร์ 1 ใบเข้าเด็ค เร่งไข่ฝ่ายเราทั้งหมด 1 จังหวะ; โบนัส 60% หากจ่ายเวลาอีก 45 วินาทีได้ เร่งอีก 2 จังหวะและรับทรัพยากรเขียว 4','Shuffle one Dinosaur Egg into your deck and advance every owned egg one step; 60% bonus if affordable: spend another 45 seconds, advance twice more and gain 4 Green resources.');
            if(key==='hand')set('ไดโนเสาร์ทุกใบบนมือเราได้รับ +1/+1 ถาวร; โบนัส 60% หากจ่ายเขียวอีก 10 ได้ รับบัฟ +1/+1 ซ้ำและรับยางไม้โบราณเกิดพอลิเมอไรเซชัน 1 ใบ','All Dinosaurs in hand gain +1/+1 permanently; 60% bonus if affordable: spend 10 more Green resources, repeat the buff, and receive Ancient Resin Polymerization.');
            if(key==='fossil')set('สุ่มนำอำพัน 4 ใบออกจากสุสานแล้วทอยเต๋า: 1–4 รับไข่ 1 ใบ; 5–6 เลือก 1 จาก 2 สายพันธุ์ที่หายไป; โบนัส 60% รับแทะอำพันเอาอาหาร 1 ใบ','Randomly exile 4 Amber from your graveyard and roll: 1–4 gain one egg; 5–6 choose one of two lost species; 60% bonus: receive Amber Feast.');
        }else if(kind==='wheel'){
            set(key==='spin'?'สุ่ม 1 ใน 4 ยุค โอกาสเท่ากัน (25% ต่อผล) จากนั้นยืนยันหรือจ่ายเวลาเพื่อสุ่มใหม่ได้หนึ่งครั้ง':'ไม่รับผลวงล้อในเทิร์นนี้',key==='spin'?'Roll one of four eras, each with a 25% chance. Accept or pay time for one reroll.':'Receive no wheel effect this turn.');
        }else if(kind==='wheel-result'){
            const eras=[['การ์ดเขียว–เทา 2 สีใบแรกที่เราร่ายเทิร์นนี้ลดมานาเขียวและเทาอย่างละ 1','Your first Green–Gray two-color card this turn costs one less Green and one less Gray mana.'],['เลือกไดโนเสาร์ฝ่ายเรา +2/+2 จนจบเทิร์นถัดไปของคู่แข่ง','Choose a friendly Dinosaur; it gets +2/+2 until the end of the opponent’s next turn.'],['สุ่มครีเชอร์ศัตรู 1 ตัวรับดาเมจ 4','Deal 4 damage to one random enemy creature.'],['ครีเชอร์ทั้งสองฝ่ายที่ไม่มีค่าร่ายเทารับดาเมจ 1','Deal 1 damage to creatures on both sides without a Gray mana cost.']];
            const era=eras[Number(n)];
            if(cost==='reroll')set('สุ่มใหม่หนึ่งครั้งด้วยโอกาสเท่ากัน แล้วรับผลใหม่ทันที (อาจได้ยุคเดิม)','Reroll once with equal odds and resolve the new result immediately (it may be the same era).');
            else if(era)set(era[0]!,era[1]!);
        }else if(kind==='wheel-dino')set('ครีเชอร์ที่เลือกได้รับ +2/+2 จนจบเทิร์นถัดไปของคู่แข่ง','Selected creature gains +2/+2 until the end of the opponent’s next turn.');
        else if(kind==='dig')set('ส่งโอวิแรปเตอร์ที่เลือกลงสุสานเพื่อเริ่มคุ้ยไข่สูงสุด 10 เทิร์นเรา; หยุดทันทีหากใบนี้ออกจากสุสาน','Send the chosen Oviraptor to the graveyard to excavate eggs for up to 10 owner turns; stop if it leaves the graveyard.');
        else if(kind==='digStop')set('การคุ้ยไข่สิ้นสุดแล้ว','The excavation has ended.');
        else if(kind==='sweep')set('ครีเชอร์ทั้งสองฝ่ายย้ายหรือชน 3 จังหวะ; ชนกันทำดาเมจเท่า ATK ของแต่ละตัว (Legendary ไม่ตกขอบ)','Creatures on both sides move or collide three times, dealing their ATK on collision. Legendary creatures cannot fall off.');
        else if(kind==='jaw')set('บัฟถาวรแก่ไดโนเสาร์ที่เลือก','Permanently buffs the chosen Dinosaur.');
        else if(kind==='tracks')set('การ์ดแต่ละใบที่ได้รับสุ่มลดค่าร่ายสีหนึ่ง 1 หน่วย','Each received card gets a random one-mana colored discount.');
        else if(kind==='hunt')set(key==='now'?'ผู้โจมตีที่รอดได้ +1/+1 ถาวรถ้าเป้าหมายตาย':'ผู้โจมตีที่เลือกจะได้ +1/+2 ถาวรแล้วโจมตีเทิร์นหน้า หากเป้าหมายออกจากสนาม ยกเลิกทั้งผล',key==='now'?'Surviving attackers permanently gain +1/+1 if the target dies.':'Next owner turn, selected attackers permanently gain +1/+2 then attack. Cancel if the target leaves the battlefield.');
        else if(kind==='slam')set('อีก 2 เทิร์นเรา ครีเชอร์บนสองช่องนี้ถูก Tap และข้าม Untap ครั้งถัดไป; ช่องว่างถูกล็อก 2 เทิร์นเรา','In two owner turns, tap occupants of these slots and skip their next untap; lock empty slots for two owner turns.');
        else if(kind==='tail')set('ต้นเทิร์นหน้าเราทำดาเมจ 3 แก่ตัวที่เลือก ถ้าตัวเดิมออกจากสนามให้ข้าม','At the start of your next turn, deal 3 damage to the selected enemy creature; skip if it has left play.');
        else if(kind==='seal')set(key==='pass'?'ไม่ทุบในเทิร์นนี้; ผนึกยังอยู่และนับเวลาตามปกติ':'ลดจำนวนครั้งที่ต้องทุบเพื่อปลดผนึกตามจำนวนที่จ่าย',key==='pass'?'Do not break the seal this turn; its normal countdown continues.':'Reduce remaining seal cracks by the number paid for.');
        else if(kind==='FIND')set('จั่วไข่ไดโนเสาร์จากเด็ค 1 ใบ ถ้ามี','Draw one Dinosaur Egg from your deck if available.');
        else if(kind==='BURY')set('อีก 2 เทิร์นเรา สับไข่ไดโนเสาร์ 2 ใบเข้าเด็ค','In two owner turns, shuffle two Dinosaur Eggs into your deck.');
        else if(kind==='amber-summon')set('เรียกสายพันธุ์ที่เลือกลงสนามและทำงาน ETB','Summon the chosen species and resolve its ETB.');
        else if(kind==='amber-etb')set('ใช้เป็นเป้าหมายความสามารถ ETB ของไดโนเสาร์ที่เพิ่งเรียก','Target for the newly summoned Dinosaur’s ETB.');
        else if(kind==='rare')set('รับสายพันธุ์ที่เลือกขึ้นมือ','Add the chosen species to your hand.');
        return { id: key, th, en, detailTh, detailEn };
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
    const moving = new Set(both(s).map(m=>m.instanceId));
    const legendary = (m:Unit)=>getCardDef(m.cardId).rarity==='LEGENDARY';
    if (both(s).every(legendary)) return;
    const direction=Math.sign(delta);
    for(let step=0;step<3;step++) for(const owner of [p,getOpponentId(p)]) {
        const side=s.players[owner];
        const row=list(s,owner).filter(m=>moving.has(m.instanceId)).sort((a,b)=>direction*(b.slotIndex-a.slotIndex));
        for(const m of row) {
            if(unit(s,m.instanceId)!==m) continue;
            const from=m.slotIndex,to=from+direction;
            if(to<0||to>6) {
                if(!legendary(m)){
                    if(to<0) exileCreature(s,m.instanceId,e);
                    else resolveDeaths(s,e,new Set([m.instanceId]));
                }
                continue;
            }
            const other=side.board[to];
            if(other){
                if(legendary(m)&&legendary(other))continue;
                const attack=stats(s,m).attack,retaliate=stats(s,other).attack;
                applyDamage(s,m.ownerId,m.instanceId,m.cardId,ref(other),attack,e,{nonCard:true});
                applyDamage(s,other.ownerId,other.instanceId,other.cardId,ref(m),retaliate,e,{nonCard:true});
                resolveDeaths(s,e);
                continue;
            }
            const ownLock=m.titanLockedSlot;
            if(ownLock===to)delete m.titanLockedSlot;
            if(!isBoardSlotOpen(side,to)){if(ownLock===to)m.titanLockedSlot=ownLock;continue;}
            side.board[from]=null;side.board[to]=m;m.slotIndex=to;
            if(ownLock===to){
                const lock=chooseTitanLockSlot(side,to);
                if(lock===undefined){side.board[to]=null;side.board[from]=m;m.slotIndex=from;m.titanLockedSlot=ownLock;continue;}
                m.titanLockedSlot=lock;
            }
            e.push({type:'CREATURE_MOVED',id:allocEventId(s),ownerId:owner,instanceId:m.instanceId,cardId:m.cardId,fromSlot:from,toSlot:to});
            applySearingCenter(s,m,e);grantFirstFlankEntry(s,m,e);resolveDeaths(s,e);
        }
    }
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
        case 'tail': { // compatibility with already-open legacy slot choices: snapshot the current enemy
            const victim=tag==='foe'?s.players[getOpponentId(p)].board[slot]:undefined;
            if(victim)job(s,p,{kind,left:1,target:victim.instanceId});
            break;
        }
        case 'hunt':
            if (m) {
                if (key === 'now')
                    hunt(s, pr.party ?? [], m, false, e);
                else
                    job(s, p, { kind, left: 1, target, party: pr.party });
            }
            break;
        case 'wheel':
            if(key==='spin' && side.field?.instanceId===source){
                const era=roll(s,4);
                ask(s,p,id(3),source,'wheel-result',['era/'+era+'/accept',...(s.clock.remainingMs[p]>=30000?['era/'+era+'/reroll']:[])]);
            }
            break;
        case 'wheel-result':
            if(side.field?.instanceId===source){
                let era=slot;
                if(b==='reroll'&&s.clock.remainingMs[p]>=30000){spendGrayCardTime(s,p,30000,e);era=roll(s,4);}
                resolveEra(s,p,source,era,e);
            }
            break;
        case 'wheel-dino': {
            const dinosaur=side.board[slot];
            if(dinosaur&&dino(dinosaur)){
                const a=dinosaur.attack,h=dinosaur.maxHealth;
                buff(s,dinosaur,2,2,e);
                dinosaur.myrEraBuff={throughTurn:s.turnNumber+1,attack:dinosaur.attack-a,health:dinosaur.maxHealth-h};
            }
            break;
        }
        case 'field-action':
            if(side.field?.instanceId===source&&fieldOptions(s,p).includes(key)) field(s,p,source,key,e);
            break;
        case 'amber-summon': {
            const d=spawn(s,p,special[slot],e);
            if(d){
                const def=getCardDef(d.cardId);
                if(def.targetRequirement==='ENEMY_MINION') ask(s,p,id(4),d.instanceId,'amber-etb',list(s,getOpponentId(p)).map(x=>'foe/'+x.slotIndex));
                else resolveEffects(s,p,def,d.instanceId,undefined,e);
            }
            break;
        }
        case 'amber-etb': {
            const d=unit(s,source),foe=s.players[getOpponentId(p)].board[slot];
            if(d&&foe){
                e.push({id:allocEventId(s),type:'BATTLECRY_TRIGGERED',playerId:p,sourceInstanceId:d.instanceId,cardId:d.cardId,target:ref(foe)});
                resolveDeaths(s,e,resolveEffects(s,p,getCardDef(d.cardId),d.instanceId,ref(foe),e));
            }
            break;
        }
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
function resolveEra(s:State,p:Side,source:string,era:number,e:Events){
    myrVisual(s,p,e,id(3),'field-era',{instanceId:source,era});
    const side=s.players[p],enemy=getOpponentId(p);
    switch(era){
        case 0:side.myrDiscount=true;break;
        case 1:ask(s,p,id(3),source,'wheel-dino',slotChoices(list(s,p).filter(dino)));break;
        case 2:{const victims=list(s,enemy);if(victims.length)applyDamage(s,p,source,id(3),ref(random(s,victims)),4,e);break;}
        case 3:for(const m of both(s))if(!(getCardDef(m.cardId).manaCost.colored.GRAY??0))applyDamage(s,p,source,id(3),ref(m),1,e);break;
    }
}
export function initAmber(s: State) {
    for (const p of sides) {
        const q = s.players[p];
        const amber=[...q.deck,...q.hand].find(c=>c.cardId===id(4));
        if (amber && placeAltar(q,amber)) {
            q.myrAmber = { time: 0, green: 0, last: s.clock.remainingMs[p], level:15, started:false };
            const size = q.hand.length;
            q.deck = q.deck.filter(c => c.cardId !== id(4));
            q.hand = q.hand.filter(c => c.cardId !== id(4));
            q.hand.push(...q.deck.splice(0, size - q.hand.length));
        }
    }
}
function startAmber(s:State,p:Side,e:Events){
    const q=s.players[p],a=q.myrAmber;
    if(!a)return;
    q.myrAmber={...a,time:0,green:0,last:s.clock.remainingMs[p],level:15,started:true};
    give(s,p,make(s,id(random(s,[42,43]))));
    myrVisual(s,p,e,id(4),'start',{cards:1});
}
export function announceAmberStart(s:State,e:Events){for(const p of sides)if(s.players[p].myrAmber&&!s.players[p].myrAmber.started)startAmber(s,p,e);}
function lowerAmber(s:State,p:Side,count:number,e:Events){
    const q=s.players[p];
    for(let i=0;i<count&&q.myrAmber&&q.myrAmber.level>0;i++){
        const level=q.myrAmber.level-1;
        q.myrAmber={...q.myrAmber,level};
        if(level%3===0)myrVisual(s,p,e,id(4),'threshold',{stage:level});
        switch(level){
            case 12:for(let j=0;j<2;j++)if(!spawn(s,p,id(35),e))give(s,p,make(s,raptorEgg));break;
            case 9:for(let j=0;j<2;j++)if(!spawn(s,p,eggId,e))give(s,p,make(s,id(44)));break;
            case 6:for(const m of list(s,p).filter(dino))buff(s,m,1,2,e);for(const c of q.hand.filter(dino)){c.handAttackBonus=(c.handAttackBonus??0)+1;c.handHealthBonus=(c.handHealthBonus??0)+2;}break;
            case 3:give(s,p,make(s,random(s,special)));break;
            case 0:ask(s,p,id(4),id(4),'amber-summon',sample(s,[0,1,2,3],3).map(n=>'rare/'+n));break;
        }
    }
}
export function noteAmber(s: State, p: Side, green = 0,e:Events=[]) {
    const q = s.players[p], a = q.myrAmber;
    if(!a)return;
    const last=s.clock.remainingMs[p];
    if(!a.started||a.level===0){q.myrAmber={...a,last};return;}
    const time=a.time+Math.max(0,a.last-last),g=a.green+green;
    q.myrAmber={...a,time:time%80000,green:g%15,last};
    lowerAmber(s,p,Math.floor(time/80000)+Math.floor(g/15),e);
}
function fieldOptions(s: State, p: Side) {
    const q = s.players[p];
    return [s.clock.remainingMs[p] >= 45000 ? 'time' : '', q.resources.GREEN >= 10 ? 'hand' : '', amber(s, p).length >= 4 ? 'fossil' : ''].filter(Boolean);
}
function field(s: State, p: Side, source: string, choice:string,e: Events) {
    switch (choice) {
        case 'time': {
            spendGrayCardTime(s, p, 45000, e);
            addEggs(s, p, 1);
            const advanced=advanceEggs(s,p,e,1);
            const bonus=roll(s,100)<60&&s.clock.remainingMs[p]>=45000;
            if(bonus){spendGrayCardTime(s,p,45000,e);advanceEggs(s,p,e,2);gainResource(s,p,'GREEN',4,id(3),e);}
            myrVisual(s,p,e,id(3),'field-time',{instanceId:source,time:45,cards:1,affected:advanced,bonus:bonus?'GREEN':undefined});
            break;
        }
        case 'hand': {
            spendSupplementalResource(s, p, 'GREEN', 10, e);
            const boosted=s.players[p].hand.filter(dino);
            const buffHand=()=>{for(const c of s.players[p].hand.filter(dino)){c.handAttackBonus=(c.handAttackBonus??0)+1;c.handHealthBonus=(c.handHealthBonus??0)+1;}};
            buffHand();
            const bonus=roll(s,100)<60&&s.players[p].resources.GREEN>=10;
            if(bonus){spendSupplementalResource(s,p,'GREEN',10,e);buffHand();give(s,p,make(s,id(47)));}
            myrVisual(s,p,e,id(3),'field-hand',{instanceId:source,green:10,affected:boosted.length,bonus:bonus?'RESIN':undefined});
            break;
        }
        case 'fossil': {
            for (const c of sample(s, amber(s, p), 4))
                removeGrave(s, p, c, e);
            const r = roll(s, 6) + 1;
            if(r>=5)ask(s,p,id(3),source,'rare',sample(s,[0,1,2,3],2).map(i=>'rare/'+i));
            else give(s,p,egg(s));
            const bonus=roll(s,100)<60;if(bonus)give(s,p,make(s,id(25)));
            myrVisual(s,p,e,id(3),'field-roll',{instanceId:source,amber:4,roll:r,cards:r>=5?0:1,waitingChoice:r>=5,bonus:bonus?'FEAST':undefined});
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
export function beforePhase(_s: State, _m: Unit, _e: Events) {
    return true;
}
const traits: Keyword[] = ['FIRST_STRIKE', 'VIGILANCE', 'UNTAPPABLE', 'ARMOR_PIERCE', 'INFLICT_BLEED'];
export function myrEndure(s:State,m:Unit,e:Events,count=1){
    const uses=Math.min(count,3-(m.myrEndureUses??0));
    if(m.cardId!==id(6)||m.myrSeal||m.health<=0||stats(s,m).health<=0||uses<=0||!unit(s,m.instanceId))return;
    const available=traits.filter(kw=>!m.keywords.includes(kw));
    m.myrEndureUses=(m.myrEndureUses??0)+uses;
    if(uses===1)phaseCreature(s,m.instanceId,e,{turns:1,retryIfBoardFull:true,...(available.length?{grantOnReturn:random(s,available)}:{})});
    else{
        const granted=sample(s,available,uses);
        phaseCreature(s,m.instanceId,e,{turns:1,retryIfBoardFull:true});
        if(s.players[m.ownerId].phasedOut.some(entry=>entry.minion===m))m.myrReturnTraits=granted;
    }
}
export function myrPredator(_s:State,_m:Unit,_e:Events,_triple=false){}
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
            const retaliation=Math.floor(stats(s,victim).attack/4);
            land(s, m, victim, e, stats(s, m).attack);
            if(retaliation>0&&unit(s,m.instanceId))land(s,victim,m,e,retaliation);
            const killed=stats(s,victim).health<=0;
            resolveDeaths(s,e,undefined,'COMBAT');
            if (!killed || kills >= 2 || !unit(s,m.instanceId) || stats(s,m).health<=0)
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
    if (s.myrBusy || t.health <= 0 || !unit(s,t.instanceId))
        return;
    for (const m of both(s)) {
        if (m.cardId !== id(2) || m === t || m.tapped || m.myrSeal || m.myrChase?.turn === s.turnNumber)
            continue;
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
    buff(s,m,0,4,e);
    if (kw.length){
        const granted=random(s,kw);
        if(!m.keywords.includes(granted))m.keywords.push(granted);
    }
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
            myrEndure(s, winner, e, 3);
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
        ask(s,p,id(3),source,'field-action',fieldOptions(s,p));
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
        if(t?.ownerId===foe)job(s,p,{kind:'tail',left:1,target:t.instanceId});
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
                const previousBusy=s.myrBusy,previousSuppress=s.myrSuppressPredators;
                s.myrBusy = true;s.myrSuppressPredators=true;
                try {
                    for (const a of list(s,foe))
                        applyDamage(s, p, source, def.id, ref(a), 2, e);
                }
                finally {
                    if(previousBusy)s.myrBusy=previousBusy;else delete s.myrBusy;
                    if(previousSuppress)s.myrSuppressPredators=previousSuppress;else delete s.myrSuppressPredators;
                }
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
            if(m){
                const attack=stats(s,m).attack;
                for(let i=0;i<6;i++){
                    const enemies=list(s,foe);
                    if(!enemies.length)break;
                    applyStatus(s,p,ref(random(s,enemies)),'bleeding',1,e,attack);
                    resolveDeaths(s,e);
                }
            }
            break;
    }
}
