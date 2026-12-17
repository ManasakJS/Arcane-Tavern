using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class WinterSpeedSignature : MonoBehaviour
    {
        public const string CardId="dec13-frost-022";
        public const float Duration=4;
        public enum BladeKind { Knife, Ice, Sword }
        public enum Result { Freeze, Hit, Armor, Shatter }
        public sealed class Impact
        {
            public Vector3? At;
            public string Id;
            public Result Kind;
            public int Damage;
        }
        public sealed class Volley
        {
            public readonly List<BladeKind> Taken=new();
            public readonly List<Impact> Hits=new();
        }
        public static bool IsOwnedFrostEvent(GameEventDto e)=>
            e?.type=="STATUS_APPLIED" && e.status=="freeze" && e.sourceCardId==CardId &&
            !string.IsNullOrEmpty(e.sourceInstanceId);
        public static bool HasVisuals()
        {
            var shader=Resources.Load<Shader>("WinterSpeedSignature");
            return shader && shader.isSupported;
        }
        public static Volley Collect(IReadOnlyList<GameEventDto> list,int index,Func<string,Vector3?> enemy)
        {
            var v=new Volley();
            if(index<0||index>=list.Count)return v;
            var cast=list[index];
            if(cast?.type!="SPELL_CAST"||cast.cardId!=CardId||string.IsNullOrEmpty(cast.instanceId)||
                (cast.playerId!="player"&&cast.playerId!="ai"))return v;
            string enemyOwner=cast.playerId=="player"?"ai":"player";
            Impact last=null;
            var seen=new HashSet<string>();
            for(int i=index+1;i<list.Count;i++)
            {
                var e=list[i];
                if(e==null)continue;
                if(e.type is "SPELL_CAST" or "TURN_ENDED" or "TURN_STARTED" or "ABILITY_ACTIVATED" or "CARD_PLAYED")break;
                if(!string.IsNullOrEmpty(e.id)&&!seen.Add(e.id))continue;
                if(e.type=="GRAVEYARD_UPDATED"&&e.playerId==cast.playerId&&v.Taken.Count==0&&e.removedCardIds!=null)
                {
                    foreach(var id in e.removedCardIds)
                    {
                        if(v.Taken.Count==8)break;
                        switch(id){
                            case "dec11-blue-046":v.Taken.Add(BladeKind.Knife);break;
                            case "dec13-frost-021":v.Taken.Add(BladeKind.Ice);break;
                            case "dec12-blue-021":v.Taken.Add(BladeKind.Sword);break;
                        }
                    }
                }
                else if(e.type=="MINION_DIED"&&last!=null&&last.At.HasValue&&last.Kind==Result.Hit&&
                    last.Id==e.instanceId&&e.ownerId==enemyOwner&&last.Damage>0)
                    last.Kind=Result.Shatter;
                else if(v.Hits.Count<v.Taken.Count&&(IsOwnedFrostEvent(e)||e.type=="DAMAGE_DEALT")&&
                    e.sourceCardId==CardId&&e.sourceInstanceId==cast.instanceId&&e.sourcePlayerId==cast.playerId&&
                    e.target?.kind=="MINION"&&!string.IsNullOrEmpty(e.target.instanceId))
                {
                    var at=enemy(e.target.instanceId);
                    last=new Impact{Id=e.target.instanceId,At=at,Damage=Max(0,e.amount),
                        Kind=e.type=="STATUS_APPLIED"?Result.Freeze:e.amount<=0&&e.armorAbsorbed>0?Result.Armor:Result.Hit};
                    v.Hits.Add(last);
                }
            }
            return v;
        }
        static readonly Color Frost=new(.60f,.80f,1),Glint=new(.80f,.96f,1), Teal=new(.31f,.84f,1),
            Indigo=new(.26f,.37f,1),Gold=new(1,.69f,.35f);
        static readonly Vector3 Up=Vector3.up;
        static readonly int Tint=Shader.PropertyToID("_Tint"),Alpha=Shader.PropertyToID("_Alpha"),Mode=Shader.PropertyToID("_Mode"),TimeFx=Shader.PropertyToID("_TimeFx");
        sealed class Part {public Transform T;public MeshRenderer R;public Color Tint;public int Mode;}
        sealed class Edge
        {
            public Part Body, Trail, Ground, Spark, Scar;
            public Mesh Mesh;
            public Impact Hit;
            public float Cut,Touch,Flank,Size;
            public readonly Vector3[] Stream=new Vector3[130];
            public readonly List<Part> Cluster=new();
        }
        readonly List<Edge> edges=new();
        readonly List<Part> coldDust=new();
        readonly List<Part> pinnacles=new();
        readonly List<Mesh> allocated=new();
        Material mat;
        MaterialPropertyBlock props;
        Part gateway,ground;
        Vector3 grave,center;
        float sign,born;

        public static WinterSpeedSignature Play(Transform parent,Vector3 origin,bool opposing,Volley volley)
        {
            var shader=Resources.Load<Shader>("WinterSpeedSignature");
            if(!shader||!shader.isSupported||volley.Taken.Count==0)return null;
            var fx=new GameObject("Signature: Swift as Winter").AddComponent<WinterSpeedSignature>();
            fx.transform.SetParent(parent,false);
            fx.Build(shader,origin,opposing,volley);fx.Sample(0);
            return fx;
        }
        void Update(){float t=Time.unscaledTime-born;if(t>=Duration){Destroy(gameObject);return;}Sample(t);}
        void OnDestroy(){
            void Clean(UnityEngine.Object o){if(!o)return;if(Application.isPlaying)Destroy(o);else DestroyImmediate(o);}
            Clean(mat);foreach(var m in allocated)Clean(m);
        }
        Part Make(string label,Mesh mesh,Color hue,int mode)
        {
            if(!allocated.Contains(mesh))allocated.Add(mesh);
            var go=new GameObject(label);go.transform.SetParent(transform,false);
            go.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=go.AddComponent<MeshRenderer>();r.sharedMaterial=mat;
            r.shadowCastingMode=ShadowCastingMode.Off;r.receiveShadows=false;
            return new Part{T=go.transform,R=r,Tint=hue,Mode=mode};
        }
        static Mesh MeshOf(Vector3[] v,int[] tr,Vector2[] uv)
        {
            var m=new Mesh{vertices=v,triangles=tr,uv=uv};
            m.RecalculateNormals();m.RecalculateBounds();return m;
        }
        static Mesh Quad()
        {
            return MeshOf(new[]{new Vector3(-.5f,-.5f),new Vector3(.5f,-.5f),new Vector3(.5f,.5f),new Vector3(-.5f,.5f)},
                new[]{0,1,2,0,2,3},new[]{Vector2.zero,Vector2.right,Vector2.one,Vector2.up});
        }
        static Mesh Ribbon()
        {
            var v=new Vector3[130];var uv=new Vector2[v.Length];var tr=new int[64*6];
            for(int i=0;i<65;i++)
            {
                uv[i*2]=new Vector2(i/64f,0);uv[i*2+1]=new Vector2(i/64f,1);
                if(i==64)continue;
                int o=i*6,k=i*2;tr[o]=k;tr[o+1]=k+2;tr[o+2]=k+3;tr[o+3]=k;tr[o+4]=k+3;tr[o+5]=k+1;
            }
            var m=MeshOf(v,tr,uv);m.MarkDynamic();return m;
        }
        static Mesh MetalBlade(BladeKind k)
        {
            var vs=new List<Vector3>();var tri=new List<int>();var uv=new List<Vector2>();
            float[] z={-.42f,-.31f,-.22f,-.17f,.03f,.28f,.53f,.72f};
            float[] w={.021f,.027f,.044f,.127f,.151f,.129f,.087f,0};
            for(int side=-1;side<=1;side+=2)for(int face=0;face<2;face++)
            {
                int o=vs.Count;
                for(int n=0;n<z.Length;n++){
                    float along=z[n],width=w[n],bend=k==BladeKind.Sword ? .09f*Pow(Max(0,along),1.2f):
                        k==BladeKind.Ice ? .035f*Sin(n*1.8f)*Max(0,along):.025f*Sin(n*.7f);
                    if(k==BladeKind.Sword){along=along>=0?along*1.57f:along*1.15f;width*=n<=3?1.4f:.83f;}
                    if(k==BladeKind.Ice){width*=n%2==0?1.13f:.79f;along*=.91f;}
                    vs.Add(new Vector3(bend,side*(n==7?0:n<3 ? .034f:.043f),along));
                    vs.Add(new Vector3(bend+(face==0?-width:width),0,along));
                    uv.Add(new Vector2(.5f,n/7f));uv.Add(new Vector2(face,n/7f));
                    if(n==0)continue;
                    int a=o+(n-1)*2,b=o+n*2;
                    if((side==1)==(face==0)){tri.Add(a);tri.Add(b);tri.Add(a+1);tri.Add(a+1);tri.Add(b);tri.Add(b+1);}
                    else {tri.Add(a);tri.Add(a+1);tri.Add(b);tri.Add(a+1);tri.Add(b+1);tri.Add(b);}
                }
            }
            return MeshOf(vs.ToArray(),tri.ToArray(),uv.ToArray());
        }
        static Mesh CrossGuard()
        {
            return MeshOf(new[]{new Vector3(-.26f,0,-.27f),new Vector3(-.21f,0,-.12f),new Vector3(0,.052f,-.21f),
                new Vector3(.21f,0,-.12f),new Vector3(.26f,0,-.27f),new Vector3(0,-.052f,-.21f)},
                new[]{0,1,2,1,3,2,3,4,2,4,0,2,0,5,1,1,5,3,3,5,4,4,5,0},new[]{Vector2.zero,Vector2.up,Vector2.one,Vector2.up,Vector2.zero,Vector2.one});
        }
        static Mesh DropMesh()
        {
            return MeshOf(new[]{new Vector3(-.35f,0,0),new Vector3(0,-.34f,0),new Vector3(.35f,0,0),new Vector3(0,.34f,0),
                new Vector3(0,0,.88f),new Vector3(0,0,-1.12f)},
                new[]{0,1,4,1,2,4,2,3,4,3,0,4,1,0,5,2,1,5,3,2,5,0,3,5},new Vector2[6]);
        }

        static Mesh FractureMark()
        {
            var v=new List<Vector3>();var uv=new List<Vector2>();var tri=new List<int>();
            void Glaze(Vector2 a,Vector2 b,float w)
            {
                var n=(b-a).normalized;var side=new Vector2(-n.y,n.x)*w;int k=v.Count;
                v.Add(new Vector3(a.x,0,a.y));v.Add(new Vector3(a.x+side.x,0,a.y+side.y));
                v.Add(new Vector3(b.x+side.x,0,b.y+side.y));v.Add(new Vector3(b.x,0,b.y));
                uv.Add(Vector2.zero);uv.Add(Vector2.up);uv.Add(Vector2.one);uv.Add(Vector2.right);
                tri.Add(k);tri.Add(k+1);tri.Add(k+2);tri.Add(k);tri.Add(k+2);tri.Add(k+3);
            }
            Glaze(new Vector2(-.68f,-.54f),new Vector2(.67f,.60f),.047f);
            Glaze(new Vector2(-.52f,.55f),new Vector2(.62f,-.48f),.028f);
            Glaze(new Vector2(-.30f,-.17f),new Vector2(-.45f,.04f),.022f);
            Glaze(new Vector2(.31f,.25f),new Vector2(.61f,.15f),.019f);
            Glaze(new Vector2(.28f,-.16f),new Vector2(.36f,-.49f),.017f);
            return MeshOf(v.ToArray(),tri.ToArray(),uv.ToArray());
        }

        void Build(Shader shader,Vector3 from,bool opposing,Volley volley)
        {
            born=Time.unscaledTime;sign=opposing?-1:1;grave=from;center=new Vector3(0,.76f,-sign*.59f);
            props=new MaterialPropertyBlock();mat=new Material(shader);
            var tex=Resources.Load<Texture2D>("SpellFx/frost");if(tex)mat.SetTexture("_Foam",tex);
            var q=Quad();var shard=DropMesh();var fractureMark=FractureMark();
            gateway=Make("Glacier cleft",q,Indigo,2);ground=Make("Six-sided frost seal",q,Frost,2);
            // Water and frost draw resources from the same graveyard pool, but here all
            // recovered edges are iced over. Silhouettes preserve material variety.
            var solids=new[]{MetalBlade(BladeKind.Knife),MetalBlade(BladeKind.Ice),MetalBlade(BladeKind.Sword)};
            for(int p=0;p<14;p++)pinnacles.Add(Make("Glacial ribs outside the firing lane",shard,p%3==0?Frost:Indigo,3));
            for(int j=0;j<volley.Taken.Count;j++){
                var hit=j<volley.Hits.Count?volley.Hits[j]:null;
                var e=new Edge{Hit=hit,Cut=1.35f+1.67f*j/Max(1,volley.Taken.Count-1),Flank=j%2==0?-1:1,
                    Size=volley.Taken[j]==BladeKind.Sword ? .94f:.82f};
                e.Touch=e.Cut+.31f;
                e.Body=Make("Faceted glacial edge "+j,solids[(int)volley.Taken[j]],j%2==0?Frost:Teal,0);
                e.Mesh=Ribbon();e.Trail=Make("Cold shock trail "+j,e.Mesh,j%2==0?Teal:Glint,1);
                var impactHue=hit?.Kind==Result.Armor?Gold:hit?.Kind==Result.Freeze?Frost:Glint;
                e.Ground=Make("Hexagonal contact seal "+j,q,impactHue,2);
                e.Spark=Make("Cold impact cloud "+j,q,hit?.Kind==Result.Freeze?Indigo:impactHue,2);
                e.Scar=Make("Glancing ice cracks "+j,fractureMark,Glint,3);
                int n=hit==null?0:hit.Kind==Result.Freeze?12:hit.Kind==Result.Shatter?24:14;
                for(int k=0;k<n;k++)e.Cluster.Add(Make("Cold crystal "+j+"."+k,shard,k%4==0?impactHue:k%2==0?Frost:Teal,3));
                edges.Add(e);
            }
            for(int k=0;k<54;k++)coldDust.Add(Make("Glinting rime",shard,k%3==0?Glint:Teal,3));
        }
        void Show(Part p,float a,float t)
        {
            p.R.enabled=a>.003f;if(!p.R.enabled)return;
            props.Clear();props.SetColor(Tint,p.Tint);props.SetFloat(Mode,p.Mode);props.SetFloat(Alpha,Clamp01(a));props.SetFloat(TimeFx,t);
            p.R.SetPropertyBlock(props);
        }
        static float E(float a,float b,float t){float q=Clamp01((t-a)/(b-a));return q*q*(3-2*q);}
        static Vector3 Bezier(Vector3 a,Vector3 b,Vector3 c,Vector3 d,float p)
        {float q=1-p;return a*q*q*q+b*(3*q*q*p)+c*(3*q*p*p)+d*(p*p*p);}
        Vector3 Bank(int j,float t)
        {
            float side=j%2==0?-1:1;int lane=j/2;
            return center+new Vector3(side*(.56f+lane*.43f)+.11f*Sin(t*8+j),.16f+lane*.16f+.07f*Sin(t*6+j),sign*(-.24f-lane*.24f));
        }
        Vector3 Ingress(int j,float t)
        {
            float p=E(.04f+j*.047f,.85f+j*.028f,t);
            var end=Bank(j,t);
            return Bezier(grave+Up*.13f,grave+new Vector3(-.51f,2.52f,sign*.52f),
                end+new Vector3(.76f,.87f,-sign*1.12f),end,p);
        }
        Vector3 Flight(Edge e,int j,float p)
        {
            var begin=Ingress(j,e.Cut);
            var dst=e.Hit?.At is Vector3 at?at+Up*.33f:begin+new Vector3(e.Flank*.42f,.47f,sign*.37f);
            return Bezier(begin,begin+new Vector3(e.Flank*.49f,.92f,sign*.35f),dst+new Vector3(-e.Flank*.15f,.60f,-sign*.57f),dst,p);
        }
        static void SetRibbon(Mesh m,Vector3[] v){m.vertices=v;m.RecalculateNormals();m.RecalculateBounds();}
        public void Sample(float t)
        {
            var camera=Camera.main;
            var view=camera?camera.transform.rotation:Quaternion.Euler(55,0,0);
            var eye=camera?camera.transform.forward:new Vector3(0,-.81f,.60f);
            float awake=E(.02f,.57f,t),fade=1-E(3.13f,3.96f,t);
            gateway.T.SetPositionAndRotation(grave+Up*.13f,Quaternion.Euler(90,0,-t*31*sign));
            gateway.T.localScale=Vector3.one*(.7f+2.24f*awake);
            Show(gateway,awake*.69f*(1-E(1.06f,2.13f,t)),t);
            ground.T.SetPositionAndRotation(new Vector3(0,.072f,-.68f*sign),Quaternion.Euler(90,0,30+t*13*sign));
            ground.T.localScale=Vector3.one*(1.75f+4.74f*awake);
            Show(ground,awake*.45f*fade,t);
            for(int j=0;j<pinnacles.Count;j++){
                var p=pinnacles[j];float side=j<7?-1:1;float k=(j%7)/6f;
                float a=E(.14f+k*.29f,.89f+k*.27f,t),leave=E(2.88f+k*.22f,3.88f,t);
                var at=center+new Vector3(side*(1.30f+1.42f*k),-.45f+.25f*a-.45f*leave,-sign*(.53f+.66f*k));
                p.T.SetPositionAndRotation(at,Quaternion.Euler(-57+19*Sin(j*9),14*j+169,-side*(12+22*k)));
                float width=.081f+.12f*Sin(j*2.1f)*Sin(j*2.1f),h=(.22f+.79f*Sin(k*PI))*a;
                p.T.localScale=new Vector3(width,width,h);
                Show(p,a*(1-leave)*(.35f+.36f*Sin(k*PI)),t);
            }
            for(int j=0;j<edges.Count;j++)DrawEdge(edges[j],j,t,view,eye);
            for(int j=0;j<coldDust.Count;j++){
                var p=coldDust[j];float k=(j*49%101)/100f;
                float a=j*2.39996f+t*(.75f+.9f*k)*sign;
                var r=.67f+2.56f*k;var at=center+new Vector3(Cos(a)*r,-.35f+.49f*k+.35f*Sin(a+t*4),Sin(a)*r*.90f);
                p.T.SetPositionAndRotation(at,Quaternion.Euler(t*210+j*53,j*17+t*29,j*13));
                p.T.localScale=Vector3.one*(.027f+.034f*k);
                Show(p,fade*awake*(.18f+.57f*k),t);
            }
        }
        void DrawEdge(Edge e,int j,float t,Quaternion view,Vector3 eye)
        {
            bool fly=t>e.Cut;
            float u=E(e.Cut,e.Touch,t),contact=Clamp01((t-e.Touch)/.72f);
            float vis=E(j*.042f,j*.042f+.35f,t)*(1-E(e.Touch-.02f,e.Touch+.096f,t));
            Vector3 at=fly?Flight(e,j,u):Ingress(j,t);
            var old=fly?Flight(e,j,Max(0,u-.015f)):Ingress(j,Max(0,t-.015f));
            var next=fly?Flight(e,j,Min(1,u+.015f)):Ingress(j,t+.018f);
            Vector3 n=next-old;if(n.sqrMagnitude<.000001f)n=new Vector3(e.Flank*.21f,.10f,sign);
            var rotation=Quaternion.LookRotation(n,Up)*Quaternion.Euler(0,0,e.Flank*(13+24*Sin(t*5+j))*(1-u));
            e.Body.T.SetPositionAndRotation(at,rotation);
            float size=e.Size*(.54f+.46f*E(.30f,.89f,t));
            e.Body.T.localScale=new Vector3(size*1.35f,size,size);
            for(int k=0;k<65;k++){
                float l=k/64f;
                var xyz=fly?Flight(e,j,Clamp01(Lerp(u-.80f,u,l))):Ingress(j,Max(0,t-(1-l)*.50f));
                float width=Sin(PI*l)*(.045f+.18f*l);
                var normal=Vector3.Cross(eye,n).normalized;
                e.Stream[k*2]=xyz-normal*width;e.Stream[k*2+1]=xyz+normal*width;
            }
            SetRibbon(e.Mesh,e.Stream);
            Show(e.Body,vis,t);Show(e.Trail,vis*(fly ? .97f:.56f),t);
            if(!(e.Hit?.At is Vector3 point)){
                Show(e.Ground,0,t);Show(e.Spark,0,t);Show(e.Scar,0,t);
                foreach(var p in e.Cluster)Show(p,0,t);
                return;
            }
            bool frost=e.Hit.Kind==Result.Freeze,shatter=e.Hit.Kind==Result.Shatter;
            float c=contact,crest=t>=e.Touch?Pow(1-c,frost?1.28f:2.22f):0;
            e.Ground.T.SetPositionAndRotation(point+Up*.06f,Quaternion.Euler(90,0,30+c*51+j*12));
            e.Ground.T.localScale=Vector3.one*Lerp(.58f,shatter?2.98f:2.15f,c);
            e.Spark.T.SetPositionAndRotation(point+Up*(.21f+c*.42f),view*Quaternion.Euler(0,0,22*j+c*45));
            e.Spark.T.localScale=Vector3.one*Lerp(.65f,shatter?2.13f:1.49f,c);
            Show(e.Ground,crest*(frost ? .89f:.77f),t);Show(e.Spark,crest*(frost ? .43f:.89f),t);
            e.Scar.T.SetPositionAndRotation(point+Up*.13f,Quaternion.Euler(0,e.Flank*21+j*9,0));
            e.Scar.T.localScale=Vector3.one*Lerp(.51f,shatter?1.41f:1.02f,c);
            Show(e.Scar,frost||e.Hit.Kind==Result.Armor?0:crest,t);
            for(int k=0;k<e.Cluster.Count;k++){
                float a=k*2.39996f+j*.52f,seed=(k*13%29)/29f;
                Vector3 outward=new Vector3(Cos(a),0,Sin(a));
                var p=e.Cluster[k];
                if(frost){
                    float rise=E(0,.30f,c),drop=E(.61f,1,c);
                    float h=(.29f+.49f*seed)*rise*(1-drop);
                    Vector3 xyz=point+outward*(.39f+.21f*seed)+Up*(.055f+h*.52f);
                    p.T.SetPositionAndRotation(xyz,Quaternion.LookRotation(Up-outward*.21f,outward));
                    p.T.localScale=new Vector3(.11f+.12f*seed,.10f+.095f*seed,h);
                    Show(p,t>=e.Touch?rise*(1-drop)*.93f:0,t);
                }else{
                    float dist=(.36f+1.12f*seed)*c*(shatter?1.44f:1.0f);
                    Vector3 xyz=point+outward*dist+Up*(.17f+Sin(c*PI)*(.21f+.57f*seed));
                    p.T.SetPositionAndRotation(xyz,Quaternion.LookRotation(outward+Up*.47f,Up)*Quaternion.Euler(c*310,k*34,c*200));
                    float w=(.052f+.066f*seed)*Lerp(1,.28f,c);
                    p.T.localScale=new Vector3(w,w,w*Lerp(2.5f,1.1f,c));
                    Show(p,crest,t);
                }
            }
        }
    }
}
