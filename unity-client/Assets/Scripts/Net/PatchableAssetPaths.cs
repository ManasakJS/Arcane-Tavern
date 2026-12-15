using System.IO;
using UnityEngine;

namespace ArcaneTavern.Net
{
    /// <summary>
    /// Resolves read paths for patchable data, card art, and audio assets by checking
    /// persistentDataPath/HotPatch first before falling back to bundled StreamingAssets.
    /// </summary>
    public static class PatchableAssetPaths
    {
        public static string HotPatchRoot => Path.Combine(Application.persistentDataPath, "HotPatch");

        public static string ResolveFile(params string[] relativeSegments)
        {
            if (relativeSegments == null || relativeSegments.Length == 0)
                return Application.streamingAssetsPath;

            string relPath = relativeSegments[0] ?? string.Empty;
            for (int i = 1; i < relativeSegments.Length; i++)
                relPath = Path.Combine(relPath, relativeSegments[i] ?? string.Empty);

            string overridePath = Path.Combine(HotPatchRoot, relPath);
            if (File.Exists(overridePath))
                return overridePath;

            return Path.Combine(Application.streamingAssetsPath, relPath);
        }

        public static string ResolveDataFile(string fileName)
        {
            return ResolveFile("Data", fileName);
        }

        public static string ResolveCardArtFile(string artKey)
        {
            return ResolveFile("CardArt", $"{artKey}.png");
        }

        public static string ResolveAudioFile(string relativePath)
        {
            string normalized = (relativePath ?? string.Empty).Replace('/', Path.DirectorySeparatorChar);
            return ResolveFile("Audio", normalized);
        }
    }
}
