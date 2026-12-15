using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Networking;

namespace ArcaneTavern.Audio
{
    /// <summary>
    /// Streams real Arcane Tavern BGM, UI/combat SFX, 7-color cast cues, and Legendary voices
    /// from StreamingAssets/Audio (synced from public/audio/).
    /// </summary>
    public class ArenaAudioManager : MonoBehaviour
    {
        private const string MasterVolKey = "arcane_audio_v2_master";
        private const string BgmVolKey = "arcane_audio_v2_bgm";
        private const string SfxVolKey = "arcane_audio_v2_sfx";
        private const string MasterMuteKey = "arcane_audio_v2_master_mute";
        private const string BgmMuteKey = "arcane_audio_v2_bgm_mute";
        private const string SfxMuteKey = "arcane_audio_v2_sfx_mute";

        private readonly Dictionary<string, AudioClip> _clipCache = new Dictionary<string, AudioClip>(StringComparer.OrdinalIgnoreCase);
        private readonly HashSet<string> _loadingPaths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        private AudioSource _bgmSource;
        private readonly AudioSource[] _sfxPool = new AudioSource[6];
        private int _sfxCursor;
        private string _currentBgmKey;
        private Coroutine _bgmFadeRoutine;
        private float _bgmFadeMultiplier = 1f;
        private float _masterVolume = 1f;
        private bool _isMuted;
        private bool _bgmMuted;
        private bool _sfxMuted;

        [Range(0f, 1f)][SerializeField] private float bgmVolume = 0.28f;
        [Range(0f, 1f)][SerializeField] private float sfxVolume = 0.65f;

        public event Action OnMixerChanged;

        public bool IsMuted => _isMuted;
        public bool IsBgmMuted => _bgmMuted;
        public bool IsSfxMuted => _sfxMuted;
        public float MasterVolume => _masterVolume;
        public float BgmVolume => bgmVolume;
        public float SfxVolume => sfxVolume;

        private float EffectiveBgmVolume => (_isMuted || _bgmMuted) ? 0f : Mathf.Clamp01(_masterVolume * bgmVolume);
        private float EffectiveSfxVolume => (_isMuted || _sfxMuted) ? 0f : Mathf.Clamp01(_masterVolume * sfxVolume);

        private void Awake()
        {
            _masterVolume = Mathf.Clamp01(PlayerPrefs.GetFloat(MasterVolKey, 1f));
            bgmVolume = Mathf.Clamp01(PlayerPrefs.GetFloat(BgmVolKey, bgmVolume));
            sfxVolume = Mathf.Clamp01(PlayerPrefs.GetFloat(SfxVolKey, sfxVolume));
            _isMuted = PlayerPrefs.GetInt(MasterMuteKey, 0) == 1;
            _bgmMuted = PlayerPrefs.GetInt(BgmMuteKey, 0) == 1;
            _sfxMuted = PlayerPrefs.GetInt(SfxMuteKey, 0) == 1;

            _bgmSource = gameObject.AddComponent<AudioSource>();
            _bgmSource.loop = true;
            _bgmSource.playOnAwake = false;
            _bgmSource.volume = EffectiveBgmVolume;

            for (int i = 0; i < _sfxPool.Length; i++)
            {
                AudioSource src = gameObject.AddComponent<AudioSource>();
                src.loop = false;
                src.playOnAwake = false;
                src.volume = EffectiveSfxVolume;
                _sfxPool[i] = src;
            }
        }

        private void OnDestroy()
        {
            foreach (AudioClip clip in _clipCache.Values)
            {
                if (clip != null) Destroy(clip);
            }
            _clipCache.Clear();
        }

        public bool ToggleMute()
        {
            SetMasterMuted(!_isMuted);
            return _isMuted;
        }

        public void SetMasterMuted(bool muted)
        {
            _isMuted = muted;
            PlayerPrefs.SetInt(MasterMuteKey, muted ? 1 : 0);
            PlayerPrefs.Save();
            ApplyChannelVolumes();
        }

