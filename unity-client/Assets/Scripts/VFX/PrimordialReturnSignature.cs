using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class PrimordialReturnSignature : MonoBehaviour
    {
        public const string CardId="glo-clr-grn-03";
        public const float Duration=4f;
        const int Rings=28, Sides=10, Leaves=192;
        static readonly Vector3 Up=Vector3.up;
        static readonly Color Fern=new(.42f,.72f,.11f), Marrow=new(1,.126f,.176f), Amber=new(1,.78f,.28f);

        public readonly struct TargetBeat
        {
            public readonly string Id;
            public readonly Vector3 At;
            public readonly bool Triggered, Fell;
            public readonly int Amount;
            public TargetBeat(string id,Vector3 point,bool triggered,int amount,bool fell=false)
                {Id=id;At=point;Triggered=triggered;Amount=amount;Fell=fell;}
        }

        public static List<TargetBeat> Collect(IReadOnlyList<GameEventDto> events,int start,Func<string,Vector3?> position)
        {
            var targets=new List<TargetBeat>();
            var cast=events[start];
            if(cast?.type!="SPELL_CAST" || cast.cardId!=CardId) return targets;
            var seen=new HashSet<string>();
            var lethal=new HashSet<string>();
            var deceased=new HashSet<string>();
            bool effectsEnded=false;
            for(int j=start+1;j<events.Count;j++)
            {
                var e=events[j];
                if(e==null)continue;
                if(e.type is "SPELL_CAST" or "CARD_PLAYED" or "TURN_STARTED" or "TURN_ENDED" or "ABILITY_ACTIVATED")break;
                if(e.type=="FINAL_TRIGGER_FIRED")effectsEnded=true;
                if(e.type=="MINION_DIED" && !string.IsNullOrEmpty(e.instanceId))deceased.Add(e.instanceId);
                if(effectsEnded || e.target?.kind!="MINION" ||
                   !string.Equals(e.status,"bleeding",StringComparison.OrdinalIgnoreCase))continue;
                bool triggered=e.type=="STATUS_TRIGGERED";
                bool applied=e.type=="STATUS_APPLIED"&&e.sourcePlayerId==cast.playerId&&e.amount==3;
                if(!triggered&&!applied)continue;
                if(triggered&&!string.IsNullOrEmpty(e.sourceCardId)&&e.sourceCardId!=CardId)continue;
                string id=e.target.instanceId??e.targetInstanceId??e.targetId;
                if(string.IsNullOrEmpty(id)||seen.Contains(id))continue;
                var at=position(id);
                if(!at.HasValue)continue;
                seen.Add(id);
                if(triggered&&e.amount>0&&e.remainingHp<=0)lethal.Add(id);
                targets.Add(new TargetBeat(id,at.Value,triggered,e.amount));
            }
            for(int j=0;j<targets.Count;j++){
                var a=targets[j];
                if(lethal.Contains(a.Id)&&deceased.Contains(a.Id)) targets[j]=new TargetBeat(a.Id,a.At,a.Triggered,a.Amount,true);
            }
            return targets;
        }

        readonly struct Plane
        {
            public readonly Transform Tr;
            public readonly Renderer Ren;
            public Plane(Transform tr,Renderer ren){Tr=tr;Ren=ren;}
        }
        sealed class Bough
        {
            public Mesh M;
            public Renderer Draw;
            public Vector3 A,B,C,D;
            public float Width, Seed;
            public readonly Vector3[] Vert=new Vector3[Rings*Sides];
            public readonly Vector3[] Norm=new Vector3[Rings*Sides];
        }
        sealed class Marker
        {
            public TargetBeat Beat;
            public float Cue, Seed;
            public Bough Wrap;
            public Plane Ring,Dust,Vapor;
            public readonly List<Plane> Seeds=new();
        }
        sealed class Stone
        {
            public Transform Pivot;
            public float Side, Tall, Seed;
            public Vector3 At;
            public Renderer[] Faces;
        }

        readonly List<Mesh> meshes=new();
        readonly List<Material> materials=new();
        readonly List<Bough> arms=new();
        readonly List<Marker> marks=new();
        readonly List<Stone> sentinels=new();
        readonly List<Plane> shafts=new(), lights=new(), fog=new();
        Plane river, forestShadow;
        MaterialPropertyBlock props;
        Mesh foliage;
        Renderer canopy;
        readonly Vector3[] verts=new Vector3[Leaves*5], norms=new Vector3[Leaves*5];
        Quaternion face;
        float began;

        public static PrimordialReturnSignature Play(Transform parent,IReadOnlyList<TargetBeat> beats)
        {
            var shader=Resources.Load<Shader>("PrimordialReturn");
            if(!shader||!shader.isSupported)return null;
            if(beats.Count==0)return null; // an empty board has no applied or triggered Bleeding
            var fx=new GameObject("Signature: Return to Primordial Forest").AddComponent<PrimordialReturnSignature>();
            fx.transform.SetParent(parent,true);
            fx.Build(shader,beats);
            return fx;
        }
        Material Surface(Shader shader,int layer,int queue,Color tint,string atlas=null)
        {
            var m=new Material(shader){renderQueue=queue};
            m.SetFloat("_Layer",layer);
            m.SetFloat("_WriteDepth",layer<3?1:0);
            m.SetColor("_Tint",tint);
            if(atlas!=null)m.SetTexture("_Atlas",Resources.Load<Texture2D>("SpellFx/"+atlas));
            materials.Add(m);return m;
        }
        Transform Node(string name,Transform parent)
        {
            var o=new GameObject(name);o.transform.SetParent(parent,false);return o.transform;
        }
        Plane Make(string name,PrimitiveType kind,Material mat,Transform parent)
        {
            var o=GameObject.CreatePrimitive(kind);o.name=name;o.transform.SetParent(parent,false);
            if(o.TryGetComponent<Collider>(out var col))col.enabled=false;
            var r=o.GetComponent<Renderer>();r.sharedMaterial=mat;
            r.shadowCastingMode=ShadowCastingMode.Off;r.receiveShadows=false;
            return new Plane(o.transform,r);
        }
        Renderer Shape(string name,Mesh mesh,Material mat)
        {
            var o=Node(name,transform);
            o.gameObject.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=o.gameObject.AddComponent<MeshRenderer>();r.sharedMaterial=mat;r.shadowCastingMode=ShadowCastingMode.Off;
            meshes.Add(mesh);return r;
        }
        Bough Grow(Material bark,Vector3 a,Vector3 b,Vector3 c,Vector3 d,float width,float seed)
        {
            var q=new Bough{M=new Mesh{name="Jointless hand-shaped ancient bough"},A=a,B=b,C=c,D=d,Width=width,Seed=seed};
            q.M.MarkDynamic();q.M.vertices=q.Vert;q.M.normals=q.Norm;
            var uv=new Vector2[q.Vert.Length];var tri=new int[(Rings-1)*Sides*6];int n=0;
            for(int k=0;k<Rings;k++)for(int j=0;j<Sides;j++)
            {
                int v=k*Sides+j;
                uv[v]=new Vector2(j/(float)Sides,k/(Rings-1f));
                if(k==Rings-1)continue;
                int next=k*Sides+(j+1)%Sides;
                tri[n++]=v;tri[n++]=next;tri[n++]=v+Sides;
                tri[n++]=next;tri[n++]=next+Sides;tri[n++]=v+Sides;
            }
            q.M.uv=uv;q.M.triangles=tri;q.M.bounds=new Bounds(Up,new Vector3(16,7,12));
            q.Draw=Shape("Granular bark, taper and moss",q.M,bark);return q;
        }
        void Build(Shader sh,IReadOnlyList<TargetBeat> beats)
        {
            props=new MaterialPropertyBlock();began=Time.unscaledTime;
            face=Camera.main?Camera.main.transform.rotation:Quaternion.Euler(55,0,0);
            var bark=Surface(sh,0,3029,Color.white);
            var rock=Surface(sh,1,3028,Color.white);
            var leaf=Surface(sh,2,3032,Fern);
            var woundedLeaf=Surface(sh,2,3033,new Color(.82f,.18f,.15f));
            var water=Surface(sh,3,3023,Color.white);
            var rays=Surface(sh,4,3034,Amber);
            var dust=Surface(sh,5,3038,Amber,"forest-thorn-grain");
            var ring=Surface(sh,6,3036,Fern);
            var spark=Surface(sh,7,3037,Amber);
            var mist=Surface(sh,8,3035,Fern);
            forestShadow=Make("Canopy dapple across the arena",PrimitiveType.Quad,Surface(sh,9,3022,Fern),transform);
            forestShadow.Tr.rotation=Quaternion.Euler(90,0,0);
            river=Make("Glowing riverbed through the old forest",PrimitiveType.Quad,water,transform);
            river.Tr.rotation=Quaternion.Euler(90,0,0);
            for(int j=0;j<6;j++)shafts.Add(Make("Amber sun shaft under canopy",PrimitiveType.Quad,rays,transform));
            for(int j=0;j<44;j++)lights.Add(Make("Forest sun pollen",PrimitiveType.Quad,spark,transform));
            for(int j=0;j<4;j++)fog.Add(Make("Drifting woodland haze",PrimitiveType.Quad,mist,transform));
            foreach(float s in new[]{-1f,1f})
            {
                var a=new Vector3(s*3.23f,-.24f,.02f);
                var trunk=Grow(bark,a,new Vector3(s*3.26f,1.91f,.38f),new Vector3(s*1.37f,2.63f,.39f),new Vector3(-s*.23f,1.94f,.03f),.38f,s+3);
                arms.Add(trunk);
                arms.Add(Grow(bark,a+new Vector3(s*.23f,0,.34f),new Vector3(s*3.52f,.92f,.51f),
                    new Vector3(s*2.51f,1.96f,.93f),new Vector3(s*1.09f,2.04f,.39f),.27f,s+5.7f));
                for(int j=0;j<3;j++)
                {
                    float u=.36f+j*.189f;
                    var p=Curve(trunk,u,0);
                    arms.Add(Grow(bark,p,p+new Vector3(s*.073f,.52f,.39f-j*.30f),
                        p+new Vector3(-s*.42f,.62f,.59f-j*.55f),p+new Vector3(-s*.77f,.61f,.71f-j*.59f),.102f+j*.005f,s+j+8));
                }
                for(int j=0;j<4;j++)
                {
                    var p=Curve(trunk,.29f+j*.167f,0);
                    arms.Add(Grow(bark,p,p+new Vector3(s*(.15f+.08f*j),-.34f,-.31f),
                        p+new Vector3(-s*(.23f+.032f*j),-.67f,-.24f),
                        p+new Vector3(-s*.06f,-1.02f+.12f*j,-.09f),.042f+j*.006f,13+j+s*2));
                }
                for(int j=0;j<2;j++)
                {
                    var stone=new Stone{Pivot=Node("Moss-covered standing stone",transform),Side=s,
                        Tall=j==0?1.07f:.73f,Seed=s+j*2.7f,At=new Vector3(s*(3.40f+.62f*j),0,.58f-j*.92f)};
                    MakeRelic(stone,rock);
                    sentinels.Add(stone);
                }
            }
            MakeLeaves(leaf);
            foreach(var b in beats)
            {
                float side=b.At.z<0?-1:1;
                float j=(Abs(b.At.x)*.135f+(side>0?.12f:0));
                var m=new Marker{Beat=b,Seed=j*27,Cue=1.37f+Min(j,.53f)};
                m.Ring=Make("Resolved Bleeding soil seal",PrimitiveType.Quad,ring,transform);
                m.Ring.Tr.rotation=Quaternion.Euler(90,0,0);
                m.Dust=Make("Effekseer leaf fragments",PrimitiveType.Quad,dust,transform);
                m.Vapor=Make("Residual memory",PrimitiveType.Quad,mist,transform);
                var start=b.At+new Vector3(-.37f,-.035f,-side*.35f);
                m.Wrap=Grow(bark,start,b.At+new Vector3(-.67f,.15f,-side*.16f),
                    b.At+new Vector3(-.33f,.37f,side*.42f),b.At+new Vector3(.45f,.21f,side*.34f),.072f,m.Seed);
                int total=b.Triggered?(b.Fell?8:5):3;
                for(int i=0;i<total;i++)
                    m.Seeds.Add(Make(b.Triggered?"Blood memory mote":"New bleeding thorn",
                        b.Triggered?PrimitiveType.Quad:PrimitiveType.Sphere,b.Triggered?spark:woundedLeaf,transform));
                marks.Add(m);
            }
            Sample(0);
        }

        void MakeRelic(Stone s,Material rock)
        {
            // Chamfered profile, dark fragments and engraved edges read as ruins, not active characters.
            var parts=new[]{new Vector3(.52f,.19f,.48f),new Vector3(.37f,.91f,.39f),new Vector3(.38f,.29f,.39f),new Vector3(.24f,.23f,.24f)};
            var ys=new[]{.04f,.49f,.85f,1.06f};
            for(int j=0;j<parts.Length;j++)
            {
                var p=Make("Weathered standing stone segment",j==3?PrimitiveType.Sphere:PrimitiveType.Cube,rock,s.Pivot);
                p.Tr.localScale=parts[j];p.Tr.localPosition=new Vector3(j*.025f,ys[j],j*.019f);
                p.Tr.localRotation=Quaternion.Euler(j==1?6f:17f,18+j*12,j==1?-8:9);
            }
            s.Faces=s.Pivot.GetComponentsInChildren<Renderer>();
        }

        void MakeLeaves(Material leaf)
        {
            foliage=new Mesh{name="Hinged forest canopy tessellation"};foliage.MarkDynamic();foliage.vertices=verts;
            var uv=new Vector2[verts.Length];var tris=new List<int>(Leaves*12);
            for(int j=0;j<Leaves;j++)
            {
                int k=j*5;uv[k]=new Vector2(.5f,0);uv[k+1]=new Vector2(0,.44f);
                uv[k+2]=new Vector2(.5f,.59f);uv[k+3]=new Vector2(1,.44f);uv[k+4]=new Vector2(.5f,1);
                tris.AddRange(new[]{k,k+1,k+2,k,k+2,k+3,k+1,k+4,k+2,k+2,k+4,k+3});
            }
            foliage.uv=uv;foliage.SetTriangles(tris,0);foliage.bounds=new Bounds(Up*1.5f,new Vector3(11,6,8));
            canopy=Shape("Sunlit canopy",foliage,leaf);
        }
        static float Ease(float a,float b,float t)
        {
            float u=InverseLerp(a,b,t);return u*u*u*(u*(u*6-15)+10);
        }
        static Vector3 Curve(Bough q,float u,float swaying)
        {
            float m=1-u;
            return m*m*m*q.A+3*m*m*u*q.B+3*m*u*u*q.C+u*u*u*q.D+
                new Vector3(.18f*Sin(q.Seed+u*4+swaying),.058f*Cos(q.Seed+u*6+swaying),.14f*Sin(q.Seed-u*4+swaying))*u*u;
        }
        void DrawBough(Bough b,float t,float grow,float outFade,float amount)
        {
            b.Draw.enabled=grow>.016f&&outFade<.994f&&amount>.008f;
            if(!b.Draw.enabled)return;
            float wake=t*3.2f;
            for(int k=0;k<Rings;k++)
            {
                float u=k/(Rings-1f)*grow;
                var at=Curve(b,u,wake)-Up*(outFade*.31f*u*u);
                var along=(Curve(b,u+.015f,wake)-Curve(b,u-.015f,wake)).normalized;
                var e=Vector3.Cross(along,Vector3.forward).normalized;
                if(e.sqrMagnitude<.12f)e=Vector3.right;
                var n=Vector3.Cross(along,e).normalized;
                float radius=b.Width*(1-outFade*.44f)*(1+.085f*Sin(k*1.42f+b.Seed))*
                    Pow(Max(.009f,1-k/(Rings-1f)),.58f)*Lerp(.27f,1,grow);
                for(int j=0;j<Sides;j++){
                    float angle=j*PI*2/Sides;var v=e*Cos(angle)+n*Sin(angle);int i=k*Sides+j;
                    b.Vert[i]=at+v*radius;b.Norm[i]=v;
                }
            }
            b.M.vertices=b.Vert;b.M.normals=b.Norm;b.M.bounds=new Bounds(Up,new Vector3(16,7,12));
            Paint(b.Draw,t,amount,grow,b.Seed);
        }

        void DrawLeaves(float t,float fall)
        {
            float opacity=Ease(.44f,.93f,t)*(1-Ease(3.14f,3.93f,t));
            canopy.enabled=opacity>.01f; if(!canopy.enabled)return;
            for(int j=0;j<Leaves;j++)
            {
                int branch=j%arms.Count;
                var b=arms[branch];
                float u=.22f+.74f*Abs(Sin(j*23.612f));
                float grow=Ease(.24f+(branch%5)*.065f,.99f+(branch%5)*.08f,t);
                float unfurl=Ease(.61f+j%11*.021f,.98f+j%11*.031f,t)*Ease(u-.18f,u+.086f,grow);
                var at=Curve(b,u,t*3.2f);
                float a=j*2.39996f;
                Vector3 ahead=new Vector3(Cos(a+.24f*Sin(t*4+j)),-.12f+.41f*Sin(a+t*2),Sin(a)).normalized;
                Vector3 side=Vector3.Cross(ahead,Up).normalized, norm=Vector3.Cross(side,ahead).normalized;
                at+=side*(.12f*Cos(a*3)) + norm*.044f;
                if(j%4==0)at+=new Vector3(Sin(a)*.58f,-.89f,Cos(a)*.44f)*fall;
                else at-=Up*(.31f*fall*u*u);
                float len=(.16f+.30f*Abs(Cos(a*4.07f)))*unfurl;
                float w=len*(.26f+.058f*Cos(a*6));
                int k=j*5;
                verts[k]=at;verts[k+1]=at+ahead*(len*.45f)-side*w;verts[k+2]=at+ahead*(len*.54f)+norm*(w*.46f);
                verts[k+3]=at+ahead*(len*.45f)+side*w;verts[k+4]=at+ahead*len-norm*(w*.28f);
                for(int g=0;g<5;g++)norms[k+g]=norm;
            }
            foliage.vertices=verts;foliage.normals=norms;foliage.bounds=new Bounds(Up*1.5f,new Vector3(11,6,8));
            Paint(canopy,t,opacity,fall,0);
        }
        void Paint(Renderer r,float t,float amount,float stage,float salt,Color? tint=null)
        {
            props.Clear();props.SetVector("_Beat",new Vector4(t,amount,stage,salt));
            if(tint.HasValue)props.SetColor("_Tint",tint.Value);
            r.SetPropertyBlock(props);
        }

        public void Sample(float t)
        {
            float rise=Ease(.08f,.98f,t);
            float fall=Ease(2.79f,3.94f,t);
            float etch=Ease(.06f,.48f,t)*(1-Ease(2.61f,3.95f,t));
            forestShadow.Tr.position=Up*.029f;
            forestShadow.Tr.localScale=new Vector3(12.3f,7.7f,1);
            Paint(forestShadow.Ren,t,etch*.86f,rise,0);
            river.Tr.position=Up*.045f;river.Tr.localScale=new Vector3(10.0f,2.06f,1);
            Paint(river.Ren,t,etch*.93f,rise,1);
            for(int j=0;j<arms.Count;j++)
            {
                float open=Ease(.18f+j%5*.067f,.93f+j%5*.083f,t);
                DrawBough(arms[j],t,open,fall,open*(1-fall));
            }
            foreach(var s in sentinels)
            {
                float lift=Ease(.11f+s.Seed*.025f,.88f+s.Seed*.03f,t);
                s.Pivot.position=s.At+Up*(-.72f+.74f*lift-.69f*fall);
                s.Pivot.localScale=new Vector3(1,s.Tall*(.76f+.24f*lift),1);
                s.Pivot.rotation=Quaternion.Euler(9*(1-lift),s.Side*23,11*s.Side*(1-lift)+s.Side*fall*8);
                foreach(var p in s.Faces) Paint(p,t,lift*(1-fall),lift,s.Seed);
            }
            DrawLeaves(t,fall);
            for(int j=0;j<shafts.Count;j++)
            {
                var a=shafts[j];
                float dx=-2.51f+j*1.02f;
                a.Tr.position=new Vector3(dx+.14f*Sin(t*2+j),1.51f,.36f-j*.074f);
                a.Tr.rotation=face*Quaternion.Euler(0,0,-33+j*2.4f);
                a.Tr.localScale=new Vector3(.54f+.20f*Sin(j*3.1f),3.27f+Sin(j)*.37f,1);
                Paint(a.Ren,t,rise*(1-fall)*(.65f+.21f*Sin(t*4+j)),rise,j);
            }
            for(int j=0;j<fog.Count;j++){
                var p=fog[j];p.Tr.rotation=face*Quaternion.Euler(0,0,38-17*j);
                p.Tr.position=new Vector3((j-1.5f)*1.72f+Sin(t+j)*.38f,.33f+j*.053f,Sin(t+j)*.47f);
                p.Tr.localScale=new Vector3(2.71f,1.18f+j*.16f,1);
                Paint(p.Ren,t,etch*.79f,rise,j*2.17f,new Color(.32f,.59f,.22f));
            }
            for(int j=0;j<lights.Count;j++)
            {
                float u=Clamp01((t-.35f-.043f*(j%19))/(1.88f+.072f*(j%17)));
                float a=j*2.39996f; var p=lights[j];
                p.Tr.position=new Vector3(Cos(a)*(1.07f+3.46f*Abs(Sin(j*4.4f)))+.50f*u,
                    1.93f+.45f*Sin(j*5.3f)-1.85f*u,Sin(a)*1.40f+.61f*u);
                p.Tr.rotation=face;
                p.Tr.localScale=Vector3.one*(.092f+.083f*Abs(Sin(j)));
                Paint(p.Ren,t,Sin(PI*u)*(.75f+.25f*Sin(t*13+j)),u,j);
            }
            foreach(var m in marks) DrawMarker(m,t);
        }

        void DrawMarker(Marker m,float t)
        {
            float age=t-m.Cue;
            float intro=Ease(-.39f,.055f,age);
            float fade=Ease(.72f,1.73f,age);
            Vector3 at=m.Beat.At;
            bool damaged=m.Beat.Triggered&&m.Beat.Amount>0;
            var accent=damaged?Marrow:m.Beat.Triggered?Amber:Fern;
            DrawBough(m.Wrap,t,intro,fade,intro*(1-fade));
            float pulse=Ease(-.035f,.074f,age)*(1-Ease(.22f,.61f,age));
            float first=Clamp01(age/.72f);
            m.Ring.Tr.position=at+Up*.065f;
            m.Ring.Tr.localScale=new Vector3(1.22f+.45f*first,1.28f+.38f*first,1);
            Paint(m.Ring.Ren,t,pulse*(damaged?1.31f:.91f),first,m.Seed,accent);
            m.Dust.Tr.position=at+Up*(.27f+first*.43f);
            m.Dust.Tr.rotation=face;
            m.Dust.Tr.localScale=Vector3.one*(1.20f+first*.48f);
            Paint(m.Dust.Ren,t,pulse*1.11f,first,m.Seed,accent);
            m.Vapor.Tr.position=at+Up*(.31f+first*.29f);
            m.Vapor.Tr.rotation=face;
            m.Vapor.Tr.localScale=new Vector3(1.02f,1.47f,1);
            float memory=m.Beat.Fell?Ease(.06f,.38f,age)*(1-Ease(.62f,1.42f,age)):0;
            Paint(m.Vapor.Ren,t,memory,first,m.Seed,new Color(.48f,.73f,.24f));
            for(int j=0;j<m.Seeds.Count;j++)
            {
                var p=m.Seeds[j];
                if(m.Beat.Triggered)
                {
                    float u=Clamp01((age-j*.046f)/.94f);
                    Vector3 a=at+new Vector3(.43f*Cos(j*2.4f),.49f, .31f*Sin(j*2.4f));
                    Vector3 d=at*.46f+Up*.075f;
                    p.Tr.position=Vector3.Lerp(a,d,Ease(0,1,u))+Up*Sin(PI*u)*(.22f+.054f*j);
                    p.Tr.localScale=new Vector3(.22f,.46f,1)*(1-u*.37f);
                    p.Tr.rotation=face*Quaternion.Euler(0,0,-22+38*Sin(j+u));
                    Paint(p.Ren,t,Sin(PI*u)*(damaged?.93f:.41f),u,j,accent);
                }
                else
                {
                    float u=Ease(-.11f+j*.073f,.48f+j*.086f,age);
                    float leaf=(1-fade)*u;
                    p.Tr.position=at+new Vector3((j-1)*.36f,.07f+.23f*leaf,at.z>=0?-.45f:.45f);
                    p.Tr.rotation=Quaternion.Euler(14+16*Sin(t*4+j),29*j,(-1+j)*34+8*Sin(t*5+j));
                    p.Tr.localScale=new Vector3(.08f,.39f,.079f)*Max(.01f,leaf);
                    Paint(p.Ren,t,leaf,u,j,new Color(.69f,.19f,.11f));
                }
            }
        }

        void Update(){float t=Time.unscaledTime-began;if(t>=Duration)Destroy(gameObject);else Sample(t);}
        void OnDestroy()
        {
            foreach(var m in meshes)if(Application.isPlaying)Destroy(m);else DestroyImmediate(m);
            foreach(var m in materials)if(Application.isPlaying)Destroy(m);else DestroyImmediate(m);
        }
    }
}
