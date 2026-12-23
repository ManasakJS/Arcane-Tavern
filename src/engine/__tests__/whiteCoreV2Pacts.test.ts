import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {resolveEffects,healTarget,spendPlayerMana,spendSupplementalResource,settleCoreWhitePacts,placeMinionInSlot,buffCreature,declareCoreWhiteAttack,declareCoreWhiteBlock,applyDamage,startTurn,settleCoreWhiteAttackSentence,declareCoreWhiteWatchedAction,drawCards} from '../effects';
import {getEffectiveCreatureStats} from '../positioning';
import {canActivateAbility,getValidTargetsForCard} from '../validation';
import {dispatchAction} from '../reducer';
const id=(n:number)=>'core-white-v2-'+String(n).padStart(3,'0');
const fixture=()=>{const s=createCardPractice('dec11-white-025',17)!;for(const p of Object.values(s.players)){p.board.fill(null);p.deck=[];p.graveyard=[];p.hand=[];p.hero.hp=20;p.maxManaPool.WHITE=10;p.manaPool.WHITE=10;}return s;};
const use=(s:ReturnType<typeof fixture>,n:number)=>resolveEffects(s,'player',getCardDef(id(n)),'pact'+n,undefined,[]);
describe('White main-set Sin and Virtue',()=>{
 it('W32 accrues exactly two own turns and rewards four Light without altering white mana',()=>{
  const s=fixture(),p=s.players.player,start=p.resources.WHITE;
  use(s,32);settleCoreWhitePacts(s,'player',[]);expect(p.resources.WHITE).toBe(start);
  s.turnNumber++;settleCoreWhitePacts(s,'ai',[]);expect(p.resources.WHITE).toBe(start);
  s.turnNumber++;settleCoreWhitePacts(s,'player',[]);expect(p.resources.WHITE).toBe(start+4);
  settleCoreWhitePacts(s,'player',[]);expect(p.resources.WHITE).toBe(start+4);
 });
 it('W32 punishes actual supplementary or normal Light spend, bypasses armor, and never rewards afterward',()=>{
  const s=fixture(),p=s.players.player; p.hero.armor=10;use(s,32);
  spendPlayerMana(s,'player',{colored:{WHITE:1},generic:0},0,[]);expect(p.hero.hp).toBe(20);
  spendSupplementalResource(s,'player','WHITE',1,[]);expect(p.hero.hp).toBe(16);expect(p.hero.armor).toBe(10);
  const after=p.resources.WHITE;s.turnNumber+=2;settleCoreWhitePacts(s,'player',[]);expect(p.resources.WHITE).toBe(after);
  const normal=fixture();use(normal,32);const r=dispatchAction(normal,{type:'USE_GRAVEYARD_RESOURCE',playerId:'player',color:'WHITE'}).state;
  expect(r.players.player.hero.hp).toBe(18); expect(r.players.player.coreWhitePacts).toHaveLength(0);
 });
 it('W33 tracks only real opponent HP restored by caster, then adds max mana once',()=>{
  const s=fixture(),p=s.players.player;use(s,33);
  healTarget(s,'ai',undefined,{kind:'HERO',playerId:'ai'},3,[]);
  healTarget(s,'player',undefined,{kind:'HERO',playerId:'player'},3,[]);
  expect(p.maxManaPool.WHITE).toBe(10);
  healTarget(s,'player',undefined,{kind:'HERO',playerId:'ai'},1,[]);
  healTarget(s,'player',undefined,{kind:'HERO',playerId:'ai'},2,[]);
  expect(p.maxManaPool.WHITE).toBe(11);expect(p.manaPool.WHITE).toBe(10);
  healTarget(s,'player',undefined,{kind:'HERO',playerId:'ai'},4,[]);expect(p.maxManaPool.WHITE).toBe(11);
 });
 it('W34 fails when spending the last white mana; succeeds after three own turns otherwise',()=>{
  const s=fixture(),p=s.players.player;use(s,34);
  spendPlayerMana(s,'player',{colored:{WHITE:10},generic:0},0,[]);
  s.turnNumber+=4;settleCoreWhitePacts(s,'player',[]);expect(p.maxManaPool.WHITE).toBe(10);
  const t=fixture(),q=t.players.player;use(t,34);
  for(let k=0;k<3;k++){settleCoreWhitePacts(t,'player',[]);if(k<2){expect(q.maxManaPool.WHITE).toBe(10);t.turnNumber+=2;}}
  expect(q.maxManaPool.WHITE).toBe(11);expect(q.manaPool.WHITE).toBe(10);
 });
 it('W80 can destroy only an enemy at most our highest ATK',()=>{
  const s=fixture(),p=s.players.player;const a=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a',0),low=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'low',0),high=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'high',1);
  a.attack=4;low.attack=4;high.attack=5;p.hand=[{cardId:id(80),instanceId:'judgment'}];
  expect(getValidTargetsForCard(s,'player','judgment')).toEqual([{kind:'MINION',instanceId:'low'}]);
  p.board.fill(null);expect(getValidTargetsForCard(s,'player','judgment')).toHaveLength(0);
 });
 it('W137 targets only lowest ATK and counts independent positive increases, not end stats',()=>{
  const s=fixture(),p=s.players.player;const low=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'low',0),high=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'high',1);low.attack=2;high.attack=5;
  p.hand=[{cardId:id(137),instanceId:'spare'},...Array.from({length:4},(_,i)=>({cardId:'dec11-white-025',instanceId:'unit'+i}))];
  expect(getValidTargetsForCard(s,'player','spare')).toEqual([{kind:'MINION',instanceId:'low'}]);
  resolveEffects(s,'player',getCardDef(id(137)),'spare',{kind:'MINION',instanceId:'low'},[]);
  buffCreature(s,low,2,0,false,undefined,[]);buffCreature(s,low,-2,0,false,undefined,[]);expect(p.coreWhitePacts?.[0]?.progress).toBe(2);
  buffCreature(s,high,4,0,false,undefined,[]);expect(p.coreWhitePacts?.[0]?.progress).toBe(2);
  buffCreature(s,low,1,0,true,undefined,[]);expect(p.coreWhitePacts).toHaveLength(0);
  expect(p.hand.filter(c=>c.handAttackBonus===3)).toHaveLength(3);
 });
 it('W138 only checks the next owner turn, heals enemy then rewards peaceful turn',()=>{
  const s=fixture();const a=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a',0);a.attack=2;const hp=a.health;
  use(s,138);expect(s.players.ai.hero.hp).toBe(26);
  declareCoreWhiteAttack(s,'player',['a'],[]);settleCoreWhitePacts(s,'player',[]);expect(a.attack).toBe(2);
  s.turnNumber+=2;settleCoreWhitePacts(s,'player',[]);expect([a.attack,a.health]).toEqual([4,hp+2]);
  const t=fixture(),b=placeMinionInSlot(t,'player',getCardDef('dec11-white-025'),'b',0);b.attack=2;use(t,138);t.turnNumber+=2;declareCoreWhiteAttack(t,'player',['b'],[]);settleCoreWhitePacts(t,'player',[]);expect(b.attack).toBe(2);
 });
 it('W82 punishes own attacks or blocks immediately; otherwise damaged enemies at next owner start',()=>{
  for(const mode of ['attack','block','success']){
    const s=fixture(),a=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a',0),b=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'b',0);
    a.health=a.maxHealth=b.health=b.maxHealth=10;use(s,82);
    if(mode==='attack')declareCoreWhiteAttack(s,'player',['a'],[]);
    if(mode==='block'){s.turnNumber++;s.activePlayer='ai';declareCoreWhiteBlock(s,'player',['a'],[]);s.turnNumber--;}
    expect(a.health).toBe(mode==='success'?10:6);
    s.turnNumber+=2;s.activePlayer='player';startTurn(s,'player',[]);
    expect(b.health).toBe(mode==='success'?6:10);
    expect(s.players.player.coreWhitePacts).toHaveLength(0);
  }
 });
 it('W136 separately judges both sides and wards all creatures including newly summoned',()=>{
  const s=fixture(),a=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a',0),b=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'b',0);a.health=a.maxHealth=b.health=b.maxHealth=10;b.attack=6;
  resolveEffects(s,'player',getCardDef('dec11-white-034'),'ward',undefined,[]);
  expect(s.players.player.coreWhitePacts).toHaveLength(1);expect(s.players.ai.coreWhitePacts).toHaveLength(1);
  settleCoreWhitePacts(s,'player',[]);s.turnNumber++;s.activePlayer='ai';
  const fresh=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'fresh',1);fresh.health=fresh.maxHealth=10;
  applyDamage(s,'ai','x',undefined,{kind:'MINION',instanceId:'fresh'},4,[]);expect(fresh.health).toBe(10);
  declareCoreWhiteAttack(s,'ai',['b'],[]);expect(getEffectiveCreatureStats(s,b).attack).toBe(0);
  settleCoreWhitePacts(s,'ai',[]);expect(s.players.ai.coreWhiteWardThroughTurn).toBeUndefined();
  s.turnNumber+=2;expect(getEffectiveCreatureStats(s,b).attack).toBe(6);
 });
 it('W46 does not block attack but applies extra Tap after combat',()=>{
  const s=fixture(),m=placeMinionInSlot(s,'ai',getCardDef('dec11-white-002'),'judged',0);
  resolveEffects(s,'player',getCardDef(id(46)),'sentence',{kind:'MINION',instanceId:m.instanceId},[]);
  s.turnNumber++;s.activePlayer='ai';declareCoreWhiteAttack(s,'ai',['judged'],[]);
  expect(m.skipUntapOwnerTurns).toBeUndefined();settleCoreWhiteAttackSentence(s,'ai',[]);
  expect(m.tapped).toBe(true);expect(m.skipUntapOwnerTurns).toBe(1);
 });
 it('W81 snapshots highest ATK ties at enemy start and judges each once; no penalty for other creatures',()=>{
  const s=fixture(),a=placeMinionInSlot(s,'ai',getCardDef('dec11-white-002'),'a',0),b=placeMinionInSlot(s,'ai',getCardDef('dec11-white-002'),'b',1),c=placeMinionInSlot(s,'ai',getCardDef('dec11-white-002'),'c',2);
  for(const m of [a,b,c])m.health=m.maxHealth=10;a.attack=b.attack=6;c.attack=4;
  use(s,81);s.turnNumber++;s.activePlayer='ai';startTurn(s,'ai',[]);
  const board=s.players.ai.board;expect(s.players.ai.coreWhitePacts?.[0]?.targetIds).toEqual(['a','b']);
  declareCoreWhiteAttack(s,'ai',['a','c'],[]);expect(board[0]?.health).toBe(6);expect(board[2]?.health).toBe(10);
  declareCoreWhiteWatchedAction(s,'ai','a',[]);expect(board[0]?.health).toBe(6);
  declareCoreWhiteWatchedAction(s,'ai','b',[]);expect(board[1]?.health).toBe(6);
  const hp=s.players.ai.hero.hp;settleCoreWhitePacts(s,'ai',[]);expect(s.players.ai.hero.hp).toBe(hp);
 });
 it('W96 excludes normal and resource draws, punishes first extra card draw and rewards quiet opponent',()=>{
  const s=fixture();for(const p of Object.values(s.players)){p.deck=Array.from({length:6},(_,i)=>({cardId:'dec11-white-025',instanceId:p.id+i}));p.manaPool.WHITE=10;}
  use(s,96);const t=s.turnNumber;s.activePlayer='ai';s.turnNumber=t+1;
  let q=s.players.ai;drawCards(s,'ai',1,[],0,'NORMAL');drawCards(s,'ai',1,[],0,'RESOURCE');expect(q.hero.hp).toBe(20);
  settleCoreWhitePacts(s,'ai',[]);expect(q.hand).toHaveLength(4);
  for(const c of q.hand.slice(2)){const d=getCardDef(c.cardId);expect(d.color).toBe('WHITE');expect(d.cost).toBeLessThanOrEqual(4);expect(['COMMON','RARE']).toContain(d.rarity);expect(d.collectible).toBe(true);}
  s.activePlayer='player';s.turnNumber=t+2;const p=s.players.player;
  drawCards(s,'player',1,[],0,'NORMAL');drawCards(s,'player',2,[]);
  expect(p.hero.hp).toBe(17);expect(p.hand).toHaveLength(2);
  drawCards(s,'player',1,[]);expect(p.hero.hp).toBe(17);expect(p.hand).toHaveLength(3);
  settleCoreWhitePacts(s,'player',[]);expect(p.hand).toHaveLength(3);
 });
 it('W90 independently activates healing Tap and no-Tap Oath; successful and failed Oath affect correct creatures',()=>{
  let s=fixture();const p=s.players.player,d=getCardDef(id(90));p.field={cardId:d.id,instanceId:'church',ownerId:'player',biome:'SANCTUARY',tapped:false,activatedUsedThisTurn:false};p.resources.WHITE=8;
  const a=placeMinionInSlot(s,'player',getCardDef('dec11-white-002'),'high',0),b=placeMinionInSlot(s,'player',getCardDef('dec11-white-002'),'low',1);a.attack=5;b.attack=2;a.health=b.health=1;a.maxHealth=b.maxHealth=8;
  const activate=(state:typeof s,abilityId:string)=>dispatchAction(state,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'church',abilityId}).state;
  s=activate(s,'white-church-heal');expect(s.players.player.field?.tapped).toBe(true);expect(s.players.player.resources.WHITE).toBe(4);expect(s.players.player.board.map(m=>m?.health).slice(0,2)).toEqual([2,2]);
  s=activate(s,'white-church-oath');expect(canActivateAbility(s,'player','FIELD','church','white-church-oath').valid).toBe(false);
  settleCoreWhitePacts(s,'player',[]);expect(s.players.player.board[1]).toMatchObject({attack:3,health:4});
  s.players.player.fieldAbilityUsesThisTurn=undefined;s.players.player.field!.tapped=false;
  s=activate(s,'white-church-oath');declareCoreWhiteAttack(s,'player',['high'],[]);expect(s.players.player.board[0]?.attack).toBe(4);expect(s.players.player.board[1]?.attack).toBe(2);
 });
 it('W85 draws extra only after actual HP recovery on either side in this turn',()=>{
  const s=fixture(),p=s.players.player; p.deck=Array.from({length:5},(_,i)=>({cardId:'dec11-white-025',instanceId:'draw'+i}));
  const cast=()=>resolveEffects(s,'player',getCardDef('glo-dr-05'),'draw-source',undefined,[]);
  cast();expect(p.hand).toHaveLength(1);
  healTarget(s,'ai',undefined,{kind:'HERO',playerId:'ai'},1,[]);
  cast();expect(p.hand).toHaveLength(3);
  s.turnNumber++;s.players.ai.hero.hp=s.players.ai.hero.maxHp;
  healTarget(s,'ai',undefined,{kind:'HERO',playerId:'ai'},3,[]);
  cast();expect(p.hand).toHaveLength(4);
 });
});
