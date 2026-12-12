import { verifyFirebaseIdToken } from './lib/firebaseVerify.ts';
import {
  isUsableGeminiKey,
  migrateDatabase,
  toPublicUser,
  type DatabaseSchema,
} from './shared/nexoraCore.ts';
import { handleCommunityRoutes } from './shared/nexoraRoutesCommunity.ts';
import { handleCoreRoutes } from './shared/nexoraRoutesCore.ts';
import { handleEcosystemRoutes } from './shared/nexoraRoutesEcosystem.ts';
import { handleExtendedRoutes } from './shared/nexoraRoutesExtended.ts';
import { handleFeatureLabRoutes } from './shared/nexoraRoutesFeatureLab.ts';
import { handleInfraRoutes } from './shared/nexoraRoutesInfra.ts';
import { handleTopupRoutes } from './shared/nexoraRoutesTopup.ts';
import { handleVirtualRoutes } from './shared/nexoraRoutesVirtual.ts';
import {
  handleUserDisconnect,
  handleWebSocketMessage,
  processDueScheduledAndTempItems,
  recordSystemError,
  type NexoraRequest,
  type NexoraRuntimeAdapter,
} from './shared/nexoraRuntime.ts';
import type { WsServerEvent } from './types.ts';

interface CfWebSocket {
  accept?: () => void;
  send(data: string | ArrayBuffer | ArrayBufferView): void;
  close(code?: number, reason?: string): void;
  readonly readyState: number;
  serializeAttachment?(attachment: unknown): void;
  deserializeAttachment?(): unknown;
}

interface CfDurableObjectStorage {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put<T = unknown>(key: string, value: T): Promise<void>;
  delete(key: string | string[]): Promise<boolean | number>;
  setAlarm?(scheduledTime: number | Date): Promise<void>;
}

interface CfDurableObjectState {
  storage: CfDurableObjectStorage;
  blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>;
  acceptWebSocket(ws: CfWebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): CfWebSocket[];
}

interface CfDurableObjectStub {
  fetch(request: Request): Promise<Response>;
}

interface CfDurableObjectNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): CfDurableObjectStub;
}

interface CfAssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS?: CfAssetsFetcher;
  NEXORA_STORE?: CfDurableObjectNamespace;
  SESSION_SECRET?: string;
  PLATFORM_OWNER_PASSCODE?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_APP_ID?: string;
  GEMINI_API_KEY?: string;
  TURN_URLS?: string;
  TURN_USERNAME?: string;
  TURN_CREDENTIAL?: string;
  APP_URL?: string;
  ALLOWED_ORIGINS?: string;
  TOPUP_SUPPLIER_API_KEY?: string;
  TOPUP_SUPPLIER_API_URL?: string;
  TOPUP_SUPPLIER_PARTNER_ID?: string;
  TOPUP_UID_LOOKUP_URL?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  FCM_SERVER_KEY?: string;
}

declare const WebSocketPair: {
  new (): { 0: CfWebSocket; 1: CfWebSocket };
};

const SESSION_COOKIE_NAME = 'nexora_session';
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const CHUNK_SIZE = 60_000;

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const len = Math.floor(hex.length / 2);
  const buffer = new ArrayBuffer(len);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < len; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16) || 0;
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isAllowedCorsOrigin(origin: string | null, host: string | null, env: WorkerEnv): boolean {
  if (!origin) return false;
  let normalized: string;
  try {
    normalized = new URL(origin).origin;
  } catch {
    return false;
  }
  if (host && (normalized === `https://${host}` || normalized === `http://${host}`)) return true;
  if (env.APP_URL?.trim()) {
    try {
      if (normalized === new URL(env.APP_URL.trim()).origin) return true;
    } catch {
      // ignore
    }
  }
  const extra = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const item of extra) {
    try {
      if (normalized === new URL(item).origin) return true;
    } catch {
      if (normalized === item) return true;
    }
  }
  return false;
}

function applyCorsHeaders(headers: Headers, request: Request, env: WorkerEnv): void {
  const origin = request.headers.get('Origin');
  const host = request.headers.get('Host');
  if (isAllowedCorsOrigin(origin, host, env) && origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With');
  }
}

