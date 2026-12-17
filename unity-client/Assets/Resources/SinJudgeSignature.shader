Shader "ArcaneTavern/SinJudgeSignature"
{
 Properties {
 _Layer("Layer",Float)=0
 _Depth("Depth",Float)=0
 _Tint("Paint",Color)=(.63,.44,.92,1)
 _Atlas("Effekseer or art",2D)="black"{}
 }
 SubShader{
  Tags{"Queue"="Transparent+30" "RenderType"="Transparent"}
  Pass{
   Cull Off ZWrite [_Depth] ZTest LEqual Blend One OneMinusSrcAlpha
   CGPROGRAM
   #pragma vertex VS
   #pragma fragment PS
   #pragma target 3.0
   #include "UnityCG.cginc"
   float4 _Fx,_Tint;
   float _Layer;
   sampler2D _Atlas;
   struct I{float4 clip:SV_POSITION;float3 pos:TEXCOORD0;float3 norm:TEXCOORD1;float2 uv:TEXCOORD2;};
   I VS(appdata_base v){I o;o.clip=UnityObjectToClipPos(v.vertex);o.pos=mul(unity_ObjectToWorld,v.vertex).xyz;o.norm=UnityObjectToWorldNormal(v.normal);o.uv=v.texcoord;return o;}
   float hash2(float2 x){float3 h=frac(x.xyx*.1031);h+=dot(h,h.yzx+33.77);return frac((h.x+h.y)*h.z);}
   float grain(float2 p){
    float2 i=floor(p),f=frac(p);f=f*f*(3-2*f);
    return lerp(lerp(hash2(i),hash2(i+float2(1,0)),f.x),lerp(hash2(i+float2(0,1)),hash2(i+1),f.x),f.y);
   }
   float notch(float d,float w){return 1-smoothstep(w,w+max(.003,fwidth(d)),abs(d));}
   float3 sheet(float2 uv,float f){
    float2 cell=float2(fmod(f,6),3-floor(f/6));
    float4 px=tex2D(_Atlas,(cell+clamp(uv,.006,.994))/float2(6,4));return px.rgb*px.a;
   }
   float4 PS(I i,float side:VFACE):SV_Target {
    float t=_Fx.x, a=_Fx.y, u=_Fx.z, k=_Fx.w;
    if(a<.001)discard;
    float2 p=i.uv*2-1;
    float r=length(p),theta=atan2(p.y,p.x),rim=1-smoothstep(.74,1,r);
    float3 tint=_Tint.rgb,lilac=float3(.64,.34,1),gold=float3(1,.78,.41);
    if(_Layer<2.5){
     float3 n=normalize(i.norm)*sign(side),v=normalize(_WorldSpaceCameraPos-i.pos);
     float3 key=normalize(float3(-.55,.68,-.31));
     float sun=.40+.60*saturate(dot(n,key));
     float hot=pow(saturate(dot(reflect(-key,n),v)),32);
     float grazing=pow(1-saturate(dot(n,v)),2.4);
     float bruise=grain(i.uv*float2(37,13))*.52+grain(i.pos.xz*63+i.pos.y*27)*.21;
     float emboss=notch(sin(i.uv.x*83+sin(i.uv.y*15)*2),.16);
     float relief=smoothstep(.38,.89,grain(i.uv*8)*.69+bruise*.47);
     if(_Layer>1.5){
      float3 glass=tint*(.36+sun*.58+grazing*.76+hot*1.31)+lilac*(grazing*.32+u*.67);
      return float4(glass*a,a);
     }
     float3 base=tint*(.59+bruise*.75)*sun+gold*(hot*1.10+grazing*.48);
     float3 engraving=gold*emboss*(.17+.21*relief)+lilac*grazing*(.28+.45*u);
     return float4((base+engraving)*a,a);
    }
    if(_Layer<3.5){
     float smoke=grain(p*6.61+float2(t*.18,-t*.21))*.63+grain(p*15-t*.36)*.37;
     float belly=exp(-dot(p*float2(.82,1.09),p*float2(.82,1.09))*2.75);
     float rose=pow(saturate(cos(theta*9+r*21+k+smoke*3.4)),9)*exp(-abs(r-.62+smoke*.11)*10);
     float3 coat=lilac*(rose*.30+smoke*belly*.13)+float3(.026,.008,.055)*belly;
     return float4(coat*a*rim,saturate(belly*.94+smoke*.26)*a*rim);
    }
    if(_Layer<4.5){
     float2 q=float2(p.x*.68,p.y);
     float peak=.92-abs(q.x)*.61-pow(abs(q.x),4)*.32;
     float shape=smoothstep(-.93,-.56,q.y)*(1-smoothstep(peak-.15,peak,q.y))*
       (1-smoothstep(.60,.72,abs(q.x)));
     // The actual card's artwork is framed like a spectral stained-glass apparition.
     float3 tex=tex2D(_Atlas,i.uv*float2(.72,.74)+float2(.016,.25)).rgb;
     float gray=dot(tex,float3(.29,.50,.21));
     float fog=grain(p*12+float2(t*.43,-.17*t));
     float tear=smoothstep(.11,.45,fog);
     float3 color=lerp(tex*.93,gray*float3(.64,.44,.92),.31)+lilac*pow(gray,2.5)*.34;
     return float4(color*a*shape*tear,a*shape*tear*.80);
    }
    if(_Layer<5.5){
     float crown=.25+.56*sqrt(saturate(u));
     float ring=notch(r-crown,.016)+notch(r-crown*.82,.008)*.54;
     float radial=pow(saturate(cos(theta*12+k)),14)*exp(-abs(r-crown*.95)*26);
     float petals=notch(r-.47*u-.18-.069*sin(theta*6),.012);
     float pulse=exp(-r*r*8)*(.34+.56*pow(saturate(cos(theta*7+k)),10));
     return float4((tint*(ring*1.18+radial*.86+petals*.65)+gold*pulse*.27)*a*rim,0);
    }
    if(_Layer<6.5){
     float f=saturate(u)*23;
     float3 dust=lerp(sheet(i.uv,floor(f)),sheet(i.uv,min(23,floor(f)+1)),frac(f));
     return float4(dust/(1+.39*dust)*tint*rim*a*1.73,0);
    }
    if(_Layer<7.5){
     float shine=exp(-r*r*17), streak=(exp(-abs(p.x)*19)+exp(-abs(p.y)*22))*exp(-r*5);
     return float4((tint*(shine*.81+streak*.71)+gold*shine*.54)*a*rim,0);
    }
    float d=abs(p.x+.071*sin(p.y*7+t*4+k));
    float shaft=exp(-d*11)*(.47+.53*grain(p*11+float2(k,-t*2.1)))*(1-smoothstep(.43,1,abs(p.y)));
    return float4(tint*shaft*a,0);
   }
   ENDCG
  }
 }
}
