import {drawEffekseerLayer, prepareEffekseerLayer} from './effekseerSprites';
import {LEGENDARY_METEOR_IMPACT_MS,legendaryMeteorFrame} from './legendaryMeteor';
import type {SpellCue} from './spellShowcase';

const tau=Math.PI*2;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const ease=(x:number)=>1-(1-clamp(x))**2.6;
const smooth=(x:number)=>{const q=clamp(x);return q*q*(3-2*q);};
const env=(age:number,attack:number,hold:number,end:number)=>smooth(age/attack)*(1-smooth((age-hold)/(end-hold)));
type Grain='cinder'|'drop'|'facet'|'electrum'|'leaf'|'shadow'|'gild'|'scale'|'clock'|'star';
type Profile={form:Grain;layer:Parameters<typeof drawEffekseerLayer>[1];speed:number;gravity:number;rise:number};
const motifs:Record<SpellCue['motif'],Profile>={
 fire:{form:'cinder',layer:'grain-ember',speed:1.05,gravity:42,rise:82},
 water:{form:'drop',layer:'grain-tide',speed:1.14,gravity:103,rise:55},
 frost:{form:'facet',layer:'grain-crystal',speed:.85,gravity:112,rise:46},
 lightning:{form:'electrum',layer:'grain-crystal',speed:1.23,gravity:18,rise:70},
 vine:{form:'leaf',layer:'grain-thorn',speed:.89,gravity:33,rise:81},
 shadow:{form:'shadow',layer:'grain-ash',speed:.81,gravity:5,rise:83},
 light:{form:'gild',layer:'grain-gold',speed:.87,gravity:15,rise:89},
 steel:{form:'scale',layer:'grain-gold',speed:1.01,gravity:117,rise:54},
 time:{form:'clock',layer:'grain-clock',speed:.75,gravity:0,rise:61},
 arcane:{form:'star',layer:'grain-clock',speed:.83,gravity:9,rise:72},
};
const signatureScale:Partial<Record<NonNullable<SpellCue['signature']>,number>>={
 impact:1.17,surge:1.17,ward:.91,bloom:1,restore:.91,bind:.90,rift:1.03,mana:.81,insight:.73,countdown:.84,invoke:.91,
};
export function getParticleProfile(cue:SpellCue){
 const p=motifs[cue.motif], area=cue.width!==undefined && cue.width>=220, legendary=cue.cinematic==='legendaryMeteor';
 const amount=(area?49:37)*(signatureScale[cue.signature??'invoke']??1)*(.82+cue.scale*.20);
 return {...p,area,legendary,high:legendary?79:Math.round(amount),compact:legendary?25:Math.round(amount*.34)};
}
export const PARTICLE_HIGH_LIMIT=182, PARTICLE_COMPACT_LIMIT=58;
export const SPELL_PARTICLE_LIFETIME=1250;
export type ParticleBudget={remaining:number};
export function newParticleBudget(compact:boolean):ParticleBudget {
 return {remaining:compact?PARTICLE_COMPACT_LIMIT:PARTICLE_HIGH_LIMIT};
}
export function particleQuota(cue:SpellCue,compact:boolean,credit:ParticleBudget) {
 const p=getParticleProfile(cue);
 const k=Math.max(0,Math.min(credit.remaining,compact?p.compact:p.high));
 credit.remaining-=k;return k;
}
export function prepareSpellParticles(cue:SpellCue){
 return prepareEffekseerLayer(getParticleProfile(cue).layer);
}
const ownsImpact=(c:SpellCue)=>c.impact==='hit'||c.impact==='sweep';
export function particleBeat(cue:SpellCue,ms:number){
 const hit=cue.cinematic==='legendaryMeteor'?LEGENDARY_METEOR_IMPACT_MS
    :cue.kind==='bolt'?(cue.motif==='lightning'?245:341)
    :cue.kind==='wave'?137:cue.kind==='growth'?118:91;
 const end=cue.cinematic==='legendaryMeteor'?1575:SPELL_PARTICLE_LIFETIME;
 if(ms<0||ms>=end)return {hit,end,burst:0,flight:0};
 const age=ms-hit;
 return {hit,end,burst:env(age,87,ownsImpact(cue)?365:396,end-hit),
    flight:cue.kind==='bolt'&&ms<hit?env(ms,83,hit*.68,hit+18):0};
}
const rng=(n:number)=>{const x=Math.imul(n^0x9e3779b9,0x45d9f3b);return ((x^(x>>>17))>>>0)/4294967296;};
const pool=Array.from({length:96},(_,i)=>({r1:rng(i*117+1),r2:rng(i*339+7),r3:rng(i*17+3),r4:rng(i*91+17),r5:rng(i*59+31),r6:rng(i*101+21),r7:rng(i*163+8)}));
function path(c:CanvasRenderingContext2D,form:Grain,s:number,big:boolean) {
 c.beginPath();
 switch(form){
 case 'cinder': case 'electrum': case 'scale':
  c.moveTo(-s*(big?4:2.8),-.22*s);
  if(form==='electrum'){c.lineTo(-s*1.1,.35*s);c.lineTo(-s*.67,-s*.65);}
  c.lineTo(s*.93,0);c.lineTo(-s*.53,.55*s);c.closePath();break;
 case 'drop':
  c.moveTo(-s*1.55,0);c.quadraticCurveTo(s*.42,-s*1.03,s*.98,-s*.40);
  c.quadraticCurveTo(s*1.35,0,s*.98,s*.43);c.quadraticCurveTo(s*.29,s*1.05,-s*1.55,0);break;
 case 'leaf':
  c.moveTo(-s*1.35,0);c.bezierCurveTo(-s*.74,-s*1.03,s*.46,-s*.80,s*1.2,-s*.13);
  c.bezierCurveTo(s*.51,s*.62,-s*.62,s*.89,-s*1.35,0);break;
 case 'facet':
  c.moveTo(-s*.76,0);c.lineTo(-s*.22,-s*.9);c.lineTo(s*1.37,-s*.49);c.lineTo(s*.56,s*.79);
  c.lineTo(-s*.47,s*.69);c.closePath();break;
 case 'star': case 'gild':
  c.moveTo(-s*1.58,0);c.lineTo(-s*.32,-s*.34);c.lineTo(0,-s*(big?1.6:.86));c.lineTo(s*.32,-s*.34);
  c.lineTo(s*1.45,0);c.lineTo(s*.34,s*.29);c.lineTo(0,s*1.05);c.lineTo(-s*.34,s*.32);c.closePath();break;
 case 'clock':
  c.moveTo(-s*1.12,0);c.lineTo(0,-s*.59);c.lineTo(s*1.21,.03*s);c.lineTo(0,s*.63);c.closePath();break;
 default:
  c.ellipse(0,0,s*1.32,s*.65,0,0,tau);
 }
}

