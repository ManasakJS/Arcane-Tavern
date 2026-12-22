import type { GameEvent, PlayerId } from '@/engine';
import type { Point } from './types';
import type { SpellAnchors, SpellCue } from './spellShowcase';
import { greenLegendaryDuration } from './greenLegendaryNative';
import { drawEffekseerLayer, prepareEffekseerLayer, type EffekseerLayer } from './effekseerSprites';

export const HYDRA_GOD_SANCTUARY = 'dec13-green-012';
export type GreenKind = 'spore'|'hunt'|'meat'|'tiger'|'stampede'|'sanctuary'|'sting'|'web'|'fertilizer';
type GreenEvent = Extract<GameEvent,{type:'FIELD_PLAYED'|'SPELL_CAST'}>;
type GreenMark = { at: Point; rank?: 0|1|2 };
export type GreenArt = { kind:GreenKind; marks:GreenMark[]; healed?:boolean };
type GreenAnchors = Pick<SpellAnchors,'hero'|'board'|'deck'|'draw'|'target'> & {
  slot?: (side:PlayerId,index:number)=>Point|null;
  field?: (id:string)=>Point|null;
};

const kinds: Readonly<Record<string,GreenKind>> = {
  'ccr-green-112':'sting','ccr-green-148':'stampede','ccr-green-086':'hunt','glo-ctl-grn-08':'web','ccr-green-123':'tiger','ccr-green-126':'meat',
  'dec13-green-005':'spore','dec13-green-006':'hunt','dec13-green-007':'meat',
  'dec13-green-008':'tiger','dec13-green-009':'stampede',[HYDRA_GOD_SANCTUARY]:'sanctuary',
  'dec13-green-020':'sting','dec13-green-022':'web','glo-ctl-grn-12':'fertilizer',
};
const colors: Record<GreenKind,readonly [string,string,string]> = {
  spore:['#65b531','#d3ec50','#feffcf'], hunt:['#579662','#aaca81','#f1dfb8'],
  meat:['#bf613b','#edae61','#ffefd4'], tiger:['#ba7839','#ffbf58','#fff0c4'],
  stampede:['#448d59','#a6dc8d','#f9ffdc'], sanctuary:['#328961','#6be4b2','#f3fff1'],
  sting:['#bb772f','#f7c34b','#fffaac'], web:['#536b79','#a8d8d3','#f0ffff'],
  fertilizer:['#4b843a','#b0dd49','#fffcce'],
};
const layers: Record<GreenKind,EffekseerLayer> = {
  spore:'grain-thorn',hunt:'named-roots',meat:'restore',tiger:'grain-gold',
  stampede:'growth',sanctuary:'named-roots',sting:'grain-gold',web:'ward',fertilizer:'growth',
};

function eventsFor(event:GreenEvent,batch:readonly GameEvent[]) {
  const i=batch.findIndex(e=>e.id===event.id);
  if(i<0)return [];
  const found:GameEvent[]=[];
  for(const next of batch.slice(i+1)){
    if(next.type==='SPELL_CAST'||next.type==='CARD_PLAYED'||next.type==='FIELD_PLAYED'||next.type==='FINAL_TRIGGER_FIRED')break;
    found.push(next);
  }
  return found;
}

