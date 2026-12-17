using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class FrostWaterHarmonySignature : MonoBehaviour
    {
        public const string CardId="dec13-frost-023";
        public const float Duration=4;
        enum Kind { Knife, Ice, Sword }
        public enum Outcome { Wet, Freeze, Damage, Armor }
        public sealed class Contact
        {
            public Vector3 At;
            public Outcome Kind;
            public bool Hero, Lethal;
            public int Power;
            public int Shot;
            public string Id;
        }
        public sealed class Cast
        {
            public int Consumed;
            public readonly List<Contact> Contacts=new();
        }
        public static bool IsStatus(GameEventDto e)=>e?.type=="STATUS_APPLIED"&&e.sourceCardId==CardId&&
            !string.IsNullOrEmpty(e.sourceInstanceId)&&(e.status=="wet"||e.status=="freeze");
        public static bool Supported()
        {
            var s=Resources.Load<Shader>("FrostWaterHarmonySignature");
            return s&&s.isSupported;
        }
        public static Cast Collect(IReadOnlyList<GameEventDto> events,int index,Func<string,Vector3?> enemy,Func<string,Vector3> hero)
        {
            var r=new Cast();var cast=events[index];
            if(cast?.type!="SPELL_CAST"||cast.cardId!=CardId||string.IsNullOrEmpty(cast.instanceId)||
                (cast.playerId!="player"&&cast.playerId!="ai"))return r;
            var seen=new HashSet<string>();
            string opposing=cast.playerId=="player"?"ai":"player";
            int shots=0;Contact last=null;bool extra=false;
            for(int i=index+1;i<events.Count;i++){
                var e=events[i];if(e==null)continue;
                if(e.type is "SPELL_CAST" or "TURN_STARTED" or "TURN_ENDED" or "ABILITY_ACTIVATED" or "CARD_PLAYED")break;
                if(!string.IsNullOrEmpty(e.id)&&!seen.Add(e.id))continue;
                if(e.type=="GRAVEYARD_UPDATED"&&e.playerId==cast.playerId&&r.Consumed==0&&e.removedCardIds!=null){
                    foreach(var id in e.removedCardIds)
                        if(id is "dec11-blue-046" or "dec13-frost-021" or "dec12-blue-021")
                            r.Consumed=Min(24,r.Consumed+1);
                    continue;
                }
                if(e.type=="MINION_DIED"&&last!=null&&!last.Lethal&&last.Kind==Outcome.Damage&&last.Power>0&&
                    e.ownerId==opposing&&e.instanceId==last.Id){
                    last.Lethal=true;extra=true;continue;
                }
                if(e.sourceCardId!=CardId||e.sourceInstanceId!=cast.instanceId||e.sourcePlayerId!=cast.playerId||
                    (e.type!="DAMAGE_DEALT"&&!IsStatus(e)))continue;
                bool status=e.type=="STATUS_APPLIED";
                if(e.target?.kind=="HERO"){
                    if(!extra||!status||e.target.playerId!=opposing)continue;
                    extra=false;
                    r.Contacts.Add(new Contact{Hero=true,Kind=e.status=="freeze"?Outcome.Freeze:Outcome.Wet,
                        At=hero(opposing),Shot=last.Shot});
                    continue;
                }
                if(e.target?.kind!="MINION"||shots>=r.Consumed||string.IsNullOrEmpty(e.target.instanceId))continue;
                extra=false;
                int shot=shots++;
                var at=enemy(e.target.instanceId);
                if(!at.HasValue){last=null;continue;}
                last=new Contact{At=at.Value,Id=e.target.instanceId,Shot=shot,Power=status?0:Max(0,e.amount),
                    Kind=status?(e.status=="freeze"?Outcome.Freeze:Outcome.Wet):
                        e.amount<=0&&e.armorAbsorbed>0?Outcome.Armor:Outcome.Damage};
                r.Contacts.Add(last);
            }
            return r;
        }

        static readonly Vector3 Up=Vector3.up;
        static readonly Color Sea=new(.10f,.93f,.71f),Ice=new(.53f,.78f,1),White=new(.70f,.96f,1),
            Deep=new(.06f,.29f,.68f),Gold=new(1,.66f,.31f);
        static readonly int Tint=Shader.PropertyToID("_Tint"),Alpha=Shader.PropertyToID("_Alpha"),
            Mode=Shader.PropertyToID("_Mode"),TimeFx=Shader.PropertyToID("_TimeFx");
        sealed class Part
        {
            public Transform T;public MeshRenderer R;public Color Hue;public int Mode;
        }
        sealed class Surface
        {
            public Part Part;
            public Mesh Mesh;
            public Vector3[] V;
        }
        sealed class Spirit
        {
            public Transform Root;
            public Part Upper,Jaw,Crown,EyeR,EyeL;
            public Surface Spine;public readonly List<Surface> Fins=new();public readonly List<Part> Ridgeline=new();
            public int Side;
        }
        sealed class Beat
        {
            public Contact Hit;public float Fire,Arrival;
            public Part Cutter,Seal,Halo;
            public Surface Line;
        }
        readonly List<Spirit> spirits=new();
        readonly List<Beat> beats=new();
        readonly List<Part> haze=new();
        readonly List<Part> fragments=new();
        readonly List<Mesh> owned=new();
        Material mat;MaterialPropertyBlock props;
        Part well,threshold;
        Vector3 origin,center;float facing,start,weight;

        public static FrostWaterHarmonySignature Play(Transform parent,Vector3 from,bool opposing,Cast cast)
        {
            var s=Resources.Load<Shader>("FrostWaterHarmonySignature");
            if(!s||!s.isSupported||cast.Consumed==0)return null;
            var fx=new GameObject("Signature: Harmony of Frost and Water").AddComponent<FrostWaterHarmonySignature>();
            fx.transform.SetParent(parent,false);fx.Build(s,from,opposing,cast);fx.Sample(0);return fx;
        }
        void Update(){float t=Time.unscaledTime-start;if(t>=Duration){Destroy(gameObject);return;}Sample(t);}
        void OnDestroy(){
            void Delete(UnityEngine.Object o){if(!o)return;if(Application.isPlaying)Destroy(o);else DestroyImmediate(o);}
            Delete(mat);foreach(var m in owned)Delete(m);
        }
        Part Form(Transform parent,string label,Mesh mesh,Color hue,int mode)
        {
            if(!owned.Contains(mesh))owned.Add(mesh);
            var go=new GameObject(label);go.transform.SetParent(parent,false);
            go.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=go.AddComponent<MeshRenderer>();r.sharedMaterial=mat;r.shadowCastingMode=ShadowCastingMode.Off;r.receiveShadows=false;
            return new Part{T=go.transform,R=r,Hue=hue,Mode=mode};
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
        static Mesh DropMesh()
        {
            return MeshOf(new[]{new Vector3(-.35f,0,0),new Vector3(0,-.34f,0),new Vector3(.35f,0,0),new Vector3(0,.34f,0),
                new Vector3(0,0,.88f),new Vector3(0,0,-1.12f)},
                new[]{0,1,4,1,2,4,2,3,4,3,0,4,1,0,5,2,1,5,3,2,5,0,3,5},new Vector2[6]);
        }

        static Mesh Skull(bool jaw)
        {
            // Broad cheekbones and a narrow swept snout; beveled silhouette, no round primitive muzzle.
            var v=new List<Vector3>();var uv=new List<Vector2>();var tri=new List<int>();
            float[] z=jaw?new[]{-.31f,-.13f,.12f,.39f,.54f}:new[]{-.42f,-.27f,-.04f,.20f,.48f,.65f};
            float[] w=jaw?new[]{.20f,.24f,.19f,.12f,.035f}:new[]{.14f,.34f,.38f,.23f,.13f,.04f};
            for(int i=0;i<z.Length;i++)for(int k=0;k<8;k++){
                float a=(k+.5f)*PI*.25f;float h=jaw ? .06f:i<3 ? .22f:.115f;
                v.Add(new Vector3(Cos(a)*w[i],(jaw?-.10f:.04f)+Sin(a)*h,z[i]));
                uv.Add(new Vector2(k/7f,i/(float)(z.Length-1)));
                if(i==0)continue;
                int prev=(i-1)*8,cur=i*8,l=(k+1)%8;
                tri.Add(prev+k);tri.Add(cur+k);tri.Add(cur+l);tri.Add(prev+k);tri.Add(cur+l);tri.Add(prev+l);
            }
            return MeshOf(v.ToArray(),tri.ToArray(),uv.ToArray());
        }
        static Mesh Crests()
        {
            var v=new List<Vector3>();var uv=new List<Vector2>();var tri=new List<int>();
            for(int k=0;k<10;k++){
                float flip=k%2==0?-1:1,t=(k/2)/4f;
                var a=new Vector3(flip*(.29f-.12f*t),.16f+.11f*t,.17f-.54f*t);
                var b=a+new Vector3(flip*.17f,.18f,-.25f);
                var c=a+new Vector3(flip*(.27f+.11f*t),.23f+.32f*t,-.51f-.13f*t);
                var d=a+new Vector3(-flip*.10f,.21f,-.23f);
                int q=v.Count;v.Add(a);v.Add(b);v.Add(c);v.Add(d);
                uv.Add(Vector2.zero);uv.Add(Vector2.right);uv.Add(Vector2.one);uv.Add(Vector2.up);
                tri.Add(q);tri.Add(q+1);tri.Add(q+2);tri.Add(q);tri.Add(q+2);tri.Add(q+3);
            }
            return MeshOf(v.ToArray(),tri.ToArray(),uv.ToArray());
        }
        static Mesh SerpentMesh()
        {
            const int n=65,k=8;
            var v=new Vector3[n*k];var uv=new Vector2[v.Length];var tr=new List<int>();
            for(int j=0;j<n;j++)for(int i=0;i<k;i++){
                uv[j*k+i]=new Vector2(j/(float)(n-1),i/7f);
                if(j==0)continue;
                int a=(j-1)*k+i,b=(j-1)*k+(i+1)%k,c=j*k+(i+1)%k,d=j*k+i;
                tr.Add(a);tr.Add(d);tr.Add(c);tr.Add(a);tr.Add(c);tr.Add(b);
            }
            var mesh=MeshOf(v,tr.ToArray(),uv);mesh.MarkDynamic();return mesh;
        }
        Surface Dynamic(string label,Color color,int mode,bool spine=false)
        {
            var mesh=spine?SerpentMesh():Ribbon();
            return new Surface{Part=Form(transform,label,mesh,color,mode),Mesh=mesh,V=new Vector3[spine?520:130]};
        }
        void Build(Shader shader,Vector3 grave,bool opposing,Cast cast)
        {
            start=Time.unscaledTime;origin=grave;facing=opposing?-1:1;center=new Vector3(0,.87f,-.22f*facing);
            weight=Sqrt(Clamp01(cast.Consumed/12f));
            props=new MaterialPropertyBlock();mat=new Material(shader);
            var frost=Resources.Load<Texture2D>("SpellFx/frost");if(frost)mat.SetTexture("_Foam",frost);
            var quad=Quad();var gem=DropMesh();var crown=Crests();var head=Skull(false);var jaw=Skull(true);
            well=Form(transform,"Two currents meet",quad,Deep,2);
            threshold=Form(transform,"Grave source",quad,Sea,2);
            for(int s=-1;s<=1;s+=2){
                var tint=s<0?Sea:Ice;
                var root=new GameObject(s<0?"Jade river serpent":"Glacial serpent").transform;root.SetParent(transform,false);
                var spirit=new Spirit{Root=root,Side=s};
                spirit.Upper=Form(root,"Angular brow and snout",head,tint,0);
                spirit.Crown=Form(root,"Swept crystal crown",crown,tint,0);
                var hinge=new GameObject("Jaw hinge").transform;hinge.SetParent(root,false);hinge.localPosition=new Vector3(0,-.13f,-.26f);
                spirit.Jaw=Form(hinge,"Lower jaw",jaw,tint,0);spirit.Jaw.T.localPosition=new Vector3(0,.04f,.25f);
                spirit.EyeR=Form(root,"Eye R",gem,White,3);spirit.EyeR.T.localPosition=new Vector3(.245f,.16f,.12f);
                spirit.EyeL=Form(root,"Eye L",gem,White,3);spirit.EyeL.T.localPosition=new Vector3(-.245f,.16f,.12f);
                spirit.EyeR.T.localScale=spirit.EyeL.T.localScale=new Vector3(.073f,.045f,.13f);
                spirit.Spine=Dynamic("Flowing angular serpent body",tint,4,true);
                for(int j=0;j<4;j++)spirit.Fins.Add(Dynamic("Trailing fin filament",j%2==0?tint:White,1));
                for(int k=0;k<14;k++)spirit.Ridgeline.Add(Form(transform,"Individual articulated dorsal scute",gem,k%3==0?White:tint,3));
                spirits.Add(spirit);
            }
            var blade=MetalBlade(Kind.Sword);
            foreach(var h in cast.Contacts){
                float bolt=1.21f+1.52f*h.Shot/Max(1,cast.Consumed-1);
                float fire=bolt+(h.Hero ? .34f:0);
                Color color=h.Kind==Outcome.Wet?Sea:h.Kind==Outcome.Armor?Gold:h.Kind==Outcome.Freeze?Ice:White;
                var beat=new Beat{Hit=h,Fire=fire,Arrival=fire+(h.Hero ? .33f:.30f)};
                beat.Halo=Form(transform,h.Hero?"Hero status insignia":"Creature contact cloud",quad,color,h.Kind==Outcome.Wet?5:2);
                beat.Seal=Form(transform,"Expanding ground seal",quad,color,2);
                beat.Line=Dynamic(h.Hero?"Soft hero-only status ribbon":"Creature attack trail",color,1);
                beat.Cutter=Form(transform,h.Hero?"Status mote (not a blade)":"Flying crystalline edge",h.Hero?gem:blade,color,h.Hero?3:0);
                beats.Add(beat);
            }
            for(int i=0;i<68;i++)haze.Add(Form(transform,"Suspended ice and aqua",gem,i%3==0?Sea:i%3==1?White:Ice,3));
            for(int i=0;i<42;i++)fragments.Add(Form(transform,"Contact debris",gem,i%2==0?Ice:Sea,3));
        }
        static float E(float a,float b,float t){float x=Clamp01((t-a)/(b-a));return x*x*(3-2*x);}
        void Show(Part p,float alpha,float t)
        {
            p.R.enabled=alpha>.003f;if(!p.R.enabled)return;
            props.Clear();props.SetColor(Tint,p.Hue);props.SetFloat(Mode,p.Mode);props.SetFloat(Alpha,Clamp01(alpha));props.SetFloat(TimeFx,t);
            p.R.SetPropertyBlock(props);
        }
        static void Set(Surface s){s.Mesh.vertices=s.V;s.Mesh.RecalculateNormals();s.Mesh.RecalculateBounds();}
        Vector3 Snake(int side,float along,float t)
        {
            float gather=E(.06f,.96f,t),sink=E(2.71f,3.78f,t);
            float a=side*(2.12f+2.22f*t)-along*(side*3.39f)+side*Sin(t*4.0f)*.11f;
            float r=(1.59f+.35f*weight+.21f*Sin(2*a+t*2))*(.16f+.84f*gather);
            r*=1-.34f*sink;
            var p=center+new Vector3(Cos(a)*r,.93f+.47f*Sin(a+side*.8f)-along*.47f+.20f*Sin(along*PI),Sin(a)*r*.76f);
            if(along>.71f)p=Vector3.Lerp(p,center+new Vector3(.07f*side,-.38f,0),E(.71f,1,along)*.88f);
            return Vector3.Lerp(origin+new Vector3(-.32f,.14f,side*.07f),p,gather);
        }
        public void Sample(float t)
        {
            var cam=Camera.main;
            var view=cam?cam.transform.rotation:Quaternion.Euler(54,0,0);
            var eye=cam?cam.transform.forward:new Vector3(0,-.80f,.60f);
            float startVis=E(.04f,.68f,t),fade=1-E(3.03f,3.98f,t);
            float a=startVis*fade;
            well.T.SetPositionAndRotation(new Vector3(center.x,.055f,center.z),Quaternion.Euler(90,0, t*38*facing));
            well.T.localScale=Vector3.one*(Lerp(1.66f,7.05f,startVis));
            Show(well,a*.61f,t);
            threshold.T.SetPositionAndRotation(origin+Up*.09f,Quaternion.Euler(90,0,-54*t*facing));
            threshold.T.localScale=Vector3.one*Lerp(.67f,3.58f,startVis);
            Show(threshold,startVis*(1-E(1.28f,2.20f,t))*.66f,t);
            foreach(var spirit in spirits)DrawSpirit(spirit,t,a);
            foreach(var beat in beats)DrawBeat(beat,t,view,eye);
            for(int j=0;j<haze.Count;j++){
                var q=haze[j];float k=(j*37%103)/103f,c=j*2.39996f+t*(1.4f+.58f*k);
                var p=center+new Vector3(Cos(c)*k*2.7f,k*.62f+.37f*Sin(c*2+j),Sin(c)*k*2.05f);
                q.T.SetPositionAndRotation(p,Quaternion.Euler(t*200+j*22, c*Rad2Deg, -t*155+j*35));
                q.T.localScale=Vector3.one*(.022f+.037f*k);
                Show(q,a*(.28f+.50f*k),t);
            }
            for(int j=0;j<fragments.Count;j++){
                var p=fragments[j];bool shown=false;
                if(beats.Count>0)
                {
                    int turn=j%beats.Count;
                    var b=beats[turn];float x=(t-b.Arrival)/.46f;
                    if(!b.Hit.Hero&&x>=0&&x<=1){
                        float k=(j*37%97)/97f,c=j*2.39996f+turn;
                        bool bind=b.Hit.Kind==Outcome.Freeze;
                        float depth=bind ? .41f+x*.19f:x*(b.Hit.Lethal?1.26f:.82f);
                        Vector3 q=b.Hit.At+new Vector3(Cos(c)*depth,.15f+(.16f+k*.51f)*Sin(x*PI),Sin(c)*depth);
                        p.T.SetPositionAndRotation(q,Quaternion.Euler(t*158+j*33,c*Rad2Deg,t*315+j*18));
                        p.T.localScale=Vector3.one*(.049f+.055f*k)*(1-x);
                        Show(p,(1-x)*.88f,t);shown=true;
                    }
                }
                if(!shown)Show(p,0,t);
            }
        }
        void DrawSpirit(Spirit s,float t,float a)
        {
            var at=Snake(s.Side,0,t);var tangent=at-Snake(s.Side,.035f,t);
            if(tangent.sqrMagnitude<.00001f)tangent=new Vector3(.15f*s.Side,0,facing);
            s.Root.SetPositionAndRotation(at,Quaternion.LookRotation(tangent,Up)*Quaternion.Euler(0,0,s.Side*17*Sin(t*4)));
            s.Root.localScale=Vector3.one*(.52f+.44f*E(.28f,.97f,t))*(1-.34f*E(2.86f,3.84f,t));
            float fleck=.26f+.74f*E(.37f,.83f,t);
            s.Jaw.T.parent.localRotation=Quaternion.Euler(7+26*E(1.13f,1.35f,t)*(1-E(1.43f,1.77f,t))+9*Sin(t*9)*Sin(t*9),0,0);
            Show(s.Upper,a*fleck,t);Show(s.Jaw,a*.88f*fleck,t);Show(s.Crown,a*.97f*fleck,t);
            Show(s.EyeR,a,t);Show(s.EyeL,a,t);
            float swell=.42f+.58f*E(.18f,.92f,t);
            for(int i=0;i<65;i++){
                float u=i/64f;var p=Snake(s.Side,u,t);
                var n=(Snake(s.Side,Max(0,u-.015f),t)-Snake(s.Side,Min(1,u+.015f),t)).normalized;
                var b=Vector3.Cross(n,Up).normalized;var z=Vector3.Cross(b,n).normalized;
                float radius=swell*(.065f+.32f*Pow(1-u,1.35f))*(.63f+.37f*Sin(PI*u)*Sin(PI*u));
                for(int j=0;j<8;j++){
                    float k=j*PI*.25f;
                    s.Spine.V[i*8+j]=p+b*(radius*Cos(k))+z*(radius*.78f*Sin(k));
                }
                for(int j=0;j<s.Fins.Count;j++){
                    var f=s.Fins[j];float phi=j*PI*.50f+u*5.16f+t*2.1f*s.Side;
                    var perp=b*Cos(phi)+z*Sin(phi);
                    float r=radius*(1.27f+j*.26f)*(.73f+.45f*Sin(u*11+t*3));
                    float w=.024f+.075f*Pow(Clamp01(Sin(u*PI)),.47f);
                    f.V[i*2]=p+perp*(r-w);f.V[i*2+1]=p+perp*(r+w);
                }
            }
            for(int j=0;j<s.Ridgeline.Count;j++){
                float u=.08f+j*.055f;var p=Snake(s.Side,u,t);var front=Snake(s.Side,u-.016f,t)-p;
                var scute=s.Ridgeline[j];float size=(.27f-.13f*u)*(.53f+.47f*E(.24f,.89f,t));
                if(front.sqrMagnitude<.00001f)front=Vector3.forward;
                scute.T.SetPositionAndRotation(p+Up*(.16f-.10f*u),Quaternion.LookRotation(front-Up*.37f,Up));
                scute.T.localScale=new Vector3(size*.35f,size*.61f,size*.86f);
                Show(scute,a*(s.Side<0?.44f:.87f),t);
            }
            Set(s.Spine);Show(s.Spine.Part,a*.96f,t);
            foreach(var f in s.Fins){Set(f);Show(f.Part,a*.73f,t);}
        }
        Vector3 Shot(Beat b,float u)
        {
            float side=b.Hit.Shot%2==0?-1:1;
            var from=b.Hit.Hero?center+new Vector3(0,.57f,.54f*facing):
                Snake((int)side,0,b.Fire)+Up*.05f;
            var at=b.Hit.At+Up*(b.Hit.Hero ? .61f:.29f);
            return Vector3.Lerp(from,at,u)+Sin(u*PI)*new Vector3(side*.51f,b.Hit.Hero ? .96f:.67f,.20f*facing);
        }
        void DrawBeat(Beat b,float t,Quaternion view,Vector3 eye)
        {
            var c=b.Hit;
            float u=E(b.Fire,b.Arrival,t),v=E(b.Arrival,b.Arrival+.54f,t);
            bool active=t>b.Fire&&t<b.Arrival+.066f;
            float strength=active?1-E(b.Arrival,b.Arrival+.066f,t):0;
            var at=Shot(b,u);
            var n=Shot(b,Min(1,u+.015f))-Shot(b,Max(0,u-.015f));
            if(n.sqrMagnitude<.000001f)n=new Vector3(.14f,.10f,facing);
            b.Cutter.T.SetPositionAndRotation(at,Quaternion.LookRotation(n,Up)*Quaternion.Euler(0,0,22*u+c.Shot*18));
            float size=c.Hero ? .15f:.50f+.072f*Min(c.Power,9);
            b.Cutter.T.localScale=new Vector3(size*1.13f,size,size);
            if(active){
                var side=Vector3.Cross(eye,n).normalized;
                for(int k=0;k<65;k++){
                    float l=k/64f;
                    var p=Shot(b,Clamp01(Lerp(u-.65f,u,l)));
                    float w=(c.Hero ? .084f:.17f)*Sin(PI*l);
                    b.Line.V[k*2]=p-side*w;b.Line.V[k*2+1]=p+side*w;
                }
                Set(b.Line);
            }
            Show(b.Cutter,strength,t);Show(b.Line.Part,strength*(c.Hero ? .56f:.92f),t);
            float a=t>=b.Arrival?Pow(1-v,c.Hero?1.1f:1.9f):0;
            var dst=c.At+Up*(c.Hero ? .59f:.37f);
            b.Halo.T.SetPositionAndRotation(dst+Up*(v*.24f),view*Quaternion.Euler(0,0,(c.Hero?31:89)*v+c.Shot*25));
            b.Halo.T.localScale=Vector3.one*Lerp(c.Hero ? .82f:.54f,c.Hero?2.08f:c.Lethal?2.36f:1.79f,v);
            Show(b.Halo,a*(c.Hero ? 1f:.78f),t);
            b.Seal.T.SetPositionAndRotation(c.At+Up*.10f,Quaternion.Euler(90,0,46*v));
            b.Seal.T.localScale=Vector3.one*Lerp(.57f,c.Lethal?2.62f:2.11f,v);
            Show(b.Seal,c.Hero?0:a*.82f,t);
        }
    }
}
