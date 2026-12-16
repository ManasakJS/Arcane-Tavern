Shader "ArcaneTavern/TempleStonePBR"
{
    Properties
    {
        [MainTexture] _DayMap ("Day Albedo", 2D) = "white" {}
        _NightMap ("Night Albedo", 2D) = "white" {}
        [MainColor] _BaseColor ("Base Tint", Color) = (0.94, 0.91, 0.87, 1)

        [Normal] _BumpMap ("Primary Normal Map", 2D) = "bump" {}
        _BumpScale ("Normal Scale", Float) = 1.25

        [Normal] _DetailBumpMap ("Micro Grain Normal Map", 2D) = "bump" {}
        _DetailScale ("Detail Tile Scale", Float) = 6.0
        _DetailStrength ("Detail Normal Strength", Range(0.0, 1.5)) = 0.35

        _Smoothness ("Day Smoothness", Range(0.0, 1.0)) = 0.28
        _NightSmoothness ("Night Smoothness", Range(0.0, 1.0)) = 0.54
        _Metallic ("Metallic", Range(0.0, 1.0)) = 0.0

        _UseWorldUV ("Use World Triplanar UV", Float) = 0.0
        _WorldTileScale ("World UV Scale", Float) = 0.165
        _MacroStrength ("Macro Weathering Strength", Range(0.0, 1.0)) = 0.25
        _BoardVignette ("Board Rim AO Vignette", Range(0.0, 1.0)) = 0.0
        _WetBankStrength ("Canal Bank Wetness", Range(0.0, 1.0)) = 0.0
        _DayDesaturate ("Day Desaturate", Range(0.0, 1.0)) = 0.0
        _DayBrightness ("Day Brightness", Range(0.5, 2.2)) = 1.0
        _DayTint ("Day Color Tint", Color) = (1.0, 1.0, 1.0, 1.0)
        _NightBlend ("Night Blend", Range(0.0, 1.0)) = 0.0
        _NightDesaturate ("Night Desaturate", Range(0.0, 1.0)) = 0.42
        _NightBrightness ("Night Brightness", Range(0.5, 2.0)) = 1.28

        [HideInInspector] _Surface("__surface", Float) = 0.0
        [HideInInspector] _Blend("__blend", Float) = 0.0
        [HideInInspector] _Cull("__cull", Float) = 2.0
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
            "UniversalMaterialType" = "Lit"
            "IgnoreProjector" = "True"
        }
        LOD 300

        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

        TEXTURE2D(_DayMap);
        SAMPLER(sampler_DayMap);
        TEXTURE2D(_NightMap);
        SAMPLER(sampler_NightMap);
        TEXTURE2D(_BumpMap);
        SAMPLER(sampler_BumpMap);
        TEXTURE2D(_DetailBumpMap);
        SAMPLER(sampler_DetailBumpMap);

        CBUFFER_START(UnityPerMaterial)
            float4 _DayMap_ST;
            float4 _NightMap_ST;
            float4 _BumpMap_ST;
            float4 _DetailBumpMap_ST;
            half4 _BaseColor;
            float _BumpScale;
            float _DetailScale;
            float _DetailStrength;
            float _Smoothness;
            float _NightSmoothness;
            float _Metallic;
            float _UseWorldUV;
            float _WorldTileScale;
            float _MacroStrength;
            float _BoardVignette;
            float _WetBankStrength;
            float _DayDesaturate;
            float _DayBrightness;
            half4 _DayTint;
            float _NightBlend;
            float _NightDesaturate;
            float _NightBrightness;
        CBUFFER_END

        float Hash21(float2 p)
        {
            p = frac(p * float2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return frac(p.x * p.y);
        }

        float ValueNoise2D(float2 p)
        {
            float2 i = floor(p);
            float2 f = frac(p);
            float2 u = f * f * (3.0 - 2.0 * f);
            float a = Hash21(i);
            float b = Hash21(i + float2(1.0, 0.0));
            float c = Hash21(i + float2(0.0, 1.0));
            float d = Hash21(i + float2(1.0, 1.0));
            return lerp(lerp(a, b, u.x), lerp(c, d, u.x), u.y);
        }

        float2 ComputeStoneUV(float2 meshUV, float3 positionWS, float3 normalWS)
        {
            if (_UseWorldUV < 0.5)
                return meshUV * _DayMap_ST.xy + _DayMap_ST.zw;

            float3 absN = abs(normalWS);
            if (absN.y >= absN.x && absN.y >= absN.z)
                return positionWS.xz * _WorldTileScale;
            if (absN.x >= absN.z)
                return positionWS.zy * _WorldTileScale;
            return positionWS.xy * _WorldTileScale;
        }

        half3 BlendWhiteoutNormals(half3 n1, half3 n2)
        {
            return normalize(half3(n1.xy + n2.xy, n1.z * n2.z));
        }

        half3 SampleCombinedNormalTS(float2 uv, float3 positionWS, float3 normalWS)
        {
            half3 primary = UnpackNormalScale(SAMPLE_TEXTURE2D(_BumpMap, sampler_BumpMap, uv), (half)_BumpScale);
            float2 detailUV = (_UseWorldUV >= 0.5 ? positionWS.xz * _WorldTileScale : uv) * _DetailScale;
            half3 detail = UnpackNormalScale(SAMPLE_TEXTURE2D(_DetailBumpMap, sampler_DetailBumpMap, detailUV), (half)_DetailStrength);
            return BlendWhiteoutNormals(primary, detail);
        }
        ENDHLSL

        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode" = "UniversalForward" }

            ZWrite On
            Cull Back

            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex StoneVert
            #pragma fragment StoneFrag

            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
            #pragma multi_compile _ _ADDITIONAL_LIGHTS_VERTEX
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHTS
            #pragma multi_compile _ _LIGHT_FALLOFF_QUADRATIC
            #pragma multi_compile _ EVALUATE_SH_MIXED EVALUATE_SH_VERTEX
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHT_SHADOWS
            #pragma multi_compile_fragment _ _REFLECTION_PROBE_BLENDING
            #pragma multi_compile_fragment _ _REFLECTION_PROBE_BOX_PROJECTION
            #pragma multi_compile_fragment _ _REFLECTION_PROBE_ATLAS
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma multi_compile_fragment _ _SCREEN_SPACE_OCCLUSION
            #pragma multi_compile_fragment _ _CLUSTER_LIGHT_LOOP
            #pragma multi_compile _ _LIGHT_LAYERS
            #pragma multi_compile_fog
            #pragma multi_compile_instancing

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                float4 tangentOS  : TANGENT;
                float2 texcoord   : TEXCOORD0;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 uv         : TEXCOORD0;
                float3 positionWS : TEXCOORD1;
                half3  normalWS   : TEXCOORD2;
                half4  tangentWS  : TEXCOORD3;
                half3  vertexSH   : TEXCOORD4;
                half   fogFactor  : TEXCOORD5;
                UNITY_VERTEX_INPUT_INSTANCE_ID
                UNITY_VERTEX_OUTPUT_STEREO
            };

            Varyings StoneVert(Attributes input)
            {
                Varyings output = (Varyings)0;
                UNITY_SETUP_INSTANCE_ID(input);
                UNITY_TRANSFER_INSTANCE_ID(input, output);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(output);

                VertexPositionInputs posInputs = GetVertexPositionInputs(input.positionOS.xyz);
                VertexNormalInputs normInputs = GetVertexNormalInputs(input.normalOS, input.tangentOS);

                output.positionCS = posInputs.positionCS;
                output.positionWS = posInputs.positionWS;
                output.uv = input.texcoord;
                output.normalWS = half3(normInputs.normalWS);

                real sign = input.tangentOS.w * GetOddNegativeScale();
                output.tangentWS = half4(normInputs.tangentWS, sign);

                half3 viewDirWS = GetWorldSpaceNormalizeViewDir(posInputs.positionWS);
                output.vertexSH = SampleProbeSHVertex(posInputs.positionWS, output.normalWS, viewDirWS);
                output.fogFactor = ComputeFogFactor(posInputs.positionCS.z);
                return output;
            }

            half4 StoneFrag(Varyings input) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(input);
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(input);

                float2 stoneUV = ComputeStoneUV(input.uv, input.positionWS, input.normalWS);
                half3 rawDayTex = SAMPLE_TEXTURE2D(_DayMap, sampler_DayMap, stoneUV).rgb;
                half dayLum = dot(rawDayTex, half3(0.299h, 0.587h, 0.114h));
                half3 dayTex = lerp(rawDayTex, dayLum.xxx, (half)_DayDesaturate) * (half)_DayBrightness * _DayTint.rgb;
                half3 rawNightTex = SAMPLE_TEXTURE2D(_NightMap, sampler_NightMap, stoneUV).rgb;
                half nightLum = dot(rawNightTex, half3(0.299h, 0.587h, 0.114h));
                half3 nightTex = lerp(rawNightTex, nightLum.xxx, (half)_NightDesaturate) * (half)_NightBrightness;
                half nightBlend = saturate((half)_NightBlend);

                half3 albedo = lerp(dayTex, nightTex, nightBlend) * _BaseColor.rgb;

                // Dual-octave world-space macro weathering to break up tile repetition
                float n1 = ValueNoise2D(input.positionWS.xz * 0.24);
                float n2 = ValueNoise2D(input.positionWS.xz * 0.71 + 17.3);
                float macro = (n1 * 0.65 + n2 * 0.35) - 0.5;
                albedo *= (half)(1.0 + macro * (0.20 * _MacroStrength));
                half3 mineralTint = lerp(half3(0.96, 0.94, 0.90), half3(1.03, 1.01, 0.97), (half)(n1));
                albedo = lerp(albedo, albedo * mineralTint, (half)_MacroStrength);

                // Playable tabletop vignette & subtle recessed rim grounding
                if (_BoardVignette > 0.001)
                {
                    float2 centered = abs(input.uv - 0.5) * 2.0;
                    float edge = max(centered.x, centered.y);
                    float rimAO = smoothstep(0.66, 1.0, edge);
                    albedo *= (half)(1.0 - rimAO * 0.22 * _BoardVignette);
                }

                // Canal bank damp stone darkening and sheen near water edges
                float wetness = 0.0;
                if (_WetBankStrength > 0.001)
                {
                    float nearCanalX = smoothstep(5.4, 6.7, abs(input.positionWS.x));
                    float inCanalZ = (1.0 - smoothstep(2.4, 3.6, abs(input.positionWS.z - 0.4)));
                    float nearBankZ = smoothstep(1.9, 3.1, abs(input.positionWS.z - 0.4));
                    wetness = saturate(nearCanalX * inCanalZ * (0.45 + 0.55 * nearBankZ) * _WetBankStrength);
                    albedo *= (half)(1.0 - wetness * 0.30);
                }

                half3 normalTS = SampleCombinedNormalTS(stoneUV, input.positionWS, input.normalWS);
                half3 bitangent = input.tangentWS.w * cross(input.normalWS, input.tangentWS.xyz);
                half3x3 tbn = half3x3(input.tangentWS.xyz, bitangent, input.normalWS);
                half3 normalWS = normalize(TransformTangentToWorld(normalTS, tbn));

                half baseSmooth = lerp((half)_Smoothness, (half)_NightSmoothness, nightBlend);
                half finalSmooth = saturate(baseSmooth + (half)(macro * 0.08 * _MacroStrength) + (half)(wetness * 0.34));

                SurfaceData surfaceData = (SurfaceData)0;
                surfaceData.albedo = albedo;
                surfaceData.metallic = (half)_Metallic;
                surfaceData.specular = half3(0.0, 0.0, 0.0);
                surfaceData.smoothness = finalSmooth;
                surfaceData.normalTS = normalTS;
                surfaceData.occlusion = 1.0h;
                surfaceData.emission = half3(0.0, 0.0, 0.0);
                surfaceData.alpha = 1.0h;

                InputData inputData = (InputData)0;
                inputData.positionWS = input.positionWS;
                inputData.normalWS = normalWS;
                inputData.viewDirectionWS = GetWorldSpaceNormalizeViewDir(input.positionWS);
                inputData.shadowCoord = TransformWorldToShadowCoord(input.positionWS, false);
                inputData.normalizedScreenSpaceUV = GetNormalizedScreenSpaceUV(input.positionCS);
                inputData.bakedGI = SampleSHPixel(input.vertexSH, normalWS);
                inputData.shadowMask = half4(1, 1, 1, 1);
                inputData.preExposureMultiplier = GetPreExposureMultiplier();

                half4 color = UniversalFragmentPBR(inputData, surfaceData, false, true, false, false, true, false, true);
                color.rgb = MixFog(color.rgb, input.fogFactor);
                return half4(color.rgb, 1.0h);
            }
            ENDHLSL
        }

        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode" = "ShadowCaster" }

            ZWrite On
            ZTest LEqual
            ColorMask 0
            Cull Back

            HLSLPROGRAM
            #pragma target 2.0
            #pragma vertex ShadowVert
            #pragma fragment ShadowFrag
            #pragma multi_compile_instancing
            #pragma multi_compile_vertex _ _CASTING_PUNCTUAL_LIGHT_SHADOW

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"

            float3 _LightDirection;
            float3 _LightPosition;

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            Varyings ShadowVert(Attributes input)
            {
                Varyings output;
                UNITY_SETUP_INSTANCE_ID(input);
                UNITY_TRANSFER_INSTANCE_ID(input, output);
                float3 positionWS = TransformObjectToWorld(input.positionOS.xyz);
                float3 normalWS = TransformObjectToWorldNormal(input.normalOS);
                #if _CASTING_PUNCTUAL_LIGHT_SHADOW
                    float3 lightDir = normalize(_LightPosition - positionWS);
                #else
                    float3 lightDir = _LightDirection;
                #endif
                float4 posCS = TransformWorldToHClip(ApplyShadowBias(positionWS, normalWS, lightDir));
                #if UNITY_REVERSED_Z
                    posCS.z = min(posCS.z, UNITY_NEAR_CLIP_VALUE);
                #else
                    posCS.z = max(posCS.z, UNITY_NEAR_CLIP_VALUE);
                #endif
                output.positionCS = posCS;
                return output;
            }

            half4 ShadowFrag(Varyings input) : SV_Target
            {
                return 0;
            }
            ENDHLSL
        }

        Pass
        {
            Name "DepthOnly"
            Tags { "LightMode" = "DepthOnly" }

            ZWrite On
            ColorMask R
            Cull Back

            HLSLPROGRAM
            #pragma target 2.0
            #pragma vertex DepthVert
            #pragma fragment DepthFrag
            #pragma multi_compile_instancing

            struct Attributes
            {
                float4 positionOS : POSITION;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            Varyings DepthVert(Attributes input)
            {
                Varyings output;
                UNITY_SETUP_INSTANCE_ID(input);
                UNITY_TRANSFER_INSTANCE_ID(input, output);
                output.positionCS = TransformObjectToHClip(input.positionOS.xyz);
                return output;
            }

            half DepthFrag(Varyings input) : SV_Target
            {
                return input.positionCS.z;
            }
            ENDHLSL
        }

        Pass
        {
            Name "DepthNormals"
            Tags { "LightMode" = "DepthNormals" }

            ZWrite On
            Cull Back

            HLSLPROGRAM
            #pragma target 2.0
            #pragma vertex DNVert
            #pragma fragment DNFrag
            #pragma multi_compile_instancing
            #pragma multi_compile_fragment _ _GBUFFER_NORMALS_OCT

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/PackNormalsTexture.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                float4 tangentOS  : TANGENT;
                float2 texcoord   : TEXCOORD0;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 uv         : TEXCOORD0;
                float3 positionWS : TEXCOORD1;
                half3  normalWS   : TEXCOORD2;
                half4  tangentWS  : TEXCOORD3;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            Varyings DNVert(Attributes input)
            {
                Varyings output;
                UNITY_SETUP_INSTANCE_ID(input);
                UNITY_TRANSFER_INSTANCE_ID(input, output);
                VertexPositionInputs posInputs = GetVertexPositionInputs(input.positionOS.xyz);
                VertexNormalInputs normInputs = GetVertexNormalInputs(input.normalOS, input.tangentOS);
                output.positionCS = posInputs.positionCS;
                output.positionWS = posInputs.positionWS;
                output.uv = input.texcoord;
                output.normalWS = half3(normInputs.normalWS);
                real sign = input.tangentOS.w * GetOddNegativeScale();
                output.tangentWS = half4(normInputs.tangentWS, sign);
                return output;
            }

            half4 DNFrag(Varyings input) : SV_Target
            {
                float2 stoneUV = ComputeStoneUV(input.uv, input.positionWS, input.normalWS);
                half3 normalTS = SampleCombinedNormalTS(stoneUV, input.positionWS, input.normalWS);
                half3 bitangent = input.tangentWS.w * cross(input.normalWS, input.tangentWS.xyz);
                half3x3 tbn = half3x3(input.tangentWS.xyz, bitangent, input.normalWS);
                half3 normalWS = normalize(TransformTangentToWorld(normalTS, tbn));
                return half4(PackNormalWSToTexture(normalWS), 0.0h);
            }
            ENDHLSL
        }
    }
}
