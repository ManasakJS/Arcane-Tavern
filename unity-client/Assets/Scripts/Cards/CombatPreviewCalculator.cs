using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;

namespace ArcaneTavern.Cards
{
    public sealed class CombatPreviewResult
    {
        public readonly HashSet<string> LethalMinionIds = new HashSet<string>();
        public int PredictedPlayerHeroDamage;
        public int PredictedOpponentHeroDamage;
    }

    /// <summary>
    /// Pure client-side read-only combat outcome predictor (LoR-style Oracle Eye)
    /// projecting lethal minions and net hero damage during DECLARE_ATTACKERS / DECLARE_BLOCKERS / COMBAT_TRICKS.
    /// </summary>
    public static class CombatPreviewCalculator
    {
        private sealed class SimUnit
        {
            public string InstanceId;
            public int Attack;
            public int Health;
            public int Armor;
            public bool Frozen;
            public bool FirstStrike;
            public bool Deathtouch;
            public bool Trample;
            public bool ArmorPierce;
            public bool Vulnerable;
            public bool DealtDamage;
            public bool DeathtouchMarked;
        }

        public static CombatPreviewResult ComputePreview(ServerGameState state, ProjectedPlayOptionsDto playOptions)
        {
            var result = new CombatPreviewResult();
            if (state?.combat == null || state.combat.attackers == null || state.combat.attackers.Count == 0)
                return result;
            if (state.players == null) return result;

            string attSide = state.combat.attackingPlayer;
            string defSide = state.combat.defendingPlayer;
            if (string.IsNullOrEmpty(attSide) || string.IsNullOrEmpty(defSide)) return result;
            if (!state.players.TryGetValue(attSide, out ServerPlayerState attPlayer) || attPlayer?.board == null)
                return result;
            if (!state.players.TryGetValue(defSide, out ServerPlayerState defPlayer) || defPlayer?.board == null)
                return result;

            var units = new Dictionary<string, SimUnit>();
            BuildSimUnits(attPlayer.board, playOptions, units);
            BuildSimUnits(defPlayer.board, playOptions, units);

            int rawHeroDamage = 0;

            // Simulate 2 combat damage steps: FIRST_STRIKE then REGULAR
            SimulateStep("FIRST_STRIKE", state.combat, units, ref rawHeroDamage);
            SimulateStep("REGULAR", state.combat, units, ref rawHeroDamage);

            foreach (var kv in units)
            {
                if (kv.Value.Health <= 0 || kv.Value.DeathtouchMarked)
                    result.LethalMinionIds.Add(kv.Key);
            }

            int defHeroArmor = defPlayer.hero != null ? Mathf.Max(0, defPlayer.hero.armor) : 0;
            int netHeroDmg = Mathf.Max(0, rawHeroDamage - defHeroArmor);
            if (defSide == "player")
                result.PredictedPlayerHeroDamage = netHeroDmg;
            else
                result.PredictedOpponentHeroDamage = netHeroDmg;

            return result;
        }

        private static void BuildSimUnits(
            IReadOnlyList<ServerMinionInstance> board,
            ProjectedPlayOptionsDto playOptions,
            Dictionary<string, SimUnit> units)
        {
            for (int i = 0; i < board.Count; i++)
            {
                ServerMinionInstance m = board[i];
                if (m == null || string.IsNullOrEmpty(m.instanceId)) continue;

                ProjectedEffectiveStatsDto eff = null;
                playOptions?.effectiveBoardStats?.TryGetValue(m.instanceId, out eff);

                int atk = eff != null ? eff.attack : m.attack;
                int hp = eff != null ? eff.health : m.health;
                int armor = eff != null ? eff.armor : m.armor;
                List<string> kws = (eff?.keywords != null && eff.keywords.Count > 0) ? eff.keywords : m.keywords;

                bool firstStrike = HasKeyword(kws, m.tempKeywords, "FIRST_STRIKE");
                bool deathtouch = HasKeyword(kws, m.tempKeywords, "DEATHTOUCH");
                bool trample = HasKeyword(kws, m.tempKeywords, "TRAMPLE");
                bool pierce = HasKeyword(kws, m.tempKeywords, "ARMOR_PIERCE");
                bool frozen = m.statuses != null && (m.statuses.freeze > 0 || m.statuses.innateFreeze);
                bool vulnerable = m.statuses != null && (m.statuses.vulnerable > 0 || m.statuses.innateVulnerable);

                units[m.instanceId] = new SimUnit
                {
                    InstanceId = m.instanceId,
                    Attack = Mathf.Max(0, atk),
                    Health = hp,
                    Armor = Mathf.Max(0, armor),
                    Frozen = frozen,
                    FirstStrike = firstStrike,
                    Deathtouch = deathtouch,
                    Trample = trample,
                    ArmorPierce = pierce,
                    Vulnerable = vulnerable
                };
            }
        }

