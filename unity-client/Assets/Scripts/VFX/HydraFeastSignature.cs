using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed partial class HydraFeastSignature : MonoBehaviour
    {
        public const string CardId="dec11-grn-hydra-carrion-feast";
        public const float Duration=3.79f;
        const int Rings=19,Sides=12;
        static readonly Vector3 Up=Vector3.up;
        public readonly struct Hit
        {
            public readonly Vector3 At;
            public readonly bool Guarded;
            public Hit(Vector3 at,bool guarded){At=at;Guarded=guarded;}
        }

        // Play only when the choice resolves; the first click has no SPELL_CAST event.
        public static int Collect(IReadOnlyList<GameEventDto> events,int index,Func<string,Vector3?> enemy,List<Hit> hits)
        {
            var cast=events[index];
            if(cast?.type!="SPELL_CAST" || cast.cardId!=CardId)return 0;
            int consumed=0;
            var seen=new HashSet<string>();
            for(int i=index+1;i<events.Count;i++){
                var e=events[i]; if(e==null)continue;
                if(e.type=="SPELL_CAST"||e.type=="CARD_PLAYED"||e.type=="TURN_ENDED"||
                    e.type=="TURN_STARTED"||e.type=="ABILITY_ACTIVATED")break;
                if(consumed==0 && e.type=="GRAVEYARD_UPDATED"&&e.playerId==cast.playerId)
                    consumed=e.removedCardIds?.Count??0;
                if(e.type!="DAMAGE_DEALT"||e.target?.kind!="MINION"||e.sourcePlayerId!=cast.playerId||
                    e.sourceCardId!=CardId||e.sourceInstanceId!=cast.instanceId||
                    (e.amount<=0&&e.armorAbsorbed<=0))continue;
                var id=e.target.instanceId??e.targetInstanceId??e.targetId;
                if(string.IsNullOrEmpty(id)||!seen.Add(id))continue;
                var target=enemy(id);
                if(target.HasValue)hits.Add(new Hit(target.Value,e.amount<=0&&e.armorAbsorbed>0));
            }
            if(consumed==0)hits.Clear();
            return consumed;
        }

        readonly struct Part
        {
            public readonly Transform Anchor;public readonly Renderer Renderer;
            public Part(Transform a,Renderer r){Anchor=a;Renderer=r;}
        }
        sealed class Head
        {
            public Transform Skull,Jaw;
            public Mesh Neck;
            public readonly Transform[] Scutes=new Transform[8];
            public Renderer NeckSkin;
            public Vector3 Goal,Perch,Base;
            public float Delay,Angle;
            public readonly Vector3[] Vertices=new Vector3[Rings*Sides];
            public readonly Vector3[] Normals=new Vector3[Rings*Sides];
        }
        sealed class Impact
        {
            public Hit Hit;public Part Break,Rust;
            public float Delay;
        }
        readonly List<Mesh> meshes=new();
        readonly List<Material> materials=new();
        readonly List<Renderer> creatures=new();
        readonly List<Impact> impacts=new();
        readonly List<Head> heads=new();
        readonly List<Part> wisps=new();
        Part soil,vapor,lowMist;
        readonly List<Part> slabs=new();
        MaterialPropertyBlock props;
        Quaternion camera;
        Vector3 grave,den;
        float start,dir,force;

        public static HydraFeastSignature Play(Transform parent,Vector3 grave,Vector3 den,bool opponent,int removed,IReadOnlyList<Hit> hits)
        {
            var shader=Resources.Load<Shader>("HydraFeastSignature");
            if(!shader||!shader.isSupported||removed<=0)return null;
            var fx=new GameObject("Signature: Hydra Carrion Feast").AddComponent<HydraFeastSignature>();
            fx.transform.SetParent(parent,true);
            fx.Build(shader,grave,den,opponent,removed,hits);
            return fx;
        }

        Material Surface(Shader s,int mode,int queue,Color c,string atlas=null)
        {
            var m=new Material(s){renderQueue=queue};
            m.SetFloat("_Mode",mode); m.SetColor("_Hue",c);
            if(mode<=2||mode==8)m.SetFloat("_Depth",1);
            if(atlas!=null)m.SetTexture("_Atlas",Resources.Load<Texture2D>("SpellFx/"+atlas));
            materials.Add(m);return m;
        }
        Transform Node(string name,Transform parent,Vector3 p)
        {
            var o=new GameObject(name);o.transform.SetParent(parent,false);o.transform.localPosition=p;return o.transform;
        }
        Part Form(string name,Transform parent,PrimitiveType type,Material m,Vector3 pos,Vector3 size,Quaternion q,bool body=false)
        {
            var o=GameObject.CreatePrimitive(type);o.name=name;
            if(o.TryGetComponent<Collider>(out var col))col.enabled=false;
            o.transform.SetParent(parent,false);o.transform.localPosition=pos;o.transform.localRotation=q;o.transform.localScale=size;
            var r=o.GetComponent<Renderer>();r.sharedMaterial=m;r.shadowCastingMode=ShadowCastingMode.Off;r.receiveShadows=false;
            if(body)creatures.Add(r);
            return new Part(o.transform,r);
        }
        Part RenderMesh(string name,Transform parent,Mesh mesh,Material m)
        {
            var o=Node(name,parent,Vector3.zero);o.gameObject.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=o.gameObject.AddComponent<MeshRenderer>();r.sharedMaterial=m;r.shadowCastingMode=ShadowCastingMode.Off;
            meshes.Add(mesh);creatures.Add(r);
            return new Part(o,r);
        }

        static Mesh CylinderMesh(int rings,int sides,Vector3[] vertices,Vector3[] normals,bool dynamic)
        {
            var tri=new int[(rings-1)*sides*6];var uv=new Vector2[rings*sides];int index=0;
            for(int i=0;i<rings;i++)for(int j=0;j<sides;j++){
                int a=i*sides+j;
                uv[a]=new Vector2((float)j/sides,(float)i/(rings-1));
                if(i==rings-1)continue;
                int b=i*sides+(j+1)%sides;
                tri[index++]=a;tri[index++]=b;tri[index++]=a+sides;
                tri[index++]=b;tri[index++]=b+sides;tri[index++]=a+sides;
            }
            var mesh=new Mesh();
            if(dynamic)mesh.MarkDynamic();
            mesh.vertices=vertices;mesh.normals=normals;mesh.uv=uv;mesh.triangles=tri;mesh.RecalculateBounds();return mesh;
        }

        // Tapered elliptical contour along the skull: broad rear cheek, recessed eye ridge, then blunt muzzle.
        void SkullMass(Transform parent,Material scale,Material bone,Material eye,Material mouth,int seed)
        {
            float[] z={-.46f,-.39f,-.28f,-.12f,.055f,.28f,.52f,.63f};
            float[] w={.02f,.28f,.365f,.336f,.246f,.185f,.126f,.018f};
            float[] h={.03f,.236f,.302f,.258f,.202f,.151f,.106f,.026f};
            const int sides=16;
            var v=new Vector3[z.Length*sides];var n=new Vector3[v.Length];
            for(int k=0;k<z.Length;k++)for(int j=0;j<sides;j++){
                float a=2*PI*j/sides;int i=k*sides+j;
                float shaping=1+.088f*Cos(4*a+seed*.16f)+.033f*Sin(a*7+k*.35f);
                v[i]=new Vector3(Cos(a)*w[k]*shaping,Sin(a)*h[k]+.055f+.057f*Cos(PI*k/z.Length),z[k]);
                n[i]=new Vector3(Cos(a)*.80f,Sin(a),k==0?-.7f:(k==z.Length-1?.7f:0)).normalized;
            }
            RenderMesh("Carved scale-plated skull",parent,CylinderMesh(z.Length,sides,v,n,false),scale);
            foreach(float side in new[]{-1f,1f}){
                Horn(parent,bone,new Vector3(side*.248f,.238f,-.23f),
                    new Vector3(side*.288f,.162f,.295f),.127f,.10f);
                Horn(parent,scale,new Vector3(side*.315f,.078f,-.23f),
                    new Vector3(side*.235f,-.075f,.349f),.104f,.044f);
                Horn(parent,bone,new Vector3(side*.18f,.125f,.357f),new Vector3(side*.08f,.086f,.611f),.049f,.023f);
                Form("Inset ember eye",parent,PrimitiveType.Sphere,eye,new Vector3(side*.283f,.129f,.134f),new Vector3(.069f,.045f,.102f),Quaternion.identity,true);
                Form("Nostril notch",parent,PrimitiveType.Sphere,mouth,new Vector3(side*.128f,.121f,.445f),new Vector3(.077f,.048f,.09f),Quaternion.Euler(27,side*15,0),true);
                Horn(parent,bone,new Vector3(side*.247f,.217f,-.22f),new Vector3(side*.42f,.55f,-.75f),.112f,.22f);
                Horn(parent,bone,new Vector3(side*.296f,.05f,-.23f),new Vector3(side*.53f,.13f,-.57f),.077f,.09f);
                for(int j=0;j<3;j++)
                    Horn(parent,bone,new Vector3(side*(.194f-.018f*j),-.076f,.19f+j*.118f),
                        new Vector3(side*(.181f-.018f*j),-.213f-j*.01f,.215f+j*.107f),.034f,.027f);
            }
            Horn(parent,bone,new Vector3(0,.285f,-.26f),new Vector3(0,.494f,-.63f),.084f,.105f);
        }

        void Horn(Transform host,Material shell,Vector3 a,Vector3 b,float radius,float bend)
        {
            const int N=8,M=9;
            var v=new Vector3[N*M];var n=new Vector3[v.Length];
            Vector3 d=(b-a).normalized;
            Vector3 side=Vector3.Cross(d,Abs(d.y)<.9f?Up:Vector3.right).normalized;
            Vector3 ortho=Vector3.Cross(d,side);
            for(int k=0;k<N;k++)for(int j=0;j<M;j++){
                float u=k/(N-1f),phi=2*PI*j/M;
                Vector3 radial=side*Cos(phi)+ortho*Sin(phi);
                float r=radius*Pow(Max(.005f,1-u),.86f)*(1+.11f*Sin(u*40));
                int at=k*M+j;
                v[at]=Vector3.Lerp(a,b,u)+Up*(bend*Sin(PI*u))+radial*r;
                n[at]=radial;
            }
            RenderMesh("Swept ridged horn",host,CylinderMesh(N,M,v,n,false),shell);
        }

        void Build(Shader shader,Vector3 from,Vector3 center,bool enemy,int removed,IReadOnlyList<Hit> hits)
        {
            props=new MaterialPropertyBlock();
            camera=Camera.main?Camera.main.transform.rotation:Quaternion.Euler(56,0,0);
            grave=from;den=center;dir=enemy?-1:1;force=Sqrt(Clamp01(removed/12f));start=Time.unscaledTime;
            var flat=Quaternion.Euler(90,0,0);
            var scale=Surface(shader,0,3033,new Color(.145f,.25f,.162f));
            var rib=Surface(shader,1,3034,new Color(.42f,.39f,.23f));
            var eye=Surface(shader,2,3034,new Color(.67f,.93f,.24f));
            var mouth=Surface(shader,1,3033,new Color(.085f,.034f,.027f));
            var floor=Surface(shader,3,3030,new Color(.19f,.43f,.09f));
            var haze=Surface(shader,4,3032,new Color(.25f,.52f,.28f),"hydra-feast-ash");
            var flux=Surface(shader,5,3038,new Color(.63f,.92f,.24f));
            var crush=Surface(shader,6,3036,new Color(.36f,.66f,.19f));
            var spark=Surface(shader,7,3038,new Color(.67f,.79f,.26f),"hydra-feast-thorn");
            soil=Form("Grave fissure",transform,PrimitiveType.Quad,floor,den,Vector3.one,flat);
            var shale=Surface(shader,8,3032,new Color(.28f,.33f,.17f));
            for(int j=0;j<7;j++)
                slabs.Add(Form("Dislodged grave paving",transform,PrimitiveType.Sphere,shale,den,Vector3.one,Quaternion.identity));
            lowMist=Form("Low drifting crypt silt",transform,PrimitiveType.Quad,haze,den,Vector3.one,camera);
            vapor=Form("Effekseer bog vapor",transform,PrimitiveType.Quad,haze,den,Vector3.one,camera);
            for(int k=0;k<Min(removed,9);k++)
                wisps.Add(Form("Confirmed exiled Hydra wisp",transform,PrimitiveType.Quad,flux,grave,Vector3.one,camera));

            // Stable left-to-right zones keep the three snake silhouettes separated.
            var ordered=new List<Hit>(hits);ordered.Sort((a,b)=>a.At.x.CompareTo(b.At.x));
            for(int j=0;j<ordered.Count;j++){
                var h=ordered[j];
                var x=new Impact{Hit=h,Delay=ordered.Count==1?0:(j==ordered.Count/2?0:(j<ordered.Count/2?.12f:.22f))};
                x.Break=Form("Ground split under confirmed strike",transform,PrimitiveType.Quad,crush,h.At,Vector3.one,flat);
                x.Rust=Form("Effekseer impact sediments",transform,PrimitiveType.Quad,spark,h.At,Vector3.one,camera);
                impacts.Add(x);
            }
            int count=3;
            for(int k=0;k<count;k++)
            {
                float lane=(k-1)*1.06f;
                var goal=ordered.Count>0?ordered[ordered.Count==1?0:RoundToInt((ordered.Count-1)*k/2f)].At:den;
                var head=new Head{Base=den+new Vector3(lane*.58f,-.39f,-dir*.23f),Perch=den+new Vector3(lane,1.32f+.36f*(k==1?1:0)-.15f*(k==2?1:0),dir*(.27f+(k==2?.29f:0))),
                    Goal=goal,Angle=k-1,Delay=k==1?0:(k==0?.12f:.22f)};
                head.Neck=CylinderMesh(Rings,Sides,head.Vertices,head.Normals,true);
                head.NeckSkin=RenderMesh("Articulated serpentine neck",transform,head.Neck,scale).Renderer;
                head.Skull=Node("Hydra head "+k,transform,head.Perch);
                SkullMass(head.Skull,scale,rib,eye,mouth,k);
                head.Jaw=Node("Jointed lower jaw",head.Skull,new Vector3(0,-.13f,-.14f));
                Form("Jaw scales",head.Jaw,PrimitiveType.Sphere,scale,new Vector3(0,-.028f,.34f),new Vector3(.435f,.132f,.64f),Quaternion.identity,true);
                Form("Dark palate",head.Jaw,PrimitiveType.Sphere,mouth,new Vector3(0,.026f,.31f),new Vector3(.32f,.065f,.51f),Quaternion.identity,true);
                for(int j=0;j<2;j++)foreach(float sign in new[]{-1f,1f})
                    Horn(head.Jaw,rib,new Vector3(sign*.16f,.019f,.38f+j*.112f),
                        new Vector3(sign*.156f,.133f,.41f+j*.105f),.037f,.021f);
                for(int j=0;j<head.Scutes.Length;j++){
                    var plate=Form("Overlapping keel plate",transform,PrimitiveType.Sphere,rib,Vector3.zero,Vector3.one,Quaternion.identity,true);
                    head.Scutes[j]=plate.Anchor;
                }
                heads.Add(head);
            }
            Sample(0);
        }

        void Paint(Renderer r,float t,float amount,float u,float key,Color? hue=null)
        {
            props.Clear();props.SetVector("_Hydra",new Vector4(t,amount,u,key));
            if(hue.HasValue)props.SetColor("_Hue",hue.Value);
            r.SetPropertyBlock(props);
        }
        static Vector3 Bezier(Vector3 a,Vector3 b,Vector3 c,Vector3 d,float t)
        {
            float k=1-t;
            return k*k*k*a+3*k*k*t*b+3*k*t*t*c+t*t*t*d;
        }
        void Pose(Head h,float t,float rise,float fall,float strike,bool hasHits)
        {
            float life=rise*(1-fall);
                        float coil=SmoothStep(0,1,InverseLerp(1.07f,1.52f,t))*(1-SmoothStep(0,1,InverseLerp(1.50f,1.78f,t)));
            float settle=Max(0,t-2.02f);
            float rebound=Sin(settle*13.3f)*Exp(-settle*6.5f)*SmoothStep(0,1,InverseLerp(2.03f,2.22f,t));
            var gathered=h.Perch+new Vector3(h.Angle*.19f*Sin(t*4.5f+h.Angle*.91f)-h.Angle*.22f*coil,
                coil*.17f+rebound*.16f,-dir*(.41f*coil+.11f*Sin(t*3+h.Angle)));
            var aimed=Vector3.Lerp(gathered,h.Goal+Up*.49f-Vector3.forward*dir*.16f,strike);
            aimed.x+=h.Angle*strike*.12f;
            aimed.y+=Sin(t*5+h.Angle*1.5f)*.09f*(1-strike);
            var tip=Vector3.Lerp(h.Base,aimed,life);
            Vector3 forward=Vector3.Lerp(new Vector3(h.Angle*.68f,-.19f,dir*-.71f),h.Goal+Up*.08f-tip,
                hasHits?strike*.97f:0);
            if(forward.sqrMagnitude<.01f)forward=new Vector3(0,0,dir);
            h.Skull.position=tip;h.Skull.rotation=Quaternion.LookRotation(forward.normalized,Up);
            h.Skull.localScale=Vector3.one*(.11f+life*(.66f+.14f*force));
            h.Skull.gameObject.SetActive(life>.015f);
            float roar=SmoothStep(0,1,InverseLerp(1.01f,1.46f,t))*(1-SmoothStep(0,1,InverseLerp(1.52f,1.93f,t)));
            float clamp=SmoothStep(0,1,InverseLerp(1.77f,1.94f,t))*(1-SmoothStep(0,1,InverseLerp(2.07f,2.22f,t)));
            h.Jaw.localRotation=Quaternion.Euler(4.5f+37*roar*(1-.91f*clamp)+7*Abs(rebound),0,0);
            Vector3 a=h.Base,b=h.Base+Up*(.53f*life)-Vector3.forward*(dir*.50f*life);
            Vector3 c=tip-h.Skull.forward*(.71f*life)+new Vector3(-h.Angle*.28f, -.19f,0);
            Vector3 d=tip-h.Skull.forward*.26f;
            h.NeckSkin.enabled=life>.012f;
            foreach(var plate in h.Scutes)plate.gameObject.SetActive(life>.026f);
            if(!h.NeckSkin.enabled)return;
            for(int j=0;j<h.Scutes.Length;j++)
            {
                float f=.22f+j*.092f;
                Vector3 here=Bezier(a,b,c,d,f);
                Vector3 along=(Bezier(a,b,c,d,f+.014f)-Bezier(a,b,c,d,f-.014f)).normalized;
                Vector3 back=Vector3.ProjectOnPlane(-Vector3.forward*dir,along).normalized;
                if(back.sqrMagnitude<.002f)back=Vector3.up;
                float radius=Lerp(.34f,.19f,f)*life;
                var p=h.Scutes[j];
                p.position=here+back*(radius*.80f);
                p.rotation=Quaternion.LookRotation(along,back)*Quaternion.Euler(17,0,0);
                p.localScale=new Vector3(radius*1.23f,radius*.59f,radius*1.82f);
            }
            for(int k=0;k<Rings;k++)
            {
                float u=(float)k/(Rings-1);
                var pos=Bezier(a,b,c,d,u);
                var tangent=(Bezier(a,b,c,d,Min(1,u+.01f))-Bezier(a,b,c,d,Max(0,u-.01f))).normalized;
                var side=Vector3.Cross(tangent,Vector3.forward).normalized;
                if(side.sqrMagnitude<.2f)side=Vector3.right;
                var normal=Vector3.Cross(tangent,side).normalized;
                float radius=Lerp(.34f,.185f,u)*life*(.93f+.088f*Sin(u*44-t*6));
                for(int j=0;j<Sides;j++)
                {
                    float angle=2*PI*j/Sides;int v=k*Sides+j;
                    var rel=side*Cos(angle)+normal*Sin(angle);
                    h.Vertices[v]=pos+rel*radius;
                    h.Normals[v]=rel;
                }
            }
            h.Neck.vertices=h.Vertices;h.Neck.normals=h.Normals;
            h.Neck.bounds=new Bounds(den+Up*.7f,new Vector3(16,6,13));
        }

        public void Sample(float t)
        {
            if(onslaught){SampleOnslaught(t);return;}
            float fog=SmoothStep(0,1,InverseLerp(.18f,.94f,t))*(1-SmoothStep(0,1,InverseLerp(2.24f,3.42f,t)));
            soil.Anchor.position=den+Up*.04f;soil.Anchor.localScale=new Vector3(5.9f+force,3.01f,1);
            Paint(soil.Renderer,t,fog,force,0);
            vapor.Anchor.position=den+Up*.28f;vapor.Anchor.localScale=new Vector3(6.15f,2.56f,1);
                        Paint(vapor.Renderer,t,fog*.83f,InverseLerp(.31f,2.92f,t),0);
            lowMist.Anchor.position=den+Up*.025f-Vector3.forward*.31f;
            lowMist.Anchor.localScale=new Vector3(4.82f,1.16f,1);
            Paint(lowMist.Renderer,t,fog*.71f,InverseLerp(.35f,2.89f,t),0);
            float raise=SmoothStep(0,1,InverseLerp(.57f,1.10f,t));
            float crumble=SmoothStep(0,1,InverseLerp(1.39f,2.41f,t));
            for(int j=0;j<slabs.Count;j++){
                var piece=slabs[j];
                float a=j*2.39996f+.27f,rad=.89f+.40f*Abs(Sin(j*4.73f));
                Vector3 dir3=new Vector3(Cos(a),0,Sin(a)*.72f);
                float size=.41f+.32f*Abs(Sin(j*23.63f));
                piece.Anchor.position=den+dir3*(rad+.31f*crumble)+Up*(-.13f+raise*(.22f+.11f*Sin(j))-.16f*crumble);
                piece.Anchor.rotation=Quaternion.Euler(19+j*13,43*j+crumble*19,28*raise+9*j);
                piece.Anchor.localScale=new Vector3(size,.18f+size*.11f,size*.64f);
                Paint(piece.Renderer,t,raise*(1-crumble),crumble,j);
            }
            for(int j=0;j<wisps.Count;j++){
                var o=wisps[j];float step=t-.04f-j*.068f;
                float u=Clamp01(step/.87f),sweep=SmoothStep(0,1,u);
                Vector3 p=Vector3.Lerp(grave+Up*.10f,den+Up*.25f,sweep)+Up*(Sin(PI*u)*.77f)+Vector3.right*(Sin(u*6+j)*Sin(PI*u)*.41f);
                o.Anchor.position=p;
                o.Anchor.localScale=Vector3.one*(.48f+.19f*force);
                Paint(o.Renderer,t,Sin(PI*u),u,j);
            }
            float appear=SmoothStep(0,1,InverseLerp(.48f,1.23f,t));
            float fade=SmoothStep(0,1,InverseLerp(2.51f,3.63f,t));
            foreach(var h in heads)
            {
                float hitTime=t-h.Delay;
                float strike=impacts.Count==0?0:SmoothStep(0,1,InverseLerp(1.57f,1.90f,hitTime))*
                    (1-SmoothStep(0,1,InverseLerp(1.98f,2.56f,hitTime)));
                Pose(h,hitTime,appear,fade,strike,impacts.Count>0);
            }
            foreach(var r in creatures)Paint(r,t,appear*(1-fade),force,0);
            foreach(var m in impacts)
            {
                var at=m.Hit.At+Up*.073f;
                float age=t-1.97f-m.Delay;
                float u=InverseLerp(0,.98f,age);
                float burst=SmoothStep(0,1,InverseLerp(0,.074f,age))*(1-SmoothStep(0,1,InverseLerp(.34f,.97f,age)));
                Color glow=m.Hit.Guarded?new Color(.94f,.64f,.21f):new Color(.54f,.81f,.24f);
                m.Break.Anchor.position=at;
                m.Break.Anchor.localScale=Vector3.one*((1.23f+.50f*force)*(1+.42f*u));
                Paint(m.Break.Renderer,t,burst,u,m.Delay*32,glow);
                m.Rust.Anchor.position=at+Up*(.13f+.42f*u);
                m.Rust.Anchor.localScale=Vector3.one*(1.48f+.60f*force);
                Paint(m.Rust.Renderer,t,burst,u,m.Delay*32,glow);
            }
        }
        void Update(){float t=Time.unscaledTime-start;if(t>=(onslaught?OnslaughtDuration:Duration))Destroy(gameObject);else Sample(t);}
        void OnDestroy()
        {
            foreach(var m in meshes)if(Application.isPlaying)Destroy(m);else DestroyImmediate(m);
            foreach(var m in materials)if(Application.isPlaying)Destroy(m);else DestroyImmediate(m);
        }
    }
}
