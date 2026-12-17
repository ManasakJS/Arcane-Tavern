Shader "ArcaneTavern/TemporalRailway" {
Properties { _Tint("Tint",Color)=(1,.1,.3,1) _Alpha("Fade",Float)=1 _Mode("Mode",Float)=0 _DepthWrite("Depth",Float)=0 _TimeFx("Time",Float)=0 _Foam("Licensed time sheet",2D)="black"{} }
SubShader {
Tags {"RenderPipeline"="UniversalPipeline" "Queue"="Transparent+11" "RenderType"="Transparent"}
Pass {
Blend One OneMinusSrcAlpha Cull Off ZWrite [_DepthWrite]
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
float hash31(float3 a){return frac(sin(dot(a,float3(27.13,57.41,13.17)))*43758.5453);}
half4 frag(V i):SV_Target {
 float3 n=normalize(i.n),view=normalize(_WorldSpaceCameraPos-i.p);
 float3 col=_Tint.rgb;float a=_Alpha;
 float key=saturate(dot(n,normalize(float3(-.46,.81,-.37))));
 float rim=pow(saturate(1-abs(dot(n,view))),2.25);
 float refl=pow(saturate(dot(reflect(normalize(float3(.46,-.81,.37)),n),view)),20);
 if(_Mode<.5){
  float y=floor(i.p.y*18);
  float2 stone=float2((i.p.x+i.p.z*1.11+i.p.y*.14)*13+.5*fmod(y,2),i.p.y*18);
  float2 v=abs(frac(stone)-.5);
  float seam=smoothstep(.425,.486,max(v.x,v.y));
  float salt=hash31(floor(i.p*121))*.13+hash31(float3(floor(stone),y))*.24;
  col*=(.34+.64*key+salt-.12*seam);
  col+=refl*.43+rim*float3(.21,.28,.38);
  col+=float3(.16,.19,.27)*rim*.81+float3(.24,.09,.13)*refl*.47;
 }else if(_Mode<1.5){
  col=col*(.37+.61*key)+float3(.24,.25,.36)*rim+.50*refl;
 }else if(_Mode<2.5){
  float2 p=i.uv;
  float lead=pow(.5+.5*cos(p.x*36),17)*.38+pow(.5+.5*sin(p.x*23+p.y*21),20)*.31;
  float glint=pow(.5+.5*sin(p.y*64-p.x*24+_TimeFx*2.1),12);
  col*=max(.31,1.09-lead)+1.32*glint+refl*.64;
  col+=float3(.64,.45,.21)*(.32+.57*p.y);
 }else if(_Mode<3.5){
  float2 p=i.uv-.5;float r=length(p)*2;float th=atan2(p.y,p.x);
  float veil=SAMPLE_TEXTURE2D(_Foam,sampler_Foam,frac(i.uv+float2(_TimeFx*.07,-_TimeFx*.024))).a;
  float tendril=pow(.5+.5*sin(th*9+18*r-_TimeFx*6),3);
  float fog=(.20+.34*veil+.35*tendril)*exp(-r*r*2.6)*(1-smoothstep(.53,1,r));
  float rimBloom=exp(-abs(r-.56)*18)*(.24+.29*cos(th*7+_TimeFx*5));
  a*=saturate(fog+rimBloom);col*=1.01+.71*tendril;
 }else if(_Mode<4.5){
  float2 q=i.uv;float x=1-abs(q.y*2-1);float t=smoothstep(0,.25,q.x)*(1-smoothstep(.93,1,q.x));
  float pulse=pow(.5+.5*sin(q.x*49+q.y*19-_TimeFx*19),9);
  a*=x*t*(.35+.65*pulse);
  col*=1.35+pulse*1.84;
 }else if(_Mode<5.5){
  float2 p=i.uv-.5;float r=length(p)*2;float th=atan2(p.y,p.x);
  float thin=exp(-abs(r-.73)*37)+.53*exp(-abs(r-.56)*23)+.41*pow(.5+.5*cos(th*60),13)*exp(-abs(r-.82)*33);
  float points=pow(.5+.5*cos(th*8+_TimeFx*.7),16);
  col*=1.42+points*1.01;
  a*=saturate(thin*.77+points*exp(-abs(r-.63)*14)+exp(-r*r*12)*.36)*(1-smoothstep(.90,1,r));
 }else if(_Mode<6.5){
  float2 p=i.uv-.5;float r=length(p)*2;
  float crater=hash31(float3(floor(p*63),3))*.10+hash31(float3(floor(p*15),2))*.21;
  a*=1-smoothstep(.87,1,r);
  col*=1.28-crater+.31*sqrt(saturate(1-r));
 }else{
  col*=.67+key*.50+rim*.55+refl*.82;
 }
 clip(a-.018);return half4(col*a,a);
}
ENDHLSL
}
}

}