        private static void SimulateStep(
            string step,
            ServerCombatState combat,
            Dictionary<string, SimUnit> units,
            ref int rawHeroDamage)
        {
            var strikingAttackers = new List<(SimUnit att, List<SimUnit> survivingBlockers, bool hadBlockers)>();
            var strikingBlockers = new List<(SimUnit blk, SimUnit att)>();

            for (int a = 0; a < combat.attackers.Count; a++)
            {
                string attId = combat.attackers[a];
                if (string.IsNullOrEmpty(attId) || !units.TryGetValue(attId, out SimUnit att)) continue;
                if (att.Health <= 0 || att.DeathtouchMarked) continue;

                var survivingBlockers = new List<SimUnit>();
                bool hadBlockers = false;
                if (combat.blockers != null && combat.blockers.TryGetValue(attId, out List<string> blkIds) && blkIds != null)
                {
                    hadBlockers = blkIds.Count > 0;
                    for (int b = 0; b < blkIds.Count; b++)
                    {
                        string blkId = blkIds[b];
                        if (!string.IsNullOrEmpty(blkId) && units.TryGetValue(blkId, out SimUnit blk) &&
                            blk.Health > 0 && !blk.DeathtouchMarked && !blk.Frozen)
                        {
                            survivingBlockers.Add(blk);
                        }
                    }
                }

                bool attStrikesNow = !att.Frozen && !att.DealtDamage &&
                    (step == "REGULAR" || att.FirstStrike);
                if (attStrikesNow)
                    strikingAttackers.Add((att, survivingBlockers, hadBlockers));

                for (int b = 0; b < survivingBlockers.Count; b++)
                {
                    SimUnit blk = survivingBlockers[b];
                    bool blkStrikesNow = !blk.DealtDamage && (step == "REGULAR" || blk.FirstStrike);
                    if (blkStrikesNow)
                        strikingBlockers.Add((blk, att));
                }
            }

            // 1. Attackers deal damage
            for (int i = 0; i < strikingAttackers.Count; i++)
            {
                var entry = strikingAttackers[i];
                SimUnit att = entry.att;
                att.DealtDamage = true;
                if (att.Attack <= 0) continue;

                if (!entry.hadBlockers && entry.survivingBlockers.Count == 0)
                {
                    rawHeroDamage += att.Attack;
                }
                else if (entry.survivingBlockers.Count == 0)
                {
                    if (att.Trample)
                        rawHeroDamage += att.Attack;
                }
                else
                {
                    int remaining = att.Attack;
                    for (int b = 0; b < entry.survivingBlockers.Count; b++)
                    {
                        if (remaining <= 0) break;
                        SimUnit blk = entry.survivingBlockers[b];
                        int armor = att.ArmorPierce ? 0 : blk.Armor;
                        int mult = blk.Vulnerable ? 2 : 1;
                        int neededRaw = att.Deathtouch
                            ? Mathf.Min(remaining, armor + 1)
                            : Mathf.CeilToInt((blk.Health + armor * mult) / (float)mult);
                        int assign = (b == entry.survivingBlockers.Count - 1 && !att.Trample)
                            ? remaining
                            : Mathf.Min(remaining, Mathf.Max(0, neededRaw));
                        if (assign <= 0) continue;

                        int effDmg = Mathf.Max(0, (assign - armor) * mult);
                        blk.Armor = Mathf.Max(0, armor - assign);
                        blk.Health -= effDmg;
                        if (att.Deathtouch && effDmg > 0) blk.DeathtouchMarked = true;
                        remaining -= assign;
                    }
                    if (att.Trample && remaining > 0)
                        rawHeroDamage += remaining;
                }
            }

            // 2. Blockers deal damage back to attackers
            for (int i = 0; i < strikingBlockers.Count; i++)
            {
                var entry = strikingBlockers[i];
                SimUnit blk = entry.blk;
                SimUnit att = entry.att;
                blk.DealtDamage = true;
                if (blk.Attack <= 0) continue;

                int armor = blk.ArmorPierce ? 0 : att.Armor;
                int mult = att.Vulnerable ? 2 : 1;
                int effDmg = Mathf.Max(0, (blk.Attack - armor) * mult);
                att.Armor = Mathf.Max(0, armor - blk.Attack);
                att.Health -= effDmg;
                if (blk.Deathtouch && effDmg > 0) att.DeathtouchMarked = true;
            }
        }

        private static bool HasKeyword(List<string> primary, List<string> temp, string target)
        {
            if (primary != null)
            {
                for (int i = 0; i < primary.Count; i++)
                    if (string.Equals(primary[i], target, StringComparison.OrdinalIgnoreCase)) return true;
            }
            if (temp != null)
            {
                for (int i = 0; i < temp.Count; i++)
                    if (string.Equals(temp[i], target, StringComparison.OrdinalIgnoreCase)) return true;
            }
            return false;
        }
    }
}