export function drawSpellParticles(c:CanvasRenderingContext2D,cue:SpellCue,ms:number,compact:boolean,credit?:ParticleBudget) {
 const beat=particleBeat(cue,ms);
 if(beat.flight<=.016&&beat.burst<=.016)return;
 const count=particleQuota(cue,compact,credit??newParticleBudget(compact));
 if(!count)return;
 const p=getParticleProfile(cue);
 const {x,y}=cue.at;
 const fxSeed=cue.seed;
 const scale=cue.scale*(compact?.79:1);
 const from=cue.from??cue.at;
 const power=ownsImpact(cue), v=cue.signature;
 const localRadius=(p.legendary?161:p.area?108:power?95:78)*p.speed*scale;
 const jet=cue.kind==='growth'||v==='restore'||v==='bloom';
 const spin=cue.kind==='shield'||v==='rift'||v==='countdown'||v==='insight'||v==='mana';
 const attack=Math.atan2(y-from.y,x-from.x);
 const cap=cue.width?Math.min(cue.width*.48,p.area?360:localRadius):localRadius;
 const height=(p.legendary?101:p.area?57:localRadius*.75)*scale;
 const age=ms-beat.hit;
 const fineDetail=p.form==='leaf'||p.form==='facet'||p.form==='drop'||p.form==='clock';
 if(beat.burst>.02){
  if(!compact && count>=16){
   const falloff=env(age,75,185,565);
   if(falloff>.03){
    const spread=Math.max(44,p.area?cap*1.06:localRadius*.88);
    const h=p.area?45:p.legendary?79:height*.83;
    c.save();c.globalCompositeOperation='screen';c.translate(x,y+(jet?-16:13));c.scale(spread,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,cue.accent+'63');g.addColorStop(.34,cue.glow+'36');g.addColorStop(1,cue.glow+'00');
    c.fillStyle=g;c.globalAlpha=falloff*(p.legendary?.65:.45);c.fillRect(-1,-1,2,2);c.restore();
   }
  }
  const nativeP=clamp(age/(beat.end-beat.hit));
  const cluster=p.area&&!compact&&count>=23?3:1;
  const span=p.area?Math.max(85,cap*.9):localRadius*1.65;
  for(let i=0;i<cluster;i++){
   const k=cluster===1?0:i-1;
   const q=(nativeP-k*.055);
   const dir=spin?-1:1;
   drawEffekseerLayer(c,p.layer,q,x+k*span*.81,y+(jet?-15:4),span*(p.area?1.38:1.66),height*(p.legendary?2.40:2.07),
      beat.burst*(compact?.64:.90),k*.14+nativeP*dir*.12,compact,false);
  }
 }
 c.save();c.globalCompositeOperation='screen';
 for(let i=0;i<count;i++){
   const g=pool[(i+(fxSeed&31))%pool.length];
   const big=i%6===0||p.legendary&&i%5===0;
   let px:number,py:number,theta:number,a:number,s:number;
   if(beat.flight>.016){
     // Ember wake follows the exact rock position; bolts trail behind their moving head.
     const linger=(i/count)*.31, head=clamp(ms/beat.hit-linger*g.r2);
     const q=smooth(head), side=(g.r1-.50)*26*scale*(.70+g.r2);
     const rockAt=p.legendary?legendaryMeteorFrame(cue.at,ms-linger*beat.hit*g.r2,compact):null;
     px=(rockAt?.x??from.x+(x-from.x)*q)+Math.sin(attack)*side;
     py=(rockAt?.y??from.y+(y-from.y)*q)-Math.cos(attack)*side+(1-g.r2)*12;
     theta=attack+(g.r4-.5)*.52;
     a=beat.flight*(.17+.57*g.r7)*(1-.76*linger);
     s=(.92+2.58*g.r3**2)*(big?1.55:1)*scale;
   } else {
     const lag=(p.legendary?145:p.area?215:144)*g.r1+(i%5)*14;
     const q=(age-lag)/(415+323*g.r2+(p.legendary?87:0));
     if(q<=0||q>=1)continue;
     const angle=g.r4*tau+(spin?q*(2.7+g.r5*1.14):q*(g.r5-.5)*.47);
     const wave=(.37+.73*g.r3)*ease(q);
     const spread=p.area?((g.r2-.5)*2*cap*(.44+.56*ease(q))):0;
     const initial=p.area?(g.r7-.5)*31:0;
     const rise=jet?1.19:spin?.57:1.04;
     const dy=-p.rise*rise*q*scale*(.39+.80*g.r3)+p.gravity*q*q*scale;
     const sweep=Math.sin(q*(g.r1*4+4)+g.r6*9)*(spin?16:10);
     const dx=Math.cos(angle)*(p.area?46:cap)*wave+sweep;
     px=x+spread+dx;
     py=y+initial+Math.sin(angle)*height*.54*wave+dy;
     theta=spin||jet?angle+q*(1+g.r1*3):Math.atan2(py-y,px-x)+(g.r6-.5)*.64;
     const pulse=env(q,.073,.46,1);
     a=pulse*(.52+.45*g.r7)*Math.min(1,beat.burst+.32);
     s=(1.00+3.27*g.r5**2)*(big?1.64:1)*scale*(1-q*.52);
     if(p.legendary)s*=1.28;
   }
   if(a<.06)continue;
   c.save();c.translate(px,py);c.rotate(theta);
   if(big&&!compact){
     if(beat.burst>.016 && (p.form==='cinder'||p.form==='electrum'||p.form==='scale')){
       // A handful of longer after-images sell mass without turning each tiny
       // flake into a stiff neon line. Keep the lighter FX budget unchanged.
       const tail=clamp(1-(age-80)/550);
       const g=c.createLinearGradient(-s*(4+5*tail),0,s,0);
       g.addColorStop(0,cue.glow+'00');g.addColorStop(.7,cue.glow+'74');g.addColorStop(1,cue.accent+'c5');
       c.globalAlpha=a*.7;c.fillStyle=g;c.beginPath();c.moveTo(-s*(4+5*tail),s*.65);
       c.quadraticCurveTo(-s*2,-s*.81,s*.52,-s*.34);
       c.lineTo(s*.83,s*.27);c.quadraticCurveTo(-s*1.8,s*.42,-s*(4+5*tail),s*.65);c.fill();
     }
     c.globalAlpha=a*.30;c.fillStyle=cue.glow;c.beginPath();c.ellipse(0,0,s*2.7,s*1.29,0,0,tau);c.fill();
   }
   c.globalAlpha=a*(big?.98:.85);c.fillStyle=big||i%5===2?cue.core:i%3===0?cue.glow:cue.accent;
   path(c,p.form,s,big);c.fill();
   if(big && !compact && fineDetail){
     c.globalAlpha=a*.53;c.strokeStyle=cue.core;c.lineWidth=Math.max(.7,s*.20);
     c.beginPath();c.moveTo(-s*.52,0);c.lineTo(s*.50,-s*.22);c.stroke();
   }
   c.restore();
 }
 c.restore();
}
