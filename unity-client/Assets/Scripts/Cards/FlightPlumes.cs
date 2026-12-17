using UnityEngine;
using UnityEngine.Rendering;

namespace ArcaneTavern.Cards
{
    // Mesh lives in the board card's local XZ plane. No UI raycasts or colliders.
    internal sealed class FlightPlumes : MonoBehaviour
    {
        const int Segments = 36;
        const int Trails = 4, Feathers = 5;
        const int VertexCount = Trails * 2 * (Segments + 1) + Feathers * 4;
        const float Tau = Mathf.PI * 2;
        readonly Vector3[] vertices = new Vector3[VertexCount];
        readonly Color32[] colors = new Color32[VertexCount];
        Mesh mesh;
        Material mat;
        float spreadL, spreadR;
        float phase;
        bool dark;

        static readonly string[] infernal = { "dragon", "hellkite", "wyvern", "drake", "vampir", "undead", "zombie", "skeleton", "lich king", "มังกร", "แวมไพร์", "อันเดด", "ผีดิบ", "โครงกระดูก" };

        static bool Devil(EngineCardDefinition def, string id)
        {
            var key = (id + " " + def?.nameEn + " " + def?.name + " " + def?.tribe).ToLowerInvariant();
            foreach (string tag in infernal)
                if (key.Contains(tag)) return true;
            return false;
        }

        internal static FlightPlumes Attach(Transform root, EngineCardDefinition def, string id)
        {
            var go = new GameObject("Feathers and wind", typeof(MeshFilter), typeof(MeshRenderer));
            go.layer = root.gameObject.layer;
            go.transform.SetParent(root, false);
            var effect = go.AddComponent<FlightPlumes>();
            effect.dark = Devil(def, id);
            uint seed = unchecked((uint)go.GetEntityId().GetHashCode() * 2654435761u);
            effect.phase = (seed % 4096u) * (Tau / 4096f);
            var shader = Resources.Load<Shader>("FlightPlumes");
            var tex = Resources.Load<Texture2D>("FlightAngel");
            if (!shader || !shader.isSupported || !tex)
            {
                go.SetActive(false);
                return effect;
            }
            effect.mat = new Material(shader) { mainTexture = tex };
            var renderer = go.GetComponent<MeshRenderer>();
            renderer.sharedMaterial = effect.mat;
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            renderer.receiveShadows = false;
            effect.Init();
            return effect;
        }

        void Init()
        {
            mesh = new Mesh { name = "Feathers" };
            mesh.MarkDynamic();
            var uv = new Vector2[vertices.Length];
            var faces = new int[(Trails * Segments + Feathers) * 6];
            int f = 0, n = 0;
            for (int i = 0; i < Trails + Feathers; i++)
            {
                bool wind = i < Trails;
                int steps = wind ? Segments : 1;
                for (int j = 0; j <= steps; j++, n += 2)
                {
                    // Negative V denotes a wind ribbon. Only the bottom fifth of the atlas is a feather.
                    float u = j / (float)steps;
                    uv[n] = new Vector2(u, wind ? -2 : .002f);
                    uv[n + 1] = new Vector2(u, wind ? -1 : .198f);
                    if (j == steps) continue;
                    faces[f++] = n; faces[f++] = n + 1; faces[f++] = n + 2;
                    faces[f++] = n + 2; faces[f++] = n + 1; faces[f++] = n + 3;
                }
            }
            mesh.vertices = vertices;
            mesh.uv = uv;
            mesh.triangles = faces;
            mesh.bounds = new Bounds(Vector3.zero, new Vector3(2f, 1f, 2.2f));
            GetComponent<MeshFilter>().sharedMesh = mesh;
        }

        // A rounded rectangle keeps the currents clear of the portrait, even at the corners.
        Vector3 Orbit(float angle, float lane)
        {
            float x = Mathf.Cos(angle), z = Mathf.Sin(angle);
            float spread = x < 0 ? spreadL : spreadR;
            float scale = Mathf.Pow(Mathf.Pow(Mathf.Abs(x), 6) + Mathf.Pow(Mathf.Abs(z), 6), -1f / 6f);
            float ripple = .016f * Mathf.Sin(3 * angle + lane * 4);
            return new Vector3(x * scale * (.56f + spread * (.07f + .075f * lane + ripple)),
                .085f + .045f * Mathf.Sin(2 * angle + lane * 5),
                z * scale * (.69f + .075f * lane + ripple));
        }

        internal void Pose(bool left, bool right, bool tapped)
        {
            if (!mesh) return;
            if (!gameObject.activeSelf) gameObject.SetActive(true);
            float ease = 1 - Mathf.Exp(-10 * Time.deltaTime);
            spreadL = Mathf.Lerp(spreadL, left && !tapped ? 1 : 0, ease);
            spreadR = Mathf.Lerp(spreadR, right && !tapped ? 1 : 0, ease);
            Animate(phase + Time.time * (Tau / 4f), tapped ? .62f : 1f);
        }

        void Animate(float t, float opacity)
        {
            int n = 0;
            Color wind = dark ? new Color(.78f, .56f, 1f) : new Color(.42f, .88f, 1f);
            for (int i = 0; i < Trails; i++)
            {
                float head = t + i * Tau / Trails;
                for (int j = 0; j <= Segments; j++)
                {
                    float u = j / (float)Segments;
                    float angle = head - (1 - u) * (i % 2 == 0 ? 2.08f : 1.26f);
                    float lane = .5f + .48f * Mathf.Sin(angle * 2 - t + i * 2);
                    Vector3 point = Orbit(angle, lane);
                    float taper = Mathf.Sin(u * Mathf.PI);
                    var offset = new Vector3(point.x, 0, point.z).normalized * (.038f * taper);
                    vertices[n] = point - offset;
                    vertices[n + 1] = point + offset;
                    wind.a = opacity * taper * .8f;
                    colors[n] = colors[n + 1] = wind;
                    n += 2;
                }
            }

            for (int i = 0; i < Feathers; i++)
            {
                float angle = t + i * Tau / Feathers + .15f * Mathf.Sin(2 * t + i);
                float flutter = Mathf.Sin(3 * angle + i);
                var point = Orbit(angle, .5f + .45f * flutter);
                var tangent = (Orbit(angle + .035f, .5f) - Orbit(angle - .035f, .5f)).normalized;
                var along = Quaternion.AngleAxis(18 * flutter, Vector3.up) * tangent * (.102f + .018f * flutter);
                var across = Vector3.Cross(Vector3.up, along) * (.44f + .12f * Mathf.Cos(4 * angle));
                vertices[n] = point - along - across;
                vertices[n + 1] = point - along + across;
                vertices[n + 2] = point + along - across;
                vertices[n + 3] = point + along + across;
                Color feather = dark ? new Color(1f, .48f, 1f) : Color.white;
                feather.a = opacity * (.84f + .16f * flutter);
                for (int k = 0; k < 4; k++) colors[n++] = feather;
            }
            mesh.vertices = vertices;
            mesh.colors32 = colors;
        }
        void OnDestroy()
        {
            if (mesh) Destroy(mesh);
            if (mat) Destroy(mat);
        }
    }
}
