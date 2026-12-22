import {describe,expect,it,vi} from 'vitest';
import { dispatchAction, getCardDef, type GameEvent, type PlayerId } from '@/engine';
import { createCardPractice } from '@/engine/cardPractice';
import { placeMinionInSlot } from '@/engine/effects';
import { HYDRA_GOD_SANCTUARY, planGreenSpell } from '../greenSpellFx';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime, drawSpellMotion } from '../spellMotion';

const slot=(side:PlayerId,index:number)=>({ x:100+index*50,y:side==='player'?450:200 });
const positions={
  slot,
  owner:()=>undefined,
  board:(side:PlayerId)=>({...slot(side,3),width:390}),
  field:()=>({x:49,y:355}),
  hero:(side:PlayerId)=>({x:450,y:side==='player'?550:95}),
  deck:(side:PlayerId)=>({x:590,y:side==='player'?550:110}),
  target:()=>({x:765,y:180}),
};
const findCast=(batch:readonly GameEvent[])=>batch.find(e=>e.type==='SPELL_CAST')!;
const cast=(id:string,playerId:PlayerId='player'):Extract<GameEvent,{type:'SPELL_CAST'}>=>({
  type:'SPELL_CAST',id:'cast',instanceId:'source',playerId,cardId:id,
});

describe('Green cast anchors and bespoke material profiles',()=>{
  it('stages exactly two friendly arrivals for a nearly full stampede and none if unavailable',()=>{
    const id='dec13-green-009';
    const state=createCardPractice(id,52)!;
    state.players.player.board.fill(null);
    for(let i=0;i<5;i++)placeMinionInSlot(state,'player',getCardDef('dawn_squire'),'busy-'+i,i);
    const {events}=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:state.players.player.hand[0].instanceId});
    const [cue]=planSpellShowcase(getCardDef(id),findCast(events),positions,events);
    const actual=events.filter((e):e is Extract<GameEvent,{type:'MINION_SUMMONED'}>=>e.type==='MINION_SUMMONED'&&e.playerId==='player');
    expect(actual).toHaveLength(2);
    expect(cue.green).toEqual({kind:'stampede',marks:actual.map((e,i)=>({at:slot('player',e.slotIndex),rank:i}))});
    expect(cue.impact).toBeUndefined();
    const [unresolved]=planSpellShowcase(getCardDef(id),cast(id),positions);
    expect(unresolved.green?.marks).toEqual([]);
  });
  it('anchors Web to its selected enemy, never the other row/hero, and hides an unresolved hit',()=>{
    const id='dec13-green-022', s=createCardPractice(id,9)!;
    s.players.ai.board[0]=null;
    placeMinionInSlot(s,'ai',getCardDef('dec13-green-002'),'flier',0);
    const { events }=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId,
      target:{kind:'MINION',instanceId:'flier'}});
    expect(planSpellShowcase(getCardDef(id),findCast(events),positions,events)).toMatchObject([{at:{x:765,y:180},green:{kind:'web',marks:[]}}]);
    expect(planGreenSpell(cast(id),positions,[])).toEqual([]);
  });
  it('anchors the field at the card and only illustrates allied hydras that actually arrive',()=>{
    const s=createCardPractice(HYDRA_GOD_SANCTUARY,79)!;
    const {events}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId});
    const field=events.find(e=>e.type==='FIELD_PLAYED')!;
    const arrived=events.filter((e):e is Extract<GameEvent,{type:'MINION_SUMMONED'}>=>e.type==='MINION_SUMMONED'&&e.playerId==='player'&&e.cardId==='dec11-grn-hydra-one-head');
    expect(arrived).toHaveLength(3);
    const [cue]=planGreenSpell(field,positions,events)!;
    expect(cue.at).toEqual(positions.field());
    expect(cue.green?.marks.map(m=>m.at)).toEqual(arrived.map(e=>slot('player',e.slotIndex)));
  });
  it('illustrates only actual G111 +1/+1 or +2/+2 buffs, never hero healing',()=>{
    const id='glo-ctl-grn-12', s=createCardPractice(id,73)!;
    s.players.player.hero.hp=s.players.player.hero.maxHp;
    const play=()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId});
    for(const resources of [3,6]){
      s.players.player.resources.GREEN=resources;
      const a=play();
      const buffs=a.events.filter(e=>e.type==='MINION_BUFFED'&&e.playerId==='player');
      expect(buffs.length).toBeGreaterThan(0);
      expect(buffs.every(e=>e.type==='MINION_BUFFED'&&e.attackDelta===resources/3&&e.healthDelta===resources/3)).toBe(true);
      const cue=planGreenSpell(findCast(a.events),positions,a.events)?.[0];
      expect(cue?.green?.marks).toHaveLength(buffs.length);
      expect(cue?.green?.healed).toBeUndefined();
      expect(a.state.players.player.hero.hp).toBe(s.players.player.hero.hp);
      s.players.player.hero.hp-=7;
    }
  });
  it.each(['005','006','007','008','009','020','022','012'])('draws finite coordinates for %s at every quality tier',n=>{
    const id='dec13-green-'+n;
    const event=n==='012'?{type:'FIELD_PLAYED' as const,id:'cast',playerId:'player' as const,instanceId:'source',cardId:id,biome:'FOREST' as const}:
      {...cast(id),target:{kind:'MINION' as const,instanceId:'selected'}};
    const [cue]=planGreenSpell(event,positions,[event])!;
    const calls:string[]=[];
    const ctx=new Proxy({},{get:(_obj,key)=>{
      if(key==='createRadialGradient')return ()=>({addColorStop:vi.fn()});
      return (...args:unknown[])=>{
        if(args.some(a=>typeof a==='number'&&!Number.isFinite(a)))throw Error('non-finite '+String(key));
        calls.push(String(key));
      };
    }}) as CanvasRenderingContext2D;
    drawSpellMotion(ctx,cue,150,'high',false,false);
    drawSpellMotion(ctx,cue,500,'high',false,false);
    const detail=calls.length;expect(detail).toBeGreaterThan(6);
    calls.length=0;
    drawSpellMotion(ctx,cue,150,'low',false,true);
    drawSpellMotion(ctx,cue,500,'low',false,true);
    expect(calls.length).toBeGreaterThan(5);
    calls.length=0;
    drawSpellMotion(ctx,cue,150,'low',true,true);
    expect(calls).not.toContain('drawImage');
    expect(calls.filter(c=>c==='ellipse')).toHaveLength(1);
    expect(spellMotionLifetime(cue,true)).toBe(390);
  });
});
