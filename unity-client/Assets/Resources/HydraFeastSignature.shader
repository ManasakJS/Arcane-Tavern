Shader "ArcaneTavern/HydraFeastSignature"
{
 Properties {
  _Mode("Layer",Float)=0
  _Depth("Write depth",Float)=0
  _Wraith("Spectral Onslaught",Float)=0
  _Atlas("Baked Effekseer atlas",2D)="black"{}
  _Hue("Light",Color)=(0.3,0.6,0.2,1)
 }
 SubShader {
  Tags{"Queue"="Transparent+29" "RenderType"="Transparent"}
  Pass {
   Cull Off ZWrite [_Depth] ZTest LEqual Blend One OneMinusSrcAlpha
   CGPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #pragma target 3.0
   #include "UnityCG.cginc"
   sampler2D _Atlas;
   float _Mode,_Wraith;float4 _Hydra,_Hue;
   struct V{float4 clip:SV_POSITION;float3 normal:TEXCOORD0;float3 world:TEXCOORD1;float2 uv:TEXCOORD2;};
   V vert(appdata_base v){
    V o;o.clip=UnityObjectToClipPos(v.vertex);o.normal=UnityObjectToWorldNormal(v.normal);
    o.world=mul(unity_ObjectToWorld,v.vertex).xyz;o.uv=v.texcoord;return o;
   }
   float h(float2 p){float3 q=frac(p.xyx*.1031);q+=dot(q,q.yzx+37.03);return frac((q.x+q.y)*q.z);}
   float grain(float2 p){
    float2 i=floor(p),f=frac(p);f=f*f*(3-2*f);
    return lerp(lerp(h(i),h(i+float2(1,0)),f.x),lerp(h(i+float2(0,1)),h(i+1),f.x),f.y);
   }
   float sharp(float d,float w){return 1-smoothstep(w,w+max(.002,fwidth(d)),abs(d));}
   float3 baked(float2 uv,float f){
    float2 tile=float2(fmod(f,6),3-floor(f/6));
    float4 tex=tex2D(_Atlas,(tile+clamp(uv,.006,.994))/float2(6,4));
    return tex.rgb*tex.a;
   }
   float4 frag(V i,float face:VFACE):SV_Target{
    float t=_Hydra.x,alpha=_Hydra.y,u=_Hydra.z,k=_Hydra.w;
    if(alpha<.001)return 0;
    float2 p=i.uv*2-1;
    float r=length(p),a=atan2(p.y,p.x);
    float3 hue=_Hue.rgb;
    if(_Mode<2.5){
     if(face<0)discard;
     float3 normal=normalize(i.normal),v=normalize(_WorldSpaceCameraPos-i.world);
     float3 keylight=normalize(float3(-.42,.78,-.49));
     float rim=pow(1-saturate(dot(normal,v)),2.85);
     float shade=.49+.64*saturate(dot(normal,keylight));
     if(_Mode>1.5){
      float pupil=sharp(p.x+.13*p.y,.071)*(1-smoothstep(.66,.91,abs(p.y)));
      float3 ember=hue*(.54+1.78*(1-pupil))+float3(.13,.28,.055)*rim;
      return float4(ember*alpha,alpha);
     }
     float2 grid=i.uv*float2(23,34);
     grid.x+=.5*fmod(floor(grid.y),2);
     float2 cell=frac(grid)-.5;
     float rimScale=(abs(cell.x)*.82+abs(cell.y)*.94)+.19*length(cell);
     float seam=sharp(rimScale-.419,.027);
     float relief=exp(-abs(cell.y+.50*abs(cell.x)+.093)*16);
     float damp=grain(i.world.xz*67+i.world.y*29)*.30;
     float gloss=pow(saturate(dot(reflect(-keylight,normal),v)),22);
     float bands=grain(float2(i.uv.x*55,i.uv.y*12))+grain(i.uv*93)*.25;
     float3 green=hue*(.44+.66*bands+damp)*(1-.64*seam);
     green=lerp(green,float3(.12,.22,.105),smoothstep(.37,.85,bands)*.57);
     float3 bounced=float3(.32,.48,.093)*saturate(1.14-i.world.y*.64);
     float3 shadeScales=green*shade+float3(.47,.56,.39)*(rim*.54+relief*.23+gloss*.73)+bounced*.24;
     float3 horn=hue*(shade*(.63+.31*bands)+rim*.24+gloss*.25);
     float3 mode=lerp(shadeScales,horn,step(.5,_Mode));
     if(_Wraith>.5){
      float wave=grain(float2(i.uv.x*12,i.uv.y*3-t*.67));
      float ghost=pow(saturate(wave),3);
      float veins=sharp(sin(i.uv.y*58+i.uv.x*13+wave*7-t*3.4),.106)*pow(wave,1.4);
      float3 ghostGreen=float3(.075,.83,.48);
      float ridge=pow(rim,3.8);
      float3 phantom=mode*.17+float3(.013,.074,.055)*shade+mode*gloss*.26
        +ghostGreen*(.075*rim+ghost*.19+veins*.41+seam*.028+ridge*(.74+.30*k))
        +float3(.77,.70,.32)*(gloss*.36*rim+.28*ridge*ghost);
      if(u>.03){
       float rag=grain(i.uv*float2(41,69))+wave*.24;
       float burn=smoothstep(u-.084,u,rag);
       phantom+=ghostGreen*.72*(1-burn)*smoothstep(u-.16,u-.067,rag);
       alpha*=burn;
       if(alpha<.009) discard;
      }
      return float4(phantom*alpha,alpha);
     }
     return float4(mode*alpha,alpha);
    }
    float edge=1-smoothstep(.76,1,r);
    if(_Mode>8.5 && _Mode<9.5){
     float n=grain(p*7)+grain(p*22)*.22;
     float borders=sharp(r-.71+(n-.45)*.29,.012)*smoothstep(.31,.83,grain(p*17+7));
     float cracks=pow(saturate(cos(a*13+19*r+grain(p*12)*5)),25)*smoothstep(.18,.61,r)*edge;
     float basin=exp(-dot(p*float2(1.13,1.31),p*float2(1.13,1.31))*3.4);
     float g=(borders*.87+cracks*.28)*(.66+.34*sin(t*7+n*8));
     return float4((hue*g+float3(.009,.036,.026)*basin)*alpha*edge,saturate((basin*.91+n*.11)*alpha*edge));
    }
    if(_Mode>9.5){
     float2 slip=float2(u*.71+k,-u*.39+k*.21);
     float smoke=grain(float2(p.x*4.1,p.y*3.0)+slip)*.67+grain(p*10+slip*1.41)*.33;
     float swirl=sharp(sin(p.y*8+p.x*4+smoke*5+t*2.9),.12)*smoke;
     float a1=saturate((smoke-.25)*1.5)*pow(saturate(1-length(p)),1.30)*alpha;
     return float4((hue*(.24+swirl*.32)+float3(.007,.037,.038))*a1,a1*.71);
    }
    if(_Mode>7.5){
     float3 n=normalize(i.normal),v=normalize(_WorldSpaceCameraPos-i.world);
     float stain=grain(i.world.xz*28)+grain(i.world.xz*66)*.34;
     float l=.46+.54*abs(n.y);
     float bevel=pow(1-saturate(dot(v,n)),3);
     return float4((hue*(.42+stain*.63)*l+hue*bevel*.25)*alpha,alpha);
    }

    if(_Mode<3.5){
     float vapour=grain(p*13+float2(0,-t*.55))*.34+grain(p*6+t*.33)*.59;
     float cracks=pow(saturate(cos(a*7+4*grain(p*13))),17)*
        exp(-abs(r-.49+.10*sin(3*a))*10);
     float hollow=exp(-dot(p*float2(.87,1.19),p*float2(.87,1.19))*4);
     float burn=(cracks*.49*edge+vapour*hollow*.13)*alpha;
     return float4(hue*burn,saturate((hollow*.89+cracks*.53)*alpha*edge));
    }
    if(_Mode<4.5||_Mode>6.5){
     float f=saturate(u)*23;
     float3 dust=lerp(baked(i.uv,floor(f)),baked(i.uv,min(23,floor(f)+1)),frac(f));
     dust=dust/(1+.45*dust);
     return float4(dust*(hue+.15)*alpha*edge*(_Mode<4.5?1.24:2.06),0);
    }
    if(_Mode<5.5){
     float arc=pow(saturate(cos(5*a-7*t+k)),11)*exp(-abs(r-.33)*8);
     float seed=exp(-dot(p*float2(1,1.4),p*float2(1,1.4))*21);
     float tail=exp(-abs(p.x-.15*sin(6*p.y+t))*10)*smoothstep(.03,.23,i.uv.y)*(1-smoothstep(.5,1,i.uv.y));
     return float4((hue*(seed*1.19+arc*.23+tail*.29)+float3(.42,.47,.17)*seed)*alpha*edge,0);
    }
    float d=.20+.63*sqrt(u);
    float grit=pow(saturate(cos(7*a+10*r+k+3*grain(p*9))),13)*exp(-abs(r-d)*19);
    float scar=sharp(r-d,.009)*smoothstep(.08,.81,cos(6*a+4*r));
    float burst=exp(-r*r*7-u*6);
    return float4((hue*(grit*1.0+scar*.67)+float3(.45,.59,.25)*burst*1.35)*alpha*edge,0);
   }
   ENDCG
  }
 }
}
