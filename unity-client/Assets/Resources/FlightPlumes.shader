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
       if (i.uv.y < 0)
       {
           float d = abs(i.uv.y + 1.5) * 2;
           float core = exp(-d*d*64);
           float glow = (1-d)*(1-d);
           half a = i.col.a * (.68 * core + .32 * glow);
           return half4((i.col.rgb + .55 * core) * a, a * .65);
       }
       half4 tex=tex2D(_MainTex,i.uv);
       float light=pow(saturate(.5+.5*cos(i.uv.x*5-_Time.y*3.141593)),6);
       half opacity=tex.a*i.col.a;
       half3 plume = lerp(tex.rgb, tex.bbb, .43) * i.col.rgb;
       return half4((plume * (.94 + light*.24) + .04)*opacity,opacity*.91);
   }
   ENDCG
  }
 }
}
