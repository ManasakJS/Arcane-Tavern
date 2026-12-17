using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text;
using ArcaneTavern.Cards;
using Newtonsoft.Json;
using UnityEngine;
using UnityEngine.Networking;

namespace ArcaneTavern.Net
{
    internal class ServerFirebaseClientConfigDto
    {
        public bool ok;
        public bool firebaseConfigured;
        public string apiKey;
        public string authDomain;
        public string projectId;
    }

    [Serializable]
    internal class FirebaseLocalConfigDto
    {
        public string apiKey;
    }

    [Serializable]
    internal class FirebaseSignInRequestDto
    {
        public string email;
        public string password;
        public bool returnSecureToken = true;
    }

    [Serializable]
    internal class FirebaseSignUpRequestDto
    {
        public string email;
        public string password;
        public bool returnSecureToken = true;
    }

    [Serializable]
    internal class FirebaseAuthResponseDto
    {
        public string localId;
        public string idToken;
        public string refreshToken;
        public string displayName;
    }

    [Serializable]
    internal class FirebaseErrorWrapperDto
    {
        public FirebaseErrorInnerDto error;
    }

    [Serializable]
    internal class FirebaseErrorInnerDto
    {
        public string message;
    }

    [Serializable]
    internal class ServerPveProgressDto
    {
        public int clearedStages;
        public int gold;
        public string ending;
    }

    [Serializable]
    internal class ServerPlayerProfileDto
    {
        public string playerId;
        public string displayName;
        public int wins;
        public int losses;
        public int mmr;
        public ServerPveProgressDto pveProgress;
    }

    [Serializable]
    internal class ServerProfileEnvelopeDto
    {
        public bool ok;
        public string error;
        public ServerPlayerProfileDto profile;
    }

    internal class ServerDecksEnvelopeDto
    {
        public bool ok;
        public string error;
        public List<EngineDeckPreset> decks;
        public int importedCount;
        public int skippedLimitCount;
    }

    /// <summary>
    /// Manages optional Firebase REST Authentication (Email/Password) and
    /// Arcane Tavern REST profile/deck synchronization, with seamless Guest fallback.
    /// Zero hardcoded API keys; never logs tokens or emails.
    /// </summary>
    public class FirebaseAuthService : MonoBehaviour
    {
        private const string GuestNamePrefKey = "arcane_guest_display_name";
        private const string RefreshTokenPrefKey = "arcane_fb_refresh_token";
        private const string SavedEmailPrefKey = "arcane_saved_email";
        private const string ConfigFileName = "firebase_client_config.json";
        private const string FallbackRenderHttpUrl = "https://arcane-tavern-5vma.onrender.com";

        private string _httpBaseUrl = "http://localhost:3001";
        private string _firebaseApiKey;
        private bool _fetchingClientConfig;
        private string _guestDisplayName = "ผู้ท้าชิง";
        private string _uid;
        private string _accountDisplayName;
        private string _idToken;
        private string _refreshToken;
        private int _profileGold;
        private int _profileWins;
        private int _profileLosses;
        private int _profileMmr = 1000;
        private bool _isBusy;
        private string _statusMessage = "";

        public event Action OnAuthStateChanged;
        public event Action OnCloudDecksSynced;

        public bool IsFirebaseConfigured => !string.IsNullOrEmpty(ResolveApiKey());
        private bool _online;
        private bool _started;
        public bool IsSignedIn => _online && !string.IsNullOrEmpty(_idToken) && !string.IsNullOrEmpty(_uid);
        public bool IsBusy => _isBusy;
        public string Uid => _uid;
        public string IdToken => IsSignedIn ? _idToken : null;
        public int ProfileGold => _profileGold;
        public int ProfileWins => _profileWins;
        public int ProfileLosses => _profileLosses;
        public int ProfileMmr => _profileMmr;
        public string StatusMessage => _statusMessage;
        public string HttpBaseUrl => _httpBaseUrl;
        public string SavedEmail => PlayerPrefs.GetString(SavedEmailPrefKey, "");

