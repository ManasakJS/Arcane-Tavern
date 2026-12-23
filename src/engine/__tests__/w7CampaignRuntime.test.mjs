import {test} from 'vitest';
import assert from 'node:assert/strict';
import {buildCardScenario} from '../cardPractice.ts';
import {getCardDef} from '../cardRegistry.ts';
import {dispatchAction,createMatch} from '../reducer.ts';
import {applyDamageWithArmorAndLaceration} from '../status.ts';
import {placeMinionInSlot,healTarget,applyDamage,resolveDeaths,settleW7Oaths,declareW7Attack,startW7Oath,breakW7Oath} from '../effects.ts';
const hero={kind:'HERO',playerId:'player'};
const ref=m=>({kind:'MINION',instanceId:m.instanceId});
function setup(id){const s=buildCardScenario(getCardDef(id),5);const p=s.players.player;p.board.fill(null);p.hand=[{cardId:id,instanceId:'w7-cast'}];p.manaPool.WHITE=10;p.maxManaPool.WHITE=10;return{s,p}}
const play=(s,opts={})=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'w7-cast',...opts}).state;
const choose=(s,ids)=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:ids}).state;
test('W7 initial state only for W7 deck, no unrelated player resource',()=>{
 const state=createMatch({playerDeckId:'w7-test',playerDeckCardIds:[...Array(10)].map(()=> 'w7-white-001'),playerColors:['WHITE'],aiDeckId:'red_deck',aiDifficulty:'normal',seed:1}).state;
 assert.equal(state.players.player.w7.faith,0);assert.equal(state.players.ai.w7,undefined);
});
test('W7 001 heals actual missing HP and awards Faith once, immutable input',()=>{
 const {s,p}=setup('w7-white-001');p.w7.faith=0;p.hero.hp=38;
 const q=play(s,{slotIndex:1,target:hero});assert.equal(q.players.player.hero.hp,39);assert.equal(q.players.player.w7.faith,1);
 assert.equal(s.players.player.hero.hp,38);assert.equal(s.players.player.w7.faith,0);
 healTarget(q,'player','w7-white-001',hero,1,[]);assert.equal(q.players.player.w7.faith,1);
});
test('W7 002 cleric cannot heal self, heals 3 when ally HP 1',()=>{
 const {s,p}=setup('w7-white-002');
 const a=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'ally',1);a.health=1;
 const q=play(s,{slotIndex:0});const self=q.players.player.board[0];self.summoningSickness=false;
 const act=target=>({type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:self.instanceId,abilityId:'w7-cleric-tap',target});
 assert.throws(()=>dispatchAction(q,act(ref(self))));
 const r=dispatchAction(q,act(ref(a))).state;
 assert.equal(r.players.player.board[1].health,4);assert.equal(r.players.player.board[0].tapped,true);
});
test('W7 004 Miracle spends once, heals, grants one incoming shield; invalid choice is rejected',()=>{
 const {s,p}=setup('w7-white-004');p.w7.faith=2;
 const a=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'ally',1);a.health=1;
 const q=play(s,{target:ref(a),castMode:'w7-miracle'});const m=q.players.player.board[1];
 assert.equal(m.health,4);assert.equal(q.players.player.w7.faith,1);assert.equal(m.w7PreventDamage,2);
 const first=applyDamageWithArmorAndLaceration(m,2,{piercing:true});assert.equal(first.hpDamage,0);
 assert.equal(m.w7PreventDamage,undefined);
 assert.equal(applyDamageWithArmorAndLaceration(m,2).hpDamage,2);
 p.w7.faith=1;assert.throws(()=>play(s,{target:ref(a),castMode:'w7-miracle'}));
});
test('W7 005 distributes healing only once per turn',()=>{
 const {s,p}=setup('w7-white-005');
 const a=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'a',1);a.health=1;
 const b=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'b',2);b.health=1;
 const q=play(s,{slotIndex:5});
 healTarget(q,'player','w7-white-004',ref(a),1,[]);
 assert.equal(q.players.player.board[2].health,2);
 healTarget(q,'player','w7-white-004',ref(a),1,[]);
 assert.equal(q.players.player.board[2].health,2);
});
test('W7 006 shares actual missing HP, Miracle draws once',()=>{
 const {s,p}=setup('w7-white-006');p.hero.hp=38;p.w7.faith=3;
 const a=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'a',1);a.health=1;
 p.deck=[{cardId:'w7-white-001',instanceId:'draw'}];
 const q=play(s,{target:ref(a),castMode:'w7-miracle'});
 assert.equal(q.players.player.hero.hp,40);assert.equal(q.players.player.board[1].health,3);
 assert.equal(q.players.player.w7.faith,1);assert.ok(q.players.player.hand.find(c=>c.instanceId==='draw'));
});
test('W7 007 survives a lethal hit once; Miracle heal occurs only on save',()=>{
 const {s,p}=setup('w7-white-007');p.w7.faith=3;
 const a=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'a',1);a.health=2;
 const q=play(s,{target:ref(a),castMode:'w7-miracle'});const m=q.players.player.board[1];
 assert.equal(m.health,2);applyDamage(q,'ai','test',undefined,ref(m),8,[]);
 assert.equal(m.health,4);assert.equal(m.w7LastMomentHeal,undefined);
 applyDamage(q,'ai','test',undefined,ref(m),8,[]);resolveDeaths(q,[]);
 assert.equal(q.players.player.board[1],null);
});
test('W7 008 the first Faith gain heals a wounded ally once each turn',()=>{
 const {s,p}=setup('w7-white-008');p.w7.faith=0;
 const a=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'a',1);a.health=1;
 p.hero.hp=39;const q=play(s,{slotIndex:5});
 healTarget(q,'player','w7-white-001',hero,1,[]);assert.equal(q.players.player.board[1].health,2);
 assert.equal(q.players.player.w7.faith,1);
 healTarget(q,'player','w7-white-001',hero,1,[]);assert.equal(q.players.player.board[1].health,2);
});
test('W7 009 restores and buffs only creatures actually healed, cleanses one status',()=>{
 const {s,p}=setup('w7-white-009');p.w7.faith=5;
 const a=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'a',0);a.health=1;a.statuses.poison=2;
 const b=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'b',1);b.health=2;
 const c=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'c',2);
 const pending=play(s,{castMode:'w7-miracle'});assert.equal(pending.pendingBoardKeepChoice.outcome,'W7_BUFF');assert.throws(()=>choose(pending,['c']));const q=choose(pending,['a','b']),[x,y,z]=q.players.player.board;
 assert.equal(x.statuses.poison,0);assert.equal(x.attack,3);assert.equal(y.attack,3);assert.equal(z.attack,c.attack);
});
test('W7 010 one-time return has HP 1 and Tap, no entry effect, exiles upon death',()=>{
 const {s,p}=setup('w7-white-010');p.w7.faith=6;p.hero.hp=33;
 p.graveyard=[{cardId:'dec11-white-056',instanceId:'grave-a'},{cardId:'w7-white-001',instanceId:'retired-grave'}];
 const pending=play(s,{slotIndex:4,castMode:'w7-miracle'});assert.equal(pending.pendingBoardKeepChoice.outcome,'W7_RETURN');assert.throws(()=>choose(pending,['forged-id']));assert.throws(()=>choose(pending,['retired-grave']));const q=choose(pending,['grave-a']);const returned=q.players.player.board.find(m=>m?.instanceId==='grave-a');
 assert.equal(q.players.player.hero.hp,37);assert.equal(q.players.player.resources.WHITE,p.resources.WHITE);assert.equal(returned.health,1);assert.equal(returned.tapped,true);assert.equal(returned.soulHarvestSpent,true);
 assert.equal(q.players.player.graveyard.some(c=>c.instanceId==='grave-a'),false);
 applyDamage(q,'ai','test',undefined,ref(returned),7,[]);resolveDeaths(q,[]);
 assert.equal(q.players.player.graveyard.some(c=>c.instanceId==='grave-a'),false);
});
test('W7 011 optional oath accepted, rewards only at next owner-turn end; breaking damages instead',()=>{
 const {s,p}=setup('w7-white-011');
 const q=play(s,{slotIndex:0,castMode:'w7-oath'});const m=q.players.player.board[0];
 assert.ok(m.w7Oath);assert.equal(m.w7Oath.dueTurn,q.turnNumber+2);
 settleW7Oaths(q,'player',[]);assert.equal(m.attack,1);
 q.turnNumber+=2;settleW7Oaths(q,'player',[]);assert.equal(m.attack,2);assert.equal(m.maxHealth,3);assert.equal(m.w7Oath,undefined);
 const r=play(s,{slotIndex:0,castMode:'w7-oath'});const again=r.players.player.board[0];
 declareW7Attack(r,'player',[again.instanceId],[]);assert.equal(again.health,1);assert.equal(again.w7Oath,undefined);
});
test('W7 012 owner attack breaks vow even when another creature attacks',()=>{
 const {s,p}=setup('w7-white-012');const a=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'other',1);
 const q=play(s,{slotIndex:0,castMode:'w7-oath'});const m=q.players.player.board[0];
 declareW7Attack(q,'player',[a.instanceId],[]);
 assert.equal(m.w7Oath,undefined);assert.equal(m.tapped,true);assert.equal(q.players.player.w7.faith,p.w7.faith-1);
});
test('W7 14 shields 5 for an oathbound creature over multiple incoming hits',()=>{
 const {s,p}=setup('w7-white-014');const a=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'a',1);
 startW7Oath(s,a,'SELF_ATTACK',11);
 const q=play(s,{target:ref(a)});const m=q.players.player.board[1];assert.equal(m.w7DamageWard,5);
 assert.equal(applyDamageWithArmorAndLaceration(m,3).hpDamage,0);
 assert.equal(applyDamageWithArmorAndLaceration(m,3).hpDamage,1);assert.equal(m.w7DamageWard,undefined);
});
test('W7 15 dealing damage breaks vow; fulfilling gives First Strike',()=>{
 const {s}=setup('w7-white-015');const q=play(s,{slotIndex:0,castMode:'w7-oath'});const m=q.players.player.board[0];
 applyDamage(q,'player',m.instanceId,m.cardId,{kind:'HERO',playerId:'ai'},3,[]);
 assert.equal(m.w7Oath,undefined);assert.equal(m.timedAttackReductions[0].amount,1);
 const r=play(s,{slotIndex:0,castMode:'w7-oath'});r.turnNumber+=2;settleW7Oaths(r,'player',[]);
 assert.ok(r.players.player.board[0].keywords.includes('FIRST_STRIKE'));assert.equal(r.players.player.board[0].attack,5);
});
test('W7 16 gives one oath to a target and forbids overlapping vows',()=>{
 const {s,p}=setup('w7-white-016');const a=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'a',1);
 const q=play(s,{target:ref(a)});const m=q.players.player.board[1];assert.equal(m.w7Oath.reward,16);
 startW7Oath(s,a,'SELF_ATTACK',11);assert.throws(()=>play(s,{target:ref(a)}));
});
test('W7 17 redirects a maximum of five damage to chosen ally',()=>{
 const {s,p}=setup('w7-white-017');const a=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'a',1);
 const b=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'b',2);
 const q=play(s,{targets:[ref(a),ref(b)]});const m=q.players.player.board[1],n=q.players.player.board[2];
 assert.equal(m.w7Burden.protectorId,'b');applyDamage(q,'ai','test',undefined,ref(m),5,[]);
 assert.equal(m.health,4);assert.ok(n.health<=0);assert.equal(m.w7Burden,undefined);
});
test('W7 19 three separate successful vows draw only once',()=>{
 const {s,p}=setup('w7-white-019');const picks=[0,1,2].map(i=>placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'a'+i,i));
 p.deck=[{cardId:'w7-white-001',instanceId:'draw1'}];
 const q=play(s,{targets:picks.map(ref)});q.turnNumber+=2;settleW7Oaths(q,'player',[]);
 assert.ok(q.players.player.hand.some(c=>c.instanceId==='draw1'));assert.ok(q.players.player.board.slice(0,3).every(m=>m.attack===4&&m.health===6));
});
test('W7 20 fulfills royal oath and grants team buff and Faith',()=>{
 const {s,p}=setup('w7-white-020');const a=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'a',1);
 const q=play(s,{slotIndex:0,castMode:'w7-oath'});q.turnNumber+=2;settleW7Oaths(q,'player',[]);
 assert.equal(q.players.player.board[1].attack,3);assert.equal(q.players.player.w7.faith,Math.min(10,p.w7.faith+3));
});
const sinSetup=id=>{const {s,p}=setup(id);s.players.ai.board.fill(null);const foe=placeMinionInSlot(s,'ai',getCardDef('w7-white-003'),'foe',2);return{s,p,foe}};
test('W7 021 and 023 ETB applies Sin',()=>{for(const id of ['w7-white-021','w7-white-023']){const {s,foe}=sinSetup(id);const q=play(s,{slotIndex:0,target:ref(foe)});assert.equal(q.players.ai.board[2].w7Sin,1)}});
test('W7 022 marks hero damage culprit once',()=>{const {s,p,foe}=sinSetup('w7-white-022');const q=play(s,{slotIndex:0});applyDamage(q,'ai',foe.instanceId,foe.cardId,hero,1,[]);applyDamage(q,'ai',foe.instanceId,foe.cardId,hero,2,[]);assert.equal(q.players.ai.board[2].w7Sin,1)});
test('W7 025 marks and judges only sufficient Sin',()=>{const {s,foe}=sinSetup('w7-white-025');assert.throws(()=>play(s,{slotIndex:0,target:ref(foe),castMode:'judgment'}));foe.w7Sin=1;const q=play(s,{slotIndex:0,target:ref(foe),castMode:'judgment'});assert.equal(q.players.ai.board[2].w7Sin,0);assert.equal(q.players.ai.board[2].skipUntapOwnerTurns,1)});
test('W7 026 marks then judges to draw and heal',()=>{const {s,p,foe}=sinSetup('w7-white-026');p.hero.hp=30;p.deck=[{cardId:'w7-white-001',instanceId:'draw'}];const q=play(s,{target:ref(foe),castMode:'judgment'});assert.equal(q.players.ai.board[2].w7Sin,0);assert.equal(q.players.player.hero.hp,32);assert.ok(q.players.player.hand.some(c=>c.instanceId==='draw'))});
test('W7 027 mercy removes all Sin and heals proportionally',()=>{const {s,p,foe}=sinSetup('w7-white-027');p.hero.hp=30;foe.w7Sin=3;const q=play(s,{target:ref(foe),castMode:'mercy'});assert.equal(q.players.ai.board[2].w7Sin,0);assert.equal(q.players.player.hero.hp,33)});
test('W7 028 marks enemy killing an ally and gains Faith from Judgment once',()=>{const {s,p,foe}=sinSetup('w7-white-028');const a=placeMinionInSlot(s,'player',getCardDef('w7-white-021'),'victim',1);const q=play(s,{slotIndex:0});const events=[];applyDamage(q,'ai',foe.instanceId,foe.cardId,ref(a),4,events);resolveDeaths(q,events);assert.equal(q.players.ai.board[2].w7Sin,2);q.players.player.hand=[{cardId:'w7-white-027',instanceId:'w7-cast'}];q.players.player.manaPool.WHITE=10;const r=play(q,{target:ref(foe),castMode:'judgment'});assert.equal(r.players.player.w7.faith,q.players.player.w7.faith+1)});
test('W7 029 requires preexisting Sin and Faith then exiles',()=>{const {s,p,foe}=sinSetup('w7-white-029');assert.throws(()=>play(s,{targets:[ref(foe)]}));foe.w7Sin=2;p.w7.faith=3;const q=play(s,{targets:[ref(foe)]});assert.equal(q.players.ai.board[2],null);assert.equal(q.players.player.w7.faith,1)});
test('W7 030 ETB and tap Judgment tier 3',()=>{const {s,p,foe}=sinSetup('w7-white-030');foe.w7Sin=2;const q=play(s,{slotIndex:0});assert.equal(q.players.ai.board[2].w7Sin,3);const a=q.players.player.board[0];a.summoningSickness=false;a.enteredBoardAtTurn=-1;const act={type:'ACTIVATE_ABILITY',playerId:'player',instanceId:a.instanceId,sourceKind:'MINION',abilityId:'w7-azrael-judgment',target:ref(foe),xValue:3};const r=dispatchAction(q,act).state;assert.equal(r.players.ai.board[2],null);assert.equal(r.players.player.board[0].tapped,true)});
test('W7 031 rings when played, respects 3 per turn',()=>{const {s,p}=setup('w7-white-031');p.w7.ring=2;p.w7.ringWindow=s.turnNumber;p.w7.ringUsed=2;const q=play(s,{slotIndex:0});assert.equal(q.players.player.w7.ring,3);assert.equal(q.players.player.w7.ringUsed,3)});
test('W7 032 taps and pays mana to ring',()=>{const {s,p}=setup('w7-white-032');const q=play(s,{slotIndex:0});const c=q.players.player.board[0];c.summoningSickness=false;const r=dispatchAction(q,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:c.instanceId,abilityId:'w7-bell-ring'}).state;assert.equal(r.players.player.w7.ring,1);assert.equal(r.players.player.board[0].tapped,true);assert.equal(r.players.player.manaPool.WHITE,q.players.player.manaPool.WHITE-1)});
test('W7 033 +1 only once on Chime 3; 034 buffs and untaps',()=>{const {s,p}=setup('w7-white-034');const m=placeMinionInSlot(s,'player',getCardDef('w7-white-033'),'knight',1);m.tapped=true;p.w7.ring=2;const q=play(s,{target:ref(m)});const a=q.players.player.board[1];assert.equal(a.attack,3);assert.equal(a.health,6);assert.equal(a.tapped,false);q.players.player.w7.ring=2;q.players.player.w7.ringUsed=0;q.players.player.hand=[{cardId:'w7-white-034',instanceId:'w7-cast'}];const r=play(q,{target:ref(m)});assert.equal(r.players.player.board[1].attack,3)});
test('W7 035 ETB Ring triggers its own Chime 3 heal',()=>{const {s,p}=setup('w7-white-035');p.hero.hp=30;p.w7.ring=2;const q=play(s,{slotIndex:0});assert.equal(q.players.player.hero.hp,32)});
test('W7 036 rings 2 crosses 7 to draw',()=>{const {s,p}=setup('w7-white-036');p.w7.ring=6;p.deck=[{cardId:'w7-white-031',instanceId:'draw'}];const q=play(s);assert.equal(q.players.player.w7.ring,1);assert.equal(q.players.player.w7.ringCycle,1);assert.ok(q.players.player.hand.some(c=>c.instanceId==='draw'))});
test('W7 037 replays Chime 3 only in current cycle',()=>{const {s,p}=setup('w7-white-037');p.hero.hp=30;p.w7.ring=3;const m=placeMinionInSlot(s,'player',getCardDef('w7-white-035'),'cantor',1);m.w7LastChime3Cycle=p.w7.ringCycle;const q=play(s,{target:ref(m)});assert.equal(q.players.player.hero.hp,32)});
test('W7 038 trigger heals all friendly units at Chime 5',()=>{const {s,p}=setup('w7-white-031');p.w7.ring=4;const m=placeMinionInSlot(s,'player',getCardDef('w7-white-038'),'seraph',1);m.health=2;const q=play(s,{slotIndex:0});assert.equal(q.players.player.board[1].health,3)});
test('W7 039 crossing 7 returns eligible creature with one life',()=>{const {s,p}=setup('w7-white-039');p.w7.ring=6;const m=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'ally',1);m.health=1;p.graveyard=[{cardId:'dec11-white-002',instanceId:'dead'}];const pending=play(s,{target:ref(m)});const q=choose(pending,['dead']);assert.equal(q.players.player.board[1].health,m.maxHealth);const revived=q.players.player.board.find(c=>c?.instanceId==='dead');assert.equal(revived.health,1);assert.equal(revived.soulHarvestSpent,true)});
test('W7 040 grants Faith at Chime 3 (Chime 3)',()=>{const {s,p}=setup('w7-white-040');p.w7.ring=2;p.w7.faith=0;const q=play(s,{slotIndex:0});assert.equal(q.players.player.w7.faith,2)});
test('W7 040 Chime 7 Revelation marks enemy Sin 2 and Ascension grants Faith and stats',()=>{for(const pick of [2,3]){const {s,p,foe}=sinSetup('w7-white-040');p.w7.ring=6;p.w7.faith=0;const m=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'ally',1);const q=play(s,{slotIndex:0,xValue:pick});if(pick===2)assert.equal(q.players.ai.board[2].w7Sin,2);else {assert.equal(q.players.player.w7.faith,5);assert.equal(q.players.player.board[1].attack,m.attack+2);assert.ok(q.players.player.board[1].tempKeywords.includes('FLYING'))}}});
test('W7 024 marks attacking enemy twice, reduces attack',()=>{const {s,foe}=sinSetup('w7-white-024');s.combat={attackingPlayer:'ai',attackers:[foe.instanceId],blockers:{},blockedSnapshot:{},tricksPassedBy:[]};const q=play(s,{target:ref(foe)});assert.equal(q.players.ai.board[2].w7Sin,2);assert.equal(q.players.ai.board[2].turnAttackReduction.amount,2)});
test('W7 003 and 023 blocking bonuses in combat, no permanent max HP gain',()=>{for(const [id,bonus] of [['w7-white-003',1],['w7-white-023',2]]){
 const {s,p,foe}=sinSetup(id);p.w7.faith=4;foe.w7Sin=1;foe.attack=1;foe.health=10;foe.maxHealth=10;foe.summoningSickness=false;
 const guard=placeMinionInSlot(s,'player',getCardDef(id),'guard',2);guard.summoningSickness=false;
 s.activePlayer='ai';s.turnStep='DECLARE_BLOCKERS';s.combat={attackingPlayer:'ai',defendingPlayer:'player',priorityPlayer:'player',attackers:[foe.instanceId],blockers:{foe:['guard']},tricksPassedBy:[],blockedSnapshot:{}};
 const result=dispatchAction(s,{type:'CONFIRM_BLOCKERS',playerId:'player'});
 assert.ok(result.events.some(e=>e.type==='MINION_BUFFED'&&e.targetInstanceId==='guard'&&e.healthDelta===bonus));
 assert.equal(result.state.players.player.board[2].maxHealth,guard.maxHealth+(result.state.combat?bonus:0));
}});
test('W7 013 heals once when Oath succeeds',()=>{const {s,p}=setup('w7-white-013');const q=play(s,{slotIndex:0});const monk=q.players.player.board[0];monk.health=1;const a=placeMinionInSlot(q,'player',getCardDef('w7-white-011'),'a',1);const b=placeMinionInSlot(q,'player',getCardDef('w7-white-011'),'b',2);startW7Oath(q,a,'SELF_ATTACK',11);startW7Oath(q,b,'SELF_ATTACK',11);q.turnNumber+=2;settleW7Oaths(q,'player',[]);assert.equal(monk.health,Math.min(monk.maxHealth,3));assert.equal(monk.w7OathReactionTurn,q.turnNumber)});
test('W7 018 buffs another ally once per success turn, takes damage when oath breaks',()=>{const {s,p}=setup('w7-white-018');const q=play(s,{slotIndex:0});const commander=q.players.player.board[0];const a=placeMinionInSlot(q,'player',getCardDef('w7-white-011'),'a',1);startW7Oath(q,a,'SELF_ATTACK',11);q.turnNumber+=2;settleW7Oaths(q,'player',[]);assert.equal(q.pendingBoardKeepChoice.outcome,'W7_BUFF');const r=choose(q,['a']);assert.equal(r.players.player.board[1].attack,3);const before=commander.health;const ally=r.players.player.board[1];startW7Oath(r,ally,'SELF_ATTACK',11);breakW7Oath(r,ally,[]);assert.equal(r.players.player.board[0].health,before-2)});

