Shader "ArcaneTavern/TempleCanalWater"
{
    Properties
    {
        _ShallowColor ("Shallow Color", Color) = (0.21, 0.58, 0.64, 1)
        _DeepColor ("Deep Color", Color) = (0.09, 0.32, 0.40, 1)
        _FoamColor ("Foam Color", Color) = (0.78, 0.90, 0.93, 1)
        _SkyReflectColor ("Sky Reflect Color", Color) = (0.65, 0.83, 0.89, 1)
        [Normal] _RippleNormalMap ("Ripple Normal Map", 2D) = "bump" {}
        _WaveScale ("Wave Scale", Float) = 0.22
        _WaveSpeed ("Wave Speed", Float) = 0.032
        _NormalStrength ("Normal Strength", Float) = 0.48
        _SparkleIntensity ("Sparkle Intensity", Float) = 0.95
        _SparklePower ("Sparkle Power", Float) = 180.0
        _CausticStrength ("Caustic Strength", Float) = 0.045
        _FoamWidth ("Foam Width", Float) = 0.06
        _NightBlend ("Night Blend", Range(0, 1)) = 0.0
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
            "Queue" = "Geometry"
        }

        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
            #pragma multi_compile _ _ADDITIONAL_LIGHTS_VERTEX _ADDITIONAL_LIGHTS
            #pragma multi_compile _ _CLUSTER_LIGHT_LOOP
            #pragma multi_compile_fog

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float2 uv : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 uv : TEXCOORD0;
                float3 positionWS : TEXCOORD1;
                float fogFactor : TEXCOORD2;
            };

            TEXTURE2D(_RippleNormalMap);
            SAMPLER(sampler_RippleNormalMap);

            CBUFFER_START(UnityPerMaterial)
                half4 _ShallowColor;
                half4 _DeepColor;
                half4 _FoamColor;
                half4 _SkyReflectColor;
                float4 _RippleNormalMap_ST;
                float _WaveScale;
                float _WaveSpeed;
                float _NormalStrength;
                float _SparkleIntensity;
                float _SparklePower;
                float _CausticStrength;
                float _FoamWidth;
                float _NightBlend;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                OUT.positionCS = posInputs.positionCS;
                OUT.positionWS = posInputs.positionWS;
                OUT.uv = IN.uv;
                OUT.fogFactor = ComputeFogFactor(posInputs.positionCS.z);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float3 positionWS = IN.positionWS;
                float3 viewDirWS = normalize(GetWorldSpaceViewDir(positionWS));

                // Dual-layer organic scrolling ripple normals in world XZ space
                float2 uv1 = positionWS.xz * _WaveScale + float2(_Time.y * _WaveSpeed, _Time.y * _WaveSpeed * 0.42);
                float2 uv2 = positionWS.xz * (_WaveScale * 1.63) + float2(-_Time.y * _WaveSpeed * 0.68, _Time.y * _WaveSpeed * 0.83);

                half3 n1 = UnpackNormal(SAMPLE_TEXTURE2D(_RippleNormalMap, sampler_RippleNormalMap, uv1));
                half3 n2 = UnpackNormal(SAMPLE_TEXTURE2D(_RippleNormalMap, sampler_RippleNormalMap, uv2));
                half2 combinedXY = (n1.xy + n2.xy) * (half)_NormalStrength;
                float3 normalWS = normalize(float3(combinedXY.x, 1.0, combinedXY.y));

                // Depth gradient from canal banks toward center
                float edgeDist = min(IN.uv.y, 1.0 - IN.uv.y);
                float centerFactor = saturate(edgeDist * 2.5);
                half3 waterBase = lerp(_ShallowColor.rgb, _DeepColor.rgb, (half)centerFactor);

                // Subtle aqua underwater caustic highlights (never harsh white)
                float causticWave = saturate(1.0 - abs(n1.x - n2.y) * 2.8);
                causticWave = pow(causticWave, 4.0);
                half3 causticTint = lerp(waterBase, _ShallowColor.rgb * 1.15h, 0.5h);

                // Main directional light (Sun / Moon) + shadows
                float4 shadowCoord = TransformWorldToShadowCoord(positionWS);
                Light mainLight = GetMainLight(shadowCoord, true, false);
                half mainShadow = mainLight.shadowAttenuation;

                half ndotl = saturate(dot(normalWS, mainLight.direction));
                half3 halfVec = normalize(mainLight.direction + viewDirWS);
                half ndoth = saturate(dot(normalWS, halfVec));

                // Crisp subtle sun/moon sparkles + calm sky reflection
                half sparkle = pow(ndoth, (half)_SparklePower) * (half)_SparkleIntensity * mainShadow;
                half broadSpec = pow(ndoth, 28.0h) * 0.14h * mainShadow;
                half fresnel = pow(1.0h - saturate(dot(normalWS, viewDirWS)), 3.6h);
                half fresnelStrength = lerp(0.28h, 0.38h, (half)_NightBlend);

                half3 color = waterBase * (0.58h + 0.42h * ndotl * mainLight.color * (0.35h + 0.65h * mainShadow));
                color += causticTint * (half)(causticWave * _CausticStrength) * (0.3h + 0.7h * mainShadow) * (1.0h - (half)_NightBlend * 0.7h);
                color = lerp(color, _SkyReflectColor.rgb, fresnel * fresnelStrength);
                color += mainLight.color * (sparkle + broadSpec);

                // Additional point lights (braziers reflecting on water)
                InputData inputData = (InputData)0;
                inputData.positionWS = positionWS;
                inputData.normalizedScreenSpaceUV = GetNormalizedScreenSpaceUV(IN.positionCS);

                #if defined(_ADDITIONAL_LIGHTS)
                uint pixelLightCount = GetAdditionalLightsCount();
                LIGHT_LOOP_BEGIN(pixelLightCount)
                    Light addLight = GetAdditionalLight(lightIndex, positionWS);
                    half atten = addLight.distanceAttenuation;
                    half3 addHalf = normalize(addLight.direction + viewDirWS);
                    half addSpec = pow(saturate(dot(normalWS, addHalf)), 46.0h) * 1.15h;
                    half addDiff = saturate(dot(normalWS, addLight.direction)) * 0.18h;
                    color += addLight.color * atten * (addDiff + addSpec);
                LIGHT_LOOP_END
                #endif

                // Gentle rippled shore foam along canal edges
                float foamNoise = (n1.x + n2.y) * 0.02;
                float foamMask = 1.0 - smoothstep(0.0, max(0.015, _FoamWidth), edgeDist + foamNoise);
                color = lerp(color, _FoamColor.rgb, (half)(foamMask * 0.28));

                color = MixFog(color, IN.fogFactor);
                return half4(color, 1.0h);
            }
            ENDHLSL
        }
    }
}
