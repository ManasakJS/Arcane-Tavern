Shader "ArcaneTavern/GreatTimeChaosSignature"
{
 Properties {
 _Layer("Mode",Float)=0
 _DepthMode("Depth",Float)=0
 _Tint("Tint",Color)=(1,1,1,1)
 _Sheet("Effekseer atlas",2D)="black"{}
 }
 SubShader {
  Tags{ "Queue"="Transparent+34" "RenderType"="Transparent" }
  Pass {
   Cull Off ZTest LEqual ZWrite [_DepthMode] Blend One OneMinusSrcAlpha
   CGPROGRAM
   #pragma vertex VS
   #pragma fragment PS
   #pragma target 3.0
   #include "UnityCG.cginc"
   float4 _State,_Tint;
   float _Layer;
   sampler2D _Sheet;
   struct V {float4 clip:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float2 uv:TEXCOORD2;};
   V VS(appdata_base v){
    V o;o.clip=UnityObjectToClipPos(v.vertex);o.w=mul(unity_ObjectToWorld,v.vertex).xyz;
    o.n=UnityObjectToWorldNormal(v.normal);o.uv=v.texcoord;return o;
   }
   float h21(float2 p){float3 q=frac(p.xyx*.1031);q+=dot(q,q.yzx+33.37);return frac((q.x+q.y)*q.z);}
   float grainAt(float2 p){
    float2 i=floor(p),f=frac(p);f=f*f*(3-2*f);
    return lerp(lerp(h21(i),h21(i+float2(1,0)),f.x),lerp(h21(i+float2(0,1)),h21(i+1),f.x),f.y);
   }
   float edgeSdf(float p,float w){return 1-smoothstep(w,w+max(fwidth(p),.003),abs(p));}
   float3 frameAt(float2 uv,float f){
    float2 c=float2(fmod(f,6),3-floor(f/6));
    float4 px=tex2D(_Sheet,(c+clamp(uv,.006,.994))/float2(6,4));return px.rgb*px.a;
   }
   float4 PS(V i,float orient:VFACE):SV_Target{
    float t=_State.x,alpha=_State.y,u=_State.z,k=_State.w;
    if(alpha<.001)discard;
    float2 p=i.uv*2-1;float r=length(p),a=atan2(p.y,p.x),edge=1-smoothstep(.83,1,r);
    float3 hue=_Tint.rgb;
    float3 violet=float3(.54,.24,1),ice=float3(.56,.78,1),gold=float3(.96,.72,.32);
    if(_Layer<3.5){
     float3 n=normalize(i.n)*sign(orient),v=normalize(_WorldSpaceCameraPos-i.w);
     float3 key=normalize(float3(-.47,.68,-.34));
     float lambert=.31+.70*saturate(dot(n,key));
     float rim=pow(1-saturate(dot(n,v)),2.54),spec=pow(saturate(dot(reflect(-key,n),v)),31);
     if(_Layer<.5){
      float antique=grainAt(i.uv*float2(83,9))*.37+grainAt(i.w.xz*55+i.w.y*33)*.25;
      float inlaid=edgeSdf(sin(i.uv.x*380)*cos(i.uv.y*9),.18)*.12+edgeSdf(frac(i.uv.y*3)-.50,.046)*.24;
      float3 pbr=hue*(lambert*(.56+antique)+spec*2.22+inlaid)+ice*rim*.34+violet*.13*u;
      return float4(pbr*alpha,alpha);
     }
     if(_Layer<1.5){
      float2 g=i.uv*float2(6,7);
      float tiles=grainAt(g*.63);
      float crack=edgeSdf(sin((g.x+g.y*.65+tiles*.60)*3.1416),.049)*
        smoothstep(.21,.67,grainAt(g*.86+float2(11.32,19.1)));
      float second=edgeSdf(sin((g.x-g.y*1.79+tiles*.83)*2.83),.034)*
        smoothstep(.46,.92,grainAt(g*.48-8.49));
      float fracHit=max(crack,second)*u;
      float glint=pow(saturate(dot(reflect(-key,n),v)),65);
      float opacity=(.071+.60*rim+.47*fracHit)*alpha;
      float shoulder=edgeSdf(dot(p,float2(.74,.38))-.21,.039)*exp(-p.y*p.y*.47);
      float3 glass=ice*(rim*1.08+glint*.54+fracHit*(1.08+u*.78)+shoulder*.50) + violet*(.14+rim*.32+fracHit*.45);
      return float4(glass*opacity,opacity*.71);
     }
     if(_Layer<2.5){
      float glitter=pow(grainAt(i.uv*96+float2(t*.79,-t*4.1)),5);
      float ray=exp(-abs(p.x)*8)*(.34+.66*grainAt(float2(p.y*21-t*17,k)));
      return float4((gold*(.22+lambert*.52+rim*.22+glitter*2.65)+ice*ray*.52+gold*spec*.77)*alpha,alpha*.90);
     }
     float cut=edgeSdf(frac(i.uv.x*(18+k*.21))-.50,.09);
     return float4((hue*(.39+lambert*.49+spec*.80+cut*.27)+ice*(rim*.82+u*.29))*alpha,alpha*.92);
    }
    if(_Layer<4.5){
     float n=grainAt(p*6+t*.25), spiral=pow(saturate(cos(7*a+r*24-t*4+n*3)),8);
     float l=exp(-dot(p*float2(.74,1.02),p*float2(.74,1.02))*3);
     float spark=edgeSdf(r-.59+(n-.50)*.14,.012)*(1-smoothstep(.73,1,r));
     float3 fog=violet*(spiral*.21+n*.18)*l+ice*spark*(.35+u*.63);
     return float4(fog*edge*alpha,saturate(l*1.18+n*.09)*edge*alpha);
    }
    if(_Layer<5.5){
     float f=saturate(u)*23;
     float3 alphaTex=lerp(frameAt(i.uv,floor(f)),frameAt(i.uv,min(23,floor(f)+1)),frac(f));
     return float4(alphaTex/(1+.32*alphaTex)*(hue+.07)*edge*alpha*1.59,0);
    }
    if(_Layer<6.5){
     float rr=.07+.79*sqrt(saturate(u));
     float glyph=pow(saturate(cos(a*18+ k)),8)*exp(-abs(r-rr*.81)*54);
     float ripple=edgeSdf(r-rr,.014)*(.56+.44*pow(saturate(cos(a*5+k)),6));
     float burst=exp(-dot(p,p)*13);
     return float4((hue*(glyph*.87+ripple*.97)+ice*burst*.78)*alpha*edge,0);
    }
    if(_Layer<7.5){
     float core=exp(-dot(p*float2(.98,1.31),p*float2(.98,1.31))*15.4);
     float blade=(exp(-abs(p.y)*32)+exp(-abs(p.x)*31))*exp(-r*5.4);
     float spectral=pow(saturate(cos(a*5+t*9+k)),10)*exp(-abs(r-.40)*24);
     return float4((hue*(core*.93+blade*.74+spectral*.31)+ice*core*.75)*alpha*edge,0);
    }
    float wheel=smoothstep(.22,.68,grainAt(p*9+float2(k*.76,-t*.71)));
    float swirl=pow(saturate(cos(a*4+r*17+t*3)),8)*wheel;
    return float4((hue*swirl*.75+gold*wheel*.17)*alpha*edge,0);
   }
   ENDCG
  }
 }
}