test('W7 038 and 039 queue separate Chime buff and grave return, choose actual targets',()=>{const {s,p}=setup('w7-white-039');p.w7.ring=6;const seraph=placeMinionInSlot(s,'player',getCardDef('w7-white-038'),'seraph',0);const m=placeMinionInSlot(s,'player',getCardDef('w7-white-003'),'ally',1);m.health=1;m.tapped=true;p.graveyard=[{cardId:'dec11-white-002',instanceId:'dead'}];const q=play(s,{target:ref(m)});assert.equal(q.pendingBoardKeepChoice.outcome,'W7_BUFF');assert.equal(q.w7QueuedChoices[0].outcome,'W7_RETURN');const r=choose(q,['ally']);assert.equal(r.players.player.board[1].attack,m.attack+1);assert.equal(r.players.player.board[1].tapped,false);assert.equal(r.pendingBoardKeepChoice.outcome,'W7_RETURN');const t=choose(r,['dead']);assert.equal(t.pendingBoardKeepChoice,undefined);assert.equal(t.players.player.board.find(c=>c?.instanceId==='dead').health,1);assert.equal(s.players.player.graveyard.length,1)});
test('W7 card legitimately acquired during a match initializes only its new owner',()=>{const {s,p}=setup('w7-white-031');delete p.w7;const q=play(s,{slotIndex:0});assert.equal(q.players.player.w7.ring,1);assert.equal(q.players.ai.w7,undefined);assert.equal(s.players.player.w7,undefined)});
test('W7 Mercy clears Sin without triggering successful Judgment bonus',()=>{const {s,p,foe}=sinSetup('w7-white-027');p.hero.hp=40;p.w7.faith=0;foe.w7Sin=3;placeMinionInSlot(s,'player',getCardDef('w7-white-028'),'angel',0);const q=play(s,{target:ref(foe),castMode:'mercy'});assert.equal(q.players.ai.board[2].w7Sin,0);assert.equal(q.players.player.w7.faith,0)});
