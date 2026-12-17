Shader "ArcaneTavern/ArenaSkyVista"
{
    Properties
    {
        [MainTexture] _DayMap ("Day Vista Panorama", 2D) = "white" {}
        _NightMap ("Night Vista Panorama", 2D) = "black" {}
        _UseProceduralNight ("Use Procedural Moonlit Night", Range(0.0, 1.0)) = 1.0
        _NightBlend ("Night Blend", Range(0.0, 1.0)) = 0.0
        _CloudSpeed ("Cloud & Mist Drift Speed", Range(0.0, 2.0)) = 0.35
        _MistStrength ("Atmospheric Mist Strength", Range(0.0, 1.0)) = 0.22
        _ShimmerStrength ("Water & Sky Shimmer", Range(0.0, 1.0)) = 0.38
        _Sharpness ("Vista Clarity Sharpening", Range(0.0, 1.0)) = 0.12
        _AerialHaze ("Atmospheric Depth Haze", Range(0.0, 1.0)) = 0.24
        _DayHazeColor ("Day Haze Color", Color) = (0.88, 0.90, 0.92, 1.0)
        _NightHazeColor ("Night Haze Color", Color) = (0.08, 0.12, 0.20, 1.0)
        _DayBrightness ("Day Exposure", Range(0.5, 1.5)) = 1.02
        _DaySaturation ("Day Color Saturation", Range(0.5, 1.8)) = 1.24
        _DayContrast ("Day Clarity Contrast", Range(0.8, 1.3)) = 1.07
        _NightBrightness ("Night Exposure", Range(0.5, 1.5)) = 0.95
    }

    SubShader
    {
        Tags
        {
            "Queue" = "Geometry-10"
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
            "IgnoreProjector" = "True"
        }
        Cull Back
        ZWrite On

        Pass
        {
            Name "ArenaSkyVista"

            HLSLPROGRAM
            #pragma vertex VistaVert
            #pragma fragment VistaFrag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            TEXTURE2D(_DayMap);
            SAMPLER(sampler_DayMap);
            TEXTURE2D(_NightMap);
            SAMPLER(sampler_NightMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _DayMap_ST;
                float4 _DayMap_TexelSize;
                float4 _NightMap_ST;
                float _UseProceduralNight;
                float _NightBlend;
                float _CloudSpeed;
                float _MistStrength;
                float _ShimmerStrength;
                float _Sharpness;
                float _AerialHaze;
                half4 _DayHazeColor;
                half4 _NightHazeColor;
                float _DayBrightness;
                float _DaySaturation;
                float _DayContrast;
                float _NightBrightness;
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

            float VistaHash21(float2 p)
            {
                p = frac(p * float2(234.34, 435.345));
                p += dot(p, p + 34.23);
                return frac(p.x * p.y);
            }

            float VistaNoise(float2 p)
            {
                float2 i = floor(p);
                float2 f = frac(p);
                float2 u = f * f * (3.0 - 2.0 * f);
                float a = VistaHash21(i);
                float b = VistaHash21(i + float2(1.0, 0.0));
                float c = VistaHash21(i + float2(0.0, 1.0));
                float d = VistaHash21(i + float2(1.0, 1.0));
                return lerp(lerp(a, b, u.x), lerp(c, d, u.x), u.y);
            }

            float VistaFbm(float2 p)
            {
                float v = 0.0;
                float a = 0.5;
                v += a * VistaNoise(p); p = p * 2.03 + float2(7.1, 3.3); a *= 0.5;
                v += a * VistaNoise(p); p = p * 2.01 + float2(13.7, 5.9); a *= 0.5;
                v += a * VistaNoise(p);
                return v;
            }

            Varyings VistaVert(Attributes input)
            {
                Varyings output;
                output.positionCS = TransformObjectToHClip(input.positionOS.xyz);
                output.uv = input.uv * _DayMap_ST.xy + _DayMap_ST.zw;
                return output;
            }

            half4 VistaFrag(Varyings input) : SV_Target
            {
                float t = _Time.y;
                half tNight = saturate((half)_NightBlend);

                // Subtle living breathing pan/zoom (minimal zoom to keep wide panoramic framing)
                float zoom = 0.996 - 0.002 * sin(t * 0.18);
                float2 pan = float2(sin(t * 0.11) * 0.0035, cos(t * 0.14) * 0.0015);
                float2 uv = (input.uv - 0.5) * zoom + 0.5 + pan;
                uv = clamp(uv, float2(0.002, 0.002), float2(0.998, 0.998));

                half3 dayCenter = SAMPLE_TEXTURE2D(_DayMap, sampler_DayMap, uv).rgb;
                if (_Sharpness > 0.001)
                {
                    float2 texel = _DayMap_TexelSize.xy;
                    half3 blur = (
                        SAMPLE_TEXTURE2D(_DayMap, sampler_DayMap, uv + float2(texel.x, 0.0)).rgb +
                        SAMPLE_TEXTURE2D(_DayMap, sampler_DayMap, uv - float2(texel.x, 0.0)).rgb +
                        SAMPLE_TEXTURE2D(_DayMap, sampler_DayMap, uv + float2(0.0, texel.y)).rgb +
                        SAMPLE_TEXTURE2D(_DayMap, sampler_DayMap, uv - float2(0.0, texel.y)).rgb
                    ) * 0.25h;
                    dayCenter = saturate(dayCenter + (dayCenter - blur) * (half)(_Sharpness * 1.15));
                }
                half3 dayCol = dayCenter * (half)_DayBrightness;
                half dayLuma = dot(dayCol, half3(0.299h, 0.587h, 0.114h));
                dayCol = lerp(dayLuma.xxx, dayCol, (half)_DaySaturation);
                dayCol = saturate((dayCol - 0.5h) * (half)_DayContrast + 0.5h);
                half3 sampledNight = SAMPLE_TEXTURE2D(_NightMap, sampler_NightMap, uv).rgb * (half)_NightBrightness;

                // Procedural moonlit night grading fallback when using a single panorama texture
                half lum = dot(dayCol, half3(0.299h, 0.587h, 0.114h));
                half3 moonTint = lerp(half3(0.14h, 0.22h, 0.42h), half3(0.46h, 0.62h, 0.94h), saturate(lum * 1.15h));
                half3 procNight = lerp(dayCol * half3(0.28h, 0.40h, 0.68h), lum * moonTint, 0.62h) * 0.72h + half3(0.015h, 0.028h, 0.075h);
                // Warm amber-gold castle window & dome glow along the citadel silhouette
                half goldWarmth = smoothstep(0.10h, 0.34h, dayCol.r - dayCol.b) * smoothstep(0.32h, 0.80h, lum);
                half castleZone = smoothstep(0.22h, 0.42h, uv.y) * (1.0h - smoothstep(0.68h, 0.84h, uv.y));
                half windowPulse = 0.85h + 0.15h * (half)sin(t * 2.2 + uv.x * 28.0);
                procNight += half3(1.0h, 0.72h, 0.30h) * goldWarmth * castleZone * 0.55h * windowPulse;
                // Silver moon halo in upper-left sky
                float moonDist = length((uv - float2(0.24, 0.84)) * float2(1.0, 1.45));
                procNight += half3(0.55h, 0.74h, 1.0h) * (half)(exp(-moonDist * moonDist * 14.0) * 0.38);

                half3 nightCol = lerp(sampledNight, procNight * (half)_NightBrightness, saturate((half)_UseProceduralNight));

                // 1. Soft golden sunbeams breathing in upper-left/center sky during Day
                float2 sunPos = float2(0.32, 0.86);
                float sunDist = length((uv - sunPos) * float2(1.0, 1.55));
                float sunBreath = 0.72 + 0.28 * sin(t * 0.55 + uv.x * 2.4);
                float sunGlow = exp(-sunDist * sunDist * 4.5) * 0.14 * sunBreath * _ShimmerStrength;
                dayCol += half3(1.0h, 0.91h, 0.68h) * (half)sunGlow;

                // 2. Drifting sky clouds (upper band) & canyon valley mist (lower band)
                float drift = t * 0.022 * _CloudSpeed;
                float skyCloud = VistaFbm(float2(uv.x * 4.2 + drift, uv.y * 2.6 + 1.3));
                float skyMask = smoothstep(0.56, 0.94, uv.y) * smoothstep(0.46, 0.82, skyCloud);
                half3 cloudTint = lerp(half3(1.0h, 0.985h, 0.94h), half3(0.45h, 0.58h, 0.82h), tNight);

                float valleyMist = VistaFbm(float2(uv.x * 5.6 - drift * 0.75, uv.y * 4.2 + 5.1));
                float mistMask = (1.0 - smoothstep(0.06, 0.36, uv.y)) * smoothstep(0.38, 0.78, valleyMist);
                half3 mistTint = lerp(half3(0.86h, 0.93h, 0.98h), half3(0.14h, 0.22h, 0.36h), tNight);

                // 3. Lake & river water shimmer in lower-middle valley
                float waterBand = smoothstep(0.04, 0.16, uv.y) * (1.0 - smoothstep(0.28, 0.44, uv.y));
                float ripple = VistaNoise(float2(uv.x * 48.0 + t * 0.45, uv.y * 22.0 - t * 0.18));
                float sparkle = smoothstep(0.76, 0.95, ripple) * waterBand * _ShimmerStrength;
                half3 waterGlint = lerp(half3(1.0h, 0.97h, 0.86h), half3(0.68h, 0.84h, 1.0h), tNight);

                // 4. Twinkling stars in upper sky at Night
                half3 starLight = half3(0.0h, 0.0h, 0.0h);
                if (tNight > 0.05h && uv.y > 0.52)
                {
                    float2 starGrid = floor(uv * float2(220.0, 120.0));
                    float rnd = VistaHash21(starGrid);
                    if (rnd > 0.990)
                    {
                        float2 cellUv = frac(uv * float2(220.0, 120.0)) - 0.5;
                        float d = length(cellUv);
                        float twinkle = 0.50 + 0.50 * sin(t * (1.7 + frac(rnd * 31.0) * 2.5) + rnd * 50.0);
                        float star = smoothstep(0.36, 0.04, d) * smoothstep(0.52, 0.84, uv.y) * twinkle;
                        starLight = half3(0.90h, 0.95h, 1.0h) * (half)(star * 0.85) * tNight;
                    }
                }

                half3 col = lerp(dayCol, nightCol, tNight);

                // Aerial perspective haze: very light during Day for crisp clarity, fuller at Night
                half3 hazeCol = lerp(_DayHazeColor.rgb, _NightHazeColor.rgb, tNight);
                float canyonEdgeFade = 1.0 - smoothstep(0.02, 0.38, uv.y);
                float dayNightHazeScale = lerp(0.35, 1.0, (float)tNight);
                float distanceHaze = saturate(_AerialHaze * dayNightHazeScale * (0.45 + 0.65 * canyonEdgeFade + 0.25 * smoothstep(0.60, 0.95, uv.y)));
                col = lerp(col, hazeCol, (half)distanceHaze);

                col = lerp(col, cloudTint, (half)(skyMask * 0.20 * _MistStrength));
                col = lerp(col, mistTint, (half)(mistMask * 0.36 * _MistStrength));
                col += waterGlint * (half)(sparkle * 0.22);
                col += starLight;

                return half4(col, 1.0h);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
