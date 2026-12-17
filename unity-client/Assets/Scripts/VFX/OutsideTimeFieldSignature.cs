using System;
using System.Collections.Generic;
using ArcaneTavern.Cards;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class OutsideTimeFieldSignature : MonoBehaviour
    {
        public const string CardId="glo-clr-gry-03";
        public const float Duration=4f;
        static readonly Color Ice=new(.64f,.86f,1), Purple=new(.67f,.48f,1), Gold=new(.92f,.77f,.48f);
        static readonly Vector3 Up=Vector3.up;
        public readonly struct Mark
        {
            public readonly string Id,Owner;
            public readonly Vector3 At;
            public Mark(string id,string owner,Vector3 at){Id=id;Owner=owner;At=at;}
        }
        public static List<Mark> Gather(IReadOnlyList<GameEventDto> events,Func<string,string,Vector3?> onBoard)
        {
            var r=new List<Mark>();
            if(events==null)return r;
            var seen=new HashSet<string>();
            foreach(var e in events)
            {
                if(e?.type!="CREATURE_PHASED_OUT"||e.sourceSpellId!=CardId||string.IsNullOrEmpty(e.instanceId)||
                    (e.ownerId!="ai"&&e.ownerId!="player")||!seen.Add(e.instanceId))continue;
                var p=onBoard(e.ownerId,e.instanceId);
                if(p.HasValue)r.Add(new Mark(e.instanceId,e.ownerId,p.Value));
                else seen.Remove(e.instanceId);
            }
            return r;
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
            public Part Seal,Column,Distort,Residue;
            public Transform Original;
            public Vector3 Was,Scale;
            public Quaternion Rotation;
            public float Offset;
            public bool HasPublicArt;
        }
        sealed class Platform
        {
            public Transform Root;
            public readonly List<Part> Flagstones=new();
            public Part Halo;
            public float Salt;
            public Vector3 At;
            public int Layer;
        }
        readonly List<Mesh> meshes=new();
        readonly List<Material> materials=new();
        readonly List<Phase> victims=new();
        readonly List<Platform> decks=new();
        readonly List<Part> dials=new(),drones=new(),anchors=new(),glitters=new();
        Part ground,rift,sky,effekseer,core;
        Quaternion face;
        MaterialPropertyBlock props;
        Vector3 at;
        float start;
        public static OutsideTimeFieldSignature Play(Transform host,Vector3 center,IReadOnlyList<Mark> marks)
        {
            var shader=Resources.Load<Shader>("OutsideTimeField");
            if(!shader||!shader.isSupported||marks.Count==0)return null;
            var fx=new GameObject("Signature: Field Outside Time").AddComponent<OutsideTimeFieldSignature>();
            fx.transform.SetParent(host,true);fx.Build(shader,center,marks);
            return fx;
        }
        public bool HoldOnlyPhased(string id,Transform card)
        {
            if(!card||string.IsNullOrEmpty(id))return false;
            foreach(var p in victims)
            {
                if(p.Mark.Id!=id||p.Original)continue;
                card.SetParent(transform,true);
                p.Original=card;p.Was=card.position;p.Scale=card.localScale;p.Rotation=card.rotation;
                return true;
            }
            return false;
        }
        Material MakeMaterial(Shader s,int mode,int q,Color tint,string atlas=null)
        {
            var m=new Material(s){renderQueue=q};
            m.SetFloat("_Layer",mode);m.SetFloat("_Depth",mode<2?1:0);m.SetColor("_Tint",tint);
            if(atlas!=null)m.SetTexture("_Atlas",Resources.Load<Texture2D>("SpellFx/"+atlas));
            materials.Add(m);return m;
        }
        Transform Node(string name,Transform parent)
        {
            var o=new GameObject(name);o.transform.SetParent(parent,false);return o.transform;
        }
        Part Quad(string name,Transform parent,Material mat)
        {
            var o=GameObject.CreatePrimitive(PrimitiveType.Quad);
            o.name=name;o.transform.SetParent(parent,false);
            if(o.TryGetComponent<Collider>(out var c))c.enabled=false;
            var r=o.GetComponent<Renderer>();r.sharedMaterial=mat;r.shadowCastingMode=ShadowCastingMode.Off;
            return new Part(o.transform,r);
        }
        Part MeshPart(string label,Transform parent,Material mat,Mesh mesh)
        {
            var o=Node(label,parent);
            o.gameObject.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=o.gameObject.AddComponent<MeshRenderer>();r.sharedMaterial=mat;r.shadowCastingMode=ShadowCastingMode.Off;
            return new Part(o,r);
        }

        Mesh CutStone()
        {
            Vector2[] poly={new(-.51f,-.36f),new(-.38f,-.49f),new(.32f,-.50f),new(.49f,-.31f),
                new(.50f,.31f),new(.35f,.46f),new(-.38f,.53f),new(-.53f,.29f)};
            var v=new Vector3[poly.Length*4+2];var uv=new Vector2[v.Length];var tri=new List<int>();
            for(int j=0;j<4;j++)for(int i=0;i<poly.Length;i++)
            {
                float mul=j==0?.78f:j==1?1f:j==2?.965f:.89f;
                float y=j==0?-.58f:j==1?-.14f:j==2?.065f:.17f;
                int a=j*poly.Length+i,b=j*poly.Length+(i+1)%poly.Length;
                v[a]=new Vector3(poly[i].x*mul,y,poly[i].y*mul); uv[a]=poly[i]+Vector2.one*.5f;
                if(j<3)tri.AddRange(new[]{a,b,a+poly.Length,b,b+poly.Length,a+poly.Length});
                if(j==3)tri.AddRange(new[]{b,a,v.Length-1});
            }
            v[^1]=Up*.171f;v[^2]=-Up*.58f;uv[^1]=uv[^2]=new Vector2(.5f,.5f);
            for(int i=0;i<poly.Length;i++)tri.AddRange(new[]{i,(i+1)%poly.Length,v.Length-2});
            var m=new Mesh{name="Beveled silver pavilion stone"};m.vertices=v;m.uv=uv;m.SetTriangles(tri,0);
            m.RecalculateNormals();m.RecalculateBounds();meshes.Add(m);return m;
        }
        Mesh Dial(float radius,float thickness,bool broken)
        {
            int divisions=96;var v=new Vector3[(divisions+1)*8];var uv=new Vector2[v.Length];var tris=new List<int>();
            for(int j=0;j<=divisions;j++)
            {
                float a=j*PI*2/divisions;var d=new Vector3(Cos(a),0,Sin(a));
                for(int k=0;k<8;k++)
                {
                    float ang=(k+.5f)*PI*.25f;int i=j*8+k,o=j*8+(k+1)%8;
                    v[i]=d*(radius+thickness*Cos(ang))+Up*(Sin(ang)*thickness*.39f);
                    uv[i]=new Vector2(j/(float)divisions,k/8f);
                    if(j<divisions&&(!broken||j%16<13))tris.AddRange(new[]{i,o,i+8,o,o+8,i+8});
                }
            }
            var m=new Mesh{name="Segmented timeline dial bevels"};m.vertices=v;m.uv=uv;m.SetTriangles(tris,0);
            m.RecalculateNormals();m.RecalculateBounds();meshes.Add(m);return m;
        }

        void Build(Shader shader,Vector3 center,IReadOnlyList<Mark> marks)
        {
            at=center;face=Camera.main?Camera.main.transform.rotation:Quaternion.Euler(55,0,0);
            props=new MaterialPropertyBlock();start=Time.unscaledTime;
            var stone=MakeMaterial(shader,0,3032,new Color(.30f,.38f,.49f));
            var metal=MakeMaterial(shader,1,3035,new Color(.61f,.64f,.67f));
            var spectral=MakeMaterial(shader,2,3036,new Color(.54f,.72f,.96f));
            var ghost=MakeMaterial(shader,3,3037,Ice);
            var floor=MakeMaterial(shader,4,3027,Ice);
            var atlas=MakeMaterial(shader,5,3042,Ice,"clock");
            var axis=MakeMaterial(shader,6,3040,Ice);
            var lockSigil=MakeMaterial(shader,7,3041,Purple);
            var glint=MakeMaterial(shader,8,3043,Ice);
            ground=Quad("Parallel grid echo",transform,floor);
            rift=Quad("Vertical temporal datum",transform,axis);
            effekseer=Quad("Effekseer time filings",transform,atlas);
            sky=Quad("Far eclipse against the silver pavilion",transform,atlas);
            core=Quad("Chronosphere central source",transform,glint);
            var slab=CutStone();
            for(int band=0;band<3;band++)
            {
                int z=band-1;
                var p=new Platform{Root=Node("Suspended timeline platform",transform),
                    At=new Vector3(0,.02f,z*1.26f)+at,Salt=z*1.9f,Layer=band};
                p.Halo=Quad("Platform doubled afterimage",transform,floor);
                for(int j=0;j<7;j++)
                {
                    var q=MeshPart("Quarried pavilion strip",p.Root,j%3==1?metal:stone,slab);
                    q.Tr.localPosition=new Vector3((j-3)*1.13f,j%2==0?.017f:-.018f,.05f*Sin(j*2.4f));
                    q.Tr.localScale=new Vector3(1.032f,.32f+((j+band)%3)*.055f,band==1?.73f:.47f);
                    q.Tr.localRotation=Quaternion.Euler(j%3*2,j%2*4-2,j%4-1.5f);
                    p.Flagstones.Add(q);
                }
                decks.Add(p);
            }
            dials.Add(MeshPart("Upper bronze clock frame",transform,metal,Dial(2.66f,.091f,true)));
            dials.Add(MeshPart("Engraved inner silver circle",transform,metal,Dial(2.41f,.044f,false)));
            dials.Add(MeshPart("Levelling lower dial",transform,spectral,Dial(1.79f,.037f,true)));
            for(int j=0;j<3;j++)anchors.Add(MeshPart("Central armillary silver cage",transform,j==1?metal:spectral,Dial(.38f+j*.027f,.043f,false)));
            for(int j=0;j<20;j++)drones.Add(MeshPart("Detached masonry slivers",transform,j%3==0?metal:spectral,slab));
            for(int j=0;j<38;j++)glitters.Add(Quad("Loose motes crossing time layers",transform,glint));
            foreach(var v in marks)
            {
                var p=new Phase{Mark=v,Offset=Abs(v.At.x)*.041f+(v.Owner=="player"?.047f:0),
                    Seal=Quad("Confirmed phase in slot",transform,lockSigil),
                    Column=Quad("Confirmed chrono shearing beam",transform,axis),
                    Distort=Quad("Parallel-timeline double, not graveyard",transform,ghost),
                    Residue=Quad("Sync-out Effekseer residue",transform,atlas)};
                victims.Add(p);
            }
            Sample(0);
        }

        void Paint(Part p,float t,float alpha,float u,float k,Color? tint=null)
        {
            props.Clear();props.SetVector("_Clock",new Vector4(t,alpha,u,k));
            if(tint.HasValue)props.SetColor("_Tint",tint.Value);p.Draw.SetPropertyBlock(props);
        }
        static float Ease(float a,float b,float t)
        {
            float u=InverseLerp(a,b,t);return u*u*u*(u*(u*6-15)+10);
        }
        public void Sample(float t)
        {
            float lift=Ease(.04f,.93f,t),seal=Ease(1.05f,1.58f,t),close=Ease(2.92f,3.95f,t);
            float life=lift*(1-close);
            float recoil=Ease(1.45f,1.61f,t)*(1-Ease(1.69f,2.10f,t));
            float echo=Ease(.19f,.53f,t)*(1-Ease(.84f,1.64f,t));
            Vector3 satellite=at+Up*(.55f+.86f*lift+.25f*seal-.49f*close+.071f*Sin(t*6));
            ground.Tr.position=at+Up*.032f;ground.Tr.rotation=Quaternion.Euler(90,0,0);ground.Tr.localScale=new Vector3(10.2f,6.29f,1);
            Paint(ground,t,life*.79f,seal,0,Ice);
            sky.Tr.position=at+Up*.70f+Vector3.forward*.43f;
            sky.Tr.rotation=face;sky.Tr.localScale=new Vector3(6.84f,3.82f,1);
            Paint(sky,t,life*.47f,Clamp01(t*.29f),0,Purple);
            rift.Tr.position=at+Up*1.51f;rift.Tr.rotation=face;rift.Tr.localScale=new Vector3(.34f+.29f*recoil,3.02f+.31f*lift,1);
            Paint(rift,t,life*(.41f+.63f*recoil),seal,0,Ice);
            core.Tr.position=satellite;core.Tr.rotation=face;core.Tr.localScale=Vector3.one*(.96f+.73f*recoil);
            Paint(core,t,life*(.53f+.71f*recoil),seal,0,Ice);
            effekseer.Tr.position=satellite-Up*.41f;effekseer.Tr.rotation=face;
            effekseer.Tr.localScale=new Vector3(4.75f+recoil*.40f,2.70f,1);
            Paint(effekseer,t,life*(.38f+.40f*recoil),Clamp01(t*.35f),0,Ice);
            for(int j=0;j<dials.Count;j++)
            {
                var p=dials[j];
                p.Tr.position=at+Up*(Lerp(.14f,2.30f-.60f*j,lift)-.62f*close+.07f*Sin(t*4+j))+
                    Vector3.forward*(.23f+j*.066f);
                p.Tr.rotation=Quaternion.Euler(-8f+j*8f+recoil*3, t*(j==1?-32:23)+j*31,6-j*5);
                p.Tr.localScale=Vector3.one*(.79f+.26f*lift-.40f*close);
                Paint(p,t,life*(.78f+.18f*recoil),.42f+recoil,j,j==0?Gold:Ice);
            }
            for(int j=0;j<anchors.Count;j++)
            {
                var p=anchors[j];
                p.Tr.position=satellite;
                p.Tr.rotation=Quaternion.Euler(56+j*42,t*(j%2==0?94:-100),35+j*63);
                p.Tr.localScale=Vector3.one*(.76f+.25f*lift-.31f*close);
                Paint(p,t,life,.68f+recoil,j,j==1?Gold:Ice);
            }
            foreach(var p in decks)
            {
                float f=Ease(.095f+p.Layer*.091f,.90f+p.Layer*.102f,t);
                float late=Ease(2.87f+p.Layer*.070f,3.71f+p.Layer*.06f,t);
                float wobble=.069f*Sin(t*4.31f+p.Salt)*f;
                float shift=p.Layer-1;
                p.Root.position=p.At+new Vector3(wobble+shift*(echo*.38f+.21f*recoil),
                    .04f+.38f*f+.15f*shift+shift*echo*.28f-late*.48f,shift*(echo*.28f+.11f*recoil));
                p.Root.rotation=Quaternion.Euler(.6f*Sin(t*5+p.Salt)+echo*shift*5,-shift*4.7f*echo+shift*recoil*3,shift*(1.8f+echo*2.1f));
                foreach(var v in p.Flagstones)Paint(v,t,f*(1-late)*.67f,(.30f+recoil*.70f),p.Salt);
                p.Halo.Tr.position=p.Root.position+Vector3.forward*(.04f+shift*.18f*echo)+Up*.075f;
                p.Halo.Tr.rotation=Quaternion.Euler(90,0,shift*echo*6.0f);
                p.Halo.Tr.localScale=new Vector3(8.78f,1.71f,1);
                Paint(p.Halo,t,f*(1-late)*(.62f+.22f*recoil),seal,p.Salt,shift>0?Purple:Ice);
            }
            for(int j=0;j<drones.Count;j++)
            {
                var p=drones[j];float angle=j*2.39996f+t*.63f,r=1.20f+2.72f*Abs(Sin(j*4.813f));
                p.Tr.position=at+new Vector3(Cos(angle)*r,.69f+.47f*Sin(angle*3+j)+lift*.58f,Sin(angle)*r*.45f);
                p.Tr.rotation=Quaternion.Euler(t*84+j*39,t*31+j*17,t*74+Sin(j)*27);
                p.Tr.localScale=new Vector3(.12f+.29f*Abs(Sin(j)),.13f,.21f+Abs(Cos(j))* .11f);
                Paint(p,t,life*.66f,seal,j,j%3==0?Gold:Ice);
            }
            for(int j=0;j<glitters.Count;j++)
            {
                var p=glitters[j];float a=j*2.39996f+t*(.41f+.08f*(j%5)),r=.42f+3.64f*Abs(Sin(j*3.43f));
                p.Tr.position=at+new Vector3(Cos(a)*r,.12f+(1.61f+.79f*Sin(a*3+j))*lift,Sin(a)*r*.62f);
                p.Tr.rotation=face;p.Tr.localScale=Vector3.one*(.13f+.098f*Sin(j));
                Paint(p,t,life*(.41f+.42f*Pow(.5f+.5f*Sin(t*7+j),3)),seal,j,j%5==0?Gold:Ice);
            }
            foreach(var p in victims)DrawPhase(p,t);
        }

        void DrawPhase(Phase p,float t)
        {
            float d=t-1.52f-p.Offset, u=Ease(-.03f,.62f,d);
            float ef=Ease(-.10f,.063f,d)*(1-Ease(.27f,1.04f,d));
            float advance=Clamp01(d/.87f);var pos=p.Mark.At;
            var tint=p.Mark.Owner=="ai"?Purple:Ice;
            p.Seal.Tr.position=pos+Up*.052f;p.Seal.Tr.rotation=Quaternion.Euler(90,0,0);
            p.Seal.Tr.localScale=Vector3.one*(1.31f+advance*.54f);
            Paint(p.Seal,t,ef,advance,p.Offset*35,tint);
            p.Column.Tr.position=pos+Up*(.64f+u*.21f);p.Column.Tr.rotation=face;
            p.Column.Tr.localScale=new Vector3(.31f+u*.52f,1.73f+.49f*u,1);
            Paint(p.Column,t,ef,advance,p.Offset*31,tint);
            p.Residue.Tr.position=pos+Up*(.40f+.30f*advance);p.Residue.Tr.rotation=face;
            p.Residue.Tr.localScale=Vector3.one*(.99f+.63f*advance);
            Paint(p.Residue,t,ef*.81f,advance,p.Offset*20,tint);
            if(p.Original)
            {
                float side=p.Mark.Owner=="ai"?1:-1;
                p.Original.position=p.Was+Up*(.82f*u)+Vector3.forward*(.24f*side*u)+Vector3.right*(.22f*u);
                p.Original.rotation=Quaternion.Slerp(p.Rotation,face*Quaternion.Euler(6,side*7,12*side),u);
                p.Original.localScale=p.Scale*(1-Ease(.10f,.63f,d)*.997f);
                p.Original.gameObject.SetActive(d<.69f);
                if(p.HasPublicArt)
                {
                    float ghost=Ease(.039f,.19f,d)*(1-Ease(.41f,.92f,d));
                    p.Distort.Tr.position=pos+Up*(.34f+u*.71f)+new Vector3(.27f+.31f*u,0,side*.32f);
                    p.Distort.Tr.rotation=face*Quaternion.Euler(0,side*4,side*11);
                    p.Distort.Tr.localScale=new Vector3(.73f,.96f,1)*(1+.52f*u);
                    Paint(p.Distort,t,ghost*.71f,advance,p.Offset,tint);
                }
                else Paint(p.Distort,t,0,advance,0);
            }
            else Paint(p.Distort,t,0,advance,0);
        }
        // No hidden data: a phase afterimage can only use the still-visible public board card's own illustration.
        public void SetPublicCardArt(string id,string cardId)
        {
            foreach(var p in victims)
            {
                if(p.Mark.Id!=id)continue;
                var tex=StreamingCardCatalog.GetCardArtTexture(cardId);
                if(!tex)return;
                var unique=new Material(p.Distort.Draw.sharedMaterial);
                unique.SetTexture("_Atlas",tex);
                materials.Add(unique);p.Distort.Draw.sharedMaterial=unique;p.HasPublicArt=true;
                return;
            }
        }
        void Update(){float t=Time.unscaledTime-start;if(t>=Duration)Destroy(gameObject);else Sample(t);}
        void OnDestroy()
        {
            foreach(var m in meshes)if(Application.isPlaying)Destroy(m);else DestroyImmediate(m);
            foreach(var mat in materials)if(Application.isPlaying)Destroy(mat);else DestroyImmediate(mat);
        }
    }
}
