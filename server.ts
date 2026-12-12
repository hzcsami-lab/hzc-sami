import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { verifyFirebaseIdToken } from './src/lib/firebaseVerify.ts';
import {
  isUsableGeminiKey,
  migrateDatabase,
  toPublicUser,
  type DatabaseSchema,
} from './src/shared/nexoraCore.ts';
import { handleCoreRoutes } from './src/shared/nexoraRoutesCore.ts';
import { handleCommunityRoutes } from './src/shared/nexoraRoutesCommunity.ts';
import { handleEcosystemRoutes } from './src/shared/nexoraRoutesEcosystem.ts';
import { handleExtendedRoutes } from './src/shared/nexoraRoutesExtended.ts';
import { handleFeatureLabRoutes } from './src/shared/nexoraRoutesFeatureLab.ts';
import { handleInfraRoutes } from './src/shared/nexoraRoutesInfra.ts';
import { handleTopupRoutes } from './src/shared/nexoraRoutesTopup.ts';
import { handleVirtualRoutes } from './src/shared/nexoraRoutesVirtual.ts';
import {
  handleUserDisconnect,
  handleWebSocketMessage,
  processDueScheduledAndTempItems,
  recordSystemError,
  type NexoraRequest,
  type NexoraResponse,
  type NexoraRuntimeAdapter,
} from './src/shared/nexoraRuntime.ts';
import type { WsServerEvent } from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const APK_DIR = path.join(DATA_DIR, 'apk');
const DB_FILE = path.join(DATA_DIR, 'nexora-store.json');
const SESSION_COOKIE_NAME = 'nexora_session';
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const SESSION_SECRET_FILE = path.join(DATA_DIR, 'session-secret.key');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(APK_DIR, { recursive: true });

function loadOrCreateSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const saved = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = loadOrCreateSessionSecret();

function loadDatabase(): DatabaseSchema {
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Partial<DatabaseSchema>;
      return migrateDatabase(parsed);
    }
  } catch (err) {
    console.error('Failed to read nexora-store.json, initializing clean schema:', err);
  }
  const fresh = migrateDatabase(null);
  fs.writeFileSync(DB_FILE, JSON.stringify(fresh, null, 2), 'utf8');
  return fresh;
}

const db: DatabaseSchema = loadDatabase();

function persistDatabase(nextDb: DatabaseSchema): void {
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(nextDb, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

function isSecureIncoming(req: http.IncomingMessage): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim() === 'https') return true;
  if (process.env.APP_URL?.trim().startsWith('https://')) return true;
  return Boolean((req.socket as { encrypted?: boolean })?.encrypted);
}

function buildCookieString(secure: boolean, token: string, clear = false): string {
  const expiresAt = clear
    ? 'Thu, 01 Jan 1970 00:00:00 GMT'
    : new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toUTCString();
  const attrs = [
    `${SESSION_COOKIE_NAME}=${clear ? '' : encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${clear ? 0 : SESSION_MAX_AGE_SECONDS}`,
    `Expires=${expiresAt}`,
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) attrs.push('Secure', 'Partitioned');
  return attrs.join('; ');
}

function isAllowedCorsOrigin(origin: string | undefined, hostHeader: string | undefined): boolean {
  if (!origin) return false;
  let normalized: string;
  try {
    normalized = new URL(origin).origin;
  } catch {
    return false;
  }
  if (hostHeader && (normalized === `https://${hostHeader}` || normalized === `http://${hostHeader}`)) {
    return true;
  }
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      if (normalized === new URL(appUrl).origin) return true;
    } catch {
      // ignore
    }
  }
  const extra = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const item of extra) {
    try {
      if (normalized === new URL(item).origin) return true;
    } catch {
      if (normalized === item) return true;
    }
  }
  return false;
}

