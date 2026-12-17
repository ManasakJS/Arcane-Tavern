using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class SwiftWaterSignature : MonoBehaviour
    {
        public const string CardId="dec12-blue-023";
        public const float Duration=4f;
        public enum Kind { Knife,Ice,Sword }
        public sealed class Strike
        {
            public string Id;
            public Vector3? At;
            public int Amount,Armor;
            public bool Lethal;
        }
        public sealed class Volley
        {
            public readonly List<Kind> Blades=new();
            public readonly List<Strike> Hits=new();
        }
        public static Volley Collect(IReadOnlyList<GameEventDto> list,int index,Func<string,Vector3?> enemy)
        {
            var result=new Volley();
            if(index<0||index>=list.Count)return result;
            var cast=list[index];
            if(cast?.type!="SPELL_CAST"||cast.cardId!=CardId||string.IsNullOrEmpty(cast.instanceId)||
                (cast.playerId!="player"&&cast.playerId!="ai"))return result;
            var seen=new HashSet<string>();
            string opposing=cast.playerId=="player"?"ai":"player";
            Strike last=null;
            for(int i=index+1;i<list.Count;i++)
            {
                var e=list[i];
                if(e==null)continue;
                if(e.type is "SPELL_CAST" or "TURN_ENDED" or "TURN_STARTED" or "ABILITY_ACTIVATED" or "CARD_PLAYED")break;
                if(!string.IsNullOrEmpty(e.id)&&!seen.Add(e.id))continue;
                if(e.type=="GRAVEYARD_UPDATED"&&e.playerId==cast.playerId&&result.Blades.Count==0&&e.removedCardIds!=null)
                {
                    foreach(var id in e.removedCardIds)
                    {
                        if(result.Blades.Count>=8)break;
                        switch(id)
                        {
                            case "dec11-blue-046": result.Blades.Add(Kind.Knife);break;
                            case "dec13-frost-021": result.Blades.Add(Kind.Ice);break;
                            case "dec12-blue-021": result.Blades.Add(Kind.Sword);break;
                        }
                    }
                }
                else if(e.type=="DAMAGE_DEALT"&&e.sourceCardId==CardId&&e.sourceInstanceId==cast.instanceId&&e.sourcePlayerId==cast.playerId&&e.target?.kind=="MINION")
                {
                    if(result.Hits.Count>=result.Blades.Count)continue;
                    var id=e.target.instanceId;
                    last=new Strike{Id=id,At=string.IsNullOrEmpty(id)?null:enemy(id),Amount=Max(0,e.amount),Armor=Max(0,e.armorAbsorbed)};
                    result.Hits.Add(last);
                }
                else if(e.type=="MINION_DIED"&&last!=null&&last.At.HasValue&&last.Id==e.instanceId&&e.ownerId==opposing)
                    last.Lethal=true;
            }
            return result;
        }

        static readonly Color Cyan=new(.12f,.79f,1),Glacier=new(.55f,.77f,1),Jade=new(.10f,.96f,.80f),
            White=new(.65f,1,1),Deep=new(.04f,.32f,.70f),Amber=new(1,.61f,.24f);
        static readonly Vector3 Up=Vector3.up;
        static readonly int Tint=Shader.PropertyToID("_Tint"),Alpha=Shader.PropertyToID("_Alpha"),Mode=Shader.PropertyToID("_Mode"),TimeFx=Shader.PropertyToID("_TimeFx");
        sealed class Part {public Transform T;public MeshRenderer R;public Color Color;public int Mode;}
        sealed class Blade
        {
            public Part Body,Guard,Wake,Floor,Splash;
            public Mesh Trail;
            public Strike Hit;
            public float Launch,Land;
            public readonly Vector3[] Stream=new Vector3[130];
        }
        sealed class Film
        {
            public Part Part;
            public Mesh Mesh;
            public readonly Vector3[] Vertices=new Vector3[130];
        }
        readonly List<Blade> blades=new();
        readonly List<Mesh> allocated=new();
        readonly List<Part> drops=new();
        readonly List<Film> current=new();
        Material mat;
        MaterialPropertyBlock props;
        Part seal,source;
        Vector3 grave,center;
        float sign,born;

        public static SwiftWaterSignature Play(Transform parent,Vector3 grave,bool opponent,Volley volley)
        {
            var shader=Resources.Load<Shader>("SwiftWaterSignature");
            if(!shader||!shader.isSupported||volley.Blades.Count==0)return null;
            var fx=new GameObject("Signature: Swift as Running Water").AddComponent<SwiftWaterSignature>();
            fx.transform.SetParent(parent,false);
            fx.Build(shader,grave,opponent,volley);
            fx.Sample(0);
            return fx;
        }
        void Update()
        {
            float t=Time.unscaledTime-born;
            if(t>=Duration){Destroy(gameObject);return;}
            Sample(t);
        }
        void OnDestroy()
        {
            void Drop(UnityEngine.Object o){if(!o)return;if(Application.isPlaying)Destroy(o);else DestroyImmediate(o);}
            Drop(mat);foreach(var m in allocated)Drop(m);
        }
        Part Make(string name,Mesh mesh,Color color,int mode)
        {
            if(!allocated.Contains(mesh))allocated.Add(mesh);
            var g=new GameObject(name);g.transform.SetParent(transform,false);
            g.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=g.AddComponent<MeshRenderer>();r.sharedMaterial=mat;
            r.shadowCastingMode=ShadowCastingMode.Off;r.receiveShadows=false;
            return new Part{T=g.transform,R=r,Color=color,Mode=mode};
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
        static Mesh MetalBlade(Kind k)
        {
            var vs=new List<Vector3>();var tri=new List<int>();var uv=new List<Vector2>();
            float[] z={-.42f,-.31f,-.22f,-.17f,.03f,.28f,.53f,.72f};
            float[] w={.021f,.027f,.044f,.127f,.151f,.129f,.087f,0};
            for(int side=-1;side<=1;side+=2)for(int face=0;face<2;face++)
            {
                int o=vs.Count;
                for(int n=0;n<z.Length;n++){
                    float along=z[n],width=w[n],bend=k==Kind.Sword ? .09f*Pow(Max(0,along),1.2f):
                        k==Kind.Ice ? .035f*Sin(n*1.8f)*Max(0,along):.025f*Sin(n*.7f);
                    if(k==Kind.Sword){along=along>=0?along*1.57f:along*1.15f;width*=n<=3?1.4f:.83f;}
                    if(k==Kind.Ice){width*=n%2==0?1.13f:.79f;along*=.91f;}
                    vs.Add(new Vector3(bend,side*(n==7?0:n<3 ? .034f:.043f),along));
                    vs.Add(new Vector3(bend+(face==0?-width:width),0,along));
                    uv.Add(new Vector2(.5f,n/7f));uv.Add(new Vector2(face,n/7f));
                    if(n==0)continue;
                    int a=o+(n-1)*2,b=o+n*2;
                    if((side==1)==(face==0)){tri.Add(a);tri.Add(b);tri.Add(a+1);tri.Add(a+1);tri.Add(b);tri.Add(b+1);}
                    else {tri.Add(a);tri.Add(a+1);tri.Add(b);tri.Add(a+1);tri.Add(b+1);tri.Add(b);}
                }
            }
            return MeshOf(vs.ToArray(),tri.ToArray(),uv.ToArray());
        }
        static Mesh CrossGuard()
        {
            return MeshOf(new[]{new Vector3(-.26f,0,-.27f),new Vector3(-.21f,0,-.12f),new Vector3(0,.052f,-.21f),
                new Vector3(.21f,0,-.12f),new Vector3(.26f,0,-.27f),new Vector3(0,-.052f,-.21f)},
                new[]{0,1,2,1,3,2,3,4,2,4,0,2,0,5,1,1,5,3,3,5,4,4,5,0},new[]{Vector2.zero,Vector2.up,Vector2.one,Vector2.up,Vector2.zero,Vector2.one});
        }
        static Mesh DropMesh()
        {
            return MeshOf(new[]{new Vector3(-.35f,0,0),new Vector3(0,-.34f,0),new Vector3(.35f,0,0),new Vector3(0,.34f,0),
                new Vector3(0,0,.88f),new Vector3(0,0,-1.12f)},
                new[]{0,1,4,1,2,4,2,3,4,3,0,4,1,0,5,2,1,5,3,2,5,0,3,5},new Vector2[6]);
        }
        void Build(Shader shader,Vector3 from,bool opponent,Volley v)
        {
            born=Time.unscaledTime;sign=opponent?-1:1;
            grave=from;center=new Vector3(0,.72f,-.55f*sign);
            mat=new Material(shader);props=new MaterialPropertyBlock();
            var tex=Resources.Load<Texture2D>("SpellFx/water");if(tex)mat.SetTexture("_Foam",tex);
            var q=Quad();source=Make("Gravewater intake",q,Deep,2);seal=Make("Counter-rotating floor ripples",q,Cyan,2);
            for(int j=0;j<8;j++){var mesh=Ribbon();current.Add(new Film{Mesh=mesh,Part=Make("Counterflow filament "+j,mesh,j%3==0?White:j%3==1?Deep:Jade,1)});}
            var meshes=new[]{MetalBlade(Kind.Knife),MetalBlade(Kind.Ice),MetalBlade(Kind.Sword)};
            var guard=CrossGuard();var drop=DropMesh();
            for(int j=0;j<v.Blades.Count;j++){
                // Only observed hits create impact marks. Leftover blades evaporate without targets.
                var b=new Blade();
                var kind=v.Blades[j];
                Color hue=kind==Kind.Ice?Glacier:kind==Kind.Sword?Jade:Cyan;
                b.Hit=j<v.Hits.Count?v.Hits[j]:null;
                b.Launch=1.42f+j*1.49f/Max(1,v.Blades.Count-1);b.Land=b.Launch+.38f;
                b.Body=Make("Distinct blade "+j,meshes[(int)kind],hue,0);
                b.Guard=Make("Blade hilt "+j,guard,kind==Kind.Ice?Glacier:new Color(.65f,.91f,.91f),3);
                b.Trail=Ribbon();b.Wake=Make("Ribbon behind blade "+j,b.Trail,hue,1);
                Color hit=b.Hit?.Amount==0&&b.Hit.Armor>0?Amber:b.Hit?.Lethal==true?White:hue;
                b.Floor=Make("Target ripple "+j,q,hit,2);b.Splash=Make("Water impact spray "+j,q,hit,2);
                blades.Add(b);
            }
            for(int i=0;i<66;i++)drops.Add(Make("Airborne droplets",drop,i%5==0?White:i%3==0?Jade:Cyan,3));
        }
        static float Ease(float a,float b,float t){float u=Clamp01((t-a)/(b-a));return u*u*(3-2*u);}
        void Show(Part p,float alpha,float time)
        {
            p.R.enabled=alpha>.003f;if(!p.R.enabled)return;
            props.Clear();props.SetColor(Tint,p.Color);props.SetFloat(Mode,p.Mode);props.SetFloat(Alpha,Clamp01(alpha));props.SetFloat(TimeFx,time);
            p.R.SetPropertyBlock(props);
        }
        Vector3 Fan(int index,float t)
        {
            float a=(index-blades.Count*.5f)*.49f+sign*(.75f-t*1.7f);
            float turn=Ease(.55f,1.38f,t);
            return center+new Vector3(Cos(a)*(1.63f-.22f*turn),.10f+((index*7)%5)*.15f+.17f*Sin(t*6+index),Sin(a)*1.02f);
        }
        Vector3 Rise(int index,float t)
        {
            float p=Ease(index*.047f,.87f+index*.045f,t);
            var at=Fan(index,t);
            var arc=Sin(p*PI);return Vector3.Lerp(grave+Up*.13f,at,p)+new Vector3(-.27f*arc,.94f*arc,sign*.23f*arc);
        }
        Vector3 Flight(Blade b,int j,float u)
        {
            var from=Rise(j,b.Launch);
            Vector3 dst=b.Hit?.At is Vector3 p?p+Up*.25f:Fan(j,b.Launch+.34f)+new Vector3(.22f*Cos(j),.31f,.21f*Sin(j));
            float x=Clamp01(u);
            float curl=Sin(x*PI);
            return Vector3.Lerp(from,dst,x)+new Vector3((j%2==0?1:-1)*(.46f+.05f*j)*curl,
                (.65f+.10f*(j%3))*curl,.24f*sign*curl);
        }
        static void SetShape(Mesh m,Vector3[] v)
        {
            m.vertices=v;m.RecalculateNormals();m.RecalculateBounds();
        }
        public void Sample(float t)
        {
            var camera=Camera.main;
            var view=camera?camera.transform.rotation:Quaternion.Euler(54,0,0);
            var eye=camera?camera.transform.forward:new Vector3(0,-.8f,.6f);
            float open=Ease(.02f,.65f,t),finish=1-Ease(2.90f,3.94f,t);
            source.T.position=grave+Up*.07f;
            source.T.rotation=Quaternion.Euler(90,0,17*sign*t);
            source.T.localScale=Vector3.one*(.72f+2.39f*open);
            Show(source,open*(1-Ease(1.20f,2.40f,t))*.63f,t);
            seal.T.position=new Vector3(center.x,.025f,center.z);
            seal.T.rotation=Quaternion.Euler(90,0,-38*sign*t);
            seal.T.localScale=Vector3.one*(2.33f+5.44f*open+1.25f*Ease(1.44f,2.7f,t));
            Show(seal,open*finish*.56f,t);
            for(int f=0;f<current.Count;f++)
            {
                var film=current[f];float strength=open*finish*(f<2 ? .76f:.42f)*(1-.32f*Ease(1.18f,1.63f,t));
                for(int j=0;j<65;j++)
                {
                    float s=j/64f;
                    float a=(s*(f<2?1.36f:.90f)*2*PI+f*.37f+t*(f%2==0?3.62f:-3.07f)*sign);
                    float radius=(1.56f+f*.19f)*(.50f+.54f*open)*(1+.13f*Sin(3*a+t*2));
                    Vector3 normal=new Vector3(Cos(a),.24f*Sin(2*a),Sin(a));
                    Vector3 xyz=center+new Vector3(Cos(a)*radius,-.28f+(.19f+f*.018f)*Sin(a*2+f*.6f),Sin(a)*radius*.72f);
                    float w=(f<2 ? .23f:.045f+f*.006f)*Pow(Clamp01(Sin(PI*s)),.48f);
                    film.Vertices[j*2]=xyz-normal*w;film.Vertices[j*2+1]=xyz+normal*w;
                }
                SetShape(film.Mesh,film.Vertices);Show(film.Part,strength,t);
            }
            for(int j=0;j<blades.Count;j++){
                var b=blades[j];
                bool strike=t>b.Launch;
                float u=Clamp01((t-b.Launch)/.38f);
                float motion=Ease(0,1,u);
                float after=Clamp01((t-b.Land)/.60f);
                var p=strike?Flight(b,j,motion):Rise(j,t);
                Vector3 next=strike?Flight(b,j,Min(1,motion+.012f)):Rise(j,t+.016f);
                Vector3 old=strike?Flight(b,j,Max(0,motion-.012f)):Rise(j,Max(0,t-.018f));
                Vector3 forward=next-old;
                if(forward.sqrMagnitude<.000001f)forward=new Vector3(0,.1f,sign);
                var turn=Quaternion.LookRotation(forward,Up)*Quaternion.Euler(0,0,(1-u)*(11f*Sin(j+t*6)-15f));
                b.Body.T.SetPositionAndRotation(p,turn);b.Guard.T.SetPositionAndRotation(p,turn);
                float size=.55f+.39f*Ease(.22f,.76f,t);
                b.Body.T.localScale=new Vector3(size*1.35f,size,size);b.Guard.T.localScale=Vector3.one*size;
                float bornBlade=Ease(j*.042f,j*.042f+.34f,t)*(1-Ease(b.Land-.02f,b.Land+.112f,t));
                Show(b.Body,bornBlade,t);Show(b.Guard,bornBlade,t);
                for(int k=0;k<65;k++){
                    float l=k/64f;
                    var pt=strike?Flight(b,j,Clamp01(Lerp(motion-.75f,motion,l))):Rise(j,Max(0,t-(1-l)*.55f));
                    var tangent=p-old;if(tangent.sqrMagnitude<.000001f)tangent=Vector3.forward;
                    var side=Vector3.Cross(eye,tangent).normalized;
                    float radius=(.04f+.13f*l)*Sin(PI*l);
                    b.Stream[k*2]=pt+side*radius;b.Stream[k*2+1]=pt-side*radius;
                }
                SetShape(b.Trail,b.Stream);
                Show(b.Wake,bornBlade*(strike ? .98f:.52f),t);
                if(b.Hit?.At is Vector3 dst)
                {
                    float strength=(b.Hit.Lethal?1f:b.Hit.Amount>0 ? .82f:.60f);
                    float scale=(.70f+Min(b.Hit.Amount,8)*.105f)*(b.Hit.Lethal?1.16f:1);
                    b.Floor.T.SetPositionAndRotation(dst+Up*.11f,Quaternion.Euler(90,0,36*j+after*35));
                    b.Floor.T.localScale=Vector3.one*scale*Lerp(.38f,2.16f,after);
                    b.Splash.T.SetPositionAndRotation(dst+Up*(.23f+after*.33f),view*Quaternion.Euler(0,0,22*j+after*72));
                    b.Splash.T.localScale=Vector3.one*scale*Lerp(.59f,1.79f,after);
                    float alpha=t>=b.Land?Pow(1-after,1.65f)*strength:0;
                    Show(b.Floor,alpha,t);Show(b.Splash,alpha*.80f,t);
                }
                else {Show(b.Floor,0,t);Show(b.Splash,0,t);}
            }
            for(int i=0;i<drops.Count;i++){
                var part=drops[i];
                float a=i*2.39996f+.91f*sign*t,seed=(i*17%97)/97f;
                float r=.62f+2.52f*seed+Ease(1.42f,3.55f,t)*.66f;
                Vector3 p=center+new Vector3(Cos(a)*r,.03f+seed*.55f+.36f*Sin(a*2.1f+t*2),Sin(a)*r*.82f);
                float burst=0;
                if(blades.Count>0){
                    var b=blades[i%blades.Count];float h=(t-b.Land)/.56f;
                    if(i%3!=0 && b.Hit?.At is Vector3 point && h>=0&&h<=1){
                        p=point+new Vector3(Cos(a)*h*(.60f+.71f*seed),Sin(h*PI)*(.24f+.60f*seed)+.10f,Sin(a)*h*.94f);
                        burst=1-h;
                    }
                }
                part.T.SetPositionAndRotation(p,Quaternion.Euler(i*28+t*110,a*Rad2Deg,i*27+t*170));
                part.T.localScale=Vector3.one*(.025f+.039f*seed+.046f*burst);
                Show(part,Max(burst,open*finish*(.26f+.34f*seed)),t);
            }
        }
    }
}
