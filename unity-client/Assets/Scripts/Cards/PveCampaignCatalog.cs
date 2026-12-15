using System;
using System.Collections.Generic;
using System.IO;
using ArcaneTavern.Net;
using Newtonsoft.Json;
using Unity.Scripting.LifecycleManagement;
using UnityEngine;

namespace ArcaneTavern.Cards
{
    public class PveDialogueBeat
    {
        public string speaker;
        public string text;
        public string pose;
        public int frame;
    }

    public class PveStageData
    {
        public string id;
        public int number;
        public int globalStage;
        public string npc;
        public string title;
        public string dialogue;
        public string objective;
        public string portraitBrief;
        public string role;
        public int hp;
        public string difficulty;
        public List<string> colors = new List<string>();
        public string objectiveKind;
        public string objectiveLabel;
        public string objectiveDescription;
        public int objectiveGoal;
        public int objectiveDeadline;
        public List<PveDialogueBeat> beats = new List<PveDialogueBeat>();
    }

    public class PveChapterData
    {
        public int number;
        public string id;
        public string theme;
        public string color;
        public string leader;
        public string story;
        public int goldReward;
        public List<PveStageData> stages = new List<PveStageData>();
    }

    public class PveCampaignData
    {
        public List<int> chapterGold = new List<int>();
        public List<PveChapterData> chapters = new List<PveChapterData>();
    }

    public class PveLocalProgress
    {
        public int clearedStages;
        public int gold;
        public string ending; // null | "dawn" | "one-more-night"
    }

    /// <summary>
    /// Loads the 7-Chapter / 70-Stage PvE Story Campaign catalog exported from pve-campaign.json
    /// and persists player story progress/gold/ending locally at Application.persistentDataPath/pve_progress_v1.json.
    /// </summary>
    [AutoStaticsCleanup]
    public static partial class PveCampaignCatalog
    {
        public const int StagesPerChapter = 10;
        public const int MaxStage = 70;
        private const string DataFileName = "pve-campaign.json";
        private const string ProgressFileName = "pve_progress_v1.json";

        private static bool _loaded;
        private static PveCampaignData _campaign;
        private static readonly Dictionary<string, PveStageData> _stagesById =
            new Dictionary<string, PveStageData>(StringComparer.OrdinalIgnoreCase);

        public static string ProgressFilePath => Path.Combine(Application.persistentDataPath, ProgressFileName);

        public static void Reload()
        {
            _loaded = false;
            _campaign = null;
            _stagesById.Clear();
        }

