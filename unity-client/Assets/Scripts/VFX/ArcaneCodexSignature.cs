using System.Collections.Generic;
using ArcaneTavern.Cards;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class ArcaneCodexSignature : MonoBehaviour
    {
        public const string CardId="dec11-blue-019";
        public const float Duration=3.45f;
        static readonly string[] Generated={"dec11-blue-016","dec11-blue-017","dec11-blue-018"};
        static readonly Color[] Tiers={new(.20f,.84f,1f),new(.76f,.51f,1f),new(1f,.77f,.34f)};

        public static bool[] NewLocalVolumes(IReadOnlyList<ServerCardInstance> previous,
            IReadOnlyList<ServerCardInstance> next)
        {
            var matches=new bool[3];
            if(previous==null || next==null)return matches;
            var seen=new HashSet<string>();
            foreach(var c in previous)
                if(c!=null && !string.IsNullOrEmpty(c.instanceId)) seen.Add(c.instanceId);
            foreach(var c in next)
            {
                if(c==null || string.IsNullOrEmpty(c.instanceId) || !seen.Add(c.instanceId)) continue;
                for(int i=0;i<Generated.Length;i++)
                    if(c.cardId==Generated[i])matches[i]=true;
            }
            return matches;
        }

        readonly struct Piece
        {
            public readonly Transform Pose;
            public readonly Renderer Surface;
            public Piece(Transform p,Renderer r) { Pose=p; Surface=r; }
        }
        sealed class Copy
        {
            public int Tier;
            public Piece Face, Glow;
            public LineRenderer Ribbon;
            public readonly Vector3[] Track=new Vector3[20];
        }
        readonly List<Material> owned=new();
        readonly List<Copy> copies=new();
        readonly List<Piece> inked=new();
        MaterialPropertyBlock block;
        Transform book,left,right,leaf;
        readonly List<Mesh> folios=new();
        readonly Vector3[] flipVertices=new Vector3[17*9];
        Mesh turnMesh;
        Piece runes, inkWake, pageTurn, seam;
        Vector3 home;
        Quaternion eye;
        float started,dir;

        public static ArcaneCodexSignature Play(Transform parent,bool opponent,bool[] confirmed)
        {
            var shader=Resources.Load<Shader>("ArcaneCodexSignature");
            if(!shader || !shader.isSupported)return null;
            var fx=new GameObject("Signature: Supreme Arcane Codex").AddComponent<ArcaneCodexSignature>();
            fx.transform.SetParent(parent,true);
            fx.Build(shader,opponent,confirmed);
            return fx;
        }

        Transform Node(string name,Transform parent,Vector3 p)
        {
            var o=new GameObject(name);
            o.transform.SetParent(parent,false);o.transform.localPosition=p;
            return o.transform;
        }

        Material Mat(Shader shader,int mode,int queue,Color color,Texture texture=null)
        {
            var m=new Material(shader){renderQueue=queue};
            m.SetFloat("_Mode",mode); if(mode==0 || mode==1 || mode==6 || mode==7)m.SetFloat("_Depth",1); m.SetColor("_Hue",color);
            if(texture)m.SetTexture("_Image",texture);
            owned.Add(m);
            return m;
        }

        Piece Add(string name,Transform parent,PrimitiveType primitive,Material m,Vector3 p,Vector3 size,Quaternion q)
        {
            var o=GameObject.CreatePrimitive(primitive);o.name=name;
            if(o.TryGetComponent<Collider>(out var c))c.enabled=false;
            o.transform.SetParent(parent,false);o.transform.localPosition=p;
            o.transform.localRotation=q;o.transform.localScale=size;
            var r=o.GetComponent<Renderer>();r.sharedMaterial=m;
            r.shadowCastingMode=ShadowCastingMode.Off;r.receiveShadows=false;
            return new Piece(o.transform,r);
        }


        Piece MeshPiece(string name,Transform anchor,Mesh mesh,Material material)
        {
            Transform t=Node(name,anchor,Vector3.zero);
            t.gameObject.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=t.gameObject.AddComponent<MeshRenderer>();
            r.sharedMaterial=material;
            r.shadowCastingMode=ShadowCastingMode.Off;
            r.receiveShadows=false;
            folios.Add(mesh);
            return new Piece(t,r);
        }

        Mesh Cover(float mirror)
        {
            const int corners=4, detail=6, around=corners*detail, rings=4;
            var vertices=new Vector3[around*rings+2];var uv=new Vector2[vertices.Length];
            var sizes=new[]{.944f,1f,1f,.944f};
            var levels=new[]{-.132f,-.102f,-.045f,-.018f};
            for(int q=0;q<rings;q++)
                for(int c=0;c<corners;c++)
                    for(int d=0;d<detail;d++)
                    {
                        float a=(c*90f+90f*d/(detail-1))*Deg2Rad;
                        float cx=c==0||c==3?.46f:-.46f;
                        float cz=c<2?.647f:-.647f;
                        float x=(cx+.085f*Cos(a))*sizes[q], z=(cz+.085f*Sin(a))*sizes[q];
                        int j=q*around+c*detail+d;
                        vertices[j]=new Vector3((.55f+x)*mirror,levels[q],z);
                        uv[j]=new Vector2(.5f+x/.99f,.5f+z/1.38f);
                    }
            vertices[around*rings]=new Vector3(.55f*mirror,levels[0],0);
            vertices[around*rings+1]=new Vector3(.55f*mirror,levels[3],0);
            uv[around*rings]=uv[around*rings+1]=Vector2.one*.5f;
            var tri=new List<int>();
            for(int i=0;i<around;i++)
            {
                int j=(i+1)%around;
                for(int q=0;q<rings-1;q++)
                {
                    int k=q*around;
                    tri.AddRange(new[]{k+i,k+j,k+i+around,k+j,k+j+around,k+i+around});
                }
                tri.AddRange(new[]{around*rings,i,j,around*rings+1,3*around+j,3*around+i});
            }
            if(mirror<0) for(int i=0;i<tri.Count;i+=3)(tri[i+1],tri[i+2])=(tri[i+2],tri[i+1]);
            var mesh=new Mesh{name="Rounded inset grimoire cover"};mesh.vertices=vertices;mesh.uv=uv;mesh.SetTriangles(tri,0);
            mesh.RecalculateNormals();mesh.RecalculateBounds();return mesh;
        }

        void CurvePage(Vector3[] vertices,float side,float turn,float flex)
        {
            for(int row=0;row<9;row++)for(int col=0;col<17;col++)
            {
                float u=col/16f,v=row/8f;
                float sweep=turn+flex*Sin(u*PI*.87f)*(1+.20f*Cos(v*2*PI));
                float arc=.115f*Sin(u*PI)-.034f*u;
                float width=.99f*u;
                float z=(v-.5f)*1.36f*(1-.026f*Sin(u*PI))+.033f*Sin(4*u)*Sin(v*PI);
                vertices[row*17+col]=new Vector3(side*(width*Cos(sweep)-arc*Sin(sweep)),.079f+width*Sin(sweep)+arc*Cos(sweep),z);
            }
        }

        Mesh Paper(float side,bool animated)
        {
            var vertices=new Vector3[17*9];
            var uv=new Vector2[vertices.Length];
            var indices=new List<int>();
            for(int row=0;row<9;row++)for(int col=0;col<17;col++)
            {
                int j=row*17+col;
                uv[j]=new Vector2(col/16f,row/8f);
                if(row<8&&col<16)
                    indices.AddRange(side>0?new[]{j,j+17,j+1,j+1,j+17,j+18}:new[]{j,j+1,j+17,j+1,j+18,j+17});
            }
            CurvePage(vertices,side,0,0);
            var m=new Mesh{name=animated?"Turning arcane vellum":"Curved illuminated folio"};
            if(animated)m.MarkDynamic();
            m.vertices=vertices;m.uv=uv;m.SetTriangles(indices,0);
            m.RecalculateNormals();m.RecalculateBounds();
            return m;
        }

        void Build(Shader shader,bool opponent,bool[] confirmed)
        {
            started=Time.unscaledTime;
            block=new MaterialPropertyBlock();
            dir=opponent?1f:-1f;
            home=new Vector3(0,.125f,dir*.65f);
            eye=Camera.main?Camera.main.transform.rotation:Quaternion.Euler(55,0,0);
            book=Node("Floating hinged grimoire",transform,home);
            left=Node("Left brass hinge",book,Vector3.zero);
            right=Node("Right brass hinge",book,Vector3.zero);
            leaf=Node("Turning folio",book,Vector3.up*.075f);
            var plane=Quaternion.Euler(90,0,0);
            var cover=Mat(shader,6,3031,new Color(.075f,.19f,.46f));
            var gold=Mat(shader,0,3031,new Color(.72f,.46f,.14f));
            var edges=Mat(shader,7,3031,new Color(.40f,.49f,.56f));
            var paper=Mat(shader,1,3033,new Color(.09f,.24f,.53f));
            var leafMat=Mat(shader,1,3034,new Color(.17f,.40f,.74f));
            var pool=Mat(shader,2,3030,new Color(.20f,.55f,1f),Resources.Load<Texture2D>("SpellFx/arcane"));
            var wakes=Mat(shader,4,3036,new Color(.32f,.72f,1f),Resources.Load<Texture2D>("SpellFx/codex-ink-dust"));
            var pillar=Mat(shader,8,3035,new Color(.38f,.73f,1f));
            foreach(var pivot in new[]{left,right})
            {
                float side=pivot==left?-1:1;
                MeshPiece("Embossed rounded sapphire cover",pivot,Cover(side),cover);
                Add("Bound leaf edges",pivot,PrimitiveType.Cube,edges,new Vector3(.504f*side,-.035f,0),
                    new Vector3(.991f,.111f,1.356f),Quaternion.identity);
                inked.Add(MeshPiece("Curved blue illuminated folio",pivot,Paper(side,false),paper));
                foreach(float z in new[]{-.64f,.64f})
                {
                    Add("Brass corner claw A",pivot,PrimitiveType.Cube,gold,new Vector3(side*.994f,-.033f,z),
                        new Vector3(.115f,.107f,.164f),Quaternion.Euler(0,z>0?11:-11,0));
                    Add("Brass corner claw B",pivot,PrimitiveType.Cube,gold,new Vector3(side*.905f,-.037f,z*1.08f),
                        new Vector3(.167f,.108f,.070f),Quaternion.identity);
                }
            }
            Add("Rounded sapphire spine",book,PrimitiveType.Cylinder,cover,new Vector3(0,-.07f,0),
                new Vector3(.25f,.71f,.20f),Quaternion.Euler(90,0,0));
            for(int i=0;i<5;i++)
                Add("Forged binding boss",book,PrimitiveType.Cylinder,gold,new Vector3(0,-.066f,-.53f+i*.265f),
                    new Vector3(.255f,.028f,.213f),Quaternion.Euler(90,0,0));
            turnMesh=Paper(1,true);
            pageTurn=MeshPiece("Flexing ghost vellum",leaf,turnMesh,leafMat);
            seam=Add("White-blue magic from the spine",transform,PrimitiveType.Quad,pillar,home,Vector3.one,eye);
            runes=Add("Illuminated page reflection",transform,PrimitiveType.Quad,pool,home,new Vector3(3.5f,3.5f,1),plane);
            inkWake=Add("Effekseer ink dust",transform,PrimitiveType.Quad,wakes,home,Vector3.one,eye);

            // The opponent's hand is never inspected or displayed.
            if(!opponent && confirmed!=null)
            {
                for(int i=0;i<3&&i<confirmed.Length;i++)
                {
                    if(!confirmed[i])continue;
                    var texture=StreamingCardCatalog.GetCardArtTexture(Generated[i]);
                    if(!texture)continue;
                    var faceMat=Mat(shader,3,3037,Tiers[i],texture);
                    var dust=Mat(shader,4,3037,Tiers[i],Resources.Load<Texture2D>("SpellFx/codex-ink-dust"));
                    var ray=Mat(shader,5,3036,Tiers[i]);
                    var o=new Copy{Tier=i,Face=Add(Generated[i],transform,PrimitiveType.Quad,faceMat,home,Vector3.one,eye),
                        Glow=Add("Volume binding motes",transform,PrimitiveType.Quad,dust,home,Vector3.one,eye)};
                    o.Ribbon=new GameObject("Calligraphy ribbon").AddComponent<LineRenderer>();
                    o.Ribbon.transform.SetParent(transform,false);
                    o.Ribbon.useWorldSpace=true;o.Ribbon.positionCount=o.Track.Length;
                    o.Ribbon.sharedMaterial=ray;o.Ribbon.alignment=LineAlignment.View;
                    o.Ribbon.textureMode=LineTextureMode.Stretch;
                    o.Ribbon.shadowCastingMode=ShadowCastingMode.Off;
                    copies.Add(o);
                }
            }
            Sample(0);
        }

        void Set(Renderer r,float t,float opacity,float phase,float seed)
        {
            block.Clear();
            block.SetVector("_Codex",new Vector4(t,opacity,phase,seed));
            r.SetPropertyBlock(block);
        }

        public void Sample(float t)
        {
            float lift=SmoothStep(0,1,InverseLerp(.03f,.67f,t));
            float open=SmoothStep(0,1,InverseLerp(.46f,1.04f,t));
            float close=SmoothStep(0,1,InverseLerp(2.46f,3.37f,t));
            float life=lift*(1-close);
            book.position=home+Vector3.up*(.12f+1.03f*life+.025f*Sin(t*5)*lift);
            book.rotation=Quaternion.Euler(Lerp(27,-11,open),dir*(13-18*open),Sin(t*3)*2.4f*life);
            book.localScale=Vector3.one*(.14f+.98f*life);
            // In the closed pose the left cover overlaps the bottom leaf, so its embossed rear reads first.
            left.localRotation=Quaternion.Euler(0,0,-Lerp(173,8,open)+-151*close);
            right.localRotation=Quaternion.Euler(0,0,6+21*(1-lift)+58*close);
            float turn=SmoothStep(0,1,InverseLerp(.91f,1.60f,t));
            leaf.localPosition=Vector3.up*.027f;
            pageTurn.Surface.enabled=t>.92f&&t<1.60f;
            if(pageTurn.Surface.enabled)
            {
                CurvePage(flipVertices,1,Lerp(.10f,PI-.10f,turn),Sin(turn*PI)*.63f);
                turnMesh.vertices=flipVertices;turnMesh.RecalculateNormals();turnMesh.RecalculateBounds();
            }
            Set(pageTurn.Surface,t,life,turn,3);
            for(int j=0;j<inked.Count;j++)Set(inked[j].Surface,t,life,turn,j);
            runes.Pose.position=home+Vector3.up*.018f;
            runes.Pose.localScale=Vector3.one*(2.79f+.48f*open);
            Set(runes.Surface,t,life*.52f,turn,0);
            inkWake.Pose.position=book.position+Vector3.up*(.19f+.16f*turn);
            inkWake.Pose.localScale=Vector3.one*(2.49f+.26f*turn);
            Set(inkWake.Surface,t,life*.87f,InverseLerp(.42f,2.95f,t),0);
            seam.Pose.position=book.position+Vector3.up*.61f;
            seam.Pose.rotation=eye;
            seam.Pose.localScale=new Vector3(1.66f,1.91f,1);
            float wake=SmoothStep(0,1,InverseLerp(.65f,1.21f,t))*(1-SmoothStep(0,1,InverseLerp(1.62f,2.81f,t)));
            Set(seam.Surface,t,wake,turn,0);

            foreach(var o in copies)
            {
                int i=o.Tier;
                float time=t-1.24f-i*.135f;
                float rise=SmoothStep(0,1,InverseLerp(0,.36f,time));
                float move=SmoothStep(0,1,InverseLerp(.55f,1.67f,time));
                float fade=rise*(1-SmoothStep(0,1,InverseLerp(1.32f,1.71f,time)));
                Vector3 start=book.position+Vector3.up*.085f+Vector3.right*((i-1)*.46f);
                Vector3 show=home+Vector3.up*(1.72f+.075f*(1-Abs(i-1)))+Vector3.right*((i-1)*1.05f);
                Vector3 end=new Vector3((i-1)*.81f,.35f,dir*4.24f);
                Vector3 e=Vector3.Lerp(Vector3.Lerp(start,show,rise),end,move)+Vector3.up*(.38f*Sin(move*PI));
                o.Face.Pose.position=e;
                o.Face.Pose.rotation=eye*Quaternion.Euler(53*(1-rise)+42*move,0,(i-1)*-11f*(1-move));
                o.Face.Pose.localScale=new Vector3(.59f,.91f,1)*(.20f+.80f*rise)*(1-.31f*move);
                Set(o.Face.Surface,t,fade,move,i);
                o.Glow.Pose.position=e+Vector3.up*.08f;
                o.Glow.Pose.localScale=Vector3.one*(1.15f+.28f*rise);
                Set(o.Glow.Surface,t,fade*.95f,InverseLerp(0,1.5f,time),i);
                o.Ribbon.enabled=fade>.01f;
                if(o.Ribbon.enabled)
                {
                    for(int k=0;k<o.Track.Length;k++)
                    {
                        float u=k/(o.Track.Length-1f);
                        o.Track[k]=Vector3.Lerp(start,e,u)+Vector3.up*(.31f*Sin(PI*u))+
                            Vector3.right*(Sin(u*11+t*8+i)*.092f*Sin(PI*u));
                    }
                    o.Ribbon.SetPositions(o.Track);
                    o.Ribbon.startWidth=.026f*fade;o.Ribbon.endWidth=.056f*fade;
                    Set(o.Ribbon,t,fade,move,i);
                }
            }
        }

        void Update()
        {
            var t=Time.unscaledTime-started;
            if(t>=Duration)Destroy(gameObject);else Sample(t);
        }
        void OnDestroy()
        {
            foreach(var g in folios)
                if(Application.isPlaying)Destroy(g);else DestroyImmediate(g);
            foreach(var m in owned)
                if(Application.isPlaying)Destroy(m);else DestroyImmediate(m);
        }
    }
}
