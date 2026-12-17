Shader "Arcane/LegendaryEntrance"
{
    Properties
    {
        [PerRendererData] _MainTex ("Poses", 2D) = "white" {}
        _MotionTex ("Motion fields", 2D) = "gray" {}
        _Theme ("Magic", Color) = (0.2,0.8,1,1)
    }
    SubShader
    {
        Tags { "Queue"="Transparent" "RenderType"="Transparent" "IgnoreProjector"="True" }
        Cull Off ZWrite Off ZTest Always
        Blend One OneMinusSrcAlpha
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #include "UnityCG.cginc"
            sampler2D _MainTex, _MotionTex;
            float4 _FlowRect;
            float _HasMotion;
            float4 _Theme, _PoseA, _PoseB, _Beat, _Style, _MainTex_TexelSize;

            struct varyingData { float4 pos:SV_POSITION; float2 uv:TEXCOORD0; };
            varyingData vert(appdata_base v)
            {
                varyingData o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.uv = v.texcoord.xy;
                return o;
            }

            float4 pose(float2 uv, float4 rect)
            {
                float2 pixels = rect.zw * _MainTex_TexelSize.zw;
                float2 local = (uv-.5) * max(pixels.x, pixels.y) / pixels + .5;
                float4 c = tex2D(_MainTex, rect.xy + saturate(local) * rect.zw);
                // Suppress residual haze at the edges of translucent spell artwork.
                c.a *= smoothstep(.18,.46,c.a);
                c.a *= saturate((.5 - max(abs(local.x-.5), abs(local.y-.5))) * 85);
                c.rgb *= c.a;
                return c;
            }

            float hash(float2 p)
            {
                float3 h = frac(p.xyx * float3(.1031,.11369,.13787));
                h += dot(h,h.yzx+19.19);
                return frac((h.x+h.y)*h.z);
            }

            float motes(float2 p, float t)
            {
                float2 cell = floor(p);
                float n = hash(cell);
                float2 q = frac(p) - .5 + .28 * sin(float2(17,31)*n + t);
                float twinkle = saturate(sin(n*36 + t*4));
                float2 a = abs(q);
                float star = saturate(1 - min(a.x,a.y)*45 - max(a.x,a.y)*6);
                return (star + .35*exp(-dot(q,q)*130)) * twinkle;
            }

            float ring(float r, float d)
            {
                return saturate(1 - abs(r-d)*330);
            }

            float2 readFlow(float2 uv, bool backward)
            {
                float4 values = tex2D(_MotionTex, _FlowRect.xy + saturate(uv) * _FlowRect.zw);
                return ((backward ? values.ba : values.rg) * 2 - 1) * .24;
            }

            float4 _Bones[20];
            float _HasAnchors;

            float4 motionPose(float2 uv, float mix)
            {
                if (mix <= .0001) return pose(uv, _PoseA);
                if (mix >= .9999) return pose(uv, _PoseB);
                // Track the large shapes first. The small motion texture then refines local details.
                float2 motion = 0;
                if (_HasAnchors > .5)
                {
                    float weights = 0;
                    [unroll] for (int k = 0; k < 20; k++)
                    {
                        float4 joint = _Bones[k];
                        float2 d = uv - lerp(joint.xy, joint.zw, mix);
                        float w = rcp(dot(d, d) + .00177);
                        motion += (joint.zw - joint.xy) * (w*w);
                        weights += w*w;
                    }
                    motion /= weights;
                }
                if (_HasMotion > .5)
                {
                    float2 forward = readFlow(uv - mix*motion, false);
                    float2 backward = readFlow(uv + (1-mix)*motion, true);
                    float trust = 1 - smoothstep(.018, .09, length(forward + backward));
                    motion = lerp(motion, (forward-backward)*.5, .68*trust);
                }
                float4 a = pose(uv - mix*motion, _PoseA);
                float4 b = pose(uv + (1-mix)*motion, _PoseB);
                return lerp(a, b, smoothstep(.08, .92, mix));
            }
            float4 frag(varyingData i):SV_Target
            {
                float t = _Beat.x;
                float2 p = i.uv - .5;
                float r = length(p);
                float angle = atan2(p.y,p.x);
                float rise = smoothstep(.16,.73,t);
                float fade = smoothstep(2.78,3.78,t);
                float magic = smoothstep(0,.4,t)*(1-smoothstep(2.7,3.88,t));
                float impact = max(0,t-1.5);
                float flash = smoothstep(1.25,1.50,t) * (1-smoothstep(0,.40,impact));
                float3 gold = float3(1,.63,.21);
                float3 tint = _Theme.rgb + float3(.09,.14,.2);
                tint /= max(.35,max(tint.x,max(tint.y,tint.z)));

                // Counter-rotating gilt ticks around the halo and a foreshortened seal.
                float radius = .195 + .102*smoothstep(0,.65,t) + .018*flash;
                float spoke = pow(saturate(cos(angle*24 - t*7)),12);
                float ticks = step(.81,cos(angle*72 + t*10));
                float seal = ring(r,radius) + .5*ring(r,radius-.023)
                    + ticks * saturate(1-abs(r-radius+.011)*118)
                    + spoke * saturate(1-abs(r-radius)*33);
                float foot = length((p+float2(0,.267))*float2(1,4));
                float floorGlow = ring(foot,.28) + .6*ring(foot,.243) + .32*exp(-foot*5);
                float3 glow = gold * seal * .72 + tint * (floorGlow + exp(-r*r*19)*(.54+.56*flash));
                glow += tint * exp(-abs(r-radius)*47)*.32;
                glow += (gold+tint)*ring(r,.17+.66*impact)*flash;
                // Impact follows the action of the painted poses.
                float sweep = smoothstep(1.26,1.83,t);
                float2 arc = float2(p.x*.72,p.y+.24-.22*sweep+.42*p.x);
                float slash = exp(-abs(length(arc)-.246)*162) * smoothstep(0,.16,arc.y)
                    * saturate(1-abs(p.x+.32-.64*sweep)*2.8);
                float shock = exp(-abs(foot-.16-.87*impact)*55);
                float plume = exp(-abs(abs(p.x)-.23-.39*p.y-.14*impact)*85)
                    * saturate(1-abs(p.y)*3);
                float ray = pow(saturate(cos(7*angle-2*t)),22)
                    * saturate(1-abs(r-.26-.29*impact)*7);
                glow += (gold+tint)*flash*dot(_Style.yzw,float3(shock,plume,ray));

                float scale = .34 + .28*rise + .038*flash + .035*sin(rise*3.14159);
                float2 uv = (p - _Beat.zw + float2(0,.16*(1-rise)-.05*fade))/scale+.5;
                float4 c = motionPose(uv,_Beat.y);
                float burn = p.y/.62 + .5 + .28*hash(floor(p*145)) - 1.34*fade;
                float edge = (1-smoothstep(0,.09,abs(burn))) * fade;
                c.rgb += c.a * (edge * (tint+gold) + .095*flash);
                c *= rise * (1-fade) * smoothstep(-.05,.04,burn);
                c.rgb += glow * magic * (1-c.a);
                c.rgb += _Style.x * slash * sin(3.14159*sweep) * (gold+tint);

                float sparks = motes(p*11-float2(.22*t,1.8*t),t)
                             + motes(p*19+float2(.38*t,-3.6*t),t*.74)*.58;
                float trail = smoothstep(0,.45,t)*(1-smoothstep(3.38,4,t));
                c.rgb += sparks * (gold+tint) * trail * (.65+flash+fade) * (1-.68*c.a);
                return c * (1-smoothstep(.41,.5,r));
            }
            ENDCG
        }
    }
}
