using UnityEngine;
using System.Collections.Generic;

namespace ArcaneTavern.VFX
{
    // One transient mesh per event. No camera changes, colliders or gameplay timers.
    public sealed class ArcaneSigil : MonoBehaviour
    {
        public enum Phase { Cast, Summon, Depart }
        private const float Tau = Mathf.PI * 2;
        private readonly List<Vector3> verts = new List<Vector3>(3072);
        private readonly List<Color> colors = new List<Color>(3072);
        private readonly List<Vector2> uv = new List<Vector2>(3072);
        private readonly List<int> indices = new List<int>(4608);
        private Mesh mesh;
        private Material material;
        private Phase phase;
        private Color mana;
        private bool legendary;
        private float age, duration;
        private static readonly Color Gold = new Color(1,.75f,.32f);

        internal static void Emit(Transform owner, Vector3 pos, Color tint, Phase phase, bool legendary = false)
        {
#if ARCANE_EFFEKSEER
            if (TryNative(pos, tint, phase, legendary)) return;
#endif
            var shader = Resources.Load<Shader>("ArcaneSigil");
            if (!shader || !shader.isSupported) return;
            var go = new GameObject("Sigil " + phase, typeof(MeshFilter), typeof(MeshRenderer));
            go.transform.SetParent(owner, false);
            go.transform.position = pos + Vector3.up * .065f;
            var fx = go.AddComponent<ArcaneSigil>();
            fx.phase = phase;
            fx.mana = Color.Lerp(tint, Color.white, .12f);
            fx.legendary = legendary;
            fx.duration = phase == Phase.Depart ? 1.02f : phase == Phase.Cast ? .60f : legendary ? 1.05f : .82f;
            fx.mesh = new Mesh {name = "Sigil ribbons"};
            fx.mesh.MarkDynamic();
            go.GetComponent<MeshFilter>().sharedMesh = fx.mesh;
            fx.material = new Material(shader);
            var renderer = go.GetComponent<MeshRenderer>();
            renderer.sharedMaterial = fx.material;
            renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            renderer.receiveShadows = false;
            fx.Draw(0);
        }

#if ARCANE_EFFEKSEER
        private static bool TryNative(Vector3 pos, Color tint, Phase phase, bool legendary)
        {
            if (!Effekseer.EffekseerSystem.IsValid) return false;
            string leaf = phase == Phase.Cast ? "Cast" : phase == Phase.Depart ? "Depart"
                : legendary ? "Crown" : "Summon";
            var asset = Resources.Load<Effekseer.EffekseerEffectAsset>("SevenSigils/" + leaf);
            if (!asset) return false;
            asset.LoadEffect();
            var handle = Effekseer.EffekseerSystem.PlayEffect(asset, pos + Vector3.up * .44f);
            if (!handle.exists) return false;
            // Keep the Crown's gold. Wash ordinary magic with its mana accent instead.
            if (!legendary)
                handle.SetAllColor(Color.Lerp(Color.white, tint, .36f));
            return true;
        }
#endif

        private void Update()
        {
            age += Time.deltaTime;
            if (age >= duration) { Destroy(gameObject); return; }
            Draw(age / duration);
        }

        private static Vector3 Polar(float a, float r) => new Vector3(Mathf.Cos(a)*r, 0, Mathf.Sin(a)*r);

        private void Stroke(Vector3 a, Vector3 b, Vector3 side, Color c, float opacity, bool tip = false)
        {
            if (opacity < .002f) return;
            int k = verts.Count;
            c.a = Mathf.Clamp01(opacity);
            verts.Add(a-side); verts.Add(a+side);
            verts.Add(b+side); verts.Add(b-side);
            float end = tip ? 1f : 0f;
            uv.Add(new Vector2(-1,-end)); uv.Add(new Vector2(1,-end));
            uv.Add(new Vector2(1,end)); uv.Add(new Vector2(-1,end));
            for (int n=0;n<4;n++) colors.Add(c);
            indices.Add(k); indices.Add(k+1); indices.Add(k+2);
            indices.Add(k); indices.Add(k+2); indices.Add(k+3);
        }

