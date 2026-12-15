using System;
using System.Diagnostics;
using System.IO;
using System.Net.Sockets;
using System.Threading;
using System.Threading.Tasks;
using UnityEngine;
using Debug = UnityEngine.Debug;

namespace ArcaneTavern.Net
{
    /// <summary>
    /// Automatically ensures the authoritative TypeScript/Node.js engine server (dist-server/index.mjs)
    /// is running locally on localhost:3001 when entering Play Mode or Standalone PC builds,
    /// and shuts down its spawned child process cleanly on exit.
    /// </summary>
    public class LocalServerBootstrap : MonoBehaviour
    {
        [SerializeField] private ArcaneWsClient wsClient;
        [SerializeField] private bool autoStartLocalServer = true;
        [SerializeField] private int localPort = 3001;

        private Process _spawnedProcess;
        private CancellationTokenSource _cts;
        private volatile bool _readyToConnect;
        private bool _connectDispatched;

        public void Configure(ArcaneWsClient client, bool enableAutoStart = true, int port = 3001)
        {
            wsClient = client;
            autoStartLocalServer = enableAutoStart;
            localPort = port;
        }

        private void Awake()
        {
            if (wsClient == null)
                wsClient = GetComponent<ArcaneWsClient>();

            if (autoStartLocalServer && wsClient != null && IsLocalServerUrl(wsClient.ServerUrl))
                wsClient.SetAutoConnect(false);
        }

        private void Start()
        {
            if (wsClient == null) return;

            if (!autoStartLocalServer || !IsLocalServerUrl(wsClient.ServerUrl))
            {
                wsClient.Connect();
                return;
            }

            _cts = new CancellationTokenSource();
            _ = EnsureServerAndConnectAsync(_cts.Token);
        }

        private void Update()
        {
            if (_readyToConnect && !_connectDispatched && wsClient != null)
            {
                _connectDispatched = true;
                wsClient.Connect();
            }
        }

        private void OnDestroy() => ShutdownSpawnedProcess();
        private void OnApplicationQuit() => ShutdownSpawnedProcess();

        private async Task EnsureServerAndConnectAsync(CancellationToken token)
        {
            try
            {
                if (await IsPortOpenAsync(localPort, 250))
                {
                    _readyToConnect = true;
                    return;
                }

                if (!TryStartNodeProcess())
                {
                    _readyToConnect = true;
                    return;
                }

                for (int i = 0; i < 28 && !token.IsCancellationRequested; i++)
                {
                    await Task.Delay(150, token);
                    if (await IsPortOpenAsync(localPort, 200))
                    {
                        _readyToConnect = true;
                        return;
                    }
                }
            }
            catch (OperationCanceledException)
            {
                // Expected on exit
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[LocalServerBootstrap] Wait loop failed: {ex.Message}");
            }

            _readyToConnect = true;
        }

        private bool TryStartNodeProcess()
        {
            string entryScript = FindServerEntryScript();
            if (string.IsNullOrEmpty(entryScript))
            {
                Debug.LogWarning("[LocalServerBootstrap] dist-server/index.mjs not found; falling back to external server.");
                return false;
            }

            string entryDir = Path.GetDirectoryName(entryScript);
            string bundledNode = !string.IsNullOrEmpty(entryDir) ? Path.Combine(entryDir, "node.exe") : null;
            string nodeExecutable = (!string.IsNullOrEmpty(bundledNode) && File.Exists(bundledNode)) ? bundledNode : "node";

            bool isDistServer = !string.IsNullOrEmpty(entryDir) &&
                                string.Equals(Path.GetFileName(entryDir), "dist-server", StringComparison.OrdinalIgnoreCase);
            string workDir = isDistServer
                ? (Path.GetDirectoryName(entryDir) ?? Directory.GetCurrentDirectory())
                : (!string.IsNullOrEmpty(entryDir) ? entryDir : Directory.GetCurrentDirectory());

            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = nodeExecutable,
                    Arguments = $"\"{entryScript}\"",
                    WorkingDirectory = workDir,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true
                };
                psi.EnvironmentVariables["PORT"] = localPort.ToString();

                Process proc = Process.Start(psi);
                if (proc == null) return false;

                proc.OutputDataReceived += (_, _) => { };
                proc.ErrorDataReceived += (_, _) => { };
                proc.BeginOutputReadLine();
                proc.BeginErrorReadLine();
                _spawnedProcess = proc;
                return true;
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[LocalServerBootstrap] Could not launch Node.js: {ex.Message}");
                return false;
            }
        }

        private void ShutdownSpawnedProcess()
        {
            if (_cts != null)
            {
                _cts.Cancel();
                _cts.Dispose();
                _cts = null;
            }

            Process proc = _spawnedProcess;
            _spawnedProcess = null;
            if (proc == null) return;

            try
            {
                if (!proc.HasExited)
                    proc.Kill();
            }
            catch
            {
                // Ignore race on exit
            }
            finally
            {
                proc.Dispose();
            }
        }

        private static string FindServerEntryScript()
        {
            string[] candidates =
            {
                Path.GetFullPath(Path.Combine(Application.dataPath, "..", "..", "dist-server", "index.mjs")),
                Path.GetFullPath(Path.Combine(Application.dataPath, "..", "Server", "index.mjs")),
                Path.GetFullPath(Path.Combine(Application.streamingAssetsPath, "Server", "index.mjs"))
            };

            for (int i = 0; i < candidates.Length; i++)
            {
                if (File.Exists(candidates[i]))
                    return candidates[i];
            }
            return null;
        }

        private static bool IsLocalServerUrl(string url)
        {
            if (string.IsNullOrEmpty(url)) return false;
            return url.IndexOf("localhost", StringComparison.OrdinalIgnoreCase) >= 0 ||
                   url.IndexOf("127.0.0.1", StringComparison.OrdinalIgnoreCase) >= 0;
        }

        private static async Task<bool> IsPortOpenAsync(int port, int timeoutMs)
        {
            try
            {
                using TcpClient client = new TcpClient();
                Task connectTask = client.ConnectAsync("127.0.0.1", port);
                Task completed = await Task.WhenAny(connectTask, Task.Delay(timeoutMs));
                return completed == connectTask && client.Connected;
            }
            catch
            {
                return false;
            }
        }
    }
}