export function planGreenSpell(event:GreenEvent, a:GreenAnchors, batch:readonly GameEvent[]):SpellCue[]|undefined {
  const kind=kinds[event.cardId];
  if(!kind)return;
  if((kind==='sanctuary')!==(event.type==='FIELD_PLAYED'))return;
  const row=a.board(event.playerId), hero=a.hero(event.playerId);
  const deck=a.deck?.(event.playerId)??row??hero;
  const art:GreenArt={kind,marks:[]};
  const resolved=eventsFor(event,batch);
  const target=event.type==='SPELL_CAST' ?
    (event.target ?? event.targets?.[0]) : undefined;
  let at:Point|null|undefined, from:Point|null|undefined;
  let family:SpellCue['kind']='growth', signature:SpellCue['signature']='bloom';
  if(kind==='spore'||kind==='web'||kind==='sting'){
    at=target?.kind==='MINION'?a.target(target):null;
    if(event.cardId==='glo-ctl-grn-08'){
      art.marks=resolved.flatMap(e=>{
        if(e.type!=='STATUS_APPLIED'||e.status!=='bleeding'||e.sourcePlayerId!==event.playerId)return [];
        const p=a.target(e.target);return p?[{at:p}]:[];
      });
      at=art.marks[0]?.at??row??hero;
    }
    from=hero??row;
    family=kind==='sting'?'bolt':'veil';
    signature=kind==='sting'?'impact':'bind';
  }else if(kind==='meat'){
    at=hero??row;from=deck;
    signature='restore';
  }else if(kind==='hunt'||kind==='tiger'){
    at=deck;from=row??hero;
    if(kind==='tiger'){
      const draw=resolved.find(e=>e.type==='CARD_DRAWN'&&e.playerId===event.playerId);
      const p=draw&&draw.type==='CARD_DRAWN' ? a.draw?.(event.playerId,draw.instanceId) : null;
      if(p)art.marks.push({at:p});
    }
    family='ritual';signature='insight';
  }else if(kind==='fertilizer'){
    at=row??hero;family='wave';signature='bloom';
    art.marks=resolved.flatMap(e=>{
      if(e.type!=='MINION_BUFFED'||e.playerId!==event.playerId||e.attackDelta!==e.healthDelta||![1,2].includes(e.attackDelta))return [];
      const p=a.target({kind:'MINION',instanceId:e.targetInstanceId});return p?[{at:p}]:[];
    });
    if(hero&&resolved.some(e=>e.type==='HEALING_DONE'&&e.sourcePlayerId===event.playerId&&
      e.sourceCardId===event.cardId&&e.target.kind==='HERO'&&e.target.playerId===event.playerId&&e.amount>0)){
      art.healed=true;from=hero;
    }
  }else{
    at=(kind==='sanctuary'&&a.field?.(event.instanceId))||row||hero;
    family='ritual';signature='invoke';
    const expected=3;
    const arrivals=resolved.filter((e):e is Extract<GameEvent,{type:'MINION_SUMMONED'}>=>e.type==='MINION_SUMMONED'&&e.playerId===event.playerId&&e.isToken&&
      (kind!=='sanctuary'||e.cardId==='dec11-grn-hydra-one-head')).slice(0,expected);
    art.marks=arrivals.flatMap((e,i)=>{
      const p=a.slot?.(event.playerId,e.slotIndex)??a.target({kind:'MINION',instanceId:e.instanceId});
      return p?[{at:p,rank:Math.min(i,2) as 0|1|2}]:[];
    });
  }
  if(!at)return [];
  const [glow,accent,core]=colors[kind];
  const seed=[...event.id].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);
  return [{kind:family,at,from:from??undefined,width:family==='wave'?row?.width:undefined,
    accent,glow,core,signature,seed,scale:1,delay:0,motif:'vine',cardId:event.cardId,
    ...(kind==='sting'&&{impact:'hit' as const}),green:art}];
}

