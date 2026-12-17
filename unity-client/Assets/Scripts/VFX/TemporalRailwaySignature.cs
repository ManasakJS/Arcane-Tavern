using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed class TemporalRailwaySignature : MonoBehaviour
    {
        public const string CardId="dec12-gray-036";
        public const float Duration=4f;
        public enum Coach { Engine, Passenger, Helix, Caboose }
        public static readonly string[] SlotCards={"dec12-gray-037","dec12-gray-038","dec12-gray-038","dec12-gray-039","dec12-gray-038","dec12-gray-038","dec12-gray-040"};
        public readonly struct Arrival
        {
            public readonly string Id;
            public readonly int Slot;
            public readonly Coach Kind;
            public readonly Vector3 At;
            public Arrival(string id,int slot,Vector3 at)
            {Id=id;Slot=slot;At=at;Kind=(slot==0?Coach.Engine:slot==3?Coach.Helix:slot==6?Coach.Caboose:Coach.Passenger);}
        }
        public static List<Arrival> Read(IReadOnlyList<GameEventDto> events,int index,Func<string,int,Vector3?> destination)
        {
            var result=new List<Arrival>();
            if(index<0||index>=events.Count)return result;
            var cast=events[index];
            if(cast?.type!="SPELL_CAST"||cast.cardId!=CardId||(cast.playerId!="player"&&cast.playerId!="ai"))return result;
            var seen=new HashSet<string>();var slots=new HashSet<int>();
            for(int i=index+1;i<events.Count;i++){
                var e=events[i];if(e==null)continue;
                if(e.type is "SPELL_CAST" or "ABILITY_ACTIVATED" or "CARD_PLAYED" or "FIELD_PLAYED" or "TURN_STARTED" or "TURN_ENDED")break;
                if(e.type!="MINION_SUMMONED"||e.playerId!=cast.playerId||e.slotIndex<0||e.slotIndex>=SlotCards.Length||
                    e.cardId!=SlotCards[e.slotIndex]||string.IsNullOrEmpty(e.instanceId)||seen.Contains(e.instanceId)||slots.Contains(e.slotIndex))continue;
                var at=destination(e.instanceId,e.slotIndex);
                if(!at.HasValue)continue;
                seen.Add(e.instanceId);slots.Add(e.slotIndex);
                result.Add(new Arrival(e.instanceId,e.slotIndex,at.Value));
            }
            result.Sort((a,b)=>a.Slot.CompareTo(b.Slot));
            return result;
        }

        static readonly Vector3 Up=Vector3.up;
        static readonly Color Steel=new(.38f,.47f,.61f),Blackened=new(.21f,.25f,.31f),Brass=new(.93f,.61f,.28f),
            Warm=new(1,.67f,.33f),White=new(.74f,.91f,1),Blue=new(.34f,.65f,1),Violet=new(.51f,.44f,.90f);
        static readonly int Tint=Shader.PropertyToID("_Tint"),Alpha=Shader.PropertyToID("_Alpha"),Mode=Shader.PropertyToID("_Mode"),TimeFx=Shader.PropertyToID("_TimeFx");
        sealed class Part {public Transform T;public MeshRenderer R;public Color C;public int Mode;}
        sealed class Car
        {
            public Arrival Stop;
            public Transform Root;
            public Part Body,Trim,Glass,Marker,Lamp;
            public readonly List<Part> Wheels=new();
        }
        readonly List<Car> cars=new();
        readonly List<Part> ties=new();
        readonly List<Part> beams=new();
        readonly List<Part> cinders=new();
        readonly List<Part> steam=new();
        readonly List<Mesh> owned=new();
        Material mat,metal;MaterialPropertyBlock props;
        Part portal,outerGear,innerGear,minute,second,portalGlow;
        Vector3 first,portalAt,last;float side,turn,born,span;

        public static TemporalRailwaySignature Play(Transform parent,Vector3 first,Vector3 last,bool opponent,List<Arrival> arrival)
        {
            var shader=Resources.Load<Shader>("TemporalRailwaySignature");
            if(!shader||!shader.isSupported||arrival.Count==0)return null;
            var fx=new GameObject("Signature: Temporal Railway").AddComponent<TemporalRailwaySignature>();
            fx.transform.SetParent(parent,false);fx.Build(shader,first,last,opponent,arrival);fx.Sample(0);return fx;
        }
        void Update(){float t=Time.unscaledTime-born;if(t>=Duration){Destroy(gameObject);return;}Sample(t);}
        void OnDestroy()
        {
            void Clean(UnityEngine.Object o){if(!o)return;if(Application.isPlaying)Destroy(o);else DestroyImmediate(o);}
            Clean(mat);Clean(metal);foreach(var m in owned)Clean(m);
        }
        Part Form(Transform parent,string label,Mesh m,Color color,int mode)
        {
            if(!owned.Contains(m))owned.Add(m);
            var g=new GameObject(label);g.transform.SetParent(parent,false);
            g.AddComponent<MeshFilter>().sharedMesh=m;
            var r=g.AddComponent<MeshRenderer>();r.sharedMaterial=mode<=2?metal:mat;
            r.shadowCastingMode=ShadowCastingMode.Off;r.receiveShadows=false;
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
            public void Lathe(Vector3 a,Vector3 b,float r,float r2,int n)
            {
                var f=(b-a).normalized;
                var right=Vector3.Cross(f,Abs(f.y)>.9f?Vector3.forward:Up).normalized;
                var up=Vector3.Cross(right,f);
                for(int j=0;j<n;j++){
                    float p=(j+.5f)*2*PI/n,q=(j+1.5f)*2*PI/n;
                    var x=right*Cos(p)+up*Sin(p);var y=right*Cos(q)+up*Sin(q);
                    Poly(a+x*r,a+y*r,b+y*r2,b+x*r2);
                    if(r>0)Poly(a,a+y*r,a+x*r);
                    if(r2>0)Poly(b,b+x*r2,b+y*r2);
                }
            }
            public Mesh Bake()=>MeshOf(v.ToArray(),t.ToArray(),uv.ToArray());
        }

        static Mesh Gear(float radius,int teeth,bool toothed)
        {
            var m=new Mason();
            for(int i=0;i<teeth;i++){
                float a=i*2*PI/teeth,b=(i+1)*2*PI/teeth;
                var p=new Vector3(Cos(a),Sin(a),0);var q=new Vector3(Cos(b),Sin(b),0);
                m.Poly(p*radius,q*radius,q*(radius-.032f),p*(radius-.032f));
                if(toothed && i%2==0)m.Beam(p*(radius-.035f),p*(radius+.065f),.018f);
                if(!toothed&&i%5==0)m.Beam(p*(radius-.17f),p*(radius-.038f),.012f);
            }
            return m.Bake();
        }
        static Mesh Needle(float length)
        {
            var m=new Mason();
            m.Poly(new Vector3(-.047f,-.18f,0),new Vector3(.046f,-.18f,0),
                new Vector3(.021f,length*.77f,0),new Vector3(0,length,0),new Vector3(-.021f,length*.77f,0));
            return m.Bake();
        }
        static Mesh Wheel()
        {
            var m=new Mason();const float r=.135f;
            m.Lathe(new(-.027f,0,0),new(.027f,0,0),.052f,.052f,12);
            for(int j=0;j<20;j++){
                float a=j*2*PI/20,b=(j+1)*2*PI/20;
                Vector3 p=new(0,Cos(a),Sin(a)),q=new(0,Cos(b),Sin(b));
                m.Beam(p*r,q*r,.015f);
                if(j%2==0)m.Beam(p*.039f,p*r,.011f);
            }
            return m.Bake();
        }
        void MakeCar(Car c,Mesh q,Mesh wheel)
        {
            var root=new GameObject("Temporal "+c.Stop.Kind+" slot "+c.Stop.Slot);
            c.Root=root.transform;c.Root.SetParent(transform,false);
            var shell=new Mason();var trim=new Mason();var glass=new Mason();
            bool engine=c.Stop.Kind==Coach.Engine,center=c.Stop.Kind==Coach.Helix,tail=c.Stop.Kind==Coach.Caboose;
            float length=engine?1.34f:center?1.19f:.99f,half=length*.5f;
            shell.Box(new(0,.183f,0),new(.54f,.12f,length));
            trim.Box(new(0,.234f,0),new(.568f,.045f,length+.04f));
            for(int sideSign=-1;sideSign<=1;sideSign+=2)
            {
                trim.Beam(new(sideSign*.29f,.205f,-half),new(sideSign*.29f,.205f,half),.011f);
                for(int j=0;j<7;j++)
                {
                    float z=Lerp(-half*.88f,half*.88f,j/6f);
                    trim.Box(new(sideSign*.285f,.257f,z),new(.019f,.034f,.019f));
                }
            }
            if(engine)
            {
                Vector3 a=new(0,.48f,-.36f),b=new(0,.48f,.50f);
                shell.Lathe(a,b,.217f,.223f,20);
                trim.Lathe(b,b+Vector3.forward*.024f,.242f,.239f,20);
                shell.Lathe(b+Vector3.forward*.025f,b+Vector3.forward*.044f,.198f,.198f,20);
                trim.Lathe(b+Vector3.forward*.042f,b+Vector3.forward*.08f,.073f,.057f,16);
                for(int j=0;j<3;j++)
                {
                    var p=Vector3.Lerp(a,b,(j+1)/4f);
                    for(int k=0;k<24;k++)
                    {
                        float aa=k*PI/12,bb=(k+1)*PI/12;
                        trim.Beam(p+new Vector3(Cos(aa),Sin(aa),0)*.224f,p+new Vector3(Cos(bb),Sin(bb),0)*.224f,.012f);
                    }
                }
                                shell.Box(new(0,.48f,-.48f),new(.48f,.56f,.35f));
                shell.Box(new(0,.807f,-.45f),new(.57f,.060f,.43f));
                trim.Beam(new(-.27f,.837f,-.63f),new(-.27f,.837f,-.25f),.012f);
                trim.Beam(new(.27f,.837f,-.63f),new(.27f,.837f,-.25f),.012f);
                for(int j=0;j<3;j++)
                {
                    float z=-.61f+.16f*j;
                    trim.Beam(new(-.252f,.839f,z),new(.252f,.839f,z),.008f);
                }
                for(int s=-1;s<=1;s+=2)
                {
                    glass.Box(new(s*.242f,.58f,-.48f),new(.009f,.16f,.173f));trim.Beam(new(s*.25f,.535f,-.565f),new(s*.25f,.70f,-.565f),.012f);
                    trim.Lathe(new(s*.276f,.35f,-.29f),new(s*.276f,.35f,.43f),.027f,.024f,10);
                }
                shell.Lathe(new(0,.65f,.35f),new(0,.90f,.35f),.082f,.065f,12);
                trim.Lathe(new(0,.90f,.35f),new(0,.958f,.35f),.068f,.112f,12);
                trim.Lathe(new(0,.682f,-.055f),new(0,.812f,-.055f),.105f,.078f,14);
                for(int j=-4;j<=4;j++)
                    trim.Beam(new(j*.067f,.145f,.72f),new(j*.048f,.38f,.515f),.011f);
                glass.Lathe(new(0,.48f,.570f),new(0,.48f,.592f),.052f,.045f,14);
                c.Lamp=Form(c.Root,"Clockwork headlamp",q,Warm,3);c.Lamp.T.localPosition=new Vector3(0,.49f,.63f);
            }
            else
            {
                shell.Box(new(0,.428f,0),new(.55f,.44f,length*.96f));
                shell.Lathe(new(0,.626f,-half),new(0,.626f,half),.255f,.255f,14);
                for(int s=-1;s<=1;s+=2){
                    int windows=tail?3:center?4:5;
                    for(int j=0;j<windows;j++)
                    {
                        float z=Lerp(-half*.78f,half*.78f,j/(float)(windows-1));
                        glass.Box(new(s*.279f,.475f,z),new(.007f,.152f,.095f));trim.Beam(new(s*.285f,.40f,z-.061f),new(s*.285f,.55f,z-.061f),.012f);
                        trim.Beam(new(s*.285f,.40f,z+.061f),new(s*.285f,.55f,z+.061f),.012f);
                    }
                    trim.Beam(new(s*.282f,.39f,-half),new(s*.282f,.39f,half),.012f);
                    trim.Beam(new(s*.282f,.58f,-half),new(s*.282f,.58f,half),.012f);
                }
                if(center)
                {
                    shell.Box(new(0,.865f,0),new(.37f,.38f,.66f));
                    trim.Lathe(new(0,1.075f,0),new(0,1.108f,0),.22f,.143f,14);
                    for(int s=-1;s<=1;s+=2)glass.Lathe(new(s*.19f,.856f,0),new(s*.206f,.856f,0),.129f,.113f,20);
                    trim.Beam(new(0,1.11f,0),new(0,1.24f,0),.019f);
                }
                if(tail)
                {
                    shell.Box(new(0,.822f,-.16f),new(.31f,.28f,.37f));trim.Box(new(0,.976f,-.16f),new(.40f,.045f,.46f));
                    glass.Box(new(0,.429f,-half-.008f),new(.30f,.12f,.017f));
                    for(int s=-1;s<=1;s+=2)for(int j=0;j<6;j++)
                    {
                        float y=.25f+j*.076f;
                        trim.Beam(new(s*.235f,y,-half-.029f),new(s*.352f,y,-half-.029f),.009f);
                    }
                }
            }
            for(int s=-1;s<=1;s+=2)
            {
                int count=engine?3:2;
                for(int j=0;j<count;j++){
                    var p=Form(c.Root,"Individually spun spoke wheel",wheel,Brass,1);
                    p.T.localPosition=new Vector3(s*.262f,.134f,Lerp(-half*.69f,half*.68f,j/(float)(count-1)));
                    p.T.localScale=Vector3.one*(engine&&j!=count-1?1.12f:.91f);
                    c.Wheels.Add(p);
                }
            }
            c.Body=Form(c.Root,"Forged black iron",shell.Bake(),Blackened,0);
            c.Trim=Form(c.Root,"Engraved brass chassis",trim.Bake(),Brass,1);
            c.Glass=Form(c.Root,"Portal-lit coach windows",glass.Bake(),center?new Color(1,.55f,.21f):Warm,2);
            c.Marker=Form(transform,"Confirmed slot imprint",q,center?Warm:White,5);
        }
        void Build(Shader shader,Vector3 begin,Vector3 end,bool opponent,List<Arrival> arrivals)
        {
            born=Time.unscaledTime;side=opponent?1:-1;first=begin;last=end;
            turn=Sign(last.x-first.x);
            if(Abs(last.x-first.x)<.01f){turn=1;first.x=-3.6f;last.x=3.6f;}
            span=Abs(last.x-first.x);
            portalAt=new Vector3(last.x+turn*.51f,.84f,last.z+side*.58f);
            mat=new Material(shader);metal=new Material(shader){renderQueue=3007};metal.SetFloat("_DepthWrite",1);
            props=new MaterialPropertyBlock();
            var sheet=Resources.Load<Texture2D>("SpellFx/clock");if(sheet)mat.SetTexture("_Foam",sheet);
            var q=Quad();var wheel=Wheel();var gem=DropMesh();
            portal=Form(transform,"Temporal clock tunnel",q,Blue,5);
            portalGlow=Form(transform,"Pale mist at mouth of railway",q,White,3);
            outerGear=Form(transform,"Sixty-tooth silver clock rim",Gear(.92f,60,true),Steel,1);
            innerGear=Form(transform,"Reversing brass ring",Gear(.72f,60,false),Brass,1);
            minute=Form(transform,"Back-running minute needle",Needle(.68f),White,1);
            second=Form(transform,"Back-running second needle",Needle(.55f),Brass,1);
            var railM=new Mason();railM.Box(Vector3.zero,new(.27f,.047f,.055f));var bar=railM.Bake();
            var tieM=new Mason();tieM.Box(Vector3.zero,new(.10f,.03f,.46f));var sleeper=tieM.Bake();
            for(int i=0;i<29;i++)
            {
                ties.Add(Form(transform,"Railway sleeper",sleeper,Blackened,0));
                beams.Add(Form(transform,"Left rail segment",bar,Steel,1));
                beams.Add(Form(transform,"Right rail segment",bar,Brass,1));
            }
            foreach(var item in arrivals){var c=new Car{Stop=item};MakeCar(c,q,wheel);cars.Add(c);}
            for(int j=0;j<32;j++)steam.Add(Form(transform,"Trailing clock-engine vapor",q,j%4==0?Blue:White,3));
            for(int j=0;j<64;j++)cinders.Add(Form(transform,"Flying sparks and clock dust",gem,j%3==0?Warm:j%3==1?Blue:White,7));
        }
        static float E(float a,float b,float t){float x=Clamp01((t-a)/(b-a));return x*x*(3-2*x);}
        void Show(Part p,float alpha,float t)
        {
            p.R.enabled=alpha>.003f;if(!p.R.enabled)return;
            props.Clear();props.SetColor(Tint,p.C);props.SetFloat(Alpha,Clamp01(alpha));props.SetFloat(Mode,p.Mode);props.SetFloat(TimeFx,t);
            p.R.SetPropertyBlock(props);
        }
        float EndAt(int slot)=>2.62f+.083f*slot;
        Vector3 Journey(Car car,float t)
        {
            float end=EndAt(car.Stop.Slot);
            float ride=E(.57f,end-.17f,t),settle=E(end-.38f,end+.05f,t);
            float x=car.Stop.At.x+turn*(1-ride)*(span+.81f);
            return new Vector3(x,car.Stop.At.y+.145f+.055f*Sin(t*32+car.Stop.Slot)*ride*(1-settle),
                car.Stop.At.z+side*.59f*(1-settle));
        }
        public void Sample(float t)
        {
            var cam=Camera.main;var bill=cam?cam.transform.rotation:Quaternion.Euler(54,0,0);
            float start=E(.07f,.75f,t),fade=1-E(3.06f,3.96f,t);
            var circle=bill*Quaternion.Euler(0,turn*28,0);
            var ringAt=portalAt+new Vector3(-turn*.24f,0,0);
            portal.T.SetPositionAndRotation(ringAt,circle*Quaternion.Euler(0,0,-62*t));
            portal.T.localScale=Vector3.one*(.57f+2.77f*start);
            portalGlow.T.SetPositionAndRotation(ringAt+new Vector3(turn*.11f,0,0),circle);
            portalGlow.T.localScale=Vector3.one*(.85f+2.92f*start);
            outerGear.T.SetPositionAndRotation(ringAt,circle*Quaternion.Euler(0,0,38*t));
            innerGear.T.SetPositionAndRotation(ringAt+Vector3.forward*.023f,circle*Quaternion.Euler(0,0,-64*t));
            minute.T.SetPositionAndRotation(ringAt+Vector3.forward*.034f,circle*Quaternion.Euler(0,0,-122*t));
            second.T.SetPositionAndRotation(ringAt+Vector3.forward*.045f,circle*Quaternion.Euler(0,0,-247*t));
            outerGear.T.localScale=innerGear.T.localScale=minute.T.localScale=second.T.localScale=Vector3.one*(.35f+.87f*start);
            Show(portal,start*fade*.78f,t);Show(portalGlow,start*fade*.65f,t);
            Show(outerGear,start*fade,t);Show(innerGear,start*fade*.86f,t);
            Show(minute,start*fade*.93f,t);Show(second,start*fade*.67f,t);
            for(int j=0;j<ties.Count;j++)
            {
                float q=j/(float)(ties.Count-1),a=.16f+q*.52f;
                float built=E(a,a+.31f,t);
                var p=Vector3.Lerp(last,first,q)+new Vector3(turn*.50f*(1-q),.068f,side*.59f);
                ties[j].T.position=p-Up*(1-built)*.20f;
                ties[j].T.localScale=new Vector3(.93f,built,.8f+.20f*built);
                beams[j*2].T.position=ties[j].T.position+new Vector3(0,.041f,.163f);
                beams[j*2+1].T.position=ties[j].T.position+new Vector3(0,.041f,-.163f);
                beams[j*2].T.localScale=beams[j*2+1].T.localScale=new Vector3(built*(span+.5f)/7.56f,1,1);
                Show(ties[j],built*fade,t);Show(beams[j*2],built*fade,t);Show(beams[j*2+1],built*fade,t);
            }
            for(int j=0;j<cars.Count;j++)DrawCar(cars[j],t,bill);
            for(int i=0;i<cinders.Count;i++){
                float q=(i*37%101)/100f,a=i*2.39996f+t*(.9f+q);
                var p=cinders[i];var at=portalAt+new Vector3((Cos(a)*.80f-.21f*q)*turn,.71f*Sin(a)+.12f*q,Sin(a)*.57f);
                if(cars.Count>0&&i%3!=0){
                    var c=cars[i%cars.Count];
                    var pos=Journey(c,Max(.60f,t-.24f*q));
                    at=pos+new Vector3(turn*.34f+q*.26f,.10f+q*.29f+.12f*Sin(t*8+i),Sin(a)*.49f);
                }
                p.T.SetPositionAndRotation(at,Quaternion.Euler(i*19+t*261,a*Rad2Deg,i*28+t*107));
                p.T.localScale=Vector3.one*(.024f+.042f*q);
                float dist=Clamp01(1-Abs(at.x-last.x)*.02f);
                float clip=1-E(0,.52f,(at.x-portalAt.x)*turn);
                Show(p,start*fade*dist*clip*(.30f+.61f*q),t);
            }
            for(int i=0;i<steam.Count;i++){
                int j=i/4;
                var c=cars[j%cars.Count];float age=Repeat(t*.86f+i*.271f,1);
                var at=Journey(c,Max(.57f,t-age*.30f))+new Vector3(turn*(.16f+.46f*age),.68f+age*.58f,.14f*Sin(i*3+t*2));
                var p=steam[i];p.T.SetPositionAndRotation(at,bill*Quaternion.Euler(0,0,19*i+t*31));
                p.T.localScale=new Vector3(.44f+age*.74f,.37f+age*.56f,1);
                if(c.Stop.Kind==Coach.Engine && i%2==0)
                {
                    at.y+=.21f+age*.46f;
                    at.x+=turn*(age*.43f-.23f);
                    p.T.position=at;
                    p.T.localScale=new Vector3(.52f+age*.95f,.41f+age*.96f,1);
                }
                float enter=1-E(.03f,.49f,(at.x-portalAt.x)*turn);
                Show(p,start*fade*enter*(1-age)*.48f,t);
            }
        }
        void DrawCar(Car c,float t,Quaternion bill)
        {
            float end=EndAt(c.Stop.Slot);
            var at=Journey(c,t);
            float settle=E(end-.35f,end+.05f,t);
            float intro=1-E(-.42f,.52f,(at.x-portalAt.x)*turn);
            float leave=1-E(end-.05f,end+.49f,t);
            c.Root.position=at;
            c.Root.rotation=Quaternion.Euler(.62f*Sin(t*22)*(1-settle),-turn*90+side*turn*27*settle,1.07f*Sin(t*27)*(1-settle));
            c.Root.localScale=Vector3.one*(.89f+.14f*E(.75f,1.35f,t))*(1-.18f*E(end,end+.49f,t));
            float a=intro*leave*E(.27f,.75f,t);
            Show(c.Body,a,t);Show(c.Trim,a,t);Show(c.Glass,a,t);
            if(c.Lamp!=null)
            {
                c.Lamp.T.rotation=bill;c.Lamp.T.localScale=new Vector3(.65f,.65f,.65f);
                Show(c.Lamp,a*.94f,t);
            }
            foreach(var wheel in c.Wheels)
            {
                wheel.T.localRotation=Quaternion.Euler((at.x-c.Stop.At.x)*turn*Rad2Deg/.138f+8*settle,0,0);
                Show(wheel,a,t);
            }
            float seal=E(end-.16f,end+.09f,t)*(1-E(end+.17f,end+.68f,t));
            c.Marker.T.SetPositionAndRotation(c.Stop.At+Up*.078f,Quaternion.Euler(90,0,48*t));
            c.Marker.T.localScale=Vector3.one*Lerp(.58f,1.86f,E(end-.15f,end+.55f,t));
            Show(c.Marker,seal*.87f,t);
        }
    }
}
