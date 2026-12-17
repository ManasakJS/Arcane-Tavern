Shader "ArcaneTavern/SpellCast"
{
 Properties { _Atlas("Effekseer",2D)="black" {}  _Kind("Layer",Float)=0 }
 SubShader {
 Tags {"Queue"="Transparent+25" "RenderType"="Transparent"}
 Cull Off ZWrite Off ZTest Always Blend One OneMinusSrcAlpha
 Pass {
 CGPROGRAM
 #pragma vertex vert
 #pragma fragment frag
 #pragma target 3.0
 #include "UnityCG.cginc"
 float _Kind;
 sampler2D _Atlas;
 float4 _Tint;
 float3 sprite(float2 uv,float frame){
  float2 cell=float2(fmod(frame,6),3-floor(frame/6));
  float4 c=tex2D(_Atlas,(cell+clamp(uv,.005,.995))/float2(6,4));
  return c.rgb*c.a;
 }
 float4 _Fx;
 struct V {float4 pos:SV_POSITION;float2 uv:TEXCOORD0;float4 col:COLOR;};
 V vert(appdata_full i){V o;o.pos=UnityObjectToClipPos(i.vertex);o.uv=i.texcoord.xy;o.col=i.color;return o;}
 float hash(float2 p){
  float3 q=frac(p.xyx*float3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);return frac((q.x+q.y)*q.z);
 }
 float noise(float2 p){
  float2 a=floor(p),b=frac(p);b=b*b*(3-2*b);
  return lerp(lerp(hash(a),hash(a+float2(1,0)),b.x),
   lerp(hash(a+float2(0,1)),hash(a+1),b.x),b.y);
 }
 float cloud(float2 p){
  float2x2 m=float2x2(1.82,1.07,-1.07,1.82);
  float r=.54*noise(p);p=mul(m,p)+3;r+=.27*noise(p);p=mul(m,p)+7;
  return r+.13*noise(p)+.06*noise(mul(m,p));
 }
 float3 heat(float v){
  return float3(2.4,.105,.009)*smoothstep(.08,.48,v)
       +float3(1.5,1.22,.04)*smoothstep(.42,.84,v)
       +float3(1.5,2.4,1.3)*smoothstep(.78,1.14,v);
 }
 float stroke(float x,float w){return 1-smoothstep(w,w+.008,abs(x));}
 float _Motion, _Cards;
 float2 rotate2(float2 p,float a){
  float c=cos(a),s=sin(a);
  return float2(c*p.x-s*p.y,s*p.x+c*p.y);
 }
 float segment(float2 p,float2 a,float2 b){
  float2 v=b-a;
  return length(p-a-v*saturate(dot(p-a,v)/max(dot(v,v),.00001)));
 }
 float edgeLight(float d){
  return exp(-abs(d)*115)+.32*exp(-abs(d)*28);
 }
 // Draw geometry in card space. Effekseer supplies the softer texture beneath it.
 float3 gesture(float2 p,float t,float3 hue){
  float rise=smoothstep(.02,.34,t), fade=1-smoothstep(.61,.99,t);
  float r=length(p),a=atan2(p.y,p.x);
  float hit=exp(-abs(t-.34)*16);
  float outlineGlow=0,bodyGlow=0;
  float2 q=p/(.28+.72*rise+.06*hit);
  int m=(int)_Motion;
  if(m==1){
   // Two halves of a kite shield close around a raised central boss.
   q.x=abs(q.x)-.27*(1-rise);
   float d=max(max(q.x-.38,.58*abs(q.x)-q.y-.47),q.y+.34*q.x-.46);
   outlineGlow=edgeLight(d)+.56*edgeLight(d+.056)+edgeLight(length(q)-.09);
   bodyGlow=step(d,0)*(.27+.54*exp(-abs(q.x)*17)+.53*exp(-abs(q.y+1.9*t-.94)*26));
   outlineGlow+=edgeLight(q.x)*step(d,0);
  }else if(m==2 || m==14){
   // Blade trails meet on contact.
   [unroll]for(int j=0;j<2;j++){
    float u=saturate((t-.12*j)*3.8);
    float2 b=rotate2(p,j==0?.83:-.83);
    float tip=lerp(-.75,.75,u);
    float d=segment(b,float2(tip-.94,0),float2(tip,0));
    outlineGlow+=edgeLight(d)*smoothstep(0,.19,u)*(1-smoothstep(.61,1,t))*saturate(1.3-abs(b.x)*1.6);
   }
   outlineGlow+=hit*exp(-r*6)*4;
   if(m==14)outlineGlow+=edgeLight(max(abs(q.x),abs(q.y))-.43);
  }else if(m==3){
   // Faceted shards rise at different speeds from the lower edge.
   [unroll]for(int j=0;j<7;j++){
    float k=j-3;
    float2 b=rotate2(p-float2(.114*k,-.41+.035*abs(k)),.102*k);
    float h=(.68+.24*cos(j*4.6))*smoothstep(.02+.035*abs(k),.36+.032*abs(k),t);
    float d=max(max(abs(b.x)-.078,abs(b.x)*2.8+b.y-h),-b.y);
    outlineGlow+=.82*edgeLight(d)*step(.04,h);
    bodyGlow+=step(d,0)*(.24+.54*step(0,b.x)+.43*exp(-abs(b.y-h+.21)*19));
   }
   outlineGlow+=smoothstep(.46,.72,t)*edgeLight(r-.23-.26*abs(sin(3*a)))*.63;
  }else if(m==4 || m==7){
   if(m==4){
    float2 b=abs(q);
    float d=min(max(b.x-.078,b.y-.265),max(b.x-.265,b.y-.078));
    outlineGlow=edgeLight(d);bodyGlow=.76*step(d,0);
   }
   [unroll]for(int j=0;j<6;j++){
    float phase=t*4+j*1.0472;
    float2 b=rotate2(p,phase)-float2(.38*rise,0);
    float d=length(float2(b.x*2.8,b.y))-.137*rise;
    outlineGlow+=.68*edgeLight(d);
    bodyGlow+=step(d,0)*(.38+step(0,b.x)*.47);
   }
   outlineGlow+=edgeLight(abs(q.x)+q.y-.26)*step(abs(q.x),.22)*step(6.5,m);
  }else if(m==5){
   [unroll]for(int j=0;j<5;j++){
    if(j<_Cards){
     float k=j-(_Cards-1)*.5;
     float2 b=rotate2(q-float2(.21*k*rise,-.055*abs(k)),k*.31*rise);
     float d=max(abs(b.x)-.185,abs(b.y)-.284);
     if(d<0){outlineGlow=0;bodyGlow=.12;}
     outlineGlow+=edgeLight(d)+.44*edgeLight(d+.035)+edgeLight(abs(b.x)+abs(b.y)-.106);
    }
   }
  }else if(m==6){
   float2 b=rotate2(q,-t*8);
   outlineGlow=edgeLight(length(q)-.44)+edgeLight(length(q)-.395)*pow(saturate(cos(12*a)),3);
   outlineGlow+=edgeLight(segment(b,0,float2(0,.35)))+edgeLight(segment(rotate2(q,-t*1.6),0,float2(-.22,0)));
  }else if(m==8){
   [unroll]for(int j=0;j<2;j++){
    float2 b=rotate2(p,j==0?.83:-.83);
    float x=frac((b.x+t*.26)*5)-.5;
    float d=length(float2(x*.24,b.y-(1-rise)*.46))-.082;
    outlineGlow+=edgeLight(d)*(1-smoothstep(.12,.73,abs(b.x)));
   }
  }else if(m==9 || m==13){
   float2 b=rotate2(q,t*2);
   float d=abs(b.x)+.65*abs(b.y)-.224;
   outlineGlow=edgeLight(d)+edgeLight(d+.06)+edgeLight(length(b)-.34);
   bodyGlow=.54*step(d,0);
   outlineGlow+=pow(saturate(cos(3*a-r*9+t*12)),9)*exp(-r*3)*2;
  }else if(m==10 || m==11){
   float s=m==10?1-rise*.68:rise;
   float2 b=float2(p.x,p.y*.69);
   float d=length(b)-.45*s;
   outlineGlow=edgeLight(d)+.5*edgeLight(d+.044);
   bodyGlow=pow(saturate(cos(6*a+14*length(b)+8*t)),6)*exp(-abs(d)*6);
  }else if(m==15){
   [unroll]for(int j=0;j<3;j++){
    float d=p.y+.68-1.48*t+.12*sin(7*p.x+8*t)+j*.13;
    outlineGlow+=edgeLight(d);
   }
  }else{
   float sides=m==12?8:5;
   float d=length(q)-.42-.075*cos(sides*(a+t));
   outlineGlow=edgeLight(d)+edgeLight(length(q)-.38+.087*cos(sides*(a-t)));
   bodyGlow=.56*step(d,0)*pow(saturate(cos(sides*a+11*t)),6);
  }
  float envelope=smoothstep(0,.16,t)*fade*(1-smoothstep(.76,.98,r));
  return envelope*((hue+.21)*outlineGlow*1.26+hue*bodyGlow);
 }
 float4 frag(V i):SV_Target{
  float2 p=i.uv*2-1;
  float r=length(p), a=atan2(p.y,p.x);
  float t=_Fx.x,sec=_Fx.y,seed=_Fx.z;
  float3 gold=float3(2.5,.84,.09),red=float3(1.45,.095,.012);
  if(_Kind>4.5){
   float h=i.uv.y;
   float flicker=floor(t*17);
   float x=p.x-.44*h-(noise(float2(h*12,flicker))-.5)*.38*sqrt(h)
                -(noise(float2(h*57,flicker))-.5)*.09;
   float bolt=exp(-abs(x)*124)*3+exp(-abs(x)*24)*.8;
   float fork=x+.65*max(0,.51-h);
   bolt+=exp(-abs(fork)*115)*smoothstep(.07,.35,h)*(1-smoothstep(.42,.51,h));
   float live=smoothstep(.04,.1,t)*(1-smoothstep(.24,.48,t));
   return float4(float3(.44,.76,1.7)*bolt*live*(1-smoothstep(.72,1,h)),0);
  }
  if(_Kind>3.5){
   // A tilted accretion disk. Warp the far side over the silhouette.
   float open=smoothstep(0,.42,t)*(1-smoothstep(1.43,1.85,t));
   float2 q=float2(.976*p.x+.218*p.y,.976*p.y-.218*p.x)/(.035+.965*open);
   float radius=length(q), angle=atan2(q.y,q.x);
   float edge=radius-.238;
   float phase=angle+t*3.9+radius*8;
   float2 dir=float2(cos(phase),sin(phase));
   float gas=cloud(dir*3+radius*6);
   float filaments=pow(saturate(.5+.5*cos(phase*5+19*gas)),5);
   float3 violet=float3(.51,.096,1.57);
   float3 col=violet*(.11+gas*gas*.75+filaments*.33)*exp(-abs(edge)*4);
   float bend=exp(-q.x*q.x*13);
   float y=q.y-.34*bend;
   float disc=length(float2(q.x,y*3.55));
   float w=cloud(float2(disc*18,3*q.x+4*t));
   float streak=pow(.5+.5*sin(135*disc+9*w+5*t),3);
   float3 fire=lerp(violet,gold,saturate(.68-q.x-.46*disc));
   col+=fire*(.23+streak+w*w)*smoothstep(.15,.36,disc)*(1-smoothstep(.36,.94,disc));
   float rim=exp(-abs(edge)*61);
   col+=lerp(violet,gold,.5+.5*sin(angle+3*t))*rim*2+stroke(edge,.002);
   col*=smoothstep(-.012,0,edge);
   // Near side crosses the event horizon.
   float front=abs(q.y+.044*bend);
   col+=fire*(exp(-front*74)*1.84+exp(-front*22)*w)*(1-smoothstep(.12,.89,abs(q.x)));
   float stars=0;
   [unroll] for(int k=0;k<3;k++){
    float lane=floor((angle/6.2831853+.5)*42);
    float salt=hash(float2(lane,k));
    float dr=frac(salt-t*(.37+k*.09));
    float da=frac((angle/6.2831853+.5)*42)-.5;
    stars+=exp(-abs(da)*22-abs(radius-.25-.7*dr)*85)*sin(3.14159*dr);
    angle+=radius*.76+t*.4;
   }
   col+=stars*float3(2,1.4,3);
   float mask=1-smoothstep(.84,1,radius);
   float alpha=1-smoothstep(.24,.78,radius);
   float pop=exp(-abs(t-1.83)*23);
   col=col*mask*open+pop*(violet+1)*exp(-abs(p.y)*160-abs(p.x)*4);
   return float4(col,alpha*open);
  }
  if(_Kind>2.5){
   float f=saturate(t)*23;
   float3 light=sprite(i.uv,floor(f));
   light=lerp(light,sprite(i.uv,min(23,floor(f)+1)),frac(f));
   float wave=r-.12-.74*sqrt(saturate(t));
   float pulse=sin(3.14159*saturate(t));
   float sigil=stroke(wave,.004)+.6*stroke(wave+.047,.002);
   sigil+=stroke(wave+.09+.039*cos(6*a+t*5),.002);
   float sparks=pow(saturate(cos(32*a+3*t+seed)),26)*exp(-abs(r-.28-.33*t-.12*sin(15*a))*90);
   float3 glow=_Tint.rgb*(sigil*.34+exp(-r*r*6)*.46+sparks*3);
   // Keep the silhouette legible even on bright restoration and draw atlases.
   float reveal=smoothstep(.48,.83,t);
   float3 textureGlow=light/(1+light*1.7)*(.25+.74*reveal+.52*smoothstep(.25,.68,r));
   float3 shape=gesture(p,t,_Tint.rgb);
   float opacity=smoothstep(0,.06,t)*(1-smoothstep(.82,1,t));
   float shade=.48*pulse*(1-smoothstep(.28,.65,r));
   return float4((textureGlow+glow*pulse*.48+shape)*opacity,shade*opacity);
  }
  if(_Kind<.5){
   float pre=smoothstep(-.79,-.22,t)*(1-smoothstep(0,.22,t));
   float pulse=saturate(1-abs(t)*4);
   float2 q=float2(cos(a),sin(a));
   float d=r-.47-.14*pre;
   float ring=stroke(d,.004)+.55*stroke(d+.053,.002);
   float teeth=pow(saturate(cos(36*a+5*sec)),5)*stroke(d+.025,.018);
   float glyph=stroke(d+.073-.045*cos(6*a-4*sec),.003);
   float aura=pre*(ring+teeth+glyph*.57);
   float3 col=gold*aura*.61+red*pre*(exp(-abs(d)*20)+.09*exp(-r*r*4));
   float w=cloud(p*5+seed);
   float j=abs(sin(6*a+seed+5*w+.9*noise(p*21)));
   float cracks=exp(-22*j*r)+.36*exp(-7*j*r);
   float live=smoothstep(-.12,.12,t)*(1-smoothstep(.22,1.6,t));
   col+=live*cracks*(1-smoothstep(.35,.95,r+w*.22))*(gold+red);
   float wave=r-.12-sqrt(max(0,t))*1.62;
   col+=(gold*stroke(wave,.005)+red*exp(-abs(wave)*32))*step(0,t)*(1-smoothstep(.08,.32,t));
   col+=gold*(pulse*exp(-r*r*4)*.53+exp(-r*r*10)*live*.26);
   return float4(col*(1-smoothstep(.89,1,r)),0);
  }
  if(_Kind<1.5){
   float h=i.uv.y;
   float2 f=float2(p.x*2.35,h*3.4-sec*3.65)+seed;
   float twist=cloud(f*.9)-.5;
   float n=cloud(f*1.7+twist*1.8);
   float x=abs(p.x+twist*.66*h);
   float rise=smoothstep(-.055,.11,t);
   float die=smoothstep(.19,1.18,t);
   float body=1.08-x*1.62-h*.92+(n-.49)*1.57+twist*.88-die*.9;
   float fade=smoothstep(0,.125,h)*(1-smoothstep(.69,1,h))*(1-smoothstep(.75,1,x))*rise*(1-die);
   float smoke=saturate((n+.56-x-h*.5)*2)*smoothstep(.19,.53,t)*(1-smoothstep(.64,1.51,t))*(1-smoothstep(.54,1,h))*smoothstep(0,.22,h);
   float3 col=heat(body)*fade*.76+float3(.078,.046,.042)*smoke*.47;
   float2 grid=float2(p.x*19+sin(7*h+seed),h*9-sec*6);
   float2 cell=frac(grid)-.5;
   float ember=step(.88,hash(floor(grid)+seed))*exp(-abs(cell.x)*16-abs(cell.y)*6);
   col+=gold*ember*rise*(1-die)*(1-smoothstep(.68,1,h))*smoothstep(0,.1,h);
   return float4(col, saturate(fade*body*.86+smoke*.72));
  }
  // Flaming bolide with a hot bow and a narrowing trail.
  float y=i.uv.y;
  float2 b=float2(p.x,(y-.118)*5.4);
  float n=cloud(float2(p.x*3.2,y*6-sec*10)+seed);
  float rr=length(b)+.22*(n-.5);
  float tail=saturate(1-abs(p.x+.22*y*sin(y*9+seed))*1.84-y*.94+(n-.5)*1.2);
  float core=1-smoothstep(.33,.48,rr);
  float3 col=heat(tail)*smoothstep(.016,.12,y)*(1-smoothstep(.5,1,y));
  col+=gold*.86*exp(-abs(rr-.45)*12);
  float lava=cloud(b*4+seed+float2(sec*2,0));
  float fissure=1-smoothstep(.016,.074,abs(lava-.52));
  col=lerp(col,float3(.12,.023,.006)+heat(.21+.58*fissure),core);
  return float4(col*_Fx.w,.99*core*_Fx.w);
 }
 ENDCG
 }
 }
}
