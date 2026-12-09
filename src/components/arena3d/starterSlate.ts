import { CanvasTexture, ClampToEdgeWrapping, SRGBColorSpace } from 'three';

const noise = (n: number) => {
  const v = Math.sin(n * 91.731 + 17.19) * 43588.19;
  return v - Math.floor(v);
};

/** Finely weathered ash-grey stone, mapped once per playable half. */
export function makeStarterSlate() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const c = canvas.getContext('2d');
  if (c) {
    c.fillStyle = '#313137';
    c.fillRect(0,0,1024,384);
    const cols = 9, rows = 4, w = 1024 / cols, h = 384 / rows;
    for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) {
      const k = j*25+i;
      const x = i*w + (j%2)*w*.36 + 1.5, y=j*h+1.5;
      const w1=w-3,h1=h-3;
      const t=126+Math.floor(noise(k+10)*26);
      const gradient = c.createLinearGradient(x,y,x+w1,y+h1);
      gradient.addColorStop(0,`rgb(${t+9},${t+6},${t+3})`);
      gradient.addColorStop(0.48,`rgb(${t},${t-1},${t-2})`);
      gradient.addColorStop(1,`rgb(${t-24},${t-23},${t-20})`);
      c.fillStyle = gradient;
      c.beginPath();
      c.roundRect(x,y,w1,h1,3+Math.floor(noise(k)*4));
      c.fill();
      c.save();
      c.clip();
      for (let g=0;g<33;g++) {
        const n=k*117+g*7, px=x+noise(n)*w1, py=y+noise(n+1)*h1;
        const r=1+noise(n+2)*26;
        const patina=c.createRadialGradient(px,py,0,px,py,r);
        patina.addColorStop(0,g%2?'rgba(242,233,211,0.105)':'rgba(33,30,28,0.13)');
        patina.addColorStop(1,'rgba(0,0,0,0)');
        c.fillStyle=patina;c.fillRect(px-r,py-r,2*r,2*r);
      }
      if (i%3===0 || noise(k+40)>.7) {
        const dx=x+noise(k+6)*w1*.8, dy=y+noise(k+12)*h1*.75;
        c.beginPath();c.moveTo(dx,dy);c.lineTo(dx+13,dy+3);c.lineTo(dx+21,dy+19);c.lineTo(dx+39,dy+22);
        c.strokeStyle='#46454a99';c.lineWidth=.9;c.stroke();
        c.translate(.45,1.1);c.strokeStyle='#c8c5bd44';c.lineWidth=.65;c.stroke();
      }
      c.restore();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  return texture;
}