export const greenMotionLifetime = (kind:GreenKind) => kind==='stampede'?1390:kind==='sanctuary'?1320:kind==='web'?995:kind==='sting'?805:1010;
const PI2=Math.PI*2;
const cap=(n:number)=>Math.max(0,Math.min(1,n));
const inOut=(x:number)=>{x=cap(x);return x*x*(3-2*x);};
const smooth=(x:number)=>Math.sin(Math.PI*cap(x));
const mix=(x:number,y:number,p:number)=>x+(y-x)*p;
const rng=(seed:number,i:number,j:number)=>{
  const n=Math.imul(seed^(i*1979+j*6151),2246822519);
  return ((n^(n>>>15))>>>0)/4294967296;
};
const ring=(c:CanvasRenderingContext2D,p:Point,rx:number,ry:number,ink:string,a:number,w=1.4)=>{
  if(a<.009)return;
  c.globalAlpha=cap(a);c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.ellipse(p.x,p.y,Math.max(1,rx),Math.max(1,ry),0,0,PI2);c.stroke();
};
const line=(c:CanvasRenderingContext2D,p:Point,q:Point,ink:string,a:number,w=1.35)=>{
  if(a<.009)return;
  c.globalAlpha=cap(a);c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.stroke();
};
const haze=(c:CanvasRenderingContext2D,p:Point,r:number,color:string,a:number)=>{
  if(a<.015)return;
  const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
  g.addColorStop(0,color);g.addColorStop(.26,color+'98');g.addColorStop(1,color+'00');
  c.fillStyle=g;c.globalAlpha=cap(a);c.fillRect(p.x-r,p.y-r,r*2,r*2);
};
const fleck=(c:CanvasRenderingContext2D,p:Point,r:number,a:number,angle:number,color:string)=>{
  if(a<.009)return;
  c.save();c.globalAlpha=cap(a);c.fillStyle=color;c.translate(p.x,p.y);c.rotate(angle);c.beginPath();
  c.moveTo(-r*1.15,0);c.quadraticCurveTo(0,-r*.72,r*1.34,0);c.quadraticCurveTo(0,r*.73,-r*1.15,0);c.fill();c.restore();
};
const specks=(c:CanvasRenderingContext2D,q:SpellCue,p:Point,t:number,n:number,r:number,up:number)=>{
  for(let i=0;i<n;i++){
    const delay=rng(q.seed,i,1)*.37,v=(t-delay)/(1-delay);if(v<=0||v>=1)continue;
    const angle=rng(q.seed,i,2)*PI2, k=rng(q.seed,i,3), spread=(.18+k*.82)*r*(.16+v);
    fleck(c,{x:p.x+Math.cos(angle)*spread,y:p.y+Math.sin(angle)*spread*.47-v*up},
      .7+k*2.2,smooth(v)*(.31+k*.51),angle+v*4,i%3===0?q.core:q.accent);
  }
};
const atlas=(c:CanvasRenderingContext2D,layer:EffekseerLayer,p:Point,t:number,w:number,h:number,small:boolean,a=.93,angle=0)=>
  drawEffekseerLayer(c,layer,t,p.x,p.y,w,h,a,angle,small,!small);
export function warmGreenSpell(id:string|undefined,light:boolean){
  const k=id?kinds[id]:undefined;if(!k)return;
  if(!light||k!=='stampede'&&k!=='sanctuary')prepareEffekseerLayer(layers[k]);
  if(k==='stampede'||k==='sanctuary')prepareEffekseerLayer('grain-thorn');
  if(k==='tiger')prepareEffekseerLayer('named-roots');
}

