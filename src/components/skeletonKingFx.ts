import type {Point} from '@/vfx/types';

export type RoyalFx={
  kind:'army'|'command'|'harvest'|'waiting'|'return'|'exile'|'crown';
  at:Point;from?:Point;start:number;
};
const tau=2*Math.PI;
const lengths={army:960,command:1120,harvest:770,waiting:1150,return:1590,exile:670,crown:920};

// Geometry is local to the destination. No timers or random state are shared with gameplay.
export function drawRoyal(c:CanvasRenderingContext2D,fx:RoyalFx,now:number,scale:number,low:boolean){
  const {kind,at,from}=fx,t=(now-fx.start)/lengths[kind];
  if(t>=1)return false;
  if(t<0)return true;
  const fade=Math.min(1,t*9,(1-t)*4);
  const reverse=kind==='waiting'||kind==='exile';
  const mint=kind==='command'?'#ca98ff':kind==='exile'?'#fe7cc9':'#50ffd6';
  const gold='#ffdb83';
  const path=(points:number[][],color:string,width:number,fill?:string)=>{
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(fill){c.fillStyle=fill;c.fill();}
    c.lineWidth=width;c.strokeStyle=color;c.stroke();
  };
  const glow=(x:number,y:number,r:number,col:string)=>{
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#fffde8');g.addColorStop(.12,col);g.addColorStop(.42,col+'51');g.addColorStop(1,col+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  };
  c.save();c.globalCompositeOperation='lighter';c.globalAlpha=fade;
  if(from){
    const progress=Math.min(1,t*1.48);
    const count=kind==='command'?2:1;
    for(let j=0;j<count;j++){
      for(let k=16;k>=0;k--){
        const q=Math.max(0,progress-k*.015);
        const x=from.x+(at.x-from.x)*q+scale*Math.sin(Math.PI*q)*(j?42:-42);
        const y=from.y+(at.y-from.y)*q-scale*(Math.sin(Math.PI*q)*92+q*(kind==='harvest'?40:0));
        c.globalAlpha=fade*(1-k/17)*Math.min(1,(1-t)*2.5);
        glow(x,y,scale*(k?10-k*.38:23),mint);
      }
    }
  }
  c.translate(at.x,at.y);c.scale(scale,scale);
  c.lineJoin='round';c.lineCap='round';
  const q=reverse?1-t:t;
  if(kind!=='harvest'&&kind!=='crown'){
    const r=(kind==='return'?98:70)*Math.min(1,.25+q*2);
    c.globalAlpha=fade;c.save();c.translate(0,34);c.scale(1,.39);
    c.rotate(q*1.8);
    for(const radius of [r*.72,r,r+5]){
      c.beginPath();c.arc(0,0,radius,0,tau);c.strokeStyle=radius===r?gold:mint;c.lineWidth=radius===r?2.4:1;c.stroke();
    }
    for(let i=0;i<12;i++){
      c.rotate(tau/12);path([[r*.77,-6],[r*.93,0],[r*.77,6]],mint,1.6);
      if(i%3===0)glow(r,0,13,gold);
    }
    c.restore();
    for(let i=0;i<(low?18:46);i++){
      const v=(q+i*.618)%1,a=i*2.4+v*1.5,x=Math.cos(a)*r*(1-v*.42),y=34+Math.sin(a)*20-v*134;
      c.globalAlpha=fade*Math.sin(Math.PI*v);
      path([[x,y],[x+Math.sin(a)*3,y+v*19]],i%5?mint:gold,i%4?1:2.3);
      if(i%4===0)glow(x,y,10,mint);
    }
    c.globalAlpha=fade*.55;glow(0,25,60,mint);
    if(kind==='return'||kind==='waiting'){
      const gather=Math.min(1,q*1.9);
      c.globalAlpha=fade*Math.max(0,1-q)*.94;
      for(let i=0;i<14;i++){
        const a=i*tau/14+q*4,d=130*(1-gather);
        c.save();c.translate(Math.cos(a)*d,Math.sin(a)*d*.72+19);
        c.rotate(a+q*5);path([[-10,0],[10,0]],'#fff0c6',3);
        for(const x of [-10,10])path([[x,-2],[x,2]],'#fff0c6',4);
        c.restore();
      }
    }
  }
  if(['crown','return','waiting','harvest'].includes(kind)){
    const stage=kind==='harvest'?Math.max(0,(t-.49)*3):q*2;
    const size=Math.min(1,stage)*(kind==='harvest'?.54:kind==='return'?1.2:.85);
    c.globalAlpha=fade;c.translate(0,-40+35*(1-Math.min(stage,1)));c.scale(size,size);
    glow(0,0,54,mint);
    c.shadowColor=mint;c.shadowBlur=low?0:9;
    path([[-25,10],[-34,-17],[-16,-5],[-12,-23],[-5,-8],[0,-32],[7,-8],[13,-23],[17,-5],[34,-17],[25,10],[-25,10]],gold,2.4,'#86541099');
    path([[-24,15],[24,15]],gold,2);
    for(const x of [-21,0,21])glow(x,3,x===0?13:7,mint);
  }
  c.restore();
  return true;
}
