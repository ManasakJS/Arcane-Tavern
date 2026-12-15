Shader "ArcaneTavern/LobbyLiveSplash"
{
    Properties
    {
        [MainTexture] _BaseMap ("Splash Backdrop", 2D) = "white" {}
        _NightBlend ("Night Blend", Range(0.0, 1.0)) = 0.0
        _DawnPulse ("Dawn Shimmer", Range(0.0, 1.0)) = 0.35
    }

    SubShader
    {
        Tags
        {
            "Queue" = "Geometry"
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
        }
        Cull Back
        ZWrite On

        Pass
        {
            Name "LobbyLiveSplash"

            HLSLPROGRAM
            #pragma vertex SplashVert
            #pragma fragment SplashFrag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                float _NightBlend;
                float _DawnPulse;
            CBUFFER_END

            struct Attributes
            {
                float4 positionOS : POSITION;
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 uv         : TEXCOORD0;
            };

            float SplashHash21(float2 p)
            {
                p = frac(p * float2(234.34, 435.345));
                p += dot(p, p + 34.23);
                return frac(p.x * p.y);
            }

            Varyings SplashVert(Attributes input)
            {
                Varyings output;
                output.positionCS = TransformObjectToHClip(input.positionOS.xyz);
                output.uv = input.uv * _BaseMap_ST.xy + _BaseMap_ST.zw;
                return output;
            }

            half4 SplashFrag(Varyings input) : SV_Target
            {
                float2 uv = input.uv;
                half3 dayCol = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, uv).rgb;
                half tNight = saturate((half)_NightBlend);

                // Warm golden dawn light breathing in the left-center mountain gap
                float2 sunCenter = float2(0.37, 0.60);
                float sunDist = length((uv - sunCenter) * float2(1.0, 1.4));
                float sunGlow = exp(-sunDist * sunDist * 6.5) * (0.08 + 0.06 * sin(_Time.y * 0.65 + uv.x * 3.0)) * _DawnPulse;
                dayCol += half3(1.0h, 0.80h, 0.44h) * (half)sunGlow * (1.0h - tNight);

                // Night grading: cool silver-indigo moonlight while making sapphire arcane crystals pop radiantly
                half lum = dot(dayCol, half3(0.299h, 0.587h, 0.114h));
                half crystalMask = saturate(((dayCol.b - dayCol.r) * 2.4h) * smoothstep(0.25h, 0.58h, dayCol.b));
                half3 moonlitCol = lerp(dayCol, lum * half3(0.56h, 0.72h, 1.08h), 0.72h);
                moonlitCol = moonlitCol * 0.78h + half3(0.015h, 0.03h, 0.08h);
                moonlitCol += half3(0.18h, 0.56h, 1.15h) * crystalMask * (0.85h + 0.20h * (half)sin(_Time.y * 2.1 + uv.x * 9.0));

                // Subtle upper-sky starlight twinkle at night
                if (uv.y > 0.54)
                {
                    float2 starGrid = floor(uv * float2(240.0, 135.0));
                    float rnd = SplashHash21(starGrid);
                    if (rnd > 0.992)
                    {
                        float2 cellUv = frac(uv * float2(240.0, 135.0)) - 0.5;
                        float d = length(cellUv);
                        float skyMask = smoothstep(0.54, 0.85, uv.y) * smoothstep(0.45, 0.75, float(lum));
                        float twinkle = 0.55 + 0.45 * sin(_Time.y * (1.8 + frac(rnd * 29.0) * 2.6) + rnd * 40.0);
                        float star = smoothstep(0.38, 0.05, d) * skyMask * twinkle;
                        moonlitCol += half3(0.86h, 0.93h, 1.0h) * (half)(star * 0.75);
                    }
                }

                half3 finalCol = lerp(dayCol, moonlitCol, tNight);
                return half4(finalCol, 1.0h);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