function beast(c:CanvasRenderingContext2D,p:Point,r:number,rank:number,f:number,gait:number,ink:string,edge:string,dir=1){
  c.save();c.translate(p.x,p.y);c.scale(dir*r,r);
  c.globalAlpha=f;c.fillStyle=ink;c.strokeStyle=edge;c.lineWidth=.036;
  c.beginPath();
  if(rank===0){
    // Branching-antler stag, high shoulders and a narrow raised muzzle.
    c.moveTo(-.91,-.07);c.quadraticCurveTo(-.57,-.55,.24,-.29);c.lineTo(.52,-.62);c.lineTo(.83,-.58);
    c.lineTo(.99,-.43);c.lineTo(.72,-.31);c.lineTo(.5,.02);c.quadraticCurveTo(-.1,.28,-.78,.17);c.closePath();
  }else if(rank===1){
    // Stooped boar with high bristles and a separate tusk cut into the profile.
    c.moveTo(-.96,.17);c.quadraticCurveTo(-.83,-.50,-.32,-.41);
    c.lineTo(-.14,-.51);c.lineTo(-.06,-.38);c.lineTo(.10,-.47);c.lineTo(.24,-.30);
    c.lineTo(.62,-.23);c.lineTo(.89,-.02);c.lineTo(.97,.10);c.lineTo(.43,.23);c.closePath();
  }else{
    // Low leaping cat, shoulders, upturned tail and pointed ear.
    c.moveTo(-.78,.08);c.bezierCurveTo(-1.21,.12,-1.23,-.38,-.96,-.6);c.quadraticCurveTo(-1.05,-.34,-.72,-.18);
    c.quadraticCurveTo(-.28,-.42,.38,-.19);c.lineTo(.57,-.34);c.lineTo(.60,-.56);c.lineTo(.74,-.37);
    c.lineTo(.91,-.30);c.lineTo(1.04,-.12);c.lineTo(.55,.08);c.quadraticCurveTo(.09,.23,-.71,.22);c.closePath();
  }
  c.fill();c.stroke();
  c.strokeStyle=edge;c.lineWidth=.095;
  const feet=rank===0?.72:rank===1?.47:.36;
  for(let i=0;i<4;i++){
    const x=i<2?-.65+(i*.19):.33+((i-2)*.17), swing=Math.sin(gait+i*2.8);
    line(c,{x,y:.09},{x:x+swing*.39,y:.29+feet*.30},edge,f*.76,.073);
    line(c,{x:x+swing*.39,y:.29+feet*.30},{x:x+swing*.57,y:feet-.1*Math.abs(swing)},edge,f*.74,.054);
  }
  if(rank===0){
    c.lineWidth=.07;c.strokeStyle=edge;c.beginPath();c.moveTo(.61,-.54);c.quadraticCurveTo(.54,-.89,.25,-1.04);
    c.moveTo(.51,-.77);c.lineTo(.30,-.74);c.lineTo(.10,-.92);
    c.moveTo(.60,-.64);c.quadraticCurveTo(.81,-.85,.85,-1.00);c.moveTo(.76,-.84);c.lineTo(.98,-.80);c.stroke();
  }
  if(rank===1)line(c,{x:.67,y:.13},{x:.95,y:-.01},edge,f,.068);
  fleck(c,{x:.72,y:rank===0?-.49:rank===1?-.055:-.24},.052,f,0,'#fffbd7');
  c.restore();
}
function root(c:CanvasRenderingContext2D,p:Point,r:number,t:number,a:number,ink:string){
  for(let i=0;i<7;i++){
    const k=(i-3)/3,d=Math.abs(k),dx=k*r*inOut(t);
    c.globalAlpha=cap(a*(1-d*.36));c.strokeStyle=ink;c.lineWidth=2.3-d;
    c.beginPath();c.moveTo(p.x,p.y+6);c.quadraticCurveTo(p.x+dx*.43,p.y+d*r*.34,p.x+dx,p.y-5*d);c.stroke();
    if(i%2===0)line(c,{x:p.x+dx*.69,y:p.y+d*r*.16},{x:p.x+dx*1.04,y:p.y+d*r*.28},ink,a*.7,1.1);
  }
}

