using System;
using System.Collections.Generic;
using UnityEngine;
using static UnityEngine.Mathf;

namespace ArcaneTavern.VFX
{
    // Styles follow spellShowcase and effekseerLayerFor, with explicit overrides for ice and exile.
    public sealed class SpellCastVFX : MonoBehaviour
    {
        [Serializable] class Catalog { public Group[] groups; }
        [Serializable] class Group { public string style, tint, motion; public string[] ids; }
        // Numeric order matches the animated geometry in SpellCast.shader.
        public enum Motion { Ritual, Shield, Strike, Freeze, Heal, Cards, Clock, Growth, Bind, Mana,
                             Rift, Summon, Field, Drain, Forge, Wave, Void }
        Motion motion;
        bool eruption, cinematic;
        Transform seal, stream;
        Material sealMaterial, streamMaterial;
        Vector3 caster;
        static Dictionary<string, Group> styles;
        static readonly int Fx = Shader.PropertyToID("_Fx");
        static readonly Vector3 Up = Vector3.up;
        readonly List<Material> materials = new();
        readonly List<(Transform card, Vector3 position, Quaternion rotation, Vector3 scale)> victims = new();
        Transform sigil, flame, comet, bolt;
        Quaternion facing;
        Vector3 origin;
        float delay, size, seed, start;
        string style;

        public static string StyleFor(string cardId)
        {
            if (styles == null)
            {
                styles = new Dictionary<string, Group>();
                var data = Resources.Load<TextAsset>("SpellFx/Styles");
                if (data)
                    foreach (var group in JsonUtility.FromJson<Catalog>(data.text).groups)
                        foreach (var id in group.ids) styles[id] = group;
            }
            return cardId != null && styles.TryGetValue(cardId, out var entry) ? entry.style : "arcane";
        }

        public static Motion MotionFor(string id)
        {
            StyleFor(id);
            return id != null && styles.TryGetValue(id, out var group) && Enum.TryParse(group.motion, out Motion m)
                ? m : Motion.Ritual;
        }

        public static SpellCastVFX Play(Transform parent, string id, Vector3 at, int index, int count, bool meteor,
            bool enemy = false, Motion? action = null, int cards = 0)
        {
            var shader = Resources.Load<Shader>("SpellCast");
            if (!shader || !shader.isSupported) return null;
            var effect = new GameObject("Spell " + id).AddComponent<SpellCastVFX>();
            effect.transform.SetParent(parent, true);
            effect.motion = meteor ? Motion.Strike : action ?? MotionFor(id);
            effect.caster = new Vector3(0, .42f, enemy ? 3.85f : -3.85f);
            effect.Initialize(id, at, index, count, meteor, shader, cards);
            return effect;
        }

