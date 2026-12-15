Shader "ArcaneTavern/LobbyTwilightSky"
{
    Properties
    {
        _NightBlend ("Night Blend", Range(0.0, 1.0)) = 0.0
        _SunDir ("Sun Direction", Vector) = (0.48, 0.24, 0.84, 0.0)
        _MoonDir ("Moon Direction", Vector) = (0.42, 0.34, 0.84, 0.0)

        _DayZenith ("Twilight Zenith", Color) = (0.07, 0.11, 0.24, 1.0)
        _DayMid ("Twilight Mid", Color) = (0.34, 0.24, 0.42, 1.0)
        _DayHorizon ("Twilight Horizon", Color) = (0.94, 0.62, 0.34, 1.0)

        _NightZenith ("Night Zenith", Color) = (0.025, 0.04, 0.10, 1.0)
        _NightMid ("Night Mid", Color) = (0.07, 0.11, 0.21, 1.0)
        _NightHorizon ("Night Horizon", Color) = (0.16, 0.23, 0.36, 1.0)

        _SunColor ("Sun Color", Color) = (1.0, 0.85, 0.56, 1.0)
        _MoonColor ("Moon Color", Color) = (0.88, 0.94, 1.0, 1.0)
    }

    SubShader
    {
        Tags
        {
            "Queue" = "Background"
            "RenderType" = "Background"
            "PreviewType" = "Skybox"
            "RenderPipeline" = "UniversalPipeline"
        }
        Cull Off
        ZWrite Off

        Pass
        {
            Name "LobbyTwilightSky"

            HLSLPROGRAM
            #pragma vertex SkyVert
            #pragma fragment SkyFrag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            CBUFFER_START(UnityPerMaterial)
                float _NightBlend;
                float4 _SunDir;
                float4 _MoonDir;
                half4 _DayZenith;
                half4 _DayMid;
                half4 _DayHorizon;
                half4 _NightZenith;
                half4 _NightMid;
                half4 _NightHorizon;
                half4 _SunColor;
                half4 _MoonColor;
            CBUFFER_END

            struct Attributes
            {
                float4 positionOS : POSITION;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 viewDir    : TEXCOORD0;
            };

            float SkyHash31(float3 p)
            {
                p = frac(p * float3(443.8975, 397.2973, 491.1871));
                p += dot(p, p.yxz + 19.19);
                return frac((p.x + p.y) * p.z);
            }

            Varyings SkyVert(Attributes input)
            {
                Varyings output;
                output.positionCS = TransformObjectToHClip(input.positionOS.xyz);
                output.viewDir = input.positionOS.xyz;
                return output;
            }

            half4 SkyFrag(Varyings input) : SV_Target
            {
                float3 dir = normalize(input.viewDir);
                float y = dir.y;
                half tNight = saturate((half)_NightBlend);

                half3 zenith = lerp(_DayZenith.rgb, _NightZenith.rgb, tNight);
                half3 mid = lerp(_DayMid.rgb, _NightMid.rgb, tNight);
                half3 horizon = lerp(_DayHorizon.rgb, _NightHorizon.rgb, tNight);

                half upperT = saturate((half)max(y, 0.0));
                half3 skyCol = lerp(horizon, mid, smoothstep(0.0h, 0.28h, upperT));
                skyCol = lerp(skyCol, zenith, smoothstep(0.22h, 0.86h, upperT));

                // Ground haze below the cliff horizon
                half groundT = saturate((half)max(-y, 0.0) * 3.5h);
                half3 groundCol = lerp(half3(0.06h, 0.05h, 0.08h), half3(0.02h, 0.03h, 0.06h), tNight);
                skyCol = lerp(skyCol, groundCol, groundT);

                // Twilight sun disc + warm golden horizon scatter
                float3 sunVec = normalize(_SunDir.xyz);
                float sunDot = saturate(dot(dir, sunVec));
                half sunDisc = (half)smoothstep(0.9984, 0.9994, sunDot);
                half sunCorona = (half)pow(sunDot, 14.0) * 0.65h + (half)pow(sunDot, 4.0) * 0.24h;
                skyCol += _SunColor.rgb * (sunDisc * 2.1h + sunCorona) * (1.0h - tNight);

                // Crisp starlit moon disc + lunar atmospheric halo
                float3 moonVec = normalize(_MoonDir.xyz);
                float moonDot = saturate(dot(dir, moonVec));
                half moonDisc = (half)smoothstep(0.9987, 0.99945, moonDot);
                half moonHalo = (half)pow(moonDot, 22.0) * 0.42h + (half)pow(moonDot, 5.0) * 0.12h;
                skyCol += _MoonColor.rgb * (moonDisc * 1.8h + moonHalo) * tNight;

                // Subtle high-altitude twinkling starfield (faint at high twilight zenith, clear at night)
                if (y > 0.04)
                {
                    float3 starCell = floor(dir * 260.0);
                    float rnd = SkyHash31(starCell);
                    if (rnd > 0.9958)
                    {
                        float3 cellCenter = normalize(starCell + 0.5);
                        float starDist = length(dir - cellCenter) * 260.0;
                        float starSpot = smoothstep(0.42, 0.06, starDist);
                        float heightMask = smoothstep(0.04, 0.28, y);
                        float starVisibility = lerp(0.18, 1.0, (float)tNight) * heightMask;
                        half starBright = (half)(starSpot * starVisibility * (0.45 + 0.55 * frac(rnd * 73.1)));
                        skyCol += half3(0.88h, 0.93h, 1.0h) * starBright;
                    }
                }

                return half4(skyCol, 1.0h);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
