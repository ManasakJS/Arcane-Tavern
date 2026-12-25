import {drawGrokPrimary} from './grokMotion';
import bookSrc from './ledger-book.webp';
import wardSrc from './ledger-ward.webp';
import cardSrc from './armory-card.webp';
import {cubic,ribbon} from './cathedralJudgment';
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
let book:HTMLImageElement|undefined,wardV2:HTMLImageElement|undefined,cardBack:HTMLImageElement|undefined;
let ringCanvas:HTMLCanvasElement|undefined;
const localImage=(src:string)=>{const i=new Image();i.decoding='async';i.src=src;return i;};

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
  book??=localImage(bookSrc);wardV2??=localImage(wardSrc);cardBack??=localImage(cardSrc);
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
  const resolved=events.find((e):e is Extract<GameEvent,{type:'LEDGER_RESOLVED'}>=>e.type==='LEDGER_RESOLVED'&&e.instanceId===cast.instanceId&&e.playerId===cast.playerId);
  if(resolved)return {armor:resolved.armor.map((a,i)=>({...a,id:resolved.id+'-'+i})),draws:Array.from({length:resolved.drawn},()=>({} as {localId?:string}))};
  const index = events.findIndex(event => event.id === cast.id);
  const armor: { id: string; side: 'player' | 'ai'; amount:number }[] = [];
  const draws: { localId?: string }[] = [];
  for (let i=index+1; index>=0 && i<events.length; i++) {
    const event = events[i];
    if (event.type==='SPELL_CAST' || event.type==='CARD_PLAYED') break;
    if (!draws.length && event.type==='ARMOR_GAINED' && event.target.kind==='HERO' &&
        event.sourcePlayerId===cast.playerId && event.amount>0) {
      const side=event.target.playerId;
      if (!armor.some(mark=>mark.side===side)) armor.push({id:event.id,side,amount:event.amount});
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
    ledgerArmorValues:armor.flatMap(({side,amount})=>anchors.hero(side)?[amount]:[]),
    ledgerDeck:anchors.deck?.(cast.playerId)??undefined,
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

const smooth=(v:number)=>{const q=clamp(v,0,1);return q*q*(3-2*q);};
function stamp(ctx:CanvasRenderingContext2D,img:HTMLImageElement|undefined,p:Point,h:number,angle=0,sx=1){
 if(!img?.complete||!img.naturalWidth||h<=0)return;const w=h*img.naturalWidth/img.naturalHeight;
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);ctx.scale(sx,1);ctx.drawImage(img,-w/2,-h/2,w,h);ctx.restore();
}
function light(ctx:CanvasRenderingContext2D,p:Point,r:number,color:string){r=Math.max(1,r);const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r);g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');ctx.fillStyle=g;ctx.fillRect(p.x-r,p.y-r,2*r,2*r);}
function ledgerLabel(ctx:CanvasRenderingContext2D,s:string,p:Point,z:number){ctx.font='900 '+z+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#1a1b25';ctx.lineWidth=4;ctx.strokeText(s,p.x,p.y);ctx.fillStyle='#fff1cc';ctx.fillText(s,p.x,p.y);}
export function drawSevenCities(ctx:CanvasRenderingContext2D,cue:SpellCue,ms:number,reduced:boolean,compact:boolean){
  const lifetime=reduced?390:LEDGER_DURATION_MS;
  if(ms<0||ms>=lifetime)return;
  const vw=ctx.canvas.clientWidth||ctx.canvas.width||960, vh=ctx.canvas.clientHeight||ctx.canvas.height||540;
  const w=Math.min(vw*.98,vh*1.63,Math.max(355,(cue.width??480)*1.35)),h=w*TILE_H/TILE_W;
  const at={x:clamp(cue.at.x,w/2,vw-w/2),y:clamp(cue.at.y,h/2,vh-h/2)};
  warmSevenCities(!compact&&!reduced);
  ctx.save();
  const fade=smooth(ms/250)*(1-smooth((ms-(lifetime-450))/450)),r=Math.min(vw*.36,vh*.40);
  if(!reduced){ctx.globalAlpha=fade;const dark=ctx.createRadialGradient(at.x,at.y,r*.05,at.x,at.y,Math.max(vw,vh)*.75);dark.addColorStop(0,'#88724b50');dark.addColorStop(.6,'#433a32b9');dark.addColorStop(1,'#0b101ced');ctx.fillStyle=dark;ctx.fillRect(0,0,vw,vh);}
  const grok=drawGrokPrimary(ctx,'ledger',at,w,ms,lifetime,reduced,cue);
  const f=Math.floor(ms*.015);
  const high = !reduced && !compact;
  const ready = high ? hdAtlases?.map(img => img.complete && img.naturalWidth === TILE_W * 2 * HD_COLS) ?? [] : [];
  const tile = ledgerFrame(f, high, ready);
  const sprite = tile.page < 0 ? atlas : hdAtlases?.[tile.page];
  if(!grok&&!reduced&&f<FRAMES&&sprite?.complete&&sprite.naturalWidth){
    const atlasOpacity=clamp((FRAMES-f)/5,0,1)*.74,bookBlend=smooth((ms-450)/620);
    // Preserve the original city seals and moving outer ring, cross-fade the
    // old book out separately so the articulated new book is not doubled.
    ctx.globalAlpha=atlasOpacity*(1-bookBlend);
    ctx.drawImage(sprite,tile.x,tile.y,tile.w,tile.h,at.x-w/2,at.y-h/2,w,h);
    if(bookBlend>0&&typeof document!=='undefined'){
      // A cached auxiliary layer gives the outer seal a feathered center
      // instead of a hard elliptical cutout; the main arena is never erased.
      ringCanvas??=document.createElement('canvas');
      const mw=Math.ceil(w),mh=Math.ceil(h);
      if(ringCanvas.width!==mw||ringCanvas.height!==mh){ringCanvas.width=mw;ringCanvas.height=mh;}
      const ring=ringCanvas.getContext('2d');
      if(ring){ring.clearRect(0,0,mw,mh);ring.globalCompositeOperation='source-over';
        ring.drawImage(sprite,tile.x,tile.y,tile.w,tile.h,0,0,mw,mh);
        ring.save();ring.translate(mw/2,mh/2+r*.02);ring.scale(r*.88,r*.72);ring.globalCompositeOperation='destination-out';
        const mask=ring.createRadialGradient(0,0,0,0,0,1);mask.addColorStop(0,'#000');mask.addColorStop(.72,'#000');mask.addColorStop(1,'#0000');ring.fillStyle=mask;ring.fillRect(-1,-1,2,2);ring.restore();
        ctx.globalAlpha=atlasOpacity*bookBlend;ctx.drawImage(ringCanvas,at.x-w/2,at.y-h/2,w,h);}
    }
  } else if(!grok&&!reduced&&f<FRAMES) {
    filigree(ctx,at,w*.16,Math.sin(Math.PI*f/FRAMES)*.7);
  }
  if(!grok&&!reduced){
    const open=smooth((ms-450)/620),turn=smooth((ms-1020)/540),fadeBook=fade*open*(1-smooth((ms-2600)/650)),bookAt={x:at.x,y:at.y+r*.12};
    ctx.globalAlpha=fadeBook;light(ctx,bookAt,r*1.22,'#eac88880');
    // Separate page slices curl around the book spine rather than sliding a static rectangle.
    stamp(ctx,book,bookAt,r*.95*open,-Math.sin(ms*.003)*.035,.68+.32*open);
    if(book?.complete&&book.naturalWidth&&turn>0&&turn<1){
      const ww=r*.95*open*book.naturalWidth/book.naturalHeight,hh=r*.95*open,sw=book.naturalWidth*.43,sh=book.naturalHeight;
      ctx.save();ctx.translate(bookAt.x,bookAt.y);ctx.globalAlpha=fadeBook*.94;
      const twist=Math.cos(turn*Math.PI),slices=compact?9:20;
      for(let j=0;j<slices;j++){const u=j/slices,u2=(j+1)/slices,a=ww*.43*u*twist,b=ww*.43*u2*twist,lift=-Math.sin(turn*Math.PI)*Math.sin(u*Math.PI)*hh*.17;ctx.drawImage(book,book.naturalWidth*.53+j*sw/slices,0,sw/slices,sh,Math.min(a,b),-hh/2+lift,Math.max(.5,Math.abs(b-a)+1),hh*(1-.07*Math.sin(u*Math.PI)));}
      ctx.restore();
    }
    const colors=['#ffe9ac','#61c8ff','#ff6558','#76df97','#f8d157','#c89aff','#bacbe2'];
    for(let i=0;i<7;i++){const a=ms*.0022+i*Math.PI*2/7;const curve=(u:number)=>{const theta=a+u*5.5,rr=r*(.95-.45*u);return{x:at.x+Math.cos(theta)*rr,y:at.y+Math.sin(theta)*rr*.38+r*.2-u*r*.34}};ctx.globalAlpha=fadeBook*.9;ribbon(ctx,curve,1,.72,r*.017,colors[i],compact);}
  }
  for (const [index,p] of (cue.ledgerArmor??[]).entries()) {
    const travel=(ms-(LEDGER_ARMOR_MS-355))/355;
    if(!reduced&&travel>0&&travel<1) {
      const q=smooth(travel),path=(u:number)=>cubic(at,{x:at.x+(index===0?-1:1)*r*.66,y:at.y-r*.45},{x:p.x+(index===0?1:-1)*r*.28,y:p.y-r*.35},p,u),pos=path(q);
      ctx.globalAlpha=Math.sin(Math.PI*travel)*.97;ribbon(ctx,path,q,.55,r*.026,'#ffc96f',compact);light(ctx,pos,r*.22,'#fff3b399');stamp(ctx,wardV2,pos,r*.38,Math.sin(travel*Math.PI)*.25);
    }
    const t=reduced ? ms/390 : (ms-LEDGER_ARMOR_MS)/710;
    if(t<=0||t>=1)continue;
    const a=Math.sin(Math.PI*t),wardR=(compact?27:39)*(1+t*.22);
    if(!reduced&&ward?.complete&&ward.naturalWidth){
      ctx.globalAlpha=a*.96;
      ctx.drawImage(ward,p.x-wardR,p.y-wardR*1.21,wardR*2,wardR*2.42);
    }
    filigree(ctx,p,wardR*.91,a*.75);
    ctx.globalAlpha=a;stamp(ctx,wardV2,p,wardR*1.5,0,.92+.08*Math.cos(t*Math.PI));
    if(cue.ledgerArmorValues?.[index]!==undefined)ledgerLabel(ctx,'+'+cue.ledgerArmorValues[index]+' ARMOR',{x:p.x,y:p.y-wardR*1.1},compact?11:15);
  }
  (cue.ledgerDraws??[]).forEach((resolve,i)=>{
    const t=reduced?ms/390:(ms-(LEDGER_ARMOR_MS+310+i*120))/640;
    if(t<=0||t>=1)return;
    const p=resolve();
    if(!p)return;
    const q=smooth(t),start=cue.ledgerDeck??at,path=(u:number)=>cubic(start,{x:at.x+(i===0?-1:1)*r*.55,y:at.y-r*.58},{x:p.x+(i===0?-1:1)*r*.33,y:p.y-r*.42},p,u),pos=path(q);
    const x=reduced?p.x:pos.x,y=reduced?p.y:pos.y;
    if (reduced) {filigree(ctx,p,14,Math.sin(Math.PI*t)*.68);return;}
    ctx.globalAlpha=Math.sin(Math.PI*t)**.57;ribbon(ctx,path,q,.50,r*.022,'#f9ce87',compact);
    if(cardBack?.complete&&cardBack.naturalWidth){stamp(ctx,cardBack,{x,y},(compact?45:65)*(1-.28*q),Math.sin(q*Math.PI)*(i===0?-.46:.46),.65+.35*Math.abs(Math.cos(q*Math.PI*2)));return;}
    ctx.save();ctx.translate(x,y);ctx.rotate((i===0?-.48:.48)*(1-q));
    ctx.globalAlpha=Math.sin(Math.PI*t)**.57;ctx.lineWidth=1.4;
    ctx.strokeStyle='#ffdc90';ctx.fillStyle='#15374f';
    const cardR=(compact?10:15)*(1-q*.35);
    ctx.beginPath();ctx.roundRect(-cardR,-cardR*1.42,2*cardR,2.84*cardR,cardR*.22);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,-cardR*.64);ctx.lineTo(cardR*.43,0);ctx.lineTo(0,cardR*.64);ctx.lineTo(-cardR*.43,0);ctx.closePath();ctx.stroke();
    ctx.restore();
  });
  ctx.globalAlpha=reduced?Math.sin(Math.PI*ms/lifetime):fade;
  const titleY=Math.max(19,at.y-r*.97);ledgerLabel(ctx,'LEDGER OF THE SEVEN CITIES',{x:at.x,y:titleY},Math.min(26,Math.max(14,vw*.034)));
  ledgerLabel(ctx,'WARD '+(cue.ledgerArmor?.length??0)+' HEROES · DRAW '+(cue.ledgerDraws?.length??0),{x:at.x,y:titleY+22},compact?11:15);
  ctx.restore();
}