export function drawGreenSpell(c:CanvasRenderingContext2D,q:SpellCue,elapsed:number,small:boolean,reduced:boolean,authoredBackground=false){
  const a=q.green;if(!a)return;
  const {kind,marks}=a,p=q.at;
  const t=elapsed/(reduced?390:kind==='sanctuary'?greenLegendaryDuration('sanctuary-arrival',greenMotionLifetime(kind)):greenMotionLifetime(kind));
  if(t<0||t>=1)return;
  c.save();c.lineCap='round';c.lineJoin='round';
  if(reduced){
    if(marks.length){
      for(const {at} of marks)ring(c,at,23,12,q.accent,smooth(t)*.66);
    }else ring(c,p,29,16,q.accent,smooth(t)*.63);
    c.restore();return;
  }
  const f=smooth(t);
  const size=small?54:72;
  if(kind==='stampede'||kind==='sanctuary'){
    const sanctuary=kind==='sanctuary';
    const portal={x:p.x,y:p.y+8};
    if(!authoredBackground){
      aura(c,q,portal,t,size,sanctuary?.56:.43);
      if(!small)atlas(c,layers[kind],portal,t,152,124,small,.65);
      ring(c,portal,size*(.46+t*.35),size*.21,q.accent,f*(marks.length?.54:.24),1.6);
    }
    if(sanctuary&&!authoredBackground){
      // Three stone arches rise, while authentic spawn markers branch to placements.
      const archT=inOut(t/.32),w=size*.8;
      c.save();c.translate(p.x,p.y+12);c.scale(archT,archT);c.globalAlpha=f*.83;c.strokeStyle=q.accent;
      for(let i=-1;i<=1;i++){
        const x=i*w*.56;
        c.lineWidth=i===0?3:1.65;c.beginPath();c.moveTo(x-w*.40,4);c.lineTo(x-w*.35,-w*.35);
        c.quadraticCurveTo(x-w*.25,-w*.61,x,-w*.74);c.quadraticCurveTo(x+w*.24,-w*.63,x+w*.35,-w*.35);
        c.lineTo(x+w*.40,4);c.stroke();
        line(c,{x:x-w*.41,y:7},{x:x+w*.41,y:7},q.core,f*.55,2.2);
      }
      c.restore();
    }
    for(let i=0;i<marks.length;i++){
      const m=marks[i], travel=(t-.045-i*.12)/.66;
      if(travel<=0||travel>=1.0)continue;
      const land=inOut(travel/.73), rank=m.rank??i;
      const sign=m.at.x<p.x?-1:1, departure={x:p.x-sign*(sanctuary?size*.21:size*.35),y:p.y+size*.09};
      const front={x:mix(departure.x,m.at.x,land),y:mix(departure.y,m.at.y,land)-Math.sin(Math.PI*land)*(sanctuary?size*.3:size*.57)};
      if(sanctuary){
        for(let j=0;j<(small?3:7);j++){
          const h=j/(small?2:6), k=Math.max(0,land-h*.36);
          const twig={x:mix(departure.x,m.at.x,k),y:mix(departure.y,m.at.y,k)-Math.sin(Math.PI*k)*size*.3};
          fleck(c,twig,4-h*2.7,smooth(travel)*(1-h*.65),0,j%2?q.glow:q.core);
        }
      }else{
        const opacity=smooth(travel)*.89;
        for(let j=0;j<(small?1:3);j++){
          const paw={x:mix(departure.x,m.at.x,cap(land-j*.12-.12)),y:mix(departure.y,m.at.y,cap(land-j*.12-.12))+13};
          ring(c,paw,13-j*2,5,q.accent,opacity*(.46-j*.09),1.1);
        }
        beast(c,front,size*(small?.35:.48)*(1-rank*.14),rank,opacity,travel*23,q.glow,q.core,sign);
      }
      if(travel>.53){
        const j=(travel-.53)/.47;
        atlas(c,'grain-thorn',m.at,j,small?75:111,small?62:87,small,.91);
        root(c,m.at,size*.38,j,smooth(j)*.82,q.accent);
        specks(c,q,m.at,j,small?4:11,size*.66,size*.32);
        ring(c,m.at,15+34*j,8+9*j,q.core,smooth(j)*.84,1.4);
      }
    }
  }else if(kind==='spore'){
    const x=p.x,y=p.y+13;
    const stem=inOut(t/.36), capY=y-37*stem, w=29*stem;
    atlas(c,'grain-thorn',{x,y:capY},t,small?116:176,small?88:137,small,.77);
    c.globalAlpha=f*.78;c.strokeStyle=q.core;c.lineWidth=2.5;c.beginPath();
    c.moveTo(x,y);c.quadraticCurveTo(x-8,y-17*stem,x,capY-2);c.stroke();
    c.fillStyle=q.glow;c.strokeStyle=q.accent;c.lineWidth=1.7;c.beginPath();c.moveTo(x-w,capY);
    c.bezierCurveTo(x-w*.75,capY-w*.86,x+w*.50,capY-w*1.16,x+w,capY);
    c.quadraticCurveTo(x,capY+w*.24,x-w,capY);c.fill();c.stroke();
    for(let i=0;i<(small?5:11);i++){
      const v=(i/(small?4:10)-.5)*1.9;
      fleck(c,{x:x+v*w*.73,y:capY-(.11+(.32*(1-Math.abs(v))))*w},
        1+Math.abs(Math.sin(i*2.3))*2,f*.68,i*.7,q.core);
    }
    specks(c,q,{x,y:capY},t,small?13:29,size,48);
  }else if(kind==='hunt'||kind==='tiger'){
    const tiger=kind==='tiger', origin=q.from??{x:p.x-size*1.3,y:p.y-size*.42};
    const route=Math.min(size*2.5,Math.max(size*.9,Math.abs(p.x-origin.x))), n=tiger?3:7;
    const approach=inOut((t-.055)/.53), direction=p.x<origin.x?-1:1;
    const animal={x:p.x-direction*route*(1-approach),y:p.y-19-Math.sin(Math.PI*approach)*size*.47};
    if(t<.70)beast(c,animal,size*(tiger?.61:.52),2,smooth(t/.70)*.83,t*21,q.glow,q.core,direction);
    if(tiger){
      for(let i=0;i<3;i++){
        const u=cap((t-.19-i*.09)*2.1);if(u<=0||u>=1)continue;
        const dx=(i-1)*19,j={x:p.x+dx-25+37*u,y:p.y-30+40*u};
        line(c,{x:j.x-12*direction,y:j.y+8},{x:j.x+10*direction,y:j.y-16},q.core,smooth(u)*.83,2.75);
      }
      for(const m of marks){
        const v=cap((t-.63)/.37);
        if(v<=0||v>=1)continue;
        const h={x:mix(p.x,m.at.x,inOut(v)),y:mix(p.y,m.at.y,inOut(v))-35*Math.sin(v*Math.PI)};
        haze(c,h,small?20:29,q.accent,smooth(v)*.45);fleck(c,h,7,smooth(v)*.92,-.38,q.core);
      }
    }else{
      for(let i=0;i<n;i++){
        const u=cap((t-.14-i*.048)/.49);if(u<=0||u>=1)continue;
        const angle=i*2.39+t*1.3, rad=(1-inOut(u))*(46+i*6), yLift=Math.sin(u*Math.PI)*25;
        const pos={x:p.x+Math.cos(angle)*rad,y:p.y+Math.sin(angle)*rad*.45-yLift};
        fleck(c,pos,5,smooth(u)*.89,angle,i%2===0?'#e7b196':q.core);
      }
    }
    aura(c,q,p,t,size,.46);
    if(t>.32)atlas(c,tiger?'grain-gold':'named-roots',p,(t-.32)/.68,small?87:132,small?69:108,small,.84);
    if(!small)specks(c,q,p,t,14,size*.85,40);
  }else if(kind==='meat'){
    const orbit={x:p.x,y:p.y-12};
    atlas(c,'restore',orbit,t,small?103:145,small?94:125,small,.83);
    haze(c,orbit,size*.73,q.accent,f*.42);
    for(let i=0;i<(small?4:8);i++){
      const angle=i*PI2/(small?4:8)-t*4.1,k=(1-inOut(t))*37;
      fleck(c,{x:p.x+Math.cos(angle)*k,y:p.y+Math.sin(angle)*k*.72-t*17},4.7,f*.76,angle,q.core);
    }
    ring(c,orbit,21+20*t,13+9*t,q.accent,f*.73,2);
  }else if(kind==='web'){
    const s=inOut(t/.31),pts=small?7:10,r=size*.85;
    atlas(c,'ward',p,t,small?107:151,small?95:141,small,.68);
    const spoke=(i:number,j:number)=>{
      const angle=i*PI2/pts+.17, rad=r*(.91+rng(q.seed,i,0)*.19);
      return {x:p.x+Math.cos(angle)*rad*s*j,y:p.y+Math.sin(angle)*rad*s*j*.85};
    };
    for(let i=0;i<pts;i++){
      line(c,p,spoke(i,1),q.core,f*.64,small?1:1.4);
      for(let j=1;j<=(small?3:5);j++){
        const d=j/(small?3:5),b=spoke(i,d),e=spoke(i+1,d);
        c.globalAlpha=cap(f*(.38+d*.26));c.strokeStyle=j%2?q.accent:q.core;c.lineWidth=small?.75:1.05;
        c.beginPath();c.moveTo(b.x,b.y);c.quadraticCurveTo(mix(p.x,(b.x+e.x)/2,.88),mix(p.y,(b.y+e.y)/2,.88),e.x,e.y);c.stroke();
      }
    }
    specks(c,q,p,t,small?6:18,size*.79,7);
  }else if(kind==='sting'){
    const src=q.from??{x:p.x-size*1.7,y:p.y-size*.5},tHit=.46;
    const flight=inOut(t/tHit);
    const head={x:mix(src.x,p.x,flight),y:mix(src.y,p.y,flight)-Math.sin(Math.PI*flight)*size*.35};
    const angle=Math.atan2(p.y-src.y,p.x-src.x);
    if(t<tHit){
      for(let i=0;i<(small?3:9);i++){
        const u=Math.max(0,flight-i*.051),q0={x:mix(src.x,p.x,u),y:mix(src.y,p.y,u)-Math.sin(Math.PI*u)*size*.35};
        fleck(c,q0,10-i*.71,cap(t*15)*(.74-i*.065),angle,i%3===0?q.core:q.accent);
      }
      c.save();c.translate(head.x,head.y);c.rotate(angle);c.globalAlpha=cap(t*18);c.strokeStyle=q.core;c.fillStyle=q.glow;c.lineWidth=1.4;
      c.beginPath();c.moveTo(18,0);c.lineTo(-14,-5.2);c.lineTo(-8,0);c.lineTo(-14,5.2);c.closePath();c.fill();c.stroke();c.restore();
    }else{
      const h=(t-tHit)/(1-tHit);
      atlas(c,'grain-gold',p,h,small?75:118,small?69:108,small,.91,angle);
      ring(c,p,11+h*35,7+h*22,q.core,smooth(h)*.93,2.1);
      specks(c,q,p,h,small?9:21,size*.86,size*.16);
    }
  }else{
    // Battlefield compost travels only to friendly buffs + a separate actual heal branch.
    root(c,p,Math.min(q.width??220,small?230:390)*.45,t,f*.63,q.glow);
    atlas(c,'growth',p,t,small?129:210,small?84:145,small,.67);
    for(let i=0;i<marks.length;i++){
      const m=marks[i],v=cap((t-i*.025)/.89);
      if(v<=0||v>=1)continue;
      const alpha=smooth(v);
      ring(c,m.at,16+v*15,8+v*8,q.accent,alpha*.85);
      root(c,{x:m.at.x,y:m.at.y+6},18,v,alpha*.71,q.accent);
      specks(c,q,m.at,v,small?3:6,28,27);
    }
    if(a.healed&&q.from&&t>.23){
      const h=(t-.23)/.77, v=inOut(h);
      const beam={x:mix(p.x,q.from.x,v),y:mix(p.y,q.from.y,v)-Math.sin(v*Math.PI)*35};
      fleck(c,beam,7,smooth(h)*.91,0,q.core);
      if(h>.48)ring(c,q.from,15+21*h,11+9*h,q.core,smooth((h-.48)/.52)*.93,2);
    }
  }
  c.restore();
}
function aura(c:CanvasRenderingContext2D,q:SpellCue,p:Point,t:number,r:number,strength:number){
  const f=smooth(t);
  haze(c,p,r*(.75+t*.44),q.glow,strength*f);
  ring(c,p,r*(.43+t*.47),r*(.21+t*.13),q.accent,f*.46,1.5);
}
