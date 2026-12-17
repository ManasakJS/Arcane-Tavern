using System;
using System.Collections.Concurrent;
using System.IO;
using System.Net.WebSockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json;
using UnityEngine;

namespace ArcaneTavern.Net
{
    /// <summary>
    /// Thread-safe native .NET ClientWebSocket bridge connecting Unity to Arcane Tavern's Node.js Server.
    /// </summary>
    public class ArcaneWsClient : MonoBehaviour
    {
        [SerializeField] private string serverUrl = "ws://localhost:3001/ws";
        [SerializeField] private bool autoConnectOnStart = true;

        public void SetAutoConnect(bool value) => autoConnectOnStart = value;

        public void SetServerUrl(string url)
        {
            if (!string.IsNullOrWhiteSpace(url))
                serverUrl = url.Trim();
        }

        private readonly JsonSerializerSettings _jsonSettings = new JsonSerializerSettings
        {
            NullValueHandling = NullValueHandling.Ignore,
            DefaultValueHandling = DefaultValueHandling.Include
        };

        private ClientWebSocket _ws;
        private CancellationTokenSource _cts;
        private readonly ConcurrentQueue<string> _incomingQueue = new ConcurrentQueue<string>();
        private readonly ConcurrentQueue<string> _statusQueue = new ConcurrentQueue<string>();
        private readonly ConcurrentQueue<byte[]> _outgoingQueue = new ConcurrentQueue<byte[]>();
        private SemaphoreSlim _sendSignal;
        private float _nextPingTime;
        private bool _isConnected;
        private volatile bool _isConnecting;
        private string _authDisplayName = "Player";
        private string _authPlayerId;
        private string _authIdToken;

        public bool IsConnected => _isConnected && _ws != null && _ws.State == WebSocketState.Open;
        public bool IsConnecting => _isConnecting;
        public string ServerUrl => serverUrl;

        public string HttpBaseUrl
        {
            get
            {
                string url = (serverUrl ?? "ws://localhost:3001/ws").Trim();
                if (url.StartsWith("wss://", StringComparison.OrdinalIgnoreCase))
                    url = "https://" + url.Substring(6);
                else if (url.StartsWith("ws://", StringComparison.OrdinalIgnoreCase))
                    url = "http://" + url.Substring(5);
                if (url.EndsWith("/ws", StringComparison.OrdinalIgnoreCase))
                    url = url.Substring(0, url.Length - 3);
                return url.TrimEnd('/');
            }
        }

        public event Action OnConnected;
        public event Action<string> OnDisconnected;
        public event Action<ServerEnvelopeBase> OnWelcome;
        public event Action<ServerEnvelopeBase> OnLobbyStats;
        public event Action<ServerEnvelopeBase> OnQueueStatus;
        public event Action<ServerEnvelopeBase> OnRoomCreated;
        public event Action<ServerEnvelopeBase> OnMatchStart;
        public event Action<ServerEnvelopeBase> OnStateUpdate;
        public event Action<ServerEnvelopeBase> OnTurnTimerSync;
        public event Action<ServerEnvelopeBase> OnPlayOptionsResult;
        public event Action<ServerEnvelopeBase> OnRematchState;
        public event Action<ServerEnvelopeBase> OnMatchClosed;
        public event Action<ServerEnvelopeBase> OnEmoteReceived;
        public event Action<ServerEnvelopeBase> OnPvpReward;
        public event Action<ServerEnvelopeBase> OnMidasPvpGold;
        public event Action<ServerEnvelopeBase> OnOpponentDisconnected;
        public event Action<ServerEnvelopeBase> OnOpponentReconnected;
        public event Action<ServerEnvelopeBase> OnTutorialStep;
        public event Action<string, string> OnServerError;

        private void Start()
        {
            if (autoConnectOnStart)
                Connect(serverUrl);
        }