        public static void EnsureLoaded()
        {
            if (_loaded) return;
            _loaded = true;
            _campaign = new PveCampaignData();
            _stagesById.Clear();

            string path = PatchableAssetPaths.ResolveDataFile(DataFileName);
            if (!File.Exists(path))
            {
                Debug.LogWarning($"[PveCampaignCatalog] Missing PvE data file at {path}");
                return;
            }

            try
            {
                string json = File.ReadAllText(path);
                _campaign = JsonConvert.DeserializeObject<PveCampaignData>(json) ?? new PveCampaignData();
                if (_campaign.chapters != null)
                {
                    for (int c = 0; c < _campaign.chapters.Count; c++)
                    {
                        var ch = _campaign.chapters[c];
                        if (ch?.stages == null) continue;
                        for (int s = 0; s < ch.stages.Count; s++)
                        {
                            var st = ch.stages[s];
                            if (st != null && !string.IsNullOrEmpty(st.id))
                                _stagesById[st.id] = st;
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                Debug.LogError($"[PveCampaignCatalog] Failed to parse pve-campaign.json: {ex.Message}");
            }
        }

        public static IReadOnlyList<PveChapterData> GetChapters()
        {
            EnsureLoaded();
            return _campaign?.chapters ?? (IReadOnlyList<PveChapterData>)Array.Empty<PveChapterData>();
        }

        public static PveStageData GetStage(string npcId)
        {
            EnsureLoaded();
            if (string.IsNullOrEmpty(npcId)) return null;
            _stagesById.TryGetValue(npcId, out PveStageData st);
            return st;
        }

        public static int GetChapterGold(int chapterNumber)
        {
            EnsureLoaded();
            int idx = chapterNumber - 1;
            if (_campaign?.chapterGold != null && idx >= 0 && idx < _campaign.chapterGold.Count)
                return _campaign.chapterGold[idx];
            int[] defaults = { 100, 150, 200, 250, 300, 350, 400 };
            return (idx >= 0 && idx < defaults.Length) ? defaults[idx] : 0;
        }

        public static PveLocalProgress LoadProgress()
        {
            try
            {
                string path = ProgressFilePath;
                if (!File.Exists(path)) return new PveLocalProgress();
                string json = File.ReadAllText(path);
                PveLocalProgress p = JsonConvert.DeserializeObject<PveLocalProgress>(json) ?? new PveLocalProgress();
                p.clearedStages = Math.Max(0, Math.Min(MaxStage, p.clearedStages));
                p.gold = Math.Max(0, p.gold);
                if (p.clearedStages < MaxStage || (p.ending != "dawn" && p.ending != "one-more-night"))
                    p.ending = null;
                return p;
            }
            catch
            {
                return new PveLocalProgress();
            }
        }

        public static (bool advanced, int goldAwarded, PveLocalProgress next) RecordStageVictory(int globalStage)
        {
            PveLocalProgress cur = LoadProgress();
            if (globalStage <= 0 || globalStage > MaxStage || globalStage != cur.clearedStages + 1)
                return (false, 0, cur);

            int goldAwarded = (globalStage % StagesPerChapter == 0) ? GetChapterGold(globalStage / StagesPerChapter) : 0;
            cur.clearedStages = globalStage;
            cur.gold += goldAwarded;
            SaveProgress(cur);
            return (true, goldAwarded, cur);
        }

        public static PveLocalProgress SetEnding(string ending)
        {
            PveLocalProgress cur = LoadProgress();
            if (cur.clearedStages >= MaxStage && (ending == "dawn" || ending == "one-more-night"))
            {
                cur.ending = ending;
                SaveProgress(cur);
            }
            return cur;
        }

        public static void GetEndingEpilogue(string ending, out string title, out string body)
        {
            if (ending == "one-more-night")
            {
                title = "อีกหนึ่งคืนให้คนที่ยังกลับไม่ถึง";
                body = "เจ้าสาวยั้งระฆังอีกครั้งเดียว เรากลับไปรับขบวนสุดท้ายจากรอยแยก เมื่อทุกคนขึ้นรถ เฟืองเงินที่ยื้อเมืองไว้แตกในมือนาง รุ่งเช้าจึงมาถึงพร้อมคนที่เกือบถูกทิ้ง และนาฬิกาเรือนนั้นจะไม่ย้อนให้ใครอีก";
            }
            else
            {
                title = "รุ่งอรุณที่ไม่มีวันย้อน";
                body = "เจ้าสาววางมือจากเฟือง ระฆังตีบอกเช้าเป็นครั้งแรก ประตูเมืองเปิดรับแสง ผู้รอดชีวิตทยอยข้ามกำแพง ส่วนชื่อของคนที่ไม่กลับมา เราจารึกไว้ในวิหารแทนการลบคืนที่เสียพวกเขาไป";
            }
        }

        private static void SaveProgress(PveLocalProgress p)
        {
            string path = ProgressFilePath;
            string dir = Path.GetDirectoryName(path);
            if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir))
                Directory.CreateDirectory(dir);

            string json = JsonConvert.SerializeObject(p, Formatting.Indented);
            string tmp = path + ".tmp";
            File.WriteAllText(tmp, json);
            if (File.Exists(path))
                File.Replace(tmp, path, null);
            else
                File.Move(tmp, path);
        }
    }
}
