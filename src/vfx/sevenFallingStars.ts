import type {Point} from './types';

export const STARS_ID='dec13-ember-019';
export const flightMs=(index:number)=>index===6?480:320;
export type Star={at:Point;index:number;start:number};
const tau=Math.PI*2;

// Canvas units are CSS pixels. All particles are functions of time, so dropped
// frames never accumulate velocity or shift contact away from the resolved hit.
export function drawStar(c:CanvasRenderingContext2D,star:Star,age:number,w:number,h:number,low:boolean){
  const {at,index:i}=star, last=i===6, flight=flightMs(i);
  const t=age/flight, u=(age-flight)/(last?850:575);
  if(u>=1||age<0)return false;
  const scale=Math.max(.48,Math.min(1.35,Math.min(w/1080,h/640)))*(last?1.42:1);
  const hash=(n:number)=>{const x=Math.sin(53*i+n*72.33)*8934;return x-Math.floor(x)};
  const line=(x:number,y:number,a:number,b:number,col:string,width:number)=>{
    c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=col;c.lineWidth=width;c.stroke();
  };
  const light=(x:number,y:number,r:number,color:string)=>{
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(.35,'#ff520871');g.addColorStop(1,'#d8140000');
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  };
  c.save();
  c.translate(at.x,at.y);c.scale(scale,scale);
  c.globalCompositeOperation='lighter';
  if(t<1){
    c.save();c.scale(1,.51);
    c.globalAlpha=.7*Math.sin(t*Math.PI);
    c.rotate(t*1.3);c.strokeStyle='#ff9227';c.lineWidth=2;
    for(let j=0;j<7;j++){
      c.rotate(tau/7);c.beginPath();c.arc(0,0,55-20*t,0,.75);c.stroke();
      line(41,0,60,0,'#ffcd78',1.3);
    }
    c.restore();
  }
  if(u<.16){
    const slope=(at.x<w*.25?1:at.x>w*.75?-1:i%2?1:-1)*(.45+.48*hash(3));
    const dy=(at.y+100)/scale,dx=slope*Math.max(dy,290);
    const f=1-Math.pow(Math.min(1,t),1.65);
    c.save();c.translate(dx*f,-dy*f);c.rotate(Math.atan2(dx,dy));
    c.globalAlpha=1-Math.max(0,u)/.16;
    light(0,-12,104,'#ffbf45');
    for(let j=0;j<(low?22:46);j++){
      const d=(hash(j)+age*.002)%1, y=-d*235,x=(hash(j+65)-.5)*(46-25*d)+Math.sin(d*9+i)*4;
      line(x,y,x*.55,y-20-105*hash(j+8),j%4?'#ff390033':'#ffac555e',1+hash(j+1)*8*(1-d));
    }
    for(let j=0;j<3;j++){
      const r=[25,17,10][j],len=[265,178,95][j];
      const g=c.createLinearGradient(0,8,0,-len);
      g.addColorStop(0,['#ff3b00','#ff9d1c','#fffee2'][j]);g.addColorStop(1,'#ff250000');
      c.fillStyle=g;c.beginPath();c.moveTo(-r,0);c.lineTo(0,-len);c.lineTo(r,0);c.fill();
    }
    light(0,0,39,'#fffdd0');
    if(t<1){
      c.globalCompositeOperation='source-over';c.rotate(age*.008+i);
      for(let j=0;j<10;j++){
        const a=j*tau/10,b=a+tau/10,r=14+hash(j)*6,R=14+hash((j+1)%10)*6;
        c.beginPath();c.moveTo(2,-4);c.lineTo(r*Math.cos(a),r*Math.sin(a));c.lineTo(R*Math.cos(b),R*Math.sin(b));c.closePath();
        c.fillStyle=['#541619','#9a3115','#2a1020','#481225'][j%4];c.fill();
        c.lineWidth=j%3?.65:1.75;c.strokeStyle=j%3?'#ff6914':'#ffdb61';c.stroke();
      }
    }
    c.restore();
  }
  if(u>=0){
    const fade=(1-u)**2, spread=1-(1-u)**3;
    c.globalAlpha=fade;light(0,0,157,'#fff398');
    c.save();c.scale(1,.46);
    for(let k=0;k<2;k++){
      c.beginPath();c.arc(0,0,14+spread*(k?142:107),0,tau);
      c.strokeStyle=k?'#ff6c1f':'#ffdd89';c.lineWidth=(k?3:8)*fade;c.stroke();
    }
    c.restore();
    for(let j=0;j<(low?34:78);j++){
      const a=hash(j)*tau,r=(25+hash(j+91)*148),v=hash(j+58);
      const x=Math.cos(a)*spread*r,y=Math.sin(a)*spread*r*.52-165*u*v+155*u*u;
      c.globalAlpha=(1-u)*(1-u*v);
      line(x,y,x+Math.cos(a)*18*fade,y+Math.sin(a)*11*fade-9*v*fade,
        j%3?'#ff7019':'#fff6af',.65+3*v*fade);
      if(j%7===0)light(x,y,13*(1-u),'#ffac45');
    }
    c.globalAlpha=Math.max(0,1-3*u);
    light(0,0,83,'#ffffff');c.scale(1,.065);light(0,0,201,'#ffffef');
  }
  c.restore();
  return true;
}