        private void Update()
        {
            while (_statusQueue.TryDequeue(out string status))
            {
                if (status == "CONNECTED")
                {
                    _isConnected = true;
                    _nextPingTime = Time.unscaledTime + 15f;
                    OnConnected?.Invoke();
                    SendHello(_authDisplayName, _authPlayerId, _authIdToken);
                }
                else if (status.StartsWith("DISCONNECTED:", StringComparison.Ordinal))
                {
                    _isConnected = false;
                    OnDisconnected?.Invoke(status.Substring("DISCONNECTED:".Length));
                }
            }

            // The server sends state then play options. Join adjacent automatic messages already available
            // this frame; never wait or predict legality, and preserve unrelated packet order.
            ServerEnvelopeBase pendingState = null;
            while (_incomingQueue.TryDequeue(out string json))
            {
                var env = ReadEnvelope(json);
                if (env == null) continue;
                if (pendingState != null)
                {
                    bool paired = TryJoinPlayOptions(pendingState, env);
                    DispatchEnvelope(pendingState);
                    pendingState = null;
                    if (paired) continue;
                }
                if (IsBoardStateEnvelope(env) && env.options == null)
                    pendingState = env;
                else
                    DispatchEnvelope(env);
            }
            if (pendingState != null) DispatchEnvelope(pendingState);

            if (IsConnected && Time.unscaledTime >= _nextPingTime)
            {
                _nextPingTime = Time.unscaledTime + 15f;
                SendRaw(new { type = "PING" });
            }
        }

        public void Disconnect()
        {
            CloseSocketSync();
            while (_statusQueue.TryDequeue(out _)) { }
            while (_incomingQueue.TryDequeue(out _)) { }
        }

        public void Connect(string urlOverride = null)
        {
            if (!string.IsNullOrWhiteSpace(urlOverride))
                serverUrl = urlOverride.Trim();

            Disconnect();
            _isConnecting = true;
            _cts = new CancellationTokenSource();
            _sendSignal = new SemaphoreSlim(0);
            _ws = new ClientWebSocket();
            _ = ConnectAndReceiveLoopAsync(serverUrl, _ws, _sendSignal, _cts.Token);
        }

        private async Task ConnectAndReceiveLoopAsync(string url, ClientWebSocket socket, SemaphoreSlim sendSignal, CancellationToken token)
        {
            try
            {
                using (var timeout = CancellationTokenSource.CreateLinkedTokenSource(token))
                {
                    timeout.CancelAfter(TimeSpan.FromSeconds(10));
                    await socket.ConnectAsync(new Uri(url), timeout.Token);
                }
                if (token.IsCancellationRequested) return;
                _isConnecting = false;
                _statusQueue.Enqueue("CONNECTED");
                _ = SendLoopAsync(socket, sendSignal, token);

                byte[] buffer = new byte[16384];
                using MemoryStream ms = new MemoryStream();

                while (!token.IsCancellationRequested && socket.State == WebSocketState.Open)
                {
                    ms.SetLength(0);
                    WebSocketReceiveResult result;
                    do
                    {
                        result = await socket.ReceiveAsync(new ArraySegment<byte>(buffer), token);
                        if (token.IsCancellationRequested) return;
                        if (result.MessageType == WebSocketMessageType.Close)
                        {
                            _statusQueue.Enqueue("DISCONNECTED:Server closed connection");
                            return;
                        }
                        if (result.Count > 0)
                            ms.Write(buffer, 0, result.Count);
                    }
                    while (!result.EndOfMessage);

                    string text = Encoding.UTF8.GetString(ms.GetBuffer(), 0, (int)ms.Length);
                    if (!string.IsNullOrEmpty(text))
                        _incomingQueue.Enqueue(text);
                }
            }
            catch (OperationCanceledException)
            {
                if (token.IsCancellationRequested) return;
                _isConnecting = false;
                _statusQueue.Enqueue("DISCONNECTED:หมดเวลาเชื่อมต่อ");
            }
            catch (Exception ex)
            {
                if (token.IsCancellationRequested) return;
                _isConnecting = false;
                _statusQueue.Enqueue($"DISCONNECTED:{ex.Message}");
            }
        }

        private async Task SendLoopAsync(ClientWebSocket socket, SemaphoreSlim sendSignal, CancellationToken token)
        {
            try
            {
                while (!token.IsCancellationRequested && socket != null && socket.State == WebSocketState.Open)
                {
                    await sendSignal.WaitAsync(token);
                    while (!token.IsCancellationRequested && socket.State == WebSocketState.Open && _outgoingQueue.TryDequeue(out byte[] bytes))
                    {
                        await socket.SendAsync(new ArraySegment<byte>(bytes), WebSocketMessageType.Text, true, token);
                    }
                }
            }
            catch (OperationCanceledException)
            {
                // Expected on shutdown
            }
            catch (Exception ex)
            {
                if (!token.IsCancellationRequested)
                    _statusQueue.Enqueue($"DISCONNECTED:Send error: {ex.Message}");
            }
        }

