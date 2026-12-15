Shader "ArcaneTavern/LobbyMistScroll"
{
    Properties
    {
        [MainTexture] _BaseMap ("Cloud Mist Texture", 2D) = "white" {}
        [MainColor] _BaseColor ("Mist Tint", Color) = (0.95, 0.94, 0.98, 0.30)
        _ScrollSpeed ("Horizontal Scroll Speed", Float) = 0.025
        _FadeEdges ("Edge Softness", Range(0.05, 0.48)) = 0.25
    }

    SubShader
    {
        Tags
        {
            "Queue" = "Transparent"
            "RenderType" = "Transparent"
            "RenderPipeline" = "UniversalPipeline"
        }
        Blend SrcAlpha OneMinusSrcAlpha
        Cull Off
        ZWrite Off

        Pass
        {
            Name "LobbyMistScroll"

            HLSLPROGRAM
            #pragma vertex MistVert
            #pragma fragment MistFrag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4 _BaseColor;
                float _ScrollSpeed;
                float _FadeEdges;
            CBUFFER_END

            struct Attributes
            {
                float4 positionOS : POSITION;
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 rawUv      : TEXCOORD0;
                float2 scrollUv   : TEXCOORD1;
            };

            Varyings MistVert(Attributes input)
            {
                Varyings output;
                output.positionCS = TransformObjectToHClip(input.positionOS.xyz);
                output.rawUv = input.uv;
                float2 stUv = input.uv * _BaseMap_ST.xy + _BaseMap_ST.zw;
                stUv.x += _Time.y * _ScrollSpeed;
                output.scrollUv = stUv;
                return output;
            }

            half4 MistFrag(Varyings input) : SV_Target
            {
                half texSample = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, input.scrollUv).a;
                half texRGB = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, input.scrollUv).r;
                half density = max(texSample, texRGB) * texSample;

                float edgeX = smoothstep(0.0, _FadeEdges, input.rawUv.x) * smoothstep(1.0, 1.0 - _FadeEdges, input.rawUv.x);
                float edgeY = smoothstep(0.0, _FadeEdges * 1.15, input.rawUv.y) * smoothstep(1.0, 1.0 - _FadeEdges * 1.15, input.rawUv.y);
                half alpha = _BaseColor.a * density * (half)(edgeX * edgeY);
                return half4(_BaseColor.rgb, alpha);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
