Shader "ArcaneTavern/CardFoilOverlay"
{
    Properties
    {
        [PerRendererData] _MainTex ("Sprite Texture", 2D) = "white" {}
        _Color ("Base Tint", Color) = (1, 0.88, 0.45, 0.36)
        _PrismaticStrength ("Prismatic Rainbow", Range(0, 1)) = 0.65
        _SweepSpeed ("Sweep Speed", Float) = 0.65
        _SweepWidth ("Sweep Width", Range(0.05, 0.5)) = 0.16
        _SparkleStrength ("Star Sparkle", Range(0, 1)) = 0.45
        _EdgeFade ("Edge Mask Fade", Range(0.01, 0.15)) = 0.05

        // Required for Unity uGUI Mask / RectMask2D compatibility
        _StencilComp ("Stencil Comparison", Float) = 8
        _Stencil ("Stencil ID", Float) = 0
        _StencilOp ("Stencil Operation", Float) = 0
        _StencilWriteMask ("Stencil Write Mask", Float) = 255
        _StencilReadMask ("Stencil Read Mask", Float) = 255
        _ColorMask ("Color Mask", Float) = 15
    }

    SubShader
    {
        Tags
        {
            "Queue" = "Transparent"
            "IgnoreProjector" = "True"
            "RenderType" = "Transparent"
            "PreviewType" = "Plane"
            "CanUseSpriteAtlas" = "True"
            "RenderPipeline" = "UniversalPipeline"
        }

        Stencil
        {
            Ref [_Stencil]
            Comp [_StencilComp]
            Pass [_StencilOp]
            ReadMask [_StencilReadMask]
            WriteMask [_StencilWriteMask]
        }

        Cull Off
        Lighting Off
        ZWrite Off
        ZTest [unity_GUIZTestMode]
        Blend SrcAlpha One
        ColorMask [_ColorMask]

        Pass
        {
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float4 color      : COLOR;
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                half4  color      : COLOR;
                float2 uv         : TEXCOORD0;
            };

            TEXTURE2D(_MainTex);
            SAMPLER(sampler_MainTex);

            CBUFFER_START(UnityPerMaterial)
                half4 _Color;
                float _PrismaticStrength;
                float _SweepSpeed;
                float _SweepWidth;
                float _SparkleStrength;
                float _EdgeFade;
            CBUFFER_END

            float Hash21(float2 p)
            {
                p = frac(p * float2(127.1, 311.7));
                p += dot(p, p + 34.5);
                return frac(p.x * p.y);
            }

            half3 PrismaticHue(float t)
            {
                half3 c = 0.5h + 0.5h * cos(6.28318h * (half3(t, t, t) + half3(0.0h, 0.33h, 0.67h)));
                return c;
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.uv = IN.uv;
                OUT.color = IN.color * _Color;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float2 uv = IN.uv;
                half4 tex = SAMPLE_TEXTURE2D(_MainTex, sampler_MainTex, uv);

                // Soft interior edge mask so foil stays cleanly inside card silhouette
                float edgeX = min(uv.x, 1.0 - uv.x);
                float edgeY = min(uv.y, 1.0 - uv.y);
                float edgeMask = smoothstep(0.0, _EdgeFade, min(edgeX, edgeY));

                // Diagonal molten light sweep with calm breathing pause between passes
                float diag = uv.x * 0.72 + uv.y * 0.58;
                float cycle = frac(_Time.y * _SweepSpeed * 0.28);
                float sweepPos = cycle * 2.4 - 0.55;
                float dist = abs(diag - sweepPos);
                float primaryBand = exp(-(dist * dist) / max(0.002, _SweepWidth * _SweepWidth));
                float secondaryBand = exp(-((diag - (sweepPos - 0.22)) * (diag - (sweepPos - 0.22))) / max(0.001, _SweepWidth * _SweepWidth * 0.25)) * 0.45;
                float sweep = primaryBand + secondaryBand;

                // Subtle iridescent sheen + prismatic rainbow shift along diagonal
                half3 prism = PrismaticHue(diag * 1.45 + _Time.y * 0.16);
                half3 foilColor = lerp(IN.color.rgb, IN.color.rgb * 0.55h + prism * 0.65h, (half)_PrismaticStrength);

                // Delicate twinkling star glints (strongest for Legendary)
                float sparkle = 0.0;
                if (_SparkleStrength > 0.01)
                {
                    float2 grid = floor(uv * float2(14.0, 20.0));
                    float2 cell = frac(uv * float2(14.0, 20.0)) - 0.5;
                    float rnd = Hash21(grid);
                    float phase = sin(_Time.y * (2.5 + rnd * 4.0) + rnd * 6.2831);
                    float twinkle = pow(saturate(phase), 6.0) * step(0.84, rnd);
                    float starShape = exp(-dot(cell, cell) * 28.0);
                    sparkle = twinkle * starShape * _SparkleStrength * (0.45 + 0.85 * sweep);
                }

                // Ambient subtle rim sheen + sweep + sparkle
                float intensity = (0.10 + sweep * 0.92 + sparkle * 1.35) * edgeMask;
                half alpha = saturate((half)intensity * IN.color.a * tex.a);
                half3 finalRgb = foilColor + (half3)sparkle * half3(1.0h, 0.96h, 0.82h);
                return half4(finalRgb, alpha);
            }
            ENDHLSL
        }
    }
}
