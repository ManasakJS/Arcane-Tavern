Shader "ArcaneTavern/ArcaneCodexSignature"
{
 Properties {
  _Mode("Layer",Float)=0
  _Depth("Write depth",Float)=0
  _Hue("Tint",Color)=(0.2,0.55,1,1)
  _Image("Art or Effekseer atlas",2D)="black"{}
 }
 SubShader {
  Tags {"Queue"="Transparent+33" "RenderType"="Transparent"}
  Pass {
   Cull Off ZTest LEqual ZWrite [_Depth] Blend One OneMinusSrcAlpha
   CGPROGRAM
   #pragma vertex vs
   #pragma fragment fs
   #pragma target 3.0
   #include "UnityCG.cginc"
   float _Mode;float4 _Hue,_Codex;
   sampler2D _Image;
   struct V{float4 clip:SV_POSITION;float2 uv:TEXCOORD0;float3 normal:TEXCOORD1;float3 world:TEXCOORD2;float3 pos:TEXCOORD3;};
   V vs(appdata_base v){
    V o;o.clip=UnityObjectToClipPos(v.vertex);o.uv=v.texcoord;
    o.normal=UnityObjectToWorldNormal(v.normal);o.world=mul(unity_ObjectToWorld,v.vertex).xyz;o.pos=v.vertex.xyz;return o;
   }
   float hash(float2 p){float3 q=frac(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return frac((q.x+q.y)*q.z);}
   float n2(float2 p){
    float2 a=floor(p),b=frac(p);b=b*b*(3-2*b);
    return lerp(lerp(hash(a),hash(a+float2(1,0)),b.x),lerp(hash(a+float2(0,1)),hash(a+1),b.x),b.y);
   }
   float edge(float v,float size){return 1-smoothstep(size,size+max(.002,fwidth(v)),abs(v));}
   float diamond(float2 q){return abs(q.x)+abs(q.y);}
   float3 grain(float2 uv,float f){
    float2 cell=float2(fmod(f,6),3-floor(f/6));
    float4 raw=tex2D(_Image,(cell+clamp(uv,.006,.994))/float2(6,4));
    return raw.rgb*raw.a;
   }
   float4 fs(V i,float front:VFACE):SV_Target {
    float t=_Codex.x,life=_Codex.y,phase=_Codex.z,k=_Codex.w;
    float2 uv=i.uv,p=uv*2-1;
    float3 hue=_Hue.rgb;
    float r=length(p),a=atan2(p.y,p.x);
    if(_Mode<.5){
      if(front<0)discard;
      float3 norm=normalize(i.normal),v=normalize(_WorldSpaceCameraPos-i.world);
      float lighting=.44+.56*saturate(dot(norm,normalize(float3(-.43,.85,-.4))));
      float glint=pow(saturate(dot(reflect(-normalize(float3(-.38,.85,-.32)),norm),v)),19);
      float scratches=n2(i.pos.xz*77)+.26*n2(i.pos.xz*166);
      float corner=pow(max(abs(p.x),abs(p.y)),10);
      return float4(hue*(.72+scratches*.30)*lighting+glint*hue*.92+hue*corner*.15,1);
    }
    if(_Mode<1.5){
      float light=.66+.34*abs(normalize(i.normal).y);
      float fib=n2(uv*134)*.062+n2(uv*23)*.13;
      float stream=n2(uv*float2(14,9)+float2(0,-t*.93));
      float shaderBend=.077*cos(11*p.y+2.1*p.x)+.035*sin(16*p.y);
      float warp=p.x+shaderBend;
      float frame=edge(abs(p.x)-.876,.006)*step(abs(p.y),.898)+edge(abs(p.y)-.898,.006)*step(abs(p.x),.876);
      float inlay=edge(abs(p.x)-.824,.002)*step(abs(p.y),.845)+edge(abs(p.y)-.851,.002)*step(abs(p.x),.82);
      float2 c=abs(p)-float2(.746,.764);
      float corner=edge(diamond(c)-.081,.004)+edge(length(c)-.048,.002);
      float coiling=0;
      [unroll]for(int j=0;j<3;j++){
       float2 q=float2(warp,p.y*1.28)-float2(.28+.13*j,-.32+.29*j);
       float qr=length(q),qa=atan2(q.y,q.x);
       float tendril=.175+.088*cos(2*qa+.7*j)+.043*sin(3*qa);
       coiling+=edge(qr-tendril,.004)*(1-smoothstep(.63,.84,abs(p.x)));
      }
      float2 kq=float2(1.18*p.x,p.y)-float2(.31,0);
      float kr=length(kq),ka=atan2(kq.y,kq.x);
      float star=edge(kr-.24-.073*cos(5*ka),.004)+edge(kr-.294,.002)+edge(kr-.08,.004);
      float sea=exp(-abs(stream-.51-.05*sin(8*p.x+t))*26);
      float flow=exp(-abs(n2(uv*float2(5,16)-float2(t*.30,t*.40))-.55)*23);
      float illumination=smoothstep(.28,.62,t)*(1-smoothstep(2.20,3.13,t))*exp(-uv.x*4.6);
      float crease=exp(-uv.x*22)*.58;
      float3 navy=hue*(.40+fib)+float3(.022,.047,.11);
      navy=navy*light*(1-.42*exp(-uv.x*29));
      float3 gilt=float3(.91,.64,.27)*(frame*.76+inlay*.57+corner*.80+coiling*.33+star*.42);
      float3 runes=float3(.22,.68,1.22)*(sea*.25+flow*.18+star*illumination*.69+crease*illumination*.53);
      return float4(navy+gilt+runes,1);
    }
    if(life<=.001 && _Mode<6.0)return 0;
    if(_Mode<2.5){
      float envelope=exp(-r*r*5.6)*(1-smoothstep(.55,.98,r));
      float drift=n2(uv*float2(14,6)+float2(-t*.82,t*.36));
      float ripple=exp(-abs(drift-.49)*23);
      float wake=(.13+drift*.09+ripple*.17)*envelope;
      return float4(hue*wake*life,0);
    }
    if(_Mode<3.5){
      float f=max(abs(p.x),abs(p.y));
      float2 squ=max(abs(p)-float2(.936,.955),0);
      float shape=1-smoothstep(.046,.063,length(squ));
      float rim=edge(f-.953,.014)+.42*edge(f-.89,.008);
      float crest=edge(diamond(abs(p)-float2(.79,.855))-.068,.014);
      float2 artUV=(uv-.5)/.90+.5;
      float4 tex=tex2D(_Image,saturate(artUV));
      float border=smoothstep(.87,.92,f);
      float pulse=exp(-abs(p.y+1.34-t*.86)*13);
      float3 card=lerp(tex.rgb*.92+hue*pulse*.20,float3(.028,.025,.054),border);
      return float4((card+(hue+.08)*(rim*.77+crest*.76))*life*shape,life*shape*.96);
    }
    if(_Mode<4.5){
      float f=saturate(phase)*23;
      float3 dust=lerp(grain(uv,floor(f)),grain(uv,min(23,floor(f)+1)),frac(f));
      dust=dust/(1+dust*.65);
      float shape=1-smoothstep(.78,.99,r);
      float wisps=pow(saturate(cos(13*a+t*4+k)),21)*exp(-abs(r-.39-phase*.31)*37);
      return float4(((hue+.10)*dust*.99+hue*wisps*.41)*life*shape,0);
    }
    if(_Mode<5.5){
      float center=exp(-abs(p.y)*9);
      float ink=pow(saturate(cos(32*uv.x-19*t+k)),8)*exp(-abs(p.y)*3.9);
      return float4((hue+.12)*(center*.48+ink*.48)*life*smoothstep(0,.19,uv.x)*(1-smoothstep(.91,1,uv.x)),0);
    }
    if(_Mode<6.5){
      float3 normal=normalize(i.normal), view=normalize(_WorldSpaceCameraPos-i.world);
      float lighting=.53+.47*abs(normal.y);
      float leather=n2(uv*196)*.087+n2(uv*21)*.13;
      float outer=edge(abs(p.x)-.833,.009)*step(abs(p.y),.873)+edge(abs(p.y)-.873,.009)*step(abs(p.x),.83);
      float inner=edge(abs(p.x)-.756,.003)*step(abs(p.y),.80)+edge(abs(p.y)-.80,.003)*step(abs(p.x),.75);
      float2 corner=abs(p)-float2(.672,.712);
      float brass=edge(diamond(corner)-.097,.01)+edge(length(corner)-.035,.007);
      float2 sig=p*float2(1.15,1);
      float sa=atan2(sig.y,sig.x), sr=length(sig);
      float center=edge(sr-.37,.009)+edge(sr-.289-.06*cos(6*sa),.006)+edge(diamond(sig)-.142,.012);
      float rivet=pow(saturate(cos(8*sa)),19)*edge(sr-.422,.017);
      float sheen=pow(1-saturate(dot(abs(normal),abs(view))),2.4);
      return float4((hue*(.41+leather)+float3(.92,.60,.235)*(outer*.86+inner*.49+brass*.68+center*.83+rivet*.69)+hue*sheen*.31)*lighting,1);
    }
    if(_Mode<7.5){
      float lines=n2(float2(uv.x*19,uv.y*127))*.32+.39*pow(saturate(cos(uv.y*178)),7);
      float indent=.44+.49*abs(normalize(i.normal).y);
      return float4((hue*(.48+lines)+float3(.33,.20,.053)*lines)*indent,1);
    }
    float v=i.uv.y;
    float wav=.19*sin(v*7-t*5)*sin(v*3.14159);
    float swirl=.38*sin(v*12-9*t)*sin(v*3.14159);
    float rise=smoothstep(.008,.12,v)*(1-smoothstep(.56,.99,v));
    float filament=exp(-abs(p.x-wav)*31)+.68*exp(-abs(p.x-wav-swirl)*18)
        +.53*exp(-abs(p.x+wav+swirl*.56)*22);
    float mist=n2(float2(p.x*9,v*16-t*2.3))*exp(-abs(p.x-wav)*7);
    float head=pow(saturate(cos(73*v-t*15)),18)*exp(-abs(p.x-swirl)*8);
    float3 bright=(hue+.16)*(filament*.58+mist*.23+head*.24);
    return float4(bright*rise*life,0);
   }
   ENDCG
  }
 }
}
