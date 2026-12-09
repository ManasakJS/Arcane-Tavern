import * as T from 'three';
import type { ArenaBiome } from './FieldBiomeTerrain3D';

type FieldBiome = Exclude<ArenaBiome,'STONE'>;
const profiles:Record<FieldBiome,readonly [number,number,number,string]> = {
  CITADEL:[11,5,199,'#785932'],
  SANCTUARY:[10,5,218,'#888199'],
  OCEAN:[10,5,190,'#4d8189'],
  NECROPOLIS:[12,5,182,'#635675'],
  VOLCANO:[11,5,184,'#a04732'],
  FOREST:[11,5,193,'#627243'],
  CHRONOS:[12,6,193,'#627e92'],
};
const rand=(seed:number)=>{const n=Math.sin(seed*127.139+8.17)*43758.5453;return n-Math.floor(n);};
const gray=(g:number)=>`rgb(${g} ${g} ${g})`;

/** Single, flat texture per half. Mortar and small bevels are drawn, not physical obstructions. */
export function makeFieldBrickDeck(biome:FieldBiome) {
  const canvas=document.createElement('canvas'), width=1024, height=384;
  canvas.width=width;canvas.height=height;
  const c=canvas.getContext('2d');
  const [cols,rows,tone,patina]=profiles[biome];
  if(c){
    c.fillStyle=gray(91);c.fillRect(0,0,width,height);
    const w=width/cols,h=height/rows;
    for(let row=0;row<rows;row++)for(let col=-1;col<cols;col++){
      const seed=97*row+col*173+45;
      const x=(col+(row%2)*.5)*w+2.1, y=row*h+2.1;
      const bw=w-4.2,bh=h-4.2;
      const v=tone+Math.round((rand(seed)-.49)*42);
      const g=c.createLinearGradient(x,y,x+bw*.34,y+bh);
      g.addColorStop(0,gray(v+12));g.addColorStop(.13,gray(v+5));
      g.addColorStop(.75,gray(v));g.addColorStop(1,gray(v-16));
      c.beginPath();c.roundRect(x,y,bw,bh,2+rand(seed+2)*2);
      c.fillStyle=g;c.fill();c.save();c.clip();
      for(let j=0;j<36;j++){
        const k=seed+113*j, gx=x+rand(k)*bw,gy=y+rand(k+1)*bh,r=2+rand(k+2)*14;
        const stain=c.createRadialGradient(gx,gy,0,gx,gy,r);
        stain.addColorStop(0,j%2?'#15121929':'#f5eee23d');
        stain.addColorStop(1,'#0000');c.fillStyle=stain;c.fillRect(gx-r,gy-r,2*r,2*r);
      }
      for(let j=0;j<76;j++){
        const k=seed+13*j+822;
        const d=.4+rand(k+2)*1.55;
        c.fillStyle=j%2?'#26212739':'#fff9ed3e';
        c.fillRect(x+rand(k)*bw,y+rand(k+1)*bh,d,d*.76);
      }
      if(rand(seed+59)>.49){
        c.strokeStyle=patina;c.globalAlpha=.27;c.lineWidth=1.25;
        const gx=x+rand(seed+5)*bw*.70,gy=y+rand(seed+7)*bh*.80;
        c.beginPath();c.moveTo(gx,gy);c.lineTo(gx+bw*.15,gy+bh*.14);
        c.lineTo(gx+bw*.32,gy+bh*.13);c.lineTo(gx+bw*.47,gy+bh*.28);c.stroke();
        c.globalAlpha=1;
      }
      c.lineWidth=1.25;c.strokeStyle='#ffffff58';
      c.beginPath();c.moveTo(x+1.5,y+bh-3);c.lineTo(x+1.5,y+4);c.lineTo(x+4,y+1.4);
      c.lineTo(x+bw-4,y+1.4);c.stroke();
      c.strokeStyle='#15101c75';c.lineWidth=1.6;
      c.beginPath();c.moveTo(x+3,y+bh-1);c.lineTo(x+bw-2,y+bh-1);
      c.lineTo(x+bw-1,y+3);c.stroke();
      c.restore();
    }
  }
  const tex=new T.CanvasTexture(canvas);
  // Linear luminance multiplies the scene's biome tint; do not bake in daylight.
  tex.anisotropy=4;
  tex.wrapS=tex.wrapT=T.ClampToEdgeWrapping;
  return tex;
}
