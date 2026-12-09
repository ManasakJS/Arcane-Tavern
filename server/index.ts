import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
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
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export interface AppServerOptions {
  distDir?: string;
  heartbeatIntervalMs?: number;
  roomManagerConfig?: RoomManagerConfig;
}

export interface AppServerHandle {
  server: Server;
  wss: WebSocketServer;
  roomManager: RoomManager;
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

async function serveStaticFile(
  distDir: string,
  pathname: string,
  reqMethod: string,
  res: ServerResponse,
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
  const cacheControl =
    ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable';

  const content = await fs.readFile(targetFile);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': content.byteLength,
    'Cache-Control': cacheControl,
  });
  if (reqMethod === 'HEAD') {
    res.end();
  } else {
    res.end(content);
  }
}

export function createAppServer(options: AppServerOptions = {}): AppServerHandle {
  const defaultDist = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    'dist',
  );
  const distDir = options.distDir ?? defaultDist;
  const heartbeatMs = options.heartbeatIntervalMs ?? HEARTBEAT_INTERVAL_MS;
  const roomManager = new RoomManager(options.roomManagerConfig);

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      const method = req.method ?? 'GET';
      const parsedUrl = new URL(req.url ?? '/', 'http://localhost');
      const pathname = parsedUrl.pathname;

      if (pathname === '/api/health' && method === 'GET') {
        const lobby = roomManager.getLobbyStats();
        sendJson(res, 200, {
          ok: true,
          onlineCount: lobby.onlineCount,
          activeMatches: lobby.activeMatches,
          queueCount: lobby.queueCount,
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

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { ok: false, error: 'Not Found' });
        return;
      }

      await serveStaticFile(distDir, pathname, method, res);
    })().catch((err) => {
      if (!res.headersSent) {
        sendJson(res, 500, {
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

  return { server, wss, roomManager, close };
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