        public string EffectiveDisplayName =>
            IsSignedIn && !string.IsNullOrEmpty(_accountDisplayName)
                ? _accountDisplayName
                : (string.IsNullOrEmpty(_guestDisplayName) ? "ผู้ท้าชิง" : _guestDisplayName);

        public string EffectivePlayerId => IsSignedIn ? _uid : null;

        private void Awake()
        {
            string savedName = PlayerPrefs.GetString(GuestNamePrefKey, "ผู้ท้าชิง").Trim();
            _guestDisplayName = string.IsNullOrEmpty(savedName) ? "ผู้ท้าชิง" : savedName.Substring(0, Math.Min(24, savedName.Length));
            _refreshToken = PlayerPrefs.GetString(RefreshTokenPrefKey, "");
            ResolveApiKey();
        }

        private void Start()
        {
            _started = true;
            if (_online) StartCoroutine(CoStartupBootstrap());
        }

        private IEnumerator CoStartupBootstrap()
        {
            if (string.IsNullOrEmpty(ResolveApiKey()))
                yield return CoFetchRemoteClientConfig();

            if (IsFirebaseConfigured && !string.IsNullOrEmpty(_refreshToken))
                yield return CoRefreshToken(_refreshToken, null);
        }

        public void ConfigureServerUrl(string httpBaseUrl)
        {
            if (!string.IsNullOrEmpty(httpBaseUrl))
                _httpBaseUrl = httpBaseUrl.TrimEnd('/');
            bool online = Uri.TryCreate(_httpBaseUrl, UriKind.Absolute, out var endpoint) && !endpoint.IsLoopback;
            if (online == _online) return;
            _online = online;
            StopAllCoroutines();
            _fetchingClientConfig = _isBusy = false;
            _statusMessage = "";
            if (_started && online) StartCoroutine(CoStartupBootstrap());
            OnAuthStateChanged?.Invoke();
        }

        public void SetGuestDisplayName(string name)
        {
            string trimmed = (name ?? "").Trim();
            if (string.IsNullOrEmpty(trimmed)) return;
            _guestDisplayName = trimmed.Length > 24 ? trimmed.Substring(0, 24) : trimmed;
            PlayerPrefs.SetString(GuestNamePrefKey, _guestDisplayName);
            PlayerPrefs.Save();
            _statusMessage = $"อัปเดตชื่อผู้เล่น: {_guestDisplayName}";
            OnAuthStateChanged?.Invoke();

            if (IsSignedIn)
                StartCoroutine(CoPatchServerDisplayName(_guestDisplayName, null));
        }

        public void SignInWithEmail(string email, string password, Action<bool, string> onDone = null)
        {
            if (string.IsNullOrWhiteSpace(email) || string.IsNullOrEmpty(password))
            {
                string msg = "กรุณากรอกอีเมลและรหัสผ่านให้ครบ";
                _statusMessage = msg;
                onDone?.Invoke(false, msg);
                return;
            }

            StartCoroutine(CoEnsureKeyThenPasswordAuth(false, email.Trim(), password, null, onDone));
        }

        public void SignUpWithEmail(string email, string password, string displayName, Action<bool, string> onDone = null)
        {
            if (string.IsNullOrWhiteSpace(email) || string.IsNullOrEmpty(password) || password.Length < 6)
            {
                string msg = "กรุณากรอกอีเมลและรหัสผ่านอย่างน้อย 6 ตัวอักษร";
                _statusMessage = msg;
                onDone?.Invoke(false, msg);
                return;
            }

            string overrideName = string.IsNullOrWhiteSpace(displayName) ? _guestDisplayName : displayName.Trim();
            StartCoroutine(CoEnsureKeyThenPasswordAuth(true, email.Trim(), password, overrideName, onDone));
        }

