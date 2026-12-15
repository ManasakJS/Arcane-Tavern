using UnityEngine;

namespace ArcaneTavern.Arena
{
    /// <summary>
    /// Maintains a stable, fixed Temple Arena camera pose across both Lobby and Match modes
    /// so rotating angles do not expose arena edge/ground seams.
    /// </summary>
    public class LobbyCameraController : MonoBehaviour
    {
        [SerializeField] private Camera targetCamera;
        [SerializeField] private Vector3 gameplayPos = new Vector3(0f, 10.2f, -11.4f);
        [SerializeField] private Quaternion gameplayRot = Quaternion.Euler(42f, 0f, 0f);

        private bool _inLobby;

        public bool IsInLobby => _inLobby;

        private void Awake()
        {
            if (targetCamera == null)
                targetCamera = Camera.main;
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
            _inLobby = inLobby;
            ApplyStaticCameraPose();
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
