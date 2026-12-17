Shader "ArcaneTavern/CathedralGlass" {
Properties { _Tint("Tint",Color)=(.55,.27,1,1) _Fade("Fade",Float)=1 _Fx("Mode",Float)=0 _Clock("Time",Float)=0 _Sheet("Restore",2D)="white"{} }
SubShader {
Tags {"RenderPipeline"="UniversalPipeline" "Queue"="Transparent+6" "RenderType"="Transparent"}
Pass {
Blend SrcAlpha OneMinusSrcAlpha ZWrite Off Cull Off
HLSLPROGRAM
#pragma vertex vert
#pragma fragment frag
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
TEXTURE2D(_Sheet); SAMPLER(sampler_Sheet);
CBUFFER_START(UnityPerMaterial)
float4 _Tint; float _Fade,_Fx,_Clock;
CBUFFER_END
struct V{float4 vertex:POSITION;float3 normal:NORMAL;float2 uv:TEXCOORD0;};
struct I{float4 pos:SV_POSITION;float3 world:TEXCOORD0;float3 norm:TEXCOORD1;float2 uv:TEXCOORD2;};
I vert(V a){ I o; o.world=TransformObjectToWorld(a.vertex.xyz);o.pos=TransformWorldToHClip(o.world);o.norm=TransformObjectToWorldNormal(a.normal);o.uv=a.uv;return o; }
half4 frag(I i):SV_Target {
 float3 n=normalize(i.norm),v=normalize(_WorldSpaceCameraPos-i.world);
 float rim=pow(saturate(1-abs(dot(n,v))),2.4);
 float3 lit=normalize(float3(-.48,.86,-.34));
 float shine=pow(saturate(dot(reflect(-lit,n),v)),25);
 float3 col=_Tint.rgb;float a=_Fade;
 if(_Fx<.5){float bands=.5+.5*sin(i.uv.y*28+i.uv.x*13+sin(i.uv.x*21)+_Clock*2);
 float crack=pow(.5+.5*sin(i.uv.x*43+i.uv.y*22+sin(i.uv.y*10)*3),26);
 col*=.45+1.0*rim+.35*bands;col+=shine*1.9+crack*.15; a*=.075+.30*rim+.36*shine+.06*bands;}
 else if(_Fx<1.5){float3 metal=col*(.26+.78*saturate(dot(n,lit)))+shine*1.65+rim*.15;col=metal;}
 else if(_Fx<2.5){col*=1.15+1.8*shine+.85*rim;}
 else {float2 q=i.uv-.5;float r=length(q)*2;float s=max(exp(-abs(q.x)*37)*exp(-abs(q.y)*8),exp(-abs(q.y)*37)*exp(-abs(q.x)*8));
 float3 tex=SAMPLE_TEXTURE2D(_Sheet,sampler_Sheet,i.uv).rgb;
 float grain=max(tex.r,max(tex.g,tex.b));
 a*=saturate((s+.6*exp(-r*r*8)+grain*.19)*(1-smoothstep(.40,1,r)));col*=1.8+s*1.8;}
 return half4(col,a);
}
ENDHLSL
}
}
}