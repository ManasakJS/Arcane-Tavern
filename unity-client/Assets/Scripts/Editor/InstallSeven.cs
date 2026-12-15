using System;
using System.Linq;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.PackageManager;
using UnityEditor.PackageManager.Requests;
using UnityEngine;
using UnityEngine.Rendering.Universal;

namespace ArcaneTavern.EditorTools
{
    internal static class InstallSeven
    {
        const string Package = "https://github.com/effekseer/EffekseerForUnity_Release.git?path=Assets/Effekseer#f02f739f5910a4a14aac12a9a4a57022930e163f";
        const string Symbol = "ARCANE_EFFEKSEER";
        const string Prefix = "Arcane Tavern/Effekseer/";
        static AddRequest request;

        [MenuItem(Prefix + "1 Install plugin")]
        static void Install()
        {
            if (request != null || TypeCache.GetTypesDerivedFrom<MonoBehaviour>().Any(t => t.FullName == "Effekseer.EffekseerEmitter")) return;
            request = UnityEditor.PackageManager.Client.Add(Package);
            EditorApplication.update += Poll;
        }

        static void Poll()
        {
            if (!request.IsCompleted) return;
            EditorApplication.update -= Poll;
            if (request.Status == StatusCode.Failure) Debug.LogError(request.Error.message);
            else Debug.Log("ติดตั้งแล้ว รอ Unity คอมไพล์แล้วเลือก 2 Enable PC effects");
            request = null;
        }

        [MenuItem(Prefix + "2 Enable PC effects")]
        static void Enable()
        {
            var type = TypeCache.GetTypesDerivedFrom<ScriptableRendererFeature>()
                .FirstOrDefault(t => t.Name == "EffekseerURPRenderPassFeature");
            var data = AssetDatabase.LoadAssetAtPath<ScriptableRendererData>("Assets/Settings/PC_Renderer.asset");
            if (type == null || !data)
            {
                Debug.LogError("ไม่พบ Effekseer URP หรือ PC_Renderer ให้ตรวจการติดตั้งก่อน");
                return;
            }
            foreach (string name in new [] {"Cast","Summon","Crown","Depart"})
            {
                string path = "Assets/Resources/SevenSigils/" + name;
                AssetDatabase.ImportAsset(path+".efk", ImportAssetOptions.ForceUpdate | ImportAssetOptions.ForceSynchronousImport);
                var asset = AssetDatabase.LoadMainAssetAtPath(path+".asset");
                if (!asset || asset.GetType().FullName != "Effekseer.EffekseerEffectAsset")
                {
                    Debug.LogError("นำเข้าไม่ได้ " + path);
                    return;
                }
            }
            var feature = data.rendererFeatures.FirstOrDefault(f => f && f.GetType() == type);
            if (!feature)
            {
                feature = (ScriptableRendererFeature)ScriptableObject.CreateInstance(type);
                feature.name = "Effekseer";
                AssetDatabase.AddObjectToAsset(feature, data);
                data.rendererFeatures.Add(feature);
                if (AssetDatabase.TryGetGUIDAndLocalFileIdentifier(feature, out string _, out long localId))
                {
                    var serialized = new SerializedObject(data);
                    var map = serialized.FindProperty("m_RendererFeatureMap");
                    if (map != null)
                    {
                        map.arraySize = data.rendererFeatures.Count;
                        map.GetArrayElementAtIndex(map.arraySize - 1).longValue = localId;
                        serialized.ApplyModifiedPropertiesWithoutUndo();
                    }
                }
            }
            feature.SetActive(true);
            EditorUtility.SetDirty(feature);
            EditorUtility.SetDirty(data);
            AssetDatabase.SaveAssets();
            var target = NamedBuildTarget.Standalone;
            PlayerSettings.GetScriptingDefineSymbols(target, out string[] symbols);
            if (!symbols.Contains(Symbol))
                PlayerSettings.SetScriptingDefineSymbols(target, symbols.Append(Symbol).ToArray());
            Debug.Log("เปิด Effekseer สำหรับ PC แล้ว");
        }
    }
}
