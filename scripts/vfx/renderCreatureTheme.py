import sys, math, subprocess
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from pathlib import Path
W,H=640,360
X,Y=np.meshgrid(np.linspace(-1,1,W,dtype=np.float32),np.linspace(-1,1,H,dtype=np.float32))
THEMES={
 'GRAY':((100,129,174),(159,176,205),'time'),
 'RED':((170,57,17),(255,140,45),'ember'),
 'BLUE':((35,102,182),(92,199,247),'water'),
 'GREEN':((33,128,59),(135,224,116),'forest'),
 'WHITE':((164,144,89),(255,237,171),'holy'),
 'BLACK':((100,40,102),(186,91,158),'shadow'),
 'YELLOW':((166,118,36),(241,192,87),'gold'),
 'MULTI':((63,130,115),(144,203,178),'primeval'),
 'COLORLESS':((96,101,115),(175,188,199),'neutral'),
}
def smooth(x):
 x=np.clip(x,0,1);return x*x*(3-2*x)
def generate(theme,path):
 base,accent,kind=THEMES[theme]
 rng=np.random.default_rng(362+list(THEMES).index(theme))
 particles=[(rng.uniform(-.88,.88),rng.uniform(-.75,.75),rng.uniform(.025,.09),rng.uniform(.4,1),rng.uniform(0,2*math.pi)) for _ in range(25)]
 edge=smooth((1-np.abs(X))/.22)*smooth((1-np.abs(Y))/.23)
 center=smooth((np.sqrt((X/.88)**2+(Y/.97)**2)-.33)/.55)
 proc=subprocess.Popen(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','rgb24','-video_size',f'{W}x{H}','-framerate','24','-i','-','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(path)],stdin=subprocess.PIPE)
 for i in range(121):
  t=i/24; fade=smooth(t/.38)*smooth((5.04-t)/.95)
  # Two asymmetrical clouds drift outside the subject area; center stays dark.
  g1=np.exp(-(((X+.59-.05*math.sin(t*.8))/.54)**2+((Y+.08+.1*math.cos(t*.6))/.72)**2))
  g2=np.exp(-(((X-.56-.07*math.sin(t*.67))/.54)**2+((Y-.16-.08*math.sin(t*.8))/.68)**2))
  wave=(.5+.5*np.sin(6*X+3*Y-1.2*t+.6*np.sin(4*Y+t)))**3
  p=(.28*g1+.31*g2+.045*wave)*center*edge
  rgb=(p[:,:,None]*np.array(base)[None,None,:]*fade).astype(np.uint8)
  im=Image.fromarray(rgb)
  lay=Image.new('RGBA',(W,H));d=ImageDraw.Draw(lay)
  def draw_arc(cx,cy,r,aspect,a0,a1,alpha,width=1):
   d.arc((cx-r,cy-r*aspect,cx+r,cy+r*aspect),a0,a1,fill=(*accent,int(alpha*fade)),width=width)
  if kind in ['time','holy','gold','neutral']:
   # Fine rotating arcs sit at sides rather than crossing the face.
   for cx,cy,sgn in [(112,172,1),(528,190,-1)]:
    for j,r in enumerate([77,96,116]):
     a=(t*14*sgn+j*61)%360;draw_arc(cx,cy,r,.83,a,a+110,56-j*6,1)
    if kind in ['time','gold','holy','neutral']:
     for j in range(12):
      a=j*math.pi/6+sgn*t*.12; x=cx+84*math.cos(a);y=cy+70*math.sin(a)
      d.line((x,y,cx+90*math.cos(a),cy+75*math.sin(a)),fill=(*accent,int((49 if kind=='time' else 33)*fade)),width=1)
  else:
   # Each element has a recognizable silhouette but remains behind the peripheral dark gradient.
   for side in [-1,1]:
    for j in range(4):
     pts=[]
     for k in range(64):
      z=k/63
      if kind=='ember':
       y=325-280*z; x=W/2+side*(215+j*12-22*z+20*math.sin(z*4-t*1.45+j*.7))
      elif kind=='water':
       y=165+72*math.sin(z*math.pi)+j*15; x=W/2+side*(305-170*z+13*math.sin(z*6-t*1.1+j*.8))
      elif kind=='forest':
       y=318-258*z; x=W/2+side*(239+j*8-36*math.sin(z*2.8)+10*math.sin(z*5-t*.5+j*.8))
      elif kind=='shadow':
       y=310-260*z; x=W/2+side*(210+j*13+20*math.sin(z*5-t*.72+j*.8))
      else: # primal time-rift, expanding from the edge
       y=165+105*math.sin(z*math.pi)+j*8; x=W/2+side*(306-162*z+14*math.sin(z*7-t*.84+j))
      pts.append((x,y))
     d.line(pts,fill=(*accent,int((49-j*7)*fade)),width=1)
     if kind=='forest' and j<2:
      for k in [12,25,41,53]:
       cx,cy=pts[k];sgn=side*(1 if k%2 else -1)
       d.polygon([(cx,cy),(cx+sgn*8,cy-7),(cx+sgn*5,cy-1)],fill=(*accent,int(34*fade)))
     if kind=='ember':
      for k in [5,17,29,41,55]:
       cx,cy=pts[k];d.line((cx,cy,cx-side*2,cy-7),fill=(*accent,int(38*fade)),width=1)
  for x0,y0,v,brightness,phase in particles:
   x=x0+.035*math.sin(t*.9+phase); y=(y0-v*t+1.0)%2-1.0
   if abs(x)<.39 and abs(y)<.48: continue
   a=int(66*fade*brightness*(.6+.4*math.sin(t*1.5+phase)))
   cx=(x+1)*W/2;cy=(y+1)*H/2
   d.ellipse((cx-1,cy-1,cx+1,cy+1),fill=(*accent,a))
  im=Image.alpha_composite(im.convert('RGBA'),lay.filter(ImageFilter.GaussianBlur(.35))).convert('RGB')
  proc.stdin.write(im.tobytes())
 proc.stdin.close()
 if proc.wait():raise RuntimeError('ffmpeg background failed')
if __name__=='__main__':generate(sys.argv[1],Path(sys.argv[2]))
