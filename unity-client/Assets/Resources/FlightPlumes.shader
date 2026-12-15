Shader "Arcane/FlightPlumes"
{
 Properties { _MainTex ("Plume", 2D) = "white" {} }
 SubShader
 {
  Tags { "Queue"="Transparent-5" "RenderType"="Transparent" }
  Pass
  {
   Cull Off ZWrite Off ZTest LEqual
   Blend One OneMinusSrcAlpha
   ColorMask RGB
   CGPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #include "UnityCG.cginc"
   struct Input { float4 p:POSITION; float2 uv:TEXCOORD0; float4 col:COLOR; };
   struct Output { float4 p:SV_POSITION; float2 uv:TEXCOORD0; float4 col:COLOR; };
   sampler2D _MainTex;
   Output vert(Input i)
   {
       Output o;
       o.p=UnityObjectToClipPos(i.p);o.uv=i.uv;o.col=i.col;
       return o;
   }
   half4 frag(Output i):SV_Target
   {
       half4 tex=tex2D(_MainTex,i.uv);
       float light=pow(saturate(.5+.5*cos(i.uv.x*5-_Time.y*2.8)),6);
       half opacity=tex.a*i.col.a;
       return half4((tex.rgb*i.col.rgb*(1.15+light*.55)+.09)*opacity,opacity*.91);
   }
   ENDCG
  }
 }
}
