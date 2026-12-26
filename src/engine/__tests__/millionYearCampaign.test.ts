import { projectStateForSeat } from '../../../server/projection';
import { describe, expect, it } from 'vitest';
import { createCardPractice } from '../cardPractice';
import { getCardDef, getCollectibleCards, getRandomCollectibleCards } from '../cardRegistry';
import { createMatch, dispatchAction } from '../reducer';
import { resolveEffects, resolveDeaths, placeMinionInSlot, gainResource, spendSupplementalResource, applyDamage, emitClockUpdated, addCardToGraveyard, returnPhasedCreatures } from '../effects';
import { myrStart, myrEnd, myrEndure, announceAmberStart, initAmber, eggId, id, advanceEggs, myrBlocks, chooseMyr } from '../millionYearCampaign';
import { canPlayCard, hasKeyword, getTargetRejectionReason } from '../validation';
import { withInstanceManaCost } from '../mana';
import { getEffectiveCreatureStats as stats, getBoardMinions, isBoardSlotOpen } from '../positioning';
import type { GameState, MinionInstance, PlayerId, TargetRef } from '../types';
import type { GameEvent } from '../events';
import src from '../../../docs/million-year-campaign-source.json';
import cards from '../../data/million-year-campaign-cards.json';
import cfg from '../../data/million-year-egg-rules.json';
import {nextInt} from '../rng';
import {createDinosaurEgg} from '../millionYearEggRules';
import {spendGrayCardTime} from '../grayCore';
const token = (x: string) => 'million-year-token-' + x;
const setup = (n = 17) => {
    const state = createCardPractice(id(17), 61)!;
    for (const p of Object.values(state.players)) {
        p.board.fill(null);
        p.field = null;
        p.hand = [];
        p.graveyard = [];
        p.deck = [];
        p.hero.hp = 10;
        p.manaPool.GREEN = p.maxManaPool.GREEN = 50;
        p.manaPool.GRAY = p.maxManaPool.GRAY = 50;
    }
    state.players.player.hand = [{ instanceId: 'cast', cardId: id(n) }];
    state.clock.remainingMs.player = 300000;
    return state;
};
const put = (s: GameState, n: number | string, slot = 0, p: PlayerId = 'player') => placeMinionInSlot(s, p, getCardDef(typeof n === 'string' ? n : id(n)), p + slot, slot);
const target = (m: MinionInstance): TargetRef => ({ kind: 'MINION', instanceId: m.instanceId });
const play = (s: GameState, t?: MinionInstance, slotIndex?: number) => dispatchAction(s, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'cast', target: t && target(t), slotIndex }).state;
const act = (s: GameState, n: number | string, m?: MinionInstance, t?: MinionInstance) => resolveEffects(s, 'player', getCardDef(typeof n === 'number' ? id(n) : n), m?.instanceId ?? 'spell', t && target(t), []);
function pick(s: GameState, key: string) { const pr = s.pendingBoardKeepChoice!.myr!; delete s.pendingBoardKeepChoice; chooseMyr(s, pr, key, []); }
function turn(s: GameState, n = 1) { for (let i = 0; i < n; i++) {
    s.turnNumber += 2;
    myrStart(s, 'player', []);
} }
const die = (s: GameState, m: MinionInstance) => { m.health = 0; resolveDeaths(s, []); };
describe('บันทึกล้านปี • รายการและกฎไข่', () => {
    it('ใช้ ID ตรงกับข้อมูลต้นทางครบ 61 ใบ เพิ่มโทเคนเนื้อสุกอีก 1 ใบจาก Patch 0.10001', () => {
        expect(cards.map(c => c.id).sort()).toEqual([...src.cards.map(c => c.cardId),'million-year-token-ancient-dino-meat-cooked'].sort());
        const selected = new Set(getCollectibleCards().map(c => c.id)), other = new Set(getRandomCollectibleCards().map(c => c.id));
        expect(cards.filter(c => c.collectible)).toHaveLength(48);
        for (const c of cards) {
            expect(getCardDef(c.id).cardSet).toBe('CAMPAIGN');
            expect(selected.has(c.id)).toBe(c.collectible);
            expect(other.has(c.id)).toBe(false);
            expect(c.description.trim().length).toBeGreaterThan(2);
            expect(Object.values(c.manaCost.colored).reduce((x, y) => x + (y ?? 0), 0)).toBe(c.cost);
        }
    });
    it('ไข่ 0/2 สุ่มได้ 22 ตัว รวมสี่ตัวพิเศษและไม่สุ่มเวท', () => {
        expect(getCardDef(eggId)).toMatchObject({ attack: 0, health: 2, cost: 0 });
        expect(new Set(Object.values(cfg.pools).flat()).size).toBe(22);
        for (const [rarity, pool] of Object.entries(cfg.pools))
            for (const key of pool)
                expect(getCardDef(key)).toMatchObject({ rarity, tribe: 'DINOSAUR' });
        const s = setup(), q = s.players.player, results = new Set<string>();
        for (let i = 0; i < 1200; i++) {
            q.hand = [{ cardId: eggId, instanceId: 'egg' + i, myrEgg: { initialTurns: 20, remainingTurns: 1 } }];
            advanceEggs(s, 'player', []);
            results.add(q.hand[0].cardId);
            if (results.size === 22)
                break;
        }
        expect([...results].sort()).toEqual(Object.values(cfg.pools).flat().sort());
    });
    it('นับทุกฝั่งทั้งมือ เด็ค สนาม และหยุดเมื่ออยู่ในสุสาน', () => {
        const s = setup(), p = s.players.player, m = put(s, eggId);
        m.myrEgg = { initialTurns: 5, remainingTurns: 2 };
        p.hand = [{ cardId: eggId, instanceId: 'h', myrEgg: m.myrEgg }];
        p.deck = [{ ...p.hand[0], instanceId: 'd' }];
        const before = { ...p.resources };
        addCardToGraveyard(s, 'player', { ...p.hand[0], instanceId: 'g' }, []);
        myrEnd(s, 'ai', []);
        expect(m.myrEgg?.remainingTurns).toBe(1);
        expect(p.graveyard[0].myrEgg?.remainingTurns).toBe(2);
        expect(p.resources).toEqual(before);
        myrEnd(s, 'player', []);
        for (const c of [p.hand[0], p.deck[0], m])
            expect(c.cardId).not.toBe(eggId);
    });
    it('30 เรียกไข่สองฟอง ใช้ตารางพิเศษ และไม่เปิด ETB ตอนฟัก', () => {
        const s = play(setup(30)), p = s.players.player, ms = getBoardMinions(p);
        expect(ms.length).toBe(2);
        expect(ms[0].myrEgg?.fixedWeights).toBe('MYSTERY_PILE');
        ms[0].myrHatch = id(18);
        advanceEggs(s, 'player', [], 20);
        expect(ms[0].cardId).toBe(id(18));
        expect(p.deck).toHaveLength(0);
    });
});
describe('บันทึกล้านปี • คำสั่งร่าย จ่าย เลือก และรอ', () => {
    it('10 เลือกตอนร่ายผ่าน reducer และเก็บเป้าหมายเดิมโดยไม่แก้ state ต้นทาง', () => {
        const s = setup(10), m = put(s, 8), a = play(s, m);
        expect(s.pendingBoardKeepChoice).toBeUndefined();
        expect(a.pendingBoardKeepChoice?.myr?.kind).toBe('jaw');
        const b = dispatchAction(a, { type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'player', instanceIds: ['wait'] }).state;
        expect(b.pendingBoardKeepChoice).toBeUndefined();
        turn(b, 5);
        expect(b.players.player.board[0]?.attack).toBe(12);
        turn(b);
        expect(b.players.player.board[0]?.attack).toBe(24);
        expect(m.attack).toBe(12);
    });
    it('10 และ 39 ให้ผลแก่ตัวเดิมเท่านั้น', () => {
        const s = setup(), m = put(s, 8);
        act(s, 10, undefined, m);
        pick(s, 'wait');
        turn(s, 5);
        expect(m.attack).toBe(12);
        turn(s);
        expect(m.attack).toBe(24);
        act(s, 39, undefined, m);
        s.players.player.board[0] = null;
        const other = put(s, 19);
        other.instanceId = 'new';
        turn(s);
        expect(other.attack).toBe(3);
    });
    it('11 จ่าย 9 สามครั้งก่อนหมดกำหนดและปิดความสามารถขณะผนึก', () => {
        const s = setup(), m = put(s, 19);
        act(s, 11, undefined, m);
        expect(hasKeyword(m, 'FLYING', s)).toBe(false);
        for (let i = 0; i < 3; i++) {
            turn(s);
            pick(s, 'pay/mana/9/GREEN');
        }
        expect(m.myrSeal).toBeUndefined();
        expect(hasKeyword(m, 'FLYING', s)).toBe(true);
        expect(s.players.player.manaPool.GREEN).toBe(23);
    });
    it('11 requires a single color for each smash and cannot combine two partial pools or forge a cheaper price',()=>{
        const s=setup(),m=put(s,34,0,'ai');act(s,11,undefined,m);
        const p=s.players.ai;for(const k of Object.keys(p.manaPool) as Array<keyof typeof p.manaPool>){p.manaPool[k]=0;p.resources[k]=0;}
        p.manaPool.GREEN=3;p.manaPool.GRAY=3;myrStart(s,'ai',[]);
        expect(s.pendingBoardKeepChoice).toBeFalsy();expect(m.myrSeal).toEqual({hp:6,attempts:2});
        p.manaPool.GREEN=6;myrStart(s,'ai',[]);const prompt=s.pendingBoardKeepChoice!.myr!;
        expect(prompt.options).toContain('pay/mana/6/GREEN');expect(prompt.options).not.toContain('pay/mana/6/GRAY');
        expect(()=>chooseMyr(s,{...prompt,options:['pay/mana/5/GREEN']},'pay/mana/5/GREEN',[])).toThrow();
        expect(m.myrSeal).toEqual({hp:6,attempts:2});
    });
    it('11 Legendary ทุบสามครั้งได้ ส่วนตัวที่ไม่จ่ายตายโดยไม่เปิด Final Trigger', () => {
        const s = setup(), m = put(s, 1);
        act(s, 11, undefined, m);
        for (let i = 0; i < 3; i++) {
            turn(s);
            pick(s, 'pay/mana/6/GRAY');
        }
        expect(m.myrSeal).toBeUndefined();
        act(s, 11, undefined, m);
        for (let i = 0; i < 3; i++) {
            turn(s);
            pick(s, 'pass');
        }
        expect(s.players.player.phasedOut).toHaveLength(0);
        expect(s.players.player.board[0]).toBeNull();
    });
    it('12 ผลักทั้งสองฝ่ายออกฝั่งขวาลงสุสาน', () => {
        const s = setup();
        put(s, 19, 6);
        put(s, 20, 4, 'ai');
        const b = put(s, 19, 1);
        act(s, 12);
        pick(s, 'right');
        expect(s.players.player.board[4]).toBe(b);
        for (const q of Object.values(s.players))
            expect(q.graveyard).toHaveLength(1);
    });
    it('12 Legendary edge stays and surviving nonlegend collides once per step',()=>{
        const s=setup(),legend=put(s,1,6),m=put(s,19,5);
        legend.attack=1;legend.health=legend.maxHealth=20;
        m.attack=2;m.health=m.maxHealth=20;
        act(s,12);pick(s,'right');
        expect(s.players.player.board[6]).toBe(legend);
        expect(s.players.player.board[5]).toBe(m);
        expect(legend.health).toBe(14);expect(m.health).toBe(17);
    });
    it('13 จั่วตามจำนวนจริงและ 33 สับไข่แปดใบเข้าเด็ค', () => {
        const s = setup(), p = s.players.player;
        act(s, 33);
        expect(p.deck).toHaveLength(8);
        act(s, 13);
        expect(p.deck).toHaveLength(4);
        expect(p.hand.length).toBeGreaterThanOrEqual(5);
        expect(p.hand.length).toBeLessThanOrEqual(9);
    });
    it('13 independently rolls 60 percent for every actual draw and adds each successful egg to hand',()=>{
        for(const n of [0,1,2,4])for(let seed=1;seed<=15;seed++){
            const s=setup(13),p=s.players.player;s.rngState=seed;
            p.deck=Array.from({length:n},(_,i)=>({cardId:id(41),instanceId:'draw-'+i}));
            let rng=s.rngState,expected=0;
            for(let i=0;i<n;i++){const rolled=nextInt(rng,100);rng=rolled.nextState;if(rolled.value<60){expected++;rng=createDinosaurEgg(rng).nextState;}}
            const initial=p.hand.length;act(s,13);
            expect(p.hand.filter(c=>c.cardId===eggId)).toHaveLength(expected);
            expect(p.hand).toHaveLength(initial+n+expected);
        }
    });
    it('16 ตรวจใบสังเวยและหยุดทันทีเมื่อออกจากสุสาน', () => {
        const s = setup(16), q = s.players.player;
        expect(canPlayCard(s, 'player', 'cast').valid).toBe(false);
        q.hand.push({ cardId: id(18), instanceId: 'dig' });
        q.graveyard = [{ cardId: id(1), instanceId: 'l' }];
        act(s, 16);
        pick(s, 'hand/1');
        turn(s);
        expect(q.deck[0].myrEgg!.initialTurns).toBeGreaterThanOrEqual(16);
        q.graveyard = [];
        turn(s);
        expect(q.myrJobs).toBeUndefined();
        expect(s.pendingBoardKeepChoice?.myr?.kind).toBe('digStop');
    });
    it('18 เลือกจ่ายแล้วจั่วไข่จริงและฝังสองใบ', () => {
        const s = setup(), m = put(s, 18), p = s.players.player;
        act(s, 18, m);
        expect(p.deck.length).toBe(3);
        const cast = (n: string) => resolveEffects(s, 'player', getCardDef(id(18)), m.instanceId, undefined, [], 0, [{ type: 'MYR', num: 18, mode: n }]);
        cast('FIND');
        pick(s, 'mana');
        expect(p.hand[1].cardId).toBe(eggId);
        expect(p.manaPool.GREEN).toBe(48);
        p.resources.GRAY = 2;
        cast('BURY');
        pick(s, 'resource');
        expect(p.resources.GRAY).toBe(0);
        turn(s, 2);
        expect(p.deck).toHaveLength(4);
    });
    it('31 และ 35 Aura คงผลเมื่ออ่านซ้ำ และหัวหน้าฝูงลงช่องกลางเมื่อว่าง', () => {
        const s = setup(), p = s.players.player;
        act(s, 31);
        expect(getBoardMinions(p).length).toBe(4);
        const m = getBoardMinions(p)[0], x = stats(s, m);
        expect(stats(s, m)).toEqual(x);
        expect(x.attack + x.health).toBe(m.attack + m.health + 3);
        p.board[3] = null;
        turn(s, 3);
        expect(getBoardMinions(p).find(x => x.slotIndex === 3)?.cardId).toBe(id(17));
    });
    it('32 ล็อกช่องว่างและ Tap ตัวที่อยู่ในอีกช่อง', () => {
        const s = setup(), m = put(s, 19, 2, 'ai');
        act(s, 32);
        pick(s, 'pair/1/2');
        turn(s, 2);
        expect(s.players.ai.slotLockedThroughTurn?.[1]).toBe(s.turnNumber + 3);
        expect(m.tapped).toBe(true);
    });
    it('38 ติดตามช่องที่ระบุและ 48 ลดค่าร่ายของการ์ดทั้งสองใบ', () => {
        const s = setup(), m = put(s, 38);
        resolveEffects(s, 'player', getCardDef(m.cardId), m.instanceId, undefined, [], 0, [{ type: 'MYR', num: 38, mode: 'DELAY' }]);
        pick(s, 'foe/2');
        const other = put(s, 8, 2, 'ai');
        turn(s);
        expect(other.health).toBe(9);
        act(s, 48);
        pick(s, 'wait');
        turn(s, 2);
        for (const c of s.players.player.hand.slice(-2))
            expect(withInstanceManaCost(getCardDef(c.cardId), c).cost).toBe(getCardDef(c.cardId).cost - 1);
    });
});
describe('บันทึกล้านปี • การต่อสู้และความสามารถประจำตัว', () => {
    it.each([119000, 120000, 121000])('01 จ่ายเวลาฟื้นเมื่อมีเวลาเพียงพอ %i', ms => {
        const s = setup(), m = put(s, 1);
        s.clock.remainingMs.player = ms;
        m.attack = 21;
        die(s, m);
        if (ms < 120000)
            expect(s.players.player.graveyard.length).toBe(1);
        else
            expect(s.players.player.phasedOut[0]).toMatchObject({ turnsRemaining: 3, minion: { health: 13, attack: 21 } });
        expect(s.clock.remainingMs.player).toBe(ms < 120000 ? ms : ms - 120000);
    });
    it('01 ฆ่าศัตรูให้บัฟแต่ฆ่าพวกเดียวกันไม่ได้บัฟ', () => {
        const s = setup(), m = put(s, 1);
        put(s, 34, 1);
        put(s, 34, 0, 'ai');
        act(s, 1, m);
        expect(m.attack).toBe(17);
    });
    it('02 ทำดาเมจเฉพาะศัตรู ไม่เปิด Predator ใน ETB', () => {
        const s = setup(), m = put(s, 2), a = put(s, 8, 0, 'ai');
        const before=a.health;act(s, 2, m);
        expect(a.health).toBe(before-2);expect(m.myrChase).toBeUndefined();
        expect(m.health).toBe(6);
        m.myrRest = true;
        turn(s);
        expect(m.myrStrike).toBe(true);
        applyDamage(s, 'player', m.instanceId, m.cardId, { kind: 'HERO', playerId: 'ai' }, 1, [], { combatAttack: true });
        expect(m.myrStrike).toBeUndefined();
    });
    it('03 chooses era, can skip, and first cast reduces both pips; Tap asks before charging',()=>{
        const s=play(setup(3)),p=s.players.player;
        myrStart(s,'player',[]);
        pick(s,'pass');
        expect(p.myrDiscount).toBeUndefined();
        myrStart(s,'player',[]);
        for(let seed=1;seed<1000;seed++)if(nextInt(seed,4).value===0){s.rngState=seed;break;}
        pick(s,'spin');
        pick(s,'era/0/accept');
        const def=getCardDef(id(19));
        expect(withInstanceManaCost(def,{coloredManaDiscount:{}},s,'player').cost).toBe(def.cost-2);
        p.resources.GREEN=0;const time=s.clock.remainingMs.player;
        resolveEffects(s,'player',getCardDef(id(3)),p.field!.instanceId,undefined,[],0,[{type:'MYR',num:3,mode:'FIELD'}]);
        expect(s.clock.remainingMs.player).toBe(time);
        expect(s.pendingBoardKeepChoice?.myr?.options).toEqual(['time']);
        pick(s,'time');expect(s.clock.remainingMs.player).toBe(time-45000);
        expect(p.deck).toHaveLength(1);
    });
    it('04 tracks spent resources, clock, levels, and permanently reserves center',()=>{
        const s=setup(4),p=s.players.player;initAmber(s);announceAmberStart(s,[]);
        expect(p.hand).toHaveLength(1);expect(isBoardSlotOpen(p,3)).toBe(false);
        s.clock.remainingMs.player-=125000;emitClockUpdated(s,[]);
        gainResource(s,'player','GREEN',21,'test',[]);
        expect(p.myrAmber).toMatchObject({level:13,green:0,time:5000});
        spendSupplementalResource(s,'player','GREEN',21,[]);
        expect(p.myrAmber).toMatchObject({level:11,green:1,time:5000});
        expect(getBoardMinions(p).map(m=>m.cardId)).toEqual([id(35),id(35)]);
    });
    it('04 zero reward once; next owner start begins next cycle',()=>{
        const s=setup(4),p=s.players.player;initAmber(s);announceAmberStart(s,[]);
        p.myrAmber={...p.myrAmber!,level:1};
        spendGrayCardTime(s,'player',60000,[]);expect(p.myrAmber?.level).toBe(0);
        expect(s.pendingBoardKeepChoice?.myr?.kind).toBe('amber-summon');
        expect(isBoardSlotOpen(p,3)).toBe(false);
        spendGrayCardTime(s,'player',60000,[]);expect(s.myrQueue??[]).toHaveLength(0);
        pick(s,s.pendingBoardKeepChoice!.myr!.options[0]);
        myrStart(s,'ai',[]);expect(p.myrAmber?.level).toBe(0);
        myrStart(s,'player',[]);expect(p.myrAmber?.level).toBe(15);
        expect(isBoardSlotOpen(p,3)).toBe(false);
    });
    it('05 เมื่อเฟสออกจะทำดาเมจ ส่วน 07 ใช้สีของตัวบล็อก', () => {
        const s = setup(), m = put(s, 5), b = put(s, 8, 0, 'ai'), fly = put(s, 7, 1);
        s.clock.remainingMs.ai = 300000;
        s.combat={attackingPlayer:'player',defendingPlayer:'ai',attackers:[m.instanceId,fly.instanceId],
            blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
        myrBlocks(s, { [m.instanceId]: [b.instanceId], [fly.instanceId]: [b.instanceId] }, []);
        expect(hasKeyword(fly, 'ARMOR_PIERCE', s)).toBe(true);
        s.combat=null;
        expect(hasKeyword(fly, 'ARMOR_PIERCE', s)).toBe(false);
        expect(b.health).toBe(s.players.player.phasedOut.length ? 12 - m.attack : 12);
    });
    it('06 Endure works only after surviving real HP damage; up to three times', () => {
        const s=setup(),m=put(s,6),events:GameEvent[]=[];
        for(let i=1;i<=3;i++){
            applyDamage(s,'ai','source','gbr-v2-red-034',target(m),1,events);
            expect(m.myrEndureUses).toBe(i);expect(s.players.player.phasedOut).toHaveLength(1);
            expect(s.players.player.phasedOut[0].grantOnReturn).toBeTruthy();
            returnPhasedCreatures(s,'player',events,'START');
            expect(s.players.player.board[0]).toBe(m);
        }
        applyDamage(s,'ai','source','gbr-v2-red-034',target(m),1,events);
        expect(m.myrEndureUses).toBe(3);expect(s.players.player.phasedOut).toHaveLength(0);
        expect(m.keywords).not.toContain('PREDATOR');
    });
    it('06 forced triple Endure phases exactly once without self-damage and grants three distinct traits immediately upon return',()=>{
        const s=setup(),m=put(s,6),hp=m.health,events:GameEvent[]=[];
        myrEndure(s,m,events,3);expect(m.health).toBe(hp);expect(s.players.player.phasedOut).toHaveLength(1);
        expect(events.filter(e=>e.type==='CREATURE_PHASED_OUT')).toHaveLength(1);
        const traits=[...m.myrReturnTraits!];expect(new Set(traits).size).toBe(3);expect(m.myrEndureUses).toBe(3);
        myrStart(s,'player',events);returnPhasedCreatures(s,'player',events,'START');
        expect(s.players.player.board[0]).toBe(m);expect(m.keywords).toEqual(expect.arrayContaining(traits));expect(m.myrReturnTraits).toBeUndefined();
    });
    it('15 เรียกหกใบ เปิดผลของ 18 และจับคู่โดยไม่เกินช่อง', () => {
        const s = setup();
        act(s, 15);
        expect(s.players.player.deck.length).toBe(3);
        expect(getBoardMinions(s.players.player).length).toBeLessThanOrEqual(6);
    });
    it('21 และ 23 ดวลกับเป้าหมายและตัวติดกัน', () => {
        const s = setup(), a = put(s, 21, 0), b = put(s, 34, 1), c = put(s, 34, 1, 'ai');
        act(s, 21, a, c);
        expect(c.health).toBeLessThanOrEqual(0);
        const power = a.attack;
        act(s, 23, undefined, a);
        expect(b.health).toBeLessThanOrEqual(0);
        expect(a.attack).toBe(power + 1);
    });
    it('40 บุกแล้วบัฟผู้รอด และ 45 ปฏิเสธ Epic', () => {
        const s = setup(), m = put(s, 17), a = put(s, 34, 0, 'ai'), b = put(s, 8, 2, 'ai'), power = m.attack;
        act(s, 40, undefined, a);
        pick(s, 'now');
        expect(m.attack).toBe(power + 1);
        expect(getTargetRejectionReason(s, 'player', getCardDef(id(45)), target(b))).toBeTruthy();
    });
    it.each(['mosasaurus', 'baryonyx', 'megaraptor', 'amargasaurus'])('ตัวพิเศษ %s ทำงานเมื่อลงสนามและตาย', key => {
        const s = setup(), m = put(s, token(key)), b = put(s, 8, 1, 'ai'), p = s.players.player;
        const k = ({ mosasaurus: 'BLUE', baryonyx: 'RED', megaraptor: 'BLACK', amargasaurus: 'YELLOW' } as const)[key as 'mosasaurus'];
        p.resources[k] = 0;
        act(s, m.cardId, m, b);
        if (key === 'amargasaurus')
            expect(p.hero.armor).toBe(6);
        else if (key === 'megaraptor')
            expect(b.statuses.bleeding).toBe(2);
        else
            expect(b.health).toBe(6);
        die(s, m);
        expect(p.resources[k]).toBeGreaterThanOrEqual(8);
    });
});
describe('รายละเอียดกติกาท้ายชีท แถว 71–114', () => {
    it('เร่งเทิร์นของสีเทาลดเฉพาะเวลาที่เหลือ เก็บค่า N แรกทั้งสองฝั่ง', () => {
        const s = setup();
        for (const p of Object.values(s.players))
            p.deck = [{ instanceId: 'egg', cardId: eggId, myrEgg: { initialTurns: 18, remainingTurns: 5 } }];
        resolveEffects(s, 'player', getCardDef(id(33)), 'clock', undefined, [], 0, [{ type: 'GRAY_CLOCK_CONTROL', action: 'ADVANCE_DELAYED' }]);
        for (const p of Object.values(s.players))
            expect(p.deck[0].myrEgg).toEqual({ initialTurns: 18, remainingTurns: 3 });
    });
    it('ไข่ฟักในมือจ่ายค่าร่ายของตัวใหม่เต็มจำนวน และเก็บ instance เดิม', () => {
        const s = setup(), q = s.players.player;
        q.hand = [{ instanceId: 'h', cardId: eggId, myrEgg: { initialTurns: 20, remainingTurns: 1 }, myrHatch: token('mosasaurus'), createdToken: true }];
        advanceEggs(s, 'player', []);
        const c = q.hand[0];
        expect(c.instanceId).toBe('h');
        expect(withInstanceManaCost(getCardDef(c.cardId), c).cost).toBe(16);
        q.manaPool.BLUE = 0;
        expect(canPlayCard(s, 'player', 'h').valid).toBe(false);
    });
    it('ไข่ตายในสนามหยุดนับและไม่ให้ทรัพยากร', () => {
        const s = setup(), q = s.players.player, m = put(s, eggId);
        m.myrEgg = { initialTurns: 17, remainingTurns: 8 };
        const before = { ...q.resources };
        die(s, m);
        myrEnd(s, 'ai', []);
        expect(q.graveyard[0]).toMatchObject({ cardId: eggId, myrEgg: { initialTurns: 17, remainingTurns: 8 } });
        expect(q.resources).toEqual(before);
    });
    it('การคุ้ยครบสิบต้นเทิร์นของเรา นำออกครั้งละหนึ่งและคืนใบที่สังเวยเท่านั้น', () => {
        const s = setup(), p = s.players.player;
        const source = put(s, 18);
        p.graveyard = Array.from({ length: 11 }, (_, i) => ({ cardId: id(1), instanceId: 'old' + i }));
        act(s, 16);
        pick(s, 'slot/0');
        expect(p.graveyard).toHaveLength(12);
        myrStart(s, 'ai', []);
        expect(p.graveyard).toHaveLength(12);
        const resources = { ...p.resources };
        turn(s, 9);
        expect(p.graveyard.some(c => c.instanceId === source.instanceId)).toBe(true);
        expect(p.deck).toHaveLength(9);
        turn(s, 1);
        expect(p.graveyard).toHaveLength(1);
        expect(p.deck.filter(c => c.cardId === eggId)).toHaveLength(10);
        expect(p.deck.some(c => c.instanceId === source.instanceId)).toBe(true);
        expect(p.myrJobs).toBeUndefined();
        expect(p.resources).toEqual(resources);
    });
    it('การคุ้ยสิ้นสุดก่อนกำหนดเมื่อสุสานมีเพียงโอวิแรปเตอร์', () => {
        const s = setup(), p = s.players.player;
        p.hand = [{ cardId: id(18), instanceId: 'only' }];
        act(s, 16);
        pick(s, 'hand/0');
        turn(s);
        expect(p.deck.map(c => c.instanceId)).toEqual(['only']);
        expect(p.graveyard).toHaveLength(0);
        expect(p.myrJobs).toBeUndefined();
    });
    it('หยุดการคุ้ยเมื่อใบที่ใช้หายไป แม้มีสำเนาชื่อเดียวกันอยู่ในสุสาน', () => {
        const s = setup(), p = s.players.player;
        p.hand = [{ cardId: id(18), instanceId: 'first' }];
        act(s, 16);
        pick(s, 'hand/0');
        p.graveyard = [{ cardId: id(18), instanceId: 'copy' }];
        turn(s);
        expect(p.graveyard[0].instanceId).toBe('copy');
        expect(p.deck.length).toBe(0);
        expect(s.pendingBoardKeepChoice?.myr?.kind).toBe('digStop');
    });
});
it('04 เปิดผลโดยไม่กินจำนวนมือเริ่มต้น', () => {
    const ids = Array(39).fill(id(19)).concat(id(4));
    for (const seed of [11, 52, 81, 93, 490]) {
        const { state: s } = createMatch({ playerDeckId: 'local', aiDeckId: 'local', playerDeckCardIds: ids, aiDeckCardIds: ids, seed, aiDifficulty: 'normal' });
        for (const q of Object.values(s.players)) {
            expect(q.myrAmber).toBeDefined();
            expect(q.hand.length).toBe(q.id === s.firstPlayer ? 3 : 4);
            expect([...q.hand, ...q.deck].some(c => c.cardId === id(4))).toBe(false);
        }
    }
});
it('ซ่อนตำแหน่งโอวิแรปเตอร์บนมือจากอีกฝั่ง', () => {
    const s = setup();
    s.players.player.hand.push({ cardId: id(18), instanceId: 'private' });
    act(s, 16);
    expect(projectStateForSeat(s, 'ai').pendingBoardKeepChoice?.myr).toBeUndefined();
    expect(projectStateForSeat(s, 'ai').pendingBoardKeepChoice?.eligibleInstanceIds).toBeUndefined();
    expect(projectStateForSeat(s, 'player').pendingBoardKeepChoice?.myr?.options).toContain('hand/1');
});

it('โอวิแรปเตอร์ใช้ Tap แล้วจ่ายมานาเขียวเพื่อจั่วไข่จริงผ่านคำสั่งเกม',()=>{
    let s=setup(18);
    s=play(s,undefined,2);
    const q=s.players.player,m=q.board[2]!;
    m.summoningSickness=false;
    const mana=q.manaPool.GREEN;
    s=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:m.instanceId,abilityId:'myr-FIND'}).state;
    expect(s.pendingBoardKeepChoice?.myr?.options).toContain('mana');
    s=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['mana']}).state;
    expect(s.players.player.hand[0].cardId).toBe(eggId);
    expect(s.players.player.manaPool.GREEN).toBe(mana-2);
    expect(s.players.player.board[2]?.tapped).toBe(true);
});
it('กรณีการ์ดคุ้ยไข่ ร่ายแล้วเลือกจากมือผ่านคำสั่งเกม',()=>{
    const s=setup(16);
    s.players.player.hand.push({cardId:id(18),instanceId:'dig-target'});
    const a=play(s);
    expect(a.pendingBoardKeepChoice?.myr?.options).toEqual(['hand/0']);
    const b=dispatchAction(a,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['hand/0']}).state;
    expect(b.players.player.myrJobs?.[0]).toMatchObject({kind:'dig',target:'dig-target',left:10});
    expect(b.players.player.graveyard.some(c=>c.instanceId==='dig-target')).toBe(true);
});
