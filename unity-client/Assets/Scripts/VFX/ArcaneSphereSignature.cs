using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    // A dedicated sequence for Arcane Sphere. It consumes confirmed results but never mutates game state.
    public sealed class ArcaneSphereSignature : MonoBehaviour
    {
        public const string CardId = "dec11-blue-037";
        public const float Duration = 2.52f;
        const float Release = 1.12f;
        public readonly struct Hit
        {
            public readonly Vector3 At;
            public readonly bool Guarded;
            public Hit(Vector3 at, bool guarded) { At=at; Guarded=guarded; }
        }

        public static int Collect(IReadOnlyList<GameEventDto> events, int index,
            Func<string, Vector3?> locate, List<Hit> hits)
        {
            var cast = events[index];
            if (cast.cardId != CardId || cast.type != "SPELL_CAST") return 0;
            int paid = 0, observed = 0;
            for (int i=index-1; i>=0; --i)
            {
                var e=events[i];
                if (e==null) continue;
                if (e.type=="CARD_PLAYED" && e.cardId==CardId &&
                    e.playerId==cast.playerId && e.instanceId==cast.instanceId)
                { paid=Clamp(e.manaSpent,0,40); break; }
                if (e.type=="SPELL_CAST" || e.type=="TURN_STARTED" || e.type=="CARD_PLAYED") break;
            }
            var seen=new HashSet<string>();
            for(int i=index+1; i<events.Count; ++i)
            {
                var e=events[i];
                if(e==null) continue;
                if(e.type=="SPELL_CAST" || e.type=="CARD_PLAYED" || e.type=="TURN_STARTED" ||
                   e.type=="TURN_ENDED" || e.type=="ABILITY_ACTIVATED") break;
                if(e.type!="DAMAGE_DEALT" || e.sourceCardId!=CardId || e.target?.kind!="MINION" ||
                   e.sourcePlayerId!=cast.playerId || e.sourceInstanceId!=cast.instanceId ||
                   (e.amount<=0 && e.armorAbsorbed<=0)) continue;
                observed=Max(observed,e.amount+e.armorAbsorbed);
                string id=e.target.instanceId ?? e.targetInstanceId ?? e.targetId;
                if(string.IsNullOrEmpty(id) || !seen.Add(id)) continue;
                var at=locate(id);
                if(at.HasValue) hits.Add(new Hit(at.Value,e.amount<=0 && e.armorAbsorbed>0));
            }
            return paid>0 ? paid : Clamp(observed*2,0,40);
        }

        struct Part
        {
            public Transform Transform;
            public Renderer Renderer;
        }
        sealed class Strike
        {
            public Hit Hit;
            public LineRenderer Beam;
            public Part Seal, Flecks;
            public readonly Vector3[] Positions=new Vector3[18];
        }

        static readonly int Data=Shader.PropertyToID("_OrbData");
        static readonly int ColorId=Shader.PropertyToID("_Hue");
        static readonly int Atlas=Shader.PropertyToID("_Grain");
        MaterialPropertyBlock props;
        readonly List<Material> materials=new();
        readonly List<Strike> strikes=new();
        static readonly Color Ice=new Color(.19f,.73f,1f,1f);
        static readonly Color Royal=new Color(.55f,.33f,1f,1f);
        static readonly Color Gold=new Color(1f,.70f,.23f,1f);
        Part core,halo,loopA,loopB,baseSeal;
        Vector3 center,initialOrb;
        Quaternion camera;
        float start,charge;

        public static ArcaneSphereSignature Play(Transform parent, Vector3 center, int paid, IReadOnlyList<Hit> hits)
        {
            var shader=Resources.Load<Shader>("ArcaneSphereSignature");
            if(!shader || !shader.isSupported) return null;
            var fx=new GameObject("Signature: Arcane Sphere").AddComponent<ArcaneSphereSignature>();
            fx.transform.SetParent(parent,true);
            fx.Setup(shader,center,paid,hits);
            return fx;
        }

        Material Layer(Shader shader,int mode)
        {
            var m=new Material(shader) { renderQueue=mode==4 ? 3032 : 3034+mode };
            m.SetFloat("_Mode",mode);
            materials.Add(m);
            return m;
        }

        Part Spawn(string label,PrimitiveType shape,Material mat,Quaternion rotation)
        {
            var o=GameObject.CreatePrimitive(shape);
            o.name=label;
            var col=o.GetComponent<Collider>();
            if(col) col.enabled=false;
            o.transform.SetParent(transform,false);
            o.transform.rotation=rotation;
            var r=o.GetComponent<Renderer>();
            r.shadowCastingMode=ShadowCastingMode.Off;
            r.receiveShadows=false;
            r.sharedMaterial=mat;
            return new Part{Transform=o.transform,Renderer=r};
        }

        void Setup(Shader shader,Vector3 at,int paid,IReadOnlyList<Hit> hits)
        {
            props=new MaterialPropertyBlock();
            start=Time.unscaledTime;
            center=at;
            charge=Sqrt(Clamp01(paid/40f));
            camera=Camera.main ? Camera.main.transform.rotation : Quaternion.Euler(58,0,0);
            var ground=Quaternion.Euler(90,0,0);
            baseSeal=Spawn("Etched casting table",PrimitiveType.Quad,Layer(shader,4),ground);
            core=Spawn("Arcane singular sphere",PrimitiveType.Sphere,Layer(shader,0),Quaternion.identity);
            halo=Spawn("Diffuse corona",PrimitiveType.Quad,Layer(shader,1),camera);
            var orbitMat=Layer(shader,2);
            loopA=Spawn("Counter-rotating meridian A",PrimitiveType.Quad,orbitMat,Quaternion.identity);
            loopB=Spawn("Counter-rotating meridian B",PrimitiveType.Quad,orbitMat,Quaternion.identity);
            var beamMat=Layer(shader,3);
            var contact=Layer(shader,5);
            var ice=Layer(shader,6);
            var gold=Layer(shader,6);
            ice.SetTexture(Atlas,Resources.Load<Texture2D>("SpellFx/sphere-impact-crystal"));
            gold.SetTexture(Atlas,Resources.Load<Texture2D>("SpellFx/sphere-impact-armor"));
            for(int j=0;j<hits.Count;j++)
            {
                var s=new Strike{Hit=hits[j]};
                var go=new GameObject("Confirmed creature arc");
                go.transform.SetParent(transform,false);
                s.Beam=go.AddComponent<LineRenderer>();
                s.Beam.sharedMaterial=beamMat;
                s.Beam.useWorldSpace=true;
                s.Beam.positionCount=s.Positions.Length;
                s.Beam.alignment=LineAlignment.View;
                s.Beam.textureMode=LineTextureMode.Stretch;
                s.Beam.shadowCastingMode=ShadowCastingMode.Off;
                s.Beam.receiveShadows=false;
                s.Seal=Spawn("Arcane contact mark",PrimitiveType.Quad,contact,ground);
                s.Flecks=Spawn("Effekseer contact sparks",PrimitiveType.Quad,s.Hit.Guarded?gold:ice,camera);
                strikes.Add(s);
            }
            Sample(0);
        }

        void Update()
        {
            float t=Time.unscaledTime-start;
            if(t>=Duration) Destroy(gameObject);
            else Sample(t);
        }

        void OnDestroy()
        {
            foreach(var mat in materials)
                if(Application.isPlaying) Destroy(mat);
                else DestroyImmediate(mat);
        }

        void Visual(Renderer r,Color hue,float time,float amount,float progress,float seed)
        {
            props.Clear();
            props.SetColor(ColorId,hue);
            props.SetVector(Data,new Vector4(time,amount,progress,seed));
            r.SetPropertyBlock(props);
        }

        public void Sample(float t)
        {
            float rise=SmoothStep(0,1,InverseLerp(.04f,.83f,t));
            float collapse=SmoothStep(0,1,InverseLerp(1.12f,1.40f,t));
            float body=rise*(1-collapse);
            float radius=(.24f+.71f*charge)*Lerp(.25f,1,rise)*(1-.63f*collapse);
            float extra=Mathf.Sin(t*8)*.026f*body;
            var at=center+Vector3.up*(.28f+.99f*rise+extra);
            initialOrb=center+Vector3.up*1.27f;
            core.Transform.position=at;
            core.Transform.rotation=Quaternion.Euler(t*38,t*97,t*-29);
            core.Transform.localScale=Vector3.one*(2*radius);
            Visual(core.Renderer,Ice,t,body,charge,0);

            halo.Transform.position=at+camera*Vector3.forward*.055f;
            halo.Transform.localScale=Vector3.one*(radius*(3.25f+.30f*charge));
            Visual(halo.Renderer,Royal,t,body,charge,0);
            baseSeal.Transform.position=center+Vector3.up*.065f;
            baseSeal.Transform.localScale=Vector3.one*(2f+2.45f*charge);
            float table=SmoothStep(0,1,InverseLerp(.02f,.38f,t))*
                (1-SmoothStep(0,1,InverseLerp(1.32f,2.38f,t)));
            Visual(baseSeal.Renderer,Ice,t,table,charge,0);

            loopA.Transform.position=loopB.Transform.position=at;
            loopA.Transform.localScale=Vector3.one*(radius*2.55f);
            loopB.Transform.localScale=Vector3.one*(radius*2.85f);
            loopA.Transform.rotation=Quaternion.Euler(57,t*160,26+t*42);
            loopB.Transform.rotation=Quaternion.Euler(-23,t*-151,59-t*58);
            Visual(loopA.Renderer,Ice,t,body,.4f,1);
            Visual(loopB.Renderer,Royal,t,body*.7f,.6f,2);

            for(int j=0;j<strikes.Count;j++)
            {
                var s=strikes[j];
                float age=t-Release-(j%4)*.037f;
                float travel=.23f+.014f*Min(6f,Vector3.Distance(initialOrb,s.Hit.At));
                float point=Clamp01(age/travel);
                float tail=Clamp01((age-.108f)/travel);
                float visible=SmoothStep(0,1,InverseLerp(0,.046f,age))*
                    (1-SmoothStep(0,1,InverseLerp(travel+.033f,travel+.14f,age)));
                s.Beam.enabled=visible>.001f;
                Vector3 dest=s.Hit.At+Vector3.up*.11f;
                if(s.Beam.enabled)
                {
                    Vector3 sideways=Vector3.Cross(Vector3.up,dest-initialOrb).normalized*(j%2==0?1:-1);
                    for(int k=0;k<s.Positions.Length;k++)
                    {
                        float v=Lerp(tail,point,k/(s.Positions.Length-1f));
                        float arc=Sin(PI*v);
                        float noise=Sin(v*29-t*24+j)*.069f+Sin(v*57+t*31)*.036f;
                        s.Positions[k]=Vector3.Lerp(initialOrb,dest,v)+Vector3.up*(arc*(.32f+charge*.49f))+
                            sideways*(arc*(.40f+noise));
                    }
                    s.Beam.SetPositions(s.Positions);
                    s.Beam.startWidth=(.048f+.049f*charge)*visible;
                    s.Beam.endWidth=(.096f+.066f*charge)*visible;
                    Visual(s.Beam,s.Hit.Guarded?Gold:Ice,t,visible,point,j);
                }
                float contactAge=age-travel;
                float p=Clamp01(contactAge/.84f);
                float hit=SmoothStep(0,1,InverseLerp(0,.052f,contactAge))*(1-SmoothStep(0,1,InverseLerp(.15f,.84f,contactAge)));
                s.Seal.Transform.position=dest;
                s.Seal.Transform.localScale=Vector3.one*((.82f+.55f*charge)*(1+p*.42f));
                Visual(s.Seal.Renderer,s.Hit.Guarded?Gold:Ice,t,hit,p,j);
                s.Flecks.Transform.position=dest+Vector3.up*(.17f+.32f*p);
                s.Flecks.Transform.localScale=Vector3.one*(.93f+.68f*charge);
                Visual(s.Flecks.Renderer,s.Hit.Guarded?Gold:Ice,t,hit,p,j);
            }
        }
    }
}