        private static bool IsBoardStateEnvelope(ServerEnvelopeBase env) =>
            env?.state != null && (env.type == "STATE_UPDATE" || env.type == "MATCH_START");

        public static bool TryJoinPlayOptions(ServerEnvelopeBase boardState, ServerEnvelopeBase options)
        {
            if (!IsBoardStateEnvelope(boardState) || boardState.options != null || options?.options == null ||
                options.type != "PLAY_OPTIONS_RESULT" ||
                (!string.IsNullOrEmpty(options.matchId) && options.matchId != boardState.matchId))
                return false;

            string request = options.requestId;
            if (request != "auto" && !(boardState.type == "MATCH_START" && request == "reconnect") &&
                !(boardState.type == "STATE_UPDATE" && request == "tutorial"))
                return false;

            boardState.options = options.options;
            return true;
        }

        private static ServerEnvelopeBase ReadEnvelope(string json)
        {
            ServerEnvelopeBase env;
            try
            {
                env = JsonConvert.DeserializeObject<ServerEnvelopeBase>(json);
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[ArcaneWsClient] JSON parse error: {ex.Message}");
                return null;
            }

            return env == null || string.IsNullOrEmpty(env.type) ? null : env;
        }

        private void DispatchEnvelope(ServerEnvelopeBase env)
        {
            switch (env.type)
            {
                case "WELCOME": OnWelcome?.Invoke(env); break;
                case "LOBBY_STATS": OnLobbyStats?.Invoke(env); break;
                case "QUEUE_STATUS": OnQueueStatus?.Invoke(env); break;
                case "ROOM_CREATED": OnRoomCreated?.Invoke(env); break;
                case "MATCH_START": OnMatchStart?.Invoke(env); break;
                case "STATE_UPDATE": OnStateUpdate?.Invoke(env); break;
                case "TURN_TIMER_SYNC": OnTurnTimerSync?.Invoke(env); break;
                case "PLAY_OPTIONS_RESULT": OnPlayOptionsResult?.Invoke(env); break;
                case "REMATCH_STATE": OnRematchState?.Invoke(env); break;
                case "MATCH_CLOSED": OnMatchClosed?.Invoke(env); break;
                case "EMOTE_RECEIVED": OnEmoteReceived?.Invoke(env); break;
                case "PVP_REWARD": OnPvpReward?.Invoke(env); break;
                case "MIDAS_PVP_GOLD": OnMidasPvpGold?.Invoke(env); break;
                case "OPPONENT_DISCONNECTED": OnOpponentDisconnected?.Invoke(env); break;
                case "OPPONENT_RECONNECTED": OnOpponentReconnected?.Invoke(env); break;
                case "TUTORIAL_STEP": OnTutorialStep?.Invoke(env); break;
                case "ERROR": OnServerError?.Invoke(env.code ?? "ERROR", env.message ?? "Server error"); break;
                case "PONG": break;
            }
        }

        public void SetAuthSession(string displayName, string playerId, string idToken)
        {
            _authDisplayName = string.IsNullOrWhiteSpace(displayName) ? "Player" : displayName.Trim();
            _authPlayerId = string.IsNullOrWhiteSpace(playerId) ? null : playerId.Trim();
            _authIdToken = string.IsNullOrWhiteSpace(idToken) ? null : idToken.Trim();
            if (IsConnected)
                SendHello(_authDisplayName, _authPlayerId, _authIdToken);
        }

        public void SendHello(string displayName, string playerId = null, string idToken = null)
        {
            SendRaw(new
            {
                type = "HELLO",
                displayName = string.IsNullOrWhiteSpace(displayName) ? "Player" : displayName,
                playerId,
                idToken
            });
        }

        public void SendBotMatchStart(string displayName, string deckId, string aiDeckId, string aiDifficulty, bool turnTimerEnabled = true) =>
            SendBotMatchStart(displayName, new OnlineDeckSubmissionDto { deckId = deckId }, aiDeckId, aiDifficulty, turnTimerEnabled);

