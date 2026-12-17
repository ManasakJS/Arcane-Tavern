using UnityEngine;

namespace ArcaneTavern.VFX
{
    // Shared by the live effect and the offline preview renderer.
    public static class LegendaryEntranceMotion
    {
        public const float Duration = 4f;
        static readonly float[] Keys = { .32f, .83f, 1.23f, 1.50f, 2.08f, 2.84f };
        static readonly int PoseA = Shader.PropertyToID("_PoseA");
        static readonly int PoseB = Shader.PropertyToID("_PoseB");
        static readonly int FlowRect = Shader.PropertyToID("_FlowRect");
        static readonly int Beat = Shader.PropertyToID("_Beat");

        const int AnchorCount = 20;
        static readonly int Bones = Shader.PropertyToID("_Bones");

        // Each entrance owns its material. Upload the 20 matched UV pairs only at pose boundaries.
        public sealed class Track
        {
            readonly Vector4[] pairs;
            readonly Vector4[] segment = new Vector4[AnchorCount];
            int current = -1;

            public Track(Vector4[] pairs) => this.pairs = pairs;

            public void Bind(Material material, int pose)
            {
                if (pose == current || pose >= 5) return;
                current = pose;
                if (pairs == null || pairs.Length != 5 * AnchorCount) return;
                System.Array.Copy(pairs, pose * AnchorCount, segment, 0, AnchorCount);
                material.SetVectorArray(Bones, segment);
                material.SetFloat("_HasAnchors", 1);
            }
        }

        public static void Apply(Material m, float t, Vector4[] frames, string motion,
            Texture flow, int row, int rows, Track track)
        {
            int i = 0;
            while (i < 5 && t >= Keys[i + 1]) ++i;
            int next = Mathf.Min(i + 1, 5);
            track?.Bind(m, i);
            bool mapped = flow && rows > 0 && row >= 0 && row < rows;
            // Use the whole interval. Carry momentum through the windup and brake at impact.
            float u = Mathf.InverseLerp(Keys[i], Keys[next], t);
            float v0 = i == 0 || i == 3 ? 0 : .72f;
            float v1 = next == 3 || next == 5 ? 0 : .72f;
            float mix = u*u*(3-2*u) + u*(1-u)*((1-u)*v0 - u*v1);
            m.SetVector(PoseA, frames[i]);
            m.SetVector(PoseB, frames[next]);
            if (mapped)
            {
                float w = .2f, h = 1f / rows;
                float x = .5f / flow.width, y = .5f / flow.height;
                m.SetVector(FlowRect, new Vector4(Mathf.Min(i, 4) * w + x,
                    1 - (row + 1) * h + y, w - 2 * x, h - 2 * y));
            }

            float windup = Mathf.SmoothStep(0, 1, (t - .65f) / .58f);
            float hit = Mathf.SmoothStep(0, 1, (t - 1.23f) / .27f);
            float settle = Mathf.Exp(-4f * Mathf.Max(0, t - 1.5f));
            float lift = .008f * Mathf.Sin(4 * t);
            float shift = 0;
            switch (motion)
            {
                case "dive": lift += .08f * (windup - hit) - .025f * hit * settle; break;
                case "strike": shift = -.04f * (windup - hit) + .06f * hit * settle; break;
                case "stomp": lift += .045f * (windup - hit) - .05f * hit * settle; break;
                case "cast": lift += .037f * windup * settle; shift = -.016f * windup + .032f * hit * settle; break;
            }
            m.SetVector(Beat, new Vector4(t, mix, shift, lift));
        }

        public static void Configure(Material m, Color color, string style, Texture flow)
        {
            m.SetColor("_Theme", color);
            m.SetVector("_Style", new Vector4(style == "strike" ? 1 : 0, style == "stomp" ? 1 : 0,
                style == "dive" ? 1 : 0, style == "cast" ? 1 : 0));
            m.SetTexture("_MotionTex", flow);
            m.SetFloat("_HasMotion", flow ? 1 : 0);
        }
    }
}
