Shader "ArcaneTavern/TemporalDragonBreathSignature"
{
 Properties{
 _Layer("Layer",Float)=0
 _Depth("Depth",Float)=0
 _Tint("Tint",Color)=(.58,.78,1,1)
 _Atlas("Effekseer Baked Particles",2D)="black"{}
 }
 SubShader{
  Tags{"Queue"="Transparent+31" "RenderType"="Transparent"}
  Pass{
   Cull Off ZWrite [_Depth] ZTest LEqual Blend One OneMinusSrcAlpha
   CGPROGRAM
   #pragma vertex Vtx
   #pragma fragment Pix
   #pragma target 3.0
   #include "UnityCG.cginc"
   sampler2D _Atlas;
   float4 _Shot,_Tint;
   float _Layer;
   struct I{float4 pos:SV_POSITION;float3 normal:TEXCOORD0;float3 world:TEXCOORD1;float2 uv:TEXCOORD2;};
   I Vtx(appdata_base v){
    I o;o.pos=UnityObjectToClipPos(v.vertex);o.normal=UnityObjectToWorldNormal(v.normal);
    o.world=mul(unity_ObjectToWorld,v.vertex).xyz;o.uv=v.texcoord;return o;
   }
   float hash3(float2 x){float3 g=frac(x.xyx*.1031);g+=dot(g,g.yzx+33.33);return frac((g.x+g.y)*g.z);}
   float fogAt(float2 x){
    float2 i=floor(x),f=frac(x);f=f*f*(3-2*f);
    return lerp(lerp(hash3(i),hash3(i+float2(1,0)),f.x),lerp(hash3(i+float2(0,1)),hash3(i+1),f.x),f.y);
   }
   float edgeAA(float d,float v){return 1-smoothstep(v,v+max(fwidth(d),.003),abs(d));}
   float3 film(float2 uv,float f){
    float2 cell=float2(fmod(f,6),3-floor(f/6));
    float4 p=tex2D(_Atlas,(cell+clamp(uv,.006,.994))/float2(6,4));return p.rgb*p.a;
   }
   float4 Pix(I i,float front:VFACE):SV_Target{
    float t=_Shot.x,alpha=_Shot.y,stage=_Shot.z,k=_Shot.w;
    if(alpha<.001)discard;
    float2 p=i.uv*2-1;
    float r=length(p),a=atan2(p.y,p.x);
    float edge=1-smoothstep(.76,1,r);
    float3 ice=float3(.56,.79,1),white=float3(.91,.97,1),night=float3(.26,.33,.61);
    float3 tint=_Tint.rgb;
    if(_Layer<3.5){
     float3 n=normalize(i.normal)*sign(front),v=normalize(_WorldSpaceCameraPos-i.world);
     float3 sun=normalize(float3(-.31,.76,-.54));
     float lit=.32+.68*saturate(dot(n,sun));
     float rim=pow(1-saturate(dot(n,v)),2.7);
     float gloss=pow(saturate(dot(reflect(-sun,n),v)),27);
     float fleck=fogAt(i.uv*51)*.49+fogAt(i.uv*127)*.16;
     if(_Layer>1.5&&_Layer<2.5){
      float pupil=exp(-abs(p.x+.12*p.y)*18)*exp(-p.y*p.y*.55);
      float limbal=smoothstep(.13,.94,length(p*float2(.91,1.18)));
      float radiance=(.62+1.38*exp(-dot(p,p)*2.9))*(1-.86*pupil)*(1-.68*limbal);
      return float4((tint*radiance+white*.13*gloss)*alpha,alpha);
     }
     if(_Layer>2.5) return float4((tint*(.30+lit*.31)+night*.18*rim)*alpha,alpha);
     float2 q=i.uv*float2(27,24);
     q.x+=.50*fmod(floor(q.y),2);
     float2 uv=frac(q)-.5;
     float split=edgeAA(abs(uv.x)*.82+abs(uv.y)*.96+.21*length(uv)-.44,.027);
     float ridge=edgeAA(uv.y+.62*abs(uv.x)+.072,.037)*.47;
     float silver=fogAt(q*.29)*.37+.62*ridge;
     float fine=edgeAA(uv.y+.43*abs(uv.x)+.13,.026)*max(0,.63-fogAt(q*1.91));
     float organic=fogAt(i.uv*17)*.65+fogAt(i.uv*47)*.35;
     float specMask=smoothstep(.40,.86,organic);
     float3 outer=(tint*(.56+fleck*.52+silver*.79)*lit)*(1-.61*split)+ice*(rim*.31+gloss*.49*specMask+fine*.39);
     float oxide=smoothstep(.33,.94,fogAt(float2(i.uv.x*21,i.uv.y*5.61)));
     float3 horn=tint*(lit*(.52+fleck*.47+oxide*.22)+rim*.31+gloss*.42*specMask);
     float3 outc=lerp(outer,horn,step(.5,_Layer))+ice*stage*(rim*.37+split*.087);
     if(k>.16){
      float paper=fogAt(i.uv*50)+fleck*.14;
      if(paper<k-.08)discard;
      outc+=ice*edgeAA(paper-k,.055)*.76;
     }
     return float4(outc*alpha,alpha);
    }
    if(_Layer<4.5){
     float h=i.uv.y,x=p.x;
     float flow=fogAt(float2(x*6+h*3.2-t*4,h*19-t*5.5+k));
     float wisp=fogAt(float2(x*12-h*5.1+t*3,h*24-t*8.2+k));
     float wash=pow(saturate(flow*.58+wisp*.49),1.8);
     float cloud=exp(-abs(x)*2.11)*(1-smoothstep(.66,1,abs(x)));
     float leading=(1-smoothstep(stage-.16,stage+.03,h))*smoothstep(.005,.038,h);
     float rib=pow(saturate(cos(9*h-t*9+x*6+flow*3)),8)*exp(-abs(x)*3.41);
     float silk=edgeAA(x-.25*sin(h*21-t*8+k)-.08*sin(h*42+t*3),.047);
     float density=(wash*.88+rib*.53+silk*.52)*cloud*leading;
     return float4((ice*density+white*(rib*.29+silk*.30)*cloud*leading)*alpha,saturate(density*.46)*alpha);
    }
    if(_Layer<5.5){
     float kf=saturate(stage)*23;
     float3 dust=lerp(film(i.uv,floor(kf)),film(i.uv,min(23,floor(kf)+1)),frac(kf));
     return float4(dust/(1+.46*dust)*tint*alpha*edge*1.52,0);
    }
    if(_Layer<6.5){
     float rr=.12+.74*sqrt(saturate(stage));
     float crease=edgeAA(r-rr,.015)*pow(saturate(cos(a*7+k)),4);
     float ticks=pow(saturate(cos(a*24+k*.27)),15)*exp(-abs(r-rr*.86)*45);
     float burst=exp(-r*r*10)*(.21+.79*pow(saturate(cos(a*9+k)),5));
     return float4((ice*(ticks*.67+crease*.95)+tint*burst*.52)*alpha*edge,0);
    }
    if(_Layer<7.5){
     float star=exp(-r*r*19);
     float flare=(exp(-abs(p.x)*24)+exp(-abs(p.y)*23))*exp(-r*5.1);
     return float4((tint*(star*.86+flare*.62)+white*star*.98)*alpha*edge,0);
    }
    if(_Layer>8.5){
     float n=fogAt(p*6+float2(-t*2.2,k+t*.82))*.64+fogAt(p*16+float2(t*-3.27,k*.11))*.36;
     float curl=pow(saturate(cos(a*3+9*r+t*4.1+k)),6)*exp(-abs(r-.42+n*.22)*9);
     float body=smoothstep(.16,.83,n)*exp(-dot(p*float2(1.05,1.31),p*float2(1.05,1.31))*2.6);
     return float4((tint*(body*.74+curl*.46)+white*body*.15)*alpha*edge,body*alpha*edge*.53);
    }
    float shadow=exp(-dot(p*float2(.86,1.21),p*float2(.86,1.21))*3.7);
    float field=fogAt(p*7+t*.3)*.69+fogAt(p*19-t*.44)*.31;
    return float4((ice*.15*field+night*.17)*shadow*alpha*edge,shadow*alpha*.57*edge);
   }
   ENDCG
  }
 }
}
