import {describe,it,expect} from 'vitest';
import {dispatchAction,getAllCards,getCardDef,getValidTargetsForCard,getEffectiveCreatureStats,getResourceUpgradeModifiers, type GameState,type GameAction} from '..';
import {buildCardScenario} from '../cardPractice';
import {applyDamage,placeMinionInSlot,resolveEffects,resolveDeaths} from '../effects';
const mono=(c:ReturnType<typeof getCardDef>)=>c.colors.length===1&&c.colors[0]==='WHITE';
const core=getAllCards().filter(c=>!c.retired&&c.collectible&&c.colors.includes('WHITE')&&
  (c.type==='CREATURE'||c.type==='FIELD') && (c.keywords.includes('ETB')||(!c.tofuCampaignRow&&(/ETB|เข้าสนาม|เมื่อลงสนาม/i.test(c.description)||c.effects.length>0))));
const wanted=true;
const missing=['013','019','035','046','048','050','053','056','059','061'].map(n=>'dec11-white-'+n);
const refs=(s:GameState)=>({p:s.players.player,q:s.players.ai,
  a:s.players.player.board[0]!,b:s.players.ai.board[0]!});
const testCard=(id:string,night=true)=>{
 const c=getCardDef(id),s=buildCardScenario(c,13);
 s.timeOfDay=night?'NIGHT':'DAY'; s.dayNightShiftCooldownRounds=0;
 const {p,q,a,b}=refs(s);
 p.hero.hp=20;q.hero.hp=20;s.clock.remainingMs={player:20000,ai:40000};
 for(const m of [a,b]){m.health=4;m.maxHealth=10;m.attack=7;m.armor=0;}
 Object.assign(a.statuses,{burn:2,poison:2,sleep:1,freeze:1,wet:1,bleeding:1,vulnerable:id.endsWith('035')?1:0,weakened:1,laceration:0});
 p.deck=[{cardId:'aegis_archmage',instanceId:'wrong'},{cardId:'dec11-white-002',instanceId:'white'},...p.deck];
 if(id==='dec13-eden-003'||id==='tofu-campaign-048')p.tofuRestPoints=10;
 const action: Extract<GameAction,{type:'PLAY_CARD'}>={type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId,
  ...(c.type==='CREATURE'?{slotIndex:2}:{}),...(c.w7OathCast?{castMode:'w7-oath'}:{}),target:getValidTargetsForCard(s,'player',p.hand[0]!.instanceId)[0]};
 return {s,action,result:dispatchAction(s,action)};
};
describe('White entry effects through the normal play action',()=>{
 it('logs total active cards',()=>{
  console.log('ENTRY_COUNTS',core.length,core.filter(mono).length,core.filter(c=>!mono(c)).map(c=>c.id));
  expect(core.filter(c=>c.type==='CREATURE'&&!c.keywords.includes('ETB')).map(c=>c.id)).toEqual(wanted?[]:missing);
 });
 for (const c of core) it(c.id+' '+c.name,()=>{
  const {s,result:{state:o,events}}=testCard(c.id);
  const {p,q,a,b}=refs(o);const base=refs(s);
  if(!wanted&&missing.includes(c.id)){
    expect(p.board[2]?.cardId).toBe(c.id);
    expect(events.some(e=>e.type==='BATTLECRY_TRIGGERED')).toBe(false);
    expect([a.health,b.health,a.maxHealth,p.hero.maxHp,p.resources.WHITE,p.hand.length,o.timeOfDay,p.whiteResourceHealBonus]).toEqual([4,4,10,base.p.hero.maxHp,8,0,'NIGHT',undefined]);
    expect(p.board.filter(Boolean)).toHaveLength(3);
    expect([a.statuses.burn,a.statuses.poison]).toEqual([2,2]);
    return;
  }
  if(c.type==='CREATURE')expect(events.some(e=>e.type==='BATTLECRY_TRIGGERED')).toBe(true);
  switch(c.id){
    case 'w7-white-001':expect(p.hero.hp).toBe(21);break;
    case 'w7-white-010':expect(p.hero.hp).toBe(24);break;
    case 'w7-white-011':case 'w7-white-012':case 'w7-white-015':case 'w7-white-020':
      expect(p.board[2]?.w7Oath?.reward).toBe(Number(c.id.slice(-3)));break;
    case 'w7-white-021':case 'w7-white-023':case 'w7-white-025':case 'w7-white-030':expect(b.w7Sin).toBe(1);break;
    case 'w7-white-031':case 'w7-white-035':case 'w7-white-040':expect(p.w7?.ring).toBe(1);break;
    case 'dec13-eden-003':case 'tofu-campaign-048':expect(p.tofuRestPoints).toBe(20);break;
    case 'tofu-campaign-022':expect(p.field?.cardId).toBe('tofu-campaign-009');break;
    case 'tofu-campaign-023':expect(p.hand.some(c=>c.cardId==='tofu-campaign-009')).toBe(true);break;
    case 'dec13-eden-031':expect([p.hero.hp,q.hero.hp,getEffectiveCreatureStats(o,a).maxHealth,getEffectiveCreatureStats(o,b).maxHealth]).toEqual([20,20,4,4]);break;
    case 'dec13-eden-035':expect([...p.hand,...p.deck].filter(c=>c.cardId==='dec13-eden-033')).toHaveLength([...base.p.hand,...base.p.deck].filter(c=>c.cardId==='dec13-eden-033').length+2);expect(p.hand).toHaveLength(1);break;
    case 'dawn_chorister':expect(p.hero.hp).toBe(21);break;
    case 'radiant_cleric':expect(a.health).toBe(6);expect(getResourceUpgradeModifiers(o,'player','WHITE').bonusAmount).toBe(2);break;
    case 'celestial_sanctuary_field':expect(o.timeOfDay).toBe('DAY');expect(p.hero.hp).toBe(24);break;
    case 'angelic_guardian':expect(p.hero.maxHp-base.p.hero.maxHp).toBe(1);break;
    case 'archangel_aurelia':expect([a.attack,a.maxHealth,b.attack]).toEqual([8,11,7]);break;
    case 'seraph_lumina':expect([p.hero.maxHp-base.p.hero.maxHp,p.hero.hp]).toEqual([5,30]);break;
    case 'aegis_archmage':expect([p.hero.armor,p.hand.length]).toEqual([3,1]);break;
    case 'sunfang_warden':expect([a.maxHealth,p.hero.armor]).toEqual([11,3]);break;
    case 'ex-white-002':case 'ex-white-005':expect(p.hero.armor).toBe(1);break;
    case 'ex-white-004':expect(a.health).toBe(6);break;
    case 'ex-white-013':expect(p.hand[0]?.instanceId).toBe('wrong');break;
    case 'ex-white-014':expect([p.hero.hp,p.hero.armor]).toEqual([22,1]);break;
    case 'ex-white-015':expect(a.armor).toBe(2);break;
    case 'ex-white-016':case 'ex-white-025':expect(b.timedAttackReductions).toContainEqual(expect.objectContaining({amount:c.id.endsWith('016')?2:3,throughTurn:s.turnNumber+3}));break;
    case 'ex-white-017':expect([a.health,a.statuses.burn,a.statuses.poison]).toEqual([5,1,3]);break;
    case 'ex-white-023':expect([a.maxHealth,b.maxHealth]).toEqual([11,10]);break;
    case 'ex-white-024':expect(a.armor).toBe(3);break;
    case 'ex-white-030':expect([p.hero.armor,p.hand.length]).toEqual([4,1]);break;
    case 'ex-multi-001':expect([a.health,a.armor]).toEqual([6,1]);break;
    case 'ex-multi-008':expect(o.clock.remainingMs.player).toBe(30000);break;
    case 'ex-multi-016':expect(p.phasedOut[0]?.minion.instanceId).toBe(base.a.instanceId);break;
    case 'ex-multi-023':expect([a.health,a.armor]).toEqual([7,1]);break;
    case 'ex-multi-027':expect([b.health,b.statuses.burn]).toEqual([2,1]);break;
    case 'dec11-white-013':expect([p.resources.WHITE,p.whiteResourceHealBonus,q.resources.WHITE]).toEqual([9,1,base.q.resources.WHITE]);break;
    case 'dec11-white-019':expect([a.statuses.burn,a.statuses.poison]).toEqual([1,3]);break;
    case 'dec11-white-028':expect([p.resources.WHITE,p.whiteResourceHealBonus]).toEqual([8,2]);break;
    case 'dec11-white-035':expect([a.health,a.statuses.burn,a.statuses.poison,a.statuses.sleep]).toEqual([10,0,0,0]);break;
    case 'dec11-white-046':expect([p.hero.maxHp-base.p.hero.maxHp,p.hero.hp]).toEqual([4,24]);break;
    case 'dec11-white-048':expect([a.health,b.health]).toEqual([4,2]);break;
    case 'dec11-white-050':expect([a.maxHealth,b.maxHealth]).toEqual([13,10]);break;
    case 'dec11-white-053':expect(o.timeOfDay).toBe('DAY');break;
    case 'core-white-v2-146':expect(p.hero.maxHp-base.p.hero.maxHp).toBe(6);expect(p.hero.hp).toBe(base.p.hero.hp);break;
    case 'core-white-v2-116':expect(o.pendingBoardKeepChoice).toMatchObject({outcome:'WHITE_VIRTUE_MODE',playerId:'ai',casterId:'player'});break;
    case 'core-white-v2-117':expect(a.maxHealth).toBe(base.a.maxHealth+(mono(getCardDef(a.cardId))?2:0));expect(b.maxHealth).toBe(base.b.maxHealth);break;
    case 'core-white-v2-118':{const prior=base.p.deck.filter(c=>c.cardId==='dec11-white-028').length;if(prior)expect(p.hand.find(c=>c.cardId==='dec11-white-028')?.coloredManaDiscount?.WHITE).toBe(2);else expect(p.deck.filter(c=>c.cardId==='dec11-white-028')).toHaveLength(1);break;}
    case 'core-white-v2-018':expect(p.hand).toHaveLength(1);break;
    case 'dec11-white-056':expect(p.resources.WHITE).toBe(base.p.resources.WHITE);expect(p.hand.map(c=>c.cardId)).toEqual(['dec13-eden-033']);break;
    case 'dec11-white-059':expect(p.board.filter(m=>m?.cardId==='dec11-white-058')).toHaveLength(2);break;
    case 'dec11-white-061':expect(p.hand.map(c=>c.instanceId)).toEqual(['white']);break;
    default:throw new Error('Missing assertion: '+c.id);
  }
 });
 it('retains the 049 grounding effect on a wounded Cathedral flyer',()=>{
  const c=getCardDef('dec11-white-049'),s=buildCardScenario(c,13);
  const m=placeMinionInSlot(s,'ai',getCardDef('dec11-white-031'),'wounded flyer',3);
  m.whiteDamageCrestActivated=true;
  expect(getEffectiveCreatureStats(s,m).keywords).toContain('FLYING');
  resolveEffects(s,'player',c,'cast',undefined,[]);
  expect(getEffectiveCreatureStats(s,m).keywords.includes('FLYING')).toBe(!wanted);
  expect(getEffectiveCreatureStats(s,m).maxHealth-m.maxHealth).toBe(2);
 });
});
function castWhite(num:string, setup?:(s:GameState)=>void){
 const cardId='dec11-white-'+num,s=buildCardScenario(getCardDef(cardId),17);
 setup?.(s);
 const i=s.players.player.hand[0]!.instanceId;
 const result=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:i,target:getValidTargetsForCard(s,'player',i)[0]});
 return {s,o:result.state,events:result.events};
}
describe('Other White effects from cast to outcome',()=>{
 it.each([['004','bleeding'],['005','bleeding'],['015','wet'],['030','poison']] as const)('cleanses %s', (n,k)=>{
  const {o}=castWhite(n,s=>{
   const a=s.players.player.hero;
   a.statuses[k]=2;if(n==='015')a.statuses.freeze=1;
   s.players.ai.hero.statuses[k]=2;
  });
  expect(o.players.player.hero.statuses[k]).toBe(0);
  if(n==='015')expect(o.players.player.hero.statuses.freeze).toBe(0);
  expect(o.players.ai.hero.statuses[k]).toBe(2);
 });
 it('clears Burn instead of Bleeding and heals 3 per removed stack',()=>{
  const {o}=castWhite('006',s=>{const h=s.players.player.hero;h.hp=18;h.statuses.burn=3;h.statuses.bleeding=1});
  expect(o.players.player.hero.hp).toBe(27);
  expect(o.players.player.hero.statuses).toMatchObject({burn:0,bleeding:1});
 });
 it.each([['007',12],['009',18]] as const)('heals the chosen character by %s', (n,value)=>{
  const {o}=castWhite(n,s=>{s.players.player.hero.hp=10});
  expect(o.players.player.hero.hp).toBe(10+value);
 });
 it.each([['016',4,0,3],['018',2,4,0]] as const)('damages enemies and heals the correct hero: %s',(n,damage,our,their)=>{
  const {o}=castWhite(n,s=>{
   const {p,q,b}=refs(s);p.hero.hp=q.hero.hp=17;b.health=b.maxHealth=8;b.armor=0;
  });
  const {p,q,b}=refs(o);
  expect([b.health,p.hero.hp,q.hero.hp]).toEqual([8-damage,17+our,17+their]);
 });
 it('keeps Reach permanently but temporary Flying expires at end of turn',()=>{
  for(const [n,key] of [['017','REACH'],['020','FLYING']] as const){
   const {o}=castWhite(n);
   const before=refs(o).a;
   expect(getEffectiveCreatureStats(o,before).keywords).toContain(key);
   const end=dispatchAction(o,{type:'END_TURN',playerId:'player'}).state;
   expect(getEffectiveCreatureStats(end,refs(end).a).keywords.includes(key)).toBe(n==='017');
  }
 });
 it('applies the symmetrical -2 only for this turn',()=>{
  const {o}=castWhite('014',s=>{const {a,b}=refs(s);a.attack=b.attack=7});
  expect([refs(o).a,refs(o).b].map(m=>getEffectiveCreatureStats(o,m).attack)).toEqual([5,5]);
  const end=dispatchAction(o,{type:'END_TURN',playerId:'player'}).state;
  expect([refs(end).a,refs(end).b].map(m=>getEffectiveCreatureStats(end,m).attack)).toEqual([7,7]);
 });
 it('covenant reacts to spell damage even through armor, rewards the other side once',()=>{
  const {o}=castWhite('043',s=>{s.players.player.hero.hp=s.players.ai.hero.hp=20;s.players.ai.hero.armor=8; s.players.ai.hand=[]});
  const {p,q}=refs(o);const target={kind:'HERO',playerId:'ai'} as const;
  applyDamage(o,'player',undefined,'dec11-white-016',target,2,[]);
  expect(o.whiteCovenants).toHaveLength(0);
  expect([p.hero.hp,q.hero.hp,q.hero.armor,q.hand.length]).toEqual([8,32,6,0]);
 });
 it('Arel only delivers its heal, draw and 12 Light on death',()=>{
  const {o}=castWhite('055',s=>{s.players.player.hero.hp=15;});
  const p=o.players.player;const m=p.board.find(b=>b?.cardId==='dec11-white-055')!;
  expect([p.hero.hp,p.hand.length,p.resources.WHITE]).toEqual([15,0,8]);
  const atk=getEffectiveCreatureStats(o,m).attack;
  resolveDeaths(o,[],new Set([m.instanceId]));
  expect([p.hero.hp,p.hand.length]).toEqual([15+atk,4]);
  expect(p.resources.WHITE).toBeGreaterThanOrEqual(20);
 });
 it('Butterfly token is not collectible; Final Trigger adds four in grave and summons two',()=>{
  const {o}=castWhite('062');
  const p=o.players.player;const m=p.board.find(b=>b?.cardId==='dec11-white-062')!;
  expect(getCardDef('dec11-white-064')).toMatchObject({attack:1,health:1,keywords:['FLYING'],collectible:false});
  resolveDeaths(o,[],new Set([m.instanceId]));
  expect(p.graveyard.filter(c=>c.cardId==='dec11-white-064')).toHaveLength(4);
  expect(p.board.filter(c=>c?.cardId==='dec11-white-064')).toHaveLength(2);
  expect(o.players.ai.graveyard.filter(c=>c.cardId==='dec11-white-064')).toHaveLength(0);
 });
});
