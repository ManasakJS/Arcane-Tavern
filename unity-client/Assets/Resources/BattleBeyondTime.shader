Shader "ArcaneTavern/BattleBeyondTime"
{
 Properties {
 _Kind("Kind",Float)=0
 _Z("Write Object Depth",Float)=0
 _Atlas("Effekseer restore",2D)="black"{}
 _Color("Color",Color)=(0.67,0.81,1,1)
 }
 SubShader {
  Tags{"Queue"="Transparent+30" "RenderType"="Transparent"}
  Pass {
   Cull Off ZWrite [_Z] ZTest LEqual Blend One OneMinusSrcAlpha
   CGPROGRAM
   #pragma vertex VS
   #pragma fragment PS
   #pragma target 3.0
   #include "UnityCG.cginc"
   float4 _ClockTime,_Color;
   float _Kind;
   sampler2D _Atlas;
   struct V {float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float2 uv:TEXCOORD2;};
   V VS(appdata_base v) {
    V o;o.p=UnityObjectToClipPos(v.vertex);o.w=mul(unity_ObjectToWorld,v.vertex).xyz;
    o.n=UnityObjectToWorldNormal(v.normal);o.uv=v.texcoord;return o;
   }
   float hash2(float2 p){float3 q=frac(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return frac((q.x+q.y)*q.z);}
   float grit(float2 x){
    float2 n=floor(x),f=frac(x);f=f*f*(3-2*f);
    return lerp(lerp(hash2(n),hash2(n+float2(1,0)),f.x),lerp(hash2(n+float2(0,1)),hash2(n+1),f.x),f.y);
   }
   float bevelCut(float d,float v){return 1-smoothstep(v,v+max(fwidth(d),.003),abs(d));}
   float3 atlasAt(float2 uv,float f){
    float2 tile=float2(fmod(f,6),3-floor(f/6));
    float4 c=tex2D(_Atlas,(tile+clamp(uv,.006,.994))/float2(6,4));return c.rgb*c.a;
   }
   float4 PS(V i,float side:VFACE):SV_Target {
    float t=_ClockTime.x,a=_ClockTime.y,u=_ClockTime.z,k=_ClockTime.w;
    if(a<.001)discard;
    float2 p=i.uv*2-1;float r=length(p),d=atan2(p.y,p.x);
    float rimFade=1-smoothstep(.75,1,r);
    float3 argent=float3(.63,.84,1), twilight=float3(.28,.39,.79), pale=float3(.86,.90,1);
    if(_Kind<1.5){
     float3 n=normalize(i.n)*sign(side), v=normalize(_WorldSpaceCameraPos-i.w);
     float3 l=normalize(float3(-.44,.73,.40));
     float lighting=.33+.68*saturate(dot(n,l));
     float rim=pow(1-saturate(dot(n,v)),2.72);
     float polish=pow(saturate(dot(reflect(-l,n),v)),25);
     float aged=grit(i.uv*49)*.35+grit(i.w.xz*58+i.w.y*23)*.37;
     float rune=bevelCut(abs(p.x)-.58,.017)*smoothstep(.39,.75,abs(p.y));
     rune+=bevelCut(sin((i.uv.y+abs(p.x)*.18)*15.6),.09)*smoothstep(.33,.47,abs(p.x))*.34;
     float crack=bevelCut(grit(i.uv*11+2.1)-.49,.009);
     float3 stone=_Color.rgb*(lighting*(.56+aged)*(1-.28*crack)+polish*.49);
     float3 end=stone+argent*(rim*.36+u*rune*.67)+float3(.41,.50,.69)*crack*.21+
       (_Kind>.5?float3(.35,.26,.16)*(.22+polish*.38):0);
     return float4(end*a,a);
    }
    if(_Kind<2.5){
     float2 sl=float2(p.x/max(.085,u),p.y);
     float rr=length(sl);
     float phi=atan2(sl.y,sl.x);
     float noise=grit(sl*5+float2(-t*.31,t*.16));
     float edge=.72+.075*sin(phi*7+noise*5+t*.78)+.049*sin(phi*17-t*2.6);
     float mask=smoothstep(.18,.24,u)*(1-smoothstep(edge,edge+.069,rr));
     float star=pow(grit(sl*119+t*.11),19)*mask;
     float whirl=pow(saturate(cos(6*phi-rr*19+t*5.5+noise*3.1)),10);
     float coils=pow(saturate(cos(11*phi+rr*21-t*4.6+noise*4.5)),14);
     float belt=bevelCut(rr-edge,.014)+.46*exp(-abs(rr-edge)*17);
     float veil=grit(sl*float2(9,16)+t*.38)*.36+grit(sl*3.1+t*.21)*.64;
     float eye=exp(-(rr*rr)*8);
     float filaments=bevelCut(sin(phi*9+rr*31+noise*4+t*2.71),.034)*exp(-abs(rr-.40)*2);
     float3 inside=float3(.014,.027,.086)+(argent*.47*whirl+twilight*coils*.48)*(1-eye*.39)+
       pale*(eye*.54+star*.80+veil*.054+filaments*.19);
     return float4((inside*mask+argent*belt*(.66+noise*.62))*a*(1-smoothstep(.94,1.10,rr)),a*mask*.96);
    }
    if(_Kind<3.5){
     float f=saturate(u)*23;
     float3 baked=lerp(atlasAt(i.uv,floor(f)),atlasAt(i.uv,min(23,floor(f)+1)),frac(f));
     return float4(baked/(1+.33*baked)*_Color.rgb*a*rimFade*1.38,0);
    }
    if(_Kind<4.5){
     float rr=.07+.82*u;
     float crest=bevelCut(r-rr,.014)*(1-smoothstep(.78,1,r));
     float splash=pow(saturate(cos(12*d+grit(p*18)*3)),10)*exp(-abs(r-rr)*20);
     float silver=pow(saturate(cos(d*4+t*7+k)),9)*exp(-r*r*7);
     return float4((_Color.rgb*(crest*.92+splash*.73)+argent*silver*.31)*a*rimFade,0);
    }
    if(_Kind<5.5){
     float rect=max(abs(p.x)*.88,abs(p.y)*.99);
     float filigree=bevelCut(rect-.83,.015);
     float circle=bevelCut(length(p*float2(.83,1))-.28,.025);
     float clock=bevelCut(abs(p.x)-abs(p.y)*.56,.015)*smoothstep(.23,.09,abs(p.y));
     float corners=pow(saturate(cos(d*4)),15)*exp(-abs(rect-.72)*24);
     float ink=(1-smoothstep(.92,.98,rect))*.67;
     return float4((float3(.025,.045,.12)*ink+_Color.rgb*(filigree*.98+circle*.48+clock*.71+corners*.39))*a,ink*a);
    }
    if(_Kind<6.5){
     float core=exp(-dot(p*float2(1.22,1),p*float2(1.22,1))*15);
     float ray=(exp(-abs(p.y)*21)+exp(-abs(p.x)*22))*exp(-r*5);
     return float4((_Color.rgb*(.73*core+.63*ray)+pale*.72*core)*rimFade*a,0);
    }
    if(_Kind<7.5){
     float crack=abs(p.y+.10*sin(p.x*6+t)+.067*sin(p.x*19+t*.9));
     float fog=exp(-abs(p.y)*4)*(1-smoothstep(.72,1,abs(p.x)));
     float split=bevelCut(crack,.016)*pow(saturate(cos(p.x*19+t*3)),4);
     return float4((_Color.rgb*split*.88+twilight*fog*.24)*a,fog*a*.52);
    }
    if(_Kind>8.5&&_Kind<9.5){
     float tick=bevelCut(frac((d+3.14159265)*48/6.283185)-.50,.09)*
         smoothstep(.70,.76,r)*(1-smoothstep(.91,.94,r));
     float cardinal=bevelCut(frac((d+3.14159265)*12/6.283185)-.50,.07)*
         smoothstep(.61,.64,r)*(1-smoothstep(.83,.86,r));
     float gap=smoothstep(-.52,.66,cos(d*3+k)+.46*sin(d*7-t*.93));
     float rails=bevelCut(r-.925,.009)+bevelCut(r-.734,.005);
     return float4(_Color.rgb*(tick*.61+cardinal*.94+rails*.60)*gap*a,0);
    }
    if(_Kind>9.5){
     float2 q=abs(p);
     float tight=(1-smoothstep(.50,.92,q.x))*(1-smoothstep(.80,.99,q.y));
     return float4((_Color.rgb*.93+pale*.49)*tight*a,tight*a*.82);
    }
    float bar=exp(-abs(p.x+.07*sin(p.y*7))*23)*(1-smoothstep(.54,1,abs(p.y)));
    return float4(_Color.rgb*bar*a,0);
   }
   ENDCG
  }
 }
}
