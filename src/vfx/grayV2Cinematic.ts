import type {GameEvent,PlayerId} from '@/engine';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import type {Point} from './types';

export const GRAY_V2_CINEMATIC_IDS=new Set(['gray-v2-149','gray-v2-152','gray-v2-153','gray-v2-154','gray-v2-141','gray-v2-142','gray-v2-126','dec12-gray-032','gray-v2-155','gray-v2-156']);
export const GRAY_V2_CINEMATIC_MS=2800;
export const GRAY_V2_CINEMATIC_REDUCED_MS=420;
type ContractGrant={seat:PlayerId;icon:Icon;headline:string;detail?:string;target?:Point};
export type GrayV2Mark={mode:'outside'|'fate'|'jackpot'|'wager'|'bouquet'|'work'|'slots'|'treaty'|'hourglass'|'timeline'|'timelineCast';pips?:number;outcome?:number;order?:number[];symbols?:number[];seconds?:number;won?:boolean;head?:boolean;targets:Point[];grants?:ContractGrant[];stage?:number;power?:'ROAR'|'JESTER'|'IDLE'|'GIANTS';actualCount?:number};
const filenames=['heads','tails','clock','die','ticket','rose','portal','chest','fish','cat','sword','leaf'] as const;
type Icon=typeof filenames[number];
const assets=import.meta.glob('./gray-v2-*.webp',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const images:Partial<Record<Icon,HTMLImageElement>>={};
export const grayV2IconArt=(icon:Icon)=>assets["./gray-v2-"+icon+".webp"];
export function warmGrayV2Cinematic(){
 if(typeof Image==='undefined')return;
 for(const icon of filenames){const url=assets['./gray-v2-'+icon+'.webp'];if(!url||images[icon])continue;const img=new Image();img.decoding='async';img.src=url;images[icon]=img;}
}
export function planGrayV2Cinematic(cast:Extract<GameEvent,{type:'SPELL_CAST'}>,anchors:SpellAnchors,batch:readonly GameEvent[]):SpellCue[] {
 const {cardId,playerId}=cast;if(!GRAY_V2_CINEMATIC_IDS.has(cardId))return [];
 // Secret commitments resolve in separate action batches. Never plan their result from a cast.
 if(cardId==='dec12-gray-032'||cardId==='gray-v2-156')return [];
 const own=anchors.board(playerId),enemy=anchors.board(playerId==='player'?'ai':'player');
 const at=own&&enemy?{x:(own.x+enemy.x)/2,y:(own.y+enemy.y)/2}:own??enemy??anchors.hero(playerId);if(!at)return [];
 const start=batch.findIndex(e=>e.id===cast.id),section=start<0?batch:batch.slice(start+1);
 const end=section.findIndex(e=>e.type==='SPELL_CAST');const resolved=end>=0?section.slice(0,end):section;
 const targets:Point[]=[];
 for(const e of resolved){
   if(e.type==='CREATURE_PHASED_OUT'||e.type==='CREATURE_LEFT_BOARD'){const p=anchors.target({kind:'MINION',instanceId:e.instanceId});if(p)targets.push(p);}
   if(e.type==='DAMAGE_DEALT'){const p=anchors.target(e.target);if(p)targets.push(p);}
 }
 let mark:GrayV2Mark|undefined;
 if(cardId==='gray-v2-154'){const e=resolved.find(x=>x.type==='GRAY_V2_WAGER_ROLLED'&&x.playerId===playerId);if(e?.type==='GRAY_V2_WAGER_ROLLED')mark={mode:'wager',head:e.result==='HEADS',won:e.result===e.guess,seconds:e.seconds,targets};}
 else if(cardId==='gray-v2-152'){const e=resolved.find(x=>x.type==='GRAY_V2_FATE_ROLLED'&&x.playerId===playerId);if(e?.type==='GRAY_V2_FATE_ROLLED')mark={mode:'fate',pips:e.pips,outcome:e.outcome,targets};}
 else if(cardId==='gray-v2-153'){const e=resolved.find(x=>x.type==='GRAY_V2_JACKPOT_RESOLVED'&&x.playerId===playerId);if(e?.type==='GRAY_V2_JACKPOT_RESOLVED')mark={mode:'jackpot',order:e.order,targets};}
 else if(cardId==='gray-v2-126'){const e=resolved.find(x=>x.type==='GRAY_V2_SLOTS_ROLLED'&&x.playerId===playerId);if(e?.type==='GRAY_V2_SLOTS_ROLLED')mark={mode:'slots',symbols:e.symbols,targets};}
 else mark={mode:cardId==='gray-v2-155'?'timelineCast':cardId==='gray-v2-149'?'outside':cardId==='gray-v2-141'?'bouquet':'work',targets};
 if(!mark)return [];
 return [{kind:'ritual',cinematic:'grayV2',grayV2Mark:mark,at,width:Math.max(own?.width??0,enemy?.width??0,300),cardId,delay:0,glow:'#96baff',accent:'#e4bc7a',core:'#ecf5ff',motif:'time',signature:'invoke',scale:1.25,seed:154}];
}
/** Result-only cinematic for sealed contract ballots and individual timeline thresholds. */
export function planGrayV2ResolvedCinematic(event:GameEvent,anchors:SpellAnchors,batch:readonly GameEvent[]):SpellCue[] {
 if(event.type!=='GRAY_V2_CONTRACT_RESOLVED'&&event.type!=='GRAY_V2_TIMELINE_TRIGGER')return [];
 const playerId=event.playerId,enemyId=playerId==='player'?'ai':'player',own=anchors.board(playerId),enemy=anchors.board(enemyId);
 const at=own&&enemy?{x:(own.x+enemy.x)/2,y:(own.y+enemy.y)/2}:own??enemy??anchors.hero(playerId);if(!at)return [];
 const heroAt=(side:PlayerId)=>anchors.hero(side)??anchors.board(side)??undefined;
 let mark:GrayV2Mark;
 let cardId='gray-v2-155';
 if(event.type==='GRAY_V2_CONTRACT_RESOLVED'){
   cardId=event.cardId;
   const heal=(side:PlayerId)=>batch.reduce((n,e)=>n+(e.type==='HEALING_DONE'&&e.sourceCardId===cardId&&e.target.kind==='HERO'&&e.target.playerId===side?e.amount:0),0);
   const armor=(side:PlayerId)=>batch.reduce((n,e)=>n+(e.type==='ARMOR_GAINED'&&e.target.kind==='HERO'&&e.target.playerId===side?e.amount:0),0);
   if(cardId==='dec12-gray-032'){
     const choice=event.choices[0];
     const grants:ContractGrant[]=choice==='gray-treaty-self-clock'?[{seat:playerId,icon:'clock',headline:'+5:00'},{seat:enemyId,icon:'rose',headline:'+'+heal(enemyId)+' HP'}]:choice==='gray-treaty-enemy-clock'?[{seat:playerId,icon:armor(playerId)>0?'chest':'rose',headline:armor(playerId)>0?'+'+armor(playerId)+' ARMOR':'+'+heal(playerId)+' HP'},{seat:enemyId,icon:'clock',headline:'+5:00'}]:[{seat:playerId,icon:'ticket',headline:'CHRONOS',detail:'TO HAND'}];
     mark={mode:'treaty',grants:grants.map(g=>({...g,target:heroAt(g.seat)})),targets:[]};
   }else if(cardId==='gray-v2-156') {
     const grants=([playerId,enemyId] as PlayerId[]).map((seat,i):ContractGrant=>{
       const life=event.choices[i]==='gray-hourglass-life';
       const incoming=event.choices[1-i]==='gray-hourglass-life'?'+6:00':'+'+heal(seat)+' HP';
       return {seat,icon:life?'rose':'clock',headline:life?'HP → 40':'TIME → 15:00',detail:incoming,target:heroAt(seat)};
     });
     mark={mode:'hourglass',grants,targets:[]};
   }else return [];
 }else{
   const idx=batch.findIndex(e=>e.id===event.id),rest=idx<0?[]:batch.slice(idx+1),end=rest.findIndex(e=>e.type==='GRAY_V2_TIMELINE_TRIGGER');
   const section=end<0?rest:rest.slice(0,end);
   const targets:Point[]=[];
   for(const e of section){
      if(e.type==='MINION_BUFFED'&&e.playerId===playerId&&event.power==='ROAR'){const p=anchors.target({kind:'MINION',instanceId:e.targetInstanceId});if(p)targets.push(p);}
      if(e.type==='MINION_SUMMONED'&&e.playerId===playerId&&event.power==='GIANTS'){const p=anchors.slot?.(e.playerId,e.slotIndex)??anchors.target({kind:'MINION',instanceId:e.instanceId});if(p)targets.push(p);}
   }
   const actualCount=section.filter(e=>event.power==='ROAR'?e.type==='MINION_BUFFED'&&e.playerId===playerId:event.power==='GIANTS'?e.type==='MINION_SUMMONED'&&e.playerId===playerId:e.type==='CARD_DRAWN'&&e.playerId===playerId).length;
   mark={mode:'timeline',power:event.power,stage:event.stage,actualCount,targets};
 }
 return [{kind:'ritual',cinematic:'grayV2',grayV2Mark:mark,at,width:Math.max(own?.width??0,enemy?.width??0,300),cardId,delay:0,glow:'#96baff',accent:'#e4bc7a',core:'#ecf5ff',motif:'time',signature:'invoke',scale:1.25,seed:156}];
}
const TAU=Math.PI*2,clamp=(n:number)=>Math.max(0,Math.min(1,n)),ease=(n:number)=>1-(1-clamp(n))**3;
function icon(ctx:CanvasRenderingContext2D,key:Icon,x:number,y:number,r:number,rotation=0,scaleX=1,alpha=1){
 const img=images[key];ctx.save();ctx.translate(x,y);ctx.rotate(rotation);ctx.scale(Math.max(.025,Math.abs(scaleX)),1);ctx.globalAlpha*=alpha;
 ctx.shadowColor='#a2cbff';ctx.shadowBlur=r*.14;
 if(img?.complete&&img.naturalWidth)ctx.drawImage(img,-r,-r,r*2,r*2);
 else {ctx.strokeStyle='#dcecff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,r*.62,0,TAU);ctx.stroke();}
 ctx.restore();
}
function ring(ctx:CanvasRenderingContext2D,r:number,s:number,rot:number){
 ctx.save();ctx.rotate(rot);ctx.strokeStyle='#e9c58b';ctx.lineWidth=Math.max(1,r*.012);ctx.globalAlpha*=s;
 for(let i=0;i<48;i++){const a=i/48*TAU,inner=r*(i%4===0?.87:.95);ctx.beginPath();ctx.moveTo(Math.cos(a)*inner,Math.sin(a)*inner);ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);ctx.stroke();}
 ctx.strokeStyle='#9cc6ff';ctx.beginPath();ctx.arc(0,0,r*1.05,0,TAU);ctx.stroke();ctx.restore();
}
/** Curves have a continuously tapered tail and bright head; no straight rigid energy bars. */
function spiral(ctx:CanvasRenderingContext2D,r:number,t:number,compact:boolean){
 const count=compact?12:24;ctx.globalCompositeOperation='lighter';ctx.shadowColor='#93c9ff';ctx.shadowBlur=compact?4:10;for(let j=0;j<count;j++){
  const head=j/count*TAU+t*TAU*2.4,phase=(j%4)*.23;
  for(let i=1;i<=22;i++){const f=i/22,a=head-(1-f)*1.45,prev=a-.065,rad=r*(.63+.4*Math.sin(t*4+phase)+.35*f),tail=rad-r*.12/22;
   ctx.strokeStyle=j%3===0?'#f4c779':'#9ec9ff';ctx.globalAlpha=(.08+.85*f*f)*Math.sin(Math.PI*clamp(t));ctx.lineWidth=(.35+4.2*f*f)*Math.max(.7,r/140);
   ctx.beginPath();ctx.moveTo(Math.cos(prev)*tail,Math.sin(prev)*tail*.8);ctx.lineTo(Math.cos(a)*rad,Math.sin(a)*rad*.8);ctx.stroke();
  }
 }
 ctx.globalAlpha=1;ctx.shadowBlur=0;ctx.globalCompositeOperation='source-over';
}
function label(ctx:CanvasRenderingContext2D,text:string,y:number,r:number,color='#edf5ff'){
 ctx.save();ctx.font=`bold ${Math.max(15,Math.round(r*.14))}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#020617';ctx.shadowBlur=7;ctx.fillStyle=color;ctx.fillText(text,0,y);ctx.restore();
}
function sendArc(ctx:CanvasRenderingContext2D,key:Icon,from:Point,dest:Point,r:number,p:number,fade:number,seed:number){
 const dx=dest.x-from.x,dy=dest.y-from.y,dist=Math.hypot(dx,dy),normal=dist>1?{x:-dy/dist,y:dx/dist}:{x:0,y:1};
 const bend=Math.min(dist*.35,r*.83)*(seed%2?1:-1),point=(u:number)=>({x:from.x+dx*u+normal.x*Math.sin(Math.PI*u)*bend,y:from.y+dy*u+normal.y*Math.sin(Math.PI*u)*bend});
 const a=ease(p);ctx.save();ctx.globalCompositeOperation='lighter';ctx.shadowColor='#c0ddff';ctx.shadowBlur=9;
 for(let j=1;j<=28;j++){const f=j/28,pt=point(clamp(a-(1-f)*.32)),prev=point(clamp(a-(1-(j-1)/28)*.32));ctx.globalAlpha=fade*f*f*(1-a*.35);ctx.lineWidth=.2+5*f*f;ctx.strokeStyle=j%4===0?'#ffd49d':'#c8e1ff';ctx.beginPath();ctx.moveTo(prev.x,prev.y);ctx.lineTo(pt.x,pt.y);ctx.stroke();}
 ctx.restore();const head=point(a);icon(ctx,key,head.x,head.y,r*.18*(1-.5*a),a*TAU,1,Math.sin(Math.PI*p));
}
function labelAt(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,r:number,color?:string){ctx.save();ctx.translate(x,0);label(ctx,text,y,r,color);ctx.restore();}
const fateIcons:Icon[]=['clock','ticket','sword','chest','leaf'];
const jackpotIcons:Icon[]=['portal','clock','chest','ticket','die','sword','heads'];
const slotIcons:Icon[]=['clock','ticket','fish','cat'];
const fateLabels=['TIME','DRAW','DAMAGE','SUMMON','BUFF'];
const jackpotLabels=['EXILE','PHASE','GENERATE','DRAW','COST ±7','DISCARD','+77s'];
export function drawGrayV2Cinematic(ctx:CanvasRenderingContext2D,cue:SpellCue,elapsed:number,compact:boolean,reduced:boolean){
 const mark=cue.grayV2Mark;if(!mark)return;warmGrayV2Cinematic();
 const t=elapsed/(reduced?GRAY_V2_CINEMATIC_REDUCED_MS:GRAY_V2_CINEMATIC_MS);if(t<0||t>=1)return;
 const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
 const r=Math.min(vh*.39,vw*.31,Math.max(120,(cue.width??390)*.40));
 const x=Math.max(r*1.2,Math.min(vw-r*1.2,cue.at.x)),y=Math.max(r*1.2,Math.min(vh-r*1.2,cue.at.y));
 const fade=Math.min(1,t*8,(1-t)*7),reveal=reduced?1:clamp((t-.16)/.52);
 ctx.save();ctx.translate(x,y);ctx.globalAlpha=fade;
 const shade=ctx.createRadialGradient(0,0,r*.12,0,0,r*1.8);shade.addColorStop(0,'#14203bdc');shade.addColorStop(.45,'#111c3ab8');shade.addColorStop(1,'#111c3a00');
 ctx.fillStyle=shade;ctx.fillRect(-r*1.8,-r*1.8,r*3.6,r*3.6);
 if(!reduced){
   ctx.save();ctx.globalCompositeOperation='lighter';
   for(let j=0;j<3;j++){const u=(t*1.7+j/3)%1,rad=r*(.2+1.6*u);ctx.globalAlpha=fade*.23*(1-u);ctx.strokeStyle=j===1?'#ffd597':'#9dd8ff';ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=12;ctx.lineWidth=2.2*(1-u)+.6;ctx.beginPath();ctx.ellipse(0,0,rad,rad*.72,0,0,TAU);ctx.stroke();}
   for(let i=0;i<(compact?32:62);i++){const a=i*2.39996+t*2.1,life=(i*.137+t*.7)%1,d=r*(.21+1.36*life);ctx.globalAlpha=fade*(1-life)*.55;ctx.fillStyle=i%4===0?'#ffe1ad':'#a6cdff';ctx.shadowBlur=5;ctx.beginPath();ctx.arc(Math.cos(a)*d,Math.sin(a)*d*.82,1+2.2*(1-life),0,TAU);ctx.fill();}
   ctx.restore();
 }
 if(!reduced){ctx.save();spiral(ctx,r*1.08,t,compact);ctx.restore();}
 if(mark.mode!=='slots'&&mark.mode!=='bouquet'){ring(ctx,r*1.05,fade,reduced?0:t*1.6);ring(ctx,r*.89,fade*.65,reduced?0:-t*2);}
 if(mark.mode==='outside'){
   ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=fade*.65;
   for(let k=0;k<6;k++){ctx.save();ctx.rotate((reduced?0:t*4)+TAU*k/6);ctx.strokeStyle=k%2?'#95daff':'#e1c1fe';ctx.lineWidth=1.7+k*.15;ctx.shadowColor='#82b5ff';ctx.shadowBlur=12;ctx.beginPath();
    for(let i=0;i<60;i++){const u=i/59,a=u*TAU*1.15,rad=r*(1.28-.93*u);const px=Math.cos(a)*rad,py=Math.sin(a)*rad*.72;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.stroke();ctx.restore();}
   ctx.restore();
 }
 if(mark.mode==='bouquet'){
   ctx.save();for(let i=0;i<(compact?12:24);i++){const u=(i*.071+t*.87)%1,a=i*2.39996+t*3.2,rad=r*(.24+1.2*u);ctx.save();ctx.globalAlpha=fade*Math.sin(Math.PI*u)*.65;ctx.translate(Math.cos(a)*rad,Math.sin(a)*rad*.9);ctx.rotate(a+t*2);ctx.fillStyle=i%3===0?'#d8c7ff':'#e9f6ff';ctx.beginPath();ctx.ellipse(0,0,r*.035*(1-u)+1,r*.07*(1-u)+2,.4,0,TAU);ctx.fill();ctx.restore();}
   ctx.restore();
 }
 const appear=.28+.72*ease(t*5);
 if(mark.mode==='wager'){
   const angle=reduced?0:(1-ease(reveal))*TAU*3.5,head=Math.cos(angle)>=0?mark.head:!mark.head;
   icon(ctx,head?'heads':'tails',0,-Math.sin(Math.PI*reveal)*r*.25,r*.74*appear,.12*Math.sin(angle),Math.cos(angle));
   if(reveal>=.97){label(ctx,mark.head?'HEADS':'TAILS',r*.78,r);label(ctx,(mark.won?'+':'−')+mark.seconds+'s',r*.99,r,mark.won?'#a9f6cd':'#ffb2ad');}
 }else if(mark.mode==='fate'){
   const target=(mark.outcome??0),rot=-Math.PI/2-target*TAU/5+(1-ease(reveal))*TAU*2.5;
   for(let i=0;i<5;i++){const a=rot+i*TAU/5;icon(ctx,fateIcons[i],Math.cos(a)*r*.79,Math.sin(a)*r*.79,r*.26,i===target&&reveal>.93?.09*Math.sin(t*30):0,1,i===target||reveal<.93?1:.45);}
   if(reveal<.94)icon(ctx,'die',0,0,r*.46*appear,reduced?0:(1-ease(reveal))*TAU,1);
   else {
     const d=r*.34;ctx.save();ctx.shadowColor='#b6e3ff';ctx.shadowBlur=15;const fill=ctx.createLinearGradient(-d,-d,d,d);fill.addColorStop(0,'#f1f7ff');fill.addColorStop(.48,'#91afc4');fill.addColorStop(1,'#304865');
     ctx.fillStyle=fill;ctx.strokeStyle='#ffe0a6';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(-d,-d,d*2,d*2,d*.22);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
     const patterns:Record<number,number[][]>={1:[[0,0]],2:[[-1,-1],[1,1]],3:[[-1,-1],[0,0],[1,1]],4:[[-1,-1],[1,-1],[-1,1],[1,1]],5:[[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],6:[[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1]]};
     ctx.fillStyle='#112138';for(const [a,b] of patterns[mark.pips??1]){ctx.beginPath();ctx.arc(a*d*.55,b*d*.55,d*.115,0,TAU);ctx.fill();}ctx.restore();
     label(ctx,fateLabels[target]+' ×'+(mark.pips??0),r*1.10,r);
   }
 }else if(mark.mode==='jackpot'){
   const order=mark.order??[],index=Math.min(order.length-1,Math.floor(reveal*order.length));
   for(let i=0;i<order.length;i++){const a=i*TAU/order.length-Math.PI/2+(1-ease(reveal))*TAU*.75;icon(ctx,jackpotIcons[(order[i]??1)-1],Math.cos(a)*r*.81,Math.sin(a)*r*.81,r*(i===index?.31:.23),0,1,i<=index?1:.35);}
   icon(ctx,'clock',0,0,r*.43,0,1);label(ctx,'7 / 7',0,r*1.4);
   if(index>=0)label(ctx,jackpotLabels[order[index]-1],r*1.12,r);
 }else if(mark.mode==='slots'){
   ctx.save();ctx.shadowColor='#aecfff';ctx.shadowBlur=12;ctx.strokeStyle='#d8bb83';ctx.fillStyle='#14213adb';ctx.lineWidth=2;
   ctx.beginPath();ctx.roundRect(-r*1.01,-r*.43,r*2.02,r*.86,r*.10);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
   ctx.strokeStyle='#e4c894';
   for(const sep of [-r*.33,r*.33]){ctx.beginPath();ctx.moveTo(sep,-r*.42);ctx.lineTo(sep,r*.42);ctx.stroke();}
   ctx.restore();
   for(let i=0;i<3;i++){const settled=reveal>0.72+i*.11,index=settled?(mark.symbols?.[i]??0):Math.floor(t*30+i*3)%4;
     icon(ctx,slotIcons[index],(i-1)*r*.66,settled?0:Math.sin(t*32+i)*r*.08,r*.30,0,1);}
   if(reveal>.97){const n=new Set(mark.symbols).size;label(ctx,n===1?'JACKPOT':n===2?'PAIR':'NO MATCH',r*.82,r);}
 }else if(mark.mode==='treaty'||mark.mode==='hourglass'){
   // A pair of distinct sealed sigils blooms from the middle and sends real benefits to each hero.
   const grants=mark.grants??[],separation=grants.length===1?0:r*.61;
   if(mark.mode==='hourglass')icon(ctx,'clock',0,-r*.79,r*.27*appear,reduced?0:t*TAU*.3);
   else icon(ctx,'ticket',0,-r*.78,r*.23*appear,reduced?0:Math.sin(t*6)*.22);
   label(ctx,mark.mode==='hourglass'?'COSMIC HOURGLASS':'CHRONOS TREATY',-r*1.12,r*.76,'#ffe0a6');
   for(let i=0;i<grants.length;i++){
     const g=grants[i],sideX=(i===0?-1:1)*separation*(reduced?1:ease(t*3)),sy=r*.04;
     ctx.save();ctx.globalAlpha*=.55+.45*reveal;ctx.translate(sideX,sy);ring(ctx,r*.38,fade,reduced?0:(i?1:-1)*t*5);ctx.restore();
     icon(ctx,reveal<.36?'ticket':g.icon,sideX,sy,r*.36*appear,reduced?0:(1-reveal)*Math.sin(t*8+i)*.24,1,1);
     labelAt(ctx,g.seat==='player'?'YOU':'OPPONENT',sideX,sy-r*.52,r*.8,'#b3daff');
     if(reveal>.4){labelAt(ctx,g.headline,sideX,sy+r*.50,r*.82,'#ecf4ff');if(g.detail)labelAt(ctx,g.detail,sideX,sy+r*.70,r*.75,'#a9f6cd');}
     if(!reduced&&g.target&&t>.43){const p=clamp((t-.43)/.53);sendArc(ctx,g.icon,{x:sideX,y:sy},{x:g.target.x-x,y:g.target.y-y},r,p,fade,i);}
   }
 }else if(mark.mode==='timeline'||mark.mode==='timelineCast'){
   const iconKey:Icon=mark.power==='ROAR'?'sword':mark.power==='JESTER'?'die':mark.power==='GIANTS'?'portal':'clock';
   const name=mark.power==='ROAR'?'TIME DRAGON ROAR':mark.power==='JESTER'?'TIMELINE JESTERS':mark.power==='GIANTS'?'UNSTABLE TIMELINE':'IDLE TIME';
   const stage=mark.stage??0,count=mark.actualCount??0,threshold=['11:15','7:30','3:45','0:45'][stage]??'';
   for(let j=0;j<4;j++){
     const a=-Math.PI/2+j*TAU/4+(reduced?0:(1-ease(reveal))*TAU*1.2),active=j===stage&&mark.mode==='timeline';
     icon(ctx,'clock',Math.cos(a)*r*.8,Math.sin(a)*r*.8,r*(active?.25:.14),0,1,active?1:.45);
   }
   icon(ctx,mark.mode==='timelineCast'?'clock':iconKey,0,0,r*.47*appear,reduced?0:(1-ease(reveal))*TAU*.9);
   if(reveal>.4){
      label(ctx,mark.mode==='timelineCast'?'SACRED TIMELINE':threshold,-r*1.16,r,'#ffe0a6');
      label(ctx,mark.mode==='timelineCast'?'+2:00':name,r*.94,r*.9,'#a9f6cd');
      if(mark.mode==='timeline')label(ctx,mark.power==='ROAR'?`+${stage+2}/+${stage+2} ×${count}`:mark.power==='GIANTS'?`SUMMON ×${count}`:mark.power==='IDLE'?`AFK · +${count} CARDS`:`+${count} CARDS`,r*1.13,r*.8);
   }
   if(!reduced&&t>.37)for(let i=0;i<mark.targets.length&&i<(compact?8:16);i++){
      const p=mark.targets[i];sendArc(ctx,iconKey,{x:0,y:0},{x:p.x-x,y:p.y-y},r,clamp((t-.37-i*.018)/.56),fade,i);
   }
 }else{
   const k=mark.mode==='outside'?'portal':mark.mode==='bouquet'?'rose':'clock';
   icon(ctx,k,0,0,r*(.38+.40*appear),reduced?0:t*TAU*(mark.mode==='outside'?.85:.13));
   for(let i=0;i<mark.targets.length&&i<(compact?8:16);i++){
     const p=mark.targets[i],u=clamp((t-i*.017)/.76),a=ease(u),dx=p.x-x,dy=p.y-y,theta=Math.atan2(dy,dx),distance=Math.hypot(dx,dy);
     const path=(f:number)=>{const z=clamp(f),angle=theta+z*TAU*.78*(i%2===0?1:-1),rad=distance*(1-z);return {x:Math.cos(angle)*rad,y:Math.sin(angle)*rad};};
     ctx.save();ctx.globalCompositeOperation='lighter';ctx.shadowColor='#b4ddff';ctx.shadowBlur=10;
     for(let j=1;j<=24;j++){const f=j/24,pt=path(Math.max(0,a-(1-f)*.24)),prev=path(Math.max(0,a-(1-(j-1)/24)*.24));ctx.globalAlpha=fade*f*(1-a*.5);ctx.lineWidth=.3+4*f*f;ctx.strokeStyle=j%4===0?'#f8d492':'#c7e4ff';ctx.beginPath();ctx.moveTo(prev.x,prev.y);ctx.lineTo(pt.x,pt.y);ctx.stroke();}
     ctx.restore();const head=path(a);icon(ctx,k,head.x,head.y,r*.15*(1-.65*a),a*TAU,1,1-a*.75);
   }
   if(mark.mode==='work')label(ctx,'AFK',r*.83,r);
 }
 ctx.restore();
}
