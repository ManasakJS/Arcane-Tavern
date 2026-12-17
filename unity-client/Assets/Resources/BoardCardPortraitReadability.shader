Shader "ArcaneTavern/BoardCardPortraitReadability"
{
    Properties
    {
        [MainTexture] _BaseMap ("Card Artwork", 2D) = "white" {}
        [MainColor] _BaseColor ("Tint", Color) = (1, 1, 1, 1)
    }

    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" "RenderType" = "Opaque" "Queue" = "Geometry" }
        Pass
        {
            Name "BoardPortrait"
            Tags { "LightMode" = "SRPDefaultUnlit" }
            ZWrite On
            Cull Back

            HLSLPROGRAM
            #pragma vertex PortraitVertex
            #pragma fragment PortraitFragment
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);
            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4 _BaseColor;
            CBUFFER_END
            float _ArcaneBoardPortraitNightBlend;

            struct Attributes
            {
                float4 positionOS : POSITION;
                float2 uv : TEXCOORD0;
            };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 uv : TEXCOORD0;
            };

            Varyings PortraitVertex(Attributes input)
            {
                Varyings output;
                output.positionCS = TransformObjectToHClip(input.positionOS.xyz);
                output.uv = TRANSFORM_TEX(input.uv, _BaseMap);
                return output;
            }

            half4 PortraitFragment(Varyings input) : SV_Target
            {
                half3 art = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, input.uv).rgb * _BaseColor.rgb;
                half night = saturate(_ArcaneBoardPortraitNightBlend);
                // Lift dark art only: keep black black and keep the brightest channel under its ceiling.
                half luma = dot(art, half3(0.2126h, 0.7152h, 0.0722h));
                half peak = max(art.r, max(art.g, art.b));
                half shadowLift = 1.0h + lerp(0.29h, 0.16h, night) *
                    (1.0h - smoothstep(0.025h, 0.60h, luma)) *
                    (1.0h - smoothstep(0.70h, 1.0h, peak));
                // Printed art remains stable in sunlight; a restrained cool tint still follows night.
                half3 ambient = lerp(half3(1.0h, 1.0h, 1.0h), half3(0.86h, 0.91h, 0.99h), night);
                return half4(art * shadowLift * ambient, 1.0h);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
