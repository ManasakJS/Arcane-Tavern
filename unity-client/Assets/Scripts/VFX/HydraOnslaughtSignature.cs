using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    public sealed partial class HydraFeastSignature
    {
        public const string OnslaughtCardId = "glo-pdf-grn-hydra-onslaught";
        public const float OnslaughtDuration = 4.0f;
        static readonly Color Jade = new Color(.13f,.90f,.58f);
        static readonly Color Gold = new Color(.98f,.63f,.19f);
        sealed class Volley
        {
            public Hit Hit;
            public float Contact;
            public float Windup;
            public Part Scar, Cinders, Flash;
        }
        sealed class Wraith
        {
            public Head Rig;
            public readonly List<Volley> Beats = new();
            public readonly List<Part> Breath = new();
            public Renderer[] SkullSurfaces;
            public readonly Renderer[] Scutes = new Renderer[8];
            public int Lane;
        }
        readonly List<Wraith> swarm = new();
        readonly List<Volley> volley = new();
        readonly List<Part> spores = new();
        readonly List<Part> riftSmokes = new();
        bool onslaught;
        float strikeStep;

        // The server rolls once per exile, in order. Repeated targets must remain repeated.
        public static int CollectOnslaught(IReadOnlyList<GameEventDto> events, int index, Func<string,Vector3?> enemy, List<Hit> ordered)
        {
            var cast=events[index];
            if(cast?.type!="SPELL_CAST" || cast.cardId!=OnslaughtCardId) return 0;
            int spent=0, strikes=0;
            var eventIds=new HashSet<string>();
            for(int i=index+1;i<events.Count;i++)
            {
                var e=events[i];
                if(e==null) continue;
                if(e.type is "SPELL_CAST" or "CARD_PLAYED" or "TURN_ENDED" or "TURN_STARTED" or "ABILITY_ACTIVATED") break;
                if(e.type=="GRAVEYARD_UPDATED" && e.playerId==cast.playerId && spent==0)
                    spent=e.removedCardIds?.Count??0;
                if(spent==0 || strikes>=spent || e.type!="DAMAGE_DEALT" || e.target?.kind!="MINION" ||
                    e.sourcePlayerId!=cast.playerId || e.sourceCardId!=OnslaughtCardId ||
                    e.sourceInstanceId!=cast.instanceId || (e.amount<=0&&e.armorAbsorbed<=0)) continue;
                var id=e.target.instanceId??e.targetInstanceId??e.targetId;
                if(string.IsNullOrEmpty(id)) continue;
                var at=enemy(id);
                if(!at.HasValue) continue;
                if(!string.IsNullOrEmpty(e.id) && !eventIds.Add(e.id)) continue;
                strikes++;
                ordered.Add(new Hit(at.Value,e.amount<=0&&e.armorAbsorbed>0));
            }
            return spent;
        }

        public static HydraFeastSignature PlayOnslaught(Transform parent,Vector3 grave,Vector3 den,bool opponent,int removed,IReadOnlyList<Hit> hits)
        {
            var shader=Resources.Load<Shader>("HydraFeastSignature");
            if(!shader||!shader.isSupported||removed<=0) return null;
            var fx=new GameObject("Signature: Hydra Onslaught").AddComponent<HydraFeastSignature>();
            fx.transform.SetParent(parent,true);
            fx.BuildOnslaught(shader,grave,den,opponent,removed,hits);
            return fx;
        }

        Material Spectral(Shader s,int mode,int queue,Color hue)
        {
            var m=Surface(s,mode,queue,hue);
            m.SetFloat("_Wraith",1);
            return m;
        }

        void BuildOnslaught(Shader shader,Vector3 from,Vector3 center,bool enemy,int removed,IReadOnlyList<Hit> hits)
        {
            onslaught=true; props=new MaterialPropertyBlock();
            camera=Camera.main?Camera.main.transform.rotation:Quaternion.Euler(56,0,0);
            grave=from;den=center;dir=enemy?-1:1;
            force=Sqrt(Clamp01(removed/12f));start=Time.unscaledTime;
            var flat=Quaternion.Euler(90,0,0);
            var skin=Spectral(shader,0,3033,new Color(.054f,.25f,.19f));
            var scute=Spectral(shader,1,3033,new Color(.15f,.37f,.28f));
            var horns=Spectral(shader,1,3033,new Color(.29f,.53f,.36f));
            var eyes=Spectral(shader,2,3034,new Color(.44f,.97f,.70f));
            var mouth=Surface(shader,1,3033,new Color(.022f,.071f,.056f));
            var floor=Surface(shader,9,3030,new Color(.08f,.65f,.36f));
            var smoke=Surface(shader,10,3032,new Color(.085f,.62f,.38f));
            var mist=Surface(shader,4,3032,new Color(.12f,.47f,.35f),"hydra-feast-ash");
            var ember=Surface(shader,5,3038,Jade);
            var hitRing=Surface(shader,6,3036,Jade);
            var grit=Surface(shader,7,3038,Jade,"hydra-feast-thorn");
            soil=Form("Emerald rift",transform,PrimitiveType.Quad,floor,den,Vector3.one,flat);
            lowMist=Form("Low layers of crypt mist",transform,PrimitiveType.Quad,mist,den,Vector3.one,camera);
            vapor=Form("Rising Effekseer mist",transform,PrimitiveType.Quad,mist,den,Vector3.one,camera);
            for(int k=0;k<5;k++)
                riftSmokes.Add(Form("Vortices over the rift",transform,PrimitiveType.Quad,smoke,den,Vector3.one,camera));
            for(int k=0;k<Min(removed,12);k++)
                wisps.Add(Form("Exiled Hydra shade",transform,PrimitiveType.Quad,ember,grave,Vector3.one,camera));
            for(int k=0;k<38;k++)
                spores.Add(Form("Spectral motes",transform,PrimitiveType.Quad,ember,den,Vector3.one,camera));

            // Alternating layers leave clear sight lines to all five jaws and to the enemy row.
            int[] lanes={0,-1,1,-2,2};
            for(int i=0;i<lanes.Length;i++)
            {
                int j=lanes[i]; float x=j;
                var h=new Head{
                    Base=den+new Vector3(x*.54f,-.24f,-dir*(.14f+Abs(x)*.15f)),
                    Perch=den+new Vector3(x*.96f,1.47f-Abs(x)*.26f,dir*(.34f-Abs(x)*.26f)),
                    Angle=x,Delay=i*.053f
                };
                h.Neck=CylinderMesh(Rings,Sides,h.Vertices,h.Normals,true);
                h.NeckSkin=RenderMesh("Phantom neck",transform,h.Neck,skin).Renderer;
                h.Skull=Node("Onslaught head "+i,transform,h.Perch);
                SkullMass(h.Skull,skin,horns,eyes,mouth,i+2);
                h.Jaw=Node("Articulated biting jaw",h.Skull,new Vector3(0,-.13f,-.14f));
                Form("Tapered mandible",h.Jaw,PrimitiveType.Sphere,skin,new Vector3(0,-.030f,.35f),new Vector3(.36f,.104f,.66f),Quaternion.identity,true);
                Form("Mouth interior",h.Jaw,PrimitiveType.Sphere,mouth,new Vector3(0,.030f,.34f),new Vector3(.30f,.062f,.52f),Quaternion.identity,true);
                foreach(float s in new[]{-1f,1f})
                {
                    Horn(h.Skull,horns,new Vector3(s*.185f,-.05f,.37f),new Vector3(s*.13f,-.279f,.50f),.058f,.016f);
                    Horn(h.Jaw,horns,new Vector3(s*.142f,.017f,.54f),new Vector3(s*.128f,.183f,.58f),.042f,.021f);
                    Horn(h.Skull,scute,new Vector3(s*.247f,.09f,-.32f),new Vector3(s*.39f,.34f,-.81f),.091f,.21f);
                }
                for(int k=0;k<h.Scutes.Length;k++)
                    h.Scutes[k]=Form("Dorsal crescent",transform,PrimitiveType.Sphere,scute,Vector3.zero,Vector3.one,Quaternion.identity,true).Anchor;
                var w=new Wraith{Rig=h,Lane=j,SkullSurfaces=h.Skull.GetComponentsInChildren<Renderer>(true)};
                for(int k=0;k<h.Scutes.Length;k++)w.Scutes[k]=h.Scutes[k].GetComponent<Renderer>();
                for(int k=0;k<6;k++)
                    w.Breath.Add(Form("Jaw wake spark",transform,PrimitiveType.Quad,ember,den,Vector3.one,camera));
                swarm.Add(w);
            }
            strikeStep=Min(.34f,1.39f/Max(1,hits.Count-1));
            for(int i=0;i<hits.Count;i++)
            {
                var h=hits[i];
                var beat=new Volley{Hit=h,Contact=1.48f+i*strikeStep,Windup=Min(.43f,strikeStep*2.1f)};
                beat.Scar=Form("Confirmed target: emerald shock",transform,PrimitiveType.Quad,hitRing,h.At,Vector3.one,flat);
                beat.Cinders=Form("Effekseer hit fragments",transform,PrimitiveType.Quad,grit,h.At,Vector3.one,camera);
                beat.Flash=Form("Bite collision glint",transform,PrimitiveType.Quad,ember,h.At,Vector3.one,camera);
                volley.Add(beat);
                swarm[i%swarm.Count].Beats.Add(beat);
            }
            Sample(0);
        }

        static float Ease(float a,float b,float t)
        {
            float u=InverseLerp(a,b,t);
            return u*u*u*(u*(u*6-15)+10);
        }
        void SampleOnslaught(float t)
        {
            var flat=Vector3.forward*dir;
            float bloom=Ease(.06f,.91f,t)*(1-Ease(2.98f,3.96f,t));
            soil.Anchor.position=den+Up*.041f;soil.Anchor.localScale=new Vector3(6.42f,2.68f,1);
            Paint(soil.Renderer,t,bloom*.92f,force,0);
            lowMist.Anchor.position=den-flat*.43f+Up*.14f;lowMist.Anchor.localScale=new Vector3(6.74f,1.46f,1);
            Paint(lowMist.Renderer,t,bloom*.81f,Clamp01(t*.25f),0);
            vapor.Anchor.position=den-flat*.92f+Up*.90f;vapor.Anchor.localScale=new Vector3(6.12f,3.68f,1);
            Paint(vapor.Renderer,t,bloom*.55f,Clamp01(t*.25f),0);
            for(int j=0;j<riftSmokes.Count;j++){
                var p=riftSmokes[j];
                float a=t*(.32f+.036f*j)+j*2.39996f;
                p.Anchor.position=den+Vector3.right*(Sin(a)*(1.20f+j*.16f))-flat*(.37f+Cos(a)*.69f)
                    +Up*(.16f+.14f*j+.09f*Sin(a*2));
                p.Anchor.localScale=new Vector3(2.83f+.11f*j,.68f+.091f*j,1);
                Paint(p.Renderer,t,bloom*(.67f-j*.064f),t*.23f,j*3.73f);
            }
            for(int j=0;j<wisps.Count;j++)
            {
                float u=Clamp01((t-.044f*j)/.84f),curve=Ease(0,1,u);
                var p=wisps[j];
                p.Anchor.position=Vector3.Lerp(grave+Up*.13f,den+Up*.33f,curve)+Up*(Sin(u*PI)*(.63f+.10f*j))
                    +flat*(Sin(u*PI)*Sin(j*1.7f)*.53f);
                p.Anchor.localScale=Vector3.one*(.36f+.026f*(j%4));
                Paint(p.Renderer,t,Sin(u*PI)*.98f,u,j);
            }
            for(int k=0;k<spores.Count;k++)
            {
                float a=k*2.39996f, u=Clamp01((t-.32f-.024f*(k%13))/(2.29f+.07f*(k%11)));
                float rise=Ease(0,1,u), radius=(.32f+.64f*Abs(Sin(k*9.1f)))*(1.09f+3.5f*rise);
                float wind=a+1.04f*rise;
                var p=spores[k];
                p.Anchor.position=den+new Vector3(Cos(wind)*radius,
                    .11f+rise*(.40f+1.38f*Abs(Cos(k*2.72f))),Sin(wind)*radius*.49f);
                p.Anchor.localScale=Vector3.one*(.09f+.22f*Abs(Sin(k*8.2f)));
                Paint(p.Renderer,t,Sin(PI*u)*(.32f+.6f*Pow(.5f+.5f*Sin(t*9+k),3)),u,k);
            }
            foreach(var w in swarm) SampleWraith(w,t,flat);
            foreach(var v in volley)
            {
                float age=t-v.Contact;
                float energy=Ease(0,.05f,age)*(1-Ease(.13f,.51f,age));
                float shock=Ease(0,.04f,age)*(1-Ease(.17f,.43f,age));
                float u=Clamp01(age/.64f);
                var hue=v.Hit.Guarded?Gold:Jade;
                v.Scar.Anchor.position=v.Hit.At+Up*.062f;
                v.Scar.Anchor.localScale=Vector3.one*(.90f+u*.97f);
                Paint(v.Scar.Renderer,t,shock*.98f,u,v.Contact*23,hue);
                v.Cinders.Anchor.position=v.Hit.At+Up*(.12f+u*.36f);
                v.Cinders.Anchor.localScale=Vector3.one*(.99f+u*.63f);
                Paint(v.Cinders.Renderer,t,energy,u,v.Contact*23,hue);
                v.Flash.Anchor.position=v.Hit.At+Up*.25f;
                v.Flash.Anchor.localScale=new Vector3(.52f+u*1.50f,.34f+u*.33f,1);
                Paint(v.Flash.Renderer,t,(Ease(-.016f,.026f,age)*(1-Ease(.038f,.20f,age)))*1.24f,u,v.Contact*23,hue);
            }
        }

        void SampleWraith(Wraith w,float t,Vector3 forward)
        {
            var h=w.Rig;
            float emerge=Ease(.27f+h.Delay,.93f+h.Delay,t);
            float dissolve=Ease(3.02f+h.Delay*.41f,3.89f+h.Delay*.24f,t);
            float life=emerge*(1-dissolve);
            var perch=h.Perch+new Vector3(.093f*Sin(t*4.1f+h.Angle),.077f*Sin(t*4.98f+h.Angle*1.1f),-.063f*dir*Sin(t*4+h.Angle));
            float facing=Ease(.32f+h.Delay,1.03f+h.Delay,t);
            float yaw=(w.Lane==0 ? -124f : -Sign(w.Lane)*(112-Abs(w.Lane)*17)) * (1-.34f*Ease(1.30f,2.63f,t));
            var face=Quaternion.AngleAxis(yaw,Up)*forward;
            Vector3 aim=(Vector3.Slerp(forward,face,facing)+Up*(.11f+.12f*Sin(t*4.0f+w.Lane))).normalized;
            Vector3 point=perch;
            float jaw=7+29*Ease(.76f+h.Delay,1.19f+h.Delay,t)*(1-Ease(1.28f+h.Delay,1.63f+h.Delay,t));
            float jawPitch=0;float mostEnergy=0;
            foreach(var strike in w.Beats)
            {
                float age=t-strike.Contact;
                float recoil=Min(.47f,strikeStep*2.75f);
                if(age< -strike.Windup || age>recoil) continue;
                float reach=Ease(-strike.Windup*.69f,0,age)*(1-Ease(.035f,recoil,age));
                float coil=Ease(-strike.Windup,-strike.Windup*.69f,age)*(1-Ease(-strike.Windup*.69f,-.025f,age));
                Vector3 target=strike.Hit.At+Up*.30f;
                Vector3 attack=(target-perch+Up*.18f).normalized;
                if(attack.sqrMagnitude<.01f)attack=forward;
                Vector3 skullAt=target-attack*.41f;
                Vector3 draw=perch-attack*(.37f*coil)+Up*(.165f*coil);
                // Swung through a raised arc, not a straight lerp to a card.
                point=Vector3.Lerp(draw,skullAt,reach)+(Up*.31f+Vector3.right*(w.Lane==0 ? -.29f : Sign(w.Lane)*.27f))*Sin(PI*reach);
                aim=Vector3.Slerp(aim,attack,Max(coil*.59f,reach));
                float open=Ease(-strike.Windup,-strike.Windup*.48f,age)*(1-Ease(-.08f,.022f,age));
                float rebound=Ease(.025f,.10f,age)*(1-Ease(.11f,recoil,age));
                jaw=6+open*39+rebound*9;
                jawPitch=coil*7-rebound*8;
                mostEnergy=Max(coil*.28f,reach);
                if(reach>.05f) break;
            }
            h.Skull.position=Vector3.Lerp(h.Base, point,emerge)-Up*(dissolve*.27f);
            h.Skull.rotation=Quaternion.LookRotation(aim,Up)*Quaternion.Euler(jawPitch,0,w.Lane*(2.8f+mostEnergy*2.5f));
            float size=Lerp(.21f,.73f-Abs(w.Lane)*.055f,emerge);
            h.Skull.localScale=Vector3.one*size;
            h.Skull.gameObject.SetActive(life>.009f);
            h.Jaw.localRotation=Quaternion.Euler(jaw,0,0);
            h.NeckSkin.enabled=life>.009f;
            Vector3 a=h.Base;
            Vector3 b=a+Up*(.65f+.40f*mostEnergy)*emerge-forward*.47f;
            Vector3 d=h.Skull.position-h.Skull.forward*(.29f*size);
            Vector3 c=d-h.Skull.forward*(.64f+.24f*mostEnergy)+Vector3.right*w.Lane*.11f-Up*.21f;
            float opacity=emerge*(1-dissolve);
            if(h.NeckSkin.enabled)
            {
                for(int k=0;k<Rings;k++)
                {
                    float u=k/(Rings-1f);
                    var pos=Bezier(a,b,c,d,u);
                    var tan=(Bezier(a,b,c,d,Min(1,u+.014f))-Bezier(a,b,c,d,Max(0,u-.014f))).normalized;
                    var side=Vector3.Cross(tan,forward).normalized;
                    if(side.sqrMagnitude<.14f)side=Vector3.right;
                    var normal=Vector3.Cross(tan,side).normalized;
                    float rad=Lerp(.26f,.151f,u)*emerge*(1-dissolve*.52f)*(1+.07f*Sin(u*40-t*8))
                        *Lerp(.24f,1f,Ease(0,.20f,u));
                    for(int j=0;j<Sides;j++)
                    {
                        float angle=2*PI*j/Sides;int n=k*Sides+j;
                        Vector3 rel=side*Cos(angle)+normal*Sin(angle);
                        h.Vertices[n]=pos+rel*rad;h.Normals[n]=rel;
                    }
                }
                h.Neck.vertices=h.Vertices;h.Neck.normals=h.Normals;
                h.Neck.bounds=new Bounds(den+Up*.53f,new Vector3(18,7,14));
            }
            for(int k=0;k<h.Scutes.Length;k++)
            {
                float u=.22f+k*.093f;
                var s=h.Scutes[k];
                s.gameObject.SetActive(life>.025f);
                var along=(Bezier(a,b,c,d,u+.014f)-Bezier(a,b,c,d,u-.014f)).normalized;
                var back=Vector3.ProjectOnPlane(-forward,along).normalized;
                if(back.sqrMagnitude<.03f)back=Vector3.ProjectOnPlane(Up,along).normalized;
                if(along.sqrMagnitude>.01f && back.sqrMagnitude>.01f) s.rotation=Quaternion.LookRotation(along,back)*Quaternion.Euler(21,0,0);
                float r=Lerp(.28f,.16f,u)*Max(.018f,life);
                s.position=Bezier(a,b,c,d,u)+back*r*.85f;
                s.localScale=new Vector3(r*.88f,r*.70f,r*1.90f);
            }
            foreach(var r in w.SkullSurfaces) Paint(r,t,opacity,dissolve,mostEnergy);
            Paint(h.NeckSkin,t,opacity,dissolve,mostEnergy);
            foreach(var spine in w.Scutes) Paint(spine,t,opacity,dissolve,mostEnergy);
            for(int j=0;j<w.Breath.Count;j++)
            {
                var p=w.Breath[j];
                float f=Frac(t*3.2f+j*.167f);
                p.Anchor.position=h.Skull.position+h.Skull.forward*(.37f+.56f*f)+Up*(f*.23f)
                    +Vector3.right*(.18f*Sin(6*f+j));
                p.Anchor.localScale=Vector3.one*(.095f+.29f*f);
                Paint(p.Renderer,t,Sin(PI*f)*life*(.22f+.72f*mostEnergy+.62f*dissolve),f,j);
            }
        }

        static float Frac(float v) => v-Floor(v);
    }
}
