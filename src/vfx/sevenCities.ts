import type { GameEvent } from '@/engine';
import type { SpellAnchors, SpellCue } from './spellShowcase';
import type { FxQuality, Point } from './types';

export const LEDGER_ID = 'ex-neutral-036';
export const LEDGER_ARMOR_MS = 1970;
export const LEDGER_DURATION_MS = 3350;
const TILE_W = 384, TILE_H = 216, COLS = 6, FRAMES = 48;
const HD_FRAMES_PER_PAGE = 16, HD_COLS = 4;
let atlas: HTMLImageElement | undefined;
let ward: HTMLImageElement | undefined;
let hdAtlases: HTMLImageElement[] | undefined;

const loadLedgerImage = (name: string) => {
  const img = new Image();
  img.decoding = 'async';
  img.src = import.meta.env.BASE_URL + 'fx/effekseer/' + name;
  return img;
};

/** Device input signals, not window size: resizing a desktop must not lower quality. */
export const isLedgerMobileDevice = (userAgent: string, coarsePointer: boolean,
  touchPoints: boolean, mobileHint = false) =>
  mobileHint || /Android|iPhone|iPad|iPod|Windows Phone|Mobile/i.test(userAgent) ||
  (coarsePointer && touchPoints);

export const prefersLedgerHD = (quality: FxQuality, mobile: boolean, reduced: boolean) =>
  quality === 'high' && !mobile && !reduced;

export function warmSevenCities(high = false) {
  if (typeof Image === 'undefined') return;
  atlas ??= loadLedgerImage('ledger-seven-cities.webp');
  ward ??= loadLedgerImage('ledger-seven-cities-ward.webp');
  if (high) hdAtlases ??= [1, 2, 3].map(n => loadLedgerImage(`ledger-seven-cities-hd-${n}.webp`));
}

/** Both scales use the same frame clock. A missing HD page does not delay the spell. */
export function ledgerFrame(f: number, high: boolean, ready: readonly boolean[]) {
  const page = Math.floor(f / HD_FRAMES_PER_PAGE);
  if (high && ready[page]) {
    const n = f % HD_FRAMES_PER_PAGE, w = TILE_W * 2, h = TILE_H * 2;
    return {page, x:(n % HD_COLS) * w, y:Math.floor(n / HD_COLS) * h, w, h};
  }
  return {page:-1, x:(f % COLS) * TILE_W, y:Math.floor(f / COLS) * TILE_H, w:TILE_W, h:TILE_H};
}

type Cast = Extract<GameEvent, {type:'SPELL_CAST'}>;
export function ledgerResolvedEvents(cast: Cast, events: readonly GameEvent[]) {
  const index = events.findIndex(event => event.id === cast.id);
  const armor: { id: string; side: 'player' | 'ai' }[] = [];
  const draws: { localId?: string }[] = [];
  for (let i=index+1; index>=0 && i<events.length; i++) {
    const event = events[i];
    if (event.type==='SPELL_CAST' || event.type==='CARD_PLAYED') break;
    if (!draws.length && event.type==='ARMOR_GAINED' && event.target.kind==='HERO' &&
        event.sourcePlayerId===cast.playerId && event.amount>0) {
      const side=event.target.playerId;
      if (!armor.some(mark=>mark.side===side)) armor.push({id:event.id,side});
    }
    if (event.type==='CARD_DRAWN' && event.playerId===cast.playerId && draws.length<2) {
      // For the opponent there is only the anonymous hand anchor, never a card or instance ID.
      draws.push(cast.playerId==='player' ? {localId:event.instanceId} : {});
    }
  }
  return {armor,draws};
}

export function planSevenCities(cast:Cast, anchors:SpellAnchors, events:readonly GameEvent[]): SpellCue | undefined {
  const a=anchors.board('player'), b=anchors.board('ai');
  const at=a&&b ? {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5} : a??b??anchors.hero(cast.playerId);
  if(!at)return;
  const {armor,draws}=ledgerResolvedEvents(cast,events);
  return {
    kind:'ritual', cinematic:'sevenCities', cardId:LEDGER_ID, at,
    width:Math.max(a?.width??0,b?.width??0)||480,
    ledgerArmor:armor.flatMap(({side})=>{const p=anchors.hero(side);return p?[p]:[];}),
    ledgerDraws:draws.map(({localId})=>()=>anchors.draw?.(cast.playerId,localId)??null),
    motif:'light', signature:'restore', glow:'#87d9ff', accent:'#ffc972', core:'#fff0b5',
    delay:0, scale:1, seed:71034,
  };
}

