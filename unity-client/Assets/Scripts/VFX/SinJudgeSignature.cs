using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using ArcaneTavern.Cards;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class SinJudgeSignature : MonoBehaviour
    {
        public const string CardId="dec12-black-034";
        public const float Duration=4;
        public const float VerdictAt=1.64f;
        static readonly Color Pardon=new(.38f,1,.75f), Censure=new(1,.31f,.57f), Ivory=new(1,.83f,.49f), Night=new(.67f,.40f,1);
        static readonly Vector3 Up=Vector3.up;
        public readonly struct Victim
        {
            public readonly string Id;
            public readonly Vector3 At;
            public readonly bool Friendly;
            public Victim(string id,Vector3 at,bool friendly){Id=id;At=at;Friendly=friendly;}
        }
        public sealed class Verdict
        {
            public readonly List<Victim> Victims=new();
            public int Healing, Damage, Absorbed;
        }
        public static Verdict Collect(IReadOnlyList<GameEventDto> events,int index,Func<string,string,Vector3?> canMark)
        {
            var r=new Verdict();
            var cast=events[index];
            if(cast?.type!="SPELL_CAST"||cast.cardId!=CardId)return r;
            var seen=new HashSet<string>();
            var ids=new HashSet<string>();
            bool beforeReaction=true;
            for(int i=index+1;i<events.Count;i++)
            {
                var e=events[i];if(e==null)continue;
                if(e.type is "SPELL_CAST" or "CARD_PLAYED" or "ABILITY_ACTIVATED" or "TURN_ENDED" or "TURN_STARTED")break;
                if(!string.IsNullOrEmpty(e.id)&&!ids.Add(e.id))continue;
                if(e.type is "MINION_SUMMONED" or "BATTLECRY_TRIGGERED" or "DAMAGE_DEALT" or "HEALING_DONE" or "HEAL_APPLIED")
                    beforeReaction=false;
                if(beforeReaction&&e.type=="MINION_DIED"&&!string.IsNullOrEmpty(e.instanceId)&&seen.Add(e.instanceId))
                {
                    var at=canMark(e.ownerId,e.instanceId);
                    if(at.HasValue)r.Victims.Add(new Victim(e.instanceId,at.Value,e.ownerId==cast.playerId));
                }
                if(e.target?.kind!="HERO"||e.target.playerId!=cast.playerId||
                    e.sourceCardId!=CardId||e.sourcePlayerId!=cast.playerId)continue;
                if(e.type=="HEALING_DONE")r.Healing+=Max(0,e.amount);
                if(e.type=="DAMAGE_DEALT"&&e.sourceInstanceId==cast.instanceId)
                {
                    r.Damage+=Max(0,e.amount);
                    r.Absorbed+=Max(0,e.armorAbsorbed);
                }
            }
            return r;
        }
        readonly struct Part
        {
            public readonly Transform Tr;public readonly Renderer Draw;
            public Part(Transform tr,Renderer draw){Tr=tr;Draw=draw;}
        }
        sealed class Pan
        {
            public Transform Root;
            public Part Bowl,Filigree,Flame;
            public Renderer[] Chain;
            public Transform[] Links;
            public int Side;
        }
        sealed class Mark
        {
            public Victim Victim;
            public Part Seal,Column,Fragments;
            public float Delay;
        }
        sealed class Ray
        {
            public Part Seal;
            public readonly List<Part> Motes=new();
            public Color Hue;
            public Vector3 From;
            public float Beat;
        }
        readonly List<Mesh> meshes=new();
        readonly List<Material> materials=new();
        readonly List<Renderer> pivots=new(), bronze=new();
        readonly List<Pan> pans=new();
        readonly List<Mark> marks=new();
        readonly List<Ray> reactions=new();
        readonly List<Part> candles=new(),arches=new(),fields=new(),windowLight=new();
        Transform beam,stamp;
        Part field,portrait,seal,flash;
        MaterialPropertyBlock props;
        Quaternion face;
        Vector3 at, hero;
        float began, verdictWeight;

        public static SinJudgeSignature Play(Transform parent,Vector3 center,Vector3 self,Verdict v)
        {
            var shader=Resources.Load<Shader>("SinJudgeSignature");
            if(!shader||!shader.isSupported)return null;
            var fx=new GameObject("Signature: The Sin Judge").AddComponent<SinJudgeSignature>();
            fx.transform.SetParent(parent,true);
            fx.Build(shader,center,self,v);
            return fx;
        }
        Material Matte(Shader s,int layer,int queue,Color hue,string atlas=null)
        {
            var m=new Material(s){renderQueue=queue};
            m.SetFloat("_Layer",layer);m.SetFloat("_Depth",layer<2?1:0);m.SetColor("_Tint",hue);
            if(atlas!=null)m.SetTexture("_Atlas",Resources.Load<Texture2D>("SpellFx/"+atlas));
            materials.Add(m);return m;
        }
        Transform Node(string name,Transform host,Vector3 local)
        {
            var go=new GameObject(name);go.transform.SetParent(host,false);go.transform.localPosition=local;return go.transform;
        }
        Part Plane(string name,Transform host,Material surface,PrimitiveType type=PrimitiveType.Quad)
        {
            var o=GameObject.CreatePrimitive(type);o.name=name;o.transform.SetParent(host,false);
            if(o.TryGetComponent<Collider>(out var c))c.enabled=false;
            var r=o.GetComponent<Renderer>();r.sharedMaterial=surface;r.shadowCastingMode=ShadowCastingMode.Off;
            return new Part(o.transform,r);
        }
        Part Shape(string label,Transform host,Material surface,Mesh mesh)
        {
            var o=Node(label,host,Vector3.zero);
            o.gameObject.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=o.gameObject.AddComponent<MeshRenderer>();r.sharedMaterial=surface;r.shadowCastingMode=ShadowCastingMode.Off;
            return new Part(o,r);
        }
        Mesh Tubing(string name,Func<float,Vector3> curve,float radius,int rings,int sides,Func<float,float> taper=null)
        {
            var mesh=new Mesh{name=name};
            var vert=new Vector3[(rings+1)*(sides+1)];var uv=new Vector2[vert.Length];
            var tris=new List<int>(rings*sides*6);
            for(int i=0;i<=rings;i++)
            {
                float u=i/(float)rings;
                Vector3 p=curve(u),d=(curve(u+.002f)-curve(u-.002f)).normalized;
                Vector3 s=Vector3.Cross(d,Abs(d.y)>.86f?Vector3.right:Up).normalized, n=Vector3.Cross(d,s);
                for(int j=0;j<=sides;j++)
                {
                    int k=i*(sides+1)+j;float a=j*PI*2/sides;
                    vert[k]=p+(s*Cos(a)+n*Sin(a))*radius*(taper?.Invoke(u)??1f);
                    uv[k]=new Vector2(u,j/(float)sides);
                    if(j<sides&&i<rings)tris.AddRange(new[]{k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1});
                }
            }
            mesh.vertices=vert;mesh.uv=uv;mesh.SetTriangles(tris,0);mesh.RecalculateNormals();mesh.RecalculateBounds();meshes.Add(mesh);return mesh;
        }
        Mesh BowlMesh(float radius)
        {
            float[] radii={.004f,.128f,.252f,.357f,.407f,.416f,.404f,.375f,.306f,.17f,.005f};
            float[] ys={-.139f,-.123f,-.106f,-.067f,-.011f,.023f,.054f,.046f,.005f,-.065f,-.073f};
            const int n=54;
            var v=new Vector3[radii.Length*(n+1)];var uv=new Vector2[v.Length];var tri=new List<int>();
            for(int i=0;i<radii.Length;i++)for(int j=0;j<=n;j++)
            {
                float a=j*2*PI/n; int k=i*(n+1)+j;
                float f=radii[i]*(1+.048f*Cos(a*10));
                v[k]=new Vector3(Cos(a)*f,ys[i],Sin(a)*f)*radius;
                uv[k]=new Vector2(j/(float)n,i/(radii.Length-1f));
                if(i<radii.Length-1&&j<n)tri.AddRange(new[]{k,k+n+1,k+1,k+1,k+n+1,k+n+2});
            }
            var m=new Mesh{name="Hammered and scalloped bowl"};m.vertices=v;m.uv=uv;m.SetTriangles(tri,0);
            m.RecalculateNormals();m.RecalculateBounds();meshes.Add(m);return m;
        }
        void Build(Shader shader,Vector3 center,Vector3 self,Verdict v)
        {
            props=new MaterialPropertyBlock();bornInit(center,self,v);
            face=Camera.main?Camera.main.transform.rotation:Quaternion.Euler(54,0,0);
            var brushed=Matte(shader,0,3034,new Color(.63f,.47f,.31f));
            var gilded=Matte(shader,1,3035,new Color(.84f,.66f,.45f));
            var violet=Matte(shader,2,3036,new Color(.59f,.35f,.79f));
            var ground=Matte(shader,3,3027,Night);
            var stained=Matte(shader,4,3029,Night);
            stained.SetTexture("_Atlas",StreamingCardCatalog.GetCardArtTexture(CardId));
            var ring=Matte(shader,5,3040,Night);
            var shade=Matte(shader,6,3038,Night,"shadow");
            var glow=Matte(shader,7,3042,Ivory);
            var ray=Matte(shader,8,3040,Night);
            field=Plane("Courtroom shadow",transform,ground);
            portrait=Plane("Stained glass Judge cameo",transform,stained);
            seal=Plane("Wax seal pressed into stone",transform,ring);
            flash=Plane("Verdict impact",transform,glow);
            beam=Node("Weighing-beam fulcrum",transform,Up*2.28f);
            var metal=BowlMesh(1.08f);
            var collar=Tubing("Coined pan rim",f=>new Vector3(.426f*Cos(f*2*PI),0,.426f*Sin(f*2*PI)),.023f,42,8);
            var link=Tubing("Flattened oval chain link",f=>new Vector3(.023f*Cos(f*2*PI),.048f*Sin(f*2*PI),0),.008f,12,5);
            var hub=Plane("Faceted violet verdict stone",beam,violet,PrimitiveType.Sphere);
            hub.Tr.localScale=new Vector3(.31f,.38f,.19f);pivots.Add(hub.Draw);
            var upright=Plane("Fulcrum shaft",beam,brushed,PrimitiveType.Cylinder);
            upright.Tr.localScale=new Vector3(.096f,.46f,.096f);upright.Tr.localPosition=Up*.35f;pivots.Add(upright.Draw);
            var crown=Shape("Open trefoil crown",beam,gilded, Tubing("Looped filigree around stone",f=>
            {
                float a=f*2*PI,r=.28f+.06f*Cos(a*3);
                return new Vector3(r*Cos(a),r*Sin(a),-.07f);
            },.028f,55,10));
            pivots.Add(crown.Draw);
            foreach(int direction in new[]{-1,1})
            {
                for(int j=0;j<3;j++)
                {
                    int id=j;
                    var arm=Shape("Chased bronze balance arm",beam,j==1?gilded:brushed,
                        Tubing("Double scrollwork",u=>new Vector3(direction*u*(1.23f+id*.034f),.15f*Sin(u*PI*1.8f)+
                            id*.059f+(id==1?Sin(PI*u*2)*.084f:0),.017f*id),.037f,29,8,u=>1-.46f*Clamp01(u)));
                    pivots.Add(arm.Draw);
                }
                var p=new Pan{Side=direction,Root=Node("Hanging scale pan",transform,Vector3.zero),Links=new Transform[30],Chain=new Renderer[30]};
                p.Bowl=Shape("Engraved bronze dish",p.Root,brushed,metal);
                p.Filigree=Shape("Relief rim catching candlelight",p.Root,gilded,collar);
                p.Filigree.Tr.localPosition=Up*.045f;
                p.Flame=Plane("Weight of the verdict",transform,shade);
                for(int j=0;j<p.Links.Length;j++)
                {
                    var o=Shape("Individual brass chain link",transform,gilded,link);
                    p.Links[j]=o.Tr;p.Chain[j]=o.Draw;
                }
                pans.Add(p);
            }
            stamp=Node("Descending verdict seal",transform,Vector3.zero);
            var plate=Plane("Octagonal wax press housing",stamp,brushed,PrimitiveType.Cylinder);
            plate.Tr.localScale=new Vector3(.91f,.129f,.91f);bronze.Add(plate.Draw);
            var shaft=Plane("Hammered stamp stem",stamp,gilded,PrimitiveType.Cylinder);
            shaft.Tr.localScale=new Vector3(.189f,.385f,.189f);shaft.Tr.localPosition=Up*.51f;bronze.Add(shaft.Draw);
            var weight=Plane("Carved crown on verdict press",stamp,violet,PrimitiveType.Sphere);
            weight.Tr.localScale=new Vector3(.39f,.30f,.39f); weight.Tr.localPosition=Up*.94f;bronze.Add(weight.Draw);
            for(int i=0;i<5;i++)
            {
                var garland=Shape("Rosette inlay on the seal",stamp,gilded,
                    Tubing("Petal engraving",u=>new Vector3((.465f+.013f*Sin(u*PI*10))*Cos(u*PI*2),
                        .049f*i,(.465f+.013f*Cos(u*PI*10))*Sin(u*PI*2)),.012f,35,6));
                bronze.Add(garland.Draw);
            }
            for(int j=0;j<5;j++)
            {
                var arch=Shape("Gothic arches of shadow",transform,j%2==0?gilded:brushed,
                    Tubing("Gothic arch filigree",f=>
                    {
                        float x=(f*2-1)*(.76f+j*.13f);
                        return new Vector3(x,.37f+(1-Pow(Abs(f*2-1),1.31f))*(1.37f+j*.095f),0);
                    },.028f,42,8));
                arches.Add(arch);
            }
            for(int j=0;j<6;j++)windowLight.Add(Plane("Cathedral light beams",transform,ray));
            for(int j=0;j<34;j++)candles.Add(Plane("Falling embers and court dust",transform,glow));
            for(int j=0;j<9;j++)fields.Add(Plane("Quiescent rosette fragments",transform,ray));
            foreach(var x in v.Victims)
            {
                var mark=new Mark{Victim=x,Delay=Abs(x.At.x)*.037f,
                    Seal=Plane("Confirmed sentence on board slot",transform,ring),
                    Column=Plane("Spiritual passage",transform,ray),
                    Fragments=Plane("Cinder of judgement",transform,shade)};
                marks.Add(mark);
            }
            if(v.Healing>0)reactions.Add(BuildReaction(Pardon,2.12f,Max(2,Min(13,v.Healing)),true,ring,glow));
            if(v.Damage>0||v.Absorbed>0)
                reactions.Add(BuildReaction(v.Damage>0?Censure:Ivory,2.56f,Max(2,Min(13,v.Damage+v.Absorbed)),false,ring,glow));
            Sample(0);
        }
        void bornInit(Vector3 center,Vector3 self,Verdict v)
        {
            at=center;hero=self;began=Time.unscaledTime;
            verdictWeight=Clamp((v.Damage+v.Absorbed-v.Healing)/19f,-.9f,.9f);
        }
        Ray BuildReaction(Color hue,float beat,int count,bool friendly,Material ring,Material glow)
        {
            var r=new Ray{Hue=hue,Beat=beat,From=new Vector3(friendly?-.93f:.93f,1.35f,.11f)+at,
                Seal=Plane(friendly?"Caster-only healing seal":"Caster-only backlash seal",transform,ring)};
            for(int j=0;j<count;j++)r.Motes.Add(Plane("Confirmed verdict to caster",transform,glow));
            return r;
        }
        static float Ease(float a,float b,float t)
        {
            float u=InverseLerp(a,b,t);return u*u*u*(u*(u*6-15)+10);
        }
        void Paint(Part p,float t,float a,float stage,float seed,Color? hue=null)=>Paint(p.Draw,t,a,stage,seed,hue);
        void Paint(Renderer r,float t,float a,float stage,float seed,Color? hue=null)
        {
            props.Clear();props.SetVector("_Fx",new Vector4(t,a,stage,seed));
            if(hue.HasValue)props.SetColor("_Tint",hue.Value);
            r.SetPropertyBlock(props);
        }
        public void Sample(float t)
        {
            float appear=Ease(.12f,.91f,t), fade=Ease(3.07f,3.88f,t), life=appear*(1-fade);
            float judge=Ease(1.44f,1.66f,t);
            float decay=Max(0,t-VerdictAt);
            float bob=Sin(decay*11.3f)*Exp(-5.4f*decay)*judge;
            float bang=Ease(VerdictAt-.025f,VerdictAt+.063f,t)*(1-Ease(VerdictAt+.09f,VerdictAt+.39f,t));
            field.Tr.position=at+Up*.047f;field.Tr.rotation=Quaternion.Euler(90,0,0);field.Tr.localScale=new Vector3(9.44f,7.21f,1);
            Paint(field,t,life*.73f,judge,0);
            portrait.Tr.position=at+Up*1.46f+Vector3.forward*.69f;
            portrait.Tr.rotation=face;portrait.Tr.localScale=new Vector3(3.81f,3.69f,1);
                        float reveal=Ease(.46f,.98f,t)*(1-Ease(1.35f,2.12f,t));
            Paint(portrait,t,life*(.53f+.35f*reveal+.17f*bang),judge,0);
            for(int j=0;j<windowLight.Count;j++)
            {
                int side=j<3?-1:1;int n=j%3;
                var shaft=windowLight[j];
                shaft.Tr.position=at+Vector3.forward*(.33f+n*.47f)+new Vector3(side*(1.14f+n*.29f),1.40f,0);
                shaft.Tr.localScale=new Vector3(.32f+.10f*n,2.29f+.09f*n,1);
                shaft.Tr.rotation=face*Quaternion.Euler(0,0,side*(23+n*4));
                Paint(shaft,t,life*(.26f+.43f*reveal+.22f*bang),judge,j,new Color(.60f,.31f,1));
            }
            for(int j=0;j<arches.Count;j++)
            {
                var o=arches[j];
                o.Tr.position=at+Vector3.forward*(1.18f+j*.171f)+Up*(.03f+j*.12f);
                o.Tr.rotation=Quaternion.Euler(0,0,Sin(j*4)*.9f);
                o.Tr.localScale=new Vector3(2.32f+.11f*j,1.38f+j*.035f,1);
                Paint(o,t,life*(.47f-j*.021f),bang,j);
            }
            beam.position=at+Up*(1.30f+appear*1.39f-judge*.19f+ .14f*bob-.52f*fade)+Vector3.forward*(-.19f);
            beam.rotation=Quaternion.Euler(9f+3*bob,10f,Sin(t*4)*.99f*(1-judge)-judge*(9f+8f*verdictWeight)+bob*9);
            beam.localScale=Vector3.one*(.72f+.57f*appear-.24f*fade);
            foreach(var r in pivots)Paint(r,t,life,bang,0);
            foreach(var p in pans)DrawPan(p,t,life,bang,bob);
            float drop=Ease(1.29f,VerdictAt,t);
            float bounce=Sin(decay*17)*Exp(-6*decay)*judge;
            float lift=Ease(2.17f,2.85f,t);
            stamp.position=at+new Vector3(.07f*(1-drop),Lerp(2.92f,.14f,drop)+.17f*Max(0,bounce)+.64f*lift,-.47f);
            stamp.rotation=Quaternion.Euler(9f*(1-drop)+bounce*5.9f,-17f+drop*13,bounce*7.5f);
            stamp.localScale=Vector3.one*(.66f+.24f*drop);
            float press=Ease(1.07f,1.31f,t)*(1-Ease(2.26f,2.94f,t));
            foreach(var r in bronze)Paint(r,t,press,bang,0);
            seal.Tr.position=at+Up*.075f; seal.Tr.rotation=Quaternion.Euler(90,0,0);
            seal.Tr.localScale=new Vector3(5.83f,5.23f,1);
            float spread=Clamp01(decay/.73f);
            Paint(seal,t,Ease(VerdictAt-.032f,VerdictAt+.13f,t)*(1-Ease(VerdictAt+.45f,3.22f,t)),spread,.3f,Ivory);
            flash.Tr.position=at+Up*.28f;flash.Tr.rotation=face;
            flash.Tr.localScale=new Vector3(1.94f+spread*1.75f,1.02f,1);
            Paint(flash,t,bang*1.22f,spread,0,Ivory);
            for(int j=0;j<candles.Count;j++)
            {
                float angle=j*2.39996f, r=.49f+3.81f*Abs(Sin(j*2.731f));
                var p=candles[j];float wind=.23f*Sin(t*3+j);
                p.Tr.position=at+new Vector3(Cos(angle)*r+wind,.15f+.83f*Abs(Sin(angle+t*1.64f))+bang*.67f,Sin(angle)*r*.47f);
                p.Tr.rotation=face;
                p.Tr.localScale=Vector3.one*(.091f+.13f*Pow(.50f+.50f*Cos(t*9+j),4));
                Paint(p,t,life*(.29f+.46f*bang),judge,j,j%3==0?Night:Ivory);
            }
            for(int j=0;j<fields.Count;j++){
                var p=fields[j];float a=j*(2*PI/fields.Count)+.14f*t;
                p.Tr.position=at+new Vector3(Cos(a)*2.34f,.26f+Sin(t*4+j)*.08f,Sin(a)*1.37f);
                p.Tr.localScale=new Vector3(.42f,.79f,1);p.Tr.rotation=face*Quaternion.Euler(0,0,a*Rad2Deg);
                Paint(p,t,life*(.34f+bang*.52f),judge,j,Night);
            }
            foreach(var mark in marks)DrawVictim(mark,t);
            foreach(var r in reactions)DrawReaction(r,t);
        }
        void DrawPan(Pan p,float t,float life,float bang,float bob)
        {
            Vector3 top=beam.TransformPoint(new Vector3(p.Side*1.17f,-.038f,0));
            float lean=Sin(t*3.3f+p.Side*.70f)*.081f+bob*(.16f+p.Side*.053f);
            Vector3 place=top-Up*(.80f+.083f*bang)+new Vector3(lean,0,.032f*Cos(t*4.1f+p.Side));
            p.Root.position=place;p.Root.rotation=Quaternion.Euler(4*bob,4*p.Side,lean*18);
            p.Root.localScale=Vector3.one*1.07f;
            Paint(p.Bowl,t,life,bang,p.Side);
            Paint(p.Filigree,t,life,bang,p.Side);
            for(int j=0;j<p.Links.Length;j++){
                int chain=j/10;
                float u=(j%10+.46f)/10;
                float a=chain*2*PI/3+.38f;
                Vector3 bottom=place+new Vector3(Cos(a)*.408f,.04f,Sin(a)*.408f);
                Vector3 d=top-bottom;
                var node=p.Links[j];
                node.position=Vector3.Lerp(top,bottom,u)+Vector3.right*(Sin(PI*u)*lean*.18f);
                node.rotation=Quaternion.FromToRotation(Up,d.normalized)*Quaternion.Euler(0,j%2==0?7:90,0);
                node.localScale=Vector3.one*(.82f+.18f*life);
                Paint(p.Chain[j],t,life,bang,chain);
            }
            p.Flame.Tr.position=place+Up*.213f;
            p.Flame.Tr.rotation=face;p.Flame.Tr.localScale=new Vector3(.88f+bang*.26f,.94f+bang*.38f,1);
            Paint(p.Flame,t,life*(.73f+.42f*bang),Clamp01(t*.27f),p.Side,p.Side<0?Pardon:Censure);
        }
        void DrawVictim(Mark x,float t)
        {
            float d=t-VerdictAt-x.Delay;
            float u=Clamp01(d/.88f),power=Ease(-.036f,.091f,d)*(1-Ease(.38f,1.09f,d));
            Vector3 at=x.Victim.At;Color tint=x.Victim.Friendly?Pardon:Censure;
            x.Seal.Tr.position=at+Up*.063f;x.Seal.Tr.rotation=Quaternion.Euler(90,0,0);
            x.Seal.Tr.localScale=Vector3.one*(1.13f+.68f*u);
            Paint(x.Seal,t,power,u,x.Delay*13,tint);
            x.Column.Tr.position=at+Up*(.39f+.38f*u);x.Column.Tr.rotation=face;
            x.Column.Tr.localScale=new Vector3(.62f,.96f+u*.34f,1);
            Paint(x.Column,t,power*.72f,u,x.Delay*13,tint);
            x.Fragments.Tr.position=at+Up*(.24f+.39f*u);x.Fragments.Tr.rotation=face;
            x.Fragments.Tr.localScale=Vector3.one*(1.26f+u*.37f);
            Paint(x.Fragments,t,power*.96f,u,x.Delay*11,tint);
        }
        void DrawReaction(Ray r,float t)
        {
            float time=t-r.Beat;float glow=Ease(.16f,.32f,time)*(1-Ease(.59f,1.11f,time));
            r.Seal.Tr.position=hero+Up*.061f;r.Seal.Tr.rotation=Quaternion.Euler(90,0,0);
            r.Seal.Tr.localScale=Vector3.one*(1.26f+.81f*Clamp01(time));
            Paint(r.Seal,t,glow,Clamp01(time),0,r.Hue);
            for(int j=0;j<r.Motes.Count;j++)
            {
                var p=r.Motes[j];float u=Ease(j*.025f,.69f+j*.013f,time);
                var end=hero+Up*.17f;
                p.Tr.position=Vector3.Lerp(r.From,end,u)+new Vector3(Sin(j*7.2f)*.29f,
                    (.35f+.055f*j),Cos(j*2.9f)*.26f)*Sin(PI*u);
                p.Tr.rotation=face*Quaternion.Euler(0,0,j*29f);
                p.Tr.localScale=new Vector3(.20f,.38f,1)*(1+u*.52f);
                Paint(p,t,Sin(u*PI)*.91f,u,j,r.Hue);
            }
        }
        void Update(){float t=Time.unscaledTime-began;if(t>=Duration)Destroy(gameObject);else Sample(t);}
        void OnDestroy()
        {
            foreach(var mesh in meshes)if(Application.isPlaying)Destroy(mesh);else DestroyImmediate(mesh);
            foreach(var material in materials)if(Application.isPlaying)Destroy(material);else DestroyImmediate(material);
        }
    }
}
