using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class BattleBeyondTimeSignature : MonoBehaviour
    {
        public const string CardId="dec12-gray-033";
        public const float Duration=4f;
        static readonly Vector3 Up=Vector3.up;
        static readonly Color Silver=new(.67f,.91f,1), Lilac=new(.65f,.59f,1), Dusk=new(.37f,.43f,.64f);
        public sealed class Result
        {
            public readonly int[] ResetHp=new int[2];
            public readonly int[] Returned=new int[2];
            public readonly int[] Drawn=new int[2];
            public bool Confirmed;
        }
        static int Side(string player)=>player=="player"?0:player=="ai"?1:-1;
        public static Result Read(IReadOnlyList<GameEventDto> events,int index)
        {
            var r=new Result();
            var cast=events[index];
            if(cast?.type!="SPELL_CAST"||cast.cardId!=CardId)return r;
            var dedup=new HashSet<string>();
            for(int j=index+1;j<events.Count;j++)
            {
                var e=events[j];if(e==null)continue;
                if(e.type is "SPELL_CAST" or "CARD_PLAYED" or "TURN_ENDED" or "TURN_STARTED" or "ABILITY_ACTIVATED" or "FINAL_TRIGGER_FIRED")break;
                int s=Side(e.playerId);
                if(!r.Confirmed&&s>=0&&e.type=="HERO_HP_RESET")
                {
                    int hp=e.hp??e.newHp;
                    if(hp==40)r.ResetHp[s]=hp;
                }
                if(!r.Confirmed&&e.type=="EXILE_TIMELINE_RESTORED")
                {
                    r.Confirmed=true;
                    if(e.returned!=null){
                        if(e.returned.TryGetValue("player",out int player))r.Returned[0]=Max(0,player);
                        if(e.returned.TryGetValue("ai",out int ai))r.Returned[1]=Max(0,ai);
                    }
                }
                if(r.Confirmed&&s>=0&&e.type=="CARD_DRAWN"&&
                   (string.IsNullOrEmpty(e.id)||dedup.Add(e.id)))r.Drawn[s]=Min(8,r.Drawn[s]+1);
            }
            return r;
        }

        readonly struct Part
        {
            public readonly Transform Tr;
            public readonly Renderer Draw;
            public Part(Transform tr,Renderer r){Tr=tr;Draw=r;}
        }
        sealed class Sigil
        {
            public Vector3 At;
            public int Side;
            public Part Ring, Light;
            public Transform Text;
            public Renderer[] Digits;
        }
        sealed class Block
        {
            public Part Stone,Cut;
            public Vector3 Park,Axis;
            public float Phase,Size,Arc;
        }
        sealed class CardEcho
        {
            public Part Art;
            public int Side,Index,Count;
            public Vector3 To;
            public bool Draw;
        }
        readonly List<Mesh> meshes=new();
        readonly List<Material> materials=new();
        readonly List<Sigil> sigils=new();
        readonly List<Block> terrace=new();
        readonly List<Part> cinders=new(),slivers=new(),warp=new();
        readonly List<CardEcho> paths=new();
        readonly Part[] deckCircles=new Part[2],deckMemory=new Part[2];
        Part opening,floor,grain,pivot,pulse,watch,watchDepth;
        MaterialPropertyBlock props;
        Vector3 at;
        Vector3[] deck;
        Quaternion face;
        Result result;
        float start;

        public static BattleBeyondTimeSignature Play(Transform parent,Vector3 center,Result r,Vector3[] heroes,Vector3[] decks)
        {
            var shader=Resources.Load<Shader>("BattleBeyondTime");
            if(!shader||!shader.isSupported||!r.Confirmed)return null;
            var fx=new GameObject("Signature: Battle Beyond Time").AddComponent<BattleBeyondTimeSignature>();
            fx.transform.SetParent(parent,true);
            fx.Build(shader,center,r,heroes,decks);
            return fx;
        }
        Material BuildMaterial(Shader s,int mode,int order,Color color,string tex=null)
        {
            var m=new Material(s){renderQueue=order};
            m.SetFloat("_Kind",mode);m.SetFloat("_Z",mode<=1?1:0);
            m.SetColor("_Color",color);
            if(tex!=null)m.SetTexture("_Atlas",Resources.Load<Texture2D>("SpellFx/"+tex));
            materials.Add(m);return m;
        }
        Transform Node(string title,Transform host)
        {
            var o=new GameObject(title);o.transform.SetParent(host,false);return o.transform;
        }
        Part Shape(string title,Transform host,Material material,PrimitiveType type=PrimitiveType.Quad)
        {
            var o=GameObject.CreatePrimitive(type);o.name=title;o.transform.SetParent(host,false);
            if(o.TryGetComponent<Collider>(out var col))col.enabled=false;
            var r=o.GetComponent<Renderer>();r.sharedMaterial=material;r.shadowCastingMode=ShadowCastingMode.Off;
            return new Part(o.transform,r);
        }
        Part MeshShape(string title,Transform host,Material material,Mesh mesh)
        {
            var tr=Node(title,host);tr.gameObject.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=tr.gameObject.AddComponent<MeshRenderer>();r.sharedMaterial=material;r.shadowCastingMode=ShadowCastingMode.Off;
            return new Part(tr,r);
        }

        Mesh Fragment(int seed)
        {
            const int edges=8;
            var v=new Vector3[edges*3+2];var uv=new Vector2[v.Length];var tri=new List<int>();
            for(int ring=0;ring<3;ring++)for(int i=0;i<edges;i++)
            {
                float a=2*PI*i/edges+.14f*Sin(i*6.7f+seed);
                float r=(.49f+.069f*Cos(seed*1.1f+i*2.8f))*((ring==0)?.53f:(ring==1?1:.81f));
                float y=ring==0?-.83f+.23f*Sin(a*3+seed):ring==1?.10f+.05f*Sin(a*4+seed):.22f+.04f*Cos(a*2+seed);
                int k=ring*edges+i, k2=ring*edges+(i+1)%edges;
                v[k]=new Vector3(Cos(a)*r,y,Sin(a)*r);uv[k]=new Vector2(i/(edges-1f),ring*.5f);
                if(ring<2)tri.AddRange(new[]{k,k2,k+edges,k2,k2+edges,k+edges});
                if(ring==2)tri.AddRange(new[]{k2,k,edges*3+1});
            }
            v[edges*3]=new Vector3(0,-.93f,0);v[edges*3+1]=new Vector3(0,.22f,0);
            for(int j=0;j<edges;j++)tri.AddRange(new[]{j,(j+1)%edges,edges*3});
            var m=new Mesh{name="Quarried octagonal temporal shard"};m.vertices=v;m.uv=uv;
            m.SetTriangles(tri,0);m.RecalculateNormals();m.RecalculateBounds();meshes.Add(m);return m;
        }

        static readonly Vector2[] NumberSegments=
        {
            new(0,.49f),new(.28f,.245f),new(.28f,-.245f),new(0,-.49f),new(-.28f,-.245f),new(-.28f,.245f),new(0,0)
        };
        void Digits(Sigil s,Material glow)
        {
            s.Text=Node("Confirmed hero reset 40",transform);
            int[] four={1,2,5,6};int[] zero={0,1,2,3,4,5};
            for(int j=0;j<2;j++)
            {
                foreach(int i in j==0?four:zero)
                {
                    var a=Shape("Silver number stroke",s.Text,glow);
                    var p=NumberSegments[i]+Vector2.right*(j==0?-.38f:.38f);
                    a.Tr.localPosition=new Vector3(p.x,p.y,0);
                    a.Tr.localScale=new Vector3(.087f,i==0||i==3||i==6?.58f:.49f,1);
                    if(i==0||i==3||i==6)a.Tr.localRotation=Quaternion.Euler(0,0,90);
                }
            }
            s.Digits=s.Text.GetComponentsInChildren<Renderer>();
        }

        void Build(Shader s,Vector3 center,Result r,Vector3[] heroSpots,Vector3[] deckSpots)
        {
            props=new MaterialPropertyBlock();at=center;start=Time.unscaledTime;result=r;deck=deckSpots;
            face=Camera.main?Camera.main.transform.rotation:Quaternion.Euler(55,0,0);
            var stone=BuildMaterial(s,0,3029,new Color(.30f,.38f,.54f));
            var rim=BuildMaterial(s,1,3036,new Color(.39f,.46f,.58f));
            var vortex=BuildMaterial(s,2,3034,Silver);
            var embers=BuildMaterial(s,3,3039,Silver,"restore");
            var circles=BuildMaterial(s,4,3041,Silver);
            var cards=BuildMaterial(s,5,3040,Lilac);
            var star=BuildMaterial(s,6,3042,Silver);
            var seam=BuildMaterial(s,7,3025,Silver);
            var scripts=BuildMaterial(s,8,3043,Silver);
            var oldClock=BuildMaterial(s,9,3031,Silver);
            var holo=BuildMaterial(s,10,3046,Silver);
            watch=Shape("Dislocated prime clockface",transform,oldClock);
            watchDepth=Shape("Counterrotating time afterimage",transform,oldClock);
            opening=Shape("Living fracture into off-timeline battlefield",transform,vortex);
            grain=Shape("Effekseer timeline backwash",transform,embers);
            floor=Shape("Split in the arena floor",transform,seam);
            floor.Tr.rotation=Quaternion.Euler(90,0,0);
            pivot=Shape("White aperture core",transform,star);
            pulse=Shape("Equal reset wave to heroes",transform,circles);
            var chunks=new Mesh[8];
            for(int j=0;j<chunks.Length;j++)chunks[j]=Fragment(j*31);
            for(int j=0;j<27;j++)
            {
                float a=j*2.399963f;
                int lane=j%2==0?1:-1;
                Vector3 park=new Vector3((.60f+3.52f*Abs(Sin(j*5.36f)))*Cos(a),.19f+Abs(Sin(a*2.34f))*.52f,
                    lane*(.42f+.66f*Abs(Cos(a*3.22f))));
                var p=MeshShape("Floating fragments of the battlefield",transform,stone,chunks[j%chunks.Length]);
                var cut=Shape("Lithic cut glint",transform,star);
                terrace.Add(new Block{Stone=p,Cut=cut,Park=park,Axis=new Vector3(Sin(a)*37,Cos(a)*49,Sin(a*2.4f)*70),
                    Phase=a,Size=.18f+.49f*Abs(Sin(j*7.44f)),Arc=-1});
            }
            for(int j=0;j<18;j++)
            {
                float a=j*PI*2/18+.11f;
                var p=MeshShape("Broken silver chronogate segments",transform,rim,chunks[j%chunks.Length]);
                var cut=Shape("Chronogate engraving glint",transform,star);
                terrace.Add(new Block{Stone=p,Cut=cut,Phase=j*.38f,Size=.27f+.047f*Sin(j*3.1f),Arc=a,Axis=new Vector3(13,15,-4)});
            }
            for(int j=0;j<45;j++)cinders.Add(Shape("Wind-driven silver grain",transform,star));
            for(int j=0;j<16;j++)slivers.Add(Shape("Broken clock-trace",transform,scripts));
            for(int j=0;j<24;j++)warp.Add(Shape("Rewind velocity trails",transform,star));
            for(int j=0;j<2;j++)
            {
                if(r.ResetHp[j]==40)
                {
                    var sigil=new Sigil{At=heroSpots[j],Side=j,
                        Ring=Shape("Verified hero reset",transform,circles),
                        Light=Shape("Hero time reset light",transform,star)};
                    Digits(sigil,holo);sigils.Add(sigil);
                }
                if(r.Returned[j]>0||r.Drawn[j]>0)
                {
                    deckCircles[j]=Shape("Deck confirmed by timeline",transform,circles);
                    deckMemory[j]=Shape("Effekseer deck restoration",transform,embers);
                }
                // Anonymous traces show the public counts, never art or identity from a hidden zone.
                for(int k=0;k<Min(12,r.Returned[j]);k++)
                    paths.Add(new CardEcho{Art=Shape("Anonymous restored card trace",transform,cards),Side=j,Index=k,Count=Min(12,r.Returned[j]),To=deck[j]});
                for(int k=0;k<r.Drawn[j];k++)
                    paths.Add(new CardEcho{Art=Shape("Anonymous draw trace",transform,cards),Side=j,Index=k,Count=r.Drawn[j],To=heroSpots[j],Draw=true});
            }
            Sample(0);
        }

        static float Step(float a,float b,float t)
        {
            float x=InverseLerp(a,b,t);return x*x*x*(x*(x*6-15)+10);
        }
        static Vector3 Cubic(Vector3 a,Vector3 b,Vector3 c,Vector3 d,float f)
        {
            float k=1-f;return k*k*k*a+3*k*k*f*b+3*k*f*f*c+f*f*f*d;
        }
        void Paint(Part p,float t,float a,float u,float k,Color? tint=null)=>Paint(p.Draw,t,a,u,k,tint);
        void Paint(Renderer r,float t,float a,float u,float k,Color? tint=null)
        {
            if(!r)return;
            props.Clear();props.SetVector("_ClockTime",new Vector4(t,a,u,k));
            if(tint.HasValue)props.SetColor("_Color",tint.Value);
            r.SetPropertyBlock(props);
        }
        public void Sample(float t)
        {
            float open=Step(.22f,1.03f,t), close=Step(2.91f,3.88f,t);
            float aperture=open*(1-close);
            float blast=Step(.91f,1.28f,t)*(1-Step(1.35f,1.76f,t));
            float stitch=Step(3.03f,3.46f,t)*(1-Step(3.49f,3.87f,t));
            Quaternion align=face*Quaternion.Euler(0,0,11-6*open+2.4f*Sin(t*4));
            Vector3 core=at+Up*(.59f+1.03f*open-.76f*close)+new Vector3(.063f*Sin(t*5.1f),.08f*blast,0);
            opening.Tr.position=core;
            opening.Tr.rotation=align;
            opening.Tr.localScale=new Vector3(3.90f,4.16f,1);
            watch.Tr.position=core+face*new Vector3(0,0,.20f);
            watch.Tr.rotation=align*Quaternion.Euler(0,0,t*34f);
            watch.Tr.localScale=new Vector3(4.90f,4.90f,1)*(.81f+aperture*.21f);
            watchDepth.Tr.position=core+face*new Vector3(-.12f,0,.29f);
            watchDepth.Tr.rotation=align*Quaternion.Euler(20,-12,-t*22f);
            watchDepth.Tr.localScale=new Vector3(5.39f,5.39f,1)*(.81f+aperture*.18f);
            Paint(watch,t,aperture*(.95f-.27f*blast),open,0,Silver);
            Paint(watchDepth,t,aperture*.54f,close,3.1f,Lilac);
            Paint(opening,t,Step(.12f,.50f,t)*(1-Step(3.61f,3.98f,t)),aperture,0);
            floor.Tr.position=at+Up*.055f;floor.Tr.localScale=new Vector3(8.1f,2.05f,1);
            Paint(floor,t,(Step(.10f,.61f,t)*(1-close))*.83f,open,0);
            grain.Tr.rotation=align;grain.Tr.position=core;
            grain.Tr.localScale=new Vector3(5.66f+blast*.30f,4.32f,1);
            Paint(grain,t,aperture*(.34f+blast*.45f),Clamp01(t*.28f),0);
            pivot.Tr.position=core;pivot.Tr.rotation=align;pivot.Tr.localScale=Vector3.one*(1.36f+.62f*blast);
            Paint(pivot,t,aperture*(.17f+blast*.56f)+stitch*.81f,0,0,Silver);
            pulse.Tr.position=at+Up*.078f;pulse.Tr.rotation=Quaternion.Euler(90,0,0);
            float shock=Clamp01((t-1.17f)/.76f);
            pulse.Tr.localScale=new Vector3(6.81f,6.6f,1);
            Paint(pulse,t,Step(1.17f,1.24f,t)*(1-Step(1.46f,1.93f,t)),shock,0);
            foreach(var b in terrace)
            {
                float lag=.065f*Sin(b.Phase);
                float alive=Step(.27f+lag,.90f+lag,t)*(1-close);
                Vector3 p;
                Quaternion orientation;
                if(b.Arc>=0){
                    float a=b.Arc+t*.152f+blast*.058f*Sin(b.Phase);
                    var v=new Vector3(Cos(a)*(1.62f+.09f*blast),Sin(a)*1.52f,.13f*Sin(a*5-t));
                    v.x*=.44f+aperture*.56f;v.y*=.72f+aperture*.28f;
                    p=core+align*v;
                    orientation=align*Quaternion.Euler(64+b.Phase*7,12f*Sin(t*3+b.Phase),a*Rad2Deg+90);
                }else{
                    var v=b.Park+new Vector3(Sin(t*3.0f+b.Phase)*.19f,.65f+.26f*Sin(t*2.6f+b.Phase),Cos(t*2.4f+b.Phase)*.20f);
                    p=at+Vector3.Lerp(b.Park*.82f-Up*.42f,v,Step(.19f+lag,.94f+lag,t))-Up*(close*.78f);
                    orientation=Quaternion.Euler(b.Axis*(.32f+t*.29f)+new Vector3(blast*7,blast*28,0));
                }
                b.Stone.Tr.position=p;b.Stone.Tr.rotation=orientation;
                b.Stone.Tr.localScale=new Vector3(b.Size*(b.Arc>=0?.84f:1.25f),b.Size*(b.Arc>=0?.40f:1),b.Size*.79f)*
                    (.43f+alive*.58f);
                Paint(b.Stone,t,alive,blast*.6f,b.Phase);
                b.Cut.Tr.position=p+Up*.068f;b.Cut.Tr.rotation=face;
                b.Cut.Tr.localScale=Vector3.one*(.11f+.19f*Abs(Sin(b.Phase)));
                Paint(b.Cut,t,alive*.51f*Pow(.50f+.50f*Sin(t*8+b.Phase),3),blast,b.Phase);
            }
            for(int j=0;j<slivers.Count;j++)
            {
                float a=j*PI*2/slivers.Count+t*.30f;
                var p=slivers[j];
                p.Tr.position=core+align*new Vector3(Cos(a)*(.57f+1.37f*aperture),Sin(a)*(1.63f+.22f*Sin(j)), .20f);
                p.Tr.rotation=align*Quaternion.Euler(0,0,a*Rad2Deg+90);
                p.Tr.localScale=new Vector3(.12f,.22f+.14f*Pow(Abs(Cos(j*7.4f)),2),1);
                Paint(p,t,aperture*(.76f+.23f*Sin(t*10+j)),blast,j,Silver);
            }
            for(int j=0;j<cinders.Count;j++){
                float a=j*2.39996f+t*.65f,r=.73f+3.59f*Abs(Sin(j*2.16f));
                var p=cinders[j];p.Tr.position=at+new Vector3(Cos(a)*r,.23f+(.96f+.46f*Sin(a*3))*aperture,Sin(a)*r*.54f);
                p.Tr.rotation=face;
                p.Tr.localScale=Vector3.one*(.10f+.13f*Abs(Cos(j*5.1f)));
                Paint(p,t,aperture*(.41f+.49f*Pow(.5f+.5f*Sin(j+t*9),5)),blast,j,j%4==0?Lilac:Silver);
            }
            for(int j=0;j<warp.Count;j++)
            {
                int side=j%2;int k=j/2;
                float f=Step(1.05f+k*.027f,1.62f+k*.031f,t);
                var p=warp[j];
                Vector3 end=at+new Vector3(0,.48f,side==0?-3.91f:3.91f);
                p.Tr.position=Cubic(core,core+new Vector3(.62f*Sin(k),.14f,0),
                    end+new Vector3(Cos(k*3.3f)*.53f,.72f,0),end,f);
                p.Tr.rotation=face*Quaternion.Euler(0,0,52*Sin(k));
                p.Tr.localScale=new Vector3(.16f,.43f,1)*(1+.38f*f);
                Paint(p,t,Sin(PI*f)*.94f,blast,k,side==0?Silver:Lilac);
            }
            foreach(var sigil in sigils)DrawReset(sigil,t);
            for(int j=0;j<2;j++)
            {
                if(!deckCircles[j].Tr)continue;
                var p=deckCircles[j];float q=Clamp01((t-1.67f)/1.21f);
                p.Tr.position=deck[j]+Up*.087f;p.Tr.localScale=Vector3.one*(1.33f+.66f*q);
                p.Tr.rotation=Quaternion.Euler(90,0,0);
                float activity=Step(1.59f,1.94f,t)*(1-Step(2.71f,3.21f,t));
                var tint=j==0?Silver:Lilac;
                Paint(p,t,activity,q,j,tint);
                p=deckMemory[j];
                p.Tr.position=deck[j]+Up*(.28f+q*.25f);p.Tr.localScale=Vector3.one*1.48f;p.Tr.rotation=face;
                Paint(p,t,activity*.88f,q,j,tint);
            }
            foreach(var card in paths)DrawCard(card,t,core);
        }

        void DrawReset(Sigil s,float t)
        {
            float alpha=Step(1.28f,1.55f,t)*(1-Step(2.25f,2.91f,t));
            float r=Clamp01((t-1.38f)/.99f);
            s.Ring.Tr.position=s.At-Up*.27f;s.Ring.Tr.rotation=Quaternion.Euler(90,0,0);
            s.Ring.Tr.localScale=Vector3.one*(1.40f+.69f*r);
            s.Light.Tr.position=s.At+Up*.49f;s.Light.Tr.rotation=face;
            s.Light.Tr.localScale=Vector3.one*(1.08f+.62f*r);
            Paint(s.Ring,t,alpha,r,s.Side);Paint(s.Light,t,alpha*.71f,r,s.Side);
            float z=Sign(s.At.z);
            s.Text.position=Vector3.Lerp(s.At,at,.19f)+Up*(.96f+.24f*r)+Vector3.right*(z*1.06f);
            s.Text.rotation=face;
            s.Text.localScale=Vector3.one*(.53f+.14f*Step(1.30f,1.73f,t));
            foreach(var ren in s.Digits)Paint(ren,t,alpha*.96f,r,s.Side,Silver);
        }

        void DrawCard(CardEcho c,float t,Vector3 core)
        {
            float step=c.Draw?.073f:Min(.082f,.51f/Max(1,c.Count-1));
            float age=t-(c.Draw?2.36f:1.46f)-c.Index*step;
            float u=Step(0,c.Draw?.63f:.97f,age);
            float v=c.Side==0?-1:1;
            Vector3 from=c.Draw?deck[c.Side]+Up*.20f:core;
            Vector3 end=c.Draw?c.To+new Vector3((c.Index+1-c.Count*.5f)*.23f,.18f,0):c.To+Up*.14f;
            Vector3 bend=from+new Vector3(c.Draw?-.38f:.64f,.65f,v*.39f);
            c.Art.Tr.position=Cubic(from,bend,end+new Vector3(.19f,.63f+Sin(c.Index)*.29f,-v*.69f),end,u);
            c.Art.Tr.rotation=face*Quaternion.Euler(3+76*u, v*110*u, v*(-15+c.Index*3+51*u));
            c.Art.Tr.localScale=new Vector3(.30f,.44f,1)*(.71f+.55f*Sin(PI*u));
            Paint(c.Art,t,Sin(PI*u)*(c.Draw?.78f:1f),u,c.Index,c.Side==0?Silver:Lilac);
        }
        void Update(){float t=Time.unscaledTime-start;if(t>=Duration)Destroy(gameObject);else Sample(t);}
        void OnDestroy()
        {
            foreach(var m in meshes)if(Application.isPlaying)Destroy(m);else DestroyImmediate(m);
            foreach(var mat in materials)if(Application.isPlaying)Destroy(mat);else DestroyImmediate(mat);
        }
    }
}