        private IEnumerator CoEnsureKeyThenPasswordAuth(
            bool isSignUp,
            string email,
            string password,
            string overrideName,
            Action<bool, string> onDone)
        {
            if (!_online)
            {
                _statusMessage = "กรุณาเปลี่ยนเป็นโหมดออนไลน์ก่อนเข้าสู่ระบบ";
                OnAuthStateChanged?.Invoke();
                onDone?.Invoke(false, _statusMessage);
                yield break;
            }
            string key = ResolveApiKey();
            if (string.IsNullOrEmpty(key))
            {
                _isBusy = true;
                _statusMessage = "กำลังเชื่อมต่อระบบบัญชี Firebase...";
                OnAuthStateChanged?.Invoke();
                yield return CoFetchRemoteClientConfig();
                _isBusy = false;
                key = ResolveApiKey();
            }

            if (string.IsNullOrEmpty(key))
            {
                string msg = "ยังไม่สามารถเชื่อมต่อระบบบัญชี Firebase ได้ กรุณาตรวจสอบอินเทอร์เน็ตหรือการตั้งค่าเซิร์ฟเวอร์";
                _statusMessage = msg;
                OnAuthStateChanged?.Invoke();
                onDone?.Invoke(false, msg);
                yield break;
            }

            string endpoint = isSignUp ? "signUp" : "signInWithPassword";
            string body = isSignUp
                ? JsonConvert.SerializeObject(new FirebaseSignUpRequestDto { email = email, password = password })
                : JsonConvert.SerializeObject(new FirebaseSignInRequestDto { email = email, password = password });

            yield return CoFirebasePasswordAuth(
                $"https://identitytoolkit.googleapis.com/v1/accounts:{endpoint}?key={Uri.EscapeDataString(key)}",
                body,
                email,
                overrideName,
                onDone);
        }

        private IEnumerator CoFetchRemoteClientConfig()
        {
            if (_fetchingClientConfig)
            {
                while (_fetchingClientConfig) yield return null;
                yield break;
            }

            _fetchingClientConfig = true;
            try
            {
                string primary = (_httpBaseUrl ?? FallbackRenderHttpUrl).TrimEnd('/');
                yield return CoTryFetchClientConfigFromUrl(primary);

                if (string.IsNullOrEmpty(_firebaseApiKey) &&
                    !string.Equals(primary, FallbackRenderHttpUrl, StringComparison.OrdinalIgnoreCase))
                {
                    yield return CoTryFetchClientConfigFromUrl(FallbackRenderHttpUrl);
                }
            }
            finally
            {
                _fetchingClientConfig = false;
            }
        }

        private IEnumerator CoTryFetchClientConfigFromUrl(string baseUrl)
        {
            if (string.IsNullOrWhiteSpace(baseUrl)) yield break;
            using UnityWebRequest req = UnityWebRequest.Get($"{baseUrl.TrimEnd('/')}/api/auth/client-config");
            req.timeout = 25;
            yield return req.SendWebRequest();

            if (req.result != UnityWebRequest.Result.Success)
                yield break;

            try
            {
                var cfg = JsonConvert.DeserializeObject<ServerFirebaseClientConfigDto>((req.downloadHandler?.text ?? string.Empty).TrimStart('\uFEFF').Trim());
                if (cfg != null && cfg.ok && cfg.firebaseConfigured && !string.IsNullOrWhiteSpace(cfg.apiKey))
                {
                    _firebaseApiKey = cfg.apiKey.Trim();
                    PersistLocalApiKey(_firebaseApiKey);
                    OnAuthStateChanged?.Invoke();
                }
            }
            catch
            {
                // Ignore invalid client-config payload
            }
        }

        private static void PersistLocalApiKey(string apiKey)
        {
            if (string.IsNullOrWhiteSpace(apiKey)) return;
            try
            {
                string cfgPath = Path.Combine(Application.persistentDataPath, ConfigFileName);
                string json = JsonConvert.SerializeObject(new FirebaseLocalConfigDto { apiKey = apiKey });
                File.WriteAllText(cfgPath, json, new UTF8Encoding(false));
            }
            catch
            {
                // Ignore non-fatal cache write failure
            }
        }

