import {
  HIDDEN_CARD_ID,
  type ClientMessage,
  type OnlineDeckSubmission,
  type ServerMessage,
} from '../../server/protocol';

export { HIDDEN_CARD_ID };
export type { ClientMessage, OnlineDeckSubmission, ServerMessage };

export type ConnectionStatus =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING';

import { rankedPvpEnabled, spark } from './rankedConfig';
export { rankedPvpEnabled } from './rankedConfig';
const rankedOrigin = 'https://arcane-tavern-pvp-production.up.railway.app';
const rankedSocketUrl = 'wss://arcane-tavern-pvp-production.up.railway.app/ws';
type Transport = 'peer' | 'ranked' | 'standard';

export async function isRankedServerReady(): Promise<boolean> {
  if (!rankedPvpEnabled) return false;
  try {
    const r = await fetch(rankedOrigin + '/api/health', {
      cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return false;
    const status = await r.json();
    return status.authEnabled === true && status.rankedReady === true;
  } catch { return false; }
}

export const WS_SESSION_STORAGE_KEY = 'arcane_tavern_ws_session';
export const WS_DISPLAY_NAME_STORAGE_KEY = 'arcane_tavern_display_name';

const PING_INTERVAL_MS = 20_000;
const RANKED_PING_INTERVAL_MS = 5_000;
const RANKED_PING_STALE_MS = 10_000;
const BASE_RECONNECT_DELAY_MS = 1000;
const MAX_RECONNECT_DELAY_MS = 16_000;
const MAX_RECONNECT_ATTEMPTS = 10;

function getSessionStorageSafe(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage ?? null;
  } catch {
    return null;
  }
}

export function getSavedSessionToken(): string | null {
  const storage = getSessionStorageSafe();
  if (!storage) return null;
  try {
    const val = storage.getItem(WS_SESSION_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function saveSessionToken(token: string | null): void {
  const storage = getSessionStorageSafe();
  if (!storage) return;
  try {
    if (token && token.trim()) {
      storage.setItem(WS_SESSION_STORAGE_KEY, token.trim());
    } else {
      storage.removeItem(WS_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota/security errors
  }
}

export function getSavedDisplayName(): string | null {
  const storage = getSessionStorageSafe();
  if (!storage) return null;
  try {
    const val = storage.getItem(WS_DISPLAY_NAME_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function saveDisplayName(name: string): void {
  const storage = getSessionStorageSafe();
  if (!storage) return;
  try {
    const trimmed = name.trim();
    if (trimmed) {
      storage.setItem(WS_DISPLAY_NAME_STORAGE_KEY, trimmed);
    } else {
      storage.removeItem(WS_DISPLAY_NAME_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota/security errors
  }
}

export function resolveWsUrl(): string {
  const metaEnv = (
    import.meta as unknown as { env?: Record<string, string | undefined> }
  ).env;
  const envUrl = metaEnv?.VITE_WS_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim();
  }
  if (typeof window !== 'undefined' && window.location) {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    return `${protocol}://${window.location.host}/ws`;
  }
  return 'ws://localhost:3001/ws';
}

function getWsOpenReadyState(): number {
  return typeof WebSocket !== 'undefined' && typeof WebSocket.OPEN === 'number'
    ? WebSocket.OPEN
    : 1;
}

export type ServerMessageListener = (msg: ServerMessage) => void;
export type StatusChangeListener = (status: ConnectionStatus) => void;

const isLobbyEntry = (msg: ClientMessage) =>
  msg.type === 'QUEUE_JOIN' || msg.type === 'ROOM_CREATE' || msg.type === 'ROOM_JOIN';

// Load the peer host only in the static build. Preserve the existing socket queue while loading.
function sparkSocket(): WebSocket {
  const socket = {readyState: 0, close() { Object.assign(socket,{readyState:3}); }} as WebSocket;
  void import('./sparkPeer').then(({attachPeer}) => {
    if (socket.readyState === 0) attachPeer(socket);
  }).catch(() => socket.onclose?.(new CloseEvent('close')));
  return socket;
}

export class OnlineClient {
  private ws: WebSocket | null = null;
  private transport: Transport = spark ? 'peer' : 'standard';
  private rankedSessionToken: string | null = null;
  private status: ConnectionStatus = 'DISCONNECTED';
  private displayName = getSavedDisplayName() ?? 'Guest';
  private clientId: string | null = null;
  private manualDisconnect = false;
  private reconnectAttempts = 0;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingMessages: ClientMessage[] = [];
  private waitingForAuthHello = false;
  private idTokenProvider: (() => Promise<string | null>) | null = null;
  private pingSentAt: number | null = null;
  private pingMs: number | null = null;
  private readonly pingListeners = new Set<() => void>();
  private readonly messageListeners = new Set<ServerMessageListener>();
  private readonly statusListeners = new Set<StatusChangeListener>();

  setIdTokenProvider(provider: (() => Promise<string | null>) | null): void {
    this.idTokenProvider = provider;
  }

  isRankedConnection(): boolean { return this.transport === 'ranked'; }

  getPingMs = (): number | null => this.pingMs;

  subscribePing = (listener: () => void): (() => void) => {
    const first = this.pingListeners.size === 0;
    this.pingListeners.add(listener);
    if (first && this.isRankedConnection() && this.status === 'CONNECTED') {
      this.startPingLoop();
      this.sendRankedPing();
    }
    return () => {
      this.pingListeners.delete(listener);
      if (!this.pingListeners.size && this.isRankedConnection() && this.status === 'CONNECTED') {
        this.setPingMs(null);
        this.startPingLoop();
      }
    };
  };

  private authProvider() {
    return this.transport === 'peer' ? null : this.idTokenProvider;
  }

  async refreshAuthHello(): Promise<void> {
    if (this.transport !== 'standard') return;
    const socket = this.ws;
    const openState = getWsOpenReadyState();
    if (!this.ws || this.ws.readyState !== openState) return;
    const idToken = this.idTokenProvider
      ? await this.idTokenProvider().catch(() => null)
      : null;
    if (socket && this.ws === socket && socket.readyState === openState) {
      this.send({
        type: 'HELLO',
        displayName: this.displayName,
        ...(idToken ? { idToken } : {}),
      });
    }
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  getClientId(): string | null {
    return this.clientId;
  }

  getDisplayName(): string {
    return this.displayName;
  }

  setDisplayName(name: string): void {
    const cleaned = name.trim() || 'Guest';
    this.displayName = cleaned;
    saveDisplayName(cleaned);
  }

  connect(displayName?: string, transport: Transport = this.transport): void {
    if (transport === 'ranked' && !rankedPvpEnabled) return;
    if (transport !== this.transport) {
      this.disconnect();
      this.transport = transport;
    }
    if (typeof displayName === 'string' && displayName.trim()) {
      this.setDisplayName(displayName);
    }

    this.manualDisconnect = false;
    this.clearReconnectTimer();

    if (this.ws) {
      const openState = getWsOpenReadyState();
      if (
        this.ws.readyState === openState ||
        this.ws.readyState === 0 /* CONNECTING */
      ) {
        return;
      }
      this.cleanupSocket(this.ws);
      this.ws = null;
    }

    this.openSocket(false);
  }

  disconnect(): void {
    this.manualDisconnect = true;
    this.reconnectAttempts = 0;
    this.pendingMessages = [];
    this.rankedSessionToken = null;
    this.waitingForAuthHello = false;
    this.clearTimers();

    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      this.cleanupSocket(socket);
      try {
        socket.close(1000, 'Client disconnected');
      } catch {
        // Ignore close errors on already-closed sockets
      }
    }

    this.setStatus('DISCONNECTED');
  }

  send(msg: ClientMessage): boolean {
    const openState = getWsOpenReadyState();
    if (this.transport === 'peer' && msg.type === 'HELLO') msg = { type: 'HELLO', displayName: msg.displayName };
    if (msg.type === 'LEAVE_MATCH') this.rankedSessionToken = null;
    if (msg.type === 'QUEUE_LEAVE' || msg.type === 'LEAVE_MATCH') {
      this.pendingMessages = this.pendingMessages.filter(pending=>!isLobbyEntry(pending));
    }
    if (this.ws && this.waitingForAuthHello && isLobbyEntry(msg)) {
      this.pendingMessages = this.pendingMessages.filter(pending=>!isLobbyEntry(pending));
      this.pendingMessages.push(msg);
      return true;
    }
    if (this.ws && this.ws.readyState === openState) {
      try {
        this.ws.send(JSON.stringify(msg));
        return true;
      } catch {
        return false;
      }
    }

    if (this.ws && this.ws.readyState === 0 /* CONNECTING */) {
      this.pendingMessages.push(msg);
      return true;
    }

    return false;
  }

  subscribe(listener: ServerMessageListener): () => void {
    this.messageListeners.add(listener);
    return () => {
      this.messageListeners.delete(listener);
    };
  }

  onStatusChange(listener: StatusChangeListener): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  /**
   * Test/diagnostic helper to inject a parsed ServerMessage into subscribers.
   */
  emitForTest(msg: ServerMessage): void {
    this.handleIncomingMessage(msg);
  }

  private openSocket(isReconnect: boolean): void {
    if (typeof WebSocket === 'undefined') {
      this.setStatus('DISCONNECTED');
      return;
    }

    this.setStatus(isReconnect ? 'RECONNECTING' : 'CONNECTING');

    let socket: WebSocket;
    try {
      socket = this.transport === 'peer' ? sparkSocket() : new WebSocket(this.transport === 'ranked' ? rankedSocketUrl : resolveWsUrl());
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;
    const provider = this.authProvider();
    this.waitingForAuthHello = Boolean(provider);

    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.reconnectAttempts = 0;
      this.setStatus('CONNECTED');
      this.startPingLoop();

      const finishHandshake = (idToken: string | null) => {
        if (this.ws !== socket) return;
        this.waitingForAuthHello = false;
        if (this.transport === 'ranked' && !idToken) {
          this.disconnect();
          this.handleIncomingMessage({type: 'ERROR', code: 'AUTH_REQUIRED', message: 'กรุณาเข้าสู่ระบบเพื่อเล่น PvP รับทอง'});
          return;
        }
        this.send({
          type: 'HELLO',
          displayName: this.displayName,
          ...(idToken ? { idToken } : {}),
        });

        const savedToken = this.transport === 'ranked' ? this.rankedSessionToken : this.transport === 'standard' ? getSavedSessionToken() : null;
        if (savedToken) {
          this.send({ type: 'RECONNECT', sessionToken: savedToken });
        }

        if (this.pendingMessages.length > 0) {
          const queued = this.pendingMessages.splice(0);
          for (const pending of queued) {
            this.send(pending);
          }
        }
      };

      if (provider) {
        void provider()
          .catch(() => null)
          .then((idToken) => finishHandshake(idToken));
      } else {
        finishHandshake(null);
      }
    };

    socket.onmessage = (event: MessageEvent) => {
      if (this.ws !== socket) return;
      if (typeof event.data !== 'string') return;
      let parsed: ServerMessage;
      try {
        parsed = JSON.parse(event.data) as ServerMessage;
      } catch {
        return;
      }
      if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string') {
        return;
      }
      if (this.transport === 'ranked' && parsed.type === 'MATCH_START') this.rankedSessionToken = parsed.sessionToken;
      if (this.transport === 'ranked' && (parsed.type === 'MATCH_CLOSED' || (parsed.type === 'ERROR' && parsed.code === 'INVALID_SESSION'))) this.rankedSessionToken = null;
      this.handleIncomingMessage(parsed);
    };

    socket.onerror = () => {
      // Close event handles reconnect scheduling cleanly.
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.cleanupSocket(socket);
      this.ws = null;
      this.clearPingTimer();
      this.resetPing();

      if (this.manualDisconnect) {
        this.setStatus('DISCONNECTED');
        return;
      }

      this.scheduleReconnect();
    };
  }

  private handleIncomingMessage(msg: ServerMessage): void {
    if (msg.type === 'WELCOME') {
      this.clientId = msg.clientId;
    }
    if (msg.type === 'PONG' && this.pingSentAt !== null) {
      const elapsed = performance.now() - this.pingSentAt;
      this.pingSentAt = null;
      if (this.pingListeners.size) {
        this.setPingMs(elapsed < RANKED_PING_STALE_MS ? Math.round(elapsed) : null);
      }
    }
    for (const listener of this.messageListeners) {
      listener(msg);
    }
  }

  private startPingLoop(): void {
    this.clearPingTimer();
    const ranked = this.isRankedConnection();
    const interval = ranked && this.pingListeners.size ? RANKED_PING_INTERVAL_MS : PING_INTERVAL_MS;
    this.pingTimer = setInterval(() => {
      if (ranked) this.sendRankedPing();
      else this.send({ type: 'PING' });
    }, interval);
  }

  private sendRankedPing(): void {
    if (this.waitingForAuthHello || this.status !== 'CONNECTED') return;
    const now = performance.now();
    // PONG has no request ID; never overlap probes on the same socket.
    if (this.pingSentAt !== null) {
      if (now - this.pingSentAt >= RANKED_PING_STALE_MS) this.setPingMs(null);
      return;
    }
    this.pingSentAt = now;
    if (!this.send({ type: 'PING' })) {
      this.pingSentAt = null;
      this.setPingMs(null);
    }
  }

  private setPingMs(value: number | null): void {
    if (value === this.pingMs) return;
    this.pingMs = value;
    for (const listener of this.pingListeners) listener();
  }

  private resetPing(): void {
    this.pingSentAt = null;
    this.setPingMs(null);
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    if (this.manualDisconnect) {
      this.setStatus('DISCONNECTED');
      return;
    }

    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.setStatus('DISCONNECTED');
      return;
    }

    this.setStatus('RECONNECTING');
    const exp = Math.min(4, this.reconnectAttempts);
    const delayMs = Math.min(
      MAX_RECONNECT_DELAY_MS,
      BASE_RECONNECT_DELAY_MS * 2 ** exp
    );
    this.reconnectAttempts += 1;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.manualDisconnect) return;
      this.openSocket(true);
    }, delayMs);
  }

  private cleanupSocket(socket: WebSocket): void {
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
  }

  private clearPingTimer(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearPingTimer();
    this.clearReconnectTimer();
    this.resetPing();
  }

  private setStatus(next: ConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    for (const listener of this.statusListeners) {
      listener(next);
    }
  }
}

export const onlineClient = new OnlineClient();
