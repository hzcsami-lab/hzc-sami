import type { FeatureLabItem, FeatureLabRequestRecord } from '../types.ts';
import { FEATURE_LAB_CATEGORIES } from './featureCatalogBuilder.ts';
import { FEATURE_CATALOG_PART1 } from './featureCatalogPart1.ts';
import { FEATURE_CATALOG_PART2 } from './featureCatalogPart2.ts';
import { FEATURE_CATALOG_PART3 } from './featureCatalogPart3.ts';
import { FEATURE_CATALOG_PART4 } from './featureCatalogPart4.ts';

export { FEATURE_LAB_CATEGORIES };

export const ALL_FEATURE_LAB_ITEMS: FeatureLabItem[] = [
  ...FEATURE_CATALOG_PART1,
  ...FEATURE_CATALOG_PART2,
  ...FEATURE_CATALOG_PART3,
  ...FEATURE_CATALOG_PART4,
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'across', 'per', 'via',
  'your', 'their', 'users', 'user', 'nexora', 'chat', 'feature', 'system', 'mode', 'tool',
]);

export function tokenizeConcept(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

export interface DuplicateMatchCandidate {
  id: string;
  source: 'catalog' | 'request';
  name: string;
  category: string;
  status: string;
  similarityPct: number;
}

export function detectDuplicateIdeas(
  title: string,
  description: string,
  existingRequests: FeatureLabRequestRecord[] = []
): DuplicateMatchCandidate[] {
  const cleanTitle = title.trim().toLowerCase();
  const queryTokens = tokenizeConcept(`${title} ${description}`);
  if (queryTokens.size === 0 && cleanTitle.length < 3) return [];

  const matches: DuplicateMatchCandidate[] = [];

  const scoreAgainst = (candidateTitle: string, candidateDesc: string): number => {
    const lowerCand = candidateTitle.trim().toLowerCase();
    if (cleanTitle && lowerCand === cleanTitle) return 100;
    const candTokens = tokenizeConcept(`${candidateTitle} ${candidateDesc}`);
    if (candTokens.size === 0 || queryTokens.size === 0) return 0;

    let overlap = 0;
    for (const tok of queryTokens) {
      if (candTokens.has(tok)) overlap += 1;
    }
    const unionSize = new Set([...queryTokens, ...candTokens]).size;
    let pct = Math.round((overlap / Math.max(1, unionSize)) * 100);

    // Boost exact phrase inclusion inside title
    if (cleanTitle.length >= 5 && (lowerCand.includes(cleanTitle) || cleanTitle.includes(lowerCand))) {
      pct = Math.max(pct, 78);
    } else {
      const titleTokens = tokenizeConcept(title);
      const candTitleTokens = tokenizeConcept(candidateTitle);
      let titleOverlap = 0;
      for (const t of titleTokens) {
        if (candTitleTokens.has(t)) titleOverlap += 1;
      }
      if (titleTokens.size > 0 && titleOverlap / titleTokens.size >= 0.65) {
        pct = Math.max(pct, 70);
      }
    }
    return Math.min(100, pct);
  };

  for (const item of ALL_FEATURE_LAB_ITEMS) {
    const sim = scoreAgainst(item.name, item.shortDescription);
    if (sim >= 30) {
      matches.push({
        id: item.id,
        source: 'catalog',
        name: item.name,
        category: item.category,
        status: item.defaultStatus,
        similarityPct: sim,
      });
    }
  }

  for (const req of existingRequests) {
    const sim = scoreAgainst(req.title, req.description);
    if (sim >= 30) {
      matches.push({
        id: req.id,
        source: 'request',
        name: req.title,
        category: req.category,
        status: req.status,
        similarityPct: sim,
      });
    }
  }

  return matches.sort((a, b) => b.similarityPct - a.similarityPct).slice(0, 6);
}

export const FEATURE_LAB_ROADMAP_PHASES = [
  {
    phase: 1,
    title: 'Phase 1: Core Stability, Auth Persistence & Edge Parity',
    focus: 'HMAC persistent sessions, Firebase Auth bridge, async message saving, CORS & Worker parity.',
    keyModules: ['AuthSessionEngine', 'WorkerDurableObject', 'RateLimiter', 'HealthTelemetry'],
  },
  {
    phase: 2,
    title: 'Phase 2: Core Messaging, Friends & Social Foundations',
    focus: 'Home landing with Add Friend, 1:1 DMs, Group DMs, Stories, Timeline Feed & Constellation.',
    keyModules: ['DirectMessaging', 'GroupChat', 'HomeFriendPanel', 'StoriesStatus', 'SocialFeed'],
  },
  {
    phase: 3,
    title: 'Phase 3: Communities, Moderation, Voice, Video & Events',
    focus: 'Server RBAC, Holo Rooms, WebRTC Voice/Video Audio fix, Community Map, Events & AutoMod.',
    keyModules: ['ServerStudio', 'WebRTCCallEngine', 'HoloRooms', 'AutoModAudit', 'NoCodeBots'],
  },
  {
    phase: 4,
    title: 'Phase 4: Gaming, Tournaments, Arcade, Clans & Rewards',
    focus: '4 playable Arcade games + Leaderboard, Bracket Tournaments, Watch Parties, Clans & Missions.',
    keyModules: ['NexoraArcade', 'TournamentBrackets', 'WatchPartySync', 'ClanRegistry', 'MissionsXP'],
  },
  {
    phase: 5,
    title: 'Phase 5: AI Gateway, EduAI, Companion & Creator Studio',
    focus: 'Honest GEMINI_API_KEY guard, EduAI Tutor, AI Companion, Consent Meeting Notes & Creator Portfolios.',
    keyModules: ['GeminiServerGateway', 'EduAiTutor', 'AiCompanion', 'ConsentNotes', 'CreatorStudio'],
  },
  {
    phase: 6,
    title: 'Phase 6: Marketplace, Topup, Auctions, Wallet & Collectibles',
    focus: '520+ Cosmetics, Free Fire Topup, Auction House, Gift Center, Nitro Tiers & Trading Cards.',
    keyModules: ['MegaStore520', 'TopupMarketplace', 'AuctionHouse', 'NexoraWallet', 'TradingCards'],
  },
  {
    phase: 7,
    title: 'Phase 7: Productivity, NEXORA Cloud, Mini Apps & Search',
    focus: 'Mini App Store + built-in tools, NEXORA OS, Collab Workspaces, Cloud Quotas, Calendar & Ctrl+K.',
    keyModules: ['MiniAppStore', 'NexoraCloudDrive', 'CollabWorkspaces', 'SmartCalendar', 'GlobalSearch'],
  },
  {
    phase: 8,
    title: 'Phase 8: Virtual Worlds, NEXORA City, Avatar World & Fashion',
    focus: 'NEXORA Universe Galaxy, 6 NEXORA City Districts, Avatar World Wardrobe & Light/Dark Themes.',
    keyModules: ['NexoraUniverse', 'NexoraCityDistricts', 'AvatarWorldStudio', 'ThemeLightDarkShell'],
  },
  {
    phase: 9,
    title: 'Phase 9: Developer Ecosystem, APIs, Webhooks & Integrations',
    focus: 'Hashed API Keys, SSRF-Safe Webhooks, Feature Lab Governance & External Service Adapters.',
    keyModules: ['DeveloperHub', 'SsrfWebhookGuard', 'FeatureLabEngine', 'IntegrationAdapters'],
  },
  {
    phase: 10,
    title: 'Phase 10: Security, Analytics, Support, Localization & R&D',
    focus: '2FA TOTP, Audit Trails, Real DB Owner Analytics, Maintenance Gate, Backups & WebGPU/Passkey R&D.',
    keyModules: ['SecurityCenter2FA', 'OwnerAnalytics', 'SupportCenter', 'BackupRestore', 'ExperimentalRnD'],
  },
] as const;

export const FEATURE_LAB_INTEGRATIONS_MATRIX = [
  {
    name: 'Cloudflare Workers + Durable Objects',
    category: 'Backend Runtime & Edge State',
    pricing: 'Free Tier (100k req/day) / Paid Workers ($5+/mo)',
    envVars: ['SESSION_SECRET'],
    purpose: 'Hosts production API routes, WebSocket hub, and Durable Object persistence globally.',
    whenMissing: 'Runs cleanly via Express Node server locally.',
  },
  {
    name: 'Firebase Authentication (Optional)',
    category: 'Google Sign-In & Social Identity',
    pricing: 'Free Spark Tier',
    envVars: ['VITE_FIREBASE_*', 'FIREBASE_PROJECT_ID'],
    purpose: 'Optional Google Sign-In verified server-side via JWKS signatures alongside native email/password.',
    whenMissing: 'Native email/password & PBKDF2 + 2FA login operates 100% independently.',
  },
  {
    name: 'Google Gemini AI API',
    category: 'AI Companion, EduAI, Translate, Meeting Notes',
    pricing: 'Free Tier (Rate-limited) / Pay-as-you-go Paid Tier',
    envVars: ['GEMINI_API_KEY'],
    purpose: 'Powers live server-side AI text tutoring, summarization, creative briefs, and message translation.',
    whenMissing: 'Returns explicit 503 NOT CONFIGURED banner; zero fake/simulated AI responses.',
  },
  {
    name: 'Web Push VAPID Keys',
    category: 'Background Lock-Screen Push Alerts',
    pricing: '100% Free (Self-Generated Elliptic Curve Keys)',
    envVars: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'],
    purpose: 'Authorizes browser PushManager background notifications even when app tab is closed.',
    whenMissing: 'In-app WebSocket alerts and subscription registration work cleanly; reports VAPID NOT CONFIGURED.',
  },
  {
    name: 'WebRTC STUN / TURN Relay',
    category: 'Voice & Video NAT Traversal',
    pricing: 'STUN: Free (Google) | TURN: Paid/Self-Hosted Coturn or Metered Cloudflare Calls',
    envVars: ['TURN_URLS', 'TURN_USERNAME', 'TURN_CREDENTIAL'],
    purpose: 'Relays encrypted voice/video traffic across strict corporate/cellular symmetric NAT networks.',
    whenMissing: 'Uses public STUN servers directly (works on standard Wi-Fi/P2P networks).',
  },
  {
    name: 'Free Fire Topup Partner API',
    category: 'Automated Game Recharge Dispatch',
    pricing: 'Merchant Wholesale Contract',
    envVars: ['TOPUP_SUPPLIER_API_URL', 'TOPUP_SUPPLIER_API_KEY'],
    purpose: 'Automates UID verification and instant diamond fulfillment after payment approval.',
    whenMissing: 'Manual bKash verification (01320355950) & Owner manual dispatch operate normally.',
  },
  {
    name: 'Cloudflare R2 / Stripe / Resend Email',
    category: 'Future Scale Binary Storage / Cards / Transactional Mail',
    pricing: 'R2 Free 10GB/mo | Stripe % per tx | Resend Free 3k emails/mo',
    envVars: ['R2_BUCKET', 'STRIPE_SECRET_KEY', 'RESEND_API_KEY'],
    purpose: 'Optional external expansion hooks for multi-GB blobs, card checkout, and automated email receipts.',
    whenMissing: 'Explicitly marked NOT CONFIGURED until keys provided; zero fake claims.',
  },
] as const;

export const FEATURE_LAB_DEPENDENCY_MAP = [
  { module: 'Auth & Session Core', dependsOn: ['WebCrypto HMAC/PBKDF2', 'DB Adapter'], unlocks: ['Every Protected Module'] },
  { module: 'Social & Block Shield', dependsOn: ['Auth Core'], unlocks: ['DMs', 'Group Chats', 'Gifts', 'Trading Cards', 'Cloud Sharing'] },
  { module: 'WebRTC Voice & Video', dependsOn: ['WebSocket Hub', 'ICE STUN/TURN API'], unlocks: ['1:1 Calls', 'Voice Lounges', 'Video Stage', 'Screen Share'] },
  { module: 'NEXORA Wallet & Economy', dependsOn: ['Auth Core', 'Owner Verification'], unlocks: ['520+ Store', 'Topup', 'Tournaments', 'Auctions', 'Gifts', 'Nitro'] },
  { module: 'AI Studio & Bots', dependsOn: ['Gemini Proxy (optional)', 'Server Messaging'], unlocks: ['EduAI', 'Companion', 'Consent Notes', 'Bot Auto-Replies'] },
  { module: 'Feature Lab & Governance', dependsOn: ['Owner RBAC', 'Catalog + Overrides DB'], unlocks: ['1,200+ Catalogue', 'Duplicate Detector', 'Feature Flags', 'Backups'] },
] as const;

export const FEATURE_LAB_SECURITY_CHECKLIST = [
  'All password hashes use WebCrypto PBKDF2 with unique per-user cryptographic salts.',
  'Session cookies use HttpOnly + SameSite + HMAC-SHA256 verification and survive page/browser restarts.',
  '2FA TOTP uses RFC 6238 HMAC-SHA1 with SHA-256 hashed single-use recovery backup codes.',
  'All /api/owner/* endpoints verify server-side verifiedOwnerIds — never trusting client-side role flags.',
  'Developer API keys (nxr_live_*) are shown once and stored strictly as SHA-256 hashes.',
  'Outbound webhooks enforce strict HTTPS-only SSRF guards blocking localhost, 127.0.0.1, ::1, and RFC1918 LAN IPs.',
  'Bidirectional block enforcement blocks DMs, gifts, file sharing, card trades, and search leakage.',
  'Global sliding-window rate limiting guards login, registration, AI calls, friend requests, and payment submissions.',
  'API keys (GEMINI_API_KEY, VAPID_PRIVATE_KEY, TURN_CREDENTIAL) stay strictly server-side — never bundled into browser JS.',
  'JSON backup/restore runs strictly inside Owner RBAC using non-destructive migrateDatabase() hydration.',
] as const;

export const FEATURE_LAB_DB_MIGRATION_PLAN = [
  '1. Pre-Migration Snapshot: Owner exports JSON snapshot via GET /api/owner/backup before schema upgrades.',
  '2. Additive Hydration: migrateDatabase() preserves 100% of existing users, balances, messages, friendships, and servers.',
  '3. New Collections Initialized Safely: featureLabOverrides, featureLabBookmarks, featureLabRequests, featureLabHistory, cityCheckIns, avatarWorldsByUser, automationRules.',
  '4. Zero Breaking Mutators: All legacy fields (nexoraId, balanceBdt, ownedStoreItemIds, topupOrders) remain untouched.',
  '5. Dual-Runtime Compatibility: Identical schema types and route handlers run cleanly on Express JSON store and Cloudflare Durable Object storage.',
] as const;

export const FEATURE_LAB_TESTING_REPORT = [
  'Build & Bundle Verification: Vite client bundle (`npm run build`), TypeScript strict check (`tsc --noEmit`), and Cloudflare Worker ESM bundle (`esbuild src/worker.ts`) verified zero errors.',
  'Catalog Integrity Check: Verified 60 exact categories × 20 unique features = 1,200 distinct entries with zero duplicate names.',
  'Live E2E Multi-User Verification: Verified auth registration, HMAC sessions, friend request accept, public/private server isolation, AI Bot DB replies, Cloud sharing + search, Tournaments, Arcade, Watch Party, Auctions, Mini App Owner approval, Gifts, AI Notes consent enforcement, Dev SSRF webhook block, Maintenance 503 gate, Feature Flag 403 gate, Backup & Restore.',
  'External Secrets Honesty Audit: Verified missing/placeholder GEMINI_API_KEY, VAPID keys, TURN credentials, and Topup supplier keys return accurate NOT CONFIGURED states rather than crashing or faking success.',
] as const;

export const FEATURE_LAB_DEPLOYMENT_GUIDE = [
  '1. Configure Environment / Cloudflare Secrets: Set SESSION_SECRET, optional GEMINI_API_KEY, VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY, TURN_URLS/USERNAME/CREDENTIAL, and FIREBASE_PROJECT_ID.',
  '2. Verify Pre-Deploy Build: Run `npm run lint` and `npm run build` plus Cloudflare Worker bundle verification.',
  '3. Deploy Cloudflare Worker & Assets: Run `npx wrangler deploy` ensuring Durable Object migration `NexoraHub` remains bound to preserve persistent edge state.',
  '4. Post-Deploy Owner Verification: Open Owner Dashboard -> Governance & Health to confirm integration status badges, export an initial JSON backup, and test Feature Lab controls.',
] as const;