        public void SignOut()
        {
            _uid = null;
            _idToken = null;
            _refreshToken = "";
            _accountDisplayName = null;
            _profileGold = 0;
            _profileWins = 0;
            _profileLosses = 0;
            _profileMmr = 1000;
            PlayerPrefs.DeleteKey(RefreshTokenPrefKey);
            PlayerPrefs.Save();
            _statusMessage = "ออกจากระบบบัญชีแล้ว (กำลังใช้โหมด Guest)";
            OnAuthStateChanged?.Invoke();
        }

        public void RefreshServerProfile(Action<bool, string> onDone = null)
        {
            if (!IsSignedIn)
            {
                onDone?.Invoke(false, "Not signed in");
                return;
            }
            StartCoroutine(CoFetchProfile(onDone));
        }

        public void SyncCustomDecksToCloud(object decksPayload, Action<bool, string> onDone = null)
        {
            if (!IsSignedIn)
            {
                string msg = "เข้าสู่ระบบบัญชี Firebase ก่อนเพื่อซิงก์เด็คขึ้นคลาวด์";
                _statusMessage = msg;
                onDone?.Invoke(false, msg);
                return;
            }
            StartCoroutine(CoPostSyncDecks(decksPayload, onDone));
        }

        public void PullCloudDecks(Action<bool, string> onDone = null)
        {
            if (!IsSignedIn)
            {
                onDone?.Invoke(false, "Not signed in");
                return;
            }
            StartCoroutine(CoSyncAndPullCloudDecks(onDone));
        }

        public void SaveDeckToCloud(EngineDeckPreset deck, Action<bool, string> onDone = null)
        {
            if (!IsSignedIn || deck == null || string.IsNullOrWhiteSpace(deck.id))
            {
                onDone?.Invoke(false, "Not signed in");
                return;
            }
            StartCoroutine(CoSaveDeckToCloud(deck, onDone));
        }

        public void DeleteDeckFromCloud(string deckId, Action<bool, string> onDone = null)
        {
            if (!IsSignedIn || string.IsNullOrWhiteSpace(deckId))
            {
                onDone?.Invoke(false, "Not signed in");
                return;
            }
            StartCoroutine(CoDeleteDeckFromCloud(deckId, onDone));
        }

        private string ResolveApiKey()
        {
            if (!string.IsNullOrEmpty(_firebaseApiKey)) return _firebaseApiKey;

            string envKey = Environment.GetEnvironmentVariable("ARCANE_FIREBASE_API_KEY");
            if (string.IsNullOrEmpty(envKey))
                envKey = Environment.GetEnvironmentVariable("VITE_FIREBASE_API_KEY");
            if (!string.IsNullOrWhiteSpace(envKey))
            {
                _firebaseApiKey = envKey.Trim();
                return _firebaseApiKey;
            }

            string cfgPath = Path.Combine(Application.persistentDataPath, ConfigFileName);
            if (File.Exists(cfgPath))
            {
                try
                {
                    var cfg = JsonConvert.DeserializeObject<FirebaseLocalConfigDto>(File.ReadAllText(cfgPath));
                    if (!string.IsNullOrWhiteSpace(cfg?.apiKey))
                    {
                        _firebaseApiKey = cfg.apiKey.Trim();
                        return _firebaseApiKey;
                    }
                }
                catch
                {
                    // Ignore invalid optional config
                }
            }
            return null;
        }

        private IEnumerator CoFirebasePasswordAuth(string url, string jsonBody, string email, string overrideName, Action<bool, string> onDone)
        {
            _isBusy = true;
            _statusMessage = "กำลังยืนยันตัวตน...";
            OnAuthStateChanged?.Invoke();

            using UnityWebRequest req = new UnityWebRequest(url, UnityWebRequest.kHttpVerbPOST);
            req.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(jsonBody));
            req.downloadHandler = new DownloadHandlerBuffer();
            req.SetRequestHeader("Content-Type", "application/json");
            yield return req.SendWebRequest();

