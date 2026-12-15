Shader "Arcane/Thread"
{
    SubShader
    {
        Tags { "Queue"="Transparent+65" "RenderType"="Transparent" }
        Pass
        {
            ZWrite Off ZTest Always Cull Off
            Blend One OneMinusSrcAlpha
            ColorMask RGB
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            struct Input { float4 pos:POSITION; float3 uv:TEXCOORD0; float4 tint:COLOR; };
            struct Output { float4 pos:SV_POSITION; float3 uv:TEXCOORD0; float4 tint:COLOR; };
            Output vert(Input i)
            {
                Output o;
                o.pos=UnityObjectToClipPos(i.pos);
                o.tint=i.tint;
                o.uv=i.uv;
                return o;
            }
            half4 frag(Output i):SV_Target
            {
                float2 q=abs(i.uv.xy);
                float d=q.x;
                if(i.uv.z>0.5)
                {
                    float star=saturate(1-length(sqrt(q)));
                    float spike=saturate(1-min(q.x,q.y)*15)*saturate(1-max(q.x,q.y));
                    float power=pow(star,4)+spike*spike+pow(saturate(1-length(q)),5);
                    return half4((i.tint.rgb+.42)*power*i.tint.a,0);
                }
                float feather=clamp(fwidth(d),.015,.29);
                float core=1-smoothstep(.045,.045+feather,d);
                float contour=1-smoothstep(.34,.34+feather,d);
                float band=1-smoothstep(.18,.18+feather,d);
                float3 color=lerp(float3(.014,.018,.042),i.tint.rgb,band);
                color=lerp(color,1.0,core*.92);
                float glow=pow(saturate(1-d),2.4);
                return half4((color*contour+i.tint.rgb*glow*.75)*i.tint.a,contour*i.tint.a);
            }
            ENDCG
        }
    }
}
