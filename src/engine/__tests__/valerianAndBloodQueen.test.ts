import {describe,expect,it} from 'vitest';
import {createMatch,getCardDef,getEffectiveCreatureStats,withInstanceManaCost} from '..';
import {applyDamage,applyStatus,placeMinionInSlot,resolveDeaths,resolveEffects} from '../effects';

const valerian='dec12-black-086', queen='dec13-purple-018';
function game() {
  const {state}=createMatch({playerDeckId:'variant_black_manor',aiDeckId:'green_deck',aiDifficulty:'normal',seed:38});
  Object.assign(state,{phase:'PLAYING',activePlayer:'player',turnStep:'MAIN_1',timeOfDay:'DAY'});
  state.players.player.board.fill(null);
  return state;
}
describe('Valerian in the sun',()=>{
  it('applies three sunlight stacks and preserves externally sourced stacks across a night-to-day cycle',()=>{
    const s=game(); const m=placeMinionInSlot(s,'player',getCardDef(valerian),'prince',0);
    expect(m.statuses.burn).toBe(3);
    const t={kind:'MINION',instanceId:m.instanceId} as const;
    applyStatus(s,'ai',t,'burn',2,[]);
    expect(m.statuses.burn).toBe(5);
    const effects=(timeOfDay:'DAY'|'NIGHT')=>resolveEffects(s,'player',getCardDef(valerian),'time',undefined,[],0,[{type:'SET_TIME_OF_DAY',timeOfDay,force:true}]);
    effects('NIGHT');
    expect(m.statuses.burnStacks?.map(stack=>stack.sourcePlayerId)).toEqual(['ai','ai']);
    effects('DAY');effects('DAY');
    expect(m.statuses.burnStacks?.filter(stack=>stack.sunlight)).toHaveLength(3);
    expect(m.statuses.burn).toBe(5);
    expect(m.statuses.innateVulnerable).toBe(true);
  });
  it('normal Burn can ignite or be cleansed without consuming the three ongoing sunlight stacks',()=>{
    const s=game(); const m=placeMinionInSlot(s,'player',getCardDef(valerian),'prince',0);
    const t={kind:'MINION',instanceId:m.instanceId} as const;
    applyStatus(s,'ai',t,'burn',2,[]);
    resolveEffects(s,'player',getCardDef(valerian),'cleanse',t,[],0,[{type:'REMOVE_CREATURE_STATUS',status:'burn',amount:'ALL'}]);
    expect(m.statuses.burn).toBe(3);
    const ev:Parameters<typeof applyStatus>[5]=[];
    applyStatus(s,'ai',t,'burn',4,ev);
    expect(m.statuses.burn).toBe(3);
    expect(ev).toContainEqual(expect.objectContaining({type:'STATUS_EVOLVED',fromStatus:'burn',stacks:4,totalStacks:3}));
  });
  it('ordinary death exiles it, but explicitly suppressing the trigger leaves a grave copy',()=>{
    for(const suppress of [false,true]) {
      const s=game();const m=placeMinionInSlot(s,'player',getCardDef(valerian),'prince',0);
      const ev:Parameters<typeof resolveDeaths>[1]=[];
      resolveDeaths(s,ev,new Set([m.instanceId]),'COMBAT',suppress?new Set([m.instanceId]):undefined);
      expect(ev.some(x=>x.type==='MINION_DIED')).toBe(true);
      expect(ev.some(x=>x.type==='FINAL_TRIGGER_FIRED')).toBe(!suppress);
      expect(s.players.player.graveyard.some(c=>c.instanceId==='prince')).toBe(suppress);
      expect(s.players.player.exiledCards?.some(c=>c.instanceId==='prince')??false).toBe(!suppress);
    }
  });
});
describe('Rotten Blood Queen',()=>{
  it('uses owner missing maximum HP, clamps to zero, and removes conditional stats and keywords when healed',()=>{
    const s=game(), p=s.players.player, d=getCardDef(queen);
    const card={cardId:queen,instanceId:'queen',fixedManaPip:undefined};
    p.hero.hp=13; p.hero.maxHp=44;
    expect(withInstanceManaCost(d,card,s,'player').manaCost.colored.BLACK).toBe(9);
    expect(withInstanceManaCost(d,card,s,'ai').manaCost.colored.BLACK).toBe(40);
    const m=placeMinionInSlot(s,'player',d,'queen',0);
    expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:19,maxHealth:19,keywords:expect.arrayContaining(['REACH','LIFELINK'])});
    p.hero.hp=15;
    expect(getEffectiveCreatureStats(s,m).keywords).toContain('LIFELINK');
    p.hero.hp=16;
    expect(getEffectiveCreatureStats(s,m).keywords).not.toContain('LIFELINK');
    p.hero.hp=20;
    expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:19,maxHealth:19});
    p.hero.hp=21;
    expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:12,maxHealth:19});
    p.hero.hp=25;
    expect(getEffectiveCreatureStats(s,m).maxHealth).toBe(19);
    p.hero.hp=26;
    expect(getEffectiveCreatureStats(s,m).maxHealth).toBe(12);
    p.hero.hp=3;
    expect(withInstanceManaCost(d,card,s,'player').cost).toBe(0);
  });
  it('heals half of actual HP damage rounded down, at 10 or below and not from another source',()=>{
    const s=game(), p=s.players.player;
    p.hero.hp=10;
    placeMinionInSlot(s,'player',getCardDef(queen),'queen',0);
    const target={kind:'HERO',playerId:'ai'} as const;
    const e:Parameters<typeof applyDamage>[6]=[];
    s.players.ai.hero.armor=2;
    expect(applyDamage(s,'player','queen',queen,target,7,e)).toBe(5);
    expect(p.hero.hp).toBe(12);
    applyDamage(s,'player','queen',queen,target,4,e);
    expect(p.hero.hp).toBe(12);
    p.hero.hp=6;
    applyDamage(s,'player','other','dawn_squire',target,4,e);
    expect(p.hero.hp).toBe(6);
  });
});
