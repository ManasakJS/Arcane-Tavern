Shader "ArcaneTavern/SwiftWater" {
Properties { _Tint("Tint",Color)=(.2,.8,1,1) _Alpha("Fade",Float)=1 _Mode("Mode",Float)=0 _TimeFx("Time",Float)=0 _Foam("Licensed water sheet",2D)="black"{} }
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
  float ridge=pow(.5+.5*sin(i.uv.y*54+u*26-sin(i.uv.y*28)*1.5-_TimeFx*11),9);
  float bevel=pow(saturate(abs(u-.5)*2),3);
  c*=.70+ridge*.59+spec*.91+fres*.85;
  c+=float3(.55,.89,1.00)*(bevel*.84+spec*.79);
  alpha*=.73+.27*fres;
 } else if (_Mode<1.5){
  float2 uv=i.uv;
  float w=1-abs(uv.y*2-1);
  float mask=smoothstep(0,.24,uv.x)*(1-smoothstep(.91,1,uv.x));
  float pulse=sin(uv.x*48+sin(uv.x*14)*3-_TimeFx*15+uv.y*22);
  float strands=pow(.5+.5*pulse,4);
  float edge=pow(saturate(w),.61);
  float m=(.11+.86*strands)*edge*mask;
  c*=.72+1.25*strands+fres*.43;alpha*=m;
 } else if (_Mode<2.5) {
  float2 p=i.uv-.5;float r=length(p)*2,a=atan2(p.y,p.x);
  float ring=exp(-abs(r-.65)*24)*(.56+.44*sin(a*13-_TimeFx*11));
  float foam=exp(-abs(r-.78)*17)*pow(.5+.5*cos(a*42+_TimeFx*7),8);
  float grains=pow(.5+.5*sin(a*66+r*36),16);
  float flare=exp(-r*r*11);
  float tex=SAMPLE_TEXTURE2D(_Foam,sampler_Foam,i.uv).g;
  alpha*=saturate(flare*.28+ring*.58+foam*.64+tex*.17*(1-smoothstep(.45,1,r))+grains*flare*.10);
  c*=1.48+flare*1.10;
 } else {
  c*=.66+spec*1.25+fres*.43;
  alpha*=.85+.15*spec;
 }
 return half4(c*alpha,alpha);
}
ENDHLSL
}
}
}