        public void SetBgmMuted(bool muted)
        {
            _bgmMuted = muted;
            PlayerPrefs.SetInt(BgmMuteKey, muted ? 1 : 0);
            PlayerPrefs.Save();
            ApplyChannelVolumes();
        }

        public void SetSfxMuted(bool muted)
        {
            _sfxMuted = muted;
            PlayerPrefs.SetInt(SfxMuteKey, muted ? 1 : 0);
            PlayerPrefs.Save();
            ApplyChannelVolumes();
        }

        public void SetMasterVolume(float volume)
        {
            _masterVolume = Mathf.Clamp01(volume);
            PlayerPrefs.SetFloat(MasterVolKey, _masterVolume);
            PlayerPrefs.Save();
            ApplyChannelVolumes();
        }

        public void SetBgmVolume(float volume)
        {
            bgmVolume = Mathf.Clamp01(volume);
            PlayerPrefs.SetFloat(BgmVolKey, bgmVolume);
            PlayerPrefs.Save();
            ApplyChannelVolumes();
        }

        public void SetSfxVolume(float volume)
        {
            sfxVolume = Mathf.Clamp01(volume);
            PlayerPrefs.SetFloat(SfxVolKey, sfxVolume);
            PlayerPrefs.Save();
            ApplyChannelVolumes();
        }

        private void ApplyChannelVolumes()
        {
            float bv = EffectiveBgmVolume * _bgmFadeMultiplier;
            float sv = EffectiveSfxVolume;
            if (_bgmSource != null) _bgmSource.volume = bv;
            for (int i = 0; i < _sfxPool.Length; i++)
            {
                if (_sfxPool[i] != null) _sfxPool[i].volume = sv;
            }
            OnMixerChanged?.Invoke();
        }

        public void PlayBgm(string mood)
        {
            string file = mood switch
            {
                "lobby" => "bgm/bards-tale.ogg",
                "night" => "bgm/emerald-tower.ogg",
                _ => "bgm/castle-theme.ogg"
            };

            if (_currentBgmKey == file) return;
            _currentBgmKey = file;
            StartCoroutine(LoadAndPlayRoutine(file, AudioType.OGGVORBIS, true, bgmVolume));
        }

        public void PlaySfx(string uiKey)
        {
            float sv = EffectiveSfxVolume;
            if (sv <= 0.001f || string.IsNullOrEmpty(uiKey)) return;
            PlayMp3Relative($"arcane-ui/{uiKey}.mp3", sv);
        }

        public void PlayColorCast(string color)
        {
            float sv = EffectiveSfxVolume;
            if (sv <= 0.001f) return;
            string key = MapAudioColorKey(color);
            PlayMp3Relative($"arcane-spells/{key}.mp3", sv * 0.9f);
        }

        public void PlayColorStrike(string color)
        {
            float sv = EffectiveSfxVolume;
            if (sv <= 0.001f) return;
            string key = MapAudioColorKey(color);
            PlayMp3Relative($"arcane-attacks/{key}.mp3", sv);
        }

        public void ClearClipCache()
        {
            _clipCache.Clear();
            _loadingPaths.Clear();
        }

        public void PlayCardVoiceIfAvailable(string kind, string cardId)
        {
            float sv = EffectiveSfxVolume;
            if (sv <= 0.001f || string.IsNullOrEmpty(cardId)) return;
            string rel = $"{kind}-{cardId}.mp3";
            string fullPath = PatchableAssetPaths.ResolveAudioFile(rel);
            if (!File.Exists(fullPath)) return;
            PlayMp3Relative(rel, sv);
        }

        private void PlayMp3Relative(string relPath, float vol)
        {
            if (_clipCache.TryGetValue(relPath, out AudioClip cached) && cached != null)
            {
                PlayOneShotPooled(cached, vol);
                return;
            }
            StartCoroutine(LoadAndPlayRoutine(relPath, AudioType.MPEG, false, vol));
        }