function signTokenSync(payload: { uid: string; sid: string; exp: number }): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyTokenSync(token: string): { uid: string; sid?: string; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      uid: string;
      sid?: string;
      exp: number;
    };
    if (!parsed.uid || !parsed.exp || parsed.exp * 1000 < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

const clientsByUser = new Map<string, Set<WebSocket>>();

const runtimeAdapter: NexoraRuntimeAdapter = {
  getDb: () => db,
  saveDb: (nextDb) => persistDatabase(nextDb),
  getEnv: (name) => process.env[name],
  isSecureRequest: (req) => {
    const xf = req.headers['x-forwarded-proto'];
    if (xf && xf.split(',')[0].trim() === 'https') return true;
    return Boolean(process.env.APP_URL?.trim().startsWith('https://'));
  },
  verifyFirebaseToken: async (idToken) => {
    const projectId = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
    const res = await verifyFirebaseIdToken(idToken, projectId);
    return {
      uid: res.uid,
      email: res.email ?? undefined,
      name: res.name ?? undefined,
      picture: res.picture ?? undefined,
    };
  },
  saveUpload: async (bytes, ext) => {
    const filename = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), bytes);
    return `/uploads/${filename}`;
  },
  saveApk: async (bytes, fileName) => {
    const safe = path.basename(fileName).replace(/[^a-zA-Z0-9_.-]/g, '_');
    const storageKey = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${safe}`;
    fs.writeFileSync(path.join(APK_DIR, storageKey), bytes);
    return storageKey;
  },
  readApk: async (storageKey) => {
    const target = path.join(APK_DIR, path.basename(storageKey));
    if (!fs.existsSync(target)) return null;
    return fs.readFileSync(target);
  },
  deleteApk: async (storageKey) => {
    const target = path.join(APK_DIR, path.basename(storageKey));
    if (fs.existsSync(target)) fs.unlinkSync(target);
  },
  signSessionToken: async (payload) => signTokenSync(payload),
  verifySessionToken: async (token) => verifyTokenSync(token),
  hashPassword: async (password, existingSalt) => {
    const salt = existingSalt || crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return { hash, salt };
  },
  verifyPassword: async (password, hash, salt) => {
    if (!hash || !salt) return false;
    const candidate = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(hash, 'hex');
    if (candidate.length !== stored.length) return false;
    return crypto.timingSafeEqual(candidate, stored);
  },
  getOnlineUserIds: () => {
    const set = new Set<string>();
    for (const [uid, sockets] of clientsByUser.entries()) {
      if (sockets.size > 0) set.add(uid);
    }
    return set;
  },
  broadcastToAll: (event: WsServerEvent) => {
    const data = JSON.stringify(event);
    for (const sockets of clientsByUser.values()) {
      for (const ws of sockets) {
        if (ws.readyState === ws.OPEN) ws.send(data);
      }
    }
  },
  broadcastToUsers: (userIds: Iterable<string>, event: WsServerEvent) => {
    const data = JSON.stringify(event);
    for (const uid of userIds) {
      const sockets = clientsByUser.get(uid);
      if (!sockets) continue;
      for (const ws of sockets) {
        if (ws.readyState === ws.OPEN) ws.send(data);
      }
    }
  },
  generateAiText: async (systemPrompt: string, userPrompt: string) => {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!isUsableGeminiKey(apiKey)) return null;
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: { systemInstruction: systemPrompt },
      });
      return response.text || '';
    } catch {
      return null;
    }
  },
};

function toNexoraRequest(req: Request): NexoraRequest {
  const headers: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    headers[k.toLowerCase()] = Array.isArray(v) ? v[0] : v;
  }
  const urlObj = new URL(req.originalUrl || req.url, 'http://localhost');
  return {
    method: req.method.toUpperCase(),
    pathname: req.path,
    query: urlObj.searchParams,
    headers,
    cookies: parseCookies(headers['cookie']),
    ip: String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1').split(',')[0].trim(),
    userAgent: String(req.headers['user-agent'] || 'Unknown'),
    body: req.body,
  };
}

function sendNexoraResponse(req: Request, res: Response, out: NexoraResponse): void {
  const secure = isSecureIncoming(req);
  if (out.setCookie) {
    res.setHeader('Set-Cookie', buildCookieString(secure, out.setCookie, false));
  } else if (out.clearCookie) {
    res.setHeader('Set-Cookie', buildCookieString(secure, '', true));
  }
  if (out.headers) {
    for (const [k, v] of Object.entries(out.headers)) res.setHeader(k, v);
  }
  res.status(out.status).json(out.body);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // CORS handling
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const host = req.headers.host;
    if (origin && isAllowedCorsOrigin(origin, host)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '24mb' }));

  // Serve uploaded images, voice messages & files
  app.get('/uploads/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename);
    const target = path.join(UPLOADS_DIR, safeName);
    if (!fs.existsSync(target)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(target);
  });

  // Direct binary APK download (Owner-uploaded release)
  app.get('/api/apk/download', async (_req, res) => {
    const release = db.apkRelease;
    if (!release || !runtimeAdapter.readApk) {
      res.status(404).json({ error: 'No Android APK release is currently available.' });
      return;
    }
    const bytes = await runtimeAdapter.readApk(release.storageKey);
    if (!bytes) {
      res.status(404).json({ error: 'APK binary missing on server storage.' });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${release.fileName.replace(/"/g, '')}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(Buffer.from(bytes));
  });

  // Unified API Handler
  app.use('/api', async (req, res) => {
    try {
      const nReq = toNexoraRequest(req);
      nReq.pathname = `/api${req.path === '/' ? '' : req.path}`;
      const coreOut = await handleCoreRoutes(nReq, runtimeAdapter);
      if (coreOut) {
        sendNexoraResponse(req, res, coreOut);
        return;
      }
      const commOut = await handleCommunityRoutes(nReq, runtimeAdapter);
      if (commOut) {
        sendNexoraResponse(req, res, commOut);
        return;
      }
      const extOut = await handleExtendedRoutes(nReq, runtimeAdapter);
      if (extOut) {
        sendNexoraResponse(req, res, extOut);
        return;
      }
      const topupOut = await handleTopupRoutes(nReq, runtimeAdapter);
      if (topupOut) {
        sendNexoraResponse(req, res, topupOut);
        return;
      }
      const virtualOut = await handleVirtualRoutes(nReq, runtimeAdapter);
      if (virtualOut) {
        sendNexoraResponse(req, res, virtualOut);
        return;
      }
      const ecoOut = await handleEcosystemRoutes(nReq, runtimeAdapter);
      if (ecoOut) {
        sendNexoraResponse(req, res, ecoOut);
        return;
      }
      const infraOut = await handleInfraRoutes(nReq, runtimeAdapter);
      if (infraOut) {
        sendNexoraResponse(req, res, infraOut);
        return;
      }
      const labOut = await handleFeatureLabRoutes(nReq, runtimeAdapter);
      if (labOut) {
        sendNexoraResponse(req, res, labOut);
        return;
      }
      res.status(404).json({ error: `API endpoint not found (${nReq.method} ${nReq.pathname}).` });
    } catch (err) {
      console.error('API error:', err);
      recordSystemError(db, 'express', req.originalUrl || req.url, 500, err instanceof Error ? err.message : 'Unknown error');
      res.status(500).json({ error: 'Internal server error processing request.' });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const urlObj = new URL(req.url || '/ws', 'http://localhost');
    const cookies = parseCookies(req.headers.cookie);
    const token = urlObj.searchParams.get('token') || cookies[SESSION_COOKIE_NAME] || '';
    const verified = token ? verifyTokenSync(token) : null;
    if (!verified) {
      ws.close(4001, 'Unauthorized');
      return;
    }
    const user = db.users.find((u) => u.id === verified.uid);
    if (!user || user.isBanned) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    let set = clientsByUser.get(user.id);
    const wasOffline = !set || set.size === 0;
    if (!set) {
      set = new Set<WebSocket>();
      clientsByUser.set(user.id, set);
    }
    set.add(ws);

    if (wasOffline) {
      const pub = toPublicUser(db, user, runtimeAdapter.getOnlineUserIds());
      runtimeAdapter.broadcastToAll({
        type: 'presence:changed',
        userId: user.id,
        effectiveStatus: pub.effectiveStatus,
      });
    }

    ws.on('message', (data) => {
      const raw = data.toString();
      if (raw === '{"type":"ping"}') return;
      handleWebSocketMessage(user.id, raw, runtimeAdapter);
    });

    ws.on('close', () => {
      const s = clientsByUser.get(user.id);
      if (s) {
        s.delete(ws);
        if (s.size === 0) {
          clientsByUser.delete(user.id);
          handleUserDisconnect(user.id, runtimeAdapter);
          runtimeAdapter.broadcastToAll({
            type: 'presence:changed',
            userId: user.id,
            effectiveStatus: 'offline',
          });
        }
      }
    });
  });

  // Periodic scheduler for due scheduled messages & expired temp channels
  setInterval(() => {
    void processDueScheduledAndTempItems(runtimeAdapter);
  }, 5000);

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXORA CHAT server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
