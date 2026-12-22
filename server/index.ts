import { trade, validOrder } from './packs';
import { PveSessions } from './pveSessions';
import type { OnlineDeckSubmission } from './protocol';
import type { PveMove } from '../src/engine/pveActions';
import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { validateCustomDeckPayload } from './deckValidator';
import {
  initFirebaseAdminFromEnv,
  logServerAudit,
  type AuthVerifier,
  type VerifiedAuthUser,
} from './firebaseAdmin';
import {
  FirestoreDeckRepository,
  FirestorePlayerRepository,
} from './repositories/firestoreRepository';
import {
  InMemoryDeckRepository,
  InMemoryPlayerRepository,
} from './repositories/inMemoryRepository';
import {
  DeckLimitError,
  MAX_CUSTOM_DECKS_PER_USER,
  type IDeckRepository,
  type StoredCustomDeck,
} from './repositories/types';
import { RoomManager, type RoomManagerConfig } from './roomManager';

const MAX_WS_PAYLOAD_BYTES = 32 * 1024;
const HEARTBEAT_INTERVAL_MS = 30_000;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.webm': 'audio/webm',
  '.opus': 'audio/opus',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export interface AppServerOptions {
  distDir?: string;
  heartbeatIntervalMs?: number;
  roomManagerConfig?: RoomManagerConfig;
  deckRepo?: IDeckRepository;
  authVerifier?: AuthVerifier;
  rankedOnly?: boolean;
  rankedOrigin?: string;
}

export interface AppServerHandle {
  server: Server;
  wss: WebSocketServer;
  roomManager: RoomManager;
  deckRepo: IDeckRepository;
  close: () => Promise<void>;
}

interface HeartbeatWebSocket extends WebSocket {
  isAlive?: boolean;
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.ogg',
  '.wav',
  '.m4a',
  '.webm',
  '.opus',
  '.aac',
  '.flac',
]);

type ParsedByteRange =
  | { kind: 'none' }
  | { kind: 'invalid' }
  | { kind: 'range'; start: number; end: number };

function resolveCacheControl(resolvedDist: string, targetFile: string, ext: string): string {
  if (ext === '.html') return 'no-cache';
  const relativeFromDist = path.relative(resolvedDist, targetFile);
  const topSegment = relativeFromDist.split(path.sep)[0];
  if (AUDIO_EXTENSIONS.has(ext) || topSegment === 'audio') {
    return 'no-cache';
  }
  if (topSegment === 'assets') {
    return 'public, max-age=31536000, immutable';
  }
  if (topSegment === 'models') {
    return 'public, max-age=86400';
  }
  return 'public, max-age=3600';
}

function parseByteRange(rangeHeader: string | undefined, totalSize: number): ParsedByteRange {
  if (!rangeHeader) return { kind: 'none' };
  const trimmed = rangeHeader.trim();
  if (!trimmed.startsWith('bytes=')) return { kind: 'none' };
  if (trimmed.includes(',')) return { kind: 'none' };

  const match = /^bytes=(\d*)-(\d*)$/.exec(trimmed);
  if (!match) return { kind: 'invalid' };

  const [, startStr, endStr] = match;
  if (startStr === '' && endStr === '') return { kind: 'invalid' };
  if (totalSize === 0) return { kind: 'invalid' };

  if (startStr === '') {
    const suffix = Number(endStr);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return { kind: 'invalid' };
    return {
      kind: 'range',
      start: Math.max(0, totalSize - suffix),
      end: totalSize - 1,
    };
  }

  const start = Number(startStr);
  if (!Number.isSafeInteger(start) || start >= totalSize) return { kind: 'invalid' };

  if (endStr === '') {
    return { kind: 'range', start, end: totalSize - 1 };
  }

  const parsedEnd = Number(endStr);
  if (!Number.isSafeInteger(parsedEnd)) return { kind: 'invalid' };
  const clampedEnd = Math.min(parsedEnd, totalSize - 1);
  if (start > clampedEnd) return { kind: 'invalid' };

  return { kind: 'range', start, end: clampedEnd };
}

