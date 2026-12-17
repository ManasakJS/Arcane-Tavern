using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class ForestReclaimSignature : MonoBehaviour
    {
        public const string CardId="glo-ctl-grn-15";
        const float Duration=3.30f;
        const int Steps=23,Sides=9;
        static readonly Vector3 Up=Vector3.up;

        public static List<Vector3> Gather(IReadOnlyList<GameEventDto> events,int index,Func<string,Vector3?> enemyPoint)
        {
            var found=new List<Vector3>();
            var cast=events[index];
            if(cast?.type!="SPELL_CAST" || cast.cardId!=CardId)return found;
            var ids=new HashSet<string>();
            for(int j=index+1;j<events.Count;j++)
            {
                var e=events[j];if(e==null)continue;
                if(e.type=="SPELL_CAST"||e.type=="CARD_PLAYED"||e.type=="FINAL_TRIGGER_FIRED"||
                   e.type=="TURN_ENDED"||e.type=="TURN_STARTED"||e.type=="ABILITY_ACTIVATED")break;
                if(e.type!="STATUS_APPLIED"||e.sourcePlayerId!=cast.playerId||
                   !string.Equals(e.status,"bleeding",StringComparison.OrdinalIgnoreCase)||
                   e.target?.kind!="MINION"||e.amount<=0)continue;
                string id=e.target.instanceId??e.targetInstanceId??e.targetId;
                if(string.IsNullOrEmpty(id)||!ids.Add(id))continue;
                var at=enemyPoint(id);
                if(at.HasValue)found.Add(at.Value);
            }
            return found;
        }

        sealed class Root
        {
            public Mesh Mesh;
            public Renderer Renderer;
            public float Direction,Length,Curl,Seed;
            public Root Parent;
            public float Fork;
            public readonly Vector3[] Vertices=new Vector3[Steps*Sides];
            public readonly Vector3[] Normals=new Vector3[Steps*Sides];
        }
        readonly struct Plane
        {
            public readonly Transform Body;
            public readonly Renderer Skin;
            public Plane(Transform body,Renderer skin){Body=body;Skin=skin;}
        }
        sealed class Patch
        {
            public float Delay,Seed;
            public Vector3 At;
            public Plane Earth,Dust,Thorns;
            public Root[] Roots;
            public Mesh Leaves;
            public Renderer LeafSkin;
            public readonly Vector3[] LeafVertices=new Vector3[18*5];
            public readonly Vector3[] LeafNormals=new Vector3[18*5];
        }

        readonly List<Patch> patches=new();
        readonly List<Material> owned=new();
        MaterialPropertyBlock props;
        bool rewardMode;
        Plane reward;
        Vector3 rewardAt;
        float start;
        Quaternion facing;

        public static ForestReclaimSignature Play(Transform parent,IReadOnlyList<Vector3> hits)
        {
            var shader=Resources.Load<Shader>("ForestReclaimSignature");
            if(!shader||!shader.isSupported)return null;
            // An empty enemy field is a completed cast with no affected tiles.
            var fx=New(parent,"Signature: Forest Reclaim");
            fx.Make(shader,hits);
            return fx;
        }

        public static void Reward(Transform parent,Vector3 at)
        {
            var sh=Resources.Load<Shader>("ForestReclaimSignature");
            if(!sh||!sh.isSupported)return;
            var fx=New(parent,"Forest Reclaim: confirmed fertilizer");
            fx.rewardMode=true;
            fx.rewardAt=at;
            fx.reward=fx.Quad("Emerald seeds",fx.Mat(sh,4,3037,"forest-thorn-grain"),fx.facing);
            fx.Sample(0);
        }

        static ForestReclaimSignature New(Transform parent,string label)
        {
            var fx=new GameObject(label).AddComponent<ForestReclaimSignature>();
            fx.transform.SetParent(parent,true);
            fx.props=new MaterialPropertyBlock();
            fx.start=Time.unscaledTime;
            fx.facing=Camera.main?Camera.main.transform.rotation:Quaternion.Euler(55,0,0);
            return fx;
        }

        Material Mat(Shader shader,int mode,int queue,string sprite=null)
        {
            var m=new Material(shader){renderQueue=queue};
            m.SetFloat("_Mode",mode);
            if(mode==0)m.SetFloat("_Depth",1);
            if(sprite!=null)m.SetTexture("_LayerTex",Resources.Load<Texture2D>("SpellFx/"+sprite));
            owned.Add(m);return m;
        }

        Plane Quad(string name,Material mat,Quaternion q)
        {
            var go=GameObject.CreatePrimitive(PrimitiveType.Quad);go.name=name;
            if(go.TryGetComponent<Collider>(out var collider))collider.enabled=false;
            go.transform.SetParent(transform,false);go.transform.rotation=q;
            var r=go.GetComponent<Renderer>();r.sharedMaterial=mat;
            r.shadowCastingMode=ShadowCastingMode.Off;r.receiveShadows=false;
            return new Plane(go.transform,r);
        }

        Root Tube(Material bark,Vector3 position,float angle,float length,float curl,float seed,Root parent=null,float fork=0)
        {
            var o=new GameObject("Curved bark and briar");
            o.transform.SetParent(transform,false);o.transform.position=position;
            var root=new Root{Mesh=new Mesh{name="Forest Reclaim dynamic root"},Direction=angle,Length=length,Curl=curl,Seed=seed,Parent=parent,Fork=fork};
            root.Mesh.MarkDynamic();
            root.Mesh.vertices=root.Vertices;
            var uv=new Vector2[Steps*Sides];var triangles=new int[(Steps-1)*Sides*6];int n=0;
            for(int k=0;k<Steps;k++)
                for(int j=0;j<Sides;j++)
                {
                    int i=k*Sides+j;
                    uv[i]=new Vector2((float)j/Sides,(float)k/(Steps-1));
                    if(k==Steps-1) continue;
                    int next=k*Sides+(j+1)%Sides;
                    triangles[n++]=i;triangles[n++]=next;triangles[n++]=i+Sides;
                    triangles[n++]=next;triangles[n++]=next+Sides;triangles[n++]=i+Sides;
                }
            root.Mesh.uv=uv;root.Mesh.triangles=triangles;
            root.Mesh.bounds=new Bounds(Up*.37f,new Vector3(3.3f,2.1f,3.3f));
            o.AddComponent<MeshFilter>().sharedMesh=root.Mesh;
            root.Renderer=o.AddComponent<MeshRenderer>();root.Renderer.sharedMaterial=bark;
            root.Renderer.shadowCastingMode=ShadowCastingMode.Off;
            return root;
        }


        void Foliage(Patch patch,Material leaf)
        {
            var host=new GameObject("Green and amber briar leaves");
            host.transform.SetParent(transform,false);host.transform.position=patch.At;
            patch.Leaves=new Mesh{name="Articulated broadleaf canopy"};
            patch.Leaves.MarkDynamic();
            var temps=new Vector2[patch.LeafVertices.Length];
            var fan=new List<int>();
            for(int i=0;i<18;i++)
            {
                int b=i*5;
                temps[b]=new Vector2(.50f,0);
                temps[b+1]=new Vector2(0,.48f);
                temps[b+2]=new Vector2(.50f,.60f);
                temps[b+3]=new Vector2(1,.48f);
                temps[b+4]=new Vector2(.50f,1f);
                fan.AddRange(new[]{b,b+2,b+1,b,b+3,b+2,b+1,b+2,b+4,b+4,b+2,b+3});
            }
            patch.Leaves.vertices=patch.LeafVertices;
            patch.Leaves.uv=temps;patch.Leaves.SetTriangles(fan,0);
            patch.Leaves.bounds=new Bounds(Up*.55f,new Vector3(3.8f,2.6f,3.8f));
            host.AddComponent<MeshFilter>().sharedMesh=patch.Leaves;
            patch.LeafSkin=host.AddComponent<MeshRenderer>();patch.LeafSkin.sharedMaterial=leaf;
            patch.LeafSkin.shadowCastingMode=ShadowCastingMode.Off;
        }

        void LeafMotion(Patch patch,float age,float grow,float life)
        {
            patch.LeafSkin.enabled=grow>.12f && life>.004f;
            if(!patch.LeafSkin.enabled)return;
            for(int i=0;i<18;i++){
                var branch=patch.Roots[3+i%6];
                float key=patch.Seed*1.49f+i*4.72f;
                float where=.29f+.18f*(i/6);
                float appear=SmoothStep(0,1,InverseLerp(.63f+(i%6)*.041f,1.32f+(i%6)*.031f,age));
                Vector3 basePoint=Curve(branch,where);
                float angle=key+.16f*Sin(age*4+key);
                Vector3 forward=new Vector3(Cos(angle),.32f+.39f*Sin(key)*appear,Sin(angle)).normalized;
                Vector3 cross=Vector3.Cross(Up,forward).normalized;
                Vector3 normal=Vector3.Cross(forward,cross).normalized;
                float length=(.17f+.18f*Abs(Sin(key)))*appear*life;
                float width=(.052f+.039f*Abs(Cos(key)))*appear*life;
                basePoint+=Up*(.027f*Sin(age*6+i));
                if(age>1.58f && i%5==0){
                    float drift=SmoothStep(0,1,InverseLerp(1.58f,2.94f,age));
                    basePoint+=new Vector3(forward.x*.65f,.26f,-forward.z*.49f)*drift;
                }
                int j=i*5;
                patch.LeafVertices[j]=basePoint;
                patch.LeafVertices[j+1]=basePoint+forward*(length*.48f)-cross*width;
                patch.LeafVertices[j+2]=basePoint+forward*(length*.60f)+normal*(width*.38f);
                patch.LeafVertices[j+3]=basePoint+forward*(length*.48f)+cross*width;
                patch.LeafVertices[j+4]=basePoint+forward*length-normal*(width*.27f);
                for(int q=0;q<5;q++)patch.LeafNormals[j+q]=normal;
            }
            patch.Leaves.vertices=patch.LeafVertices;patch.Leaves.normals=patch.LeafNormals;
            patch.Leaves.bounds=new Bounds(Up*.55f,new Vector3(3.8f,2.6f,3.8f));
            Set(patch.LeafSkin,age,life,grow,patch.Seed);
        }

        void Make(Shader shader,IReadOnlyList<Vector3> hits)
        {
            var bark=Mat(shader,0,3031);
            var crack=Mat(shader,1,3030);
            var mist=Mat(shader,2,3033,"forest-roots-silhouette");
            var thorns=Mat(shader,3,3035,"forest-thorn-grain");
            var leaf=Mat(shader,5,3032);
            var ground=Quaternion.Euler(90,0,0);
            for(int i=0;i<hits.Count;i++)
            {
                var a=hits[i];float key=i+1;
                var p=new Patch{At=a,Seed=key,Delay=(i%4)*.079f,Earth=Quad("Soil splits",crack,ground),
                    Dust=Quad("Effekseer rooted ink",mist,facing),Thorns=Quad("Effekseer briar embers",thorns,facing),Roots=new Root[9]};
                for(int j=0;j<3;j++){
                    float heading=j*2.0944f+Sin(key*1.72f)*.56f;
                    p.Roots[j]=Tube(bark,a,heading,1.11f+.118f*Cos(key+j*3.71f),j%2==0?1f:-1f,key+j*1.37f);
                }
                for(int j=0;j<6;j++){
                    var stem=p.Roots[j%3];
                    float fork=j<3?.40f:.63f;
                    float angle=stem.Direction+stem.Curl*2.29f*fork+(j<3?1.65f:-1.67f);
                    p.Roots[j+3]=Tube(bark,a,angle,.29f+.19f*Abs(Sin(j+key)),j%2==0?1f:-1f,key+j*1.73f,stem,fork);
                }
                Foliage(p,leaf);
                patches.Add(p);
            }
            Sample(0);
        }

        static Vector3 Curve(Root r,float t)
        {
            if(r.Parent!=null){
                Vector3 from=Curve(r.Parent,r.Fork);
                float angle=r.Direction+r.Curl*(.52f*t+.16f*Sin(7*t+r.Seed)*t);
                float branchReach=r.Length*t;
                return from+new Vector3(Cos(angle)*branchReach,.17f*t+.15f*Sin(PI*t*.81f),Sin(angle)*branchReach);
            }
            float a=r.Direction+r.Curl*(t*2.68f+.14f*Sin(18*t+r.Seed)*t);
            float d=Lerp(r.Length,.365f,SmoothStep(0,1,t))+.058f*Sin(16*t+r.Seed)*t;
            float h=-.092f+.83f*Pow(Sin(t*PI*.79f),1.80f)+.027f*Sin(t*19+r.Seed)*t;
            return new Vector3(Cos(a)*d,h,Sin(a)*d);
        }

        void Shape(Root root,float grow,float life,float age)
        {
            root.Renderer.enabled=grow>.001f&&life>.003f;
            if(!root.Renderer.enabled)return;
            for(int k=0;k<Steps;k++)
            {
                float u=k/(Steps-1f), t=u*grow;
                Vector3 pos=Curve(root,t);
                Vector3 tangent=(Curve(root,Min(1,t+.01f))-Curve(root,Max(0,t-.01f))).normalized;
                Vector3 side=Vector3.Cross(Up,tangent).normalized;
                Vector3 normal=Vector3.Cross(tangent,side).normalized;
                float radius=(root.Parent==null?(.145f+.043f*Cos(root.Seed)):(.045f+.028f*Cos(root.Seed)))*Pow(1-.94f*t,1.07f)*Lerp(.19f,1,life);
                radius*=1-.91f*SmoothStep(0,1,InverseLerp(.82f,1,u));
                for(int j=0;j<Sides;j++)
                {
                    float a=j*2*PI/Sides;
                    Vector3 rel=side*Cos(a)+normal*Sin(a);
                    int v=k*Sides+j;
                    root.Vertices[v]=pos+rel*radius*(1+.13f*Sin(3*a+18*t+root.Seed));
                    root.Normals[v]=rel;
                }
            }
            root.Mesh.vertices=root.Vertices;root.Mesh.normals=root.Normals;
            root.Mesh.bounds=new Bounds(Up*.37f,new Vector3(3.3f,2.1f,3.3f));
            Set(root.Renderer,age,life,grow,root.Seed);
        }

        void Set(Renderer r,float time,float alpha,float progress,float seed)
        {
            props.Clear();
            props.SetVector("_Forest",new Vector4(time,alpha,progress,seed));
            r.SetPropertyBlock(props);
        }

        public void Sample(float t)
        {
            if(rewardMode){
                float u=Clamp01(t/1.04f), alpha=SmoothStep(0,1,InverseLerp(.003f,.17f,t))*(1-SmoothStep(0,1,InverseLerp(.45f,1.04f,t)));
                reward.Body.position=rewardAt+Up*(.64f*u);
                reward.Body.localScale=Vector3.one*(.71f+.92f*u);
                Set(reward.Skin,t,alpha,u,1);return;
            }
            foreach(var p in patches)
            {
                float age=t-p.Delay;
                float soil=SmoothStep(0,1,InverseLerp(.02f,.31f,age))*(1-SmoothStep(0,1,InverseLerp(1.49f,3.03f,age)));
                float life=1-SmoothStep(0,1,InverseLerp(1.93f,3.05f,age));
                float grow=SmoothStep(0,1,InverseLerp(.21f,1.02f,age));
                float wound=SmoothStep(0,1,InverseLerp(.74f,.91f,age))*(1-SmoothStep(0,1,InverseLerp(1.38f,2.40f,age)));
                p.Earth.Body.position=p.At+Up*.025f;p.Earth.Body.localScale=Vector3.one*2.54f;
                Set(p.Earth.Skin,age,soil,grow,p.Seed);
                p.Dust.Body.position=p.At+Up*(.17f+.17f*grow);
                p.Dust.Body.localScale=Vector3.one*(2.27f-.16f*grow);
                Set(p.Dust.Skin,age,soil*.75f,InverseLerp(.07f,1.85f,age),p.Seed);
                p.Thorns.Body.position=p.At+Up*(.25f+.32f*wound);
                p.Thorns.Body.localScale=Vector3.one*(1.23f+.42f*wound);
                Set(p.Thorns.Skin,age,wound,InverseLerp(.74f,2.31f,age),p.Seed);
                for(int j=0;j<p.Roots.Length;j++)
                {
                    float startAt=j<3?.20f+j*.10f:.72f+(j-3)*.062f;
                    float finishAt=j<3?.98f+j*.08f:1.39f+(j-3)*.043f;
                    Shape(p.Roots[j],SmoothStep(0,1,InverseLerp(startAt,finishAt,age)),life,age);
                }
                LeafMotion(p,age,grow,life);
            }
        }

        void Update(){float t=Time.unscaledTime-start;if(t>(rewardMode?1.15f:Duration+ .24f))Destroy(gameObject);else Sample(t);}
        void OnDestroy()
        {
            foreach(var group in patches){
                foreach(var root in group.Roots)
                    if(Application.isPlaying)Destroy(root.Mesh);else DestroyImmediate(root.Mesh);
                if(Application.isPlaying)Destroy(group.Leaves);else DestroyImmediate(group.Leaves);
            }
            foreach(var m in owned)
                if(Application.isPlaying)Destroy(m);else DestroyImmediate(m);
        }
    }
}