        void Initialize(string id, Vector3 at, int index, int count, bool meteor, Shader shader, int cards)
        {
            style = meteor ? "fire" : StyleFor(id);
            start = Time.unscaledTime;
            origin = at + Up * .12f;
            var cam = Camera.main;
            facing = cam ? cam.transform.rotation : Quaternion.Euler(58, 0, 0);
            size = count > 1 ? .76f : 1.06f;
            seed = 1 + index * 4.62f;
            delay = index * (meteor ? .055f : .023f);
            bool preserve = meteor || id == "meteor_cataclysm" || id == "red-rework-meteor" ||
                id == "dec13-ember-019" || id == "volcanic_burst" ||
                id == "volcanic_caldera_field" || id == "glo-ctl-red-13";
            eruption = preserve && style == "fire" && motion == Motion.Strike;
            cinematic = !preserve && style != "void";
            if (eruption)
            {
                delay += meteor ? .54f : .23f;
                sigil = Quad(shader, 0, Quaternion.Euler(90, 0, 0));
                flame = Quad(shader, 1, facing);
                if (meteor) comet = Quad(shader, 2, facing * Quaternion.Euler(0, 0, -23));
            }
            else if (style == "void")
                sigil = Quad(shader, 4, facing);
            else
            {
                sigil = Quad(shader, 3, facing);
                materials[0].SetFloat("_Motion", (int)motion);
                materials[0].SetFloat("_Cards", Clamp(cards, 1, 5));
                materials[0].SetTexture("_Atlas", Resources.Load<Texture2D>("SpellFx/" + style));
                Color tint = Color.magenta;
                if (id != null && styles.TryGetValue(id, out var group))
                    ColorUtility.TryParseHtmlString("#" + group.tint, out tint);
                if (motion == Motion.Heal) tint = new Color(.21f, 1, .62f);
                if (motion == Motion.Freeze) tint = new Color(.3f, .84f, 1);
                materials[0].SetColor("_Tint", tint);
                if (cinematic)
                {
                    materials[0].SetFloat("_Cinematic", 1);
                    if (style == "fire") materials[0].SetFloat("_Cinder", 1);
                    // Optional authored hero layer, baked with Effekseer. The base sheet remains
                    // the secondary atmosphere, and the spell silhouette stays readable up close.
                    string layer = motion switch
                    {
                        Motion.Freeze => "named-frost-cage",
                        Motion.Shield => "named-shield",
                        Motion.Clock => "named-watch",
                        Motion.Growth when style == "growth" => "named-roots",
                        _ => null
                    };
                    if (layer != null)
                    {
                        var signature = Resources.Load<Texture2D>("SpellFx/" + layer);
                        if (signature)
                        {
                            materials[0].SetTexture("_Signature", signature);
                            materials[0].SetFloat("_HasSignature", 1);
                        }
                    }
                }
                if (style == "lightning")
                {
                    bolt = Quad(shader, 5, facing);
                    bolt.position = origin + facing * Up * 2.5f;
                    bolt.localScale = new Vector3(2, 5, 1);
                }
                if (cinematic)
                {
                    seal = Quad(shader, 6, Quaternion.Euler(90, 0, 0));
                    sealMaterial = materials[materials.Count - 1];
                    sealMaterial.renderQueue = 3019;
                    sealMaterial.SetFloat("_Motion", (int)motion);
                    sealMaterial.SetColor("_Tint", tint);
                    if (motion == Motion.Drain)
                    {
                        stream = Quad(shader, 7, facing);
                        streamMaterial = materials[materials.Count - 1];
                        streamMaterial.SetColor("_Tint", tint);
                    }
                }
            }
            Sample(0);
        }