            _isBusy = false;
            if (req.result != UnityWebRequest.Result.Success)
            {
                string errCode = ExtractFirebaseError(req.downloadHandler?.text) ?? req.error;
                _statusMessage = $"เข้าสู่ระบบไม่สำเร็จ: {errCode}";
                OnAuthStateChanged?.Invoke();
                onDone?.Invoke(false, _statusMessage);
                yield break;
            }

            FirebaseAuthResponseDto res = null;
            try
            {
                res = JsonConvert.DeserializeObject<FirebaseAuthResponseDto>(req.downloadHandler.text);
            }
            catch
            {
                // Handled below
            }

            if (res == null || string.IsNullOrEmpty(res.idToken) || string.IsNullOrEmpty(res.localId))
            {
                _statusMessage = "ตอบกลับจาก Firebase ไม่สมบูรณ์";
                OnAuthStateChanged?.Invoke();
                onDone?.Invoke(false, _statusMessage);
                yield break;
            }

            _uid = res.localId;
            _idToken = res.idToken;
            _refreshToken = res.refreshToken ?? "";
            _accountDisplayName = !string.IsNullOrEmpty(overrideName)
                ? overrideName
                : (!string.IsNullOrEmpty(res.displayName) ? res.displayName : _guestDisplayName);

            if (!string.IsNullOrEmpty(email))
                PlayerPrefs.SetString(SavedEmailPrefKey, email);
            if (!string.IsNullOrEmpty(_refreshToken))
                PlayerPrefs.SetString(RefreshTokenPrefKey, _refreshToken);
            PlayerPrefs.Save();

            if (!string.IsNullOrEmpty(overrideName))
                yield return CoPatchServerDisplayName(overrideName, null);

            yield return CoFetchProfile(null);
            yield return CoSyncAndPullCloudDecks(null);
            _statusMessage = $"เข้าสู่ระบบแล้ว: {EffectiveDisplayName}";
            OnAuthStateChanged?.Invoke();
            onDone?.Invoke(true, _statusMessage);
        }

