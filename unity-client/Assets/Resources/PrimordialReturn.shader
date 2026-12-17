Shader "ArcaneTavern/PrimordialReturn"
{
 Properties {
  _Layer("Material type",Float)=0
  _WriteDepth("Depth",Float)=0
  _Atlas("Effekseer dust",2D)="black"{}
  _Tint("Accent",Color)=(1,1,1,1)
 }
 SubShader {
  Tags{"Queue"="Transparent+30" "RenderType"="Transparent"}
  Pass {
   Cull Off ZTest LEqual ZWrite [_WriteDepth] Blend One OneMinusSrcAlpha
   CGPROGRAM
   #pragma target 3.0
   #pragma vertex VS
   #pragma fragment PS
   #include "UnityCG.cginc"
   float _Layer;
   float4 _Beat,_Tint;
   sampler2D _Atlas;
   struct V {float4 clip:SV_POSITION;float3 w:TEXCOORD0;float3 norm:TEXCOORD1;float2 uv:TEXCOORD2;};
   V VS(appdata_base v){
    V o;o.clip=UnityObjectToClipPos(v.vertex);o.w=mul(unity_ObjectToWorld,v.vertex).xyz;
    o.norm=UnityObjectToWorldNormal(v.normal);o.uv=v.texcoord;return o;
   }
   float hash(float2 p){float3 h=frac(p.xyx*.1031);h+=dot(h,h.yzx+33.33);return frac((h.x+h.y)*h.z);}
   float noise2(float2 x){
    float2 g=floor(x),f=frac(x);f=f*f*(3-2*f);
    return lerp(lerp(hash(g),hash(g+float2(1,0)),f.x),lerp(hash(g+float2(0,1)),hash(g+1),f.x),f.y);
   }
   float ridgeMask(float x,float wid){return 1-smoothstep(wid,wid+max(fwidth(x),.003),abs(x));}
   float3 atlas(float2 uv,float f){
    float2 cell=float2(fmod(f,6),3-floor(f/6));
    float4 sp=tex2D(_Atlas,(cell+clamp(uv,.006,.994))/float2(6,4));return sp.rgb*sp.a;
   }
   float4 PS(V i,float facing:VFACE):SV_Target{
    float t=_Beat.x,opacity=_Beat.y,age=_Beat.z,k=_Beat.w;
    if(opacity<.002)discard;
    float2 p=i.uv*2-1;float angle=atan2(p.y,p.x),r=length(p);
    float edge=1-smoothstep(.75,1,r);
    float3 gold=float3(.98,.72,.22),lime=float3(.53,.86,.23),red=float3(1,.10,.17),bluelight=float3(.10,.59,.66);
    float3 hue=_Tint.rgb;
    if(_Layer<2.5){
     float3 nm=normalize(i.norm)*sign(facing),eye=normalize(_WorldSpaceCameraPos-i.w);
     float3 sun=normalize(float3(-.47,.82,.24));
     float light=.32+.66*saturate(dot(nm,sun))+.16*saturate(dot(nm,float3(.68,.44,-.24)));
     float rim=pow(1-saturate(dot(nm,eye)),2.70);
     float fleck=noise2(i.w.xz*39+i.w.y*11)*.34+noise2(i.uv*48)*.30;
     if(_Layer<.5){
      float2 q=i.uv*float2(13,8)+float2(k,k*.347);
      float groove=ridgeMask(sin(q.x*3+noise2(q*1.85)*2),.13);
      float moss=smoothstep(.60,.95,noise2(q*.71)+max(0,nm.y)*.39);
      float grain=noise2(q*7)*.48+noise2(float2(q.x*12,q.y*3))*.34;
      float3 bark=lerp(float3(.045,.025,.010),float3(.42,.281,.112),saturate(fleck*.42+grain*.86));
      bark=lerp(bark,float3(.113,.259,.038),moss*.88)*(1-.46*groove);
      float seam=groove*pow(saturate(cos(q.y*2-t*4+noise2(q)*2)),8);
      return float4((bark*light+gold*.29*rim+lime*.51*seam)*opacity,opacity);
     }
     if(_Layer<1.5){
      float moss=smoothstep(.44,.75,noise2(i.w.xz*13+i.w.y*6)*.60+max(0,nm.y)*.38);
      float hair=ridgeMask(noise2(i.uv*8+fleck)-.50,.013);
      float3 stone=lerp(float3(.26,.265,.19),float3(.44,.43,.28),fleck)*(1-.34*hair);
      stone=lerp(stone,float3(.20,.34,.068),moss*.85);
      float rake=ridgeMask(abs(p.x)-.26,.007)*smoothstep(.13,.58,abs(p.y))*.4;
      return float4((stone*light+gold*rim*.27+lime*rake*.23)*opacity,opacity);
     }
     float vein=exp(-abs(p.x)*25)+ridgeMask(frac(i.uv.y*7-abs(p.x)*2)-.50,.036)*exp(-abs(p.x)*1.2)*.42;
     float3 tissue=lerp(hue*.45,hue*.93,fleck+rim*.22);
     float shine=.52+.48*abs(dot(sun,nm));
     return float4((tissue*shine+lerp(gold,red,saturate(hue.r-hue.g))*vein*.39+lime*rim*.12)*opacity,opacity);
    }
    if(_Layer<3.5){
     float a=abs(p.y);
     float width=.27+.17*sin(p.x*5+k)+.058*sin(p.x*14-t);
     float body=1-smoothstep(width*.38,width,a);
     float rim=ridgeMask(a-width,.022)*(1-smoothstep(.80,.99,abs(p.x)));
     float ripples=pow(saturate(cos(p.x*31+p.y*45-t*12+noise2(p*11)*3)),5);
     float shadow=exp(-a*a*9)*(1-smoothstep(.83,1,abs(p.x)));
     float3 color=bluelight*(.22*body+.48*ripples*body)+gold*.37*rim+lime*.17*shadow;
     return float4(color*opacity,saturate(body*.29+shadow*.43+rim*.24)*opacity);
    }
    if(_Layer<4.5){
     float shaft=pow(saturate(1-abs(p.x)),2.5)*smoothstep(-1,-.67,p.y)*(1-smoothstep(.57,1,p.y));
     float silk=noise2(float2(p.x*22-t*.24,p.y*4+t*.37)+k);
     float core=exp(-p.x*p.x*17);
     return float4(gold*shaft*(.10+.65*silk+core*.81)*opacity,0);
    }
    if(_Layer<5.5){
     float f=saturate(age)*23;
     float3 dust=lerp(atlas(i.uv,floor(f)),atlas(i.uv,min(23,floor(f)+1)),frac(f));
     return float4(dust/(1+.40*dust)*hue*edge*opacity*1.61,0);
    }
    if(_Layer<6.5){
     float sweep=.13+.69*sqrt(saturate(age));
     float split=pow(saturate(cos(angle*7+noise2(p*9)*5+k*3)),10)*exp(-abs(r-sweep)*8.5);
     float glow=ridgeMask(r-sweep,.012)+pow(saturate(cos(angle*12+age*19)),7)*exp(-abs(r-sweep*.71)*29);
     float pool=exp(-r*r*8.0);
     return float4((hue*(split*1.18+glow*.86)+hue*pool*.39)*edge*opacity,pool*edge*opacity*.12);
    }
    if(_Layer<7.5){
     float tear=exp(-dot(p*float2(1+p.y*.67,1.14),p*float2(1+p.y*.67,1.14))*11.5);
     float streak=exp(-abs(p.x)*15)*(1-smoothstep(0,.93,abs(p.y)))*.21;
     return float4((hue*(tear*.82+streak)+float3(.78,.50,.25)*tear*.28)*opacity*edge,0);
    }
    if(_Layer>8.5){
     float falloff=pow(saturate(1-length(p*float2(.91,.84))),.77);
     float shade=1-smoothstep(.21,.62,noise2(p*8+float2(t*.063,-t*.14)));
     float center=exp(-p.y*p.y*20)*(1-smoothstep(.78,.95,abs(p.x)));
     return float4((float3(.024,.065,.036)*shade+float3(.032,.070,.024)*center)*opacity*falloff,
       opacity*falloff*(shade*.56+.15));
    }
    float width=.17+.17*noise2(float2(p.y*8,t*.9+k));
    float mist=exp(-abs(p.x+sin(p.y*5+k)*.17)/width)*
      (noise2(p*7+float2(k,-t*.63))*.66+noise2(p*15+k)*.27);
    return float4(hue*mist*edge*opacity*.65,mist*edge*opacity*.32);
   }
   ENDCG
  }
 }
}
