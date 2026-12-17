using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class CathedralGlassSignature : MonoBehaviour
    {
        public const string CardId="dec11-white-044";
        public const float Duration=4f;
        public readonly struct Hit
        {
            public readonly Vector3 Position;
            public readonly int Hp,Armor;
            public Hit(Vector3 position,int hp,int armor){Position=position;Hp=hp;Armor=armor;}
        }
        public sealed class Release
        {
            public GameEventDto Trigger;
            public Vector3 Origin;
            public readonly List<Hit> Hits=new();
        }
        public static List<Release> Collect(IReadOnlyList<GameEventDto> events,
            Func<GameEventDto,Vector3?> findDome,Func<GameEventDto,Vector3?> findTarget)
        {
            var result=new List<Release>();
            var byId=new Dictionary<string,Release>();
            var seen=new HashSet<string>();
            foreach(var e in events)
            {
                if(e==null || (!string.IsNullOrEmpty(e.id)&&!seen.Add(e.id)))continue;
                if(e.type=="FINAL_TRIGGER_FIRED" && e.cardId==CardId && !string.IsNullOrEmpty(e.sourceInstanceId) &&
                    (e.playerId=="player"||e.playerId=="ai") && !byId.ContainsKey(e.sourceInstanceId))
                {
                    var at=findDome(e);
                    if(!at.HasValue)continue;
                    var run=new Release{Trigger=e,Origin=at.Value};
                    byId.Add(e.sourceInstanceId,run);result.Add(run);
                }
                else if(e.type=="DAMAGE_DEALT" && e.sourceCardId==CardId && !string.IsNullOrEmpty(e.sourceInstanceId) &&
                    byId.TryGetValue(e.sourceInstanceId,out var run) && e.sourcePlayerId==run.Trigger.playerId &&
                    (e.target?.kind=="MINION" || (e.target?.kind=="HERO" && e.target.playerId==(e.sourcePlayerId=="player"?"ai":"player"))))
                {
                    var at=findTarget(e);
                    if(at.HasValue)run.Hits.Add(new Hit(at.Value,Max(0,e.amount),Max(0,e.armorAbsorbed)));
                }
            }
            return result;
        }

        static readonly Color Gold=new(1,.69f,.30f),Ivory=new(1,.90f,.65f),Gem=new(.68f,.26f,1),
            Glass=new(.51f,.21f,.88f), Pearl=new(.72f,.88f,1), Mint=new(.36f,1,.80f);
        static readonly Vector3 Up=Vector3.up;
        static readonly int Tint=Shader.PropertyToID("_Tint"),Mode=Shader.PropertyToID("_Fx"),
            Fade=Shader.PropertyToID("_Fade"),Clock=Shader.PropertyToID("_Clock");
        sealed class Part
        {
            public Transform T;
            public MeshRenderer R;
            public Color C;
            public int M;
        }
        sealed class Window
        {
            public Transform Pivot;
            public Vector3 Side;
            public Part Pane,Tracery;
        }
        sealed class Bolt
        {
            public Part Trail,Core,Impact,Mark;
            public Hit Hit;
            public float Fire,Arrival;
            public readonly Vector3[] Path=new Vector3[13];
            public readonly Vector3[] V=new Vector3[65];
        }
        readonly List<Window> panes=new();
        readonly List<Part> frame=new();
        readonly List<Part> sparks=new();
        readonly List<Bolt> bolts=new();
        readonly List<Mesh> meshes=new();
        readonly List<Part> charge=new();
        Material material;
        MaterialPropertyBlock block;
        Transform structure;
        Part sun,heart,floor,halo,airGlow;
        bool isCharge;
        float born, facing;

        public static CathedralGlassSignature Play(Transform parent,Release release)
        {
            if(release==null)return null;
            var fx=Create(parent,release.Origin);
            if(!fx)return null;
            fx.Construct(release);
            fx.Sample(0);
            return fx;
        }
        public static void Charge(Transform parent,Vector3 origin,int gained)
        {
            if(gained<=0)return;
            var fx=Create(parent,origin);
            if(!fx)return;
            fx.isCharge=true;
            for(int i=0;i<Clamp(gained,4,12);i++)fx.charge.Add(fx.Make(fx.transform,"Stored healing",Crystal(6),Mint,2));
            fx.halo=fx.Make(fx.transform,"Reservoir gain",Ring(.42f,.025f,64),Mint,2);
            fx.Sample(0);
        }
        static CathedralGlassSignature Create(Transform parent,Vector3 origin)
        {
            var shader=Resources.Load<Shader>("CathedralGlass");
            if(!shader||!shader.isSupported)return null;
            var go=new GameObject("Glass Dome of the Cathedral");
            go.transform.SetParent(parent,false);go.transform.position=origin;
            var fx=go.AddComponent<CathedralGlassSignature>();
            fx.born=Time.unscaledTime;
            fx.block=new MaterialPropertyBlock();
            fx.material=new Material(shader);
            var sheet=Resources.Load<Texture2D>("SpellFx/restore");
            if(sheet)fx.material.SetTexture("_Sheet",sheet);
            return fx;
        }
        void Update()
        {
            float time=Time.unscaledTime-born;
            if(time>=(isCharge ? .82f : Duration)){Destroy(gameObject);return;}
            Sample(time);
        }
        void OnDestroy()
        {
            if(material){if(Application.isPlaying)Destroy(material);else DestroyImmediate(material);}
            foreach(var mesh in meshes)if(mesh){if(Application.isPlaying)Destroy(mesh);else DestroyImmediate(mesh);}
        }
        Part Make(Transform root,string name,Mesh mesh,Color c,int mode)
        {
            if(!meshes.Contains(mesh))meshes.Add(mesh);
            var go=new GameObject(name);
            go.transform.SetParent(root,false);
            go.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=go.AddComponent<MeshRenderer>();r.sharedMaterial=material;
            r.shadowCastingMode=ShadowCastingMode.Off;r.receiveShadows=false;
            return new Part{T=go.transform,R=r,C=c,M=mode};
        }
        static Mesh MeshOf(List<Vector3> v,List<int> ix,List<Vector2> uv=null)
        {
            var m=new Mesh();m.SetVertices(v);m.SetTriangles(ix,0);
            if(uv!=null)m.SetUVs(0,uv);
            m.RecalculateNormals();m.RecalculateBounds();return m;
        }
        static void Quad(List<int> ix,int a,int b,int c,int d)
        {ix.Add(a);ix.Add(b);ix.Add(c);ix.Add(a);ix.Add(c);ix.Add(d);}
        static void Tube(List<Vector3> v,List<int> ix,IReadOnlyList<Vector3> p,float w,int sides=6)
        {
            int k=v.Count;
            for(int i=0;i<p.Count;i++)
            {
                var tangent=(p[Min(i+1,p.Count-1)]-p[Max(i-1,0)]).normalized;
                var a=Vector3.Cross(tangent,Abs(tangent.y)>.86f?Vector3.forward:Up).normalized;
                var b=Vector3.Cross(tangent,a);
                for(int j=0;j<sides;j++)v.Add(p[i]+w*(a*Cos(j*2*PI/sides)+b*Sin(j*2*PI/sides)));
                if(i==0)continue;
                for(int j=0;j<sides;j++)Quad(ix,k+(i-1)*sides+j,k+(i-1)*sides+(j+1)%sides,k+i*sides+(j+1)%sides,k+i*sides+j);
            }
        }
        static Mesh Ring(float r,float width,int n)
        {
            var v=new List<Vector3>();var ix=new List<int>();
            var path=new Vector3[n+1];
            for(int i=0;i<=n;i++){float a=i*2*PI/n;path[i]=new Vector3(Cos(a)*r,0,Sin(a)*r);}
            Tube(v,ix,path,width);return MeshOf(v,ix);
        }
        static Mesh Crystal(int n)
        {
            var v=new List<Vector3>();var ix=new List<int>();
            for(int j=0;j<n;j++){
                float a=j*2*PI/n,b=(j+1)*2*PI/n;int k=v.Count;
                var l=new Vector3(Cos(a)*.46f,0,Sin(a)*.46f);var r=new Vector3(Cos(b)*.46f,0,Sin(b)*.46f);
                v.Add(Up);v.Add(r);v.Add(l);v.Add(-Up);v.Add(l);v.Add(r);
                for(int h=0;h<6;h++)ix.Add(k+h);
            }
            return MeshOf(v,ix);
        }
        static Mesh Heart()
        {
            var v=new List<Vector3>();var ix=new List<int>();
            const int n=64;
            for(int side=-1;side<=1;side+=2)
            {
                int k=v.Count;v.Add(new Vector3(0,.04f,side*.25f));
                for(int j=0;j<=n;j++){
                    float a=j*2*PI/n,x=Sin(a);
                    v.Add(new Vector3(x*x*x,(13*Cos(a)-5*Cos(2*a)-2*Cos(3*a)-Cos(4*a))/16,0));}
                for(int j=0;j<n;j++){ix.Add(k);ix.Add(k+j+(side>0?2:1));ix.Add(k+j+(side>0?1:2));}
            }
            return MeshOf(v,ix);
        }
        static Mesh WindowGlass(float a,float b)
        {
            var v=new List<Vector3>();var ix=new List<int>();var uv=new List<Vector2>();
            const int u=9,h=21;
            for(int y=0;y<=h;y++)for(int x=0;x<=u;x++)
            {
                float s=x/(float)u,t=y/(float)h,q=Lerp(a,b,s);
                float radius=t<.56f ? .67f :.67f*Cos((t-.56f)/.44f*1.52f);
                v.Add(new Vector3(radius*Cos(q),.34f+1.36f*t,radius*Sin(q)));uv.Add(new Vector2(s,t));
                if(y>0&&x>0){int k=v.Count-1;Quad(ix,k-u-2,k-u-1,k,k-1);}
            }
            return MeshOf(v,ix,uv);
        }
        static Mesh WindowMetal(float a,float b)
        {
            var v=new List<Vector3>();var ix=new List<int>();var rib=new Vector3[29];var arch=new Vector3[29];
            for(int i=0;i<rib.Length;i++){
                float t=i/28f,r=t<.56f ? .676f :.676f*Cos((t-.56f)/.44f*1.52f);
                rib[i]=new Vector3(r*Cos(a),.26f+1.48f*t,r*Sin(a));
                float q=Lerp(a,b,t),peak=1-Pow(Abs(t*2-1),.66f);
                arch[i]=new Vector3(.691f*Cos(q),.60f+.61f*peak,.691f*Sin(q));
            }
            Tube(v,ix,rib,.021f,8);Tube(v,ix,arch,.013f,7);
            for(int k=0;k<4;k++){
                var l=new Vector3[15];float angle=(a+b)*.5f;
                var rad=new Vector3(Cos(angle),0,Sin(angle));var tangent=new Vector3(-Sin(angle),0,Cos(angle));
                for(int i=0;i<l.Length;i++){
                    float q=i*2*PI/14;float d=.049f*Cos(q+k*PI*.5f);
                    l[i]=rad*.697f+tangent*(.050f*Cos(q)+d*Cos(k*PI*.5f))+
                        Up*(.97f+.050f*Sin(q)+.048f*Sin(k*PI*.5f));
                }
                Tube(v,ix,l,.008f);}
            return MeshOf(v,ix);
        }
        static Mesh Pedestal()
        {
            var v=new List<Vector3>();var ix=new List<int>();
            float[] rr={.78f,.78f,.695f,.70f,.83f,.83f,.72f};
            float[] yy={0,.07f,.13f,.25f,.28f,.33f,.36f};
            const int n=72;
            for(int h=0;h<rr.Length;h++)for(int j=0;j<n;j++){
                float a=j*2*PI/n,r=rr[h]*(1+.035f*Cos(8*a));v.Add(new Vector3(r*Cos(a),yy[h],r*Sin(a)));
                if(h>0)Quad(ix,(h-1)*n+j,(h-1)*n+(j+1)%n,h*n+(j+1)%n,h*n+j);
            }
            return MeshOf(v,ix);
        }
        static Mesh Sun()
        {
            var v=new List<Vector3>();var ix=new List<int>();var a=new Vector3[65];
            for(int i=0;i<a.Length;i++){float d=i*2*PI/64;a[i]=new Vector3(Cos(d)*.16f,Sin(d)*.16f,0);}
            Tube(v,ix,a,.022f,8);
            for(int i=0;i<16;i++){
                float q=i*2*PI/16;var b=new Vector3[8];
                for(int j=0;j<8;j++){float t=j/7f,a1=q+Sin(t*PI)*.15f;float r=Lerp(.17f,i%2==0 ? .34f : .26f,t);
                    b[j]=new Vector3(Cos(a1)*r,Sin(a1)*r,0);}
                Tube(v,ix,b,.009f);
            }
            return MeshOf(v,ix);
        }
        static Mesh Disc()
        {
            var v=new List<Vector3>{new(-.5f,-.5f,0),new(.5f,-.5f,0),new(.5f,.5f,0),new(-.5f,.5f,0)};
            return MeshOf(v,new List<int>{0,1,2,0,2,3},new List<Vector2>{Vector2.zero,Vector2.right,Vector2.one,Vector2.up});
        }
        void Construct(Release release)
        {
            var root=new GameObject("Rising cathedral reliquary");
            structure=root.transform;structure.SetParent(transform,false);
            frame.Add(Make(structure,"Obsidian and bronze plinth",Pedestal(),new Color(.40f,.29f,.25f),1));
            for(int j=0;j<4;j++){
                var band=Make(structure,"Gilded stepped moulding",Ring(new[]{.779f,.716f,.827f,.719f}[j],.019f,100),Gold,1);
                band.T.localPosition=Up*new[]{.065f,.125f,.315f,.351f}[j];frame.Add(band);
            }
            for(int k=0;k<8;k++)
            {
                float a=k*PI/4,b=(k+1)*PI/4;var w=new Window();
                w.Pivot=new GameObject("Stained glass petal "+k).transform;w.Pivot.SetParent(structure,false);
                w.Side=new Vector3(Cos((a+b)*.5f),0,Sin((a+b)*.5f));
                w.Pane=Make(w.Pivot,"Curved amethyst pane",WindowGlass(a,b),Glass,0);
                w.Tracery=Make(w.Pivot,"Gothic ogee and quatrefoil",WindowMetal(a,b),Gold,1);
                panes.Add(w);
            }
            sun=Make(structure,"Gilded sun finial",Sun(),Gold,1);
            heart=Make(structure,"Heart of stored healing",Heart(),Ivory,2);
            floor=Make(transform,"Consecration line",Ring(.92f,.013f,104),Gem,2);
            halo=Make(structure,"Solar inner orbit",Ring(.52f,.014f,82),Gold,2);
            var disc=Disc();
            airGlow=Make(structure,"Soft heart glow",disc,Gold,3);
            var shard=Crystal(5);
            for(int i=0;i<56;i++)sparks.Add(Make(structure,"Suspended glass and gold",shard,i%3==0?Gold:i%3==1?Gem:Pearl,2));
            facing=release.Trigger?.playerId=="ai"?-1:1;
            int count=release.Hits.Count;
            for(int j=0;j<count;j++)
            {
                var b=new Bolt{Hit=release.Hits[j],Fire=1.55f+1.24f*j/Max(1,count-1)};
                b.Arrival=b.Fire+.36f;
                var m=new Mesh();m.MarkDynamic();m.vertices=b.V;
                var indices=new List<int>();
                for(int ring=1;ring<13;ring++)for(int k=0;k<5;k++)Quad(indices,(ring-1)*5+k,(ring-1)*5+(k+1)%5,ring*5+(k+1)%5,ring*5+k);
                m.triangles=indices.ToArray();m.RecalculateNormals();
                b.Trail=Make(transform,"Ordered beam "+j,m,Ivory,2);
                b.Core=Make(transform,"Flying heart shard",shard,Gold,2);
                Color impact=b.Hit.Hp>0?Ivory:b.Hit.Armor>0?Pearl:Gem;
                b.Impact=Make(transform,"Impact star",disc,impact,3);
                b.Mark=Make(transform,"Impact seal",Ring(.35f,.015f,40),impact,2);
                bolts.Add(b);
            }
        }
        void Show(Part p,float opacity,float t)
        {
            p.R.enabled=opacity>.003f;
            if(!p.R.enabled)return;
            block.Clear();block.SetColor(Tint,p.C);block.SetFloat(Mode,p.M);block.SetFloat(Fade,Clamp01(opacity));block.SetFloat(Clock,t);
            p.R.SetPropertyBlock(block);
        }
        static float E(float a,float b,float t){float x=Clamp01((t-a)/(b-a));return x*x*(3-2*x);}
        static Quaternion Billboard()
        {
            var c=Camera.main;
            return c?c.transform.rotation:Quaternion.Euler(54,0,0);
        }
        public void Sample(float t)
        {
            var bill=Billboard();
            if(isCharge)
            {
                float p=E(0,.76f,t),chargeLight=E(0,.1f,t)*(1-E(.50f,.80f,t));
                for(int i=0;i<charge.Count;i++){
                    float a=i*2.399963f+t*4,r=Lerp(.84f,.03f,p);
                    var q=charge[i];
                    q.T.localPosition=new Vector3(Cos(a)*r,.10f+1.20f*p,Sin(a)*r);
                    q.T.localRotation=Quaternion.Euler(25+t*280,a*Rad2Deg,40);
                    q.T.localScale=Vector3.one*(.062f-.035f*p);
                    Show(q,chargeLight,t);}
                halo.T.localPosition=Up*.12f;halo.T.localScale=Vector3.one*Lerp(1.5f,.1f,p);
                Show(halo,chargeLight,t);return;
            }
            float rise=E(.02f,.72f,t),fracture=E(1.34f,1.74f,t),fall=E(2.89f,3.96f,t);
            float vis=E(0,.18f,t)*(1-fall);
            float press=E(.84f,1.37f,t),recoil=Exp(-Max(0,t-1.53f)*8)*Sin(Max(0,t-1.53f)*23);
            structure.localPosition=Up*(.12f+.21f*rise+.07f*recoil-.22f*fall);
            structure.localScale=new Vector3(.38f+.62f*rise, .32f+.68f*rise-.07f*press+.10f*fracture, .38f+.62f*rise)*Lerp(1,.80f,fall);
            structure.localRotation=Quaternion.Euler(0,facing*(29-15*rise+9*press+3*recoil),0);
            foreach(var q in frame)Show(q,vis,t);
            for(int j=0;j<panes.Count;j++){
                var w=panes[j];float unfold=E(1.31f+j*.030f,1.77f+j*.032f,t);
                w.Pivot.localPosition=w.Side*(unfold*.52f+fall*.27f)+Up*(.09f*unfold-.33f*fall);
                w.Pivot.localRotation=Quaternion.AngleAxis((19+9*Sin(j*4))*unfold+15*fall,Vector3.Cross(w.Side,Up));
                Show(w.Pane,vis*(1-.44f*unfold),t);Show(w.Tracery,vis,t);}
            sun.T.localPosition=Up*(1.89f+.26f*fracture+.18f*fall);
            sun.T.rotation=bill*Quaternion.Euler(0,0,40*rise-93*fracture-t*28);
            Show(sun,vis,t);
            heart.T.localPosition=Up*(1.01f+.11f*press+.24f*fracture);
            heart.T.rotation=bill*Quaternion.Euler(0,25*Sin(t*3),7*Sin(t*2.2f));
            float s=(.22f+.08f*press+.025f*Sin(t*13))*(1-.59f*E(1.63f,3.18f,t));
            heart.T.localScale=Vector3.one*s;
            Show(heart,vis*(bolts.Count==0 ? .35f :1-E(3.06f,3.43f,t)),t);
            airGlow.T.localPosition=heart.T.localPosition;
            airGlow.T.rotation=bill;airGlow.T.localScale=Vector3.one*(.82f+press*.46f);
            Show(airGlow,vis*(bolts.Count>0?(.41f+.22f*press)*(1-E(1.65f,3.15f,t)):.12f),t);
            halo.T.localPosition=heart.T.localPosition;
            halo.T.localRotation=Quaternion.Euler(24+36*Sin(t*2.1f),t*89,26+27*Cos(t*2.3f));
            halo.T.localScale=Vector3.one*(.64f+.36f*press+.25f*fracture);
            Show(halo,vis*(1-E(2.55f,3.24f,t)),t);
            floor.T.localPosition=Up*.06f;floor.T.localScale=Vector3.one*(.54f+.66f*rise+.22f*fracture);
            Show(floor,.68f*vis,t);
            for(int j=0;j<sparks.Count;j++){
                float a=j*2.399963f+facing*t*(.8f+((j*13)%7)*.20f),seed=((j*37)%101)/100f;
                float r=.13f+.44f*seed+fracture*(.31f+.94f*seed)+fall*.30f;
                float y=.24f+seed*1.44f+.16f*Sin(t*4+j)+fracture*.64f-fall*.78f;
                var q=sparks[j];q.T.localPosition=new Vector3(Cos(a)*r,y,Sin(a)*r);
                q.T.localRotation=Quaternion.Euler(t*92+j*47, a*Rad2Deg,t*110+j*15);
                q.T.localScale=new Vector3(.028f,.045f,.026f)*(.46f+seed)*(.48f+.52f*fracture);
                Show(q,vis*(.30f+.54f*fracture)*(.6f+.4f*Sin(t*9+j)),t);}
            for(int i=0;i<bolts.Count;i++)DrawBolt(bolts[i],i,t,bill);
        }
        void DrawBolt(Bolt b,int i,float t,Quaternion bill)
        {
            Vector3 dst=b.Hit.Position-transform.position+Up*.28f;
            Vector3 origin=transform.InverseTransformPoint(heart.T.position);
            float u=Clamp01((t-b.Fire)/(.36f)),impact=Clamp01((t-b.Arrival)/.52f);
            bool inFlight=t>b.Fire && t<b.Arrival+.045f;
            float width=.021f+(.006f*(i%3));
            Vector3 StartOf(float x)=>Vector3.Lerp(origin,dst,x)+Up*(Sin(x*PI)*(.72f+.11f*(i%4)))+
                Vector3.right*(Sin(x*PI)*.24f*(i%2==0?1:-1));
            if(inFlight)
            {
                for(int j=0;j<13;j++) b.Path[j]=StartOf(Lerp(Max(0,u-.60f),u,j/12f));
                for(int j=0;j<13;j++)
                {
                    var tangent=(b.Path[Min(j+1,12)]-b.Path[Max(j-1,0)]).normalized;
                    var a=Vector3.Cross(tangent,Abs(tangent.y)>.9f?Vector3.forward:Up).normalized;var z=Vector3.Cross(tangent,a);
                    for(int k=0;k<5;k++)b.V[j*5+k]=b.Path[j]+width*(.14f+j/13f)*(Cos(k*2*PI/5)*a+Sin(k*2*PI/5)*z);
                }
                var m=b.Trail.T.GetComponent<MeshFilter>().sharedMesh;
                m.vertices=b.V;m.RecalculateNormals();m.RecalculateBounds();
                b.Core.T.localPosition=b.Path[12];
                var direction=b.Path[12]-b.Path[11];
                if(direction.sqrMagnitude>1e-6f)b.Core.T.rotation=Quaternion.FromToRotation(Up,direction);
                b.Core.T.localScale=new Vector3(.058f,.19f,.058f);
            }
            Show(b.Trail,inFlight?1-E(b.Arrival,b.Arrival+.045f,t):0,t);
            Show(b.Core,inFlight?(1-E(b.Arrival,b.Arrival+.038f,t)):0,t);
            b.Impact.T.localPosition=dst+Up*.09f;b.Impact.T.rotation=bill*Quaternion.Euler(0,0,i*41+36*impact);
            b.Impact.T.localScale=Vector3.one*(.27f+impact*.96f);
            b.Mark.T.localPosition=dst-Up*.15f;
            b.Mark.T.localScale=Vector3.one*(.45f+impact*1.57f);
            float alpha=t>=b.Arrival?(1-impact)*(1-impact):0;
            Show(b.Impact,alpha,t);Show(b.Mark,alpha*.92f,t);
        }
    }
}