async function serveStaticFile(
  distDir: string,
  pathname: string,
  reqMethod: string,
  res: ServerResponse,
  rangeHeader?: string,
): Promise<void> {
  if (reqMethod !== 'GET' && reqMethod !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (decodedPath.includes('\0')) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  const resolvedDist = path.resolve(distDir);
  const relativePath = decodedPath.replace(/^\/+/, '') || 'index.html';
  const candidate = path.resolve(resolvedDist, relativePath);

  if (candidate !== resolvedDist && !candidate.startsWith(resolvedDist + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let targetFile = candidate;
  let existsAsFile = false;

  try {
    const stat = await fs.stat(targetFile);
    existsAsFile = stat.isFile();
  } catch {
    existsAsFile = false;
  }

  if (!existsAsFile) {
    const fallbackIndex = path.join(resolvedDist, 'index.html');
    try {
      const indexStat = await fs.stat(fallbackIndex);
      if (!indexStat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      targetFile = fallbackIndex;
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
  }

  const ext = path.extname(targetFile).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
  const cacheControl = resolveCacheControl(resolvedDist, targetFile, ext);

  const content = await fs.readFile(targetFile);
  const totalSize = content.byteLength;
  const parsedRange = parseByteRange(rangeHeader, totalSize);

  if (parsedRange.kind === 'invalid') {
    res.writeHead(416, {
      'Content-Range': `bytes */${totalSize}`,
      'Accept-Ranges': 'bytes',
    });
    res.end();
    return;
  }

  if (parsedRange.kind === 'range') {
    const { start, end } = parsedRange;
    const chunk = content.subarray(start, end + 1);
    res.writeHead(206, {
      'Content-Type': contentType,
      'Content-Range': `bytes ${start}-${end}/${totalSize}`,
      'Content-Length': chunk.byteLength,
      'Accept-Ranges': 'bytes',
      'Cache-Control': cacheControl,
    });
    if (reqMethod === 'HEAD') {
      res.end();
    } else {
      res.end(chunk);
    }
    return;
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': totalSize,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheControl,
  });
  if (reqMethod === 'HEAD') {
    res.end();
  } else {
    res.end(content);
  }
}

class HttpJsonError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

async function readJsonBody(req: IncomingMessage, maxBytes = 65_536): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : (chunk as Buffer);
    totalBytes += buf.byteLength;
    if (totalBytes > maxBytes) {
      throw new HttpJsonError(413, 'Request body too large');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    throw new HttpJsonError(400, 'Request body is required');
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new HttpJsonError(400, 'Invalid JSON body');
  }
}

function extractBearerToken(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1]!.trim() : null;
}

async function authenticateRequest(
  req: IncomingMessage,
  res: ServerResponse,
  authVerifier: AuthVerifier | undefined,
): Promise<VerifiedAuthUser | null> {
  if (!authVerifier) {
    sendJson(res, 503, { ok: false, error: 'Authentication service is not configured' });
    return null;
  }
  const token = extractBearerToken(req);
  if (!token) {
    sendJson(res, 401, { ok: false, error: 'Authentication required' });
    return null;
  }
  const verified = await authVerifier.verifyIdToken(token);
  if (!verified) {
    sendJson(res, 401, { ok: false, error: 'Invalid or expired authentication token' });
    return null;
  }
  return verified;
}

function sanitizeProfileDisplayName(name: unknown): string {
  if (typeof name !== 'string') return '';
  return name.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 24);
}

export function createAppServer(options: AppServerOptions = {}): AppServerHandle {
  const defaultDist = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    'dist',
  );
  const distDir = options.distDir ?? defaultDist;
  const heartbeatMs = options.heartbeatIntervalMs ?? HEARTBEAT_INTERVAL_MS;

  const shouldCheckEnvFirebase =
    options.authVerifier === undefined &&
    options.deckRepo === undefined &&
    options.roomManagerConfig?.authVerifier === undefined &&
    options.roomManagerConfig?.playerRepo === undefined;
  const firebaseRuntime = shouldCheckEnvFirebase
    ? initFirebaseAdminFromEnv()
    : ({ enabled: false } as const);

  const authVerifier =
    options.authVerifier ??
    options.roomManagerConfig?.authVerifier ??
    (firebaseRuntime.enabled ? firebaseRuntime.authVerifier : undefined);

  const playerRepo =
    options.roomManagerConfig?.playerRepo ??
    (firebaseRuntime.enabled
      ? new FirestorePlayerRepository(firebaseRuntime.db)
      : new InMemoryPlayerRepository());

  const deckRepo =
    options.deckRepo ??
    (firebaseRuntime.enabled
      ? new FirestoreDeckRepository(firebaseRuntime.db)
      : new InMemoryDeckRepository());

  const rankedOnly = options.rankedOnly ?? process.env.ARCANE_RANKED_ONLY === '1';
  const rankedOrigins = new Set(options.rankedOrigin ? [options.rankedOrigin] : [
    'https://surasitpinyo.github.io',
    'https://manasakjs.github.io',
  ]);
  // Injected repositories are only for isolated tests; do not trust Admin initialization alone.
  let rankedReady = rankedOnly && Boolean(options.rankedOnly && options.roomManagerConfig?.playerRepo && authVerifier);
  if (rankedOnly && firebaseRuntime.enabled && firebaseRuntime.verifyRankedStore) {
    void firebaseRuntime.verifyRankedStore().then(ready => {
      rankedReady = ready;
      if (!ready) console.warn('[ranked] Firestore permission verification failed; matchmaking remains disabled');
    });
  }

  const roomManager = new RoomManager({
    ...options.roomManagerConfig,
    rankedOnly,
    playerRepo,
    ...(authVerifier ? { authVerifier } : {}),
  });

  const pve = new PveSessions(playerRepo);
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      const method = req.method ?? 'GET';
      const parsedUrl = new URL(req.url ?? '/', 'http://localhost');
      const pathname = parsedUrl.pathname;

      if (pathname === '/api/health' && method === 'GET') {
        if (rankedOnly && req.headers.origin && rankedOrigins.has(req.headers.origin)) {
          res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
          res.setHeader('Vary', 'Origin');
        }
        const lobby = roomManager.getLobbyStats();
        sendJson(res, 200, {
          ok: true,
          authEnabled: Boolean(authVerifier),
          ...(rankedOnly ? { rankedReady } : {}),
          onlineCount: lobby.onlineCount,
          activeMatches: lobby.activeMatches,
          queueCount: lobby.queueCount,
        });
        return;
      }

      // The ranked deployment exposes only the authenticated own-profile read
      // in addition to health and WebSocket. No deck, campaign, or pack writes.
      const rankedProfileRead = rankedOnly && pathname === '/api/me' && (method === 'GET' || method === 'OPTIONS');
      if (rankedProfileRead) {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Vary', 'Origin');
        const origin = req.headers.origin;
        if (origin && !rankedOrigins.has(origin)) {
          sendJson(res, 403, { ok: false, error: 'Origin not allowed' });
          return;
        }
        if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
        if (method === 'OPTIONS') {
          if (!origin) { sendJson(res, 403, { ok: false, error: 'Origin required' }); return; }
          res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Authorization');
          res.writeHead(204);
          res.end();
          return;
        }
        if (!rankedReady) { sendJson(res, 503, { ok: false, error: 'Ranked account unavailable' }); return; }
      }
      if (rankedOnly && !rankedProfileRead) { sendJson(res, 404, { error: 'Not found' }); return; }

      if (pathname === '/api/auth/client-config' && method === 'GET') {
        const apiKey = (process.env.VITE_FIREBASE_API_KEY || process.env.ARCANE_FIREBASE_API_KEY || '').trim();
        const authDomain = (process.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim();
        const projectId = (process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
        res.setHeader('Cache-Control', 'public, max-age=300');
        sendJson(res, 200, {
          ok: true,
          firebaseConfigured: Boolean(apiKey),
          ...(apiKey ? { apiKey } : {}),
          ...(authDomain ? { authDomain } : {}),
          ...(projectId ? { projectId } : {}),
        });
        return;
      }

      if (pathname === '/api/stats' && method === 'GET') {
        const stats = await roomManager.getMatchRepository().getStats();
        const lobby = roomManager.getLobbyStats();
        sendJson(res, 200, {
          ok: true,
          ...stats,
          ...lobby,
        });
        return;
      }

      if (pathname === '/api/packs' && (method === 'GET' || method === 'POST')) {
        const user = await authenticateRequest(req,res,authVerifier);
        if (!user) return;
        if (!firebaseRuntime.enabled) return sendJson(res,503,{ok:false,code:'NO_FIREBASE'});
        const order = method === 'POST' ? await readJsonBody(req,1024) : undefined;
        if (method === 'POST' && !validOrder(order)) return sendJson(res,400,{ok:false,code:'INVALID_PACK'});
        res.setHeader('Cache-Control','no-store');
        const result = await trade(firebaseRuntime.db,user.uid,validOrder(order) ? order : undefined);
        if (!result) return sendJson(res,409,{ok:false,code:'NO_PROFILE'});
        return sendJson(res,200,{ok:true,...result});
      }

      if (method === 'POST' && ['/api/pve/start','/api/pve/finish','/api/pve/ending'].includes(pathname)) {
        const verified = await authenticateRequest(req, res, authVerifier);
        if (!verified) return;
        const body = await readJsonBody(req, pathname === '/api/pve/finish' ? 512 * 1024 : 16384) as
          { npcId?: string; deck?: OnlineDeckSubmission; runId?: string; moves?: PveMove[]; ending?: string } | null;
        const uid = verified.uid;
        let result: object | null = null;
        if (pathname === '/api/pve/start' && body?.npcId && body.deck) {
          const progress = (await playerRepo.getProfile(uid))?.pveProgress;
          if (progress) result = await pve.start(uid, progress, body.npcId, body.deck);
        } else if (pathname === '/api/pve/finish' && body?.runId && Array.isArray(body.moves)) {
          result = await pve.finish(uid, body.runId, body.moves);
        } else if (pathname === '/api/pve/ending' && (body?.ending === 'dawn' || body?.ending === 'one-more-night')) {
          const progress = await playerRepo.choosePveEnding(uid, body.ending);
          if (progress) result = { progress };
        }
        if (!result) sendJson(res, 409, { ok:false, code:'INVALID_PVE', error:'Invalid or expired campaign action' });
        else sendJson(res, 200, { ok:true, ...result });
        return;
      }

      if (pathname === '/api/me' && method === 'GET') {
        const verified = await authenticateRequest(req, res, authVerifier);
        if (!verified) return;
        const correlationId = randomUUID().slice(0, 12);
        const existing = await playerRepo.getProfile(verified.uid);
        const profile =
          existing ??
          (await playerRepo.upsertGuest(
            verified.uid,
            sanitizeProfileDisplayName(verified.name) || 'Duelist',
          ));
        logServerAudit({
          correlationId,
          uid: verified.uid,
          action: 'PROFILE_READ',
          status: 'OK',
        });
        sendJson(res, 200, { ok: true, profile });
        return;
      }

      if (pathname === '/api/me' && method === 'PATCH') {
        const verified = await authenticateRequest(req, res, authVerifier);
        if (!verified) return;
        const correlationId = randomUUID().slice(0, 12);
        const body = await readJsonBody(req, 4096);
        const rawName =
          body && typeof body === 'object' && !Array.isArray(body)
            ? (body as Record<string, unknown>).displayName
            : undefined;
        const displayName = sanitizeProfileDisplayName(rawName);
        if (!displayName) {
          logServerAudit({
            correlationId,
            uid: verified.uid,
            action: 'PROFILE_UPDATE',
            status: 'REJECTED',
            reason: 'INVALID_DISPLAY_NAME',
          });
          sendJson(res, 400, { ok: false, error: 'Display name is required (1-24 chars)' });
          return;
        }
        const profile = await playerRepo.upsertGuest(verified.uid, displayName);
        logServerAudit({
          correlationId,
          uid: verified.uid,
          action: 'PROFILE_UPDATE',
          status: 'OK',
        });
        sendJson(res, 200, { ok: true, profile });
        return;
      }

      if (pathname === '/api/decks' && method === 'GET') {
        const verified = await authenticateRequest(req, res, authVerifier);
        if (!verified) return;
        const decks = await deckRepo.listDecks(verified.uid);
        sendJson(res, 200, {
          ok: true,
          decks,
          maxDecks: MAX_CUSTOM_DECKS_PER_USER,
        });
        return;
      }

      if (pathname === '/api/decks/sync' && method === 'POST') {
        const verified = await authenticateRequest(req, res, authVerifier);
        if (!verified) return;
        const correlationId = randomUUID().slice(0, 12);
        const body = await readJsonBody(req, 131_072);
        const rawList =
          body && typeof body === 'object' && !Array.isArray(body)
            ? (body as Record<string, unknown>).decks
            : undefined;
        if (!Array.isArray(rawList)) {
          logServerAudit({
            correlationId,
            uid: verified.uid,
            action: 'DECKS_SYNC',
            status: 'REJECTED',
            reason: 'INVALID_PAYLOAD',
          });
          sendJson(res, 400, { ok: false, error: 'decks array is required' });
          return;
        }
        const validDecks: StoredCustomDeck[] = [];
        for (const candidate of rawList.slice(0, MAX_CUSTOM_DECKS_PER_USER)) {
          try {
            validDecks.push(validateCustomDeckPayload(candidate));
          } catch {
            // Skip malformed or outdated local decks without blocking valid ones
          }
        }
        const result = await deckRepo.syncDecks(verified.uid, validDecks);
        logServerAudit({
          correlationId,
          uid: verified.uid,
          action: 'DECKS_SYNC',
          status: 'OK',
        });
        sendJson(res, 200, {
          ok: true,
          decks: result.decks,
          importedCount: result.importedCount,
          skippedLimitCount: result.skippedLimitCount,
          maxDecks: MAX_CUSTOM_DECKS_PER_USER,
        });
        return;
      }

      if (pathname.startsWith('/api/decks/')) {
        const rawSegment = pathname.slice('/api/decks/'.length);
        let deckId = '';
        try {
          deckId = decodeURIComponent(rawSegment);
        } catch {
          sendJson(res, 400, { ok: false, error: 'Invalid deck ID' });
          return;
        }
        if (!deckId || deckId.includes('/')) {
          sendJson(res, 404, { ok: false, error: 'Not Found' });
          return;
        }

        if (method === 'PUT') {
          const verified = await authenticateRequest(req, res, authVerifier);
          if (!verified) return;
          const correlationId = randomUUID().slice(0, 12);
          const body = await readJsonBody(req, 32_768);
          let validated: StoredCustomDeck;
          try {
            validated = validateCustomDeckPayload(body, deckId);
          } catch (err) {
            logServerAudit({
              correlationId,
              uid: verified.uid,
              action: 'DECK_SAVE',
              resourceId: deckId,
              status: 'REJECTED',
              reason: 'INVALID_DECK',
            });
            sendJson(res, 400, {
              ok: false,
              error: err instanceof Error ? err.message : 'Invalid deck payload',
            });
            return;
          }
          try {
            const decks = await deckRepo.saveDeck(verified.uid, validated);
            logServerAudit({
              correlationId,
              uid: verified.uid,
              action: 'DECK_SAVE',
              resourceId: deckId,
              status: 'OK',
            });
            sendJson(res, 200, { ok: true, decks, maxDecks: MAX_CUSTOM_DECKS_PER_USER });
          } catch (err) {
            if (err instanceof DeckLimitError) {
              logServerAudit({
                correlationId,
                uid: verified.uid,
                action: 'DECK_SAVE',
                resourceId: deckId,
                status: 'REJECTED',
                reason: 'DECK_LIMIT_REACHED',
              });
              sendJson(res, 409, {
                ok: false,
                code: err.code,
                error: err.message,
              });
              return;
            }
            throw err;
          }
          return;
        }

        if (method === 'DELETE') {
          const verified = await authenticateRequest(req, res, authVerifier);
          if (!verified) return;
          const correlationId = randomUUID().slice(0, 12);
          const decks = await deckRepo.deleteDeck(verified.uid, deckId);
          logServerAudit({
            correlationId,
            uid: verified.uid,
            action: 'DECK_DELETE',
            resourceId: deckId,
            status: 'OK',
          });
          sendJson(res, 200, { ok: true, decks, maxDecks: MAX_CUSTOM_DECKS_PER_USER });
          return;
        }
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { ok: false, error: 'Not Found' });
        return;
      }

      await serveStaticFile(distDir, pathname, method, res, req.headers.range);
    })().catch((err) => {
      if (!res.headersSent) {
        const statusCode = err instanceof HttpJsonError ? err.statusCode : 500;
        sendJson(res, statusCode, {
          ok: false,
          error: err instanceof Error ? err.message : 'Internal Server Error',
        });
      }
    });
  });

  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: MAX_WS_PAYLOAD_BYTES,
    ...(rankedOnly ? { verifyClient: ({ origin }: { origin: string }) => rankedReady && rankedOrigins.has(origin) } : {}),
  });

  wss.on('connection', (ws: HeartbeatWebSocket) => {
    ws.isAlive = true;
    const clientId = roomManager.registerConnection(ws);

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        ws.send(
          JSON.stringify({
            type: 'ERROR',
            code: 'BINARY_NOT_SUPPORTED',
            message: 'Binary WebSocket frames are not supported',
          }),
        );
        return;
      }
      const text = typeof data === 'string' ? data : data.toString('utf8');
      roomManager.handleMessage(clientId, text);
    });

    ws.on('close', () => {
      roomManager.unregisterConnection(clientId);
    });

    ws.on('error', () => {
      roomManager.unregisterConnection(clientId);
    });
  });

  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      const sock = client as HeartbeatWebSocket;
      if (sock.isAlive === false) {
        sock.terminate();
        continue;
      }
      sock.isAlive = false;
      sock.ping();
    }
  }, heartbeatMs);

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeatInterval);
    roomManager.dispose();

    for (const client of wss.clients) {
      client.terminate();
    }

    await new Promise<void>((resolve) => {
      wss.close(() => {
        server.close(() => resolve());
      });
    });
  };

  return { server, wss, roomManager, deckRepo, close };
}

function isDirectExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(path.resolve(entry)).href;
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  const port = Number(process.env.PORT ?? 3001);
  const host = process.env.HOST ?? '0.0.0.0';
  const app = createAppServer();

  app.server.listen(port, host, () => {
    console.log(`[arcane-tavern] server listening on http://${host}:${port} (ws: /ws)`);
  });

  const shutdown = (signal: string): void => {
    console.log(`[arcane-tavern] received ${signal}, shutting down...`);
    void app.close().then(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
