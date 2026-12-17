Shader "ArcaneTavern/ArcaneSphereSignature"
{
    Properties {
        _Mode ("Visual layer", Float) = 0
        _Grain ("Effekseer atlas", 2D) = "black" {}
        _Hue ("Energy color", Color) = (0.19,0.73,1,1)
    }
    SubShader {
        Tags { "Queue"="Transparent+32" "RenderType"="Transparent" }
        Pass {
            Cull Off ZWrite Off ZTest LEqual Blend One OneMinusSrcAlpha
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #include "UnityCG.cginc"
            sampler2D _Grain;
            float _Mode;
            float4 _Hue, _OrbData;
            struct V {float4 clip:SV_POSITION;float2 uv:TEXCOORD0;float3 world:TEXCOORD1;float3 normal:TEXCOORD2;float3 shell:TEXCOORD3;};
            V vert(appdata_base v) {
                V o; o.clip=UnityObjectToClipPos(v.vertex);o.uv=v.texcoord;
                o.world=mul(unity_ObjectToWorld,v.vertex).xyz;
                o.normal=UnityObjectToWorldNormal(v.normal);o.shell=v.vertex.xyz;
                return o;
            }
            float hsh(float3 p) {
                p=frac(p*.1031);p+=dot(p,p.yzx+31.32);return frac((p.x+p.y)*p.z);
            }
            float noise3(float3 p) {
                float3 i=floor(p),f=frac(p); f=f*f*(3-2*f);
                return lerp(lerp(lerp(hsh(i),hsh(i+float3(1,0,0)),f.x),lerp(hsh(i+float3(0,1,0)),hsh(i+float3(1,1,0)),f.x),f.y),
                  lerp(lerp(hsh(i+float3(0,0,1)),hsh(i+float3(1,0,1)),f.x),lerp(hsh(i+float3(0,1,1)),hsh(i+1),f.x),f.y),f.z);
            }
            float wisp(float3 p) {
                return .63*noise3(p)+.25*noise3(p*2.11+5)+.12*noise3(p*4.13+13);
            }
            float sharp(float d,float v) {
                return 1-smoothstep(v,v+max(fwidth(d),.002),abs(d));
            }
            float3 sheet(float2 uv,float index) {
                float2 cell=float2(fmod(index,6),3-floor(index/6));
                float4 grain=tex2D(_Grain,(cell+clamp(uv,.005,.995))/float2(6,4));
                return grain.rgb*grain.a;
            }
            float4 frag(V i,float face:VFACE):SV_Target {
                float time=_OrbData.x, level=_OrbData.y, phase=_OrbData.z, key=_OrbData.w;
                if(level<.001) return 0;
                float2 p=i.uv*2-1;
                float r=length(p), a=atan2(p.y,p.x);
                float3 tint=_Hue.rgb;
                if(_Mode<.5) {
                    if(face<0) discard;
                    // A shaded, glassy volume: curved internal blue filaments against a dark indigo core.
                    float3 n=normalize(i.normal), v=normalize(_WorldSpaceCameraPos-i.world);
                    float fresnel=pow(1-saturate(dot(n,v)),2.0);
                    float3 q=normalize(i.shell+.00001);
                    float3 swirl=float3(q.x+q.y*.72,q.y-q.z*.52,q.z+q.x*.41);
                    float fog=wisp(swirl*4.3+float3(time*.57,-time*.34,time*.29));
                    float fine=wisp(swirl*9.4+float3(-time,time*.83,-time*.21));
                    float web=exp(-abs(fog-.55-.024*sin(fine*17+time*7))*23);
                    float hot=exp(-abs(fog-.55)*67)*smoothstep(.45,.77,fine);
                    float field=.34+.2*dot(q,normalize(float3(-.4,.5,-.6)));
                    float spec=pow(saturate(dot(reflect(-normalize(float3(-.5,.7,-.35)),n),v)),28);
                    float3 shell=(float3(.018,.038,.17)*(1+.31*fog)+tint*(field*fine*.61+web*(.32+.69*phase)+fresnel*.66)
                                   +float3(.51,.37,1.0)*hot*(1.32+.83*phase)+float3(.72,.89,1.0)*spec*.79);
                    return float4(shell*level,.92*level);
                }
                if(_Mode<1.5) {
                    float glow=exp(-r*r*5.1)*(1-smoothstep(.50,1,r));
                    float waves=wisp(float3(p*5,time*.71));
                    return float4(tint*glow*(.22+.21*waves)*level,0);
                }
                if(_Mode<2.5) {
                    float gate=1-smoothstep(.77,.98,r);
                    float arch=smoothstep(-.80,-.36,cos(2*a-time*3.9+key));
                    float track=sharp(r-.728,.009)*arch+.44*sharp(r-.785,.003)*arch;
                    float notches=pow(saturate(cos(a*24+key*.8)),13)*sharp(r-.757,.017);
                    float nodes=pow(saturate(cos(a*5-7*time+key)),42)*exp(-abs(r-.742)*68);
                    return float4(tint*gate*level*(track*.83+notches*.44+nodes*2),0);
                }
                if(_Mode<3.5) {
                    // Line UV runs along the moving arc. A white center leaves a blue braided trail.
                    float x=i.uv.x,y=p.y;
                    float side=abs(y);
                    float braid=.32*sin(x*37-time*38+key);
                    float sparks=pow(saturate(cos(x*64-time*50+key)),18)*exp(-abs(y-braid)*8);
                    float body=exp(-side*7)*.8+exp(-abs(y-braid)*17)*.5;
                    float heart=exp(-side*36)*1.1;
                    float taper=smoothstep(0,.14,x)*(1-smoothstep(.97,1,x));
                    return float4(((tint+.09)*(body+sparks*.71)+float3(.56,.78,1)*heart)*taper*level,0);
                }
                if(_Mode<4.5) {
                    float appear=smoothstep(.02,.92,time);
                    float path=step(frac((a+3.14)/6.28318),appear);
                    float ring=sharp(r-.64,.006)*path+sharp(r-.58,.003)*path;
                    float star=smoothstep(.1,.92,cos(a*6))*sharp(r-.46-.123*cos(3*a+time*.85),.005);
                    float marks=pow(saturate(cos(30*a)),14)*sharp(r-.674,.026);
                    float radialGate=1-smoothstep(.76,.98,r);
                    float taper=exp(-r*r*6);
                    return float4(tint*(ring*.47+star*.36+marks*.46+taper*.09)*radialGate*level,0);
                }
                if(_Mode<5.5) {
                    float edge=1-smoothstep(.76,.99,r);
                    float front=.24+.61*sqrt(phase);
                    float flash=exp(-r*r*8)*exp(-phase*12);
                    float fractured=pow(saturate(cos(a*6+key+r*9)),15)*exp(-abs(r-front)*23);
                    float halo=sharp(r-front,.009)+.69*sharp(r-front+.13,.004);
                    float petals=pow(saturate(cos(a*7+key)),30)*exp(-abs(r-front+.079)*25);
                    return float4((tint*(halo*.73+fractured*.59+petals*.40)+float3(.47,.67,1)*flash*1.78)*level*edge,0);
                }
                float f=saturate(phase)*23;
                float3 mote=lerp(sheet(i.uv,floor(f)),sheet(i.uv,min(23,floor(f)+1)),frac(f));
                mote=mote/(1+.38*mote);
                return float4(mote*(.38+tint*.88)*level*(1-smoothstep(.87,1,r))*1.7,0);
            }
            ENDCG
        }
    }
}
