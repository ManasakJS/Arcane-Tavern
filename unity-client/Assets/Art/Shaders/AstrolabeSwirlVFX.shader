Shader "ArcaneTavern/AstrolabeSwirlVFX"
{
    Properties
    {
        _BaseMap ("Swirl Rune Mask", 2D) = "white" {}
        [HDR] _BaseColor ("Glow Color", Color) = (1.0, 0.72, 0.22, 1.0)
        _SwirlSpeed ("Swirl Speed", Float) = 0.08
        _RingRadiusMin ("Inner Radius", Float) = 0.78
        _RingRadiusMax ("Outer Radius", Float) = 0.97
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Transparent"
            "RenderPipeline" = "UniversalPipeline"
            "Queue" = "Transparent"
            "IgnoreProjector" = "True"
        }

        Pass
        {
            Name "AstrolabeSwirl"
            Tags { "LightMode" = "UniversalForward" }
            Blend SrcAlpha One
            ZWrite Off
            Cull Off

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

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

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4 _BaseColor;
                float _SwirlSpeed;
                float _RingRadiusMin;
                float _RingRadiusMax;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            float2 RotateUV(float2 centeredUV, float angle)
            {
                float s = sin(angle);
                float c = cos(angle);
                return float2(centeredUV.x * c - centeredUV.y * s, centeredUV.x * s + centeredUV.y * c);
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float2 centered = IN.uv - 0.5;
                float r = length(centered) * 2.0;

                float2 uvA = RotateUV(centered, _Time.y * _SwirlSpeed) + 0.5;
                half4 maskA = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, uvA);

                // Single gentle travelling light glint along the slim outer ring track
                float angle = atan2(centered.y, centered.x);
                float band = smoothstep(_RingRadiusMin, _RingRadiusMin + 0.04, r) * (1.0 - smoothstep(_RingRadiusMax - 0.04, _RingRadiusMax, r));
                float sweep = pow(saturate(sin(angle * 2.0 - _Time.y * 0.75) * 0.5 + 0.5), 10.0) * band * 0.28;

                half combinedAlpha = saturate(maskA.a * 0.72h + (half)sweep);
                half3 glowRGB = _BaseColor.rgb * combinedAlpha;

                return half4(glowRGB, combinedAlpha * _BaseColor.a);
            }
            ENDHLSL
        }
    }
}
