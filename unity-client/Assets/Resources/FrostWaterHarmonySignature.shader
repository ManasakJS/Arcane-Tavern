Shader "ArcaneTavern/FrostWaterHarmony" {
Properties { _Tint("Tint",Color)=(.2,.8,1,1) _Alpha("Fade",Float)=1 _Mode("Mode",Float)=0 _TimeFx("Time",Float)=0 _Foam("Licensed frost sheet",2D)="black"{} }
SubShader {
Tags {"RenderPipeline"="UniversalPipeline" "Queue"="Transparent+12" "RenderType"="Transparent"}
Pass {
Blend One OneMinusSrcAlpha Cull Off ZWrite Off
HLSLPROGRAM
#pragma vertex vert
#pragma fragment frag
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
CBUFFER_START(UnityPerMaterial)
float4 _Tint; float _Alpha,_Mode,_TimeFx;
CBUFFER_END
TEXTURE2D(_Foam); SAMPLER(sampler_Foam);
struct A { float4 vertex:POSITION;float3 normal:NORMAL;float2 uv:TEXCOORD0; };
struct V { float4 clip:SV_POSITION;float3 p:TEXCOORD0;float3 n:TEXCOORD1;float2 uv:TEXCOORD2; };
V vert(A i){V o;o.p=TransformObjectToWorld(i.vertex.xyz);o.clip=TransformWorldToHClip(o.p);o.n=TransformObjectToWorldNormal(i.normal);o.uv=i.uv;return o;}
half4 frag(V i):SV_Target {
 float3 n=normalize(i.n), v=normalize(_WorldSpaceCameraPos-i.p);
 float fres=pow(saturate(1-abs(dot(n,v))),1.8);
 float spec=pow(saturate(dot(reflect(normalize(float3(.50,-.79,.42)),n),v)),18);
 float alpha=_Alpha;
 float3 c=_Tint.rgb;
 if (_Mode<.5){
  float u=i.uv.x;
  float veinA=pow(.5+.5*sin(i.uv.y*54+u*31+sin(i.uv.y*22)*.65),18);
  float veinB=pow(.5+.5*sin(i.uv.y*37-u*38+sin(u*23)*.40),24);
  float ridge=max(veinA,veinB);
  float bevel=pow(saturate(abs(u-.5)*2),3);
  c*=.52+ridge*.63+spec*.90+fres*.83;
  c+=float3(.66,.84,1)*(bevel*.57+spec*.75+ridge*.33);
  alpha*=.73+.27*fres;
 } else if (_Mode<1.5){
  float2 uv=i.uv;
  float w=1-abs(uv.y*2-1);
  float mask=smoothstep(0,.24,uv.x)*(1-smoothstep(.91,1,uv.x));
  float pulse=sin(uv.x*62+sin(uv.x*8)*.5-_TimeFx*21+abs(uv.y-.5)*32);
  float strands=pow(.5+.5*pulse,7);
  float edge=pow(saturate(w),.61);
  float m=(.11+.86*strands)*edge*mask;
  c*=1.02+1.55*strands+fres*.43;alpha*=m;
 } else if (_Mode<2.5) {
  float2 p=i.uv-.5;float r=length(p)*2,a=atan2(p.y,p.x);
  float sector=abs(frac(a*0.95493+.5)-.5);
  float hex=r*cos(sector*1.0472);
  float ring=exp(-abs(hex-.65)*27)*(.54+.46*cos(a*6));
  float foam=exp(-abs(r-.78)*17)*pow(.5+.5*cos(a*24+_TimeFx*4),14);
  float grains=pow(.5+.5*sin(a*66+r*36),16);
  float flare=exp(-r*r*11);
  float tex=SAMPLE_TEXTURE2D(_Foam,sampler_Foam,i.uv).g;
  alpha*=saturate(flare*.28+ring*.58+foam*.64+tex*.17*(1-smoothstep(.45,1,r))+grains*flare*.10);
  c*=1.61+flare*1.14;
 } else if(_Mode<3.5) {
  c*=.66+spec*1.25+fres*.43;
  alpha*=.85+.15*spec;
 } else if (_Mode>4.5) {
   float2 q=i.uv-.5;float r=length(q)*2;
   float phase=frac(_TimeFx*.74);
   float wave=exp(-abs(r-.32-phase*.45)*34)*(1-phase)+exp(-abs(r-.72+phase*.18)*25)*.65;
   float pearl=exp(-r*r*16)*.24;
   alpha*=saturate(wave+pearl)*(1-smoothstep(.64,1,r));
   c*=1.93+.50*wave;
 } else {
  float s=i.uv.x;float w=1-2*abs(i.uv.y-.5);
  float fold=pow(.5+.5*sin(s*56+i.uv.y*13-_TimeFx*13),8);
  c*=.39+.62*spec+1.14*fres+fold*.82;
  c+=float3(.37,.64,.83)*(fold*.32+fres*.42);
  alpha*=(.48+.52*fold)*smoothstep(0,.50,s);
 }
 return half4(c*alpha,alpha);
}
ENDHLSL
}
}
}