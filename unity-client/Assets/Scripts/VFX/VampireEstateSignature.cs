using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class VampireEstateSignature : MonoBehaviour
    {
        public const string CardId="dec12-black-051",AbilityId="vampire-manor",ServantId="dec12-black-053";
        public const float Duration=4;
        public sealed class Ritual
        {
            public bool Active,Drawn;
            public int Pain;
            public Vector3 Hero;
            public readonly List<Vector3> Servants=new();
        }
        public static Ritual Read(IReadOnlyList<GameEventDto> events,int i,
            Func<string,Vector3> hero,Func<string,int,Vector3?> slot)
        {
            var start=events[i];var ritual=new Ritual();
            if(start?.type!="ABILITY_ACTIVATED"||start.cardId!=CardId||start.abilityId!=AbilityId||
                string.IsNullOrEmpty(start.instanceId)||(start.playerId!="player"&&start.playerId!="ai"))return ritual;
            ritual.Active=true;ritual.Hero=hero(start.playerId);
            var ids=new HashSet<string>();var cells=new HashSet<int>();
            for(int j=i+1;j<events.Count;j++){
                var e=events[j];if(e==null)continue;
                if(e.type is "ABILITY_ACTIVATED" or "FIELD_PLAYED" or "SPELL_CAST" or "CARD_PLAYED" or
                    "TURN_ENDED" or "TURN_STARTED")break;
                if(e.type=="DAMAGE_DEALT"&&e.sourcePlayerId==start.playerId&&e.sourceCardId==CardId&&
                    e.sourceInstanceId==start.instanceId&&e.target?.kind=="HERO"&&e.target.playerId==start.playerId)
                    ritual.Pain=Max(0,e.amount);
                else if(e.type=="MINION_SUMMONED"&&e.cardId==ServantId&&e.playerId==start.playerId&&
                    e.slotIndex>=0&&e.slotIndex<7&&ritual.Servants.Count<3&&
                    !string.IsNullOrEmpty(e.instanceId)&&ids.Add(e.instanceId)&&cells.Add(e.slotIndex))
                {
                    var at=slot(start.playerId,e.slotIndex);if(at.HasValue)ritual.Servants.Add(at.Value);
                }
                else if(e.type=="CARD_DRAWN"&&e.playerId==start.playerId)ritual.Drawn=true;
            }
            return ritual;
        }
        static readonly Vector3 Up=Vector3.up;
        static readonly Color Slate=new(.30f,.29f,.38f),ColdStone=new(.43f,.42f,.55f),Silver=new(.61f,.57f,.69f),
            Roof=new(.25f,.25f,.40f),Wine=new(.74f,.035f,.16f),Scarlet=new(1,.14f,.30f),
            Pink=new(1,.48f,.59f),Moon=new(.80f,.87f,1),Fog=new(.30f,.29f,.55f),Onyx=new(.08f,.045f,.11f);
        static readonly int Tint=Shader.PropertyToID("_Tint"),Alpha=Shader.PropertyToID("_Alpha"),Mode=Shader.PropertyToID("_Mode"),TimeFx=Shader.PropertyToID("_TimeFx");
        sealed class Part {public Transform T;public MeshRenderer R;public Color C;public int Mode;}
        sealed class Facade {public Transform Root;public Vector3 StepOffset;public Part Stone,Edge,Windows,Roof,Shade;public float Delay;}
        sealed class Route
        {
            public Part Trail,Mote,Seal,Glow;
            public Mesh Mesh;
            public readonly Vector3[] V=new Vector3[130];
            public Vector3 A,B;
            public float Send,Arrive;
            public bool Enters,Card;
        }
        readonly List<Mesh> meshes=new();
        readonly List<Facade> pieces=new();
        readonly List<Route> routes=new();
        readonly List<Part> swarms=new();
        readonly List<Part> mists=new();
        readonly List<Part> ash=new();
        Transform stage;
        Material mat,geometry;
        MaterialPropertyBlock props;
        Part moonDisc,foundation,portalGlow;
        readonly List<Part> gateHinges=new();
        readonly List<Part> torches=new();
        Ritual ritual;
        Vector3 basePt;
        float born,facing;

        public static VampireEstateSignature Play(Transform parent,Vector3 at,bool opposing,Ritual ritual=null)
        {
            var s=Resources.Load<Shader>("VampireEstateSignature");
            if(!s||!s.isSupported)return null;
            var fx=new GameObject("Signature: Vampire Manor").AddComponent<VampireEstateSignature>();
            fx.transform.SetParent(parent,false);fx.Build(s,at,opposing,ritual);fx.Sample(0);return fx;
        }
        void Update(){float t=Time.unscaledTime-born;if(t>=Duration){Destroy(gameObject);return;}Sample(t);}
        void OnDestroy()
        {
            void Clean(UnityEngine.Object o){if(!o)return;if(Application.isPlaying)Destroy(o);else DestroyImmediate(o);}
            Clean(mat);Clean(geometry);foreach(var m in meshes)Clean(m);
        }
        Part Form(Transform root,string label,Mesh mesh,Color color,int mode)
        {
            if(!meshes.Contains(mesh))meshes.Add(mesh);
            var g=new GameObject(label);g.transform.SetParent(root,false);
            g.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=g.AddComponent<MeshRenderer>();r.sharedMaterial=mode<=2?geometry:mat;r.shadowCastingMode=ShadowCastingMode.Off;r.receiveShadows=false;
            return new Part{T=g.transform,R=r,C=color,Mode=mode};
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
        static Mesh DropMesh()
        {
            return MeshOf(new[]{new Vector3(-.35f,0,0),new Vector3(0,-.34f,0),new Vector3(.35f,0,0),new Vector3(0,.34f,0),
                new Vector3(0,0,.88f),new Vector3(0,0,-1.12f)},
                new[]{0,1,4,1,2,4,2,3,4,3,0,4,1,0,5,2,1,5,3,2,5,0,3,5},new Vector2[6]);
        }

        sealed class Mason
        {
            readonly List<Vector3> v=new();readonly List<Vector2> uv=new();readonly List<int> t=new();
            public void Poly(params Vector3[] points)
            {
                int k=v.Count;
                for(int j=0;j<points.Length;j++){
                    var p=points[j];v.Add(p);uv.Add(new Vector2(p.x*.77f+.5f,p.y*.52f+.05f));
                }
                for(int j=1;j+1<points.Length;j++){t.Add(k);t.Add(k+j);t.Add(k+j+1);}
            }
            public void Box(Vector3 p,Vector3 sz)
            {
                var a=sz*.5f;
                var q=new[]{p+new Vector3(-a.x,-a.y,-a.z),p+new Vector3(a.x,-a.y,-a.z),p+new Vector3(a.x,a.y,-a.z),
                    p+new Vector3(-a.x,a.y,-a.z),p+new Vector3(-a.x,-a.y,a.z),p+new Vector3(a.x,-a.y,a.z),
                    p+new Vector3(a.x,a.y,a.z),p+new Vector3(-a.x,a.y,a.z)};
                Poly(q[0],q[3],q[2],q[1]);Poly(q[4],q[5],q[6],q[7]);
                Poly(q[0],q[4],q[7],q[3]);Poly(q[1],q[2],q[6],q[5]);
                Poly(q[2],q[3],q[7],q[6]);Poly(q[0],q[1],q[5],q[4]);
            }
            public void Taper(Vector3 p,float r,float r2,float h,int n)
            {
                for(int i=0;i<n;i++){
                    float a=(i+.5f)*2*PI/n,b=(i+1.5f)*2*PI/n;
                    var u=new Vector3(Cos(a),0,Sin(a));var v=new Vector3(Cos(b),0,Sin(b));
                    Poly(p+u*r,p+Up*h+u*r2,p+Up*h+v*r2,p+v*r);
                    if(r2>0)Poly(p+Up*h,p+Up*h+v*r2,p+Up*h+u*r2);
                }
            }
            public void Beam(Vector3 a,Vector3 b,float w)
            {
                var forward=(b-a).normalized;
                var tangent=Vector3.Cross(forward,Abs(forward.y)>.91f?Vector3.forward:Up).normalized*w;
                var vertical=Vector3.Cross(forward,tangent).normalized*w;
                var ring=new[]{tangent+vertical,-tangent+vertical,-tangent-vertical,tangent-vertical};
                for(int j=0;j<4;j++){int k=(j+1)%4;Poly(a+ring[j],b+ring[j],b+ring[k],a+ring[k]);}
            }
            public Mesh Bake()=>MeshOf(v.ToArray(),t.ToArray(),uv.ToArray());
        }
        static void Arch(Mason frame,Mason pane,float x,float baseY,float height,float r,float z,float depth)
        {
            var vectors=new List<Vector3>{new(x-r,baseY,z)};
            float shoulder=height*.63f;
            for(int j=0;j<=20;j++)
            {
                float u=j/20f,side=2*u-1;
                vectors.Add(new Vector3(x+r*side,baseY+shoulder+(height-shoulder)*(1-Pow(Abs(side),.63f)),z));
            }
            vectors.Add(new Vector3(x+r,baseY,z));
            var mid=new Vector3(x,baseY+.52f*height,z+.01f);
            for(int j=0;j<vectors.Count;j++){
                int k=(j+1)%vectors.Count;
                frame.Beam(vectors[j],vectors[k],depth);
                pane.Poly(mid,vectors[k]+Vector3.forward*.012f,vectors[j]+Vector3.forward*.012f);
            }
            for(int j=-1;j<=1;j++)
            {
                float s=j*r*.43f;
                frame.Beam(new Vector3(x+s,baseY+.02f,z-.004f),new Vector3(x+s,baseY+height*(j==0 ? .92f:.74f),z-.004f),depth*.36f);
            }
        }
        static void Rosette(Mason stone,Mason glass,Vector3 at,float r)
        {
            for(int i=0;i<24;i++){
                float a=i*PI/12,b=(i+1)*PI/12;
                var p=at+new Vector3(Cos(a),Sin(a),0)*r;
                var q=at+new Vector3(Cos(b),Sin(b),0)*r;
                stone.Beam(p,q,.015f);
                if(i%4==0)stone.Beam(at,p,.009f);
                glass.Poly(at,q,p);
            }
            for(int k=0;k<6;k++)for(int j=0;j<8;j++){
                float phi=k*PI/3,a=j*PI/4,b=(j+1)*PI/4;
                var c=at+r*.42f*new Vector3(Cos(phi),Sin(phi),0);
                stone.Beam(c+r*.28f*new Vector3(Cos(a),Sin(a),0),c+r*.28f*new Vector3(Cos(b),Sin(b),0),.006f);
            }
        }
        Facade Piece(string label,Vector3 offset,float delay,int which)
        {
            var go=new GameObject(label);var parent=go.transform;parent.SetParent(stage,false);
            var stone=new Mason();var edge=new Mason();var window=new Mason();var roof=new Mason();var shade=new Mason();
            if(which==0)
            {
                stone.Box(new Vector3(0,.095f,.20f),new Vector3(2.68f,.22f,1.53f));
                for(int j=0;j<8;j++)stone.Box(new Vector3(0,.026f+j*.023f,-1.12f+j*.065f),new Vector3(1.40f-j*.034f,.052f,.26f));
                stone.Box(new Vector3(0,.93f,.16f),new Vector3(1.72f,1.50f,.68f));
                stone.Box(new Vector3(0,1.90f,.18f),new Vector3(1.17f,.54f,.58f));
                stone.Box(new Vector3(0,2.12f,.16f),new Vector3(.84f,.31f,.47f));
                for(int side=-1;side<=1;side+=2){
                    edge.Beam(new Vector3(side*.97f,1.24f,-.22f),new Vector3(side*.77f,1.81f,-.26f),.038f);
                    edge.Beam(new Vector3(side*.77f,1.81f,-.26f),new Vector3(0,2.30f,-.21f),.035f);
                    edge.Beam(new Vector3(side*.81f,1.43f,-.26f),new Vector3(side*.65f,1.82f,-.28f),.024f);
                    edge.Beam(new Vector3(side*.65f,1.82f,-.28f),new Vector3(0,2.23f,-.27f),.024f);
                    Arch(edge,window,side*.45f,1.47f,.49f,.097f,-.25f,.016f);
                }
                for(int j=-1;j<=1;j+=2)
                {
                    stone.Box(new Vector3(j*.893f,.80f,-.22f),new Vector3(.15f,1.51f,.25f));
                    edge.Box(new Vector3(j*.893f,.19f,-.24f),new Vector3(.23f,.13f,.27f));
                    edge.Box(new Vector3(j*.893f,1.42f,-.24f),new Vector3(.22f,.10f,.29f));
                    Arch(edge,window,j*.58f,.47f,.64f,.145f,-.20f,.024f);
                }
                for(int wing=-1;wing<=1;wing+=2)
                {
                    for(int j=0;j<4;j++){
                        float x=wing*(.63f+.17f*j);
                        float z=.28f+j*.075f;
                        stone.Box(new Vector3(x,1.23f,z),new Vector3(.19f,.18f,.18f));
                        edge.Box(new Vector3(x,1.39f,z),new Vector3(.09f,.21f,.12f));
                    }
                    edge.Beam(new Vector3(wing*.68f,1.25f,-.15f),new Vector3(wing*1.25f,.68f,-.19f),.037f);
                    edge.Beam(new Vector3(wing*.57f,.52f,-.43f),new Vector3(wing*.71f,.14f,-.98f),.022f);
                    for(int j=0;j<5;j++){
                        float k=j/4f;
                        float x=wing*(.57f+.14f*k);
                        edge.Beam(new Vector3(x,.48f-.34f*k,-.43f-.55f*k),new Vector3(x,.16f-.083f*k,-.43f-.55f*k),.013f);
                    }
                }
                edge.Box(new Vector3(0,1.38f,.09f),new Vector3(1.82f,.083f,.79f));
                edge.Box(new Vector3(0,1.59f,.10f),new Vector3(1.86f,.066f,.82f));
                edge.Box(new Vector3(0,1.64f,.13f),new Vector3(1.89f,.04f,.85f));
                Arch(edge,shade,0,.19f,1.06f,.336f,-.245f,.049f);
                Arch(edge,window,0,.244f,.88f,.258f,-.264f,.018f);
                Rosette(edge,window,new Vector3(0,1.82f,-.282f),.282f);
                                roof.Taper(new Vector3(0,2.16f,.29f),.59f,.28f,.31f,4);
                roof.Taper(new Vector3(0,2.47f,.29f),.28f,.027f,.54f,4);
                edge.Beam(new Vector3(0,2.67f,.21f),new Vector3(0,3.17f,.29f),.022f);
                edge.Beam(new Vector3(-.11f,3.10f,.28f),new Vector3(.11f,3.10f,.28f),.015f);
            }
            else
            {
                float h=which==1?1.51f:1.86f,r=which==1 ? .27f:.31f;
                stone.Taper(new Vector3(0,.11f,0),r*1.21f,r,.13f,8);
                stone.Taper(new Vector3(0,.24f,0),r,r,h-.24f,8);
                edge.Taper(new Vector3(0,h-.12f,0),r*1.09f,r*1.19f,.09f,8);
                edge.Taper(new Vector3(0,h+.02f,0),r*1.21f,r*1.11f,.066f,8);
                var z=-(r+.012f);
                Arch(edge,window,0,.50f,h*.47f,r*.48f,z,.019f);
                roof.Taper(new Vector3(0,h+.06f,0),r*1.23f,.007f,which==1 ? .71f:1.08f,8);
                edge.Beam(new Vector3(0,h+.59f,0),new Vector3(0,h+(which==1 ? .86f:1.26f),0),.012f);
                for(int k=0;k<8;k++){
                    float a=(k+.5f)*PI*.25f;
                    var b=new Vector3(r*1.08f*Cos(a),h-.21f,r*1.08f*Sin(a));
                    edge.Box(b,new Vector3(.052f,.14f,.051f));
                }
            }
            return new Facade{Root=parent,StepOffset=offset,Delay=delay,Stone=Form(parent,"Rough-cut masonry",stone.Bake(),Slate,0),
                Edge=Form(parent,"Raised buttress and tracery",edge.Bake(),Silver,1),
                Windows=Form(parent,"Stained ruby glass",window.Bake(),Scarlet,2),
                Roof=Form(parent,"Slate spires",roof.Bake(),Roof,1),
                Shade=Form(parent,"Deep gate recess",shade.Bake(),Onyx,1)};
        }
        static Mesh Bat()
        {
            var b=new Mason();
            for(int s=-1;s<=1;s+=2)
            {
                b.Poly(new(-.01f*s,0,.02f),new(.19f*s,.14f,.11f),new(.52f*s,.25f,0),
                    new(.41f*s,.10f,-.15f),new(.29f*s,.10f,-.11f),new(.24f*s,.03f,-.22f),new(.14f*s,.01f,-.13f),new(.025f*s,0,-.15f));
            }
            return b.Bake();
        }
        static Mesh Letter()
        {
            var b=new Mason();b.Box(Vector3.zero,new Vector3(.39f,.53f,.035f));
            b.Beam(new Vector3(-.14f,.14f,-.028f),new Vector3(.14f,.14f,-.028f),.009f);
            b.Beam(new Vector3(-.14f,-.14f,-.028f),new Vector3(.14f,-.14f,-.028f),.009f);
            b.Beam(new Vector3(0,.12f,-.032f),new Vector3(0,-.12f,-.032f),.015f);return b.Bake();
        }
        void Build(Shader shader,Vector3 at,bool opposing,Ritual action)
        {
            born=Time.unscaledTime;facing=opposing?-1:1;ritual=action;
            // Bias the reveal toward the field shrine but keep the large silhouette within the board.
            basePt=new Vector3(Clamp(at.x*.34f,-1.50f,1.50f),.045f,Clamp(at.z*.30f-.49f,-1.27f,.67f));
            props=new MaterialPropertyBlock();mat=new Material(shader);
            geometry=new Material(mat){renderQueue=3006};
            geometry.SetFloat("_DepthWrite",1);
            var sheet=Resources.Load<Texture2D>("SpellFx/shadow");if(sheet)mat.SetTexture("_Foam",sheet);
            var q=Quad();var dag=DropMesh();var bat=Bat();var letter=Letter();
            stage=new GameObject("Manor assembled from the mist").transform;stage.SetParent(transform,false);
            pieces.Add(Piece("Portal, staircase and rose window",Vector3.zero,.07f,0));
            pieces.Add(Piece("East foreground spire",new Vector3(.997f,.03f,.085f),.17f,1));
            pieces.Add(Piece("West foreground spire",new Vector3(-.997f,.03f,.085f),.24f,1));
            var east=Piece("Broken-ridge needle on the eastern wing",new Vector3(1.42f,.075f,.54f),.31f,2);
            east.Root.localScale=new Vector3(.85f,.97f,1.10f);pieces.Add(east);
            var west=Piece("Tall west tower below moon",new Vector3(-1.45f,.10f,.71f),.36f,2);
            west.Root.localScale=new Vector3(.88f,1.17f,1.03f);pieces.Add(west);
            var keep=Piece("Rear steep keep on elevated rampart",new Vector3(.39f,.40f,.83f),.42f,2);
            keep.Root.localScale=new Vector3(1.06f,1.26f,.98f);pieces.Add(keep);
            var porch=pieces[0].Root;
            for(int j=-1;j<=1;j+=2)
            {
                var doorMesh=new Mason();
                doorMesh.Box(new Vector3(j*-.123f,.365f,0),new Vector3(.235f,.68f,.041f));
                for(int p=0;p<5;p++){
                    float x=-j*(.023f+p*.047f);
                    doorMesh.Beam(new Vector3(x,.046f,-.025f),new Vector3(x,.701f-.025f*p,-.025f),.009f);
                }
                for(int k=0;k<3;k++)doorMesh.Beam(new Vector3(-j*.032f,.16f+k*.176f,-.047f),
                    new Vector3(-j*.231f,.16f+k*.176f,-.047f),.014f);
                var leaf=Form(porch,"Braced blackened iron leaf",doorMesh.Bake(),new Color(.28f,.19f,.26f),1);
                leaf.T.localPosition=new Vector3(j*.245f,.23f,-.294f);gateHinges.Add(leaf);
            }
            portalGlow=Form(porch,"Light from below the arched gate",q,Scarlet,3);
            portalGlow.T.localPosition=new Vector3(0,.57f,-.324f);
            for(int j=0;j<4;j++)torches.Add(Form(porch,"Crimson and amber braziers",q,j%2==0?Scarlet:new Color(1,.45f,.18f),3));
            moonDisc=Form(transform,"Cool moon behind the estate",q,Moon,6);
            foundation=Form(transform,"Gothic floor seal",q,Wine,5);
            for(int j=0;j<11;j++)mists.Add(Form(transform,"Ground fog",q,j%3==0?Wine:Fog,3));
            for(int j=0;j<15;j++)swarms.Add(Form(transform,"Bat silhouette",bat,j%3==0?Wine:Onyx,7));
            for(int j=0;j<63;j++)ash.Add(Form(transform,"Red embers and silver dust",dag,j%4==0?Moon:j%3==0?Pink:Wine,7));
            if(ritual==null||!ritual.Active)return;
            var gate=basePt+new Vector3(0,.58f,-.37f);
            if(ritual.Pain>0)RouteTo("Life stream from owner, through armor",ritual.Hero+Up*.28f,gate,1.08f,1.69f,true,false,Scarlet,q,dag);
            for(int j=0;j<ritual.Servants.Count;j++)
                RouteTo("Only actually summoned servants",gate,ritual.Servants[j]+Up*.13f,1.74f+j*.31f,2.24f+j*.31f,false,false,j%2==0?Wine:Scarlet,q,dag);
            if(ritual.Drawn){
                var to=ritual.Hero+new Vector3(1.18f,.30f,.13f*facing);
                RouteTo("One anonymous card back to owner's hand",gate+Up*.28f,to,2.77f,3.29f,false,true,ColdStone,q,letter);
            }
        }
        void RouteTo(string label,Vector3 a,Vector3 b,float enter,float exit,bool inward,bool card,Color color,Mesh quad,Mesh mote)
        {
            var mesh=Ribbon();
            routes.Add(new Route{A=a,B=b,Send=enter,Arrive=exit,Enters=inward,Card=card,Mesh=mesh,
                Mote=Form(transform,label,mote,color,card?1:7),Trail=Form(transform,label+" trail",mesh,color,4),
                Seal=Form(transform,label+" seal",quad,color,5),Glow=Form(transform,label+" haze",quad,color,3)});
        }
        static float E(float a,float b,float t){float u=Clamp01((t-a)/(b-a));return u*u*(3-2*u);}
        void Show(Part part,float vis,float t)
        {
            part.R.enabled=vis>.003f;if(!part.R.enabled)return;
            props.Clear();props.SetColor(Tint,part.C);props.SetFloat(Alpha,Clamp01(vis));props.SetFloat(Mode,part.Mode);props.SetFloat(TimeFx,t);
            part.R.SetPropertyBlock(props);
        }
        public void Sample(float t)
        {
            var cam=Camera.main;var bill=cam?cam.transform.rotation:Quaternion.Euler(54,0,0);
            var eye=cam?cam.transform.forward:new Vector3(0,-.80f,.58f);
            float appear=E(.04f,.73f,t),fall=E(2.97f,3.96f,t);
            bool tap=ritual?.Active==true;
            float wake=E(tap?1.40f:.65f,tap?1.77f:1.45f,t);
            float glow=(.79f+.19f*Cos(t*4.6f))*(.31f+.69f*wake);
            stage.position=basePt+Up*(.04f+.15f*appear-.34f*fall);
            stage.localScale=new Vector3(1.15f,1.12f,1.09f)*(.48f+.52f*appear)*(1-.15f*fall);
            stage.rotation=Quaternion.Euler(0,(-30+21*appear+9*fall)*facing,0);
            foreach(var p in pieces){
                float lift=E(p.Delay,p.Delay+.58f,t),fade=lift*(1-fall);
                p.Root.localPosition=p.StepOffset+(p.StepOffset.normalized*.25f-Up*1.13f)*(1-lift);
                Show(p.Stone,fade,t);Show(p.Edge,fade,t);Show(p.Roof,fade,t);Show(p.Shade,fade,t);
                Show(p.Windows,fade*glow,t);
            }
            float opening=tap?E(1.54f,2.03f,t)*(1-E(3.02f,3.45f,t)):0;
            for(int j=0;j<gateHinges.Count;j++)
            {
                var leaf=gateHinges[j];
                float side=j==0?-1:1;
                leaf.T.localRotation=Quaternion.Euler(0,-side*96*opening,0);
                Show(leaf,appear*(1-fall),t);
            }
            portalGlow.T.rotation=bill;
            portalGlow.T.localScale=new Vector3(.45f+.55f*opening,.70f+1.14f*opening,1);
            Show(portalGlow,appear*(1-fall)*(.14f+.75f*opening),t);
            for(int j=0;j<torches.Count;j++)
            {
                float side=j%2==0?-1:1;
                var fire=torches[j];
                fire.T.localPosition=new Vector3(side*(.49f+(j/2)*.21f),.38f+(j/2)*.11f,-.93f+(j/2)*.45f);
                fire.T.rotation=bill;
                fire.T.localScale=new Vector3(.29f,.81f+.13f*Sin(t*18+j*13),1);
                Show(fire,E(.42f+j*.061f,.87f+j*.066f,t)*(1-fall)*(.73f+.16f*Cos(t*17+j)),t);
            }
            moonDisc.T.SetPositionAndRotation(basePt+new Vector3(-1.35f,2.27f,1.24f),bill);
            moonDisc.T.localScale=Vector3.one*Lerp(.65f,1.67f,appear);
            Show(moonDisc,.80f*E(.30f,1.24f,t)*(1-E(2.79f,3.90f,t)),t);
            foundation.T.SetPositionAndRotation(basePt+Up*.065f,Quaternion.Euler(90,0,27*t*facing));
            foundation.T.localScale=Vector3.one*Lerp(1.7f,5.35f,appear);
            Show(foundation,appear*(1-fall)*(.36f+.33f*wake),t);
            for(int j=0;j<mists.Count;j++){
                var p=mists[j];float k=j/(float)(mists.Count-1),a=j*2.39996f+t*.46f*facing;
                var at=basePt+new Vector3(Cos(a)*(1.24f+1.88f*k),.13f+.28f*Sin(a+j)+.14f*appear,Sin(a)*(1.30f+.76f*k));
                p.T.SetPositionAndRotation(at,bill*Quaternion.Euler(0,0,j*53+t*17));
                p.T.localScale=new Vector3(2.06f+.85f*k,.70f+.74f*k,1)*( .61f+.55f*appear);
                Show(p,appear*(1-fall)*(.40f+.22f*wake),t);
            }
            for(int j=0;j<swarms.Count;j++){
                var p=swarms[j];float k=(j*11%31)/31f,a=j*2.39996f+t*(-.95f-.43f*k)*facing;
                float r=1.40f+k*1.12f+.53f*E(1.09f,3.30f,t);
                p.T.SetPositionAndRotation(basePt+new Vector3(Cos(a)*r,.72f+k*1.13f+.25f*Sin(a*2.5f),Sin(a)*r),
                    Quaternion.Euler(9+16*Sin(j+t*8),(-a+PI*.42f)*Rad2Deg,18*Cos(t*8+j)));
                p.T.localScale=new Vector3(.26f*(.69f+.31f*Cos(t*28+j)),.30f,.37f);
                Show(p,E(.22f+k*.37f,.81f+k*.37f,t)*(1-fall)*.87f,t);
            }
            for(int j=0;j<ash.Count;j++){
                var p=ash[j];float k=(j*37%97)/97f,a=j*2.39996f+t*(.36f+.69f*k);
                float r=.79f+k*2.14f;
                p.T.SetPositionAndRotation(basePt+new Vector3(Cos(a)*r,.14f+k*.98f+.21f*Sin(t*3+j),Sin(a)*r*.77f),
                    Quaternion.Euler(26+j*18,t*95+j*47,t*87));
                p.T.localScale=Vector3.one*(.017f+.046f*k);
                Show(p,appear*(1-fall)*(.26f+.41f*k),t);
            }
            foreach(var route in routes)DrawRoute(route,t,bill,eye);
        }
        static Vector3 RoutePosition(Route r,float u) => Vector3.Lerp(r.A,r.B,u) +
            Sin(u*PI)*new Vector3((r.Enters ? .44f:-.18f),r.Card ? .93f:.72f,r.Enters ? .21f:-.17f);
        void DrawRoute(Route r,float t,Quaternion bill,Vector3 eye)
        {
            float u=E(r.Send,r.Arrive,t),p=E(r.Arrive,r.Arrive+.56f,t);
            bool active=t>r.Send&&t<r.Arrive+.041f;
            var at=RoutePosition(r,u);var n=RoutePosition(r,Min(1,u+.015f))-RoutePosition(r,Max(0,u-.015f));
            if(n.sqrMagnitude<1e-6f)n=Vector3.forward;
            r.Mote.T.SetPositionAndRotation(at,r.Card?bill*Quaternion.Euler(0,47*u,30*(1-u)):Quaternion.LookRotation(n,Up));
            float sc=r.Card ? .86f:.18f;
            r.Mote.T.localScale=new Vector3(sc,sc,sc*(r.Card?1:1.9f));
            if(active)
            {
                var side=Vector3.Cross(eye,n).normalized;
                for(int j=0;j<65;j++){
                    float k=j/64f;var q=RoutePosition(r,Clamp01(Lerp(u-.73f,u,k)));float width=(r.Enters ? .13f:.18f)*Sin(PI*k);
                    r.V[j*2]=q+width*side;r.V[j*2+1]=q-width*side;
                }
                r.Mesh.vertices=r.V;r.Mesh.RecalculateNormals();r.Mesh.RecalculateBounds();
            }
            Show(r.Mote,active?1-E(r.Arrive,r.Arrive+.041f,t):0,t);
            Show(r.Trail,active?(r.Card ? .38f:.86f):0,t);
            r.Seal.T.SetPositionAndRotation(r.Enters?r.A-Up*.10f:r.B+Up*.06f,Quaternion.Euler(90,0,40*p));
            r.Seal.T.localScale=Vector3.one*Lerp(.57f,r.Card ? .83f:1.97f,p);
            r.Glow.T.SetPositionAndRotation(r.B+Up*(.30f+.25f*p),bill);
            r.Glow.T.localScale=Vector3.one*Lerp(.47f,1.73f,p);
            float alpha=t>=r.Arrive?Pow(1-p,1.4f):0;
            Show(r.Seal,r.Card?0:alpha*.84f,t);Show(r.Glow,alpha*(r.Card ? .35f:.62f),t);
        }
    }
}
