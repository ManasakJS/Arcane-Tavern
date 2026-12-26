"""Build compact VFX sprites from the original Grok footage. No network I/O.
Usage: python scripts/generate-red-lite-atlases.py RAW_CLIP_DIRECTORY
Use safe moving spans; feather original edges before any fitting, preserve all
frames' shared registration and leave a transparent black border."""
from pathlib import Path
import sys, subprocess
import numpy as np
from PIL import Image
root=Path(sys.argv[1]); dest=Path(__file__).resolve().parent.parent/'public'/'fx'/'red-lite'; dest.mkdir(parents=True,exist_ok=True)
# Revised shots preserve main subjects; the original trimmed spans keep
# sparks/soft trails away from the source border without freezing motion.
spec={
 'impact':('red-impact-V2',.15,2.6),
 'wave':('red-wave',0,4.8),
 'buff':('red-buff-V2',.12,1.91),
 'armor':('red-armor',.05,4.8),
 'summon':('red-summon',.05,4.05),
 'mana':('red-mana',.05,4.22),
 'insight':('red-insight-V2',.05,4.1),
 'bind':('red-bind',1.05,4.25),
 'ritual':('red-ritual-V2',.05,4.3),
 'meteor':('red-meteor',.05,5.0),
}
W,H=256,144
def smooth(x):
 x=np.clip(x,0,1);return x*x*(3-2*x)
for k,(name,start,end) in spec.items():
 raw=subprocess.check_output(['ffmpeg','-v','error','-ss',str(start),'-t',str(end-start),'-i',str(root/(name+'.mp4')),'-an','-vf','fps=24,scale=640:352','-f','rawvideo','-pix_fmt','rgb24','-'])
 a=np.frombuffer(raw,dtype=np.uint8).reshape(-1,352,640,3)
 assert len(a)>=25,(k,len(a))
 a=a[np.linspace(0,len(a)-1,30).round().astype(int)].astype(float)
 # Soften only original edges; body/core safely inside remains unaffected.
 yy,xx=np.mgrid[:352,:640]
 mask=smooth(np.minimum(xx,639-xx)/45)*smooth(np.minimum(yy,351-yy)/34)
 a*=mask[None,:,:,None]
 # remove faint codec black noise, retain warm luminous highlights.
 a=np.clip((a-4)*255/251,0,255).astype(np.uint8)
 active=(a.max(axis=3)>32).any(axis=0); ys,xs=np.where(active)
 assert xs.size>0,k
 # Static crop around UNION of moving frames (no per-frame scale jitter).
 cx=(xs.min()+xs.max())*.5;cy=(ys.min()+ys.max())*.5
 # Meteor origin keeps its flight registration and does not follow the sprite.
 w=max(xs.max()-xs.min()+1,(ys.max()-ys.min()+1)*16/9)*1.15
 h=w*9/16
 box=(int(np.floor(cx-w/2)),int(np.floor(cy-h/2)),int(np.ceil(cx+w/2)),int(np.ceil(cy+h/2)))
 # The VFX canvas is itself transparent above the game board. Real alpha
 # is essential: a black matte with screen blending is still an opaque box
 # when no previous canvas pixel exists.
 canvas=Image.new('RGBA',(W*6,H*5),(0,0,0,0))
 for i,frame in enumerate(a):
  rgb=np.asarray(Image.fromarray(frame).crop(box).resize((W,H),Image.Resampling.LANCZOS)).astype(float)/255
  light=rgb.max(axis=-1); alpha=smooth((light-.015)/.19)
  clean=np.clip(rgb/np.maximum(.40,alpha[:,:,None]),0,1)
  rgba=np.uint8(np.clip(np.dstack([clean,alpha])*255,0,255))
  tile=Image.fromarray(rgba,'RGBA')
  canvas.paste(tile,((i%6)*W,(i//6)*H))
 canvas.save(dest/(k+'.webp'),quality=85,method=6,alpha_quality=90)
 print(f'{k}: {len(a)} frames, shared crop {box}, {int((dest/(k+".webp")).stat().st_size/1024)} KB',flush=True)
