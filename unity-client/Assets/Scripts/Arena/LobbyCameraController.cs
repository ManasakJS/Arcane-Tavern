using System.Collections;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace ArcaneTavern.Arena
{
    /// <summary>
    /// Orchestrates seamless additive loading/unloading of the dedicated LobbyObservatory scene
    /// while preserving TempleArena WebSocket/Auth/UI controllers and Arena gameplay camera fidelity.
    /// </summary>
    public class LobbyCameraController : MonoBehaviour
    {
        private const string LobbySceneName = "LobbyObservatory";
        private const float FadeDuration = 0.26f;

        [SerializeField] private Camera targetCamera;
        [SerializeField] private Vector3 gameplayPos = new Vector3(0f, 10.2f, -11.4f);
        [SerializeField] private Quaternion gameplayRot = Quaternion.Euler(42f, 0f, 0f);

        private bool _inLobby;
        private AsyncOperation _pendingLobbyLoadOp;
        private ArenaDayNightController _dayNightController;
        private ArenaDayNightUI _dayNightUI;
        private GameObject _arenaRoot;
        private GameObject _arenaDirectionalLight;
        private GameObject _arenaGlobalVolume;

        private Canvas _fadeCanvas;
        private Image _fadeImage;
        private Coroutine _transitionCoroutine;

        public bool IsInLobby => _inLobby;

        private void Awake()
        {
            if (targetCamera == null)
                targetCamera = Camera.main;

            if (Application.isPlaying)
            {
                CacheArenaReferences();
                EnsureFadeCurtain();
            }
        }

        public void Configure(Camera cam, Vector3 gameplayPos, Quaternion gameplayRot)
        {
            targetCamera = cam != null ? cam : Camera.main;
            this.gameplayPos = gameplayPos;
            this.gameplayRot = gameplayRot;
            ApplyStaticCameraPose();
        }

        public void SetLobbyMode(bool inLobby, bool immediate = false)
        {
            if (!Application.isPlaying)
            {
                _inLobby = inLobby;
                ApplyStaticCameraPose();
                return;
            }

            bool sameTarget = _inLobby == inLobby;
            _inLobby = inLobby;
            CacheArenaReferences();

            if (!Application.CanStreamedLevelBeLoaded(LobbySceneName))
            {
                Debug.LogWarning($"[LobbyCameraController] Scene '{LobbySceneName}' is not in Build Settings; falling back to static TempleArena lobby.");
                ApplyArenaVisibleState(true, true);
                ApplyStaticCameraPose();
                return;
            }

            // Ignore duplicate SetLobbyMode(true) calls (e.g., RemoteMatchController.Start + LobbyScreenUI.Show)
            if (sameTarget && inLobby && (IsLobbyLoadInProgress() || _transitionCoroutine != null || IsAnyLobbySceneLoaded()))
            {
                if (immediate)
                {
                    EnterLobbyImmediateState();
                    SetFadeAlpha(0f);
                }
                return;
            }

            if (_transitionCoroutine != null)
            {
                StopCoroutine(_transitionCoroutine);
                _transitionCoroutine = null;
            }

            if (inLobby)
            {
                if (immediate || !gameObject.activeInHierarchy)
                {
                    EnterLobbyImmediateState();
                    if (!IsAnyLobbySceneInManager() && !IsLobbyLoadInProgress())
                        SceneManager.LoadScene(LobbySceneName, LoadSceneMode.Additive);
                    SetFadeAlpha(0f);
                }
                else
                {
                    _transitionCoroutine = StartCoroutine(CoEnterLobby());
                }
            }
            else
            {
                if (immediate || !gameObject.activeInHierarchy)
                {
                    DeactivateAndUnloadAllLobbyScenes();
                    EnterMatchImmediateState();
                    SetFadeAlpha(0f);
                }
                else
                {
                    _transitionCoroutine = StartCoroutine(CoEnterMatch());
                }
            }
        }

        private bool IsLobbyLoadInProgress()
        {
            return _pendingLobbyLoadOp != null && !_pendingLobbyLoadOp.isDone;
        }

        private IEnumerator CoEnterLobby()
        {
            // Cover with fade curtain on first transition so additive load never flickers
            bool alreadyLoaded = IsAnyLobbySceneInManager() || IsLobbyLoadInProgress();
            if (!alreadyLoaded && _fadeImage != null && _fadeImage.color.a < 0.05f)
                yield return CoFade(0f, 1f, FadeDuration * 0.65f);
            else if (!alreadyLoaded)
                SetFadeAlpha(1f);

            EnterLobbyImmediateState();

            if (!IsAnyLobbySceneInManager() && !IsLobbyLoadInProgress())
            {
                _pendingLobbyLoadOp = SceneManager.LoadSceneAsync(LobbySceneName, LoadSceneMode.Additive);
            }
            while (IsLobbyLoadInProgress())
                yield return null;
            _pendingLobbyLoadOp = null;

            yield return null;
            yield return CoFade(GetFadeAlpha(), 0f, FadeDuration);
            _transitionCoroutine = null;
        }

        private IEnumerator CoEnterMatch()
        {
            yield return CoFade(GetFadeAlpha(), 1f, FadeDuration);

            // Wait if an async load was still mid-flight before unloading all copies
            while (IsLobbyLoadInProgress())
                yield return null;
            _pendingLobbyLoadOp = null;

            var ops = DeactivateAndUnloadAllLobbyScenes();
            for (int i = 0; i < ops.Count; i++)
            {
                while (ops[i] != null && !ops[i].isDone)
                    yield return null;
            }

            EnterMatchImmediateState();
            yield return null;
            yield return CoFade(1f, 0f, FadeDuration);
            _transitionCoroutine = null;
        }

        private System.Collections.Generic.List<AsyncOperation> DeactivateAndUnloadAllLobbyScenes()
        {
            var ops = new System.Collections.Generic.List<AsyncOperation>();
            for (int i = SceneManager.sceneCount - 1; i >= 0; i--)
            {
                Scene sc = SceneManager.GetSceneAt(i);
                if (sc.name != LobbySceneName) continue;

                if (sc.isLoaded)
                {
                    GameObject[] roots = sc.GetRootGameObjects();
                    for (int r = 0; r < roots.Length; r++)
                    {
                        if (roots[r] != null)
                            roots[r].SetActive(false);
                    }
                    ops.Add(SceneManager.UnloadSceneAsync(sc));
                }
            }
            return ops;
        }

        private static bool IsAnyLobbySceneLoaded()
        {
            for (int i = 0; i < SceneManager.sceneCount; i++)
            {
                Scene sc = SceneManager.GetSceneAt(i);
                if (sc.name == LobbySceneName && sc.isLoaded)
                    return true;
            }
            return false;
        }

        private static bool IsAnyLobbySceneInManager()
        {
            for (int i = 0; i < SceneManager.sceneCount; i++)
            {
                if (SceneManager.GetSceneAt(i).name == LobbySceneName)
                    return true;
            }
            return false;
        }

        private void EnterLobbyImmediateState()
        {
            if (_dayNightController != null)
                _dayNightController.SuppressEnvironmentApply = true;
            if (_dayNightUI != null)
                _dayNightUI.gameObject.SetActive(false);

            ApplyArenaVisibleState(false, false);
        }

        private void EnterMatchImmediateState()
        {
            RenderSettings.skybox = null;
            ApplyArenaVisibleState(true, true);
            ApplyStaticCameraPose();

            if (_dayNightUI != null)
                _dayNightUI.gameObject.SetActive(true);
            if (_dayNightController != null)
            {
                _dayNightController.SuppressEnvironmentApply = false;
                _dayNightController.ApplyImmediate(_dayNightController.NightBlend);
            }
        }

        private void ApplyArenaVisibleState(bool visible, bool enableCamera)
        {
            if (_arenaRoot != null) _arenaRoot.SetActive(visible);
            if (_arenaDirectionalLight != null) _arenaDirectionalLight.SetActive(visible);
            if (_arenaGlobalVolume != null) _arenaGlobalVolume.SetActive(visible);

            Camera cam = ResolveCamera();
            if (cam != null)
                cam.enabled = enableCamera;
        }

        private void CacheArenaReferences()
        {
            if (_dayNightController == null)
                _dayNightController = FindAnyObjectByType<ArenaDayNightController>(FindObjectsInactive.Include);
            if (_dayNightUI == null)
                _dayNightUI = FindAnyObjectByType<ArenaDayNightUI>(FindObjectsInactive.Include);
            if (_arenaRoot == null)
                _arenaRoot = GameObject.Find("ArenaRoot");
            if (_arenaDirectionalLight == null)
                _arenaDirectionalLight = GameObject.Find("Directional Light");
            if (_arenaGlobalVolume == null)
                _arenaGlobalVolume = GameObject.Find("Global Volume");
        }

        private void EnsureFadeCurtain()
        {
            if (_fadeCanvas != null) return;

            GameObject go = new GameObject("LobbyTransitionFadeCanvas");
            DontDestroyOnLoad(go);

            _fadeCanvas = go.AddComponent<Canvas>();
            _fadeCanvas.renderMode = RenderMode.ScreenSpaceOverlay;
            _fadeCanvas.sortingOrder = 250;

            GameObject imgGo = new GameObject("FadeCurtain");
            imgGo.transform.SetParent(go.transform, false);
            RectTransform rt = imgGo.AddComponent<RectTransform>();
            rt.anchorMin = Vector2.zero;
            rt.anchorMax = Vector2.one;
            rt.offsetMin = Vector2.zero;
            rt.offsetMax = Vector2.zero;

            _fadeImage = imgGo.AddComponent<Image>();
            _fadeImage.color = Color.black;
            _fadeImage.raycastTarget = false;
            _fadeCanvas.gameObject.SetActive(false);
        }

        private IEnumerator CoFade(float fromAlpha, float toAlpha, float duration)
        {
            if (_fadeImage == null || _fadeCanvas == null) yield break;

            _fadeCanvas.gameObject.SetActive(true);
            float t = 0f;
            while (t < duration)
            {
                t += Time.unscaledDeltaTime;
                float u = duration > 0.001f ? Mathf.Clamp01(t / duration) : 1f;
                SetFadeAlpha(Mathf.Lerp(fromAlpha, toAlpha, u));
                yield return null;
            }
            SetFadeAlpha(toAlpha);
        }

        private float GetFadeAlpha()
        {
            return _fadeImage != null ? _fadeImage.color.a : 0f;
        }

        private void SetFadeAlpha(float alpha)
        {
            if (_fadeImage == null || _fadeCanvas == null) return;
            _fadeImage.color = new Color(0f, 0f, 0f, Mathf.Clamp01(alpha));
            _fadeCanvas.gameObject.SetActive(alpha > 0.002f);
        }

        private void ApplyStaticCameraPose()
        {
            Camera cam = ResolveCamera();
            if (cam == null) return;
            cam.transform.position = gameplayPos;
            cam.transform.rotation = gameplayRot;
        }

        private Camera ResolveCamera()
        {
            if (targetCamera == null)
                targetCamera = Camera.main;
            return targetCamera;
        }
    }
}