        public void SendBotMatchStart(string displayName, OnlineDeckSubmissionDto deck, string aiDeckId, string aiDifficulty, bool turnTimerEnabled = true)
        {
            SendRaw(new
            {
                type = "BOT_MATCH_START",
                displayName,
                deck = BuildDeckPayload(deck),
                aiDeckId,
                aiDifficulty,
                turnTimerEnabled
            });
        }

        public void SendQueueJoin(string displayName, string deckId) =>
            SendQueueJoin(displayName, new OnlineDeckSubmissionDto { deckId = deckId });

        public void SendQueueJoin(string displayName, OnlineDeckSubmissionDto deck)
        {
            SendRaw(new { type = "QUEUE_JOIN", displayName, deck = BuildDeckPayload(deck) });
        }

        public void SendQueueLeave() => SendRaw(new { type = "QUEUE_LEAVE" });

        public void SendRoomCreate(string displayName, string deckId) =>
            SendRoomCreate(displayName, new OnlineDeckSubmissionDto { deckId = deckId });

        public void SendRoomCreate(string displayName, OnlineDeckSubmissionDto deck)
        {
            SendRaw(new { type = "ROOM_CREATE", displayName, deck = BuildDeckPayload(deck) });
        }

        public void SendRoomJoin(string roomCode, string displayName, string deckId) =>
            SendRoomJoin(roomCode, displayName, new OnlineDeckSubmissionDto { deckId = deckId });

        public void SendRoomJoin(string roomCode, string displayName, OnlineDeckSubmissionDto deck)
        {
            SendRaw(new { type = "ROOM_JOIN", roomCode, displayName, deck = BuildDeckPayload(deck) });
        }

        private static object BuildDeckPayload(OnlineDeckSubmissionDto deck)
        {
            if (deck == null || string.IsNullOrEmpty(deck.deckId))
                return new { deckId = "white_deck" };
            if (deck.cardIds != null && deck.cardIds.Count > 0)
            {
                return new
                {
                    deckId = deck.deckId,
                    deckName = deck.deckName,
                    cardIds = deck.cardIds,
                    colors = deck.colors
                };
            }
            return new { deckId = deck.deckId };
        }

        public void SendAction(object actionPayload)
        {
            SendRaw(new { type = "ACTION", action = actionPayload });
        }

        public void SendQueryPlayOptions(string requestId = "manual")
        {
            SendRaw(new { type = "QUERY_PLAY_OPTIONS", requestId });
        }

        public void SendRematchRequest() => SendRaw(new { type = "REMATCH_REQUEST" });
        public void SendLeaveMatch() => SendRaw(new { type = "LEAVE_MATCH" });
        public void SendEmote(string text) => SendRaw(new { type = "EMOTE", text });
        public void SendReconnect(string sessionToken) => SendRaw(new { type = "RECONNECT", sessionToken });
        public void SendPveMatchStart(string displayName, string npcId, OnlineDeckSubmissionDto deck) =>
            SendRaw(new { type = "PVE_MATCH_START", displayName, npcId, deck = BuildDeckPayload(deck) });
        public void SendCardPracticeStart(string displayName, string cardId) =>
            SendRaw(new { type = "CARD_PRACTICE_START", displayName, cardId });
        public void SendTutorialStart(string displayName) =>
            SendRaw(new { type = "TUTORIAL_START", displayName });
        public void SendTutorialAdvance(string lessonId) =>
            SendRaw(new { type = "TUTORIAL_ADVANCE", lessonId });

        private void SendRaw(object payload)
        {
            if (!IsConnected || _cts == null || _sendSignal == null) return;
            string json = JsonConvert.SerializeObject(payload, _jsonSettings);
            byte[] bytes = Encoding.UTF8.GetBytes(json);
            _outgoingQueue.Enqueue(bytes);
            try { _sendSignal.Release(); } catch { }
        }

        private void CloseSocketSync()
        {
            _isConnected = false;
            _isConnecting = false;
            while (_outgoingQueue.TryDequeue(out _)) { }
            try { _cts?.Cancel(); } catch { }
            try { _ws?.Abort(); } catch { }
            try { _ws?.Dispose(); } catch { }
            try { _cts?.Dispose(); } catch { }
            try { _sendSignal?.Dispose(); } catch { }
            _ws = null;
            _cts = null;
            _sendSignal = null;
        }

        private void OnDestroy() => CloseSocketSync();
        private void OnApplicationQuit() => CloseSocketSync();
    }
}
