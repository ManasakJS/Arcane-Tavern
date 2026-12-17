Shader "ArcaneTavern/ForestReclaimSignature"
{
 Properties {
  _Mode("Layer",Float)=0
  _Depth("Write depth",Float)=0
  _LayerTex("Effekseer particle atlas",2D)="black"{}
 }
 SubShader {
  Tags{"Queue"="Transparent+30" "RenderType"="Transparent"}
  Pass {
   ZWrite [_Depth] ZTest LEqual Cull Off Blend One OneMinusSrcAlpha
   CGPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #pragma target 3.0
   #include "UnityCG.cginc"
   float _Mode;
   float4 _Forest;
   sampler2D _LayerTex;
   struct V {float4 clip:SV_POSITION;float3 world:TEXCOORD0;float3 normal:TEXCOORD1;float2 uv:TEXCOORD2;};
   V vert(appdata_base v){
    V o;o.clip=UnityObjectToClipPos(v.vertex);o.world=mul(unity_ObjectToWorld,v.vertex).xyz;
    o.normal=UnityObjectToWorldNormal(v.normal);o.uv=v.texcoord;return o;
   }
   float h(float2 x){float3 p=frac(x.xyx*.1031);p+=dot(p,p.yzx+30.7);return frac((p.x+p.y)*p.z);}
   float n(float2 p){
    float2 a=floor(p),b=frac(p);b=b*b*(3-2*b);
    return lerp(lerp(h(a),h(a+float2(1,0)),b.x),lerp(h(a+float2(0,1)),h(a+1),b.x),b.y);
   }
   float ink(float d,float width){return 1-smoothstep(width,width+max(fwidth(d),.002),abs(d));}
   float3 sheet(float2 uv,float k) {
    float2 cell=float2(fmod(k,6),3-floor(k/6));
    float4 pix=tex2D(_LayerTex,(cell+clamp(uv,.006,.994))/float2(6,4));
    return pix.rgb*pix.a;
   }
   float4 frag(V i):SV_Target{
    float t=_Forest.x,alpha=_Forest.y,u=_Forest.z,key=_Forest.w;
    if(alpha<.001)return 0;
    float2 p=i.uv*2-1;float r=length(p),a=atan2(p.y,p.x);
    if(_Mode<.5){
     float3 norm=normalize(i.normal);
     float lighting=.43+.76*saturate(dot(norm,normalize(float3(-.53,.79,-.38))));
     float2 grain=i.uv*float2(18,9)+key;
     float broken=n(grain*2.21)+.48*n(grain*4.87);
     float ridges=ink(sin(grain.x*2.4+.92*n(float2(grain.y*2.6,grain.x*1.7))),.17);
     float moss=smoothstep(.54,.91,n(grain*1.32)+.23*norm.y);
     float3 bark=lerp(float3(.105,.074,.025),float3(.37,.248,.079),saturate(broken*.74));
     bark=lerp(bark,float3(.248,.388,.082),moss*.96);
     bark*=1-ridges*.41;
     float flare=smoothstep(.63,.88,t)*(1-smoothstep(1.10,1.79,t));
     float curse=pow(saturate(cos(38*i.uv.y+key+n(grain)*4)),10)*ridges*
        smoothstep(.43,.80,i.uv.y)*flare;
     float bevel=pow(1-saturate(dot(normalize(_WorldSpaceCameraPos-i.world),norm)),2.5);
     return float4((bark*lighting+float3(.204,.265,.073)*bevel*.58+
         float3(.91,.056,.11)*curse*.62)*alpha,alpha);
    }
    if(_Mode<1.5){
     float move=smoothstep(.02,.60,t);
     float fractures=0;
     [unroll]for(int k=0;k<6;k++){
      float phase=k*1.0472+key*.45;
      float2 b=float2(cos(phase)*p.x-sin(phase)*p.y,sin(phase)*p.x+cos(phase)*p.y);
      float y=(n(float2(b.x*21.0,k+key))-.5)*(.13+.15*max(0,b.x));
      float f=abs(b.y-y);
      float travel=smoothstep(-.025,.18,b.x)*(1-smoothstep(.54*move+.08,.89*move+.14,b.x));
      float fork=abs(b.y-y-(b.x-.33)*(.23+.22*sin(key+k)));
      fractures+=ink(f,.009)*travel+ink(fork,.004)*travel*smoothstep(.29,.43,b.x)*.65;
     }
     float fade=(1-smoothstep(.80,1,r))*alpha;
     float inset=n(p*13)*exp(-r*r*3.5);
     float seep=exp(-abs(n(p*9+key)-.53)*25)*inset*.73;
     return float4((float3(.144,.22,.031)*fractures*.55+float3(.036,.057,.009)*inset+float3(.156,.244,.046)*seep)*fade,
                   saturate(fractures*.70+inset*.24)*fade);
    }
    float f=saturate(u)*23;
    float3 sprite=lerp(sheet(i.uv,floor(f)),sheet(i.uv,min(23,floor(f)+1)),frac(f));
    sprite=sprite/(1+.37*sprite);
    float vanish=1-smoothstep(.83,1,r);
    if(_Mode<2.5){
     float3 tint=float3(.51,.71,.25);
     return float4(sprite*tint*alpha*vanish*.95,0);
    }
    if(_Mode<3.5){
     float pin=pow(saturate(cos(9*a+2.5*t+key)),25)*exp(-abs(r-.34-.43*u)*37);
     float pulse=exp(-abs(t-.90)*13)+.67*exp(-abs(t-1.10)*16);
     return float4((sprite*float3(.97,.15,.20)*1.04+float3(.8,.065,.10)*pin*.73+
                   float3(.16,.011,.034)*exp(-r*r*7)*pulse)*alpha*vanish,0);
    }
    if(_Mode>4.5){
     // Folded three-dimensional leaves: central bright rib, paired veins and
     // honey colored translucency on the side turned toward the aperture.
     float3 normal=normalize(i.normal);float3 view=normalize(_WorldSpaceCameraPos-i.world);
     float sun=.40+.70*abs(dot(normal,normalize(float3(-.5,.73,-.41))));
     float center=exp(-abs(2*i.uv.x-1)*22);
     float lateral=ink(frac(i.uv.y*7-abs(p.x)*1.85)-.50,.037)*exp(-abs(p.x)*.88);
     float speck=n(i.world.xz*34)*.21+n(i.uv*42)*.18;
     float shine=pow(1-abs(dot(normal,view)),2.6);
     float3 tissue=lerp(float3(.12,.245,.038),float3(.41,.58,.12),saturate(.35+speck));
     tissue=tissue*sun+float3(.53,.65,.19)*(shine*.31+center*.27+lateral*.15);
     return float4(tissue*alpha,alpha);
    }
    float germ=pow(saturate(cos(5*a-t*13)),16)*exp(-abs(r-.22-.47*u)*29);
    return float4((sprite*float3(.48,1,.17)*1.31+float3(.46,.95,.19)*germ)*alpha*vanish,0);
   }
   ENDCG
  }
 }
}
