Shader "ArcaneTavern/OutsideTimeField"
{
 Properties{
 _Layer("Layer",Float)=0
 _Depth("Depth",Float)=0
 _Tint("Tint",Color)=(.65,.78,1,1)
 _Atlas("Effekseer atlas",2D)="black"{}
 }
 SubShader{
  Tags{"Queue"="Transparent+28" "RenderType"="Transparent"}
  Pass{
   Cull Off ZWrite [_Depth] ZTest LEqual Blend One OneMinusSrcAlpha
   CGPROGRAM
   #pragma vertex VS
   #pragma fragment PS
   #pragma target 3.0
   #include "UnityCG.cginc"
   float4 _Clock,_Tint;
   float _Layer;
   sampler2D _Atlas;
   struct V{float4 clip:SV_POSITION;float3 normal:TEXCOORD0;float3 world:TEXCOORD1;float2 uv:TEXCOORD2;};
   V VS(appdata_base v){V o;o.clip=UnityObjectToClipPos(v.vertex);o.normal=UnityObjectToWorldNormal(v.normal);
    o.world=mul(unity_ObjectToWorld,v.vertex).xyz;o.uv=v.texcoord;return o;}
   float h(float2 p){float3 q=frac(p.xyx*.1031);q+=dot(q,q.yzx+31.69);return frac((q.x+q.y)*q.z);}
   float dustAt(float2 p){
    float2 i=floor(p),f=frac(p);f=f*f*(3-2*f);
    return lerp(lerp(h(i),h(i+float2(1,0)),f.x),lerp(h(i+float2(0,1)),h(i+1),f.x),f.y);}
   float contour(float d,float x){return 1-smoothstep(x,x+max(fwidth(d),.004),abs(d));}
   float3 bake(float2 uv,float f){
    float2 cell=float2(fmod(f,6),3-floor(f/6));
    float4 p=tex2D(_Atlas,(cell+clamp(uv,.006,.994))/float2(6,4));return p.rgb*p.a;}
   float4 PS(V i,float front:VFACE):SV_Target{
    float t=_Clock.x, alpha=_Clock.y, u=_Clock.z,k=_Clock.w;
    if(alpha<.001)discard;
    float2 p=i.uv*2-1;
    float r=length(p),a=atan2(p.y,p.x),fade=1-smoothstep(.79,1,r);
    float3 glow=_Tint.rgb, arg=float3(.67,.85,1), ice=float3(.56,.75,1), old=float3(.92,.75,.47), violet=float3(.64,.39,1);
    if(_Layer<2.5){
     float3 n=normalize(i.normal)*sign(front),view=normalize(_WorldSpaceCameraPos-i.world);
     float3 key=normalize(float3(-.44,.72,-.40));
     float direct=.39+.61*saturate(dot(n,key));
     float glint=pow(saturate(dot(reflect(-key,n),view)),28);
     float rim=pow(1-saturate(dot(view,n)),2.52);
     float stone=dustAt(i.uv*31)*.59+dustAt(i.world.xz*43+i.world.y*33)*.27;
     float bevel=contour(max(abs(p.x),abs(p.y))-.82,.011);
     float lane=contour(sin((p.x+sin(p.y*6)*.19)*23),.065);
     float3 paint=glow*(.55+.48*stone)*direct+(arg*rim*.36+old*glint*.87);
     if(_Layer>.5)paint+=old*(.32*glint+bevel*.23)+arg*lane*(.22+.58*u);
     if(_Layer>1.5)paint=glow*(.21+direct*.24)+arg*(rim*.62+glint*1.27+u*bevel*.53)+violet*lane*.13;
     float cut=(_Layer>1.5)?(.33+.47*rim+.13*glint):1;
     return float4(paint*alpha*cut,alpha*cut);
    }
    if(_Layer<3.5){
     float4 tex=tex2D(_Atlas,i.uv);
     float rect=max(abs(p.x)*.89,abs(p.y)*.95);
     float ink=1-smoothstep(.88,1,rect);
     float split=exp(-abs(p.y-(.4-.70*u))*12.0)*.62;
     float frame=contour(rect-.84,.014);
     float grey=dot(tex.rgb,float3(.25,.55,.20));
     float3 tintArt=lerp(tex.rgb*.54,grey*glow,.59);
     return float4((tintArt*ink+glow*(frame*.51+split*ink))*alpha*tex.a,alpha*ink*tex.a*.65);
    }
    if(_Layer<4.5){
     float inner=exp(-r*r*4)*(.52+dustAt(p*9+t*.42)*.4);
     float map=contour(frac((p.x+.008*sin(t))*10)-.5,.015)+contour(frac((p.y-.011*sin(t))*8)-.5,.015);
     float rimMap=contour(r-.63,.009)+contour(r-.72,.008);
     float echo=pow(saturate(cos(a*12+r*24+t*3)),21)*inner;
     return float4((arg*(map*.25*inner+rimMap*.41)+violet*echo*.59)*alpha*fade,inner*alpha*fade*.43);
    }
    if(_Layer<5.5){
     float f=saturate(u)*23;
     float3 s=lerp(bake(i.uv,floor(f)),bake(i.uv,min(23,floor(f)+1)),frac(f));
     return float4(s/(1+.47*s)*glow*alpha*fade*1.71,0);
    }
    if(_Layer<6.5){
     float n=dustAt(p*5.4+float2(t*1.87,0.1*k));
     float centre=exp(-abs(p.x+sin(p.y*9+t*4)*.095)*15);
     float flare=exp(-abs(p.x)*3.4)*n*.44;
     float lengthMask=smoothstep(-1,-.64,p.y)*(1-smoothstep(.56,1,p.y));
     return float4((glow*(centre*.95+flare)+arg*centre*.35)*alpha*lengthMask,0);
    }
    if(_Layer<7.5){
     float ring=.13+.56*u;
     float tick=pow(saturate(cos(a*20+k)),17)*exp(-abs(r-ring*.81)*48);
     float frame=contour(r-ring,.011)+.58*contour(r-ring*.89,.010);
     float center=exp(-r*r*16);
     return float4((glow*(tick*.64+frame*.79)+arg*center*.35)*alpha*fade,0);
    }
    float sp=exp(-r*r*18);
    float spark=(exp(-abs(p.x)*27)+exp(-abs(p.y)*25))*exp(-r*4.4);
    return float4((glow*(sp*.90+spark*.68)+arg*sp*.65)*alpha*fade,0);
   }
   ENDCG
  }
 }
}
