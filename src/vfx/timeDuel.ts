import {drawGrokPrimary} from './grokMotion';
import {drawGrayResult,type GrayResultLine} from './grayResultSummary';
import { drawLegendaryIntro } from './legendaryRefresh';
import type { GameEvent } from '@/engine';
import type { SpellAnchors,SpellCue } from './spellShowcase';
import type { Point } from './types';
import {magicRibbon,magicCurve,magicArrival,temporalVortex,softStep} from './grayMagicMotion';
import {drawGrayV2Sprite,warmGrayV2Cinematic} from './grayV2Cinematic';

export const TIME_DUEL_ID='dec12-gray-033';
export const TIME_DUEL_MS=2850;
export const TIME_DUEL_IMPACT_MS=915;
export type DuelDeckMark={at:Point;count:number};
const W=448,H=320,TAU=2*Math.PI;
export function warmTimeDuel(){}

export function planTimeDuel(cast:Extract<GameEvent,{type:'SPELL_CAST'}>,anchors:SpellAnchors,events:readonly GameEvent[]):SpellCue|undefined{
  const a=anchors.board('player'),b=anchors.board('ai');
  const at=a&&b?{x:(a.x+b.x)*.5,y:(a.y+b.y)*.5}:a??b??anchors.hero(cast.playerId);
  if(!at)return;
  const heroMarks:Point[]=[],deckMarks:DuelDeckMark[]=[],grayResult:GrayResultLine[]=[];
  const drawn={player:0,ai:0};
  let restored=false;
  const start=events.findIndex(e=>e.id===cast.id);
  for(let i=start+1;start>=0&&i<events.length;i++){
    const e=events[i];
    if(e.type==='SPELL_CAST'||e.type==='CARD_PLAYED')break;
    if(restored&&e.type==='CARD_DRAWN')drawn[e.playerId]++;
    if(e.type==='HERO_HP_RESET'){
      const p=anchors.hero(e.playerId);
      grayResult.push(e.playerId==='player'?[`เรา: HP → ${e.hp}`,`You: HP → ${e.hp}`]:[`คู่แข่ง: HP → ${e.hp}`,`Opponent: HP → ${e.hp}`]);
      if(p)heroMarks.push(p);
    }
    if(e.type==='EXILE_TIMELINE_RESTORED'){
      for(const side of ['player','ai'] as const){
        const count=e.returned[side],p=count?anchors.deck?.(side):null;
        if(p&&count>0)deckMarks.push({at:p,count});
        grayResult.push(side==='player'?[`เรา: คืนเด็ค ${count} ใบ`,`You: return ${count} cards to deck`]:[`คู่แข่ง: คืนเด็ค ${count} ใบ`,`Opponent: return ${count} cards to deck`]);
      }
      restored=true;
    }
  }
  if(restored)grayResult.push([`จั่วเพิ่ม: เรา ${drawn.player} · คู่แข่ง ${drawn.ai}`,`Draw: you ${drawn.player} · opponent ${drawn.ai}`]);
  return {kind:'ritual',cinematic:'timeDuel',cardId:TIME_DUEL_ID,at,width:Math.max(a?.width??0,b?.width??0)||445,
    grayResult,duelHeroMarks:heroMarks,duelDeckMarks:deckMarks,signature:'restore',motif:'time',
    glow:'#a3c9ff',accent:'#c1a0f3',core:'#f2ebff',delay:0,scale:1,seed:91231};
}

export function drawTimeDuel(ctx:CanvasRenderingContext2D,cue:SpellCue,elapsed:number,reduced:boolean,compact:boolean){
  const motion=reduced?390:TIME_DUEL_MS,t=elapsed/motion;
  if(t<0)return;
  if(t>=1){drawGrayResult(ctx,cue.grayResult,elapsed,motion,reduced);return;}
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.96,vh*1.27,Math.max(270,(cue.width??445)*1.04)),h=w*H/W;
  const x=Math.max(w*.50,Math.min(vw-w*.5,cue.at.x)),y=Math.max(h*.5,Math.min(vh-h*.5,cue.at.y));
  ctx.save();
  if(!(drawGrokPrimary(ctx,'outtime',{x,y},w,elapsed,motion,reduced,cue)||drawLegendaryIntro(ctx,'dec12-gray-033',t,{x,y,w,h},reduced,!compact,Math.min(1,t*10,(1-t)*6.5)))) {
    ctx.globalAlpha=Math.sin(Math.PI*t)*.52;ctx.strokeStyle='#9cc3eb';ctx.lineWidth=1.4;
    ctx.beginPath();ctx.moveTo(x-w*.06,y+h*.12);ctx.lineTo(x+w*.024,y+h*.011);
    ctx.lineTo(x-w*.026,y-h*.043);ctx.lineTo(x+w*.045,y-h*.14);ctx.stroke();
  }
  const r=Math.min(w*.31,h*.46),fade=Math.min(1,t*7,(1-t)*6);
  warmGrayV2Cinematic();
  if(!reduced){
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=fade*.8;temporalVortex(ctx,r,t,fade*.9,compact,false);
    drawGrayV2Sprite(ctx,'hourglass',0,0,r*.87,Math.PI*softStep(t/.43),1,.94);ctx.restore();
  }
  const q=reduced?t:(t-.23)/.69;
  if(q>0&&q<1){
    for(const [i,p] of (cue.duelHeroMarks??[]).entries()){
      const a=softStep(q),path=magicCurve({x,y},p,(i%2?1:-1)*r*.55);
      if(!reduced){magicRibbon(ctx,path,Math.max(0,a-.39),a,r*.042,fade*Math.sin(Math.PI*q),'#a9dfff',compact?14:22);const head=path(a);drawGrayV2Sprite(ctx,'clock',head.x,head.y,r*.19,a*TAU,1,Math.sin(Math.PI*q)*fade);}
      magicArrival(ctx,p,r*.35,q,fade,'#a7d7fa',compact);
      if(q>.52){ctx.save();ctx.globalAlpha=fade*Math.sin(Math.PI*q);ctx.fillStyle='#e4f8ff';ctx.font=`bold ${Math.max(14,r*.14)}px sans-serif`;ctx.textAlign='center';ctx.shadowColor='#102045';ctx.shadowBlur=5;ctx.fillText('HP → 40',p.x,Math.max(25,p.y-r*.35));ctx.restore();}
    }
    if(!reduced)for(const {at:p,count} of cue.duelDeckMarks??[]){
      for(let j=0;j<Math.min(compact?5:9,count);j++){
        const k=softStep((q-j*.036)/.82),bend=(j%2?1:-1)*r*(.25+j*.06),path=magicCurve({x,y},p,bend);
        magicRibbon(ctx,path,Math.max(0,k-.3),k,r*.026,fade*Math.sin(Math.PI*k),j%2?'#c2a9ef':'#a5deff',compact?12:20);
        const head=path(k);drawGrayV2Sprite(ctx,'ticket',head.x,head.y,r*.14*(.8+.3*Math.sin(Math.PI*k)),k*TAU*.7,1,Math.sin(Math.PI*k)*fade);
      }
      magicArrival(ctx,p,r*.32,q,fade,'#d9c18e',compact);
    }
  }
  ctx.restore();
  drawGrayResult(ctx,cue.grayResult,elapsed,motion,reduced);
}
