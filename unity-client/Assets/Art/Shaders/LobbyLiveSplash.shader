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
                // Cover the full viewport on ultrawide screens, retaining the original quad depth.
                output.positionCS = TransformObjectToHClip(input.positionOS.xyz);
                output.positionCS.xy = (input.uv * 2.0 - 1.0) * float2(1, _ProjectionParams.x) * output.positionCS.w;
                output.uv = input.uv * _BaseMap_ST.xy + _BaseMap_ST.zw;
                return output;
            }

            // One luminous mote per moving grid cell. Keep the halo inside its cell.
            half3 Motes(float2 p, float t, float seed)
            {
                p.y -= t;
                p.x += sin(p.y * .52 + t + seed) * .14;
                float2 cell = floor(p);
                float id = SplashHash21(cell + seed);
                float phase = id * 95.0 + t * 3.0;
                float2 q = frac(p) - .5 - .28 * float2(sin(phase * .47), cos(id * 267.0));
                float d = dot(q,q);
                float blink = .55 + .45 * sin(phase);
                float intensity = smoothstep(.35, .85, id) * blink;
                float core = exp2(-d * 2550.0) + .22 * exp2(-d * 165.0);
                float sparkle = saturate(1.0 - min(abs(q.x),abs(q.y)) * 140.0) * saturate(1.0 - d * 64.0);
                half3 tint = lerp(half3(.18,.79,1.0), half3(1.0,.65,.19), step(.78,id));
                return tint * (intensity * (core + .68 * sparkle * blink));
            }

            half4 SplashFrag(Varyings input) : SV_Target
            {
                // 2079 x 756 artwork. Keep the hood near 42% of the viewport.
                float aspect = _ScreenParams.x / _ScreenParams.y;
                float2 span = float2(min(.934, aspect / 2.75 * (.966 - .004 * sin(_Time.y * .28))), 0);
                span.y = span.x * 2.75 / aspect;
                float2 margin = .5 * (1.0 - span);
                float2 center = float2(.415 + .08 * span.x, .52);
                center.x = clamp(center.x, .5 * span.x + .004, 1.0 - .5 * span.x - .004);
                float travel = min(.046 * span.x, min(center.x, 1.0 - center.x) - .5 * span.x - .002);
                center.x += travel * (.86 * sin(_Time.y * .19634954) + .14 * clamp(UNITY_MATRIX_V[0].z * 86.0, -1.0, 1.0));
                center.y = .5 + min(.029, margin.y - .002) * (.7 + .28 * clamp(UNITY_MATRIX_V[1].z * 120.0, -1.0, 1.0));
                float2 uv = center + (input.uv - .5) * span;
                half3 dayCol = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, uv).rgb;
                half tNight = saturate((half)_NightBlend);

                // Warm golden dawn light breathing in the left-center mountain gap
                float2 sunCenter = float2(0.46, 0.66);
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
                float2 screen = input.uv * float2(aspect, 1);
                half3 dust = Motes(screen * 13.0, _Time.y * .22, 5.0)
                           + Motes(screen * 7.0, _Time.y * .31, 19.0);
                finalCol += dust * smoothstep(.23, .38, input.uv.x) * (1.0 - .74 * input.uv.y);
                return half4(finalCol, 1.0h);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
