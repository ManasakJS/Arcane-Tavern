using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class GreatTimeChaosSignature : MonoBehaviour
    {
        public const string CardId="dec12-gray-059";
        public const float Duration=4;
        static readonly Vector3 Up=Vector3.up;
        static readonly Color Gold=new(.82f,.59f,.27f), Silver=new(.69f,.83f,1), Violet=new(.62f,.36f,1);
        public readonly struct Mark
        {
            public readonly string Id;
            public readonly Vector3 At;
            public readonly bool Grave;
            public readonly int Wave;
            public Mark(string id,Vector3 at,bool grave,int wave){Id=id;At=at;Grave=grave;Wave=wave;}
        }

        public static int Collect(IReadOnlyList<GameEventDto> events,int index,Func<string,string,Vector3?> board,
            Func<string,Vector3> grave,List<Mark> marks)
        {
            var cast=events[index];
            if(cast?.type!="SPELL_CAST"||cast.cardId!=CardId) return 0;
            List<List<TemporalChaosTargetDto>> waves=null;
            var exiles=new Dictionary<string,string>();
            for(int i=index+1;i<events.Count;i++)
            {
                var e=events[i];
                if(e==null)continue;
                if(e.type is "SPELL_CAST" or "CARD_PLAYED" or "TURN_STARTED" or "TURN_ENDED" or "ABILITY_ACTIVATED")break;
                if(e.type=="TEMPORAL_CHAOS_RESOLVED"&&waves==null)waves=e.waves;
                if(e.type=="CREATURE_LEFT_BOARD"&&e.destination=="EXILE"&&!string.IsNullOrEmpty(e.instanceId)&&
                    !string.IsNullOrEmpty(e.ownerId))exiles[e.instanceId]=e.ownerId;
            }
            if(waves==null)return 0;
            var seen=new HashSet<string>();
            for(int i=0;i<waves.Count;i++)
            {
                if(waves[i]==null)continue;
                var usedSide=new HashSet<string>();
                foreach(var v in waves[i])
                {
                    if(v==null||(v.ownerId!="player"&&v.ownerId!="ai")||usedSide.Contains(v.ownerId))continue;
                    if(v.zone=="GRAVE")
                    {
                        usedSide.Add(v.ownerId);
                        marks.Add(new Mark(null,grave(v.ownerId),true,i));
                    }
                    if(v.zone=="BOARD"&&!string.IsNullOrEmpty(v.instanceId)&&
                        exiles.TryGetValue(v.instanceId,out var owner)&&owner==v.ownerId&&seen.Add(v.instanceId))
                    {
                        var at=board(v.ownerId,v.instanceId);
                        if(at.HasValue)
                        {
                            usedSide.Add(v.ownerId);
                            marks.Add(new Mark(v.instanceId,at.Value,false,i));
                        }
                    }
                }
            }
            return waves.Count;
        }
        readonly struct Part
        {
            public readonly Transform Tr;
            public readonly Renderer Draw;
            public Part(Transform tr,Renderer draw){Tr=tr;Draw=draw;}
        }
        sealed class Pull
        {
            public Mark Mark;
            public Part Halo, Flare;
            public readonly List<Part> Trails=new();
            public Transform View;
            public Vector3 Initial, Size;
            public Quaternion Rotation;
        }
        sealed class Shard
        {
            public Part Part;
            public Vector3 Rest, Spin;
            public float Turn, Size;
        }
        sealed class Ring
        {
            public Transform Model;
            public Renderer[] Pieces;
            public float Speed, Incline, Radius;
        }
        readonly List<Mesh> meshes=new();
        readonly List<Material> materials=new();
        readonly List<Pull> pulls=new();
        readonly List<Shard> shards=new();
        readonly List<Part> motes=new(),orbitSparks=new(),avatarDrift=new(),burstRings=new();
        readonly List<Ring> gyros=new();
        readonly List<Renderer> metal=new();
        Part gate,dust,glass,topSand,lowerSand,sandColumn,arclock;
        Transform clock;
        MaterialPropertyBlock props;
        Quaternion face;
        Vector3 center;
        float born,lastWave;
        int waveCount;

        public static GreatTimeChaosSignature Play(Transform parent,Vector3 at,int waves,IReadOnlyList<Mark> marks)
        {
            var shader=Resources.Load<Shader>("GreatTimeChaosSignature");
            if(!shader||!shader.isSupported)return null;
            var fx=new GameObject("Signature: Great Time Chaos").AddComponent<GreatTimeChaosSignature>();
            fx.transform.SetParent(parent,true);
            fx.Build(shader,at,waves,marks);
            return fx;
        }
        public bool AssignConfirmedExile(string id,Transform view)
        {
            if(!view||string.IsNullOrEmpty(id))return false;
            foreach(var a in pulls)
            {
                if(a.Mark.Grave||a.Mark.Id!=id||a.View)continue;
                view.SetParent(transform,true);
                a.View=view;a.Initial=view.position;a.Size=view.localScale;a.Rotation=view.rotation;
                return true;
            }
            return false;
        }
        Material Surface(Shader s,int layer,int order,Color tint,string tex=null)
        {
            var m=new Material(s){renderQueue=order};m.SetFloat("_Layer",layer);m.SetFloat("_DepthMode",layer==0?1:0);
            m.SetColor("_Tint",tint);
            if(tex!=null)m.SetTexture("_Sheet",Resources.Load<Texture2D>("SpellFx/"+tex));
            materials.Add(m);return m;
        }
        Transform Node(string name,Transform parent)
        {
            var o=new GameObject(name);o.transform.SetParent(parent,false);return o.transform;
        }
        Part Create(string name,PrimitiveType type,Transform parent,Material surface,Vector3 pos,Vector3 size)
        {
            var o=GameObject.CreatePrimitive(type);o.name=name;o.transform.SetParent(parent,false);
            if(o.TryGetComponent<Collider>(out var c))c.enabled=false;
            o.transform.localPosition=pos;o.transform.localScale=size;
            var r=o.GetComponent<Renderer>();r.sharedMaterial=surface;r.shadowCastingMode=ShadowCastingMode.Off;
            return new Part(o.transform,r);
        }
        Part CreateMesh(string name,Transform parent,Material surface,Mesh mesh)
        {
            var tr=Node(name,parent);
            tr.gameObject.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=tr.gameObject.AddComponent<MeshRenderer>();r.sharedMaterial=surface;r.shadowCastingMode=ShadowCastingMode.Off;
            return new Part(tr,r);
        }

        Mesh SpinShape(string title,float[] y,float[] radius,int slices)
        {
            var m=new Mesh{name=title};
            var verts=new Vector3[y.Length*(slices+1)];
            var normals=new Vector3[verts.Length];var uv=new Vector2[verts.Length];var tri=new List<int>();
            for(int i=0;i<y.Length;i++)
            {
                int below=Max(0,i-1),above=Min(y.Length-1,i+1);
                float slope=(radius[above]-radius[below])/Max(.002f,y[above]-y[below]);
                for(int j=0;j<=slices;j++)
                {
                    int k=i*(slices+1)+j;float a=j*PI*2/slices;
                    verts[k]=new Vector3(Cos(a)*radius[i],y[i],Sin(a)*radius[i]);
                    normals[k]=new Vector3(Cos(a),-slope,Sin(a)).normalized;
                    uv[k]=new Vector2(j/(float)slices,i/(y.Length-1f));
                    if(i<y.Length-1&&j<slices)tri.AddRange(new[]{k,k+slices+1,k+1,k+1,k+slices+1,k+slices+2});
                }
            }
            m.vertices=verts;m.normals=normals;m.uv=uv;m.SetTriangles(tri,0);m.RecalculateBounds();meshes.Add(m);return m;
        }

        // Hard bevels and multiple narrow rails catch glints as the rings precess.
        Mesh BandMesh(float radius,float width,float depth)
        {
            const int slices=112;
            var v=new Vector3[(slices+1)*8];var uv=new Vector2[v.Length];var indices=new List<int>(slices*48);
            for(int k=0;k<=slices;k++)
            {
                float a=k*2*PI/slices;var d=new Vector3(Cos(a),0,Sin(a));
                for(int j=0;j<8;j++)
                {
                    float q=(j+.5f)*2*PI/8;
                    int at=k*8+j;
                    v[at]=d*(radius+Cos(q)*width)+Up*(Sin(q)*depth);
                    uv[at]=new Vector2(k/(float)slices,j/8f);
                    if(k==slices)continue;
                    int next=k*8+(j+1)%8;
                    indices.AddRange(new[]{at,next,at+8,next,next+8,at+8});
                }
            }
            var mesh=new Mesh{name="Beveled horological rail"};
            mesh.vertices=v;mesh.uv=uv;mesh.SetTriangles(indices,0);mesh.RecalculateNormals();mesh.RecalculateBounds();
            meshes.Add(mesh);return mesh;
        }

        void AddHourglass(Material brass,Material obsidian,Material glaze,Material sand)
        {
            clock=Node("Cracked hourglass rigid body",transform);
            var bead=BandMesh(.68f,.076f,.056f);
            var gilt=BandMesh(.714f,.018f,.019f);
            var insert=BandMesh(.638f,.022f,.032f);
            var exteriorLettering=Inlays(.49f,true);
            var medallion=BandMesh(.250f,.015f,.016f);
            var bezel=BandMesh(.548f,.013f,.014f);
            foreach(float sign in new[]{-1f,1f})
            {
                var faceRing=CreateMesh("Hammered crown",clock,obsidian,bead);faceRing.Tr.localPosition=Up*(.94f*sign);metal.Add(faceRing.Draw);
                for(int j=0;j<2;j++)
                {
                    var ring=CreateMesh("Inlaid gold rail",clock,brass,gilt);
                    ring.Tr.localPosition=Up*(sign*(.91f+.078f*j));metal.Add(ring.Draw);
                }
                var inner=CreateMesh("Engraved fastening rail",clock,brass,insert);inner.Tr.localPosition=Up*(.85f*sign);metal.Add(inner.Draw);
                var cap=Create("Dark bronze end plate",PrimitiveType.Cylinder,clock,obsidian,Up*(.955f*sign),new Vector3(1.29f,.038f,1.29f));
                metal.Add(cap.Draw);
                var dial=CreateMesh("Gilt clock engraving",clock,brass,exteriorLettering);
                dial.Tr.localPosition=Up*(.999f*sign);metal.Add(dial.Draw);
                var inset=CreateMesh("Astral inscription edge",clock,brass,bezel);
                inset.Tr.localPosition=Up*(1.007f*sign);metal.Add(inset.Draw);
                var esc=CreateMesh("Hourglass crown medallion",clock,brass,medallion);
                esc.Tr.localPosition=Up*(1.005f*sign);metal.Add(esc.Draw);
                for(int j=0;j<6;j++)
                {
                    float w=j*PI/3;
                    var arrow=Create("Filigree radial crown inlay",PrimitiveType.Cube,clock,brass,
                        new Vector3(Cos(w)*.161f,1.005f*sign,Sin(w)*.161f),new Vector3(.009f,.014f,.149f));
                    arrow.Tr.localRotation=Quaternion.LookRotation(new Vector3(Cos(w),0,Sin(w)),Up);metal.Add(arrow.Draw);
                }
            }
            for(int k=0;k<3;k++)
            {
                float a=2*PI*k/3+.28f;
                var d=new Vector3(Cos(a),0,Sin(a));
                var spindle=Create("Long hammered spindle",PrimitiveType.Cylinder,clock,obsidian,d*.656f,new Vector3(.082f,.91f,.082f));metal.Add(spindle.Draw);
                for(int j=0;j<4;j++)
                {
                    var clasp=Create("Turned brass spindle joins",PrimitiveType.Cylinder,clock,brass,d*.656f+Up*((j-1.5f)*.54f),new Vector3(.130f,.027f,.130f));
                    metal.Add(clasp.Draw);
                }
            }
            glass=CreateMesh("Twin glass chambers with etched fractures",clock,glaze,SpinShape("Glass lathes",
                new[]{-.88f,-.77f,-.65f,-.46f,-.28f,-.13f,-.047f,0,.047f,.13f,.28f,.46f,.65f,.77f,.88f},
                new[]{.475f,.562f,.565f,.490f,.345f,.189f,.090f,.068f,.090f,.189f,.345f,.490f,.565f,.562f,.475f},48));
            var mound=SpinShape("Granular time sand",new[]{-.26f,-.18f,-.07f,.07f,.18f,.29f},
                new[]{.39f,.515f,.48f,.34f,.18f,.008f},36);
            topSand=CreateMesh("Reversing sand upper reservoir",clock,sand,mound);
            lowerSand=CreateMesh("Reversing sand lower reservoir",clock,sand,mound);
            sandColumn=Create("Needle-thread of hourglass sand",PrimitiveType.Cylinder,clock,sand,Vector3.zero,new Vector3(.036f,.53f,.036f));
        }

        Mesh Inlays(float radius,bool primary)
        {
            var v=new List<Vector3>();var uv=new List<Vector2>();var ix=new List<int>();
            Vector3[] normals={Vector3.right,Vector3.left,Up,-Up,Vector3.forward,Vector3.back};
            void Bar(Vector3 at,Vector3 size,Quaternion rotation)
            {
                foreach(var n in normals)
                {
                    Vector3 u=Vector3.Cross(n,Abs(n.y)>.8f?Vector3.right:Up);
                    Vector3 d=Vector3.Cross(n,u);
                    int start=v.Count;
                    for(int c=0;c<4;c++)
                    {
                        Vector3 p=(n+u*(c%2==0?-1:1)+d*(c<2?-1:1))*.5f;
                        v.Add(at+rotation*Vector3.Scale(size,p));
                        uv.Add(new Vector2(c%2,c/2));
                    }
                    ix.AddRange(new[]{start,start+1,start+2,start+2,start+1,start+3});
                }
            }
            for(int j=0;j<48;j++)
            {
                bool main=j%4==0;
                if(main!=primary)continue;
                float a=j*(2*PI)/48;
                var d=new Vector3(Cos(a),0,Sin(a));
                Bar(d*(radius-.103f),new Vector3(main?.024f:.014f,.025f,main?.14f:.064f),Quaternion.LookRotation(d,Up));
                if(main) Bar(d*(radius+.079f),Vector3.one*.063f,Quaternion.Euler(0,45-a*Rad2Deg,27f));
            }
            var mesh=new Mesh{name="Batched inlaid dial markers"};
            mesh.SetVertices(v);mesh.SetUVs(0,uv);mesh.SetTriangles(ix,0);mesh.RecalculateNormals();mesh.RecalculateBounds();
            meshes.Add(mesh);return mesh;
        }


        Ring Gyre(Material dark,Material trim,float radius,float angle,float speed)
        {
            var node=Node("Independent clockwork orbit",transform);
            CreateMesh("Engraved silver inner gimbal",node,dark,BandMesh(radius,.028f,.026f));
            var bevel=CreateMesh("Silver double filigree",node,trim,BandMesh(radius-.086f,.015f,.019f));bevel.Tr.localPosition=Up*.018f;
            CreateMesh("Minor silver tick inlays",node,dark,Inlays(radius,false));
            CreateMesh("Seven-glyph time calibration inlays",node,trim,Inlays(radius,true));
            return new Ring{Model=node,Pieces=node.GetComponentsInChildren<Renderer>(),Radius=radius,Incline=angle,Speed=speed};
        }

        void Build(Shader s,Vector3 at,int waves,IReadOnlyList<Mark> marks)
        {
            props=new MaterialPropertyBlock();
            face=Camera.main?Camera.main.transform.rotation:Quaternion.Euler(55,0,0);
            center=at;born=Time.unscaledTime;waveCount=waves;
            lastWave=WaveAt(Max(0,waves-1));
            var bronze=Surface(s,0,3032,Gold);
            var obsidian=Surface(s,0,3032,new Color(.28f,.259f,.232f));
            var chr=Surface(s,1,3040,Silver);
            var sand=Surface(s,2,3036,Gold);
            var steel=Surface(s,3,3034,new Color(.22f,.29f,.47f));
            var sterling=Surface(s,3,3035,Silver);
            var floor=Surface(s,4,3027,Violet);
            var trail=Surface(s,5,3041,Violet,"clock");
            var wave=Surface(s,6,3042,Silver);
            var radiance=Surface(s,7,3044,Silver);
            var whirl=Surface(s,8,3035,Violet);
            gate=Create("Open time aperture",PrimitiveType.Quad,transform,floor,at,Vector3.one);
            gate.Tr.rotation=Quaternion.Euler(90,0,0);
            dust=Create("Effekseer clock fragments",PrimitiveType.Quad,transform,trail,at,Vector3.one);
            arclock=Create("Torn halo behind hourglass",PrimitiveType.Quad,transform,whirl,at,Vector3.one);
            AddHourglass(bronze,obsidian,chr,sand);
            gyros.Add(Gyre(steel,sterling,1.65f,29f,79f));
            gyros.Add(Gyre(steel,sterling,2.03f,62f,-96f));
            gyros.Add(Gyre(steel,sterling,2.57f,79f,63f));
            gyros.Add(Gyre(steel,sterling,2.79f,14f,-49f));
            var splinter=new Mesh{name="Faceted prism of shattered time glass"};
            splinter.vertices=new Vector3[]{new(-.35f,-.46f,.12f),new(.44f,-.31f,.14f),new(.14f,.57f,.04f),
                new(.06f,-.19f,-.24f),new(-.25f,-.05f,.30f)};
            splinter.uv=new Vector2[]{new(0,0),new(1,0),new(.56f,1),new(.65f,.17f),new(.18f,.48f)};
            splinter.triangles=new[]{0,1,4,1,2,4,2,0,4,1,0,3,2,1,3,0,2,3};
            splinter.RecalculateNormals();splinter.RecalculateBounds();meshes.Add(splinter);
            for(int j=0;j<38;j++)
            {
                var p=CreateMesh("Suspended glass shards",transform,j%5==0?sterling:chr,splinter);
                float a=j*2.39996f, r=.61f+.98f*Abs(Cos(j*5.601f));
                shards.Add(new Shard{Part=p,Rest=new Vector3(Cos(a)*r,Sin(a*3)*.78f,Sin(a)*r),
                    Spin=new Vector3(Cos(a)*63,66+Sin(a)*96,Cos(a*5)*89),Turn=a,Size=.048f+.136f*Abs(Sin(a*3.7f))});
            }
            for(int j=0;j<36;j++)motes.Add(Create("Silver and lilac orbit sparks",PrimitiveType.Quad,transform,radiance,at,Vector3.one));
            for(int j=0;j<12;j++)orbitSparks.Add(Create("High-speed escapement sparks",PrimitiveType.Quad,transform,radiance,at,Vector3.one));
            for(int j=0;j<10;j++)avatarDrift.Add(Create("Hourglass sand micrograins",PrimitiveType.Quad,transform,radiance,at,Vector3.one));
            for(int j=0;j<waveCount;j++)burstRings.Add(Create("Confirmed temporal round pulse",PrimitiveType.Quad,transform,wave,at,Vector3.one));
            foreach(var v in marks)
            {
                var p=new Pull{Mark=v,Halo=Create("Verified exile target halo",PrimitiveType.Quad,transform,wave,v.At,Vector3.one),
                    Flare=Create(v.Grave?"Grave echo, no card identity":"Public board exile",PrimitiveType.Quad,transform,trail,v.At,Vector3.one)};
                for(int j=0;j<11;j++)p.Trails.Add(Create("Rift pull streak",PrimitiveType.Quad,transform,radiance,v.At,Vector3.one));
                pulls.Add(p);
            }
            Sample(0);
        }
        float WaveAt(int n)=>1.41f+n*Min(.52f,1.39f/Max(1,waveCount-1));
        static float Phase(float a,float b,float t){float u=InverseLerp(a,b,t);return u*u*u*(u*(u*6-15)+10);}
        static float Fract(float x)=>x-Floor(x);
        void Paint(Part p,float t,float alpha,float control,float seed,Color? color=null)=>Paint(p.Draw,t,alpha,control,seed,color);
        void Paint(Renderer r,float t,float alpha,float control,float seed,Color? color=null)
        {
            props.Clear();props.SetVector("_State",new Vector4(t,alpha,control,seed));
            if(color.HasValue)props.SetColor("_Tint",color.Value);
            r.SetPropertyBlock(props);
        }

        public void Sample(float t)
        {
            float outAt=waveCount==0?1.18f:Max(lastWave+.18f,2.73f);
            float close=Phase(outAt,3.87f,t);
            float strengthen=Phase(.084f,.86f,t)*(1-close);
            float strain=Phase(.69f,1.29f,t);
            float crack=waveCount==0?0:Phase(1.09f,1.49f,t);
            float jerk=0;
            for(int j=0;j<waveCount;j++)
            {
                float d=t-WaveAt(j);
                jerk+=Phase(-.09f,.055f,d)*(1-Phase(.09f,.35f,d));
            }
            jerk=Min(1.14f,jerk);
            float breath=Sin(t*4.8f)*.052f;
            Vector3 apex=center+Up*(.62f+.69f*Phase(.08f,.98f,t)-.37f*close+breath)+new Vector3(.13f*Sin(t*4.76f),.13f*jerk,.12f*Sin(t*2.9f));
            float catchUp=Phase(outAt,3.54f,t);
            float bodySize=(.38f+Phase(.17f,.87f,t)*.65f)*(1-close*.59f)*(waveCount==0?.73f:1);
            clock.position=apex;
            clock.rotation=Quaternion.Euler(38+Sin(t*3.7f)*9+jerk*13, -32+t*24-jerk*18,
                -23+strain*32-jerk*19-catchUp*13);
            clock.localScale=Vector3.one*bodySize;
            foreach(var m in metal)Paint(m,t,strengthen,jerk,0);
            Paint(glass,t,strengthen*.95f,crack*(.66f+jerk*.34f),0);
            float flow=.66f-.31f*strain+.21f*Sin(t*4.2f)*(strain*(1-close));
            topSand.Tr.localPosition=Up*(.56f+.17f*(1-flow));
            topSand.Tr.localRotation=Quaternion.Euler(0,0,180);
            topSand.Tr.localScale=new Vector3(.84f,.55f+.33f*flow,.84f);
            lowerSand.Tr.localPosition=Up*(-.63f+.10f*flow);
            lowerSand.Tr.localScale=new Vector3(.91f,.57f+.28f*(1-flow),.91f);
            sandColumn.Tr.localPosition=Up*.013f;
            Paint(topSand,t,strengthen*.73f,flow,0);Paint(lowerSand,t,strengthen*.85f,1-flow,0);Paint(sandColumn,t,strengthen*(.67f+.32f*jerk),flow,0);
            for(int j=0;j<gyros.Count;j++)
            {
                var g=gyros[j];
                float stepIn=Phase(.10f+j*.08f,.77f+j*.05f,t);
                float phi=g.Speed*(t+.31f*strain-.35f*catchUp)+12f*jerk*(j%2==0?1:-1);
                g.Model.position=Vector3.Lerp(center,apex,.54f+.078f*j)+Up*(.14f*Sin(t*4+j));
                g.Model.rotation=Quaternion.Euler(g.Incline-jerk*(j%2==0?9:-12)+Sin(t*2.1f+j)*12,
                    j*63f+phi*.51f,13f+j*27f+Sin(t*2+j)*8)*Quaternion.AngleAxis(phi,Up);
                g.Model.localScale=Vector3.one*(.52f+stepIn*.54f-close*.40f+jerk*.045f);
                foreach(var r in g.Pieces)Paint(r,t,stepIn*(1-close)*(.94f-j*.108f),jerk,j,
                    Color.Lerp(Silver,Violet,.19f+j*.12f));
            }
            gate.Tr.position=center+Up*.033f;gate.Tr.localScale=new Vector3(8.60f,6.28f,1);
            Paint(gate,t,strengthen*(.70f+.23f*jerk),jerk,0);
            dust.Tr.position=apex;dust.Tr.rotation=face;dust.Tr.localScale=new Vector3(5.46f+jerk*.70f,3.36f,1);
            Paint(dust,t,strengthen*(.62f+.55f*jerk),Clamp01(t*.29f),0);
            arclock.Tr.position=apex-Up*.21f;arclock.Tr.rotation=face*Quaternion.Euler(0,0,-22+t*19);
            arclock.Tr.localScale=new Vector3(5.67f,3.58f,1);
            Paint(arclock,t,(.41f+.42f*jerk)*strengthen,strain,.22f,Violet);
            foreach(var shard in shards)
            {
                float aim=Phase(1.15f,1.77f,t)*crack;
                var v=shard.Rest;
                var spin=Quaternion.Euler(8f*Sin(t*2+shard.Turn),t*(48+shard.Turn*6),18f*Sin(t*3+shard.Turn));
                shard.Part.Tr.position=apex+spin*v*(.64f+aim*.93f- close*.38f+jerk*.37f);
                shard.Part.Tr.rotation=Quaternion.Euler(shard.Spin*t+new Vector3(19,27,48)*jerk);
                shard.Part.Tr.localScale=new Vector3(shard.Size*1.04f,shard.Size*2.37f,shard.Size*.61f)*(1+aim*.57f);
                Paint(shard.Part,t,strengthen*(.31f+.56f*aim),crack,shard.Turn);
            }
            for(int j=0;j<motes.Count;j++)
            {
                float a=j*2.39996f+t*(2.27f+(j%3)*.47f)+strain*.76f-catchUp*.73f;
                float r=(.72f+2.25f*Abs(Sin(j*4.9f)))*(.66f+strengthen*.35f);
                var p=motes[j];
                p.Tr.position=apex+new Vector3(Cos(a)*r,.66f*Sin(a+j*1.24f),Sin(a)*r*.64f);
                p.Tr.rotation=face;
                p.Tr.localScale=Vector3.one*(.10f+.22f*Abs(Cos(j*2)));
                Paint(p,t,strengthen*(.32f+.51f*Pow(.50f+.5f*Sin(t*8+j),3)),strain,j,j%4==0?Gold:Violet);
            }
            for(int j=0;j<orbitSparks.Count;j++)
            {
                var p=orbitSparks[j];float a=j*.5236f+t*4.8f;
                p.Tr.position=apex+new Vector3(Cos(a)*2.79f,Sin(a*1.7f)*.62f,Sin(a)*1.86f);
                p.Tr.rotation=face*Quaternion.Euler(0,0,a*Rad2Deg+90);
                p.Tr.localScale=new Vector3(.47f+.56f*jerk,.14f,1);
                Paint(p,t,strengthen*(.34f+jerk*.89f),jerk,j,Silver);
            }
            for(int j=0;j<avatarDrift.Count;j++)
            {
                var p=avatarDrift[j];float u=Fract((t+(j*.13f))*(1.4f+.26f*jerk));
                if(j%3==0)u=1-u;
                p.Tr.position=clock.TransformPoint(new Vector3(.12f*Sin(j+t*3)*Abs(2*u-1),Lerp(-.66f,.66f,u),.11f*Cos(j+t*4)));
                p.Tr.rotation=face;
                p.Tr.localScale=Vector3.one*.14f;
                Paint(p,t,strengthen*Sin(PI*u)*.69f,jerk,j,Gold);
            }
            for(int j=0;j<burstRings.Count;j++)
            {
                float age=t-WaveAt(j);
                float pulse=Phase(-.03f,.08f,age)*(1-Phase(.17f,.68f,age));
                var p=burstRings[j];p.Tr.rotation=Quaternion.Euler(90,0,0);
                p.Tr.position=center+Up*.061f;p.Tr.localScale=Vector3.one*(4.40f+Clamp01(age/.68f)*4.64f);
                Paint(p,t,pulse,Clamp01(age/.68f),j,Color.Lerp(Silver,Violet,j*.23f));
            }
            foreach(var target in pulls)DrawPull(target,t,apex);
        }

        static Vector3 PullPath(Vector3 a,Vector3 b,float u,float signed)
        {
            float rise=Sin(PI*Clamp01(u));
            return Vector3.Lerp(a,b,u)+Up*(.68f*rise)+new Vector3(signed*rise*.43f,0,-signed*rise*.34f);
        }
        void DrawPull(Pull p,float t,Vector3 apex)
        {
            float s=t-WaveAt(p.Mark.Wave);
            var hue=p.Mark.Grave?Violet:Silver;
            var at=p.Mark.At;
            float u=Phase(-.06f,.71f,s);
            float d=Clamp01((s+.03f)/.62f);
            float pulse=Phase(-.079f,.048f,s)*(1-Phase(.16f,.57f,s));
            p.Halo.Tr.position=at+Up*.065f;
            p.Halo.Tr.rotation=Quaternion.Euler(90,0,0);p.Halo.Tr.localScale=Vector3.one*(1.30f+d*.75f);
            Paint(p.Halo,t,pulse,d,p.Mark.Wave,hue);
            p.Flare.Tr.rotation=face;p.Flare.Tr.position=at+Up*(.16f+.47f*d);p.Flare.Tr.localScale=Vector3.one*(1.11f+d*.63f);
            Paint(p.Flare,t,pulse,u,p.Mark.Wave,hue);
            if(p.View)
            {
                var arrival=center+Up*1.48f;
                p.View.position=PullPath(p.Initial,arrival,u,Sign(p.Initial.x+.02f));
                p.View.rotation=Quaternion.Slerp(p.Rotation,face*Quaternion.Euler(0,u*214,u*69),u);
                p.View.localScale=p.Size*(1-Phase(.09f,.79f,s)*.995f);
                p.View.gameObject.SetActive(s<.84f);
            }
            for(int j=0;j<p.Trails.Count;j++)
            {
                float progress=Phase(.005f+j*.017f,.56f+j*.017f,s);
                var jet=p.Trails[j];
                jet.Tr.position=PullPath(at+Up*.21f,apex,progress,Sign(at.x+.02f));
                jet.Tr.rotation=face*Quaternion.Euler(0,0,j*28.3f);
                jet.Tr.localScale=new Vector3(.16f,.35f,1)*(1+.75f*progress);
                Paint(jet,t,Sin(PI*progress)*(.91f-.043f*j),progress,j,hue);
            }
        }
        void Update(){float t=Time.unscaledTime-born;if(t>=Duration)Destroy(gameObject);else Sample(t);}
        void OnDestroy()
        {
            foreach(var mat in materials)if(Application.isPlaying)Destroy(mat);else DestroyImmediate(mat);
            foreach(var mesh in meshes)if(Application.isPlaying)Destroy(mesh);else DestroyImmediate(mesh);
        }
    }
}