        private void Ring(float radius, float width, float rot, float alpha, Color c, int gaps = 0)
        {
            const int count = 96;
            for (int i=0; i<count; ++i)
            {
                if (gaps > 0 && i % (count/gaps) < 2) continue;
                float a = rot + Tau*i/count;
                Stroke(Polar(a-.002f,radius), Polar(a+Tau/count+.002f,radius),
                    Polar(a+Tau/(2*count),width),c,alpha);
            }
        }

        private void Draw(float t)
        {
            verts.Clear(); colors.Clear(); uv.Clear(); indices.Clear();
            bool death = phase == Phase.Depart, cast = phase == Phase.Cast;
            float pulse = Mathf.Sin(Mathf.PI * Mathf.Pow(t,.72f));
            float turn = (death ? -1 : 1) * age * 1.8f;
            float release = Mathf.SmoothStep(0,1,(age-.13f)/.15f);
            float radius = death ? Mathf.Lerp(.92f,.06f,Mathf.SmoothStep(0,1,t*1.7f))
                : cast ? .88f-.55f*t : (.58f+.32f*release+.11f*t)*(legendary ? 1.15f : 1);
            Color hue = death ? Color.Lerp(mana,new Color(.60f,.42f,1),t) : mana;
            Ring(radius,.065f,turn,pulse*.42f,hue);
            Ring(radius,.012f,turn,pulse,hue);
            Ring(radius*.89f,.012f,-turn,pulse*.87f,Gold,8);
            if (legendary) Ring(radius+.13f,.016f,turn*.45f,pulse,Gold,12);
            for(int i=0;i<24;i++)
            {
                float a = turn + Tau*i/24;
                Stroke(Polar(a,radius),Polar(a,radius+(i%3==0?.115f:.042f)),
                    Polar(a+Mathf.PI/2,.014f),Gold,pulse);
                if (i%3!=0) continue;
                Vector3 pt=Polar(a,radius+.12f);
                Stroke(pt-Polar(a,.09f),pt+Polar(a,.09f),Polar(a+Mathf.PI/2,.034f),Gold,pulse,true);
            }
            int count = legendary ? 44 : 28;
            for (int i=0;i<count;i++)
            {
                float seed = Mathf.Repeat(i*.618034f,.999f);
                float u = Mathf.Clamp01((t-.18f*seed)/(.72f+.10f*seed));
                float a = i*2.4f + u*(death ? 2.7f : cast ? -3.1f : .85f);
                float r = death ? (.22f+.76f*seed)*Mathf.Sin(u*2.73f+.37f)
                    : cast ? (1-u)*(.72f+.55f*seed) : .62f+(.28f+.45f*seed)*u;
                float height = death ? u*u*(1.2f+seed*1.3f) : cast ? .62f*(1-u) : u*(.4f+seed*.93f);
                Vector3 p = Polar(a,r)+Vector3.up*height;
                float light = Mathf.Sin(u*Mathf.PI);
                float size = (.025f+seed*.04f)*light;
                var color = i%4==0 ? Gold : Color.Lerp(hue,Color.white,.36f);
                Vector3 axis = death ? Vector3.up*1.8f+Polar(a+1.57f,.45f) : Vector3.up+Vector3.forward*.6f;
                Stroke(p-axis*size,p+axis*size,Vector3.right*size*.56f,color,light,true);
                Stroke(p-Vector3.right*size,p+Vector3.right*size,axis*size*.24f,color,light,true);
                if (i%3==0)
                    Stroke(p-axis*size*4,p+axis*size*4,Vector3.right*size*2,hue,light*.22f,true);
            }
            mesh.Clear();
            mesh.SetVertices(verts); mesh.SetColors(colors); mesh.SetUVs(0,uv);
            mesh.SetTriangles(indices,0,true);
        }

        private void OnDestroy()
        {
            if (mesh) Destroy(mesh);
            if (material) Destroy(material);
        }
    }
}
