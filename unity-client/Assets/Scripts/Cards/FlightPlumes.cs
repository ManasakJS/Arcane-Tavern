using UnityEngine;
using UnityEngine.Rendering;

namespace ArcaneTavern.Cards
{
    // Mesh lives in the board card's local XZ plane. No UI raycasts or colliders.
    internal sealed class FlightPlumes : MonoBehaviour
    {
        const int Segments = 24;
        const int Count = 2 * 4;
        const float Tau = Mathf.PI * 2;
        readonly Vector3[] vertices = new Vector3[Count * 2 * (Segments + 1)];
        readonly Color32[] colors = new Color32[Count * 2 * (Segments + 1)];
        Mesh mesh;
        Material mat;
        float spreadL, spreadR;
        float start, interval;
        bool dark;
        int index;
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
            var go = new GameObject("Flying plumage", typeof(MeshFilter), typeof(MeshRenderer));
            go.layer = root.gameObject.layer;
            go.transform.SetParent(root, false);
            var wing = go.AddComponent<FlightPlumes>();
            wing.dark = Devil(def, id);
            uint seed = unchecked((uint)go.GetEntityId().GetHashCode() * 2654435761u);
            wing.interval = 5.4f + (seed % 241u) * .01f;
            wing.start = Time.time + .35f + ((seed >> 10) % 270u) * .01f;
            var shader = Resources.Load<Shader>("FlightPlumes");
            var tex = Resources.Load<Texture2D>(wing.dark ? "FlightDevil" : "FlightAngel");
            if (!shader || !shader.isSupported || !tex)
            {
                go.SetActive(false);
                return wing;
            }
            wing.mat = new Material(shader) { mainTexture = tex };
            var renderer = go.GetComponent<MeshRenderer>();
            renderer.sharedMaterial = wing.mat;
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            renderer.receiveShadows = false;
            wing.Init();
            return wing;
        }

        void Init()
        {
            mesh = new Mesh { name = "Feathers" };
            mesh.MarkDynamic();
            var uv = new Vector2[vertices.Length];
            var faces = new int[Count * Segments * 6];
            int f = 0;
            for (int i=0; i<Count; i++)
            for (int j=0; j<=Segments; j++)
            {
                int n=(i*(Segments+1)+j)*2;
                uv[n]=new Vector2(j/(float)Segments,i%4==0 ? .2f : 0);
                uv[n+1]=new Vector2(j/(float)Segments,i%4==0 ? 1 : .2f);
                if (j==Segments) continue;
                faces[f++]=n; faces[f++]=n+1; faces[f++]=n+2;
                faces[f++]=n+2; faces[f++]=n+1; faces[f++]=n+3;
            }
            mesh.vertices=vertices;
            mesh.uv=uv;
            mesh.triangles=faces;
            mesh.bounds=new Bounds(Vector3.zero, new Vector3(2.8f,2f,3f));
            GetComponent<MeshFilter>().sharedMesh=mesh;
        }

        // A smooth upstroke and downstroke with zero velocity at both ends.
        static float Beat(float seconds)
        {
            if (seconds <= 0 || seconds >= 1.32f) return 0;
            float a = seconds * Tau / 1.32f;
            return Mathf.Sin(a) * (.5f - .5f * Mathf.Cos(a));
        }

        void Pair(float side, Vector3 a, Vector3 b, float alpha)
        {
            a.x *= side;
            b.x *= side;
            vertices[index]=a;
            vertices[index+1]=b;
            colors[index]=colors[index+1]=new Color(1,1,1,alpha);
            index+=2;
        }

        internal void Pose(bool left, bool right, bool tapped)
        {
            if (!mesh) return;
            if (!gameObject.activeSelf) gameObject.SetActive(true);
            float ease=1-Mathf.Exp(-10*Time.deltaTime);
            spreadL=Mathf.Lerp(spreadL,left && !tapped ? 1 : 0,ease);
            spreadR=Mathf.Lerp(spreadR,right && !tapped ? 1 : 0,ease);
            float t=Time.time-start;
            if (t>=0) t%=interval;
            index=0;
            for(int side=-1;side<=1;side+=2)
            {
                float spread=side<0 ? spreadL : spreadR;
                for(int j=0;j<=Segments;j++)
                {
                    float u=j/(float)Segments;
                    float beat=Beat(t-.16f*u);
                    float x=.455f+u*(.18f+spread*(.59f-.09f*beat));
                    float y=.046f+u*(.10f+.13f*beat);
                    float z=.10f+u*(.12f+.31f*beat+.13f*(1-spread));
                    float h=.59f-.09f*(1-spread);
                    Pair(side,new Vector3(x,y,z-h),new Vector3(x,y,z+h),1);
                }
                for(int p=0;p<3;p++)
                {
                    float q=Mathf.Clamp01((t-.55f-.22f*p)/1.65f);
                    float x=.55f+spread*(.1f+.13f*p+.08f*Mathf.Sin(q*Tau+p));
                    float z=.38f+.06f*p-q*.96f;
                    float angle=-1f+1.1f*Mathf.Sin(q*5+p);
                    var along=new Vector3(Mathf.Cos(angle),0,Mathf.Sin(angle))*(dark ? .065f : .105f);
                    var cross=new Vector3(-along.z,0,along.x)*.50f;
                    for(int j=0;j<=Segments;j++)
                    {
                        var point=new Vector3(x,.2f,z)+along*(2f*j/Segments-1);
                        Pair(side,point-cross,point+cross,spread*Mathf.Sin(q*Mathf.PI));
                    }
                }
            }
            mesh.vertices=vertices;
            mesh.colors32=colors;
        }

        void OnDestroy()
        {
            if (mesh) Destroy(mesh);
            if (mat) Destroy(mat);
        }
    }
}