        Transform Quad(Shader shader, int layer, Quaternion rotation)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Quad);
            go.GetComponent<Collider>().enabled = false;
            go.transform.SetParent(transform, false);
            go.transform.rotation = rotation;
            var mat = new Material(shader) { renderQueue = 3020 + layer };
            mat.SetFloat("_Kind", layer);
            materials.Add(mat);
            var renderer = go.GetComponent<Renderer>();
            renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            renderer.sharedMaterial = mat;
            return go.transform;
        }

        // Takes ownership only of views already removed by the server.
        public void Absorb(Transform card)
        {
            card.SetParent(transform, true);
            victims.Add((card, card.position, card.rotation, card.localScale));
        }

        void Update()
        {
            float seconds = Time.unscaledTime - start;
            if (seconds > delay + (cinematic ? 2.31f : 2f)) Destroy(gameObject);
            else Sample(seconds);
        }

        void OnDestroy()
        {
            foreach (var mat in materials)
                if (Application.isPlaying) Destroy(mat);
                else DestroyImmediate(mat);
        }

        public void Sample(float seconds)
        {
            float t = seconds - delay;
            if (style == "void")
            {
                sigil.position = origin;
                sigil.localScale = new Vector3(7.3f, 7.3f, 1);
                materials[0].SetVector(Fx, new Vector4(t, seconds, seed, 1));
                for (int i = 0; i < victims.Count; i++)
                {
                    var v = victims[i];
                    if (!v.card) continue;
                    float u = SmoothStep(0, 1, InverseLerp(.19f + .045f * (i % 7), 1.31f + .034f * (i % 7), t));
                    var spin = Quaternion.AngleAxis(-132 * u, Up);
                    v.card.position = origin + spin * (v.position - origin) * (1 - u) + Up * (.59f * Sin(PI * u));
                    v.card.rotation = spin * v.rotation * Quaternion.Euler(0, 0, 80 * u);
                    v.card.localScale = v.scale * (1 - u * u);
                    v.card.gameObject.SetActive(u < 1);
                }
                return;
            }

            if (!eruption)
            {
                float u = cinematic ? InverseLerp(.24f, 2.05f, t) :
                    Clamp01(t / (style == "lightning" ? .84f : 1.36f));
                float lift = motion == Motion.Growth || motion == Motion.Heal ? .55f * u : .06f;
                sigil.position = origin + facing * Up * lift;
                float scale = size * (2.3f + .55f * SmoothStep(0, 1, u));
                if (motion == Motion.Drain || motion == Motion.Cards)
                {
                    float travel = SmoothStep(0, 1, InverseLerp(cinematic ? .31f : .26f, .94f, u));
                    sigil.position = Vector3.Lerp(origin, caster, travel) +
                        (Vector3.right * .8f + Up * .54f) * Sin(PI * travel);
                    scale *= 1 - .55f * travel;
                }
                if (motion == Motion.Field || motion == Motion.Wave)
                {
                    sigil.rotation = Quaternion.Euler(90, 0, 0);
                    scale *= 1 + u;
                }
                sigil.localScale = new Vector3(scale, scale, 1);
                materials[0].SetVector(Fx, new Vector4(u, seconds, seed, 1));
                if (bolt) materials[1].SetVector(Fx, new Vector4(cinematic ? t - .33f : t, seconds, seed, 1));
                if (stream)
                {
                    var spanVector = sigil.position - origin;
                    var cameraAxis = facing * Vector3.forward;
                    var projected = Vector3.ProjectOnPlane(spanVector, cameraAxis);
                    stream.position = (origin + sigil.position) * .5f + Up * .035f;
                    if (projected.sqrMagnitude > .0001f)
                        stream.rotation = Quaternion.LookRotation(cameraAxis, projected);
                    stream.localScale = new Vector3(.36f + .16f * (1-u), Max(.002f, projected.magnitude), 1);
                    streamMaterial.SetVector(Fx, new Vector4(u, seconds, seed, 1));
                }
                if (seal)
                {
                    float rite = InverseLerp(0, 2.28f, t);
                    seal.position = origin - Up * .04f;
                    float span = size * (2.03f + (motion == Motion.Field || motion == Motion.Wave ? 2.7f : .56f) * SmoothStep(0, 1, rite));
                    seal.localScale = new Vector3(span, span, 1);
                    sealMaterial.SetVector(Fx, new Vector4(rite, seconds, seed, 1));
                }
                return;
            }
            sigil.position = origin;
            sigil.localScale = new Vector3(2.62f, 2.62f, 1) * size;
            float h = size * (.65f + 1.92f * SmoothStep(0, 1, InverseLerp(-.03f, .16f, t)) - .45f * Clamp01(t));
            flame.position = origin + facing * Up * (h * .4f) - Vector3.forward * .13f;
            flame.localScale = new Vector3(2.02f * size, h, 1);
            var fx = new Vector4(t, seconds, seed, 1);
            materials[0].SetVector(Fx, fx);
            materials[1].SetVector(Fx, fx);
            if (!comet) return;
            comet.position = origin + comet.up * (Max(0, -t * 7.6f + t * t * 3.4f) + 1.58f);
            comet.localScale = new Vector3(1.54f, 4.12f, 1);
            fx.w = 1 - SmoothStep(0, 1, InverseLerp(-.02f, .085f, t));
            materials[2].SetVector(Fx, fx);
        }
    }
}