        private IEnumerator CoRefreshToken(string refreshToken, Action<bool, string> onDone)
        {
            string key = ResolveApiKey();
            if (string.IsNullOrEmpty(key) || string.IsNullOrEmpty(refreshToken))
            {
                onDone?.Invoke(false, "Missing refresh credentials");
                yield break;
            }

            _isBusy = true;
            _statusMessage = "กำลังกู้คืนเซสชันบัญชี...";
            OnAuthStateChanged?.Invoke();

            WWWForm form = new WWWForm();
            form.AddField("grant_type", "refresh_token");
            form.AddField("refresh_token", refreshToken);

            using UnityWebRequest req = UnityWebRequest.Post(
                $"https://securetoken.googleapis.com/v1/token?key={Uri.EscapeDataString(key)}", form);
            req.timeout = 20;
            yield return req.SendWebRequest();
            _isBusy = false;

            if (req.result != UnityWebRequest.Result.Success)
            {
                long code = req.responseCode;
                string rawErr = req.downloadHandler?.text ?? string.Empty;
                bool tokenRejected = code == 400 && (
                    rawErr.IndexOf("INVALID_REFRESH_TOKEN", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    rawErr.IndexOf("TOKEN_EXPIRED", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    rawErr.IndexOf("USER_DISABLED", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    rawErr.IndexOf("USER_NOT_FOUND", StringComparison.OrdinalIgnoreCase) >= 0);
                if (tokenRejected)
                {
                    _refreshToken = "";
                    PlayerPrefs.DeleteKey(RefreshTokenPrefKey);
                    PlayerPrefs.Save();
                    _statusMessage = "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่";
                }
                else
                {
                    _statusMessage = "เชื่อมต่อเพื่อกู้คืนเซสชันไม่สำเร็จ (คงข้อมูลเดิมไว้)";
                }
                OnAuthStateChanged?.Invoke();
                onDone?.Invoke(false, _statusMessage);
                yield break;
            }

            Dictionary<string, string> parsed = null;
            try
            {
                parsed = JsonConvert.DeserializeObject<Dictionary<string, string>>(req.downloadHandler.text);
            }
            catch
            {
                // Ignore refresh parse errors
            }

            if (parsed != null && parsed.TryGetValue("id_token", out string tok) && parsed.TryGetValue("user_id", out string uid))
            {
                _idToken = tok;
                _uid = uid;
                if (parsed.TryGetValue("refresh_token", out string nextRef) && !string.IsNullOrEmpty(nextRef))
                {
                    _refreshToken = nextRef;
                    PlayerPrefs.SetString(RefreshTokenPrefKey, nextRef);
                    PlayerPrefs.Save();
                }
                yield return CoFetchProfile(null);
                yield return CoSyncAndPullCloudDecks(null);
                _statusMessage = $"เข้าสู่ระบบแล้ว: {EffectiveDisplayName}";
                OnAuthStateChanged?.Invoke();
                onDone?.Invoke(true, _statusMessage);
                yield break;
            }
            onDone?.Invoke(false, "Refresh failed");
        }

        private IEnumerator CoFetchProfile(Action<bool, string> onDone)
        {
            if (!IsSignedIn) yield break;
            using UnityWebRequest req = UnityWebRequest.Get($"{_httpBaseUrl}/api/me");
            req.SetRequestHeader("Authorization", $"Bearer {_idToken}");
            yield return req.SendWebRequest();

            if (req.result != UnityWebRequest.Result.Success)
            {
                onDone?.Invoke(false, req.error);
                yield break;
            }

            try
            {
                var env = JsonConvert.DeserializeObject<ServerProfileEnvelopeDto>(req.downloadHandler.text);
                if (env != null && env.ok && env.profile != null)
                {
                    _accountDisplayName = string.IsNullOrEmpty(env.profile.displayName) ? _accountDisplayName : env.profile.displayName;
                    _profileWins = env.profile.wins;
                    _profileLosses = env.profile.losses;
                    _profileMmr = env.profile.mmr > 0 ? env.profile.mmr : 1000;
                    _profileGold = env.profile.pveProgress != null ? env.profile.pveProgress.gold : 0;
                    OnAuthStateChanged?.Invoke();
                    onDone?.Invoke(true, "OK");
                    yield break;
                }
            }
            catch
            {
                // Handled below
            }
            onDone?.Invoke(false, "Profile parse failed");
        }

        private IEnumerator CoPatchServerDisplayName(string newName, Action<bool, string> onDone)
        {
            if (!IsSignedIn) yield break;
            string json = JsonConvert.SerializeObject(new { displayName = newName });
            using UnityWebRequest req = new UnityWebRequest($"{_httpBaseUrl}/api/me", "PATCH");
            req.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(json));
            req.downloadHandler = new DownloadHandlerBuffer();
            req.SetRequestHeader("Content-Type", "application/json");
            req.SetRequestHeader("Authorization", $"Bearer {_idToken}");
            yield return req.SendWebRequest();

            bool ok = req.result == UnityWebRequest.Result.Success;
            if (ok) _accountDisplayName = newName;
            onDone?.Invoke(ok, ok ? "OK" : req.error);
        }

        private IEnumerator CoSyncAndPullCloudDecks(Action<bool, string> onDone)
        {
            if (!IsSignedIn)
            {
                onDone?.Invoke(false, "Not signed in");
                yield break;
            }

            List<EngineDeckPreset> localDecks = CustomDeckStorage.LoadAll();
            bool hasLocal = localDecks != null && localDecks.Count > 0;
            string method = hasLocal ? UnityWebRequest.kHttpVerbPOST : UnityWebRequest.kHttpVerbGET;
            string path = hasLocal ? "/api/decks/sync" : "/api/decks";
            string body = hasLocal ? JsonConvert.SerializeObject(new { decks = BuildSyncPayloadList(localDecks) }) : null;

            bool ok = false;
            long code = 0;
            string raw = null;
            yield return CoSendAuthedJsonRequest(method, path, body, (s, c, r) => { ok = s; code = c; raw = r; });

            if (ok && ApplyCloudDecksResponse(raw, out int count))
            {
                string msg = $"ซิงก์เด็คกับคลาวด์แล้ว ({count} เด็ค)";
                _statusMessage = msg;
                OnAuthStateChanged?.Invoke();
                onDone?.Invoke(true, msg);
                yield break;
            }

            onDone?.Invoke(false, $"โหลดเด็คจากคลาวด์ไม่สำเร็จ ({code})");
        }

        private IEnumerator CoPostSyncDecks(object decksPayload, Action<bool, string> onDone)
        {
            _isBusy = true;
            string json = JsonConvert.SerializeObject(new { decks = decksPayload });
            bool ok = false;
            long code = 0;
            string raw = null;
            yield return CoSendAuthedJsonRequest(UnityWebRequest.kHttpVerbPOST, "/api/decks/sync", json,
                (s, c, r) => { ok = s; code = c; raw = r; });

            _isBusy = false;
            if (ok && ApplyCloudDecksResponse(raw, out int count))
            {
                _statusMessage = $"ซิงก์เด็คขึ้นคลาวด์สำเร็จแล้ว ({count} เด็ค)";
                OnAuthStateChanged?.Invoke();
                onDone?.Invoke(true, _statusMessage);
            }
            else if (ok)
            {
                _statusMessage = "ซิงก์เด็คขึ้นคลาวด์สำเร็จแล้ว";
                OnAuthStateChanged?.Invoke();
                onDone?.Invoke(true, _statusMessage);
            }
            else
            {
                _statusMessage = $"ซิงก์เด็คไม่สำเร็จ ({code})";
                OnAuthStateChanged?.Invoke();
                onDone?.Invoke(false, _statusMessage);
            }
        }

        private IEnumerator CoSaveDeckToCloud(EngineDeckPreset deck, Action<bool, string> onDone)
        {
            string json = JsonConvert.SerializeObject(ToCloudDeckObject(deck));
            string path = $"/api/decks/{Uri.EscapeDataString(deck.id)}";
            bool ok = false;
            long code = 0;
            yield return CoSendAuthedJsonRequest(UnityWebRequest.kHttpVerbPUT, path, json,
                (s, c, _) => { ok = s; code = c; });
            onDone?.Invoke(ok, ok ? "OK" : $"Save deck failed ({code})");
        }

        private IEnumerator CoDeleteDeckFromCloud(string deckId, Action<bool, string> onDone)
        {
            string path = $"/api/decks/{Uri.EscapeDataString(deckId)}";
            bool ok = false;
            long code = 0;
            yield return CoSendAuthedJsonRequest(UnityWebRequest.kHttpVerbDELETE, path, null,
                (s, c, _) => { ok = s; code = c; });
            onDone?.Invoke(ok, ok ? "OK" : $"Delete deck failed ({code})");
        }

        private IEnumerator CoSendAuthedJsonRequest(
            string method,
            string path,
            string jsonBody,
            Action<bool, long, string> onDone)
        {
            string primary = (_httpBaseUrl ?? FallbackRenderHttpUrl).TrimEnd('/');
            bool ok = false;
            long code = 0;
            string raw = null;

            yield return CoSingleAuthedRequest(primary, method, path, jsonBody, (s, c, r) => { ok = s; code = c; raw = r; });

            if (!ok && !string.Equals(primary, FallbackRenderHttpUrl, StringComparison.OrdinalIgnoreCase))
                yield return CoSingleAuthedRequest(FallbackRenderHttpUrl, method, path, jsonBody, (s, c, r) => { ok = s; code = c; raw = r; });

            onDone?.Invoke(ok, code, raw);
        }

        private IEnumerator CoSingleAuthedRequest(
            string baseUrl,
            string method,
            string path,
            string jsonBody,
            Action<bool, long, string> onDone)
        {
            using UnityWebRequest req = new UnityWebRequest($"{baseUrl}{path}", method);
            if (!string.IsNullOrEmpty(jsonBody))
                req.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(jsonBody));
            req.downloadHandler = new DownloadHandlerBuffer();
            req.timeout = 12;
            if (!string.IsNullOrEmpty(jsonBody))
                req.SetRequestHeader("Content-Type", "application/json");
            req.SetRequestHeader("Authorization", $"Bearer {_idToken}");
            yield return req.SendWebRequest();

            bool ok = req.result == UnityWebRequest.Result.Success && req.responseCode >= 200 && req.responseCode < 300;
            onDone?.Invoke(ok, req.responseCode, req.downloadHandler?.text);
        }

        private bool ApplyCloudDecksResponse(string rawJson, out int deckCount)
        {
            deckCount = 0;
            if (string.IsNullOrWhiteSpace(rawJson)) return false;
            try
            {
                var env = JsonConvert.DeserializeObject<ServerDecksEnvelopeDto>(rawJson.TrimStart('\uFEFF').Trim());
                if (env == null || !env.ok || env.decks == null) return false;
                List<EngineDeckPreset> saved = CustomDeckStorage.ReplaceAll(env.decks);
                deckCount = saved.Count;
                OnCloudDecksSynced?.Invoke();
                return true;
            }
            catch
            {
                return false;
            }
        }

        private static List<object> BuildSyncPayloadList(List<EngineDeckPreset> decks)
        {
            var list = new List<object>(decks.Count);
            for (int i = 0; i < decks.Count; i++)
            {
                if (decks[i] != null)
                    list.Add(ToCloudDeckObject(decks[i]));
            }
            return list;
        }

        private static object ToCloudDeckObject(EngineDeckPreset d)
        {
            return new
            {
                id = d.id,
                name = d.name,
                nameEn = d.nameEn,
                description = d.description,
                descriptionEn = d.descriptionEn,
                cardIds = d.cardIds,
                colors = d.colors,
                updatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
            };
        }

        private static string ExtractFirebaseError(string body)
        {
            if (string.IsNullOrEmpty(body)) return null;
            try
            {
                var err = JsonConvert.DeserializeObject<FirebaseErrorWrapperDto>(body);
                string code = err?.error?.message?.Trim();
                if (string.IsNullOrEmpty(code)) return null;
                if (code.StartsWith("INVALID_LOGIN_CREDENTIALS", StringComparison.OrdinalIgnoreCase) ||
                    code.StartsWith("EMAIL_NOT_FOUND", StringComparison.OrdinalIgnoreCase) ||
                    code.StartsWith("INVALID_PASSWORD", StringComparison.OrdinalIgnoreCase))
                    return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
                if (code.StartsWith("EMAIL_EXISTS", StringComparison.OrdinalIgnoreCase))
                    return "อีเมลนี้ถูกใช้งานแล้ว";
                if (code.StartsWith("WEAK_PASSWORD", StringComparison.OrdinalIgnoreCase))
                    return "รหัสผ่านสั้นเกินไป (ต้องมีอย่างน้อย 6 ตัวอักษร)";
                if (code.StartsWith("INVALID_EMAIL", StringComparison.OrdinalIgnoreCase))
                    return "รูปแบบอีเมลไม่ถูกต้อง";
                if (code.StartsWith("USER_DISABLED", StringComparison.OrdinalIgnoreCase))
                    return "บัญชีนี้ถูกระงับการใช้งาน";
                if (code.StartsWith("TOO_MANY_ATTEMPTS_TRY_LATER", StringComparison.OrdinalIgnoreCase))
                    return "ลองเข้าสู่ระบบผิดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่";
                if (code.StartsWith("OPERATION_NOT_ALLOWED", StringComparison.OrdinalIgnoreCase))
                    return "ยังไม่ได้เปิดใช้งานการเข้าสู่ระบบด้วยอีเมลบนโปรเจกต์ Firebase";
                return code;
            }
            catch
            {
                return null;
            }
        }
    }
}
