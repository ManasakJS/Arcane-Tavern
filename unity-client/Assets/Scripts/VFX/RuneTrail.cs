using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace ArcaneTavern.VFX
{
    // A single dynamic mesh per visible link, reused as the pointer or board changes.
    internal sealed class RuneTrail : MonoBehaviour
    {
        internal enum Kind { Attack, Block, Choose }
        internal static readonly Color AttackRed = new Color32(255,49,54,255);
        internal static readonly Color WardBlue = new Color32(35,166,255,255);
        const float Tau = 2 * Mathf.PI;
        const int Steps = 56;
        readonly List<Vector3> points = new List<Vector3>(2048);
        readonly List<Color> colors = new List<Color>(2048);
        readonly List<Vector3> uv = new List<Vector3>(2048);
        readonly List<int> tris = new List<int>(3072);
        Mesh mesh;
        Material mat;
        bool cursor, locked;
        Vector3 a,b,right,up,normal;
        float rise,alpha,width,lockTime;
        Color tint;
        internal bool IsReady => mat != null;
        Kind kind;
        Camera eye;
        Matrix4x4 local;

        internal static RuneTrail Create(Transform parent, bool cursor)
        {
            var go = new GameObject(cursor ? "Arcane aim" : "Arcane link",typeof(MeshFilter),typeof(MeshRenderer));
            go.layer = parent.gameObject.layer;
            go.transform.SetParent(parent,false);
            var item = go.AddComponent<RuneTrail>();
            item.cursor = cursor;
            item.mesh = new Mesh {name = go.name};
            item.mesh.MarkDynamic();
            go.GetComponent<MeshFilter>().sharedMesh = item.mesh;
            var renderer = go.GetComponent<MeshRenderer>();
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            renderer.receiveShadows = false;
            renderer.sortingOrder = cursor ? 65 : 60;
            var shader = Resources.Load<Shader>("ArcaneThread");
            if (shader && shader.isSupported)
            {
                item.mat = new Material(shader);
                renderer.sharedMaterial = item.mat;
            }
            else Debug.LogError("ArcaneThread shader missing or unsupported",go);
            return item;
        }

        internal void Set(Vector3 start, Vector3 end, Kind mode, float height,
            bool valid, float opacity, float weight)
        {
            if (valid && (!gameObject.activeSelf || !locked || kind != mode || (end-b).sqrMagnitude > .10f))
                lockTime = Time.unscaledTime;
            a=start; b=end; tint=mode == Kind.Attack ? AttackRed : WardBlue; kind=mode; locked=valid;
            alpha=opacity; width=weight*(cursor ? 1 : .72f);
            rise=Mathf.Min(height,Vector3.Distance(a,b)*.55f);
            if (!gameObject.activeSelf) gameObject.SetActive(true);
        }

        Vector3 Point(float t) => Vector3.Lerp(a,b,t)+Vector3.up*(2*rise*t*(1-t));
        Vector3 Cross(float t)
        {
            var side=Vector3.Cross(normal,b-a+Vector3.up*(2*rise*(1-2*t)));
            return side.sqrMagnitude<.00001f ? right : side.normalized;
        }
        Vector3 Rad(float angle) => right*Mathf.Cos(angle)+up*Mathf.Sin(angle);
        void V(Vector3 p,Color c,float x,float y)
        {
            points.Add(local.MultiplyPoint3x4(p));
            colors.Add(c); uv.Add(new Vector3(x,y,Mathf.Abs(y)));
        }
        void Quad()
        {
            int i=points.Count-4;
            tris.Add(i); tris.Add(i+1); tris.Add(i+2);
            tris.Add(i); tris.Add(i+2); tris.Add(i+3);
        }
        void Line(Vector3 p,Vector3 q,float size,Color c,float power=1)
        {
            var dir=q-p;
            var h=Vector3.Cross(normal,dir).normalized*(size*width);
            var pad=dir.normalized*Mathf.Min(.004f,dir.magnitude*.14f);
            c.a=power*alpha;
            V(p-pad-h,c,-1,0); V(p-pad+h,c,1,0); V(q+pad+h,c,1,0); V(q+pad-h,c,-1,0);
            Quad();
        }
        void Star(Vector3 p,float size,Color c,float power)
        {
            var x=right*size*width;
            var y=up*size*width;
            c.a=alpha*power;
            V(p-x-y,c,-1,-1); V(p+x-y,c,1,-1); V(p+x+y,c,1,1); V(p-x+y,c,-1,1);
            Quad();
        }
        void Orbit(Vector3 p,float r,float angle,Color c,int gaps,float power)
        {
            for(int j=0;j<60;j++)
            {
                if (gaps>0 && j%(60/gaps)<2) continue;
                Line(p+Rad(angle+Tau*j/60)*r,p+Rad(angle+Tau*(j+1)/60)*r,.027f,c,power);
            }
        }
        void Shield(Vector3 p,Color c)
        {
            var x=right*.16f*width;
            var y=up*.19f*width;
            for(int j=-1;j<=1;j+=2)
            {
                var v=x*j;
                Line(p+y,p+v+y*.59f,.048f,c);
                Line(p+v+y*.59f,p+v*.84f-y*.35f,.048f,c);
                Line(p+v*.84f-y*.35f,p-y,.048f,c);
            }
            Star(p,.104f,Color.white,1);
        }
        void LateUpdate()
        {
            if (!eye || !eye.isActiveAndEnabled) eye=Camera.main;
            if (!eye) eye=GetComponentInParent<Camera>();
            if (!eye || !mat) return;
            right=eye.transform.right; up=eye.transform.up; normal=eye.transform.forward;
            local=transform.worldToLocalMatrix;
            points.Clear(); colors.Clear(); tris.Clear(); uv.Clear();
            float time=Time.unscaledTime;
            float lockPulse=locked ? Mathf.Clamp01(1-(time-lockTime)*4) : 0;
            var light=Color.Lerp(tint, Color.white,.52f);
            var accent=locked ? light : tint;
            float span=Vector3.ProjectOnPlane(b-a,normal).magnitude;
            float radius=(cursor ? locked ? .23f : .29f : .16f)+.009f*Mathf.Sin(time*5);
            float stop=1;
            // Trim in the camera plane, including the projected height of the arc.
            if (span>radius+.06f)
            {
                float lo=0, hi=1;
                for(int j=0;j<10;j++)
                {
                    float mid=(lo+hi)*.5f;
                    if(Vector3.ProjectOnPlane(Point(mid)-b,normal).sqrMagnitude>radius*radius) lo=mid;
                    else hi=mid;
                }
                stop=lo;
            }
            if (span>radius+.06f)
            {
                Vector3 prev=a, left=a, other=a;
                for (int j=1;j<=Steps;j++)
                {
                    float u=j/(float)Steps;
                    float t=u*stop;
                    Vector3 p=Point(t);
                    float wave=Mathf.Sin(u*Mathf.PI);
                    Vector3 delta=Cross(t)*(.09f*width*wave*Mathf.Sin(12*u-4*time)*Mathf.Min(1,span));
                    Line(left,p+delta,.021f,tint,.62f);
                    Line(other,p-delta,.017f,light,.52f);
                    float pulse=Mathf.Pow(.5f+.5f*Mathf.Cos(Tau*(u*3-time*1.6f)),5);
                    Line(prev,p,(.083f+.025f*pulse)*(.56f+.44f*wave),Color.Lerp(tint,light,pulse));
                    prev=p; left=p+delta; other=p-delta;
                }
                for(int j=0;j<15;j++)
                {
                    float t=Mathf.Repeat(time*(kind==Kind.Attack ? .82f : .56f)+j*.618034f,1);
                    float fade=Mathf.Sin(t*Mathf.PI);
                    float drift=j%5==0 ? 0 : .13f*Mathf.Sin(7*t+j*4)*fade;
                    Star(Point(t*stop)+Cross(t*stop)*drift,j%5==0 ? .11f : .042f,j%2==0?light:accent,fade);
                }
                Orbit(a,.105f*width,-time,tint,3,.85f);
                Star(a,.115f,light,1);
                if(kind==Kind.Block && !cursor) Shield(Point(.5f),light);
            }
            Orbit(b,radius,time,tint,0,.93f);
            Orbit(b,radius+.055f*width,-time*1.4f,locked?accent:tint,5,.9f);
            if(lockPulse>0) Orbit(b,radius+.24f*lockPulse,time,accent,0,1-lockPulse);
            if(kind==Kind.Attack)
            {
                Vector3 dir=Vector3.ProjectOnPlane(b-a,normal);
                dir=dir.sqrMagnitude<.0001f?up:dir.normalized;
                var cross=Vector3.Cross(normal,dir);
                for(int j=-1;j<=1;j+=2)
                {
                    var wing=b-dir*radius*.74f+cross*radius*.71f*j;
                    Line(wing,b+dir*radius*.78f,.064f,tint);
                    Line(wing,b-dir*radius*.32f,.036f,light);
                }
            }
            else if(kind==Kind.Block) Shield(b,locked ? accent : light);
            else
            {
                for(int j=0;j<4;j++)
                {
                    float angle=j*Tau*.25f+(locked ? 0 : time*.68f);
                    var p=b+Rad(angle)*radius;
                    Line(p+Rad(angle)*.10f,p-Rad(angle)*.07f,.035f,accent);
                    Star(p,.069f,accent,1);
                }
                Star(b,locked ? .135f : .067f,locked?accent:light,1);
            }
            mesh.Clear(); mesh.SetVertices(points); mesh.SetColors(colors);
            mesh.SetUVs(0,uv); mesh.SetTriangles(tris,0,true);
        }
        void OnDestroy()
        {
            if(mesh) Destroy(mesh);
            if(mat) Destroy(mat);
        }
    }
}
