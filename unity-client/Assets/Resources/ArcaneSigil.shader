Shader "Arcane/Sigil"
{
 SubShader
 {
  Tags { "Queue"="Transparent+10" "RenderType"="Transparent" }
  Pass
  {
   Cull Off ZWrite Off ZTest LEqual
   Blend SrcAlpha One
   ColorMask RGB
   CGPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #include "UnityCG.cginc"
   struct Input { float4 p:POSITION; float2 uv:TEXCOORD0; float4 color:COLOR; };
   struct Output { float4 p:SV_POSITION; float2 uv:TEXCOORD0; float4 color:COLOR; };
   Output vert(Input v) {
       Output o;
       o.p=UnityObjectToClipPos(v.p);
       o.uv=v.uv;
       o.color=v.color;
       return o;
   }
   half4 frag(Output i):SV_Target {
       float d = saturate(1-abs(i.uv.x)-abs(i.uv.y));
       return half4(i.color.rgb + .38*pow(d,6), i.color.a*d*d);
   }
   ENDCG
  }
 }
}
