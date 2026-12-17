using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class TemporalDragonBreathSignature : MonoBehaviour
    {
        public const string CardId="dec12-gray-052";
        public const float Duration=4;
        const int SpineRings=27, SpineSides=15, FlowSteps=42;
        static readonly Vector3 Up=Vector3.up;
        static readonly Color Ice=new(.60f,.81f,1), Orchid=new(.66f,.64f,1), Bronze=new(.76f,.70f,.52f);
        public readonly struct Mark
        {
            public readonly string Id,Owner;
            public readonly Vector3 At;
            public Mark(string id,string owner,Vector3 at){Id=id;Owner=owner;At=at;}
        }
        public static List<Mark> Collect(IReadOnlyList<GameEventDto> events,int index,Func<string,string,Vector3?> board)
        {
            var answer=new List<Mark>();var cast=events[index];
            if(cast?.type!="SPELL_CAST"||cast.cardId!=CardId)return answer;
            var seen=new HashSet<string>();
            for(int i=index+1;i<events.Count;i++)
            {
                var e=events[i];if(e==null)continue;
                if(e.type is "SPELL_CAST" or "CARD_PLAYED" or "TURN_ENDED" or "TURN_STARTED" or "ABILITY_ACTIVATED" or "FINAL_TRIGGER_FIRED")break;
                if(e.type!="CREATURE_PHASED_OUT"||e.turns!=8||
                    (e.ownerId!="player"&&e.ownerId!="ai")||string.IsNullOrEmpty(e.instanceId)||
                    (!string.IsNullOrEmpty(e.sourceSpellId)&&e.sourceSpellId!=CardId)|| !seen.Add(e.instanceId))continue;
                var at=board(e.ownerId,e.instanceId);
                if(at.HasValue)answer.Add(new Mark(e.instanceId,e.ownerId,at.Value));
            }
            return answer;
        }

        readonly struct Part
        {
            public readonly Transform Tr;
            public readonly Renderer Draw;
            public Part(Transform tr,Renderer draw){Tr=tr;Draw=draw;}
        }
        sealed class Phase
        {
            public Mark Mark;
            public Part Seal,Dust,Core;
            public Transform Echo;
            public Vector3 Origin,Scale;
            public Quaternion Rotation;
            public float Kick;
        }
        sealed class Flow
        {
            public Mesh Mesh;
            public Renderer Surface;
            public int Index;
            public readonly Vector3[] V=new Vector3[FlowSteps*3];
            public readonly Vector3[] N=new Vector3[FlowSteps*3];
        }
        readonly List<Mesh> meshes=new();
        readonly List<Material> materials=new();
        readonly List<Renderer> dragonPieces=new();
        readonly List<Phase> phasing=new();
        readonly List<Flow> plumes=new();
        readonly List<Part> motes=new(), pressure=new(), afterimages=new();
        readonly List<Part> plates=new();
        readonly List<Part> vaporPuffs=new();
        readonly Vector3[] neckVertices=new Vector3[SpineRings*SpineSides], neckNormals=new Vector3[SpineRings*SpineSides];
        Mesh neckMesh;
        Renderer neckDraw;
        Transform skull,jaw,mouthOutlet;
        MaterialPropertyBlock props;
        Part inlet,bog,cloud;
        Quaternion face;
        Vector3 origin,facing,across;
        float born;
        public Vector3 MouthPosition=>mouthOutlet.position;

        public static TemporalDragonBreathSignature Play(Transform parent,bool opponent,IReadOnlyList<Mark> marks)
        {
            var shader=Resources.Load<Shader>("TemporalDragonBreathSignature");
            if(!shader||!shader.isSupported)return null;
            var fx=new GameObject("Signature: Temporal Dragon Breath").AddComponent<TemporalDragonBreathSignature>();
            fx.transform.SetParent(parent,true);
            fx.Build(shader,opponent,marks);
            return fx;
        }
        public bool HoldPhasingCard(string id,Transform view)
        {
            if(!view||string.IsNullOrEmpty(id))return false;
            foreach(var a in phasing)
            {
                if(a.Mark.Id!=id||a.Echo)continue;
                view.SetParent(transform,true);
                a.Echo=view;a.Origin=view.position;a.Rotation=view.rotation;a.Scale=view.localScale;
                return true;
            }
            return false;
        }
        Material Surface(Shader s,int type,int order,Color hue,string atlas=null)
        {
            var m=new Material(s){renderQueue=order};
            m.SetFloat("_Layer",type);m.SetFloat("_Depth",type<4?1:0);m.SetColor("_Tint",hue);
            if(atlas!=null)m.SetTexture("_Atlas",Resources.Load<Texture2D>("SpellFx/"+atlas));
            materials.Add(m);return m;
        }
        Transform Node(string name,Transform host,Vector3 at)
        {
            var o=new GameObject(name);o.transform.SetParent(host,false);o.transform.localPosition=at;return o.transform;
        }
        Part Blob(string name,Transform host,Material m,PrimitiveType type,Vector3 at,Vector3 scale,bool dragon=false)
        {
            var o=GameObject.CreatePrimitive(type);o.name=name;o.transform.SetParent(host,false);
            if(o.TryGetComponent<Collider>(out var c))c.enabled=false;
            o.transform.localPosition=at;o.transform.localScale=scale;
            var r=o.GetComponent<Renderer>();r.sharedMaterial=m;r.shadowCastingMode=ShadowCastingMode.Off;
            if(dragon)dragonPieces.Add(r);
            return new Part(o.transform,r);
        }
        Part SurfaceMesh(string name,Transform host,Material m,Mesh mesh,bool dragon=false)
        {
            var at=Node(name,host,Vector3.zero);
            at.gameObject.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=at.gameObject.AddComponent<MeshRenderer>();r.sharedMaterial=m;r.shadowCastingMode=ShadowCastingMode.Off;
            meshes.Add(mesh);
            if(dragon)dragonPieces.Add(r);
            return new Part(at,r);
        }
        Mesh Tube(string name,int steps,int sides,Vector3[] p,Vector3[] norms)
        {
            var mesh=new Mesh{name=name};
            var tri=new List<int>((steps-1)*sides*6);
            var uv=new Vector2[steps*sides];
            for(int i=0;i<steps;i++)for(int j=0;j<sides;j++){
                int a=i*sides+j,b=i*sides+(j+1)%sides;
                uv[a]=new Vector2(j/(float)sides,i/(steps-1f));
                if(i<steps-1)tri.AddRange(new[]{a,b,a+sides,b,b+sides,a+sides});
            }
            mesh.MarkDynamic();mesh.vertices=p;mesh.normals=norms;mesh.uv=uv;mesh.SetTriangles(tri,0);
            mesh.RecalculateBounds();return mesh;
        }
        void Profile(Transform host,Material m,string name,float[] z,float[] w,float[] h,float offset)
        {
            const int facets=22;
            var v=new Vector3[z.Length*facets];var n=new Vector3[v.Length];
            for(int k=0;k<z.Length;k++)for(int j=0;j<facets;j++)
            {
                float a=j*2*PI/facets;int id=k*facets+j;
                float shell=1+.074f*Cos(5*a+k*.63f)+.057f*Sin(a*3);
                v[id]=new Vector3(Cos(a)*w[k]*shell,Sin(a)*h[k]*shell+offset+.04f*Cos(k*.7f),z[k]);
                n[id]=new Vector3(Cos(a)*.76f,Sin(a),k==0?-.74f:k==z.Length-1?.67f:0).normalized;
            }
            SurfaceMesh(name,host,m,Tube(name,z.Length,facets,v,n),true);
        }
        void Spike(Transform host,Material m,Vector3 a,Vector3 b,float wide,float arch,string title="Ridged crest blade")
        {
            const int R=8,S=10;
            var v=new Vector3[R*S];var n=new Vector3[v.Length];var d=(b-a).normalized;
            var right=Vector3.Cross(d,Abs(d.y)<.90f?Up:Vector3.right).normalized;var up=Vector3.Cross(d,right);
            for(int i=0;i<R;i++)for(int j=0;j<S;j++)
            {
                float f=i/(R-1f),ang=j*2*PI/S;
                var rad=right*Cos(ang)+up*Sin(ang);int k=i*S+j;
                v[k]=Vector3.Lerp(a,b,f)+Up*(Sin(PI*f)*arch)+rad*wide*Pow(Max(.004f,1-f),.77f)*(1+.09f*Sin(f*39));
                n[k]=rad;
            }
            SurfaceMesh(title,host,m,Tube(title,R,S,v,n),true);
        }
        // Faceted bone plates use their own centre ridge, rather than rounded primitive lobes.
        void Lamella(Transform host, Material material, Vector3 baseAt, Vector3 tip, Vector3 outer, float span, float edge, string name)
        {
            Vector3 direction=(tip-baseAt).normalized;
            Vector3 side=Vector3.Cross(direction,outer).normalized;
            if(side.sqrMagnitude<.02f)side=Vector3.right;
            Vector3 mid=Vector3.Lerp(baseAt,tip,.29f);
            var verts=new[]{
                baseAt-side*span*.56f,baseAt+side*span*.56f,mid+side*span,
                tip+outer*.011f,mid-side*span,Vector3.Lerp(mid,tip,.17f)+outer*edge,mid-outer*edge*.19f
            };
            var mesh=new Mesh{name=name};
            mesh.vertices=verts;
            mesh.uv=new[]{new Vector2(.22f,0),new Vector2(.78f,0),new Vector2(1,.32f),new Vector2(.5f,1),new Vector2(0,.32f),new Vector2(.5f,.43f),new Vector2(.5f,.43f)};
            mesh.triangles=new[]{0,1,5,1,2,5,2,3,5,3,4,5,4,0,5,1,0,6,2,1,6,3,2,6,4,3,6,0,4,6};
            mesh.RecalculateNormals();mesh.RecalculateBounds();
            SurfaceMesh(name,host,material,mesh,true);
        }

        void EyeLens(Transform host,Material m,float side,Vector3 c,float width,float height,string title)
        {
            var mesh=new Mesh{name=title};
            Vector3 slant=new(-side*.58f,.815f,0);
            Vector3 normal=new(side*.815f,.58f,0);
            Vector3 V(float offset,float raise,float fore)=>c+normal*offset+slant*(height*raise)+Vector3.forward*(width*fore);
            mesh.vertices=new[]{V(-.012f,-.20f,-1),V(.009f,.67f,-.30f),V(-.002f,.22f,1),
                V(.008f,-.66f,.38f),V(.010f,-.49f,-.37f),V(.031f,0,0)};
            mesh.uv=new[]{new Vector2(0,.40f),new Vector2(.34f,1),new Vector2(1,.68f),new Vector2(.70f,0),new Vector2(.31f,.17f),new Vector2(.5f,.5f)};
            mesh.triangles=new[]{0,1,5,1,2,5,2,3,5,3,4,5,4,0,5};
            mesh.RecalculateNormals();SurfaceMesh(title,host,m,mesh,true);
        }

        void BuildHead(Material skin,Material crest,Material teeth,Material eye,Material dark)
        {
            skull=Node("Articulated silver dragon skull",transform,Vector3.zero);
            Profile(skull,skin,"Angled cranial wedge",
                new[]{-.76f,-.63f,-.45f,-.24f,-.035f,.13f,.36f,.61f,.83f,1.02f,1.12f},
                new[]{.13f,.29f,.43f,.472f,.419f,.313f,.259f,.225f,.179f,.114f,.018f},
                new[]{.10f,.24f,.31f,.315f,.27f,.191f,.144f,.127f,.100f,.065f,.019f},.185f);
            foreach(float s in new[]{-1f,1f})
            {
                Vector3 outer=new(s*.91f,.31f,0);
                Spike(skull,crest,new Vector3(s*.292f,.389f,-.48f),new Vector3(s*.51f,.73f,-1.27f),.125f,.095f,"Backward taper of the main horn");
                Spike(skull,crest,new Vector3(s*.414f,.282f,-.47f),new Vector3(s*.665f,.51f,-1.105f),.085f,.088f,"Temple horn");
                Spike(skull,crest,new Vector3(s*.438f,.025f,-.37f),new Vector3(s*.63f,-.105f,-.90f),.073f,.039f,"Cheek quill");
                EyeLens(skull,dark,s,new Vector3(s*.342f,.359f,.015f),.142f,.079f,"Recessed angular eye socket");
                EyeLens(skull,eye,s,new Vector3(s*.354f,.376f,.039f),.072f,.033f,"Narrow luminous slit eye");
                Lamella(skull,crest,new Vector3(s*.316f,.438f,-.249f),new Vector3(s*.307f,.331f,.235f),outer,.061f,.068f,"Forward brow ridge");
                Lamella(skull,skin,new Vector3(s*.454f,.145f,-.19f),new Vector3(s*.473f,.117f,-.64f),outer,.095f,.091f,"Overlapping cheekbone plate");
                Lamella(skull,crest,new Vector3(s*.282f,.259f,.31f),new Vector3(s*.366f,.337f,-.218f),outer,.051f,.049f,"Blade above muzzle");
                Lamella(skull,skin,new Vector3(s*.199f,.246f,.76f),new Vector3(s*.25f,.276f,.30f),outer,.048f,.036f,"Muzzle scale ridge");
                EyeLens(skull,dark,s,new Vector3(s*.120f,.256f,.900f),.056f,.019f,"Flat narrow nostril");
                for(int j=0;j<7;j++)
                {
                    float z=.12f+.13f*j,x=.228f-.014f*j;
                    float len=j==1?.145f:j==4?.125f:.075f+.023f*Sin(j*12.1f);
                    Spike(skull,teeth,new Vector3(s*x,.085f,z),new Vector3(s*(x-.022f),.085f-len,z+.021f),
                        j==1?.031f:.023f,.005f,"Irregular upper teeth");
                }
                for(int j=0;j<5;j++)
                {
                    var a=new Vector3(s*(.365f-j*.043f),.18f+j*.065f,-.45f-j*.037f);
                    var b=new Vector3(s*(.51f-j*.064f),.25f+j*.096f,-.94f-j*.074f);
                    Lamella(skull,j%2==0?crest:skin,a,b,outer,.075f-j*.007f,.068f,"Stacked temple armor");
                }
                for(int j=0;j<4;j++)
                {
                    float z=-.24f-j*.113f;
                    Lamella(skull,skin,new Vector3(s*(.365f-.019f*j),.133f-j*.028f,z),
                        new Vector3(s*(.404f-.023f*j),.042f-j*.048f,z-.237f),outer,.062f,.062f,"Razor cheek scute");
                }
            }
            for(int j=0;j<5;j++)
            {
                float z=.37f-j*.183f;
                Lamella(skull,j<2?skin:crest,new Vector3(0,.322f+j*.019f,z),
                    new Vector3(0,.415f+j*.035f,z-.40f),Up,.088f+j*.011f,.055f+j*.009f,"Shingled central carapace");
            }
            jaw=Node("Hinged lower jaw",skull,new Vector3(0,-.128f,-.19f));
            Profile(jaw,skin,"Tapered lower mandible",
                new[]{-.25f,-.17f,.08f,.31f,.62f,.86f,1.04f,1.15f},
                new[]{.11f,.25f,.294f,.263f,.203f,.164f,.105f,.022f},
                new[]{.077f,.106f,.119f,.096f,.077f,.052f,.036f,.015f},-.035f);
            Blob("Deep palate and dorsal cavity",jaw,dark,PrimitiveType.Sphere,new Vector3(0,.020f,.49f),new Vector3(.402f,.064f,.97f),true);
            foreach(float s in new[]{-1f,1f})
            {
                Lamella(jaw,crest,new Vector3(s*.222f,-.044f,.62f),new Vector3(s*.307f,-.135f,.039f),
                    new Vector3(s*.83f,-.36f,0),.071f,.047f,"Blade along lower mandible");
                for(int j=0;j<7;j++)
                {
                    float f=.276f+.119f*j,x=.226f-.014f*j;
                    float length=j==5?.128f:.060f+.024f*Cos(j*4.21f);
                    Spike(jaw,teeth,new Vector3(s*x,.030f,f),new Vector3(s*(x-.016f),.030f+length,f+.018f),
                        j==5?.029f:.020f,.008f,"Irregular lower teeth");
                }
            }
            mouthOutlet=Node("Breath outlet in jaw aperture",skull,new Vector3(0,-.12f,.90f));
        }


        void Build(Shader shader,bool opponent,IReadOnlyList<Mark> marks)
        {
            props=new MaterialPropertyBlock();
            face=Camera.main?Camera.main.transform.rotation:Quaternion.Euler(54,0,0);
            origin=new Vector3(-3.37f,.0f,opponent?.81f:-.54f);facing=Vector3.right;
            across=Vector3.Cross(Up,facing);
            born=Time.unscaledTime;
            var skin=Surface(shader,0,3033,new Color(.26f,.31f,.35f));
            var fin=Surface(shader,1,3034,new Color(.54f,.57f,.61f));
            var tooth=Surface(shader,1,3034,new Color(.68f,.685f,.64f));
            var eye=Surface(shader,2,3035,new Color(.19f,.64f,.83f));
            var dark=Surface(shader,3,3033,new Color(.075f,.080f,.10f));
            var breath=Surface(shader,4,3037,Ice);
            var atlas=Surface(shader,5,3040,Ice,"clock");
            var churn=Surface(shader,5,3030,Ice,"frost");
            var seal=Surface(shader,6,3038,Ice);
            var gleam=Surface(shader,7,3041,Ice);
            var haze=Surface(shader,8,3028,Ice);
            var vapor=Surface(shader,9,3036,Ice);

            inlet=Blob("Glint but no source before the mouth opens",transform,gleam,PrimitiveType.Quad,origin,Vector3.one);
            bog=Blob("Cold rift beneath serpent neck",transform,haze,PrimitiveType.Quad,origin,Vector3.one);
            cloud=Blob("Effekseer drifting rim of the breath",transform,churn,PrimitiveType.Quad,origin,Vector3.one);
            BuildHead(skin,fin,tooth,eye,dark);
            neckMesh=Tube("Dynamic articulating serpentine neck",SpineRings,SpineSides,neckVertices,neckNormals);
            neckDraw=SurfaceMesh("Tapered dragon neck",transform,skin,neckMesh,true).Draw;
            for(int j=0;j<9;j++)
            {
                var plate=Node("Jointed dorsal spine "+j,transform,Vector3.zero);
                var p=Blob("Overlapping spine scute",plate,fin,PrimitiveType.Sphere,Vector3.zero,new Vector3(.33f,.125f,.34f),true);
                Spike(plate,fin,new Vector3(0,.03f,.12f),new Vector3(0,.37f,-.29f),.107f,.086f,"Neck crown blade");
                plates.Add(new Part(plate,p.Draw));
            }
            for(int j=0;j<6;j++)
            {
                var f=new Flow{Mesh=new Mesh{name="Anisotropic breath cross-section "+j},Index=j};
                f.Mesh.MarkDynamic();f.Mesh.vertices=f.V;
                var uv=new Vector2[f.V.Length];var tri=new List<int>();
                for(int n=0;n<FlowSteps;n++)for(int i=0;i<3;i++)
                {
                    int a=n*3+i;uv[a]=new Vector2(i*.5f,n/(FlowSteps-1f));
                    if(n<FlowSteps-1&&i<2)tri.AddRange(new[]{a,a+1,a+3,a+1,a+4,a+3});
                }
                f.Mesh.uv=uv;f.Mesh.SetTriangles(tri,0);f.Mesh.bounds=new Bounds(Up*1.3f,new Vector3(16,9,12));
                f.Surface=SurfaceMesh("Depth-layered temporal breath ribbon",transform,breath,f.Mesh).Draw;plumes.Add(f);
            }
            for(int j=0;j<42;j++)motes.Add(Blob("Inhaled grains of time",transform,gleam,PrimitiveType.Quad,origin,Vector3.one));
            for(int j=0;j<8;j++)pressure.Add(Blob("Runic front travelling with the breath",transform,seal,PrimitiveType.Quad,origin,Vector3.one));
            for(int j=0;j<14;j++)afterimages.Add(Blob("Silver eddies on opposite lanes",transform,atlas,PrimitiveType.Quad,origin,Vector3.one));
            for(int j=0;j<13;j++)vaporPuffs.Add(Blob("Advecting volumetric breath wisps",transform,vapor,PrimitiveType.Quad,origin,Vector3.one));
            foreach(var a in marks)
            {
                var p=new Phase {Mark=a,Kick=1.69f+Clamp((a.At.x+3.34f)*.105f,0,.76f),
                    Seal=Blob("Time lock on confirmed creature",transform,seal,PrimitiveType.Quad,a.At,Vector3.one),
                    Dust=Blob("Reversible phase dust, not death",transform,atlas,PrimitiveType.Quad,a.At,Vector3.one),
                    Core=Blob("Phase refraction sparkle",transform,gleam,PrimitiveType.Quad,a.At,Vector3.one)};
                phasing.Add(p);
            }
            Sample(0);
        }
        static float Ease(float a,float b,float t)
        {
            float u=InverseLerp(a,b,t);return u*u*u*(u*(u*6-15)+10);
        }
        static float Frac(float x)=>x-Floor(x);
        static Vector3 Path(Vector3 a,Vector3 b,Vector3 c,Vector3 d,float t)
        {
            float f=1-t;return a*(f*f*f)+b*(3*f*f*t)+c*(3*f*t*t)+d*(t*t*t);
        }
        void Paint(Part p,float t,float a,float stage,float seed,Color? hue=null)=>Paint(p.Draw,t,a,stage,seed,hue);
        void Paint(Renderer r,float t,float a,float stage,float seed,Color? hue=null)
        {
            props.Clear();props.SetVector("_Shot",new Vector4(t,a,stage,seed));
            if(hue.HasValue)props.SetColor("_Tint",hue.Value);
            r.SetPropertyBlock(props);
        }

        public void Sample(float t)
        {
            float grow=Ease(.11f,.88f,t), fade=Ease(2.81f,3.85f,t), life=grow*(1-fade);
            float load=Ease(.56f,1.27f,t)*(1-Ease(1.32f,1.57f,t));
            float drive=Ease(1.31f,1.58f,t)*(1-Ease(2.27f,2.67f,t));
            float kick=Ease(1.47f,1.56f,t)*(1-Ease(1.59f,1.90f,t));
            float exhaust=Ease(1.39f,1.69f,t)*(1-Ease(2.27f,2.94f,t));
            float sway=Sin(t*4.1f)*.088f;
            Vector3 basePos=origin-facing*1.44f-Up*.59f;
            float anticip=Ease(.35f,.86f,t)*(1-Ease(1.01f,1.33f,t));
            float spineRecoil=kick*-.34f+.10f*Sin(Max(0,t-1.57f)*13)*Exp(-Max(0,t-1.57f)*4.2f)*Ease(1.56f,1.72f,t);
            Vector3 poised=origin+Up*(1.36f+load*.31f+drive*.12f+kick*.16f-anticip*.19f)+
                facing*(load*-.41f+drive*.56f+spineRecoil)+across*(.11f*Sin(t*3)+sway*.44f);
            skull.position=Vector3.Lerp(basePos,poised,grow)-Up*(fade*.54f);
            Vector3 aim=Vector3.Slerp((facing*.74f+across*.38f-Up*.12f).normalized,
                (facing*.97f+across*.035f-Up*(.16f+kick*.12f)).normalized,Ease(.70f,1.47f,t));
            skull.rotation=Quaternion.LookRotation(aim,Up)*Quaternion.Euler(-load*8+drive*4.8f,-sway*51,-8-load*6+sway*16);
            skull.localScale=Vector3.one*(.22f+.86f*grow)*(1-fade*.26f);
            float open=4+11*load+30*Ease(1.18f,1.51f,t)*(1-Ease(2.17f,2.79f,t))+3.1f*kick;
            jaw.localRotation=Quaternion.Euler(open,0,0);
            mouthOutlet.localPosition=new Vector3(0,-.095f-open*.0045f,.93f);
            foreach(var p in dragonPieces)Paint(p,t,life,load*.47f+drive*.81f,fade*.94f);
            // Visible neck silhouette follows the same spine arc as the head, including wind-up and recoil.
            Vector3 midA=basePos+Up*(1.26f*grow)+facing*.65f-across*.57f,
                midB=skull.position-facing*(.62f+.32f*load)+Up*.05f,
                end=skull.position-skull.forward*.47f*grow;
            if(life>.006f)
            {
                for(int i=0;i<SpineRings;i++)
                {
                    float u=i/(SpineRings-1f);
                    Vector3 at=Path(basePos,midA,midB,end,u);
                    var tangent=(Path(basePos,midA,midB,end,u+.013f)-Path(basePos,midA,midB,end,u-.013f)).normalized;
                    var s=Vector3.Cross(tangent,across).normalized;if(s.sqrMagnitude<.09f)s=Vector3.right;
                    var n=Vector3.Cross(tangent,s).normalized;
                    float r=Lerp(.59f,.32f,u)*grow*(1-fade*.30f)*(1+.065f*Sin(u*39-t*5))
                        *Lerp(.43f,1f,Ease(.01f,.24f,u));
                    for(int j=0;j<SpineSides;j++){
                        float a=j*(PI*2)/SpineSides;
                        var norm=s*Cos(a)+n*Sin(a); int idx=i*SpineSides+j;
                        neckVertices[idx]=at+norm*r;neckNormals[idx]=norm;
                    }
                }
                neckMesh.vertices=neckVertices;neckMesh.normals=neckNormals;neckMesh.bounds=new Bounds(Up*1.1f,new Vector3(14,7,10));
            }
            neckDraw.enabled=life>.006f;
            for(int j=0;j<plates.Count;j++)
            {
                var p=plates[j];float u=.24f+j*.072f;
                var pos=Path(basePos,midA,midB,end,u);
                var tangent=(Path(basePos,midA,midB,end,u+.014f)-Path(basePos,midA,midB,end,u-.014f)).normalized;
                var top=Vector3.ProjectOnPlane(Up,tangent).normalized;
                if(top.sqrMagnitude<.04f)top=Vector3.ProjectOnPlane(-facing,tangent).normalized;
                if(tangent.sqrMagnitude>.01f&&top.sqrMagnitude>.01f)p.Tr.rotation=Quaternion.LookRotation(tangent,top);
                p.Tr.position=pos+top*Lerp(.46f,.28f,u)*grow;
                p.Tr.localScale=new Vector3(.81f,.85f,.97f)*(.53f+.44f*grow);
            }
            Vector3 mouth=mouthOutlet.position;
            float front=Ease(1.43f,2.09f,t);
            inlet.Tr.position=mouth;inlet.Tr.rotation=face;
            inlet.Tr.localScale=Vector3.one*(.32f+.45f*load+.42f*drive);
            Paint(inlet,t,load*.68f+exhaust*.91f,front,0,Ice);
            bog.Tr.position=origin-facing*.62f+Up*.26f; bog.Tr.rotation=face;
            bog.Tr.localScale=new Vector3(3.93f,2.38f,1);
            Paint(bog,t,life*.68f,front,0);
            cloud.Tr.position=mouth+facing*(2.64f*front)-Up*.32f;
            cloud.Tr.rotation=face; cloud.Tr.localScale=new Vector3(4.09f,2.30f,1);
            Paint(cloud,t,exhaust*.47f,Clamp01((t-1.29f)*.66f),0);
            foreach(var p in plumes)DrawFlow(p,mouth,t,front,exhaust);
            for(int j=0;j<vaporPuffs.Count;j++)
            {
                float age=t-1.385f-j*.064f;
                float u=Clamp01(age/(.61f+j*.022f));
                float run=Ease(0,1,u)*(.74f+.23f*Abs(Sin(j*.718f)));
                var p=vaporPuffs[j];
                p.Tr.position=BreathPath(mouth,run,t,j%6)+Up*(run*.29f*Sin(j*.77f));
                p.Tr.rotation=face*Quaternion.Euler(0,0,-13f+32f*Sin(j*3.7f+u));
                p.Tr.localScale=new Vector3(.84f+u*2.11f,.33f+u*1.18f,1);
                Paint(p,t,Sin(PI*u)*exhaust*(.64f+.35f*Cos(j)),u,j*2.1f,j%3==0?Orchid:Ice);
            }
            for(int j=0;j<motes.Count;j++)
            {
                var p=motes[j];
                float narrow=Frac(t*1.98f+j*.088f);
                float a=j*2.39996f;
                float r=(.34f+1.35f*Abs(Sin(j*8.273f)))*(1-narrow);
                Vector3 toward=mouth+facing*(.13f+(1-narrow)*1.72f)+Up*(Sin(a+t*4)*r)+across*(Cos(a+t*4)*r);
                float wave=Frac(t*1.33f+j*.057f),e=wave*front;
                Vector3 outward=BreathPath(mouth,e,t,j%6)+Up*(Sin(a)*.42f*e)+across*(Cos(a)*1.07f*e);
                float transfer=Ease(1.42f,1.68f,t);
                p.Tr.position=Vector3.Lerp(toward,outward,transfer);
                p.Tr.rotation=face;p.Tr.localScale=Vector3.one*(.082f+.17f*Abs(Cos(j*2.1f)));
                Paint(p,t,load*(1-transfer)*Sin(narrow*PI)*.93f+exhaust*Sin(wave*PI)*.54f,front,j,j%6==0?Bronze:Ice);
            }
            for(int j=0;j<pressure.Count;j++)
            {
                var p=pressure[j]; float u=Clamp01((t-1.43f-j*.073f)/.73f);
                p.Tr.position=BreathPath(mouth,u,t,1);p.Tr.rotation=Quaternion.LookRotation(facing,Up);
                p.Tr.localScale=new Vector3(.32f+u*2.38f,.36f+u*1.04f,1);
                Paint(p,t,exhaust*Sin(PI*u)*.53f,u,j,Ice);
            }
            for(int j=0;j<afterimages.Count;j++)
            {
                var p=afterimages[j];float u=Clamp01((t-1.60f-.038f*j)/.91f);
                float lane=j%2==0?1:-1;
                p.Tr.position=new Vector3(-2.03f+.48f*j,.14f+.22f*Sin(PI*u),lane*(1.11f+.36f*u));
                p.Tr.rotation=face;p.Tr.localScale=new Vector3(1.46f+u*.51f,.88f+u*.46f,1);
                Paint(p,t,Sin(PI*u)*.51f,u,j,j%2==0?Ice:Orchid);
            }
            foreach(var p in phasing)DrawPhase(p,t);
        }

        Vector3 BreathPath(Vector3 mouth,float u,float t,int i)
        {
            float lane=(i%3-1);
            return mouth+facing*(6.34f*u)+Up*(-.63f*u+.36f*Sin(u*PI)+.11f*Sin(u*20-t*8+i)*u)+
                across*(lane*1.93f*u*u+.17f*Sin(u*22-t*7+i)*u);
        }
        void DrawFlow(Flow flow,Vector3 mouth,float t,float front,float a)
        {
            flow.Surface.enabled=a>.005f;
            if(!flow.Surface.enabled)return;
            for(int j=0;j<FlowSteps;j++)
            {
                float u=j/(FlowSteps-1f);
                Vector3 at=BreathPath(mouth,u,t,flow.Index);
                Vector3 spread=Vector3.Slerp(across,Up,(flow.Index%2==0?.45f:.84f)).normalized;
                float width=.092f+u*(.71f+.39f*Sin(u*PI)+.17f*(flow.Index%3));
                for(int k=0;k<3;k++){
                    int idx=j*3+k;float s=k-1;
                    flow.V[idx]=at+spread*width*s+Up*(k==1?.11f*u:0);
                    flow.N[idx]=Vector3.Cross(facing,spread);
                }
            }
            flow.Mesh.vertices=flow.V;flow.Mesh.normals=flow.N;
            flow.Mesh.bounds=new Bounds(Up*1.3f,new Vector3(16,9,12));
            Paint(flow.Surface,t,a*(.58f+.071f*(flow.Index%3)),front,flow.Index*.77f);
        }
        void DrawPhase(Phase p,float t)
        {
            float dt=t-p.Kick;
            float move=Ease(-.025f,.52f,dt), u=Clamp01(dt/.76f);
            float shine=Ease(-.08f,.064f,dt)*(1-Ease(.30f,.84f,dt));
            Vector3 at=p.Mark.At;
            p.Seal.Tr.position=at+Up*.061f;p.Seal.Tr.rotation=Quaternion.Euler(90,0,0);
            p.Seal.Tr.localScale=Vector3.one*(1.26f+u*.41f);
            Paint(p.Seal,t,shine,u,p.Kick,Ice);
            p.Dust.Tr.position=at+Up*(.19f+u*.52f);p.Dust.Tr.rotation=face;
            p.Dust.Tr.localScale=Vector3.one*(1.31f+.32f*u);
            Paint(p.Dust,t,shine*.91f,u,p.Kick,Ice);
            p.Core.Tr.position=at+Up*(.39f+move*.30f);p.Core.Tr.rotation=face;
            p.Core.Tr.localScale=new Vector3(.51f,.92f,1);
            Paint(p.Core,t,shine*1.19f*(1-Ease(.13f,.36f,dt)),u,p.Kick,Orchid);
            if(!p.Echo)return;
            p.Echo.position=p.Origin+Up*(.68f*move)+facing*(.20f*move);
            p.Echo.rotation=Quaternion.Slerp(p.Rotation,face*Quaternion.Euler(17,7,11),move);
            p.Echo.localScale=p.Scale*(1-Ease(.11f,.57f,dt)*.996f);
            p.Echo.gameObject.SetActive(dt<.59f);
        }
        void Update(){float t=Time.unscaledTime-born;if(t>=Duration)Destroy(gameObject);else Sample(t);}
        void OnDestroy()
        {
            foreach(var m in meshes)if(Application.isPlaying)Destroy(m);else DestroyImmediate(m);
            foreach(var mat in materials)if(Application.isPlaying)Destroy(mat);else DestroyImmediate(mat);
        }
    }
}