const clamp = (n:number, lo:number, hi:number) => Math.max(lo,Math.min(hi,n));
function filigree(ctx:CanvasRenderingContext2D,p:Point,r:number,opacity:number) {
  ctx.globalAlpha=opacity;
  ctx.strokeStyle='#ffe0a0';ctx.lineWidth=1.35;
  for(let i=0;i<7;i++){
    const a=i*2*Math.PI/7-Math.PI/2;
    ctx.beginPath();ctx.arc(p.x,p.y,r,a-.22,a+.22);ctx.stroke();
    ctx.beginPath();ctx.arc(p.x+Math.cos(a)*r*.84,p.y+Math.sin(a)*r*.84,r*.047,0,2*Math.PI);ctx.stroke();
  }
}

export function drawSevenCities(ctx:CanvasRenderingContext2D,cue:SpellCue,ms:number,reduced:boolean,compact:boolean){
  const lifetime=reduced?390:LEDGER_DURATION_MS;
  if(ms<0||ms>=lifetime)return;
  const vw=ctx.canvas.clientWidth||ctx.canvas.width||960, vh=ctx.canvas.clientHeight||ctx.canvas.height||540;
  const w=Math.min(vw*.98,vh*1.63,Math.max(355,(cue.width??480)*1.35)),h=w*TILE_H/TILE_W;
  const at={x:clamp(cue.at.x,w/2,vw-w/2),y:clamp(cue.at.y,h/2,vh-h/2)};
  ctx.save();
  const f=Math.floor(ms*.015);
  const high = !reduced && !compact;
  const ready = high ? hdAtlases?.map(img => img.complete && img.naturalWidth === TILE_W * 2 * HD_COLS) ?? [] : [];
  const tile = ledgerFrame(f, high, ready);
  const sprite = tile.page < 0 ? atlas : hdAtlases?.[tile.page];
  if(!reduced&&f<FRAMES&&sprite?.complete&&sprite.naturalWidth){
    ctx.globalAlpha=clamp((FRAMES-f)/5,0,1);
    ctx.drawImage(sprite,tile.x,tile.y,tile.w,tile.h,at.x-w/2,at.y-h/2,w,h);
  } else if(!reduced&&f<FRAMES) {
    filigree(ctx,at,w*.16,Math.sin(Math.PI*f/FRAMES)*.7);
  }
  for (const p of cue.ledgerArmor??[]) {
    const travel=(ms-(LEDGER_ARMOR_MS-355))/355;
    if(!reduced&&travel>0&&travel<1) {
      ctx.globalAlpha=Math.sin(Math.PI*travel)*.9;
      ctx.strokeStyle='#ffcf76';ctx.lineWidth=compact?1.8:2.7;
      const x=at.x+(p.x-at.x)*travel,y=at.y+(p.y-at.y)*travel;
      ctx.beginPath();ctx.moveTo((at.x+x)/2,(at.y+y)/2);ctx.quadraticCurveTo(x+(p.y-at.y)*.085,y,x,y);ctx.stroke();
    }
    const t=reduced ? ms/390 : (ms-LEDGER_ARMOR_MS)/710;
    if(t<=0||t>=1)continue;
    const a=Math.sin(Math.PI*t),r=(compact?27:39)*(1+t*.22);
    if(!reduced&&ward?.complete&&ward.naturalWidth){
      ctx.globalAlpha=a*.96;
      ctx.drawImage(ward,p.x-r,p.y-r*1.21,r*2,r*2.42);
    }
    filigree(ctx,p,r*.91,a*.75);
  }
  (cue.ledgerDraws??[]).forEach((resolve,i)=>{
    const t=reduced?ms/390:(ms-(LEDGER_ARMOR_MS+310+i*120))/640;
    if(t<=0||t>=1)return;
    const p=resolve();
    if(!p)return;
    const s=1-(1-t)**2, arc=(i===0?-1:1)*Math.sin(Math.PI*t)*(compact?22:45);
    const x=reduced?p.x:at.x+(p.x-at.x)*s+arc, y=reduced?p.y:at.y+(p.y-at.y)*s;
    if (reduced) {filigree(ctx,p,14,Math.sin(Math.PI*t)*.68);return;}
    ctx.save();ctx.translate(x,y);ctx.rotate((i===0?-.48:.48)*(1-s));
    ctx.globalAlpha=Math.sin(Math.PI*t)**.57;ctx.lineWidth=1.4;
    ctx.strokeStyle='#ffdc90';ctx.fillStyle='#15374f';
    const r=(compact?10:15)*(1-s*.35);
    ctx.beginPath();ctx.roundRect(-r,-r*1.42,2*r,2.84*r,r*.22);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,-r*.64);ctx.lineTo(r*.43,0);ctx.lineTo(0,r*.64);ctx.lineTo(-r*.43,0);ctx.closePath();ctx.stroke();
    ctx.restore();
  });
  ctx.restore();
}