async function getChunkedString(storage: CfDurableObjectStorage, baseKey: string): Promise<string | null> {
  const count = await storage.get<number>(`${baseKey}:count`);
  if (!count || count <= 0) return null;
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const chunk = await storage.get<string>(`${baseKey}:${i}`);
    if (typeof chunk === 'string') parts.push(chunk);
  }
  return parts.join('');
}

async function putChunkedString(storage: CfDurableObjectStorage, baseKey: string, value: string): Promise<void> {
  const prevCount = (await storage.get<number>(`${baseKey}:count`)) || 0;
  const newCount = Math.max(1, Math.ceil(value.length / CHUNK_SIZE));
  for (let i = 0; i < newCount; i++) {
    await storage.put(`${baseKey}:${i}`, value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
  }
  await storage.put(`${baseKey}:count`, newCount);
  if (prevCount > newCount) {
    const toDelete: string[] = [];
    for (let i = newCount; i < prevCount; i++) toDelete.push(`${baseKey}:${i}`);
    await storage.delete(toDelete);
  }
}

export class NexoraStoreDO {
  private ctx: CfDurableObjectState;
  private env: WorkerEnv;
  private db: DatabaseSchema | null = null;
  private sessionSecret: string | null = null;
  private saveQueue: Promise<void> = Promise.resolve();

  constructor(ctx: CfDurableObjectState, env: WorkerEnv) {
    this.ctx = ctx;
    this.env = env;
  }

  private async ensureLoaded(): Promise<DatabaseSchema> {
    if (this.db) return this.db;
    return this.ctx.blockConcurrencyWhile(async () => {
      if (this.db) return this.db;
      const envSecret = this.env.SESSION_SECRET?.trim();
      if (envSecret && envSecret.length >= 16) {
        this.sessionSecret = envSecret;
      } else {
        let saved = await this.ctx.storage.get<string>('session_secret');
        if (!saved || saved.length < 32) {
          const rand = new Uint8Array(32);
          crypto.getRandomValues(rand);
          saved = bytesToHex(rand);
          await this.ctx.storage.put('session_secret', saved);
        }
        this.sessionSecret = saved;
      }

      const rawJson = await getChunkedString(this.ctx.storage, 'nexora_db');
      if (rawJson) {
        try {
          this.db = migrateDatabase(JSON.parse(rawJson) as Partial<DatabaseSchema>);
          return this.db;
        } catch {
          // fallback
        }
      }
      this.db = migrateDatabase(null);
      await this.saveDb(this.db);
      return this.db;
    });
  }

  private saveDb(db: DatabaseSchema): Promise<void> {
    const encoded = JSON.stringify(db);
    this.saveQueue = this.saveQueue
      .catch(() => {})
      .then(() => putChunkedString(this.ctx.storage, 'nexora_db', encoded));
    return this.saveQueue;
  }

  private async signSessionToken(payload: { uid: string; sid: string; exp: number }): Promise<string> {
    const secret = this.sessionSecret || 'nexora-fallback-secret';
    const encoded = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encoded)));
    return `${encoded}.${toBase64Url(sig)}`;
  }

  private async verifySessionToken(token: string): Promise<{ uid: string; sid?: string; exp: number } | null> {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const secret = this.sessionSecret || 'nexora-fallback-secret';
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const expectedSig = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encoded))
    );
    const sigBytes = fromBase64Url(sig);
    if (sigBytes.length !== expectedSig.length) return null;
    let diff = 0;
    for (let i = 0; i < sigBytes.length; i++) diff |= sigBytes[i] ^ expectedSig[i];
    if (diff !== 0) return null;
    try {
      const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(encoded))) as {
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

  private async hashPassword(password: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
    let salt = existingSalt;
    if (!salt) {
      const rand = new Uint8Array(16);
      crypto.getRandomValues(rand);
      salt = bytesToHex(rand);
    }
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: hexToBytes(salt), iterations: 100_000, hash: 'SHA-256' },
      key,
      256
    );
    return { hash: bytesToHex(new Uint8Array(bits)), salt };
  }

  private async verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
    if (!hash || !salt) return false;
    const derived = await this.hashPassword(password, salt);
    if (derived.hash.length !== hash.length) return false;
    let diff = 0;
    for (let i = 0; i < hash.length; i++) diff |= derived.hash.charCodeAt(i) ^ hash.charCodeAt(i);
    return diff === 0;
  }

  private getOnlineUserIds(): Set<string> {
    const set = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment?.() as { userId?: string } | undefined;
      if (att?.userId) set.add(att.userId);
    }
    return set;
  }

  private createAdapter(): NexoraRuntimeAdapter {
    const db = this.db!;
    return {
      getDb: () => db,
      saveDb: (nextDb) => this.saveDb(nextDb),
      getEnv: (name) => (this.env as unknown as Record<string, string | undefined>)[name],
      isSecureRequest: (req) => {
        const xf = req.headers['x-forwarded-proto'];
        return xf === 'https' || Boolean(this.env.APP_URL?.trim().startsWith('https://'));
      },
      verifyFirebaseToken: async (idToken) => {
        const projectId = (this.env.FIREBASE_PROJECT_ID || this.env.VITE_FIREBASE_PROJECT_ID || '').trim();
        const res = await verifyFirebaseIdToken(idToken, projectId);
        return {
          uid: res.uid,
          email: res.email ?? undefined,
          name: res.name ?? undefined,
          picture: res.picture ?? undefined,
        };
      },
      saveUpload: async (bytes, ext, mimeType) => {
        const rand = new Uint8Array(6);
        crypto.getRandomValues(rand);
        const filename = `${Date.now()}_${bytesToHex(rand)}.${ext}`;
        await this.ctx.storage.put(`upload_meta:${filename}`, { contentType: mimeType });
        await putChunkedString(this.ctx.storage, `upload_data:${filename}`, bytesToBase64(bytes));
        return `/uploads/${filename}`;
      },
      saveApk: async (bytes, fileName) => {
        const rand = new Uint8Array(4);
        crypto.getRandomValues(rand);
        const safe = fileName.replace(/[^a-zA-Z0-9_.-]/g, '_');
        const storageKey = `${Date.now()}_${bytesToHex(rand)}_${safe}`;
        await putChunkedString(this.ctx.storage, `apk_data:${storageKey}`, bytesToBase64(bytes));
        return storageKey;
      },
      readApk: async (storageKey) => {
        const rawB64 = await getChunkedString(this.ctx.storage, `apk_data:${storageKey}`);
        if (!rawB64) return null;
        return base64ToBytes(rawB64);
      },
      deleteApk: async (storageKey) => {
        const count = await this.ctx.storage.get<number>(`apk_data:${storageKey}:count`);
        if (count && count > 0) {
          const keys = [`apk_data:${storageKey}:count`];
          for (let i = 0; i < count; i++) keys.push(`apk_data:${storageKey}:${i}`);
          await this.ctx.storage.delete(keys);
        }
      },
      signSessionToken: (payload) => this.signSessionToken(payload),
      verifySessionToken: (token) => this.verifySessionToken(token),
      hashPassword: (password, salt) => this.hashPassword(password, salt),
      verifyPassword: (password, hash, salt) => this.verifyPassword(password, hash, salt),
      getOnlineUserIds: () => this.getOnlineUserIds(),
      broadcastToAll: (event: WsServerEvent) => {
        const data = JSON.stringify(event);
        for (const ws of this.ctx.getWebSockets()) {
          try {
            ws.send(data);
          } catch {
            // ignore dead socket
          }
        }
      },
      broadcastToUsers: (userIds: Iterable<string>, event: WsServerEvent) => {
        const targetSet = new Set(userIds);
        const data = JSON.stringify(event);
        for (const ws of this.ctx.getWebSockets()) {
          const att = ws.deserializeAttachment?.() as { userId?: string } | undefined;
          if (att?.userId && targetSet.has(att.userId)) {
            try {
              ws.send(data);
            } catch {
              // ignore dead socket
            }
          }
        }
      },
      generateAiText: async (systemPrompt, userPrompt) => {
        const apiKey = (this.env.GEMINI_API_KEY || '').trim();
        if (!isUsableGeminiKey(apiKey)) return null;
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${encodeURIComponent(apiKey)}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': 'aistudio-build',
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            }),
          });
          if (!res.ok) return null;
          const json = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          return json.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
        } catch {
          return null;
        }
      },
    };
  }

  async alarm(): Promise<void> {
    await this.ensureLoaded();
    await processDueScheduledAndTempItems(this.createAdapter());
  }

  async webSocketMessage(ws: CfWebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.ensureLoaded();
    const raw = typeof message === 'string' ? message : new TextDecoder().decode(message);
    if (raw === '{"type":"ping"}') return;
    const att = ws.deserializeAttachment?.() as { userId?: string } | undefined;
    if (!att?.userId) return;
    handleWebSocketMessage(att.userId, raw, this.createAdapter());
  }

  async webSocketClose(ws: CfWebSocket): Promise<void> {
    await this.ensureLoaded();
    const att = ws.deserializeAttachment?.() as { userId?: string } | undefined;
    if (!att?.userId) return;
    const online = this.getOnlineUserIds();
    // Check if user has any other open sockets
    const remaining = this.ctx.getWebSockets().filter((s) => {
      if (s === ws) return false;
      const a = s.deserializeAttachment?.() as { userId?: string } | undefined;
      return a?.userId === att.userId;
    });
    if (remaining.length === 0) {
      const adapter = this.createAdapter();
      handleUserDisconnect(att.userId, adapter);
      adapter.broadcastToAll({
        type: 'presence:changed',
        userId: att.userId,
        effectiveStatus: 'offline',
      });
    }
    void online;
  }

  async fetch(request: Request): Promise<Response> {
    await this.ensureLoaded();
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method.toUpperCase();

    if (method === 'OPTIONS') {
      const headers = new Headers();
      applyCorsHeaders(headers, request, this.env);
      headers.set('Access-Control-Max-Age', '86400');
      return new Response(null, { status: 204, headers });
    }

    // WebSocket Upgrade
    if (pathname === '/ws') {
      const cookies = parseCookies(request.headers.get('Cookie'));
      const token = url.searchParams.get('token') || cookies[SESSION_COOKIE_NAME] || '';
      const verified = token ? await this.verifySessionToken(token) : null;
      if (!verified) return new Response('Unauthorized', { status: 401 });
      const user = this.db!.users.find((u) => u.id === verified.uid);
      if (!user || user.isBanned) return new Response('Unauthorized', { status: 401 });

      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      this.ctx.acceptWebSocket(server, [`user:${user.id}`]);
      server.serializeAttachment?.({ userId: user.id });

      const adapter = this.createAdapter();
      const pub = toPublicUser(this.db!, user, this.getOnlineUserIds());
      adapter.broadcastToAll({
        type: 'presence:changed',
        userId: user.id,
        effectiveStatus: pub.effectiveStatus,
      });

      return new Response(null, { status: 101, webSocket: client } as ResponseInit);
    }

    // Serve Uploads
    if (pathname.startsWith('/uploads/')) {
      const filename = pathname.slice('/uploads/'.length).replace(/[^a-zA-Z0-9_.-]/g, '');
      const meta = await this.ctx.storage.get<{ contentType: string }>(`upload_meta:${filename}`);
      const rawB64 = await getChunkedString(this.ctx.storage, `upload_data:${filename}`);
      if (!meta || !rawB64) {
        return new Response('File not found', { status: 404 });
      }
      const bytes = base64ToBytes(rawB64);
      const headers = new Headers({
        'Content-Type': meta.contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      });
      applyCorsHeaders(headers, request, this.env);
      return new Response(bytes as unknown as BodyInit, { status: 200, headers });
    }

    // Serve APK Binary Release
    if (pathname === '/api/apk/download' && method === 'GET') {
      const release = this.db?.apkRelease;
      const errHeaders = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
      applyCorsHeaders(errHeaders, request, this.env);
      if (!release) {
        return new Response(JSON.stringify({ error: 'No Android APK release is currently available.' }), {
          status: 404,
          headers: errHeaders,
        });
      }
      const rawB64 = await getChunkedString(this.ctx.storage, `apk_data:${release.storageKey}`);
      if (!rawB64) {
        return new Response(JSON.stringify({ error: 'APK binary not found in edge storage.' }), {
          status: 404,
          headers: errHeaders,
        });
      }
      const bytes = base64ToBytes(rawB64);
      const headers = new Headers({
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Disposition': `attachment; filename="${release.fileName.replace(/"/g, '')}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      });
      applyCorsHeaders(headers, request, this.env);
      return new Response(bytes as unknown as BodyInit, { status: 200, headers });
    }

    // JSON API Request
    let parsedBody: unknown = {};
    if (method !== 'GET' && method !== 'HEAD') {
      const raw = await request.text();
      if (raw) {
        try {
          parsedBody = JSON.parse(raw);
        } catch {
          return Response.json({ error: 'Invalid JSON payload.' }, { status: 400 });
        }
      }
    }

    const headerObj: Record<string, string | undefined> = {};
    request.headers.forEach((v, k) => {
      headerObj[k.toLowerCase()] = v;
    });

    const nReq: NexoraRequest = {
      method,
      pathname,
      query: url.searchParams,
      headers: headerObj,
      cookies: parseCookies(request.headers.get('Cookie')),
      ip: request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || '0.0.0.0',
      userAgent: request.headers.get('User-Agent') || 'Cloudflare-Worker',
      body: parsedBody,
    };

    const adapter = this.createAdapter();
    let out = null;
    try {
      out = await handleCoreRoutes(nReq, adapter);
      if (!out) out = await handleCommunityRoutes(nReq, adapter);
      if (!out) out = await handleExtendedRoutes(nReq, adapter);
      if (!out) out = await handleTopupRoutes(nReq, adapter);
      if (!out) out = await handleVirtualRoutes(nReq, adapter);
      if (!out) out = await handleEcosystemRoutes(nReq, adapter);
      if (!out) out = await handleInfraRoutes(nReq, adapter);
      if (!out) out = await handleFeatureLabRoutes(nReq, adapter);
    } catch (err) {
      recordSystemError(this.db!, 'worker', pathname, 500, err instanceof Error ? err.message : 'Worker error');
      return Response.json({ error: 'Internal Worker error processing request.' }, { status: 500 });
    }

    // Ensure DO alarm checks upcoming scheduled messages & locked memory capsules
    const upcomingTimes: number[] = [
      ...this.db!.scheduledMessages
        .filter((s) => s.status === 'scheduled')
        .map((s) => new Date(s.deliverAt).getTime()),
      ...(this.db!.memoryCapsules || [])
        .filter((c) => !c.unlockedNotifiedAt)
        .map((c) => new Date(c.unlockAt).getTime()),
    ];
    if (upcomingTimes.length > 0 && this.ctx.storage.setAlarm) {
      const nextDue = upcomingTimes.sort((a, b) => a - b)[0];
      if (nextDue) {
        await this.ctx.storage.setAlarm(Math.max(Date.now() + 1000, nextDue));
      }
    }

    const resHeaders = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
    applyCorsHeaders(resHeaders, request, this.env);

    const isHttps = url.protocol === 'https:' || headerObj['x-forwarded-proto'] === 'https';
    if (out?.setCookie) {
      const exp = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toUTCString();
      const attrs = [
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(out.setCookie)}`,
        'Path=/',
        `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
        `Expires=${exp}`,
        'HttpOnly',
        isHttps ? 'SameSite=None' : 'SameSite=Lax',
      ];
      if (isHttps) attrs.push('Secure', 'Partitioned');
      resHeaders.set('Set-Cookie', attrs.join('; '));
    } else if (out?.clearCookie) {
      const attrs = [
        `${SESSION_COOKIE_NAME}=`,
        'Path=/',
        'Max-Age=0',
        'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
        'HttpOnly',
        isHttps ? 'SameSite=None' : 'SameSite=Lax',
      ];
      if (isHttps) attrs.push('Secure', 'Partitioned');
      resHeaders.set('Set-Cookie', attrs.join('; '));
    }

    if (!out) {
      return new Response(
        JSON.stringify({ error: `API endpoint not found (${method} ${pathname}).` }),
        { status: 404, headers: resHeaders }
      );
    }

    if (out.headers) {
      for (const [k, v] of Object.entries(out.headers)) resHeaders.set(k, v);
    }

    return new Response(JSON.stringify(out.body), {
      status: out.status,
      headers: resHeaders,
    });
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (
      pathname.startsWith('/api/') ||
      pathname === '/api' ||
      pathname === '/ws' ||
      pathname.startsWith('/uploads/')
    ) {
      if (!env.NEXORA_STORE) {
        return Response.json(
          { error: 'NEXORA_STORE Durable Object binding is not configured.' },
          { status: 500 }
        );
      }
      const id = env.NEXORA_STORE.idFromName('nexora-primary');
      return env.NEXORA_STORE.get(id).fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('NEXORA CHAT Worker running.', { status: 200 });
  },
};