        private IEnumerator LoadAndPlayRoutine(string relPath, AudioType type, bool isBgm, float vol)
        {
            if (_clipCache.TryGetValue(relPath, out AudioClip cached) && cached != null)
            {
                if (isBgm) PlayBgmClip(cached);
                else PlayOneShotPooled(cached, vol);
                yield break;
            }

            string fullPath = PatchableAssetPaths.ResolveAudioFile(relPath);
            if (!File.Exists(fullPath)) yield break;

            if (_loadingPaths.Contains(relPath)) yield break;
            _loadingPaths.Add(relPath);

            string uri = new Uri(fullPath).AbsoluteUri;
            using UnityWebRequest req = UnityWebRequestMultimedia.GetAudioClip(uri, type);
            yield return req.SendWebRequest();
            _loadingPaths.Remove(relPath);

            if (req.result != UnityWebRequest.Result.Success)
                yield break;

            AudioClip clip = DownloadHandlerAudioClip.GetContent(req);
            if (clip == null) yield break;

            clip.name = relPath;
            _clipCache[relPath] = clip;

            if (isBgm)
            {
                if (_currentBgmKey == relPath) PlayBgmClip(clip);
            }
            else
            {
                PlayOneShotPooled(clip, vol);
            }
        }

        private void PlayBgmClip(AudioClip clip)
        {
            if (_bgmSource == null || clip == null) return;
            if (_bgmFadeRoutine != null)
            {
                StopCoroutine(_bgmFadeRoutine);
                _bgmFadeRoutine = null;
            }

            if (_bgmSource.isPlaying && _bgmSource.clip != null && _bgmSource.clip != clip)
            {
                _bgmFadeRoutine = StartCoroutine(CoCrossfadeBgm(clip, 0.70f, 1.05f));
                return;
            }

            _bgmFadeMultiplier = 1f;
            _bgmSource.clip = clip;
            _bgmSource.volume = EffectiveBgmVolume;
            _bgmSource.Play();
        }

        private IEnumerator CoCrossfadeBgm(AudioClip nextClip, float fadeOutSeconds, float fadeInSeconds)
        {
            float startMult = _bgmFadeMultiplier;
            float outDur = Mathf.Max(0.05f, fadeOutSeconds);
            float elapsed = 0f;
            while (elapsed < outDur)
            {
                elapsed += Time.unscaledDeltaTime;
                _bgmFadeMultiplier = Mathf.Lerp(startMult, 0f, Mathf.Clamp01(elapsed / outDur));
                if (_bgmSource != null)
                    _bgmSource.volume = EffectiveBgmVolume * _bgmFadeMultiplier;
                yield return null;
            }

            _bgmFadeMultiplier = 0f;
            if (_bgmSource != null)
            {
                _bgmSource.clip = nextClip;
                _bgmSource.volume = 0f;
                _bgmSource.Play();
            }

            float inDur = Mathf.Max(0.05f, fadeInSeconds);
            elapsed = 0f;
            while (elapsed < inDur)
            {
                elapsed += Time.unscaledDeltaTime;
                _bgmFadeMultiplier = Mathf.Clamp01(elapsed / inDur);
                if (_bgmSource != null)
                    _bgmSource.volume = EffectiveBgmVolume * _bgmFadeMultiplier;
                yield return null;
            }

            _bgmFadeMultiplier = 1f;
            if (_bgmSource != null)
                _bgmSource.volume = EffectiveBgmVolume;
            _bgmFadeRoutine = null;
        }

        private void PlayOneShotPooled(AudioClip clip, float vol)
        {
            float effective = EffectiveSfxVolume;
            if (effective <= 0.001f || clip == null) return;
            AudioSource src = _sfxPool[_sfxCursor];
            _sfxCursor = (_sfxCursor + 1) % _sfxPool.Length;
            float clamped = Mathf.Clamp01(vol);
            src.volume = clamped;
            src.PlayOneShot(clip, clamped);
        }

        private static string MapAudioColorKey(string color)
        {
            return (color ?? "").ToUpperInvariant() switch
            {
                "YELLOW" => "yellow",
                "WHITE" => "white",
                "BLUE" => "blue",
                "BLACK" => "black",
                "RED" => "red",
                "GREEN" => "green",
                "GRAY" => "gray",
                "MULTI" => "multi",
                _ => "colorless"
            };
        }
    }
}
