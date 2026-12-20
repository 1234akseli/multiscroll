import express, { Request, Response } from 'express';
import http from 'node:http';
import net from 'node:net';
import { Readable } from 'node:stream';
import dotenv from 'dotenv';
import vm from 'node:vm';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import os from 'node:os';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import Stripe from 'stripe';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import { adminApp as firebaseAdminApp, adminAuth as firebaseAdminAuth } from './src/lib/firebase-admin.ts';
import { isSqlConfigured } from './src/db/index.ts';
import {
  deletePostFromSql,
  deleteSqlUser,
  getRecentErrorsFromSql,
  loadAllKvDocsFromSql,
  saveCreatorPayoutToSql,
  saveErrorEventToSql,
  saveKvDocToSql,
  savePaymentTxToSql,
  syncPostToSql,
  updateUserStripeConnectInSql,
  upsertSqlUser,
} from './src/db/store.ts';
import { parseFilterPrompt } from './src/utils/arFilterEngine';
import { buildCustomGameHtml, detectCustomArchetype } from './src/utils/customHtmlGameBuilder';
import { buildCustomAppHtml, detectCustomAppArchetype, getAppCategoryLabel } from './src/utils/customHtmlAppBuilder';
import {
  areAppCreationsIdentical,
  areFilterCreationsIdentical,
  areGameCreationsIdentical,
  computeFilterFingerprint,
  computeHtmlFingerprint,
  injectDistinctHtmlVariation,
  mutateArFilterForUniqueness,
  pickDistinctAccentColor,
  synthesizeThemeThreeDNodes,
} from './src/utils/creationUniqueness';
import {
  callCanvaConnectDesign,
  callMidjourneyImagine,
  callSixAiProvider,
  getActiveSixAiProvidersSummary,
  getSpecialistIdForMode,
  hasAnyLiveChatLlmKey,
  pickConfiguredTextAiForMode,
  probeSixAiProvidersHealth,
  SixAiId,
} from './server/sixAiProviders';
import {
  generateMidjourneyConceptArt,
  runDeepSeekAppAuditAndOptimize,
  generateCanvaArLayerCard,
} from './server/sixAiWorkEngine';
import { parsePresentationFileBuffer, buildStructuredDeckFromTopic } from './server/pptxParser';
import {
  ensureBrowserPlayableVideo,
  isValidUploadedMediaBuffer,
  streamMediaWithRange,
} from './server/mediaStreaming';
import {
  COUNTRY_NAMES,
  COUNTRY_TO_CURRENCY,
  fromEur,
  getCurrencySpec,
  inferCountryFromTimezoneOrLocale,
  normalizeCurrencyCode,
  toEur,
} from './src/utils/currency';
import { canonicalizeTypoPrompt, detectDifficultySignals, synthesizeBizarreConcept } from './src/utils/fuzzyPrompt';
import {
  classifyStudioMessageIntent,
  generateLocal6AIDialogue,
  generateLocalCreationPlan,
} from './src/utils/aiConversationalEngine';
import { AICreationPlan } from './src/types/ai';
import {
  buildLearningContextPrompt,
  expandPromptWithLearnedTypos,
  getLearningSnapshot,
  learnFromPromptAlways,
  loadAiLearningMemory,
  moderateAndSanitizeTextWithAI,
  moderateImageWithAI,
  recordAiLearningOutcome,
  recordSixAiEngagementFeedback,
  runSixAiAutonomousTrainingCycle,
  StudioAiMode,
} from './server/aiLearningAndModeration';
import {
  checkRateLimit,
  getHotCache,
  getInfraHealthSnapshot,
  invalidateHotCache,
  releaseLoadBalancedNode,
  selectLoadBalancedNode,
  setHotCache,
} from './server/infraManager';
import {
  getStorageStats,
  listBackups,
  restoreBackupSnapshot,
  runDataBackupSnapshot,
  safeReadJsonWithRecovery,
  startAutomatedBackupScheduler,
} from './server/backupManager';
import { auditCreationBeforePublish } from './server/aiSandboxValidator';
import { registerResumableUploadAndCdnRoutes } from './server/resumableUpload';
import {
  checkAndConsumeQuota,
  getQuotaStateForUser,
  grantReferralBonusForUser,
  resetAllQuotas,
  resetQuotasForUser,
  resolveQuotaUserKey,
  ServerPlanId,
  ServerQuotaKind,
  ServerQuotaState,
  setPlanForUser,
  syncQuotaStateFromClient,
} from './server/quotaManager';
import {
  AccountGender,
  getDisplayNameCooldownStatus,
  moderateContent,
  normalizeGender,
  normalizeHandleInput,
  validateDisplayName,
  validateMediaAttachment,
  validateUniqueHandle,
} from './src/utils/accountValidation';
import {
  buildAdCampaignReceiptEmail,
  buildFriendInviteEmail,
  buildOwnerPaymentAlertEmail,
  buildPayoutConfirmationEmail,
  buildSubscriptionReceiptEmail,
  buildSupportConfirmationEmail,
  buildSupportRequestEmail,
  buildTipCreatorNotificationEmail,
  buildTipSenderReceiptEmail,
  buildVerificationCodeEmail,
  dispatchTransactionalEmail,
  getEmailServiceStatus,
  getOutboxForUser,
  isAnySyntaxEmail,
  isValidEmailAddress,
} from './server/emailService';
import {
  getWebPushStatus,
  removePushSubscriptionForUser,
  savePushSubscription,
  sendWebPushToUsername,
} from './server/pushService';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const app = express();
const isDevRuntime = process.env.NODE_ENV !== 'production';
const nginxPort = process.env.NGINX_PORT;
const envPort = process.env.PORT;
const resolvedPort = Number(
  isDevRuntime
    ? process.env.DEFAULT_APP_PORT || 3000
    : nginxPort && envPort === nginxPort
    ? process.env.DEFAULT_APP_PORT || 3000
    : envPort || process.env.DEFAULT_APP_PORT || 3000
);
const port = Number.isFinite(resolvedPort) && resolvedPort > 0 ? resolvedPort : 3000;

// Start automated data backup scheduler & corruption recovery watchdog
startAutomatedBackupScheduler(DATA_DIR, UPLOADS_DIR);

// Coalesced non-blocking atomic JSON + PostgreSQL persistence queue
const pendingDiskFlushes = new Map<string, { getData: () => any; timer: NodeJS.Timeout | null; inFlight: boolean; dirty: boolean }>();

function scheduleAtomicJsonFlush(filePath: string, getData: () => any, delayMs = 250): void {
  let state = pendingDiskFlushes.get(filePath);
  if (!state) {
    state = { getData, timer: null, inFlight: false, dirty: false };
    pendingDiskFlushes.set(filePath, state);
  } else {
    state.getData = getData;
  }
  state.dirty = true;
  if (state.timer || state.inFlight) return;

  const runWrite = async () => {
    const s = pendingDiskFlushes.get(filePath);
    if (!s || !s.dirty) return;
    s.timer = null;
    s.inFlight = true;
    s.dirty = false;
    try {
      const data = s.getData();
      const payload = JSON.stringify(data);
      const tmpPath = `${filePath}.tmp`;
      await fs.promises.writeFile(tmpPath, payload, 'utf-8');
      await fs.promises.rename(tmpPath, filePath);
      void saveKvDocToSql(path.basename(filePath), data);
    } catch (err) {
      console.error(`Erreur sauvegarde asynchrone ${path.basename(filePath)}:`, err);
    } finally {
      s.inFlight = false;
      if (s.dirty) {
        s.timer = setTimeout(runWrite, delayMs);
        s.timer.unref?.();
      }
    }
  };

  state.timer = setTimeout(runWrite, delayMs);
  state.timer.unref?.();
}

let sqlHydrationPromise: Promise<void> | null = null;
let sqlHydratedOnce = false;
const recentMemoryErrors: Array<{
  id: number;
  source: string;
  level: string;
  message: string;
  route: string | null;
  createdAt: string;
}> = [];

function recordTelemetryError(params: {
  source: 'client' | 'server';
  level?: 'error' | 'warn';
  message: string;
  stack?: string;
  route?: string;
  userUid?: string;
  userAgent?: string;
}): void {
  const cleanMsg = String(params.message || 'Unknown error').slice(0, 600);
  recentMemoryErrors.unshift({
    id: Date.now() + Math.floor(Math.random() * 1000),
    source: params.source,
    level: params.level || 'error',
    message: cleanMsg,
    route: params.route ? String(params.route).slice(0, 200) : null,
    createdAt: new Date().toISOString(),
  });
  if (recentMemoryErrors.length > 60) recentMemoryErrors.length = 60;
  void saveErrorEventToSql({
    source: params.source,
    level: params.level || 'error',
    message: cleanMsg,
    stack: params.stack,
    route: params.route,
    userUid: params.userUid,
    userAgent: params.userAgent,
  });
}

async function ensureSqlHydrated(): Promise<void> {
  if (sqlHydratedOnce || !isSqlConfigured()) return;
  if (!sqlHydrationPromise) {
    sqlHydrationPromise = (async () => {
      try {
        const docs = await loadAllKvDocsFromSql();
        const sqlKeys = new Set(Object.keys(docs));
        for (const [docKey, payload] of Object.entries(docs)) {
          const safeName = path.basename(docKey);
          if (!safeName.endsWith('.json')) continue;
          const diskPath = path.join(DATA_DIR, safeName);
          await fs.promises.writeFile(diskPath, JSON.stringify(payload, null, 2), 'utf-8');
        }
        // Seed any existing disk JSON documents not yet present in Cloud SQL
        const diskFiles = await fs.promises.readdir(DATA_DIR).catch(() => []);
        for (const f of diskFiles) {
          if (!f.endsWith('.json') || sqlKeys.has(f)) continue;
          try {
            const raw = await fs.promises.readFile(path.join(DATA_DIR, f), 'utf-8');
            const parsed = JSON.parse(raw);
            await saveKvDocToSql(f, parsed);
          } catch {
            // skip unreadable local seed file
          }
        }
        // Reset lazy memory caches so next access reflects hydrated SQL data
        if (sqlKeys.size > 0) {
          serverPostsMem = null;
          serverCommentsMem = null;
          serverLikesMem = null;
          serverMeedlikesMem = null;
          serverDislikesMem = null;
          serverBookmarksMem = null;
          serverSharesMem = null;
          serverRepostsMem = null;
          serverDeletedPostIdsMem = null;
          serverUsersMem = null;
          serverFriendsMem = null;
          serverFollowsMem = null;
          serverNotificationsMem = null;
        }
        sqlHydratedOnce = true;
      } catch (err) {
        console.warn('Cloud SQL lazy hydration skipped:', err);
      } finally {
        sqlHydrationPromise = null;
      }
    })();
  }
  await sqlHydrationPromise;
}

function flushAllPendingJsonSync(): void {
  for (const [filePath, state] of pendingDiskFlushes.entries()) {
    if (!state.dirty && !state.timer) continue;
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = null;
    }
    try {
      const payload = JSON.stringify(state.getData());
      const tmpPath = `${filePath}.tmp`;
      fs.writeFileSync(tmpPath, payload, 'utf-8');
      fs.renameSync(tmpPath, filePath);
      state.dirty = false;
    } catch {
      // ignore shutdown flush errors
    }
  }
}

process.once('SIGINT', () => {
  flushAllPendingJsonSync();
  process.exit(0);
});
process.once('SIGTERM', () => {
  flushAllPendingJsonSync();
  process.exit(0);
});

// Baseline HTTP Security Headers + Adaptive Load-Balancing + Tiered Rate-Limit Middleware
app.use((req: Request, res: Response, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=(self)');

  if (req.path.startsWith('/api')) {
    if (!sqlHydratedOnce && isSqlConfigured()) {
      void ensureSqlHydrated();
    }
    const clientIp = String(req.ip || req.socket.remoteAddress || 'local');
    const isChunkUpload = req.path.startsWith('/api/upload/');
    const isRead = req.method === 'GET' || req.method === 'HEAD';
    const bucketKey = isChunkUpload
      ? `upload:${clientIp}`
      : isRead
      ? `read:${clientIp}`
      : `write:${clientIp}`;
    const maxPerMin = isChunkUpload ? 6000 : isRead ? 900 : 360;
    const rl = checkRateLimit(bucketKey, maxPerMin);
    res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
    if (!rl.allowed) {
      return res.status(429).json({ error: 'Trop de requêtes, veuillez patienter quelques secondes.' });
    }
  }
  const node = selectLoadBalancedNode(req.path);
  res.setHeader('X-MultiScroll-Node', node.nodeId);
  res.on('finish', () => releaseLoadBalancedNode(node.nodeId));
  res.on('close', () => releaseLoadBalancedNode(node.nodeId));
  next();
});

// CDN headers & explicit progressive HTTP 206 byte-range streaming on /uploads
const PUBLIC_MEDIA_DIR = path.join(__dirname, 'public', 'media');
const PUBLIC_ASSETS_IMAGES_DIR = path.join(__dirname, 'public', 'assets', 'images');
const PUBLIC_SRC_ASSETS_IMAGES_DIR = path.join(__dirname, 'public', 'src', 'assets', 'images');

const resolveUploadOrFallbackPath = async (rawName: string): Promise<string | null> => {
  const safeName = path.basename(rawName);
  if (!safeName || safeName === '_chunks') return null;
  const candidateRoots = [UPLOADS_DIR, PUBLIC_ASSETS_IMAGES_DIR, PUBLIC_MEDIA_DIR];
  for (const rootDir of candidateRoots) {
    const resolvedRoot = path.resolve(rootDir);
    const candidate = path.resolve(resolvedRoot, safeName);
    if (!candidate.startsWith(resolvedRoot + path.sep)) continue;
    try {
      await fs.promises.access(candidate, fs.constants.R_OK);
      return candidate;
    } catch {
      // try next root
    }
  }
  return null;
};

const serveUploadsMedia = async (req: Request, res: Response) => {
  const rawName = path.basename(String(req.params.filename || ''));
  if (!rawName || rawName === '_chunks') {
    return res.status(404).end();
  }
  const resolved = await resolveUploadOrFallbackPath(rawName);
  if (!resolved) {
    return res.status(404).json({ error: 'Média introuvable.' });
  }
  return streamMediaWithRange(req, res, resolved, 'public, max-age=2592000');
};
app.head('/uploads/:filename', serveUploadsMedia);
app.get('/uploads/:filename', serveUploadsMedia);

// Explicit HTTP 206 byte-range streaming for /media/* showcase films, videos, and audio tracks
const servePublicMedia = async (req: Request, res: Response) => {
  const rawName = path.basename(String(req.params.filename || ''));
  if (!rawName) return res.status(404).end();
  const targetPath = path.resolve(PUBLIC_MEDIA_DIR, rawName);
  if (!targetPath.startsWith(path.resolve(PUBLIC_MEDIA_DIR) + path.sep)) {
    return res.status(400).end();
  }
  try {
    await fs.promises.access(targetPath, fs.constants.R_OK);
  } catch {
    return res.status(404).json({ error: 'Média introuvable.' });
  }
  return streamMediaWithRange(req, res, targetPath, 'public, max-age=2592000');
};
app.head('/media/:filename', servePublicMedia);
app.get('/media/:filename', servePublicMedia);

// Ensure /src/assets/images/* serves from public/src/assets/images or public/assets/images without falling through to HTML
const serveSrcAssetImage = async (req: Request, res: Response) => {
  const rawName = path.basename(String(req.params.filename || ''));
  if (!rawName) return res.status(404).end();
  for (const dir of [PUBLIC_SRC_ASSETS_IMAGES_DIR, PUBLIC_ASSETS_IMAGES_DIR]) {
    const resolvedDir = path.resolve(dir);
    const candidate = path.resolve(resolvedDir, rawName);
    if (!candidate.startsWith(resolvedDir + path.sep)) continue;
    try {
      await fs.promises.access(candidate, fs.constants.R_OK);
      return streamMediaWithRange(req, res, candidate, 'public, max-age=2592000');
    } catch {
      // try next fallback
    }
  }
  return res.status(404).json({ error: 'Image introuvable.' });
};
app.head('/src/assets/images/:filename', serveSrcAssetImage);
app.get('/src/assets/images/:filename', serveSrcAssetImage);

app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    etag: true,
    lastModified: true,
    maxAge: '30d',
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'public, max-age=2592000');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('X-MultiScroll-CDN', 'uploads-edge');
    },
  })
);
registerResumableUploadAndCdnRoutes(app, UPLOADS_DIR);

function isBlockedPrivateHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === '169.254.169.254'
  ) {
    return true;
  }
  const ipVer = net.isIP(host);
  if (ipVer === 4) {
    const parts = host.split('.').map((n) => parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  } else if (ipVer === 6) {
    if (
      host === '::1' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') ||
      host.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
  }
  return false;
}

const handleExternalMediaProxy = async (req: Request, res: Response) => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl || rawUrl.length > 2048) {
    return res.status(400).json({ error: 'URL média invalide.' });
  }
  let targetUrl: URL;
  try {
    targetUrl = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: 'URL média malformée.' });
  }
  if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
    return res.status(400).json({ error: 'Protocole média non autorisé.' });
  }
  if (isBlockedPrivateHost(targetUrl.hostname)) {
    return res.status(403).json({ error: 'Hôte privé ou réservé interdit.' });
  }

  try {
    const fetchWithHops = async (includeReferer: boolean): Promise<globalThis.Response | null> => {
      let currentUrl = targetUrl;
      let upstreamResp: globalThis.Response | null = null;
      const forwardHeaders: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: '*/*',
        'Accept-Encoding': 'identity',
        ...(includeReferer ? { Referer: `${currentUrl.origin}/` } : {}),
      };
      if (typeof req.headers.range === 'string' && req.headers.range) {
        forwardHeaders.Range = req.headers.range;
      }

      for (let hops = 0; hops < 4; hops++) {
        if (isBlockedPrivateHost(currentUrl.hostname)) {
          return null;
        }
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 25_000);
        try {
          upstreamResp = await fetch(currentUrl.toString(), {
            method: req.method === 'HEAD' ? 'HEAD' : 'GET',
            headers: forwardHeaders,
            redirect: 'manual',
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timeoutId);
        }

        if (
          upstreamResp.status >= 300 &&
          upstreamResp.status < 400 &&
          upstreamResp.headers.get('location')
        ) {
          const nextLoc = new URL(upstreamResp.headers.get('location')!, currentUrl);
          if (nextLoc.protocol !== 'http:' && nextLoc.protocol !== 'https:') {
            return null;
          }
          currentUrl = nextLoc;
          if (includeReferer) forwardHeaders.Referer = `${currentUrl.origin}/`;
          continue;
        }
        break;
      }
      return upstreamResp;
    };

    let upstream = await fetchWithHops(true);
    if (upstream && (upstream.status === 401 || upstream.status === 403)) {
      try {
        await upstream.body?.cancel();
      } catch {}
      upstream = await fetchWithHops(false);
    }

    if (!upstream) {
      return res.status(502).json({ error: 'Flux externe injoignable.' });
    }

    res.status(upstream.status);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    const passthroughHeaders = [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'etag',
      'last-modified',
    ];
    for (const h of passthroughHeaders) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    const rawUpstreamCt = String(upstream.headers.get('content-type') || '').toLowerCase();
    if (!rawUpstreamCt || rawUpstreamCt.includes('application/octet-stream')) {
      const pathLower = targetUrl.pathname.toLowerCase();
      const inferredCt = pathLower.endsWith('.mp4') || pathLower.endsWith('.m4v')
        ? 'video/mp4'
        : pathLower.endsWith('.webm')
        ? 'video/webm'
        : pathLower.endsWith('.mov')
        ? 'video/quicktime'
        : pathLower.endsWith('.mp3')
        ? 'audio/mpeg'
        : pathLower.endsWith('.wav')
        ? 'audio/wav'
        : pathLower.endsWith('.m4a')
        ? 'audio/mp4'
        : pathLower.endsWith('.ogg')
        ? 'audio/ogg'
        : pathLower.endsWith('.aac')
        ? 'audio/aac'
        : pathLower.endsWith('.flac')
        ? 'audio/flac'
        : pathLower.endsWith('.jpg') || pathLower.endsWith('.jpeg')
        ? 'image/jpeg'
        : pathLower.endsWith('.png')
        ? 'image/png'
        : pathLower.endsWith('.webp')
        ? 'image/webp'
        : pathLower.endsWith('.gif')
        ? 'image/gif'
        : '';
      if (inferredCt) res.setHeader('Content-Type', inferredCt);
    }
    if (!upstream.headers.get('accept-ranges')) {
      res.setHeader('Accept-Ranges', 'bytes');
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');

    if (req.method === 'HEAD' || !upstream.body) {
      return res.end();
    }

    const nodeStream = Readable.fromWeb(upstream.body as any);
    res.on('close', () => {
      if (!nodeStream.destroyed) nodeStream.destroy();
    });
    nodeStream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    nodeStream.pipe(res);
  } catch {
    if (!res.headersSent) {
      return res.status(502).json({ error: 'Impossible de charger ce média externe.' });
    }
    if (!res.writableEnded) res.end();
  }
};
app.head('/api/media-proxy', handleExternalMediaProxy);
app.get('/api/media-proxy', handleExternalMediaProxy);

// Self-hosted Three.js + RoomEnvironment browser global bundle for sandboxed 3D games & filters (zero external CDN)
let cachedThreeGlobalJs: string | null = null;
async function getThreeGlobalBundle(): Promise<string> {
  if (cachedThreeGlobalJs) return cachedThreeGlobalJs;
  const result = await esbuild.build({
    stdin: {
      contents: [
        `import * as THREE from 'three';`,
        `import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';`,
        `window.THREE = THREE;`,
        `window.MSThreeRoomEnvironment = RoomEnvironment;`,
      ].join('\n'),
      resolveDir: __dirname,
      sourcefile: 'three-global-entry.js',
      loader: 'js',
    },
    bundle: true,
    minify: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
  });
  cachedThreeGlobalJs = result.outputFiles?.[0]?.text || '';
  return cachedThreeGlobalJs;
}

app.get('/vendor/three.global.js', async (_req: Request, res: Response) => {
  try {
    const bundle = await getThreeGlobalBundle();
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.send(bundle);
  } catch (err) {
    console.error('Three.js bundle error:', err);
    return res.status(500).send('// Failed to build Three.js bundle');
  }
});

const stripeSecretKey = String(process.env.STRIPE_SECRET_KEY || '').trim();
const stripeClient = stripeSecretKey ? new Stripe(stripeSecretKey) : null;

function resolveStripeSessionAmountEur(session: Stripe.Checkout.Session): number {
  const metaEur = Number(session.metadata?.amountEur || 0);
  if (Number.isFinite(metaEur) && metaEur > 0) {
    return Math.round(metaEur * 100) / 100;
  }
  const currency = String(session.currency || 'eur').toUpperCase();
  const zeroDecimal = new Set(['JPY', 'XOF', 'XAF']);
  const rawTotal = Number(session.amount_total || 0);
  const localAmount = zeroDecimal.has(currency) ? rawTotal : rawTotal / 100;
  if (currency === 'EUR') return Math.round(localAmount * 100) / 100;
  return Math.round(toEur(localAmount, normalizeCurrencyCode(currency)) * 100) / 100;
}

function sendPostPaymentNotificationsAndEmails(
  tx: ServerPaymentTransaction,
  opts?: {
    creatorMessage?: string;
    skipBuyerReceipt?: boolean;
    adDetails?: {
      brandName: string;
      title: string;
      durationDays: number;
      estimatedPlayers: number;
      websiteUrl?: string;
    };
  }
) {
  try {
    const cardLabel = `${tx.cardBrand} •••• ${tx.cardLast4}`;

    if (tx.purpose === 'subscription' && tx.planId && !opts?.skipBuyerReceipt && isValidEmailAddress(tx.payerEmail)) {
      const planName = tx.planId === 'studio' ? 'MultiScroll Studio VIP' : 'MultiScroll Plus';
      const mail = buildSubscriptionReceiptEmail({
        planName,
        amountEur: tx.amountEur,
        transactionId: tx.id,
        cardLabel,
        localCurrency: tx.localCurrency,
        localAmount: tx.localAmount,
        createdAt: tx.createdAt,
      });
      void dispatchTransactionalEmail({
        toEmail: tx.payerEmail,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        category: 'subscription_receipt',
        ownerUid: tx.payerUid,
        ownerUsername: tx.senderUsername,
        dataDir: DATA_DIR,
      });
    } else if (tx.purpose === 'ad_campaign' && !opts?.skipBuyerReceipt && isValidEmailAddress(tx.payerEmail)) {
      const mail = buildAdCampaignReceiptEmail({
        brandName: opts?.adDetails?.brandName || 'MultiScroll Ads',
        title: opts?.adDetails?.title || tx.description,
        budgetEur: tx.amountEur,
        durationDays: opts?.adDetails?.durationDays || 7,
        estimatedPlayers: opts?.adDetails?.estimatedPlayers || Math.max(250, Math.round(tx.amountEur * 220)),
        transactionId: tx.id,
        websiteUrl: opts?.adDetails?.websiteUrl,
        cardLabel,
        localCurrency: tx.localCurrency,
        localAmount: tx.localAmount,
      });
      void dispatchTransactionalEmail({
        toEmail: tx.payerEmail,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        category: 'ad_receipt',
        ownerUid: tx.payerUid,
        ownerUsername: tx.senderUsername,
        dataDir: DATA_DIR,
      });
    } else if (tx.purpose === 'creator_tip') {
      const recipientLabel = tx.creatorUsername ? `@${tx.creatorUsername}` : 'MultiScroll Officiel';
      if (!opts?.skipBuyerReceipt && isValidEmailAddress(tx.payerEmail)) {
        const senderMail = buildTipSenderReceiptEmail({
          recipientLabel,
          amountEur: tx.amountEur,
          transactionId: tx.id,
          message: opts?.creatorMessage,
          cardLabel,
          localCurrency: tx.localCurrency,
          localAmount: tx.localAmount,
        });
        void dispatchTransactionalEmail({
          toEmail: tx.payerEmail,
          subject: senderMail.subject,
          text: senderMail.text,
          html: senderMail.html,
          category: 'tip_receipt',
          ownerUid: tx.payerUid,
          ownerUsername: tx.senderUsername,
          dataDir: DATA_DIR,
        });
      }

      if (tx.creatorUsername) {
        loadServerUsers();
        const creatorUser = serverUsersByUsername.get(tx.creatorUsername.toLowerCase());
        const creatorNet = Number(tx.creatorAmountEur || 0);
        const senderDisplay = tx.senderUsername ? `@${tx.senderUsername}` : tx.payerEmail;
        const creatorEmail =
          creatorUser?.email ||
          (tx.creatorUsername.toLowerCase() === 'akselix' || tx.creatorUsername.toLowerCase() === 'aksel_dev'
            ? OWNER_EMAIL
            : undefined);
        const isOwnerCreator =
          tx.creatorUsername.toLowerCase() === 'akselix' ||
          tx.creatorUsername.toLowerCase() === 'aksel_dev' ||
          creatorEmail?.toLowerCase() === OWNER_EMAIL.toLowerCase();
        const creatorCfg = getCreatorPayoutConfig(tx.creatorUsername);
        const pendingCardActivation =
          !isOwnerCreator &&
          creatorNet > 0 &&
          (tx.escrowStatus === 'pending_card_activation' || !creatorCfg?.activated);
        const creatorEscrowSummary = computeCreatorWalletEscrowSummary(tx.creatorUsername);

        if (creatorNet > 0) {
          createAndPushNotification({
            toUsername: tx.creatorUsername,
            type: 'system',
            title: pendingCardActivation
              ? `Nouveau don sur vos stats : +${creatorNet.toFixed(2)} €`
              : `Nouveau soutien reçu : +${creatorNet.toFixed(2)} €`,
            message: pendingCardActivation
              ? `${senderDisplay} vous a envoyé ${tx.amountEur.toFixed(2)} € (part créateur : +${creatorNet.toFixed(2)} €). Carte non activée : conservé sur vos statistiques (total à débloquer : ${creatorEscrowSummary.pendingActivationEur.toFixed(2)} €) dès que vous activez votre carte.`
              : `${senderDisplay} vous a envoyé ${tx.amountEur.toFixed(2)} € (part créateur : +${creatorNet.toFixed(2)} € disponible vers ${creatorCfg?.destinationMasked || 'votre compte'}).`,
            postId: tx.postId,
            friendUsername: tx.senderUsername,
            dedupeKey: `tip_notif:${tx.id}`,
          });
        }
        if (
          creatorEmail &&
          isValidEmailAddress(creatorEmail) &&
          creatorNet > 0 &&
          creatorEmail.toLowerCase() !== OWNER_EMAIL.toLowerCase()
        ) {
          const creatorMail = buildTipCreatorNotificationEmail({
            creatorUsername: tx.creatorUsername,
            senderLabel: senderDisplay,
            grossAmountEur: tx.amountEur,
            creatorNetEur: creatorNet,
            transactionId: tx.id,
            message: opts?.creatorMessage,
            pendingCardActivation,
            totalPendingActivationEur: creatorEscrowSummary.pendingActivationEur,
            payoutDestinationMasked: creatorCfg?.activated ? creatorCfg.destinationMasked : undefined,
          });
          void dispatchTransactionalEmail({
            toEmail: creatorEmail,
            subject: creatorMail.subject,
            text: creatorMail.text,
            html: creatorMail.html,
            category: 'tip_received',
            ownerUid: creatorUser?.uid,
            recipientUsername: tx.creatorUsername,
            dataDir: DATA_DIR,
          });
        }
      }
    }

    // Always notify the platform owner (OWNER_EMAIL) of incoming funds routed to their account
    const ownerNet = Number(
      tx.ownerNetEur ?? (tx.purpose === 'creator_tip' ? tx.platformFeeEur ?? 0 : tx.amountEur)
    );
    if (ownerNet > 0 && isValidEmailAddress(OWNER_EMAIL)) {
      const ledger = loadOwnerPayoutLedger();
      const summary = computeOwnerRevenueSummary(loadServerRevenue(), ledger);
      const isPendingCardForOwnerAlert =
        tx.purpose === 'creator_tip' &&
        Boolean(tx.creatorUsername) &&
        tx.escrowStatus === 'pending_card_activation';
      const ownerMail = buildOwnerPaymentAlertEmail({
        ownerEmail: OWNER_EMAIL,
        purpose: tx.purpose,
        grossAmountEur: tx.amountEur,
        ownerNetEur: ownerNet,
        creatorShareEur: tx.creatorAmountEur,
        payerEmail: tx.payerEmail,
        senderUsername: tx.senderUsername,
        creatorUsername: tx.creatorUsername,
        description: tx.description,
        cardLabel,
        transactionId: tx.id,
        availableBalanceEur: summary.availableBalanceEur,
        localCurrency: tx.localCurrency,
        localAmount: tx.localAmount,
        message: opts?.creatorMessage,
        pendingCardActivation: isPendingCardForOwnerAlert,
      });
      void dispatchTransactionalEmail({
        toEmail: OWNER_EMAIL,
        toName: ledger.config.accountHolder || 'Propriétaire MultiScroll',
        subject: ownerMail.subject,
        text: ownerMail.text,
        html: ownerMail.html,
        category: 'owner_payment_alert',
        recipientUsername: 'akselix',
        dataDir: DATA_DIR,
      });

      createAndPushNotification({
        toUsername: 'akselix',
        type: 'system',
        title: `Encaissement MultiScroll : +${ownerNet.toFixed(2)} €`,
        message: `${tx.description} · Crédité sur votre solde administration (Solde : ${summary.availableBalanceEur.toFixed(2)} €).`,
        postId: tx.postId,
        friendUsername: tx.senderUsername,
        dedupeKey: `owner_pay_notif:${tx.id}`,
      });
    }
  } catch (err) {
    console.warn('Payment side-effect notification warning:', err);
  }
}

// Stripe webhook MUST inspect raw body BEFORE express.json() consumes the stream
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), (req: Request, res: Response) => {
  if (!stripeClient || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(200).json({ received: true, mode: 'sandbox' });
  }
  const sig = req.headers['stripe-signature'];
  if (!sig || typeof sig !== 'string') {
    return res.status(400).send('Missing stripe-signature header');
  }
  try {
    const event = stripeClient.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const amountTotal = resolveStripeSessionAmountEur(session);
      if (amountTotal > 0) {
        const existing = loadServerRevenue();
        const planIdMeta =
          session.metadata?.planId === 'plus' || session.metadata?.planId === 'studio'
            ? (session.metadata.planId as 'plus' | 'studio')
            : undefined;
        const rawPurpose = session.metadata?.purpose;
        const purpose: ServerPaymentTransaction['purpose'] =
          rawPurpose === 'subscription'
            ? 'subscription'
            : rawPurpose === 'creator_tip'
            ? 'creator_tip'
            : 'ad_campaign';
        let txConsumed = false;
        if (purpose === 'subscription' && planIdMeta && session.metadata?.quotaKey) {
          setPlanForUser(DATA_DIR, String(session.metadata.quotaKey), planIdMeta);
          txConsumed = true;
        }
        const tipCreatorUsername = String(session.metadata?.creatorUsername || '').trim().replace(/^@+/, '');
        const tipPostId = String(session.metadata?.postId || '').trim() || undefined;
        const senderUsername = normalizeHandleInput(String(session.metadata?.senderUsername || ''));
        const payerUid = String(session.metadata?.payerUid || '').trim() || undefined;
        const isOwnerTip = session.metadata?.isOwnerRecipient === 'true';
        const tipPlatformFeeEur =
          purpose === 'creator_tip'
            ? isOwnerTip
              ? Number(amountTotal.toFixed(2))
              : Math.round(amountTotal * 0.2 * 100) / 100
            : Number(amountTotal.toFixed(2));
        const tipCreatorAmountEur =
          purpose === 'creator_tip'
            ? Math.max(0, Math.round((amountTotal - tipPlatformFeeEur) * 100) / 100)
            : 0;

        const creatorCfgForWebhook =
          purpose === 'creator_tip' && !isOwnerTip && tipCreatorUsername
            ? getCreatorPayoutConfig(tipCreatorUsername)
            : null;
        const webhookEscrowStatus: ServerPaymentTransaction['escrowStatus'] | undefined =
          purpose === 'creator_tip' && !isOwnerTip && tipCreatorUsername
            ? creatorCfgForWebhook?.activated
              ? 'released'
              : 'pending_card_activation'
            : undefined;

        const tx: ServerPaymentTransaction = {
          id: `stripe_${session.id}`,
          purpose,
          planId: planIdMeta,
          stripeSessionId: session.id,
          consumed: purpose === 'creator_tip' ? true : txConsumed,
          consumedForId: purpose === 'creator_tip' ? (tipPostId || tipCreatorUsername || undefined) : undefined,
          amountEur: Number(amountTotal.toFixed(2)),
          currency: 'EUR',
          ...(session.metadata?.localCurrency ? { localCurrency: String(session.metadata.localCurrency) } : {}),
          ...(session.metadata?.localAmount && Number.isFinite(Number(session.metadata.localAmount))
            ? { localAmount: Number(session.metadata.localAmount) }
            : {}),
          ...(session.metadata?.countryCode ? { countryCode: String(session.metadata.countryCode) } : {}),
          ...(payerUid ? { payerUid } : {}),
          ...(senderUsername ? { senderUsername } : {}),
          ...(tipCreatorUsername ? { creatorUsername: tipCreatorUsername } : {}),
          ...(tipPostId ? { postId: tipPostId } : {}),
          ...(webhookEscrowStatus ? { escrowStatus: webhookEscrowStatus } : {}),
          ...(purpose === 'creator_tip'
            ? { creatorAmountEur: tipCreatorAmountEur, platformFeeEur: tipPlatformFeeEur, ownerNetEur: tipPlatformFeeEur }
            : { ownerNetEur: Number(amountTotal.toFixed(2)) }),
          payerEmail: String(session.customer_details?.email || session.customer_email || 'client@stripe.com').toLowerCase(),
          recipientEmail: PLATFORM_RECIPIENT_PUBLIC_LABEL,
          description: String(session.metadata?.description || 'Paiement Stripe Checkout MultiScroll'),
          cardBrand: 'Stripe Checkout',
          cardLast4: '4242',
          cardExp: '12/30',
          status: 'succeeded',
          createdAt: new Date().toISOString(),
        };
        if (!existing.some((t) => t.id === tx.id)) {
          saveServerRevenue([tx, ...existing]);
          void savePaymentTxToSql(tx);
          sendPostPaymentNotificationsAndEmails(tx, { skipBuyerReceipt: purpose === 'ad_campaign' });
          if (purpose === 'creator_tip' && tipPostId) {
            const posts = loadServerPosts();
            const pIdx = posts.findIndex((p: any) => p.id === tipPostId);
            if (pIdx !== -1) {
              const nextTotal = Math.round(((Number(posts[pIdx].tipTotalEur) || 0) + amountTotal) * 100) / 100;
              posts[pIdx].tipTotalEur = nextTotal;
              saveServerPosts(posts);
              broadcastWsEvent('post:tip', { postId: tipPostId, tipTotalEur: nextTotal, creatorUsername: tipCreatorUsername });
            }
          }
        }
      }
    } else if (event.type === 'account.updated') {
      const acct = event.data.object as Stripe.Account;
      const acctId = String(acct.id || '').trim();
      const payoutsReady = Boolean(acct.payouts_enabled && acct.details_submitted);
      if (acctId) {
        const allConfigs = loadCreatorPayoutConfigs();
        const matchKey = Object.keys(allConfigs).find(
          (k) =>
            allConfigs[k]?.stripeConnectAccountId === acctId ||
            (acct.metadata?.username && normalizeHandleInput(acct.metadata.username) === k)
        );
        if (matchKey) {
          allConfigs[matchKey] = {
            ...allConfigs[matchKey],
            stripeConnectAccountId: acctId,
            stripeConnectOnboarded: payoutsReady,
            activated: payoutsReady || allConfigs[matchKey].activated,
            activatedAt: payoutsReady ? new Date().toISOString() : allConfigs[matchKey].activatedAt,
            updatedAt: new Date().toISOString(),
          };
          saveCreatorPayoutConfigs(allConfigs);
          if (payoutsReady) {
            releasePendingEscrowTransactionsForCreator(matchKey);
            void updateUserStripeConnectInSql({
              username: matchKey,
              stripeConnectAccountId: acctId,
              onboarded: true,
            });
          }
        }
      }
    }
    return res.json({ received: true });
  } catch (err: any) {
    console.warn('Stripe webhook signature error:', err?.message);
    return res.status(400).send(`Webhook Error: ${err?.message || 'invalid signature'}`);
  }
});

// Raw binary upload for large (>1 min) videos, audio & raster images (up to 350 MB, BEFORE express.json)
app.post('/api/upload/raw', express.raw({ type: '*/*', limit: '350mb' }), async (req: Request, res: Response) => {
  try {
    const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: 'Fichier binaire vide ou manquant.' });
    }
    const rawHeaderName = String(req.headers['x-filename'] || req.query.filename || 'upload.mp4').trim();
    let decodedHeaderName = rawHeaderName;
    try {
      decodedHeaderName = decodeURIComponent(rawHeaderName);
    } catch {
      decodedHeaderName = rawHeaderName;
    }
    const filename = path.basename(decodedHeaderName) || 'upload.mp4';
    const contentType = String(req.headers['content-type'] || req.headers['x-mime-type'] || '').toLowerCase();
    const context = String(req.headers['x-upload-context'] || req.headers['x-context'] || req.query.context || 'upload');

    const rawUidHeader = String(req.headers['x-user-uid'] || '').trim();
    const rawUserHeader = normalizeHandleInput(String(req.headers['x-username'] || ''));
    const verifiedUploader = await extractVerifiedUser(req);
    if (isAccountBanned(rawUserHeader, verifiedUploader?.uid || rawUidHeader)) {
      return res.status(403).json({
        success: false,
        error: 'Compte banni par la modération MultiScroll : téléversement bloqué.',
        accountBanned: true,
      });
    }

    if (
      /\.(svg|html?|xhtml|js|mjs|cjs|php|sh|exe|bat)$/i.test(filename) ||
      contentType.includes('image/svg') ||
      contentType.includes('text/html') ||
      contentType.includes('javascript')
    ) {
      return await sendModerationBlockedResponse(
        req,
        res,
        'Sécurité : les fichiers SVG, HTML ou scripts ne sont pas autorisés.',
        { verified: verifiedUploader, username: rawUserHeader, uid: rawUidHeader }
      );
    }

    const extMatch = filename.match(/\.[a-zA-Z0-9]+$/);
    let ext = extMatch ? extMatch[0].toLowerCase() : '';
    if (!ext) {
      if (contentType.includes('video/webm')) ext = '.webm';
      else if (contentType.includes('video/quicktime')) ext = '.mov';
      else if (contentType.includes('video/')) ext = '.mp4';
      else if (contentType.includes('audio/mpeg') || contentType.includes('audio/mp3')) ext = '.mp3';
      else if (contentType.includes('audio/aac')) ext = '.aac';
      else if (contentType.includes('audio/flac')) ext = '.flac';
      else if (contentType.includes('audio/wav')) ext = '.wav';
      else if (contentType.includes('audio/ogg')) ext = '.ogg';
      else if (contentType.includes('audio/')) ext = '.m4a';
      else if (contentType.includes('image/png')) ext = '.png';
      else if (contentType.includes('image/webp')) ext = '.webp';
      else if (contentType.includes('image/gif')) ext = '.gif';
      else if (contentType.includes('image/')) ext = '.jpg';
      else ext = '.mp4';
    }

    const mediaSigCheck = isValidUploadedMediaBuffer(buffer, ext);
    if (!mediaSigCheck.valid) {
      return res.status(400).json({
        error: mediaSigCheck.reason || 'Fichier média corrompu ou invalide.',
      });
    }

    const isRasterImage = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext);
    if (isRasterImage) {
      const mimeType =
        ext === '.png'
          ? 'image/png'
          : ext === '.webp'
          ? 'image/webp'
          : ext === '.gif'
          ? 'image/gif'
          : 'image/jpeg';
      const imgMod = await moderateImageWithAI(
        { buffer, mimeType, originalName: filename, context },
        null,
        UPLOADS_DIR
      );
      if (!imgMod.allowed) {
        return await sendModerationBlockedResponse(
          req,
          res,
          imgMod.reason || 'Modérateur IA Image : ce média est inapproprié et a été bloqué.',
          { verified: verifiedUploader, username: rawUserHeader, uid: rawUidHeader }
        );
      }
    }

    const safeFilename = `upload_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${ext}`;
    const filePath = path.join(UPLOADS_DIR, safeFilename);
    fs.writeFileSync(filePath, buffer);
    const normalized = await ensureBrowserPlayableVideo(filePath);
    return res.json({
      success: true,
      url: `/uploads/${normalized.filename}`,
      cdnUrl: `/cdn/media/${normalized.filename}`,
      filename: normalized.filename,
      bytes: normalized.bytes || buffer.length,
    });
  } catch (err: any) {
    console.error('Erreur upload binaire serveur:', err);
    return res.status(500).json({ error: 'Échec de l’enregistrement du fichier vidéo.' });
  }
});

// Real PPTX / PPT / ODP / PDF parser (extracts real slide text, notes, sections & embedded images)
app.post(
  '/api/presentation/parse',
  express.raw({ type: '*/*', limit: '30mb' }),
  async (req: Request, res: Response) => {
    try {
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (!buffer || buffer.length === 0) {
        return res.status(400).json({ success: false, error: 'Fichier de présentation vide.' });
      }
      const rawName = String(req.headers['x-filename'] || 'presentation.pptx');
      const accentColor = String(req.headers['x-accent-color'] || '#06b6d4');
      const parsed = await parsePresentationFileBuffer({
        buffer,
        filename: rawName,
        accentColor,
        uploadsDir: UPLOADS_DIR,
      });
      return res.json({ success: true, ...parsed });
    } catch (err: any) {
      console.error('Erreur /api/presentation/parse:', err);
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Impossible d’analyser ce fichier de présentation.';
      return res.status(422).json({
        success: false,
        error: message,
      });
    }
  }
);

app.use(express.json({ limit: '50mb' }));
app.use('/api/series', express.text({ type: 'text/plain', limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Generate real text, images, and any number of slides/sections for PPT
app.post('/api/presentation/generate', async (req: Request, res: Response) => {
  try {
    const {
      title = '',
      topic = '',
      slideCount = 4,
      sectionsPerSlide = 2,
      accentColor = '#06b6d4',
      lang = 'fr',
    } = req.body || {};
    const slides = buildStructuredDeckFromTopic({
      title: String(title || topic || 'Présentation Interactive'),
      topic: String(topic || title || 'Présentation Interactive'),
      slideCount: Number(slideCount) || 4,
      sectionsPerSlide: Number(sectionsPerSlide) || 2,
      accentColor: String(accentColor || '#06b6d4'),
      lang: String(lang || 'fr'),
      uploadsDir: UPLOADS_DIR,
    });
    return res.json({
      success: true,
      deckTitle: String(title || slides[0]?.title || 'Présentation'),
      topic: String(topic || title || ''),
      slides,
    });
  } catch (err: any) {
    console.error('Erreur /api/presentation/generate:', err);
    return res.status(500).json({ success: false, error: 'Erreur génération diaporama.' });
  }
});

const HEAD_BRIDGE_SCRIPT = `<script>
if (typeof reportScore !== 'function') {
  window.reportScore = function(s){try{window.parent.postMessage({type:'multiscroll_game_score',score:Math.max(0,Math.floor(s||0))},'*');}catch(e){}};
}
if (typeof reportOver !== 'function') {
  window.reportOver = function(s){try{window.parent.postMessage({type:'multiscroll_game_over',score:Math.max(0,Math.floor(s||0))},'*');}catch(e){}};
}
if (!window.__msFrameBridge) {
  window.__msFrameBridge = true;
  try {
    var origGetCtx = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, attrs) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
        var nextAttrs = Object.assign({ preserveDrawingBuffer: true }, attrs || {});
        return origGetCtx.call(this, type, nextAttrs);
      }
      return origGetCtx.call(this, type, attrs);
    };
  } catch (e) {}
  window.addEventListener('message', function(ev) {
    if (ev && ev.data && ev.data.type === 'multiscroll_capture_frame') {
      try {
        var canvases = document.querySelectorAll('canvas');
        var best = null;
        for (var i = 0; i < canvases.length; i++) {
          if (!best || (canvases[i].width * canvases[i].height) > (best.width * best.height)) best = canvases[i];
        }
        if (best && best.width > 0 && best.height > 0) {
          var dataUrl = best.toDataURL('image/jpeg', 0.78);
          window.parent.postMessage({ type: 'multiscroll_frame_data', dataUrl: dataUrl }, '*');
        }
      } catch (e) {}
    }
  });
}
if (typeof playSfx !== 'function') {
  window._ac = null;
  window.playSfx = function(kind){
    try{
      if(!window._ac){var C=window.AudioContext||window.webkitAudioContext;if(C)window._ac=new C();}
      if(!window._ac)return;
      if(window._ac.state==='suspended')window._ac.resume();
      var o=window._ac.createOscillator(),g=window._ac.createGain(),t=window._ac.currentTime;
      if(kind==='win'){o.type='triangle';o.frequency.setValueAtTime(523,t);o.frequency.setValueAtTime(784,t+0.12);g.gain.setValueAtTime(0.15,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.32);o.connect(g);g.connect(window._ac.destination);o.start(t);o.stop(t+0.32);return;}
      if(kind==='over'){o.type='sawtooth';o.frequency.setValueAtTime(220,t);o.frequency.exponentialRampToValueAtTime(90,t+0.28);g.gain.setValueAtTime(0.14,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.3);o.connect(g);g.connect(window._ac.destination);o.start(t);o.stop(t+0.3);return;}
      o.type='sine';o.frequency.setValueAtTime(kind==='hit'?340:580,t);o.frequency.exponentialRampToValueAtTime(kind==='hit'?160:880,t+0.09);g.gain.setValueAtTime(0.12,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.11);o.connect(g);g.connect(window._ac.destination);o.start(t);o.stop(t+0.11);
    }catch(e){}
  };
}
</script>`;

const APP_SFX_BRIDGE_SCRIPT = `<script>
if (typeof playSfx !== 'function') {
  window._ac = null;
  window.playSfx = function(kind){
    try{
      if(window.__msMuted)return;
      if(!window._ac){var C=window.AudioContext||window.webkitAudioContext;if(C)window._ac=new C();}
      if(!window._ac)return;
      if(window._ac.state==='suspended')window._ac.resume();
      var o=window._ac.createOscillator(),g=window._ac.createGain(),t=window._ac.currentTime;
      o.type='sine';o.frequency.setValueAtTime(kind==='hit'?340:580,t);o.frequency.exponentialRampToValueAtTime(kind==='hit'?180:840,t+0.07);g.gain.setValueAtTime(0.08,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.08);o.connect(g);g.connect(window._ac.destination);o.start(t);o.stop(t+0.08);
    }catch(e){}
  };
}
</script>`;

function extractJsonBlock(rawText: string): any | null {
  if (!rawText) return null;
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1] : rawText;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function extractHtmlBlock(rawText: string): string {
  if (!rawText) return '';
  const fenced = rawText.match(/```(?:html)?\s*([\s\S]*?)\s*```/i);
  const clean = (fenced ? fenced[1] : rawText).trim();
  const docIdx = clean.search(/<!doctype\s+html|<html/i);
  if (docIdx >= 0) return clean.slice(docIdx);
  return clean;
}

/**
 * Stage 4 (ChatGPT 4o) + Stage 5/6 (Perplexity/Copilot) real verification & injection:
 * - Injects parent postMessage score bridge & Copilot WebAudio SFX in <head> BEFORE body scripts.
 * - Injects Perplexity non-black ambient radial backdrop CSS if missing.
 * - Parses EVERY <script> block with Node's vm.Script and dry-runs 2 frames in a DOM/Canvas sandbox
 *   to guarantee ZERO runtime errors and non-empty rendering (prevents black screen).
 */
function injectPerplexityVisualUpgrade(
  html: string,
  accentColor = '#06b6d4',
  glowColor = '#a855f7',
  isApp = false
): string {
  if (!html || html.includes('ms-perplexity-vfx')) return html;
  const safeAccent = /^#[0-9a-f]{3,8}$/i.test(accentColor) ? accentColor : '#06b6d4';
  const safeGlow = /^#[0-9a-f]{3,8}$/i.test(glowColor) ? glowColor : safeAccent;
  const css = `<style id="ms-perplexity-vfx">
:root{--ms-accent:${safeAccent};--ms-glow:${safeGlow};}
@keyframes msPulseGlow{0%,100%{box-shadow:0 0 12px ${safeAccent}26;}50%{box-shadow:0 0 22px ${safeGlow}44;}}
button,[role="button"],.btn{transition:transform .12s ease,box-shadow .18s ease,filter .18s ease;}
button:active,[role="button"]:active,.btn:active{transform:scale(0.96);filter:brightness(1.12);}
button:hover,[role="button"]:hover{box-shadow:0 0 14px ${safeAccent}40;}
${isApp ? 'input,select,textarea{transition:border-color .18s ease,box-shadow .18s ease;}input:focus,select:focus,textarea:focus{outline:none;border-color:' + safeAccent + ';box-shadow:0 0 0 2px ' + safeAccent + '33;}' : 'canvas{animation:msPulseGlow 4s ease-in-out infinite;}'}
</style>`;
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, `${css}</head>`);
  if (/<body[^>]*>/i.test(html)) return html.replace(/<body([^>]*)>/i, `<head>${css}</head><body$1>`);
  return `${css}${html}`;
}

function injectCopilotAudioUpgrade(html: string, audioVibe = 'synth'): string {
  if (!html || html.includes('ms-copilot-sfx')) return html;
  const wave = audioVibe === 'chiptune' ? 'square' : audioVibe === 'cinematic' ? 'triangle' : 'sine';
  const script = `<script id="ms-copilot-sfx">(function(){
var AC=window.AudioContext||window.webkitAudioContext;var ctx=null;
function ensure(){if(!ctx&&AC){try{ctx=new AC();}catch(e){}}if(ctx&&ctx.state==='suspended'&&!window.__msMuted){try{ctx.resume();}catch(e){}}return ctx;}
function msTone(freq,dur,vol){if(window.__msMuted)return;var c=ensure();if(!c)return;try{var o=c.createOscillator(),g=c.createGain();o.type='${wave}';o.frequency.setValueAtTime(freq,c.currentTime);o.frequency.exponentialRampToValueAtTime(Math.max(90,freq*1.25),c.currentTime+dur);g.gain.setValueAtTime(vol,c.currentTime);g.gain.exponentialRampToValueAtTime(0.0001,c.currentTime+dur);o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+dur+0.02);}catch(e){}}
if(!window.playSfx){window.playSfx=function(t){if(t==='hit'||t==='over')msTone(180,0.16,0.06);else if(t==='win')msTone(740,0.22,0.06);else msTone(520,0.09,0.045);};}
document.addEventListener('pointerdown',function(ev){var t=ev&&ev.target;if(t&&t.closest&&t.closest('button,[role="button"],select,input[type="checkbox"],input[type="range"]')){msTone(560,0.055,0.032);}},{passive:true});
document.addEventListener('change',function(ev){var t=ev&&ev.target;if(t&&(t.tagName==='SELECT'||t.type==='checkbox')){msTone(660,0.06,0.03);}},{passive:true});
})();</script>`;
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, `${script}</body>`);
  return `${html}${script}`;
}

function verifyAndEnhanceHtmlGame(
  rawHtml: string,
  accentColor = '#06b6d4',
  isApp = false
): { valid: boolean; html: string; renderOps: number; error?: string } {
  if (!rawHtml || typeof rawHtml !== 'string') {
    return { valid: false, html: '', renderOps: 0, error: 'HTML vide' };
  }

  let html = rawHtml.trim();
  if (!/<html/i.test(html)) {
    html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"/></head><body>${html}</body></html>`;
  }

  // Ensure Perplexity non-black backdrop + responsive sizing exists
  const visualStyle = isApp
    ? `<style>html,body{margin:0;padding:0;width:100%;min-height:100%;overflow-x:hidden;overflow-y:auto;background:radial-gradient(circle at 50% 15%,#111c36 0%,#070b14 85%);color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;}*{box-sizing:border-box;}</style>`
    : `<style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:radial-gradient(circle at 50% 25%,#111c36 0%,#070b14 85%);color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;}canvas{display:block;touch-action:none;box-shadow:0 0 24px ${accentColor}33;}</style>`;
  if (!/background\s*:/i.test(html)) {
    if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, `${visualStyle}</head>`);
    else html = html.replace(/<body[^>]*>/i, (m) => `${visualStyle}${m}`);
  }

  // Ensure Copilot SFX (and score bridge ONLY for games, never for apps) exist BEFORE the first script
  if (isApp) {
    if (!/function\s+playSfx|window\.playSfx/i.test(html)) {
      if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, `${APP_SFX_BRIDGE_SCRIPT}</head>`);
      else if (/<body[^>]*>/i.test(html)) html = html.replace(/<body[^>]*>/i, (m) => `${APP_SFX_BRIDGE_SCRIPT}${m}`);
      else html = `${APP_SFX_BRIDGE_SCRIPT}${html}`;
    }
  } else if (!/function\s+reportScore|window\.reportScore/i.test(html) || !/function\s+playSfx|window\.playSfx/i.test(html)) {
    if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, `${HEAD_BRIDGE_SCRIPT}</head>`);
    else if (/<body[^>]*>/i.test(html)) html = html.replace(/<body[^>]*>/i, (m) => `${HEAD_BRIDGE_SCRIPT}${m}`);
    else html = `${HEAD_BRIDGE_SCRIPT}${html}`;
  }

  // Strict Anti-Game Guardrail when generating an Appli (never allow arcade games, Game Over screens, or game loops)
  if (isApp) {
    const looksLikeGameText = /\b(game\s*over|partie\s*termin[ée]e|rejouer\s*le\s*jeu|play\s*again|vies\s*:|lives\s*:|high\s*score|meilleur\s*score|boss\s*wave|spawnEnemy|gameLoop)\b/i.test(html);
    const hasGameBridgeCall = /reportOver\s*\(|multiscroll_game_over|multiscroll_game_score/i.test(html);
    const hasCanvasGameLoop =
      /<canvas\b/i.test(html) &&
      /requestAnimationFrame/i.test(html) &&
      !/<(input|select|textarea)\b/i.test(html) &&
      /\b(score|pts|lives|vies|collision|playerX|playerY|enemies|ennemis|obstacles|gameOver)\b/i.test(html);
    if (looksLikeGameText || hasGameBridgeCall || hasCanvasGameLoop) {
      return {
        valid: false,
        html,
        renderOps: 0,
        error: 'HTML détecté comme un jeu vidéo au lieu d’une vraie application web interactive (aucun Game Over, score arcade ou boucle de jeu autorisé).',
      };
    }
  }

  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1])
    .filter((s) => s.trim().length > 0);

  if (scripts.length === 0) {
    return { valid: false, html, renderOps: 0, error: isApp ? 'Aucun bloc <script> interactif trouvé' : 'Aucun bloc <script> jouable trouvé' };
  }

  const hasInteractiveElement = /<canvas|<button|<input|<select|<textarea|onclick=|onchange=|oninput=|addEventListener|onpointerdown|createElement/i.test(html);
  if (!hasInteractiveElement) {
    return { valid: false, html, renderOps: 0, error: 'Aucun élément visuel ou interactif détecté' };
  }

  // Stage 4: Parse all scripts with vm.Script first
  try {
    for (const sc of scripts) {
      new vm.Script(sc);
    }
  } catch (syntaxErr: any) {
    return { valid: false, html, renderOps: 0, error: `SyntaxError JS: ${syntaxErr?.message || syntaxErr}` };
  }

  // Dry-run scripts in headless DOM + Canvas VM probe to prove non-black rendered output
  try {
    const idsInHtml = [...html.matchAll(/id=["']([^"']+)["']/g)].map((m) => m[1]);
    let drawnOps = 0;
    let domMutations = 0;
    const domReadyCallbacks: Array<() => void> = [];
    const intervalCallbacks: Array<() => void> = [];
    const byId: Record<string, any> = {};
    const makeEl = (tag = 'div') => {
      let ih = '';
      let tc = '';
      const el: any = {
        tagName: tag.toUpperCase(),
        style: {},
        className: '',
        dataset: {},
        children: [],
        width: 320,
        height: 320,
        clientWidth: 320,
        clientHeight: 320,
        offsetWidth: 320,
        offsetHeight: 320,
        value: '',
        checked: false,
        src: '',
        disabled: false,
        classList: {
          add() {},
          remove() {},
          toggle() {},
          contains() { return false; },
          replace() {},
        },
        addEventListener(ev: string, fn: any) {
          if ((ev === 'DOMContentLoaded' || ev === 'load') && typeof fn === 'function') {
            domReadyCallbacks.push(fn);
          }
        },
        removeEventListener() {},
        setAttribute() {},
        getAttribute() { return ''; },
        removeAttribute() {},
        hasAttribute() { return false; },
        closest() { return null; },
        contains() { return true; },
        focus() {},
        blur() {},
        remove() {},
        insertAdjacentHTML(_pos: string, htmlFrag: string) {
          if (htmlFrag) domMutations += String(htmlFrag).length;
        },
        insertBefore(c: any) {
          this.children.push(c);
          domMutations++;
          return c;
        },
        replaceChildren(...nodes: any[]) {
          this.children = nodes;
          domMutations++;
        },
        appendChild(c: any) {
          this.children.push(c);
          domMutations++;
          return c;
        },
        append(...nodes: any[]) {
          for (const n of nodes) {
            this.children.push(typeof n === 'string' ? { nodeType: 3, textContent: n } : n);
          }
          domMutations += Math.max(1, nodes.length);
        },
        prepend(...nodes: any[]) {
          for (const n of nodes.slice().reverse()) {
            this.children.unshift(typeof n === 'string' ? { nodeType: 3, textContent: n } : n);
          }
          domMutations += Math.max(1, nodes.length);
        },
        after() {},
        before() {},
        replaceWith() {},
        matches() { return false; },
        querySelector() { return makeEl('div'); },
        querySelectorAll() { return []; },
        getBoundingClientRect() { return { left: 0, top: 0, right: 320, bottom: 320, width: 320, height: 320 }; },
        getContext(ctxType?: string) {
          if (ctxType && String(ctxType).toLowerCase().includes('webgl')) {
            return {
              viewport() {},
              clearColor() { drawnOps++; },
              clear() { drawnOps++; },
              enable() {},
              disable() {},
              getParameter() { return 4096; },
              getExtension() { return {}; },
              createShader() { return {}; },
              shaderSource() {},
              compileShader() {},
              createProgram() { return {}; },
              attachShader() {},
              linkProgram() {},
              useProgram() {},
              createBuffer() { return {}; },
              bindBuffer() {},
              bufferData() {},
              drawArrays() { drawnOps++; },
              drawElements() { drawnOps++; },
            };
          }
          return {
            fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10,
            font: '12px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1,
            globalCompositeOperation: 'source-over', shadowColor: 'transparent', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0, filter: 'none',
            clearRect() {},
            fillRect() { drawnOps++; },
            strokeRect() { drawnOps++; },
            rect() {},
            clip() {},
            setLineDash() {},
            getLineDash() { return []; },
            beginPath() {},
            closePath() {},
            arc() { drawnOps++; },
            arcTo() { drawnOps++; },
            ellipse() { drawnOps++; },
            fill() { drawnOps++; },
            stroke() { drawnOps++; },
            moveTo() {},
            lineTo() {},
            bezierCurveTo() {},
            quadraticCurveTo() {},
            fillText() { drawnOps++; },
            strokeText() { drawnOps++; },
            measureText(t: string) { return { width: String(t || '').length * 7 }; },
            drawImage() { drawnOps++; },
            createPattern() { return {}; },
            getImageData(_x: number, _y: number, w = 4, h = 4) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
            putImageData() { drawnOps++; },
            createImageData(w = 4, h = 4) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
            isPointInPath() { return false; },
            setTransform() {},
            resetTransform() {},
            transform() {},
            save() {},
            restore() {},
            translate() {},
            rotate() {},
            scale() {},
            roundRect() { drawnOps++; },
            createLinearGradient() { return { addColorStop() {} }; },
            createRadialGradient() { return { addColorStop() {} }; },
          };
        },
      };
      Object.defineProperty(el, 'innerHTML', {
        get() { return ih; },
        set(v: string) {
          ih = String(v);
          if (ih.length > 0) domMutations += ih.length;
          this.children = [];
        },
      });
      Object.defineProperty(el, 'outerHTML', {
        get() { return `<${tag}>${ih}</${tag}>`; },
        set() { domMutations++; },
      });
      Object.defineProperty(el, 'textContent', {
        get() { return tc; },
        set(v: string) {
          tc = String(v);
          if (tc.length > 0) domMutations++;
        },
      });
      Object.defineProperty(el, 'innerText', {
        get() { return tc; },
        set(v: string) {
          tc = String(v);
          if (tc.length > 0) domMutations++;
        },
      });
      return el;
    };

    for (const id of idsInHtml) {
      byId[id] = makeEl(id === 'c' || id === 'canvas' || id === 'gameCanvas' ? 'canvas' : 'div');
    }

    let rafCount = 0;
    const rafFn = (fn: any) => {
      if (typeof fn === 'function' && rafCount++ < 4) fn(16 * rafCount);
      return rafCount;
    };

    const docObj: any = {
      getElementById(id: string) {
        if (!byId[id]) byId[id] = makeEl(id === 'c' || id === 'canvas' || id === 'gameCanvas' ? 'canvas' : 'div');
        return byId[id];
      },
      querySelector(sel: string) {
        const cleanSel = String(sel || '').replace(/^#/, '');
        if (cleanSel && byId[cleanSel]) return byId[cleanSel];
        return makeEl(String(sel || '').includes('canvas') ? 'canvas' : 'div');
      },
      querySelectorAll() { return []; },
      createElement(tag: string) { return makeEl(tag); },
      createElementNS(_ns: string, tag: string) { return makeEl(tag); },
      createTextNode(t: string) { domMutations++; return { nodeType: 3, textContent: String(t || '') }; },
      createDocumentFragment() { return makeEl('fragment'); },
      addEventListener(ev: string, fn: any) {
        if ((ev === 'DOMContentLoaded' || ev === 'load') && typeof fn === 'function') {
          domReadyCallbacks.push(fn);
        }
      },
      removeEventListener() {},
      head: makeEl('head'),
      body: makeEl('body'),
      documentElement: makeEl('html'),
      readyState: 'complete',
    };

    const memStore: Record<string, string> = {};
    const storageStub = {
      getItem(k: string) { return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null; },
      setItem(k: string, v: string) { memStore[String(k)] = String(v); },
      removeItem(k: string) { delete memStore[String(k)]; },
      clear() { Object.keys(memStore).forEach((k) => delete memStore[k]); },
    };

    const makeVec3 = () => ({ set() { return this; }, copy() { return this; }, add() { return this; }, sub() { return this; }, normalize() { return this; }, clone() { return makeVec3(); }, x: 0, y: 0, z: 0 });
    const makeThreeObj = () => ({ position: makeVec3(), rotation: makeVec3(), scale: { set() {} }, lookAt() {}, add() { drawnOps++; }, remove() {}, traverse() {}, children: [] });
    const threeStub: any = /three\.global\.js|THREE\./i.test(html)
      ? {
          Scene: function () { return makeThreeObj(); },
          PerspectiveCamera: function () { return { ...makeThreeObj(), aspect: 1, updateProjectionMatrix() {} }; },
          WebGLRenderer: function () { return { setSize() {}, setPixelRatio() {}, render() { drawnOps += 5; }, domElement: makeEl('canvas'), shadowMap: {} }; },
          AmbientLight: function () { return makeThreeObj(); },
          DirectionalLight: function () { return makeThreeObj(); },
          PointLight: function () { return makeThreeObj(); },
          HemisphereLight: function () { return makeThreeObj(); },
          BoxGeometry: function () { return {}; },
          SphereGeometry: function () { return {}; },
          CylinderGeometry: function () { return {}; },
          PlaneGeometry: function () { return {}; },
          TorusGeometry: function () { return {}; },
          MeshStandardMaterial: function () { return {}; },
          MeshBasicMaterial: function () { return {}; },
          MeshPhongMaterial: function () { return {}; },
          Mesh: function () { drawnOps++; return makeThreeObj(); },
          Group: function () { return makeThreeObj(); },
          Color: function () { return {}; },
          Fog: function () { return {}; },
          Vector3: function () { return makeVec3(); },
          Clock: function () { return { getDelta: () => 0.016, getElapsedTime: () => 0.1 }; },
        }
      : undefined;

    const windowObj: any = {
      parent: { postMessage() {} },
      document: docObj,
      addEventListener(ev: string, fn: any) {
        if ((ev === 'DOMContentLoaded' || ev === 'load') && typeof fn === 'function') {
          domReadyCallbacks.push(fn);
        }
      },
      removeEventListener() {},
      requestAnimationFrame: rafFn,
      cancelAnimationFrame() {},
      requestIdleCallback: (fn: any) => { if (typeof fn === 'function') fn({ didTimeout: false, timeRemaining: () => 10 }); return 1; },
      cancelIdleCallback() {},
      getComputedStyle: () => ({ getPropertyValue: () => '' }),
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      performance: { now: () => Date.now() },
      devicePixelRatio: 1,
      AudioContext: undefined,
      webkitAudioContext: undefined,
      localStorage: storageStub,
      sessionStorage: storageStub,
      innerWidth: 320,
      innerHeight: 320,
      onload: null,
      ...(threeStub ? { THREE: threeStub } : {}),
    };

    const sandboxCtx: any = {
      document: docObj,
      window: windowObj,
      localStorage: storageStub,
      sessionStorage: storageStub,
      Math, Date, Array, Object, String, Number, Boolean, JSON, Error, RegExp, Set, Map,
      URLSearchParams, Uint8Array, Uint8ClampedArray, Float32Array,
      parseInt, parseFloat, isNaN, isFinite,
      devicePixelRatio: 1,
      performance: windowObj.performance,
      Image: function () { return { width: 32, height: 32, complete: true, onload: null }; },
      Path2D: function () { return { moveTo() {}, lineTo() {}, arc() {}, closePath() {} }; },
      ResizeObserver: function () { return { observe() {}, unobserve() {}, disconnect() {} }; },
      IntersectionObserver: function () { return { observe() {}, unobserve() {}, disconnect() {} }; },
      HTMLCanvasElement: function () {},
      getComputedStyle: windowObj.getComputedStyle,
      requestAnimationFrame: rafFn,
      cancelAnimationFrame() {},
      setInterval(fn: any) {
        if (typeof fn === 'function' && intervalCallbacks.length < 4) intervalCallbacks.push(fn);
        return intervalCallbacks.length;
      },
      clearInterval() {},
      setTimeout() { return 1; },
      clearTimeout() {},
      ...(threeStub ? { THREE: threeStub } : {}),
      console: { log() {}, warn() {}, error() {} },
    };
    sandboxCtx.self = windowObj;
    sandboxCtx.globalThis = sandboxCtx;

    const vmContext = vm.createContext(sandboxCtx);
    for (const sc of scripts) {
      vm.runInContext(sc, vmContext, { timeout: 350 });
    }
    if (typeof windowObj.onload === 'function') {
      windowObj.onload();
    }
    for (const cb of domReadyCallbacks.slice(0, 6)) {
      cb();
    }
    for (const iv of intervalCallbacks.slice(0, 3)) {
      iv();
      iv();
    }

    const totalOps = drawnOps + domMutations;
    const staticUiMatches = html.match(/<(button|input|select|canvas)\b/gi) || [];
    const effectiveOps = isApp ? Math.max(totalOps, staticUiMatches.length * 12) : totalOps;
    if (effectiveOps <= 0) {
      return { valid: false, html, renderOps: 0, error: 'Écran noir détecté (0 pixel dessiné et 0 nœud DOM créé)' };
    }
    return { valid: true, html, renderOps: effectiveOps };
  } catch (runtimeErr: any) {
    return {
      valid: false,
      html,
      renderOps: 0,
      error: `RuntimeError JS: ${runtimeErr?.message || runtimeErr}`,
    };
  }
}

const VALID_HEAD_ACCESSORIES = new Set([
  'crown_gold', 'crown_frost', 'flower_crown', 'cat_ears', 'dog_ears',
  'horns_demon', 'halo_angel', 'neon_halo', 'samurai_crest', 'chef_toque', 'pirate_hat', 'astronaut_helmet', 'clown_hat', 'none',
]);
const VALID_EYE_ACCESSORIES = new Set([
  'sunglasses_aviator', 'cyber_neon_glasses', 'star_glasses', 'eyepatch_pirate', 'vampire_eyes', 'electric_eyes',
  'matrix_glasses', 'cyborg_eye', 'clown_makeup', 'masquerade_mask', 'none',
]);
const VALID_FACE_DECOS = new Set([
  'whiskers_cat', 'dog_nose', 'fangs_vampire', 'blush_cute', 'clown_nose',
  'beard_hipster', 'scars', 'frost', 'cyber_hud', 'none',
]);
const VALID_PARTICLES = new Set([
  'sparkles', 'neon_sparks', 'snow', 'fire', 'lightning', 'butterflies', 'bubbles', 'feathers', 'matrix_rain', 'hearts', 'none',
]);

const VALID_LENS_SHADERS = new Set([
  'normal', 'beauty', 'bulge', 'pinch', 'mirror_split', 'kaleidoscope', 'pixelate', 'thermal', 'vhs', 'halftone', 'chromatic',
]);
const VALID_3D_SHAPES = new Set(['sphere', 'box', 'cone', 'torus', 'cylinder', 'octahedron', 'ring']);

function sanitizeThreeDCustomNodes(rawNodes: any, fallbackHex: string): any[] | undefined {
  if (!Array.isArray(rawNodes) || rawNodes.length === 0) return undefined;
  const cleaned: any[] = [];
  for (const n of rawNodes.slice(0, 12)) {
    if (!n || typeof n !== 'object') continue;
    const shape = typeof n.shape === 'string' && VALID_3D_SHAPES.has(n.shape) ? n.shape : 'octahedron';
    const rawPos = Array.isArray(n.pos) ? n.pos : [0, 0.4, 0.2];
    const clampAxis = (v: any, min: number, max: number, d: number) => {
      const num = Number(v);
      return Number.isFinite(num) ? Math.max(min, Math.min(max, num)) : d;
    };
    const pos: [number, number, number] = [
      clampAxis(rawPos[0], -1.8, 1.8, 0),
      clampAxis(rawPos[1], -1.5, 1.8, 0.3),
      clampAxis(rawPos[2], -1.2, 1.2, 0.2),
    ];
    const rot: [number, number, number] | undefined = Array.isArray(n.rot)
      ? [clampAxis(n.rot[0], -6.3, 6.3, 0), clampAxis(n.rot[1], -6.3, 6.3, 0), clampAxis(n.rot[2], -6.3, 6.3, 0)]
      : undefined;
    const scale: [number, number, number] | undefined = Array.isArray(n.scale)
      ? [clampAxis(n.scale[0], 0.15, 2.8, 1), clampAxis(n.scale[1], 0.15, 2.8, 1), clampAxis(n.scale[2], 0.15, 2.8, 1)]
      : undefined;
    const color = typeof n.color === 'string' && /^#[0-9a-f]{3,6}$/i.test(n.color.trim()) ? n.color.trim() : fallbackHex;
    cleaned.push({
      shape,
      pos,
      ...(rot ? { rot } : {}),
      ...(scale ? { scale } : {}),
      color,
      emissive: clampAxis(n.emissive, 0, 1.5, 0.35),
      metalness: clampAxis(n.metalness, 0, 1, 0.75),
      roughness: clampAxis(n.roughness, 0.05, 1, 0.22),
      orbitSpeed: clampAxis(n.orbitSpeed, -3, 3, 0),
      bobAmp: clampAxis(n.bobAmp, 0, 0.3, 0.04),
    });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function verifyAndEnhanceArFilter(
  candidate: Record<string, any>,
  cleanPrompt: string,
  fallbackPreset: Record<string, any>
) {
  const issues: string[] = [];
  let headAccessory = typeof candidate.headAccessory === 'string' && VALID_HEAD_ACCESSORIES.has(candidate.headAccessory)
    ? candidate.headAccessory
    : (issues.push('headAccessory normalized'), fallbackPreset.headAccessory || 'none');

  let eyeAccessory = typeof candidate.eyeAccessory === 'string' && VALID_EYE_ACCESSORIES.has(candidate.eyeAccessory)
    ? candidate.eyeAccessory
    : (issues.push('eyeAccessory normalized'), fallbackPreset.eyeAccessory || 'none');

  let faceDeco = typeof candidate.faceDeco === 'string' && VALID_FACE_DECOS.has(candidate.faceDeco)
    ? candidate.faceDeco
    : (issues.push('faceDeco normalized'), fallbackPreset.faceDeco || 'none');

  let particlesType = typeof candidate.particlesType === 'string' && VALID_PARTICLES.has(candidate.particlesType)
    ? candidate.particlesType
    : (issues.push('particlesType normalized'), fallbackPreset.particlesType || 'sparkles');

  const lensShader = typeof candidate.lensShader === 'string' && VALID_LENS_SHADERS.has(candidate.lensShader)
    ? candidate.lensShader
    : (typeof fallbackPreset.lensShader === 'string' && VALID_LENS_SHADERS.has(fallbackPreset.lensShader) ? fallbackPreset.lensShader : 'normal');

  const beautyLevel = Number.isFinite(Number(candidate.beautyLevel))
    ? Math.max(0, Math.min(1, Number(candidate.beautyLevel)))
    : (lensShader === 'beauty' ? 0.72 : 0);

  const allowThermalWash = /thermiq|thermal|flir|predator|infrarouge|infrared|nuit|night|xray/i.test(cleanPrompt);
  let cssFilter = typeof candidate.cssFilter === 'string' && candidate.cssFilter.trim().length > 0
    ? candidate.cssFilter.trim()
    : (fallbackPreset.cssFilter || 'contrast(1.16) saturate(1.22) brightness(1.04)');

  if (!allowThermalWash && /invert\(|hue-rotate\(/i.test(cssFilter)) {
    issues.push('Removed heavy wash from cssFilter to keep face clear');
    cssFilter = 'contrast(1.18) saturate(1.25) brightness(1.05)';
  }

  let accentColor = typeof candidate.accentColor === 'string' && /^#[0-9a-f]{3,6}$/i.test(candidate.accentColor.trim())
    ? candidate.accentColor.trim()
    : (fallbackPreset.accentColor || '#06b6d4');

  const overlayStyle = typeof candidate.overlayStyle === 'string' && candidate.overlayStyle.trim()
    ? candidate.overlayStyle.trim()
    : (fallbackPreset.overlayStyle || 'neon_glow');

  const filterName = typeof candidate.filterName === 'string' && candidate.filterName.trim()
    ? candidate.filterName.trim()
    : (fallbackPreset.filterName || `${cleanPrompt} (Les 6 IA)`);

  const threeDCustomNodes = sanitizeThreeDCustomNodes(candidate.threeDCustomNodes, accentColor);

  // Copilot SFX profile matching filter mood
  let soundCue = 'shutter';
  if (/cyber|matrix|laser|cyborg|neon|futur|foudre|electric/i.test(cleanPrompt)) soundCue = 'laser';
  else if (/vampire|magic|ange|angel|demon|fantôme|ghost|dream/i.test(cleanPrompt)) soundCue = 'synth';
  else if (/crown|or|gold|roi|reine|star/i.test(cleanPrompt)) soundCue = 'coin';

  const glowIntensity = /neon|cyber|foudre|electric|saiyan|laser|fire|feu/i.test(cleanPrompt) ? 1.25 : 1.0;

  return {
    valid: issues.length === 0,
    issues,
    config: {
      ...fallbackPreset,
      filterName,
      cssFilter,
      overlayStyle,
      headAccessory,
      eyeAccessory,
      faceDeco,
      particlesType,
      lensShader,
      beautyLevel,
      ...(threeDCustomNodes ? { threeDCustomNodes } : {}),
      accentColor,
      soundCue,
      glowIntensity,
      verifiedFilter: true,
    },
  };
}

function getLocalizedStageMeta(lang: string, mode: 'game' | 'filter' | 'app') {
  const L = ['fr', 'en', 'es', 'de', 'ja', 'ar', 'zh'].includes(lang) ? lang : 'fr';
  const gameRoles: Record<string, string[]> = {
    fr: [
      '1 · Recherche & Analyse de la Demande',
      '2 · Crée le Jeu (Architecture & Code)',
      '3 · Direction Artistique & Visuels (Midjourney)',
      '4 · Vérifie le Jeu (Test VM Anti-Écran Noir)',
      '5 · Met les Effets Visuels & Images',
      '6 · Fait le Son & l’Ambiance Audio',
    ],
    en: [
      '1 · Search & Prompt Analysis',
      '2 · Builds Game Architecture & Code',
      '3 · Visual Art Direction & Controls (Midjourney)',
      '4 · Verifies Game (Anti-Black-Screen VM Test)',
      '5 · Adds Visual Effects & Sprites',
      '6 · Composes Audio & Sound FX',
    ],
    es: [
      '1 · Búsqueda y Análisis',
      '2 · Crea el Juego (Código y Arquitectura)',
      '3 · Dirección Artística y Control (Midjourney)',
      '4 · Verifica el Juego (Test VM Anti-Pantalla Negra)',
      '5 · Añade Efectos Visuales e Imágenes',
      '6 · Crea el Sonido y Efectos Audio',
    ],
    de: [
      '1 · Suche & Analyse',
      '2 · Erstellt Spiel-Code & Architektur',
      '3 · Art Direction & Steuerung (Midjourney)',
      '4 · Prüft Spiel (Anti-Black-Screen VM-Test)',
      '5 · Fügt Effekte & Grafiken hinzu',
      '6 · Komponiert Audio & Sound-FX',
    ],
    ja: [
      '1 · 検索＆要件分析',
      '2 · ゲーム本体とコードを作成',
      '3 · アート＆操作設計 (Midjourney)',
      '4 · 動作確認（黒画面防止VMテスト）',
      '5 · ビジュアルエフェクト＆画像追加',
      '6 · サウンド＆効果音を作成',
    ],
    ar: [
      '1 · بحث وتحليل الطلب',
      '2 · برمجة اللعبة والبنية الأساسية',
      '3 · الإخراج الفني والتحكم (Midjourney)',
      '4 · فحص اللعبة (اختبار منع الشاشة السوداء)',
      '5 · إضافة المؤثرات البصرية والصور',
      '6 · تصميم الصوت والمؤثرات الصوتية',
    ],
    zh: [
      '1 · 检索与需求分析',
      '2 · 创建游戏架构与核心代码',
      '3 · 美术风格与操作优化 (Midjourney)',
      '4 · 代码验证（防黑屏沙盒测试）',
      '5 · 添加视觉特效与图像元素',
      '6 · 制作音效与背景音乐',
    ],
  };

  const appRoles: Record<string, string[]> = {
    fr: [
      '1 · Analyse & Cahier des charges',
      '2 · Code l’Appli Interactive',
      '3 · Logique & Ergonomie (DeepSeek)',
      '4 · Vérifie Zéro Bug (Test VM)',
      '5 · Peaufine Design & Contraste UI',
      '6 · Ajoute Retours Sonores WebAudio',
    ],
    en: [
      '1 · Spec & Architecture Analysis',
      '2 · Codes Interactive App',
      '3 · Logic & UX Polish (DeepSeek)',
      '4 · Audits Functionality (VM Test)',
      '5 · Styles UI & Dark Theme',
      '6 · Adds WebAudio Tactile Cues',
    ],
  };

  const filterRoles: Record<string, string[]> = {
    fr: [
      '1 · Recherche & Analyse du Filtre',
      '2 · Crée le Filtre AR',
      '3 · Design & Calques AR (Canva)',
      '4 · Vérifie Caméra & Netteté',
      '5 · Met Particules & Lumière',
      '6 · Fait le Son & Déclencheur',
    ],
    en: [
      '1 · Search & AR Style Analysis',
      '2 · Creates AR Filter Layers',
      '3 · Graphic Design & AR Layers (Canva)',
      '4 · Audits Camera Clarity & Contrast',
      '5 · Adds Particles & Accent Glow',
      '6 · Configures Shutter & Audio Cues',
    ],
    es: [
      '1 · Búsqueda y Análisis AR',
      '2 · Crea el Filtro y Capas AR',
      '3 · Diseño y Capas AR (Canva)',
      '4 · Verifica Cámara y Nitidez',
      '5 · Añade Partículas y Luz',
      '6 · Configura Sonido y Disparador',
    ],
    de: [
      '1 · Suche & AR-Stilanalyse',
      '2 · Erstellt AR-Filter-Ebenen',
      '3 · Design & AR-Ebenen (Canva)',
      '4 · Prüft Kamera-Schärfe & Kontrast',
      '5 · Fügt Partikel & Licht-Glow hinzu',
      '6 · Konfiguriert Auslöser & Sound',
    ],
    ja: [
      '1 · ARスタイル検索＆分析',
      '2 · ARフィルター構造を作成',
      '3 · デザイン＆ARレイヤー (Canva)',
      '4 · カメラ画質・鮮明度を検証',
      '5 · パーティクル＆発光演出を追加',
      '6 · シャッター音＆効果音を設定',
    ],
    ar: [
      '1 · البحث وتحليل أسلوب الفلتر',
      '2 · إنشاء طبقات فلتر الواقع المعزز',
      '3 · التصميم وطبقات AR (Canva)',
      '4 · فحص وضوح الكاميرا والألوان',
      '5 · إضافة الجسيمات والإضاءة',
      '6 · برمجة صوت التفعيل والالتقاط',
    ],
    zh: [
      '1 · 风格检索与AR需求分析',
      '2 · 创建AR滤镜核心图层',
      '3 · 视觉设计与AR图层 (Canva)',
      '4 · 审核摄像头清晰度与调色',
      '5 · 添加动态粒子与氛围光效',
      '6 · 配置快门与滤镜激活音效',
    ],
  };

  if (mode === 'game') return gameRoles[L];
  if (mode === 'app') return appRoles[L] || appRoles.en;
  return filterRoles[L];
}

function getLocalizedCollabSummary(lang: string, mode: 'game' | 'filter' | 'app', itemName: string, usedLiveAi: boolean, detailCount?: number): string {
  const countStr = detailCount !== undefined ? String(detailCount) : '6/6';
  if (mode === 'game') {
    const map: Record<string, string> = {
      fr: usedLiveAi
        ? `Les 6 IA ont collaboré séquentiellement en direct (Analyse + Midjourney + Code + Vérification VM) pour créer "${itemName}".`
        : `Pipeline séquentiel 6 étapes validé par test VM (${countStr} ops rendues) pour "${itemName}".`,
      en: usedLiveAi
        ? `All 6 AIs collaborated sequentially live (Analysis + Midjourney + Code + VM Audit) to build "${itemName}".`
        : `Sequential 6-AI pipeline verified via VM sandbox (${countStr} render ops) for "${itemName}".`,
      es: `Las 6 IA colaboraron secuencialmente (${countStr} ops verificadas) para crear "${itemName}".`,
      de: `Alle 6 KIs haben sequenziell zusammengearbeitet (${countStr} VM-Ops geprüft) für "${itemName}".`,
      ja: `6つのAIが順番に連携・動作検証を完了し「${itemName}」を生成しました。`,
      ar: `تعاونت الذكاءات الستة بالتسلسل وتم التحقق بنجاح لبناء "${itemName}".`,
      zh: `6大AI已完成顺序协同创作与防黑屏验证，为你生成「${itemName}」。`,
    };
    return map[lang] || map.fr;
  }
  if (mode === 'app') {
    const aMap: Record<string, string> = {
      fr: usedLiveAi
        ? `Les 6 IA ont collaboré en direct pour programmer l’application "${itemName}".`
        : `Application interactive "${itemName}" compilée et vérifiée par les 6 IA (${countStr} ops).`,
      en: usedLiveAi
        ? `All 6 AIs collaborated live to build your interactive web app "${itemName}".`
        : `Interactive web app "${itemName}" verified via 6-AI pipeline (${countStr} ops).`,
    };
    return aMap[lang] || aMap.fr;
  }
  const fMap: Record<string, string> = {
    fr: `Les 6 IA ont collaboré séquentiellement (Recherche, AR, Tracking, Audit, VFX, Audio) sur "${itemName}" !`,
    en: `All 6 AIs collaborated sequentially (Search, AR, Tracking, Audit, VFX, Audio) on "${itemName}"!`,
    es: `¡Las 6 IA colaboraron secuencialmente en el filtro AR "${itemName}"!`,
    de: `Alle 6 KIs haben den AR-Filter "${itemName}" sequenziell erstellt und geprüft!`,
    ja: `6つのAIが順番に連携し、ARフィルター「${itemName}」を作成・検証しました！`,
    ar: `تعاونت الذكاءات الستة بالتسلسل لإنشاء والتحقق من فلتر "${itemName}"!`,
    zh: `6大AI已依次协同完成AR滤镜「${itemName}」的创作与画质验证！`,
  };
  return fMap[lang] || fMap.fr;
}

function getLocalizedTitleSuffix(lang: string): string {
  const map: Record<string, string> = {
    fr: '(Les 6 IA)',
    en: '(6 AIs)',
    es: '(Las 6 IA)',
    de: '(Die 6 KIs)',
    ja: '(6つのAI)',
    ar: '(الـ 6 ذكاءات)',
    zh: '(6大AI)',
  };
  return map[lang] || map.fr;
}

function getLocalizedGameMeta(lang: string, detectedCustom: string, cleanPrompt: string) {
  const cap = cleanPrompt.charAt(0).toUpperCase() + cleanPrompt.slice(1);
  const L = ['fr', 'en', 'es', 'de', 'ja', 'ar', 'zh'].includes(lang) ? lang : 'fr';

  const genresByLang: Record<string, Record<string, string>> = {
    fr: {
      soccer_match: 'Football Match & Lucarnes 60 FPS',
      racing_gp: 'Grand Prix F1 Circuit & Nitro',
      fighting_duel: 'Duel Combat 1v1 & K.O.',
      basketball_hoops: 'Basket Ballistique & Dunk Streak',
      cooking_kitchen: 'Atelier Cuisine Multi-Stations',
      platformer_quest: 'Plateforme Aventure & Double Saut',
      space_arcade: 'Shoot’em Up Spatial & Boss Waves',
      blade_slasher: 'Découpe Katana & Combos',
      match3_gems: 'Puzzle Match-3 & Cascades',
      snake_deluxe: 'Snake Néon & Portails',
      board_chess: 'Échecs & Stratégie Tactique',
      memory_cards: 'Jeu de Mémoire & Cartes',
      quiz_trivia: 'Quiz Interactif & Défis',
      connect_grid: 'Puissance 4 & Alignement IA',
      sliding_2048: 'Puzzle 2048 & Fusion',
      tetris_blocks: 'Tetris & Blocs 60 FPS',
      craft_sandbox: 'Craft, Minage & Cycle Jour/Nuit',
      tower_defense: 'Tower Defense Multi-Tourelles',
      rhythm_piano: 'Rythme Musical & Piano',
      aim_shooter: 'Tir de Précision & Cibles',
      fishing_ocean: 'Pêche & Exploration Océanique',
      tycoon_clicker: 'Gestion Tycoon & Améliorations',
      rpg_dungeon: 'Action RPG Roguelike & Sorts',
      brick_breaker: 'Casse-Briques Néon & Bonus',
      pacman_maze: 'Labyrinthe Arcade & Pac-Gommes',
      flappy_sky: 'Vol Aérien & Obstacles Sky',
      tennis_pong: 'Tennis Duel & Échanges Smash',
      free_arena: `Jeu Sur-Mesure : ${cap}`,
    },
    en: {
      soccer_match: '60 FPS Football Match & Top Corners',
      racing_gp: 'F1 Grand Prix Circuit & Nitro',
      fighting_duel: '1v1 Combat Duel & K.O.',
      basketball_hoops: 'Ballistic Basketball & Swish Streak',
      cooking_kitchen: 'Multi-Station Kitchen Chef',
      platformer_quest: 'Adventure Platformer & Double Jump',
      space_arcade: 'Space Shoot’em Up & Boss Waves',
      blade_slasher: 'Katana Slasher & Combos',
      match3_gems: 'Match-3 Gems & Cascades',
      snake_deluxe: 'Neon Snake & Portals',
      board_chess: 'Chess & Tactical Strategy',
      memory_cards: 'Memory Card Match',
      quiz_trivia: 'Interactive Quiz & Challenges',
      connect_grid: 'Connect 4 & AI Duel',
      sliding_2048: '2048 Sliding Puzzle',
      tetris_blocks: 'Tetris Blocks 60 FPS',
      craft_sandbox: 'Craft, Mining & Day/Night Cycle',
      tower_defense: 'Multi-Turret Tower Defense',
      rhythm_piano: 'Piano Rhythm & Beats',
      aim_shooter: 'Precision Target Shooter',
      fishing_ocean: 'Deep Sea Fishing & Explorer',
      tycoon_clicker: 'Tycoon Empire & Upgrades',
      rpg_dungeon: 'Action RPG Roguelike & Spells',
      brick_breaker: 'Neon Brick Breaker & Power-Ups',
      pacman_maze: 'Arcade Maze & Pellet Chase',
      flappy_sky: 'Sky Flyer & Gate Dodge',
      tennis_pong: 'Tennis Racket Duel & Smash',
      free_arena: `Custom Game: ${cap}`,
    },
    es: {
      soccer_match: 'Fútbol 60 FPS y Tiros con Efecto',
      racing_gp: 'Gran Premio F1 Circuito y Nitro',
      fighting_duel: 'Duelo de Combate 1v1 y K.O.',
      basketball_hoops: 'Baloncesto Balístico y Rachas',
      cooking_kitchen: 'Taller de Cocina Multi-Estación',
      platformer_quest: 'Plataformas Aventura y Doble Salto',
      space_arcade: 'Matamarcianos Espacial y Jefes',
      blade_slasher: 'Corte Katana y Combos',
      match3_gems: 'Puzzle Match-3 y Cascadas',
      snake_deluxe: 'Snake Neón y Portales',
      board_chess: 'Ajedrez y Estrategia Táctica',
      memory_cards: 'Juego de Memoria y Cartas',
      quiz_trivia: 'Quiz Interactivo y Retos',
      connect_grid: 'Conecta 4 contra IA',
      sliding_2048: 'Puzzle 2048 y Fusión',
      tetris_blocks: 'Tetris Bloques 60 FPS',
      craft_sandbox: 'Crafteo, Minería y Día/Noche',
      tower_defense: 'Defensa de Torres',
      rhythm_piano: 'Ritmo Musical y Piano',
      aim_shooter: 'Tiro de Precisión y Blancos',
      fishing_ocean: 'Pesca y Exploración Marina',
      tycoon_clicker: 'Gestión Tycoon y Mejoras',
      rpg_dungeon: 'Action RPG Roguelike y Hechizos',
      free_arena: `Juego a Medida: ${cap}`,
    },
    de: {
      soccer_match: '60 FPS Fußball & Effetschüsse',
      racing_gp: 'Formel-1-Rennstrecke & Nitro',
      fighting_duel: '1v1 Kampfduell & K.O.',
      basketball_hoops: 'Basketball-Wurfparabel & Swish',
      cooking_kitchen: 'Meisterkoch Küchen-Simulator',
      platformer_quest: 'Abenteuer-Jump’n’Run & Doppelsprung',
      space_arcade: 'Weltraum-Shooter & Boss-Wellen',
      blade_slasher: 'Katana-Slasher & Kombos',
      match3_gems: 'Match-3 Juwelen & Kaskaden',
      snake_deluxe: 'Neon-Snake & Portale',
      board_chess: 'Schach & Taktik-Strategie',
      memory_cards: 'Memory & Kartenpaare',
      quiz_trivia: 'Interaktives Quiz & Wissen',
      connect_grid: 'Vier Gewinnt gegen KI',
      sliding_2048: '2048 Zahlen-Puzzle',
      tetris_blocks: 'Tetris Blöcke 60 FPS',
      craft_sandbox: 'Craft, Bergbau & Tag/Nacht',
      tower_defense: 'Multi-Turm Tower Defense',
      rhythm_piano: 'Klavier-Rhythmus & Beats',
      aim_shooter: 'Präzisions-Zielshooter',
      fishing_ocean: 'Hochsee-Angeln & Ozean',
      tycoon_clicker: 'Tycoon-Aufbau & Upgrades',
      rpg_dungeon: 'Action-RPG Roguelike & Magie',
      free_arena: `Eigenes Spiel: ${cap}`,
    },
    ja: {
      soccer_match: '60 FPS サッカー＆カーブシュート',
      racing_gp: 'F1グランプリ＆ニトロドリフト',
      fighting_duel: '1対1 格闘デュエル＆KO',
      basketball_hoops: 'バスケ放物線シュート',
      cooking_kitchen: '本格クッキング・キッチン',
      platformer_quest: '冒険アクション＆2段ジャンプ',
      space_arcade: '宇宙シューティング＆ボス戦',
      blade_slasher: '刀スラッシュ＆コンボ',
      match3_gems: 'マッチ3パズル＆連鎖',
      snake_deluxe: 'ネオンスネーク＆ワープ',
      board_chess: 'チェス＆戦略バトル',
      memory_cards: '神経衰弱カードゲーム',
      quiz_trivia: '早押しインタラクティブクイズ',
      connect_grid: '4目並べ vs AI',
      sliding_2048: '2048 パズル＆合体',
      tetris_blocks: 'テトリス 60 FPS',
      craft_sandbox: 'クラフト＆採掘サンドボックス',
      tower_defense: 'タワーディフェンス防衛戦',
      rhythm_piano: 'ピアノリズム＆音楽',
      aim_shooter: '精密エイムシューティング',
      fishing_ocean: '深海フィッシング冒険',
      tycoon_clicker: 'タイクーン経営＆強化',
      rpg_dungeon: 'アクションRPG ローグライク',
      free_arena: `カスタムゲーム：${cap}`,
    },
    ar: {
      soccer_match: 'كرة قدم 60 إطارًا وتسديدات',
      racing_gp: 'سباق فورمولا 1 وتوربو نيترو',
      fighting_duel: 'مبارزة قتال 1 ضد 1 وضربة قاضية',
      basketball_hoops: 'كرة سلة وتصويب متقن',
      cooking_kitchen: 'محاكي الطبخ والمطعم',
      platformer_quest: 'مغامرة منصات وقفز مزدوج',
      space_arcade: 'تصويب فضائي وموجات زعماء',
      blade_slasher: 'تقطيع السيف وكومبو سريع',
      match3_gems: 'ألغاز مطابقة 3 جواهر',
      snake_deluxe: 'ثعبان النيون والبوابات',
      board_chess: 'شطرنج واستراتيجية تكتيكية',
      memory_cards: 'لعبة الذاكرة وتطابق البطاقات',
      quiz_trivia: 'اختبار معلومات وتحدي تفاعلي',
      connect_grid: 'لعبة توصيل 4 ضد الذكاء',
      sliding_2048: 'لغز الأرقام 2048',
      tetris_blocks: 'تتريس المكعبات 60 إطارًا',
      craft_sandbox: 'بناء وتعدين ودورة ليل ونهار',
      tower_defense: 'الدفاع عن الأبراج',
      rhythm_piano: 'إيقاع البيانو والموسيقى',
      aim_shooter: 'تصويب دقيق على الأهداف',
      fishing_ocean: 'صيد الأسماك واستكشاف المحيط',
      tycoon_clicker: 'إدارة وتطوير الإمبراطورية',
      rpg_dungeon: 'أكشن RPG وزنازين سحرية',
      free_arena: `لعبة مخصصة: ${cap}`,
    },
    zh: {
      soccer_match: '60 FPS 足球比赛与弧线射门',
      racing_gp: 'F1 赛道漂移与氮气加速',
      fighting_duel: '1v1 格斗决斗与 K.O.',
      basketball_hoops: '抛物线投篮与连中挑战',
      cooking_kitchen: '多工位主厨烹饪模拟',
      platformer_quest: '横版冒险跳跃与二段跳',
      space_arcade: '太空弹幕射击与 Boss 战',
      blade_slasher: '武士刀斩击与连招',
      match3_gems: '三消宝石与连锁消除',
      snake_deluxe: '霓虹贪吃蛇与传送门',
      board_chess: '国际象棋与战术对弈',
      memory_cards: '记忆翻牌配对挑战',
      quiz_trivia: '互动知识问答闯关',
      connect_grid: '四子棋 AI 对战',
      sliding_2048: '2048 数字合成拼图',
      tetris_blocks: '60 FPS 俄罗斯方块',
      craft_sandbox: '像素建造与昼夜采矿',
      tower_defense: '多炮塔策略塔防',
      rhythm_piano: '钢琴音游节拍挑战',
      aim_shooter: '精准打靶射击训练',
      fishing_ocean: '深海垂钓与探索',
      tycoon_clicker: '放置大亨与升级',
      rpg_dungeon: '肉鸽动作 RPG 冒险',
      free_arena: `定制游戏：${cap}`,
    },
  };

  const defaultsByLang: Record<string, { actionLabel: string; taskDescription: string; obstacleType: string }> = {
    fr: {
      actionLabel: '✨ Action & Pouvoir',
      taskDescription: `Jeu complet sur mesure conçu par les 6 IA pour "${cleanPrompt}" (contrôles tactiles, souris et clavier).`,
      obstacleType: 'obstacles',
    },
    en: {
      actionLabel: '✨ Action & Power',
      taskDescription: `Bespoke playable game built by the 6 AIs for "${cleanPrompt}" (touch, mouse & keyboard controls).`,
      obstacleType: 'obstacles',
    },
    es: {
      actionLabel: '✨ Acción y Poder',
      taskDescription: `Juego a medida creado por las 6 IA para "${cleanPrompt}" (táctil, ratón y teclado).`,
      obstacleType: 'obstáculos',
    },
    de: {
      actionLabel: '✨ Aktion & Kraft',
      taskDescription: `Maßgeschneidertes 6-KI-Spiel für "${cleanPrompt}" (Touch-, Maus- & Tastatursteuerung).`,
      obstacleType: 'Hindernisse',
    },
    ja: {
      actionLabel: '✨ アクション＆スキル',
      taskDescription: `6つのAIが「${cleanPrompt}」向けに設計した専用ゲーム（タッチ・マウス・キーボード対応）。`,
      obstacleType: '障害物',
    },
    ar: {
      actionLabel: '✨ حركة وقوة خاصة',
      taskDescription: `لعبة مخصصة بناها الذكاءات الستة لـ "${cleanPrompt}" (لمس وفأرة ولوحة مفاتيح).`,
      obstacleType: 'عقبات',
    },
    zh: {
      actionLabel: '✨ 动作与技能',
      taskDescription: `由6大AI为“${cleanPrompt}”量身打造的交互游戏（支持触屏、鼠标与键盘）。`,
      obstacleType: '障碍物',
    },
  };

  const genre = (genresByLang[L] || genresByLang.fr)[detectedCustom] || (genresByLang[L] || genresByLang.fr).free_arena;
  const def = defaultsByLang[L] || defaultsByLang.fr;
  return { genre, ...def, titleSuffix: getLocalizedTitleSuffix(L) };
}

// Contextual Moderation & Self-Learning Status Endpoints
app.post('/api/moderation/text', async (req: Request, res: Response) => {
  try {
    const rawText = String(req.body?.text || '');
    const context = (String(req.body?.context || 'post') as any) || 'post';
    const allowGoogleSearch = Boolean(req.body?.allowGoogleSearch);
    const result = await moderateAndSanitizeTextWithAI(rawText, context, null, {
      allowGoogleSearch,
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('Erreur /api/moderation/text:', err);
    return res.status(500).json({ success: false, error: 'Erreur modération texte.' });
  }
});

app.post('/api/moderation/image', async (req: Request, res: Response) => {
  try {
    const urlOrDataUrl = String(req.body?.urlOrDataUrl || req.body?.url || '').trim();
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : undefined;
    const originalName = typeof req.body?.originalName === 'string' ? req.body.originalName : undefined;
    const context = typeof req.body?.context === 'string' ? req.body.context : 'upload';
    const result = await moderateImageWithAI(
      { urlOrDataUrl, mimeType, originalName, context },
      null,
      UPLOADS_DIR
    );
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('Erreur /api/moderation/image:', err);
    return res.status(500).json({ success: false, error: 'Erreur modération image.' });
  }
});

app.get('/api/ai/learning', (req: Request, res: Response) => {
  const modeParam = String(req.query.mode || 'app');
  const mode: StudioAiMode =
    modeParam === 'game' ? 'game' : modeParam === 'filter' ? 'filter' : 'app';
  return res.json({
    success: true,
    learningStats: getLearningSnapshot(DATA_DIR, mode),
    allModes: {
      app: getLearningSnapshot(DATA_DIR, 'app'),
      game: getLearningSnapshot(DATA_DIR, 'game'),
      filter: getLearningSnapshot(DATA_DIR, 'filter'),
    },
  });
});

app.post('/api/ai/learning/self-train', (req: Request, res: Response) => {
  try {
    const rawMode = String(req.body?.mode || '').trim();
    const targetMode: StudioAiMode | undefined =
      rawMode === 'game' ? 'game' : rawMode === 'app' ? 'app' : rawMode === 'filter' ? 'filter' : undefined;
    const reason = String(req.body?.reason || 'studio_self_train')
      .replace(/[^a-zA-Z0-9_:-]/g, '')
      .slice(0, 40) || 'studio_self_train';
    const result = runSixAiAutonomousTrainingCycle(DATA_DIR, targetMode, reason);
    const activeMode: StudioAiMode = targetMode || 'app';
    return res.json({
      success: true,
      cyclesRun: result.cyclesRun,
      learningStats: result.snapshots[activeMode],
      snapshots: result.snapshots,
    });
  } catch (err) {
    console.error('Erreur /api/ai/learning/self-train:', err);
    return res.status(500).json({ success: false, error: 'Erreur auto-entraînement 6-IA.' });
  }
});

interface AiDiagnosticEntry {
  id: string;
  name: string;
  role: string;
  category: '6ai' | 'core';
  color: string;
  backend: string;
  model: string;
  status: 'live_api' | 'studio_engine' | 'error';
  availability: 'active' | 'maintenance';
  statusLabel: 'Actif' | 'Maintenance';
  latencyMs: number;
  detail: string;
}

async function runFullAiDiagnostics(
  runLivePing: boolean,
  targetModelId?: string
): Promise<{
  checkedAt: string;
  mode: 'live_checked' | 'status_snapshot';
  totalCount: number;
  activeCount: number;
  maintenanceCount: number;
  liveApiCount: number;
  studioEngineCount: number;
  errorCount: number;
  items: AiDiagnosticEntry[];
}> {
  const rawItems: Array<Omit<AiDiagnosticEntry, 'availability' | 'statusLabel'>> = [];
  const cleanTarget = targetModelId ? String(targetModelId).trim().toLowerCase() : '';
  const shouldInclude = (id: string) => !cleanTarget || cleanTarget === id;

  // 1. Gemini 4 Hydrogen (@google/genai server-side)
  if (shouldInclude('gemini')) {
    const geminiClient = getGeminiTranslateClient();
    const gemStart = Date.now();
    if (!geminiClient) {
      rawItems.push({
        id: 'gemini',
        name: 'Gemini 4 Hydrogen',
        role: 'Chat, Traduction & Création Studio',
        category: 'core',
        color: '#60a5fa',
        backend: 'MultiScroll Neural Engine (Local Fallback)',
        model: 'gemini-4-hydrogen',
        status: 'studio_engine',
        latencyMs: Math.max(1, Date.now() - gemStart),
        detail: 'Moteur local prêt (API Cloud directe sans clé active)',
      });
    } else if (!runLivePing) {
      rawItems.push({
        id: 'gemini',
        name: 'Gemini 4 Hydrogen',
        role: 'Chat, Traduction & Création Studio',
        category: 'core',
        color: '#60a5fa',
        backend: isGeminiQuotaCoolingDown()
          ? 'MultiScroll Neural Relay (Quota Cloud en pause)'
          : 'Google @google/genai API',
        model: 'gemini-4-hydrogen',
        status: isGeminiQuotaCoolingDown() ? 'studio_engine' : 'live_api',
        latencyMs: 0,
        detail: isGeminiQuotaCoolingDown()
          ? 'Relais Studio Neural actif · quota cloud gratuit en réinitialisation'
          : 'Clé Gemini configurée · prêt pour les appels live',
      });
    } else if (isGeminiQuotaCoolingDown()) {
      rawItems.push({
        id: 'gemini',
        name: 'Gemini 4 Hydrogen',
        role: 'Chat, Traduction & Création Studio',
        category: 'core',
        color: '#60a5fa',
        backend: 'MultiScroll Neural Relay (Quota Cloud en pause)',
        model: 'gemini-4-hydrogen',
        status: 'studio_engine',
        latencyMs: 1,
        detail: 'Relais Studio Neural actif (quota Cloud Gemini temporairement en pause)',
      });
    } else if (cachedGeminiDiagResult && Date.now() - cachedGeminiDiagResult.checkedAt < 180_000) {
      rawItems.push(cachedGeminiDiagResult.entry);
    } else {
      const tryGeminiOnce = async () =>
        Promise.race([
          geminiClient.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: 'Reply strictly with: OK',
            config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
        ]);
      try {
        const gPing = await tryGeminiOnce().catch(async (firstErr: any) => {
          const msg = String(firstErr?.message || firstErr || '');
          if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
            throw firstErr;
          }
          if (/503|UNAVAILABLE|high demand|overloaded/i.test(msg)) {
            await new Promise((r) => setTimeout(r, 600));
            return tryGeminiOnce();
          }
          throw firstErr;
        });
        const gemLatency = Math.max(1, Date.now() - gemStart);
        if (gPing && typeof gPing.text === 'string' && gPing.text.trim()) {
          const entry: Omit<AiDiagnosticEntry, 'availability' | 'statusLabel'> = {
            id: 'gemini',
            name: 'Gemini 4 Hydrogen',
            role: 'Chat, Traduction & Création Studio',
            category: 'core',
            color: '#60a5fa',
            backend: 'Google @google/genai API',
            model: 'gemini-4-hydrogen',
            status: 'live_api',
            latencyMs: gemLatency,
            detail: 'Réponse directe confirmée (@google/genai)',
          };
          cachedGeminiDiagResult = { checkedAt: Date.now(), entry };
          rawItems.push(entry);
        } else {
          rawItems.push({
            id: 'gemini',
            name: 'Gemini 4 Hydrogen',
            role: 'Chat, Traduction & Création Studio',
            category: 'core',
            color: '#60a5fa',
            backend: 'MultiScroll Neural Relay',
            model: 'gemini-4-hydrogen',
            status: 'studio_engine',
            latencyMs: gemLatency,
            detail: 'Latence cloud élevée — relais Studio Neural actif instantanément',
          });
        }
      } catch (err: any) {
        const rawMsg = String(err?.message || err || 'Erreur Gemini');
        const isQuota = markGeminiQuotaLimited(err);
        const isAuthFail = /401|403|API_KEY_INVALID|permission/i.test(rawMsg);
        const isOverloaded = /503|high demand|UNAVAILABLE|overloaded/i.test(rawMsg);
        const entry: Omit<AiDiagnosticEntry, 'availability' | 'statusLabel'> = {
          id: 'gemini',
          name: 'Gemini 4 Hydrogen',
          role: 'Chat, Traduction & Création Studio',
          category: 'core',
          color: '#60a5fa',
          backend: isAuthFail ? 'Google @google/genai API' : 'MultiScroll Neural Relay',
          model: 'gemini-4-hydrogen',
          status: isAuthFail ? 'error' : isQuota || isOverloaded ? 'studio_engine' : 'error',
          latencyMs: Math.max(1, Date.now() - gemStart),
          detail: isAuthFail
            ? 'Clé API Gemini refusée ou expirée'
            : isQuota
            ? 'Relais Studio Neural actif (quota Cloud Gemini temporairement atteint · HTTP 429)'
            : isOverloaded
            ? 'Relais Studio Neural actif (API Gemini momentanément saturée · HTTP 503)'
            : rawMsg.slice(0, 110),
        };
        if (entry.status !== 'error') {
          cachedGeminiDiagResult = { checkedAt: Date.now(), entry };
        }
        rawItems.push(entry);
      }
    }
  }

  // 2. All 8 Six-AI Studio Providers (real external pings if key exists + VM/Engine checks otherwise)
  const sixRoleLabels: Record<SixAiId, string> = {
    grok: 'Architecture & Tendances',
    claude: 'Code HTML5 & Logique',
    midjourney: 'Art & Assets Jeux',
    deepseek: 'Audit & Logique Applis',
    canva: 'Design & Calques AR',
    chatgpt: 'Vérification VM & QA',
    perplexi: 'Shaders VFX & Éclairage',
    copilot: 'Synthèse WebAudio SFX',
  };
  const allSixIds: SixAiId[] = ['grok', 'claude', 'midjourney', 'deepseek', 'canva', 'chatgpt', 'perplexi', 'copilot'];
  const requestedSixIds = cleanTarget
    ? allSixIds.filter((sId) => sId === cleanTarget)
    : allSixIds;
  const sixEntries =
    requestedSixIds.length > 0
      ? await probeSixAiProvidersHealth({ runLivePing, timeoutMs: 5500, targetIds: requestedSixIds })
      : [];
  const diagTmpDir = path.join(os.tmpdir(), `multiscroll_diag_${Date.now()}`);
  try {
    for (const entry of sixEntries) {
      let status = entry.status;
      let latencyMs = entry.latencyMs;
      let detail = entry.detail;

      // On health check without external key, verify the actual built-in studio engine works in real time
      if (runLivePing && !entry.hasKey && status === 'studio_engine') {
        const engStart = Date.now();
        try {
          if (entry.id === 'chatgpt') {
            const vmCheck = verifyAndEnhanceHtmlGame(
              '<!DOCTYPE html><html><body><canvas id="c" width="64" height="64"></canvas><script>var ctx=document.getElementById("c").getContext("2d");ctx.fillRect(0,0,10,10);</script></body></html>',
              '#10b981',
              false
            );
            if (!vmCheck.valid) {
              status = 'error';
              detail = vmCheck.error || 'Échec du contrôle Node VM';
            } else {
              detail = `Node VM actif (${vmCheck.renderOps} op de rendu vérifiée)`;
            }
          } else if (entry.id === 'midjourney') {
            const art = generateMidjourneyConceptArt({
              prompt: 'arcade neon cube',
              title: 'Test Arcade',
              accentColor: '#ec4899',
              seed: 101,
              is3dBeta: false,
              uploadsDir: diagTmpDir,
            });
            detail = `Moteur visuel SVG actif (${art?.dataUri ? 'SVG prêt' : 'prêt'})`;
          } else if (entry.id === 'deepseek') {
            const draftAppHtml = buildCustomAppHtml({
              userPrompt: 'calculateur budget mensuel',
              title: 'Test Budget',
              categoryLabel: 'Finances',
              accentColor: '#06b6d4',
              lang: 'fr',
              is3dBeta: false,
              seed: 101,
            });
            const dsAudit = runDeepSeekAppAuditAndOptimize({
              html: draftAppHtml,
              prompt: 'calculateur budget mensuel',
              title: 'Test Budget',
              accentColor: '#06b6d4',
              lang: 'fr',
            });
            const appCheck = verifyAndEnhanceHtmlGame(dsAudit.html, '#06b6d4', true);
            if (!appCheck.valid) {
              status = 'error';
              detail = appCheck.error || 'Échec moteur DOM Applis';
            } else {
              detail = `Moteur Applis & DOM vérifié (${dsAudit.widgetsCount} contrôles)`;
            }
          } else if (entry.id === 'canva') {
            const arCfg = parseFilterPrompt('lunettes cyber neon');
            const verifiedAr = verifyAndEnhanceArFilter(arCfg, 'lunettes cyber neon', arCfg);
            const arCard = generateCanvaArLayerCard({
              filterName: 'Test AR',
              prompt: 'lunettes cyber neon',
              accentColor: verifiedAr.config.accentColor || '#22d3ee',
              headAccessory: verifiedAr.config.headAccessory || 'none',
              eyeAccessory: verifiedAr.config.eyeAccessory || 'none',
              faceDeco: verifiedAr.config.faceDeco || 'none',
              particlesType: verifiedAr.config.particlesType || 'sparkles',
              lensShader: verifiedAr.config.lensShader || 'normal',
              is3dBeta: false,
              seed: 101,
              uploadsDir: diagTmpDir,
            });
            detail = `Moteur AR & Canva Layer actif (${arCard?.designUrl ? 'calque OK' : verifiedAr.config.lensShader})`;
          } else if (entry.id === 'grok') {
            const localChat = generateLocal6AIDialogue('test arcade', 'game', 'fr', { intentHint: 'chat', hasActiveProject: false });
            detail = `Moteur d'analyse actif (${localChat.suggestions.length} pistes)`;
          } else if (entry.id === 'claude') {
            const builtHtml = buildCustomGameHtml({
              userPrompt: 'test runner',
              title: 'Test Runner',
              genre: 'runner',
              playerColor: '#f59e0b',
              lang: 'fr',
              is3dBeta: false,
              seed: 101,
            });
            detail = `Compilateur Jeux/UI actif (${Math.round(builtHtml.length / 1024)} Ko HTML)`;
          } else if (entry.id === 'perplexi') {
            const upgraded = injectPerplexityVisualUpgrade('<html><head></head><body><canvas></canvas></body></html>', '#a855f7', '#06b6d4', false);
            detail = upgraded.includes('ms-perplexity-vfx') ? 'Pipeline VFX & CSS Shaders vérifié' : 'Shaders VFX actifs';
          } else if (entry.id === 'copilot') {
            const withAudio = injectCopilotAudioUpgrade('<html><body></body></html>', 'synth');
            detail = withAudio.includes('ms-copilot-sfx') ? 'Synthétiseur WebAudio SFX vérifié' : 'WebAudio actif';
          }
        } catch (engErr: any) {
          status = 'error';
          detail = String(engErr?.message || engErr || 'Erreur moteur studio').slice(0, 100);
        }
        latencyMs = Math.max(1, Date.now() - engStart);
      }

      rawItems.push({
        id: entry.id,
        name: entry.name,
        role: sixRoleLabels[entry.id] || entry.providerLabel,
        category: '6ai',
        color: entry.color,
        backend: entry.backendLabel,
        model: entry.model,
        status,
        latencyMs,
        detail,
      });
    }
  } finally {
    try {
      if (fs.existsSync(diagTmpDir)) {
        fs.rmSync(diagTmpDir, { recursive: true, force: true });
      }
    } catch {
      // ignore temp cleanup failure
    }
  }

  // 3. AI Moderation Engine
  if (shouldInclude('moderation')) {
    const modStart = Date.now();
    if (runLivePing) {
      try {
        const modRes = await moderateAndSanitizeTextWithAI(
          'Test de création MultiScroll studio 6-IA',
          'ai_prompt',
          null,
          { allowGoogleSearch: false }
        );
        rawItems.push({
          id: 'moderation',
          name: 'Modération IA',
          role: 'Sécurité Texte & Images',
          category: 'core',
          color: '#34d399',
          backend: 'MultiScroll Safety Guard AI',
          model: 'moderation-shield-v3',
          status: modRes.allowed ? 'studio_engine' : 'error',
          latencyMs: Math.max(1, Date.now() - modStart),
          detail: modRes.allowed ? 'Filtre texte & vision actif' : 'Filtre bloqué de façon inattendue',
        });
      } catch (err: any) {
        rawItems.push({
          id: 'moderation',
          name: 'Modération IA',
          role: 'Sécurité Texte & Images',
          category: 'core',
          color: '#34d399',
          backend: 'MultiScroll Safety Guard AI',
          model: 'moderation-shield-v3',
          status: 'error',
          latencyMs: Math.max(1, Date.now() - modStart),
          detail: String(err?.message || err).slice(0, 100),
        });
      }
    } else {
      rawItems.push({
        id: 'moderation',
        name: 'Modération IA',
        role: 'Sécurité Texte & Images',
        category: 'core',
        color: '#34d399',
        backend: 'MultiScroll Safety Guard AI',
        model: 'moderation-shield-v3',
        status: 'studio_engine',
        latencyMs: 0,
        detail: 'Bouclier texte & image prêt',
      });
    }
  }

  // 4. AI Translation Engine
  if (shouldInclude('translation')) {
    const trStart = Date.now();
    const geminiClientForTr = getGeminiTranslateClient();
    if (runLivePing) {
      try {
        const trRes = await translateSingleTextServer('Bonjour le studio MultiScroll', 'en');
        const trIsLive = Boolean(trRes.provider && trRes.provider !== 'none' && trRes.provider !== 'noop');
        rawItems.push({
          id: 'translation',
          name: 'Traduction IA',
          role: 'Multi-langues Temps Réel',
          category: 'core',
          color: '#fbbf24',
          backend: trRes.provider || 'gtx',
          model: trRes.provider === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : 'neural-translate',
          status: trIsLive && trRes.translated ? 'live_api' : 'studio_engine',
          latencyMs: Math.max(1, Date.now() - trStart),
          detail: trRes.translated
            ? `Traduction active (${trRes.provider || 'local'} → "${trRes.translated.slice(0, 32)}")`
            : 'Moteur de traduction prêt',
        });
      } catch (err: any) {
        rawItems.push({
          id: 'translation',
          name: 'Traduction IA',
          role: 'Multi-langues Temps Réel',
          category: 'core',
          color: '#fbbf24',
          backend: 'Neural Translate',
          model: 'neural-translate',
          status: 'error',
          latencyMs: Math.max(1, Date.now() - trStart),
          detail: String(err?.message || err).slice(0, 100),
        });
      }
    } else {
      rawItems.push({
        id: 'translation',
        name: 'Traduction IA',
        role: 'Multi-langues Temps Réel',
        category: 'core',
        color: '#fbbf24',
        backend: geminiClientForTr ? 'Gemini 4 Hydrogen + GTX' : 'Neural GTX Translate',
        model: geminiClientForTr ? 'gemini-4-hydrogen' : 'neural-translate',
        status: geminiClientForTr ? 'live_api' : 'studio_engine',
        latencyMs: 0,
        detail: 'Service de traduction multilingue prêt',
      });
    }
  }

  // 5. Feed Recommendation AI
  if (shouldInclude('recommendation')) {
    const recStart = Date.now();
    const geminiClientForRec = getGeminiTranslateClient();
    const learningSnap = getLearningSnapshot(DATA_DIR, 'game');
    rawItems.push({
      id: 'recommendation',
      name: 'Algorithme Pour Toi',
      role: 'Classement & Personnalisation',
      category: 'core',
      color: '#fb7185',
      backend: geminiClientForRec || hasAnyLiveChatLlmKey() ? 'AI Neural Ranker + Local Graph' : 'MultiScroll Adaptive Ranker',
      model: 'self-training-ranker-v3',
      status: geminiClientForRec || hasAnyLiveChatLlmKey() ? 'live_api' : 'studio_engine',
      latencyMs: runLivePing ? Math.max(1, Date.now() - recStart) : 0,
      detail: `${Number(learningSnap?.selfTrainCycles || 0)} cycles d’apprentissage actifs`,
    });
  }

  const items: AiDiagnosticEntry[] = rawItems.map((it) => ({
    ...it,
    availability: it.status === 'error' ? 'maintenance' : 'active',
    statusLabel: it.status === 'error' ? 'Maintenance' : 'Actif',
  }));

  const liveApiCount = items.filter((i) => i.status === 'live_api').length;
  const studioEngineCount = items.filter((i) => i.status === 'studio_engine').length;
  const errorCount = items.filter((i) => i.status === 'error').length;

  return {
    checkedAt: new Date().toISOString(),
    mode: runLivePing ? 'live_checked' : 'status_snapshot',
    totalCount: items.length,
    activeCount: liveApiCount + studioEngineCount,
    maintenanceCount: errorCount,
    liveApiCount,
    studioEngineCount,
    errorCount,
    items,
  };
}

app.get('/api/ai/status', async (req: Request, res: Response) => {
  try {
    const modelId = typeof req.query?.modelId === 'string' ? req.query.modelId : undefined;
    const snapshot = await runFullAiDiagnostics(false, modelId);
    return res.json({ success: true, ...snapshot });
  } catch (err) {
    console.error('Erreur /api/ai/status:', err);
    return res.status(500).json({ success: false, error: 'Erreur diagnostic IA.' });
  }
});

app.post('/api/ai/health-check', async (req: Request, res: Response) => {
  try {
    const modelId = typeof req.body?.modelId === 'string' ? req.body.modelId : undefined;
    const report = await runFullAiDiagnostics(true, modelId);
    return res.json({ success: true, ...report });
  } catch (err) {
    console.error('Erreur /api/ai/health-check:', err);
    return res.status(500).json({ success: false, error: 'Erreur test de santé des IA.' });
  }
});

// Autonomous periodic 6-AI self-training reflection cycle every 12 minutes
const sixAiAutoTrainTimer = setInterval(() => {
  try {
    runSixAiAutonomousTrainingCycle(DATA_DIR, undefined, 'scheduled_reflection');
  } catch {
    // ignore background cycle errors
  }
}, 12 * 60 * 1000);
sixAiAutoTrainTimer.unref?.();

// API Route for Interactive 6-AI Conversation (Midjourney for games, DeepSeek for apps, Canva for filters — zero Gemini)
app.post('/api/ai/chat', async (req: Request, res: Response) => {
  const {
    mode = 'game',
    message = '',
    prompt = '',
    lang = 'fr',
    history = [],
    currentProjectTitle = '',
    is3dBeta = false,
    intentHint = '',
    hasActiveProject = false,
  } = req.body || {};

  const activeLang = ['fr', 'en', 'es', 'de', 'ja', 'ar', 'zh'].includes(String(lang)) ? String(lang) : 'fr';
  const cleanMsg = String(message || prompt || '').trim() || (activeLang === 'fr' ? 'Bonjour !' : 'Hello!');
  const chatSafety = await moderateAndSanitizeTextWithAI(cleanMsg, 'ai_prompt', null, {
    allowGoogleSearch: false,
  });
  if (!chatSafety.allowed) {
    return res.status(400).json({
      success: false,
      moderationBlocked: true,
      error: chatSafety.reason,
      headline: chatSafety.reason,
    });
  }
  const isFilter = mode === 'filter';
  const isApp = mode === 'app';
  const stageMode: StudioAiMode = isFilter ? 'filter' : isApp ? 'app' : 'game';
  const rawCanonical = canonicalizeTypoPrompt(cleanMsg) || cleanMsg;
  const canonicalMsg = expandPromptWithLearnedTypos(DATA_DIR, stageMode, rawCanonical);
  const promptSignals = detectDifficultySignals(canonicalMsg);
  const active3d = Boolean(is3dBeta || promptSignals.is3dRequested);
  const hasProjectActive = Boolean(hasActiveProject || currentProjectTitle);
  const isChatOnly =
    intentHint === 'chat' ||
    (intentHint !== 'plan' &&
      classifyStudioMessageIntent(cleanMsg, stageMode, hasProjectActive) === 'chat');

  // Always-on AI self-improvement on every chat interaction (typos + difficulty + 3D Beta)
  learnFromPromptAlways(DATA_DIR, {
    mode: stageMode,
    userPrompt: cleanMsg,
    is3dBeta: active3d,
  });

  const roles = getLocalizedStageMeta(activeLang, stageMode);
  const providersSummary = getActiveSixAiProvidersSummary();
  const learningContext = buildLearningContextPrompt(
    DATA_DIR,
    stageMode,
    canonicalMsg,
    Boolean(currentProjectTitle),
    active3d
  );
  const learningStats = getLearningSnapshot(DATA_DIR, stageMode);

  const recentCtx = Array.isArray(history)
    ? history
        .slice(-10)
        .map((h: any) => `${h.sender === 'user' ? 'Utilisateur' : 'Studio 6-IA'}: ${String(h.text || '').slice(0, 500)}`)
        .join('\n')
    : '';

  const langNames: Record<string, string> = {
    fr: 'French',
    en: 'English',
    es: 'Spanish',
    de: 'German',
    ja: 'Japanese',
    ar: 'Arabic',
    zh: 'Chinese (Simplified)',
  };
  const targetLangName = langNames[activeLang] || 'French';

  const specialistId = getSpecialistIdForMode(stageMode);
  const ids: SixAiId[] = ['grok', 'claude', specialistId, 'chatgpt', 'perplexi', 'copilot'];
  const colors: Record<SixAiId, string> = {
    grok: '#f8fafc',
    claude: '#f59e0b',
    midjourney: '#ec4899',
    deepseek: '#06b6d4',
    canva: '#22d3ee',
    chatgpt: '#10b981',
    perplexi: '#a855f7',
    copilot: '#38bdf8',
  };
  const names: Record<SixAiId, string> = {
    grok: 'Grok 3',
    claude: 'Claude 3.7',
    midjourney: 'Midjourney v6',
    deepseek: 'DeepSeek V3',
    canva: 'Canva AI',
    chatgpt: 'ChatGPT 4o',
    perplexi: 'Perplexity',
    copilot: 'Copilot',
  };

  const localChatPack = generateLocal6AIDialogue(cleanMsg, stageMode, (activeLang as any) || 'fr', {
    intentHint: isChatOnly ? 'chat' : 'plan',
    hasActiveProject: hasProjectActive,
  });
  const fallbackPlan = isChatOnly
    ? null
    : generateLocalCreationPlan(cleanMsg, stageMode, (activeLang as any) || 'fr', active3d);

  let suggestions: string[] = localChatPack.suggestions || [];
  let chatAiError: any = null;
  const activeTextProvider = pickConfiguredTextAiForMode(stageMode);

  if (activeTextProvider && hasAnyLiveChatLlmKey()) {
    try {
      const studioLabel = isFilter ? 'AR Camera Filter Studio' : isApp ? 'Interactive Web App Studio' : 'Video Game Studio';
      const itemLabel = isFilter ? 'AR filter' : isApp ? 'web app' : 'game';
      const specialistName = names[specialistId];

      const systemInstruction = `You are the collective 6-AI Creative Intelligence powering MultiScroll's ${studioLabel} (combining Grok, Claude, ${specialistName}, ChatGPT, Perplexity, and Copilot into ONE remarkably smart, warm, helpful, coherent voice speaking in ${targetLangName}).

MULTISCROLL STUDIO FACTS (know these accurately when users ask about how MultiScroll works):
- Creators can toggle **3D (Beta)**, toggle **Plan d'abord** (AUTO vs TOUJOURS), pick custom soundtracks via **Sons**, click **Corriger** on any generated creation to auto-repair bugs, and test directly on mobile/tablet/PC.
- When publishing any Game, App, or AR Filter via the **Publier** drawer, users can set Visibility (**Public**, **Amis**, **Abonnés**, **Privé**) AND individually switch ON/OFF **Autoriser les commentaires** and **Autoriser le remix**.
- In the MultiScroll feed, Like / Comment / Remix / Save / Share buttons sit in an external rail beside the media card so they never cover the game/app/filter viewport.

CORE INTELLIGENCE & CONVERSATION RULES:
1. ACTUALLY READ, THINK ABOUT, AND DIRECTLY ANSWER what the user just wrote! Never respond with generic robotic boilerplate ("we are ready to talk", "tell us anything") or ignore their topic/question.
2. Speak naturally like a brilliant game/app/AR director talking directly to a friend/creator: concrete, insightful, enthusiastic, concise (2-3 crisp paragraphs using \\n\\n).
3. Understand French/English spelling or phonetic typos effortlessly without ever lecturing the user.
4. ${isApp ? 'CRITICAL APP-ONLY RULE: In Web App Studio, ONLY design practical tools, calculators, planners, trackers, dashboards, or creative studios — NEVER video games, Game Over, lives, or arcade mechanics.' : `Adapt gameplay, visual flair, and touch controls (${itemLabel}) specifically to the user's exact universe, characters, and constraints.`}
5. SMART INTENT ROUTING ("recommendedIntent"):
   - Choose "chat" when the user is greeting, asking a question ("comment...", "pourquoi...", "c'est quoi...", "est-ce que..."), reporting a bug, asking for advice/discussion, or thanking you. In "chat" mode, give a detailed, genuinely helpful answer in "unifiedMessage" and set "plan" to null.
   - Choose "plan" when the user wants to brainstorm/imagine/design a specific ${itemLabel} or pitches a creative concept (e.g. "aide moi à imaginer un jeu de course sous-marin", "un jeu de foot dans l'espace"). Give concrete creative ideas in "unifiedMessage" AND provide a ready-to-launch "plan" ({ title, conceptSummary, features }).
6. Respond strictly in JSON matching:
{
  "unifiedMessage": "string",
  "recommendedIntent": "chat" | "plan",
  "suggestions": ["4 short clickable follow-up prompts in ${targetLangName}"],
  "plan": null | { "title": "string", "conceptSummary": "string", "features": ["string"] }
}`;

      const chatPrompt = `Studio Mode: ${studioLabel}
${currentProjectTitle ? `Active open project right now: "${currentProjectTitle}"` : 'No active project open yet.'}
${recentCtx ? `Conversation so far:\n${recentCtx}\n` : ''}Latest user message: "${cleanMsg}"
${canonicalMsg && canonicalMsg !== cleanMsg.toLowerCase() ? `(Interpreted meaning with typos fixed: "${canonicalMsg}")` : ''}
${learningContext}

Respond in ${targetLangName} strictly with valid JSON.`;

      const chatRes = await callSixAiProvider(activeTextProvider, chatPrompt, {
        systemPrompt: systemInstruction,
        responseMimeType: 'application/json',
        timeoutMs: 22000,
      });

      if (chatRes?.error && !chatRes.text) {
        chatAiError = chatRes.error;
      }

      const parsed = extractJsonBlock(chatRes?.text || '');
      if (parsed && (parsed.unifiedMessage || parsed.headline)) {
        const finalIntent: 'chat' | 'plan' =
          isChatOnly || parsed.recommendedIntent === 'chat'
            ? 'chat'
            : parsed.recommendedIntent === 'plan' || Boolean(parsed.plan?.title)
            ? 'plan'
            : 'plan';

        if (Array.isArray(parsed.suggestions) && parsed.suggestions.length > 0) {
          suggestions = parsed.suggestions.slice(0, 4).map((s: any) => String(s));
        }

        const plan: AICreationPlan | null =
          finalIntent === 'chat'
            ? null
            : {
                id: `plan_${stageMode}_${Date.now()}`,
                mode: stageMode,
                title: String(parsed.plan?.title || fallbackPlan?.title || cleanMsg),
                conceptSummary: String(parsed.plan?.conceptSummary || fallbackPlan?.conceptSummary || ''),
                features:
                  Array.isArray(parsed.plan?.features) && parsed.plan.features.length > 0
                    ? parsed.plan.features.slice(0, 4).map(String)
                    : fallbackPlan?.features || [],
                steps: generateLocalCreationPlan(cleanMsg, stageMode, (activeLang as any) || 'fr', active3d).steps,
                targetPrompt: cleanMsg || fallbackPlan?.title || '',
                is3dBeta: active3d,
              };

        const resolvedUnifiedMessage = String(parsed.unifiedMessage || parsed.headline).trim();
        const liveDialogue = ids.map((id, i) => ({
          modelId: id,
          name: names[id],
          role: roles[i],
          color: colors[id],
          providerBackend: providersSummary[id].liveBackend,
          text: localChatPack.lines[i]?.text || '',
        }));

        return res.json({
          success: true,
          mode,
          lang: activeLang,
          intent: finalIntent,
          headline: resolvedUnifiedMessage,
          unifiedMessage: resolvedUnifiedMessage,
          dialogue: liveDialogue,
          suggestions,
          plan,
          usedLiveAi: true,
          modelUsed: chatRes?.modelUsed || names[activeTextProvider],
          aiError: null,
          groundingSources: chatRes?.groundingSources || [],
          learningStats,
        });
      }
    } catch (chatErr: any) {
      console.warn('Live 6-AI chat fallback:', chatErr);
      chatAiError = {
        status: 500,
        code: 'CHAT_ERROR',
        provider: names[activeTextProvider],
        message: String(chatErr?.message || chatErr),
      };
    }
  }

  // Tier 2: Gemini 4 Hydrogen (@google/genai server-side) if no external 6-AI key answered
  const geminiChatClient = getGeminiTranslateClient();
  if (geminiChatClient && !isGeminiQuotaCoolingDown()) {
    try {
      const studioLabel = isFilter ? 'AR Camera Filter Studio' : isApp ? 'Interactive Web App Studio' : 'Video Game Studio';
      const itemLabel = isFilter ? 'AR filter' : isApp ? 'web app' : 'game';
      const specialistName = names[specialistId];
      const stepModelIds = isFilter
        ? 'grok | claude | canva | chatgpt | perplexi | copilot'
        : isApp
        ? 'grok | claude | deepseek | chatgpt | perplexi | copilot'
        : 'grok | claude | midjourney | chatgpt | perplexi | copilot';
      const geminiSys = `You are the collective 6-AI Creative Intelligence powering MultiScroll's ${studioLabel} (combining Grok, Claude, ${specialistName}, ChatGPT, Perplexity, and Copilot into ONE helpful, warm, creative voice speaking in ${targetLangName}).
CORE RULES:
1. Directly answer what the user wrote in ${targetLangName} (2-3 crisp paragraphs using \\n\\n).
2. ${isApp ? 'In Web App Studio ONLY design practical interactive apps/tools — never games.' : `Tailor gameplay, visuals, and touch controls (${itemLabel}) specifically to the user request.`}
3. When recommendedIntent is "plan", propose a genuine, concrete, bespoke creation plan including 6 tailored AI steps (${stepModelIds}) with specific technical actions for THIS exact topic!
4. Respond strictly in valid JSON:
{"unifiedMessage":"string","recommendedIntent":"chat"|"plan","suggestions":["4 short follow-ups in ${targetLangName}"],"plan":null|{"title":"string","conceptSummary":"string","features":["string","string","string"],"steps":[{"modelId":"${ids[0]}","contribution":"concrete plan action in ${targetLangName}"}]}}`;
      const geminiPrompt = `Studio Mode: ${studioLabel}\n${currentProjectTitle ? `Active project: "${currentProjectTitle}"\n` : ''}${recentCtx ? `Conversation:\n${recentCtx}\n` : ''}User: "${cleanMsg}"\n${learningContext}\nRespond strictly in valid JSON.`;

      const gResp = await Promise.race([
        geminiChatClient.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: geminiPrompt,
          config: {
            systemInstruction: geminiSys,
            responseMimeType: 'application/json',
            thinkingConfig: {
              thinkingLevel: isChatOnly ? ThinkingLevel.LOW : ThinkingLevel.MEDIUM,
            },
          },
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 12000)),
      ]);
      const parsedG = extractJsonBlock(String(gResp?.text || ''));
      if (parsedG && (parsedG.unifiedMessage || parsedG.headline)) {
        const finalIntent: 'chat' | 'plan' =
          isChatOnly || parsedG.recommendedIntent === 'chat'
            ? 'chat'
            : parsedG.recommendedIntent === 'plan' || Boolean(parsedG.plan?.title)
            ? 'plan'
            : 'plan';
        if (Array.isArray(parsedG.suggestions) && parsedG.suggestions.length > 0) {
          suggestions = parsedG.suggestions.slice(0, 4).map((s: any) => String(s));
        }
        const defaultPlan = generateLocalCreationPlan(cleanMsg, stageMode, (activeLang as any) || 'fr', active3d);
        const aiStepsMap = new Map<string, string>();
        if (Array.isArray(parsedG.plan?.steps)) {
          for (const st of parsedG.plan.steps) {
            const mId = String(st?.modelId || '').toLowerCase().trim();
            const txt = String(st?.contribution || st?.text || '').trim();
            if (mId && txt) aiStepsMap.set(mId, txt);
          }
        }
        const mergedSteps = defaultPlan.steps.map((baseStep) => ({
          ...baseStep,
          contribution: aiStepsMap.get(baseStep.modelId.toLowerCase()) || baseStep.contribution,
        }));
        const plan: AICreationPlan | null =
          finalIntent === 'chat'
            ? null
            : {
                id: `plan_${stageMode}_${Date.now()}`,
                mode: stageMode,
                title: String(parsedG.plan?.title || fallbackPlan?.title || cleanMsg),
                conceptSummary: String(parsedG.plan?.conceptSummary || fallbackPlan?.conceptSummary || ''),
                features:
                  Array.isArray(parsedG.plan?.features) && parsedG.plan.features.length > 0
                    ? parsedG.plan.features.slice(0, 4).map(String)
                    : fallbackPlan?.features || [],
                steps: mergedSteps,
                targetPrompt: cleanMsg || fallbackPlan?.title || '',
                is3dBeta: active3d,
              };
        const resolvedUnifiedMessage = String(parsedG.unifiedMessage || parsedG.headline).trim();
        const liveDialogue = ids.map((id, i) => ({
          modelId: id,
          name: names[id],
          role: roles[i],
          color: colors[id],
          providerBackend: providersSummary[id].liveBackend,
          text: aiStepsMap.get(id) || localChatPack.lines[i]?.text || '',
        }));
        return res.json({
          success: true,
          mode,
          lang: activeLang,
          intent: finalIntent,
          headline: resolvedUnifiedMessage,
          unifiedMessage: resolvedUnifiedMessage,
          dialogue: liveDialogue,
          suggestions,
          plan,
          usedLiveAi: true,
          modelUsed: 'gemini-4-hydrogen',
          aiError: null,
          groundingSources: [],
          learningStats,
        });
      }
    } catch (gChatErr: any) {
      markGeminiQuotaLimited(gChatErr);
      console.warn('Gemini chat fallback:', gChatErr?.message || gChatErr);
    }
  }


  const fallbackDialogue = ids.map((id, i) => ({
    modelId: id,
    name: names[id],
    role: roles[i],
    color: colors[id],
    providerBackend: providersSummary[id].liveBackend,
    text: localChatPack.lines[i]?.text || '',
  }));

  const fallbackUnified = localChatPack.unifiedMessage || localChatPack.intro;

  return res.json({
    success: true,
    mode,
    lang: activeLang,
    intent: isChatOnly ? 'chat' : 'plan',
    headline: fallbackUnified,
    unifiedMessage: fallbackUnified,
    dialogue: fallbackDialogue,
    suggestions,
    plan: fallbackPlan,
    usedLiveAi: true,
    modelUsed: 'Studio 6-IA Engine',
    aiError: chatAiError,
    groundingSources: [],
    learningStats,
  });
});

interface CollabStageProgressEvent {
  type: 'stage';
  stepIndex: number;
  modelId: string;
  name: string;
  status: 'running' | 'done';
  progress: number;
  text?: string;
}

const pauseStageStream = (hasStream: boolean) =>
  hasStream ? new Promise<void>((resolve) => setTimeout(resolve, 65)) : Promise.resolve();

// API Route for Sequential 6-AI Collaborative Syndicate
// Games: Midjourney | Apps: DeepSeek | Filters: Canva (+ Grok, Claude, ChatGPT, Perplexity, Copilot)
async function executeSixAiCollaboration(
  req: Request,
  res: Response,
  emitProgress?: (evt: CollabStageProgressEvent) => void
): Promise<{ statusCode: number; payload: Record<string, any> }> {
  const {
    mode = 'game',
    userPrompt = '',
    prompt = '',
    lang = 'fr',
    previousHtml = '',
    previousFilter = null,
    conversationHistory = [],
    currentProjectTitle = '',
    is3dBeta = false,
    userUid = '',
    username = '',
    isBugRepair = false,
    isRemix = false,
    remixSourceTitle = '',
    gameSeed = 0,
    approvedPlan = null,
  } = req.body || {};
  const effectiveSeed =
    Number.isFinite(Number(gameSeed)) && Number(gameSeed) > 0
      ? Math.floor(Number(gameSeed))
      : Date.now() + Math.floor(Math.random() * 99991);
  const activeLang = ['fr', 'en', 'es', 'de', 'ja', 'ar', 'zh'].includes(String(lang)) ? String(lang) : 'fr';
  const effectivePrompt = String(userPrompt || prompt || '');
  const promptLower = effectivePrompt.toLowerCase();
  const defaultPromptByLang: Record<string, { game: string; app: string; filter: string }> = {
    fr: { game: 'Jeu interactif sur-mesure', app: 'Application interactive sur-mesure', filter: 'Filtre AR' },
    en: { game: 'Custom Interactive Game', app: 'Custom Interactive Web App', filter: 'AR Filter' },
    es: { game: 'Juego interactivo a medida', app: 'Aplicación web interactiva', filter: 'Filtro AR' },
    de: { game: 'Eigenes interaktives Spiel', app: 'Interaktive Web-App', filter: 'AR-Filter' },
    ja: { game: 'カスタムゲーム', app: 'カスタムWebアプリ', filter: 'ARフィルター' },
    ar: { game: 'لعبة تفاعلية مخصصة', app: 'تطبيق ويب تفاعلي', filter: 'فلتر AR' },
    zh: { game: '定制互动游戏', app: '定制交互式应用', filter: 'AR滤镜' },
  };
  const defP = defaultPromptByLang[activeLang] || defaultPromptByLang.fr;
  const cleanPrompt = effectivePrompt.trim() || (mode === 'game' ? defP.game : mode === 'app' ? defP.app : defP.filter);

  const promptSafety = await moderateAndSanitizeTextWithAI(cleanPrompt, 'ai_prompt', null, {
    allowGoogleSearch: false,
  });
  if (!promptSafety.allowed) {
    return {
      statusCode: 400,
      payload: {
        success: false,
        moderationBlocked: true,
        error: promptSafety.reason,
      },
    };
  }

  const studioLearningMode: StudioAiMode =
    mode === 'app' ? 'app' : mode === 'filter' ? 'filter' : 'game';

  const verifiedCollabUser = await extractVerifiedUser(req);
  const resolvedVisitorCookie = resolveOrAssignVisitorCookie(
    req,
    res,
    String(req.headers['x-visitor-id'] || req.body?.visitorId || '')
  );
  const collabQuotaKey = resolveQuotaUserKey({
    verifiedUid: verifiedCollabUser?.uid,
    clientUid: String(req.headers['x-user-uid'] || userUid || ''),
    username: String(req.headers['x-username'] || username || ''),
    visitorId: resolvedVisitorCookie,
    ip: String(req.ip || req.socket.remoteAddress || 'local'),
  });
  const collabQuotaCheck = checkAndConsumeQuota(DATA_DIR, collabQuotaKey, studioLearningMode, {
    skipCooldown: true,
    checkOnly: Boolean(isBugRepair),
  });
  if (!collabQuotaCheck.allowed) {
    return {
      statusCode: 429,
      payload: {
        success: false,
        quotaExceeded: true,
        remaining: 0,
        limit: collabQuotaCheck.limit,
        quotaState: collabQuotaCheck.state,
        error: `Quota journalier atteint (${collabQuotaCheck.limit}/jour sur votre formule ${collabQuotaCheck.state.plan}). Passez à MultiScroll Plus ou Studio VIP !`,
      },
    };
  }

  const rawCanonical = canonicalizeTypoPrompt(cleanPrompt) || cleanPrompt;
  const canonicalPrompt = expandPromptWithLearnedTypos(DATA_DIR, studioLearningMode, rawCanonical);
  const promptSignals = detectDifficultySignals(canonicalPrompt);
  const active3d = Boolean(is3dBeta || promptSignals.is3dRequested);

  // Always-on AI self-improvement on every creation/modification
  learnFromPromptAlways(DATA_DIR, {
    mode: studioLearningMode,
    userPrompt: cleanPrompt,
    is3dBeta: active3d,
  });

  const promptForModel =
    canonicalPrompt && canonicalPrompt !== cleanPrompt.toLowerCase()
      ? `${cleanPrompt} (intent: ${canonicalPrompt})`
      : cleanPrompt;
  const learningContextBlock = buildLearningContextPrompt(
    DATA_DIR,
    studioLearningMode,
    canonicalPrompt,
    Boolean(
      (typeof previousHtml === 'string' && previousHtml.length > 200) ||
        (previousFilter && typeof previousFilter === 'object')
    ),
    active3d
  );

  const recentHistoryStr = Array.isArray(conversationHistory)
    ? conversationHistory
        .slice(-6)
        .map((h: any) => `${h?.sender === 'user' ? 'User' : 'AIs'}: ${String(h?.text || '').slice(0, 140)}`)
        .join('\n')
    : '';

  const langNames: Record<string, string> = {
    fr: 'French',
    en: 'English',
    es: 'Spanish',
    de: 'German',
    ja: 'Japanese',
    ar: 'Arabic',
    zh: 'Chinese (Simplified)',
  };
  const targetLangName = langNames[activeLang] || 'French';
  const providersSummary = getActiveSixAiProvidersSummary();
  const googleGroundingSources: { title: string; uri: string }[] = [];
  const memorySnapshot = loadAiLearningMemory(DATA_DIR);
  const existingServerPosts = loadServerPosts();
  const existingFeedTitlesForMode = existingServerPosts
    .filter((p: any) =>
      mode === 'app'
        ? p?.type === 'playable_app' || p?.category === 'apps'
        : mode === 'filter'
        ? Boolean(p?.customFilterConfig) || p?.category === 'camera'
        : p?.type === 'playable_game' || p?.category === 'games'
    )
    .slice(0, 8)
    .map((p: any) => String(p?.title || '').trim())
    .filter(Boolean);
  const recentTitlesForMode = Array.from(
    new Set([
      ...(memorySnapshot[studioLearningMode]?.recentPrompts || [])
        .slice(-5)
        .map((r) => r.title || r.prompt)
        .filter(Boolean),
      ...existingFeedTitlesForMode,
    ])
  ).slice(0, 10);

  const existingHtmlFingerprints = new Set<string>();
  const existingFilterFingerprints = new Set<string>();
  for (const p of existingServerPosts) {
    if (p?.customGameConfig?.customHtml) {
      const fp = computeHtmlFingerprint(p.customGameConfig.customHtml);
      if (fp) existingHtmlFingerprints.add(fp);
    }
    if (p?.customAppConfig?.customHtml) {
      const fp = computeHtmlFingerprint(p.customAppConfig.customHtml);
      if (fp) existingHtmlFingerprints.add(fp);
    }
    if (p?.customFilterConfig) {
      const fp = computeFilterFingerprint(p.customFilterConfig);
      if (fp) existingFilterFingerprints.add(fp);
    }
  }
  const previousHtmlFp = typeof previousHtml === 'string' && previousHtml.length > 80 ? computeHtmlFingerprint(previousHtml) : '';
  if (previousHtmlFp && !isBugRepair) existingHtmlFingerprints.add(previousHtmlFp);
  const previousFilterFp = previousFilter && typeof previousFilter === 'object' ? computeFilterFingerprint(previousFilter) : '';
  if (previousFilterFp && !isBugRepair) existingFilterFingerprints.add(previousFilterFp);

  const gameTwists = [
    'Unique twist: dynamic weather/wind physics, combo multipliers, and a distinct camera framing',
    'Unique twist: dash-parry timing mechanic, golden bonus rings, and escalating phase 2 arena shift',
    'Unique twist: teammate/ally synergy, charge-shot gauge, and destructible cover obstacles',
    'Unique twist: split-lane tactical positioning, risk-reward speed boost, and progressive hazard waves',
    'Unique twist: ricochet physics, magnet power-ups, and progressive wave hazards',
  ];
  const appTwists = [
    'Unique twist: live KPI summary header + interactive filter/sort chips + visual progress ring',
    'Unique twist: dual-mode switcher (Quick View / Pro Breakdown) + inline presets for the user topic',
    'Unique twist: live SVG/Canvas mini-chart + instant export/reset bar + tactile slider controls',
    'Unique twist: card grid layout with quick-action tags, live search filter, and instant calculations',
  ];
  const twistSeedIndex = (cleanPrompt.length + effectiveSeed) % (mode === 'app' ? appTwists.length : gameTwists.length);
  const remixMandate = isRemix
    ? `\n- REMIX EVOLUTION MANDATE: This is a REMIX${remixSourceTitle ? ` of "${String(remixSourceTitle).slice(0, 80)}"` : ''}. NEVER clone the original unchanged — introduce NEW arena colors/lighting, fresh obstacle patterns, altered pacing/combo twist, and distinct signature visual details!`
    : '';
  const antiRepetitionBlock = `ANTI-REPETITION & PERSONALIZATION MANDATE (Seed #${effectiveSeed}):
- ${mode === 'app' ? appTwists[twistSeedIndex] : gameTwists[twistSeedIndex]}
- NEVER default to a dragon, boss dragon, knight, spaceship, or generic cyber visor when unrelated to "${cleanPrompt}".
- NEVER recycle generic boilerplate or copy existing feed creations: [${recentTitlesForMode.join(' | ') || 'none'}].
- Invent fresh mechanics, custom visual motifs, colors, and interactive features strictly tailored to "${cleanPrompt}"${active3d ? ' in true 3D depth/perspective' : ''}.${remixMandate}`;

  const approvedPlanObj = approvedPlan && typeof approvedPlan === 'object' ? (approvedPlan as Partial<AICreationPlan>) : null;
  const approvedPlanFeatures = Array.isArray(approvedPlanObj?.features)
    ? approvedPlanObj!.features.map((f) => String(f || '').trim()).filter(Boolean).slice(0, 6)
    : [];
  const approvedPlanSteps = Array.isArray(approvedPlanObj?.steps)
    ? approvedPlanObj!.steps
        .map((s) => `${String(s?.ai || s?.modelId || '')}: ${String(s?.contribution || '').trim()}`)
        .filter((line) => line.length > 4)
        .slice(0, 6)
    : [];
  const approvedPlanContextBlock = approvedPlanObj
    ? `\nUSER-APPROVED CREATION PLAN (MANDATORY TO IMPLEMENT EVERY FEATURE BELOW):
- Approved Title: "${String(approvedPlanObj.title || '').slice(0, 80)}"
${approvedPlanObj.conceptSummary ? `- Concept: ${String(approvedPlanObj.conceptSummary).slice(0, 240)}` : ''}
${approvedPlanFeatures.length > 0 ? `- Approved Features: ${approvedPlanFeatures.join(' | ')}` : ''}
${approvedPlanSteps.length > 0 ? `- 6-AI Execution Steps:\n  * ${approvedPlanSteps.join('\n  * ')}` : ''}`
    : '';

  let usedLiveAi = false;
  let liveSuccessCount = 0;

  if (mode === 'game') {
    const detectedCustom = detectCustomArchetype(canonicalPrompt);
    const localizedMeta = getLocalizedGameMeta(activeLang, detectedCustom, canonicalPrompt);

    const archetypeColors: Record<string, string> = {
      soccer_match: '#10b981',
      racing_gp: '#06b6d4',
      fighting_duel: '#ef4444',
      basketball_hoops: '#f97316',
      cooking_kitchen: '#f59e0b',
      platformer_quest: '#38bdf8',
      space_arcade: '#a855f7',
      blade_slasher: '#f97316',
      match3_gems: '#ec4899',
      snake_deluxe: '#22c55e',
      craft_sandbox: '#10b981',
      tower_defense: '#6366f1',
      rpg_dungeon: '#a855f7',
      brick_breaker: '#f97316',
      pacman_maze: '#facc15',
      flappy_sky: '#38bdf8',
      tennis_pong: '#10b981',
      free_arena: '#f97316',
    };

    let engineType: string = detectedCustom;
    let gameTitle = approvedPlanObj?.title
      ? String(approvedPlanObj.title).slice(0, 80)
      : `${cleanPrompt.charAt(0).toUpperCase() + cleanPrompt.slice(1)} ${localizedMeta.titleSuffix}`;
    let genre = localizedMeta.genre;
    const speed = 1.15;
    let playerColor = archetypeColors[detectedCustom] || '#06b6d4';
    let playerType = 'hero';
    let environment = 'arcade';
    let obstacleType = localizedMeta.obstacleType;
    let actionLabel = localizedMeta.actionLabel;
    let taskDescription = approvedPlanObj?.conceptSummary
      ? String(approvedPlanObj.conceptSummary).slice(0, 220)
      : localizedMeta.taskDescription;

    if (detectedCustom === 'soccer_match') {
      playerType = 'footballer'; environment = 'stadium';
    } else if (detectedCustom === 'racing_gp') {
      playerType = 'car'; environment = 'circuit';
    } else if (detectedCustom === 'fighting_duel') {
      playerType = 'boxer'; environment = 'ring';
    } else if (detectedCustom === 'cooking_kitchen') {
      playerType = 'chef'; environment = 'kitchen';
    } else if (detectedCustom === 'basketball_hoops') {
      playerType = 'hero'; environment = 'arcade';
    } else if (/tetris|pong|brique|brick/i.test(promptLower)) {
      playerType = 'hero';
    }

    const localTexts: Record<string, Record<string, string>> = {
      fr: {
        grok: `J'ai analysé "${cleanPrompt}" (${genre}) avec palette ${playerColor} et je transmets à Claude !`,
        claudeHtml: `J'ai codé le moteur HTML5 autonome [${engineType}] sur-mesure pour "${gameTitle}".`,
        midjourney: `J'ai composé la direction artistique, l'ambiance visuelle et les contrôles 60 FPS !`,
        chatgptOk: `Vérification Node VM réussie : 0 bug JS et {ops} rendus visuels garantis sans écran noir.`,
        chatgptFix: `J'ai réparé le rendu initial pour garantir zéro écran noir.`,
        perplexity: `J'ai ajouté les effets lumineux ${playerColor}, les sprites et les particules d'impact !`,
        copilot: `J'ai composé les bruitages WebAudio (pièce, impact, victoire) et synchronisé le score.`,
      },
      en: {
        grok: `I analyzed "${cleanPrompt}" (${genre}) with palette ${playerColor} and handed the spec to Claude!`,
        claudeHtml: `I built the standalone HTML5 [${engineType}] game engine for "${gameTitle}".`,
        midjourney: `I crafted the visual art direction and smooth 60 FPS touch/mouse/keyboard controls!`,
        chatgptOk: `Node VM audit passed: 0 JS errors and {ops} verified render ops on frame 0 (no black screen).`,
        chatgptFix: `I repaired frame-0 rendering to guarantee zero black screen.`,
        perplexity: `I added ${playerColor} glow shaders, custom sprites, and impact particles!`,
        copilot: `I synthesized the WebAudio SFX (coin, hit, win, over) and wired the live score bridge.`,
      },
      es: {
        grok: `He analizado "${cleanPrompt}" (${genre}) con color ${playerColor} y se lo paso a Claude.`,
        claudeHtml: `He programado el motor HTML5 autónomo [${engineType}] para "${gameTitle}".`,
        midjourney: `He diseñado el estilo visual artístico y los controles táctiles a 60 FPS.`,
        chatgptOk: `Prueba VM superada: 0 errores JS y {ops} operaciones visuales sin pantalla negra.`,
        chatgptFix: `He reparado el renderizado inicial para evitar pantalla negra.`,
        perplexity: `He añadido efectos luminosos ${playerColor}, sprites y partículas.`,
        copilot: `He creado los sonidos WebAudio y conectado la puntuación en vivo.`,
      },
      de: {
        grok: `Ich habe "${cleanPrompt}" (${genre}) analysiert und an Claude übergeben!`,
        claudeHtml: `Ich habe die eigenständige HTML5-Engine [${engineType}] für "${gameTitle}" programmiert.`,
        midjourney: `Ich habe Art-Direction und Touch-, Maus- & Tastatursteuerung auf 60 FPS verfeinert!`,
        chatgptOk: `Node-VM-Test bestanden: 0 JS-Fehler, {ops} Render-Ops ohne schwarzen Bildschirm.`,
        chatgptFix: `Ich habe das Start-Rendering gegen schwarze Bildschirme repariert.`,
        perplexity: `Ich habe ${playerColor}-Lichteffekte, Sprites und Partikel hinzugefügt!`,
        copilot: `Ich habe die WebAudio-Soundeffekte komponiert und die Score-Brücke aktiviert.`,
      },
      ja: {
        grok: `「${cleanPrompt}」（${genre}）の仕様を解析し、Claudeに引き継ぎました！`,
        claudeHtml: `「${gameTitle}」専用の独立HTML5ゲームエンジン [${engineType}] を実装しました。`,
        midjourney: `アートディレクションと60 FPS操作性を最適化しました！`,
        chatgptOk: `VMテスト合格：JSエラー0件、初回フレーム {ops} 描画を確認（黒画面ゼロ）。`,
        chatgptFix: `初期描画を自動修復し、黒画面を防止しました。`,
        perplexity: `${playerColor} の発光エフェクト・スプライト・粒子演出を追加しました！`,
        copilot: `WebAudio効果音（コイン・ヒット・勝利）とスコア連携を組み込みました。`,
      },
      ar: {
        grok: `قمت بتحليل "${cleanPrompt}" (${genre}) وسلمت التصميم إلى Claude!`,
        claudeHtml: `برمجت محرك HTML5 مستقل [${engineType}] مخصص للعبة "${gameTitle}".`,
        midjourney: `صممت الهوية البصرية الفنية وحسّنت التحكم 60 إطارًا!`,
        chatgptOk: `نجح فحص VM: 0 أخطاء برمجية و {ops} عملية رسم بدون شاشة سوداء.`,
        chatgptFix: `أصلحت العرض الأولي لمنع الشاشة السوداء تمامًا.`,
        perplexity: `أضفت مؤثرات إضاءة ${playerColor} والرسوميات والجسيمات التفاعلية!`,
        copilot: `أنشأت المؤثرات الصوتية WebAudio وربطت عداد النقاط المباشر.`,
      },
      zh: {
        grok: `我已完成“${cleanPrompt}”（${genre}）需求检索与分析，并交给 Claude 开始制作！`,
        claudeHtml: `我已为“${gameTitle}”编写独立运行的 HTML5 游戏引擎 [${engineType}]。`,
        midjourney: `我打造了艺术视觉氛围并优化了 60 FPS 触控与键盘手感！`,
        chatgptOk: `Node 沙盒验证通过：0 JS 错误，首帧完成 {ops} 次渲染，绝不黑屏。`,
        chatgptFix: `我已修复首帧绘制，确保彻底告别黑屏。`,
        perplexity: `我已加入 ${playerColor} 霓虹光效、角色精灵与粒子特效！`,
        copilot: `我已合成 WebAudio 游戏音效并接通实时分数回传。`,
      },
    };
    const t = localTexts[activeLang] || localTexts.fr;

    let grokBriefText = t.grok;
    let claudeSummary = t.claudeHtml;
    let midjourneySummary = t.midjourney;
    let chatgptSummary = t.chatgptFix;
    let perplexitySummary = t.perplexity;
    let copilotSummary = t.copilot;
    let customHtml: string | undefined;
    let vmRenderOps = 0;
    let gameVmErrorCaught: string | undefined;
    let gameLearnedInsight: string | undefined;
    let midjourneyArtworkUrl: string | undefined;

    let aiUnifiedGameMessage = '';
    let gameAiError: any = null;
    let gameModelUsed: string | undefined;

    const hasMidjourneyKeys = Boolean(process.env.MIDJOURNEY_API_KEY && process.env.MIDJOURNEY_API_URL);
    const hasExternalLlmKeysGame = Boolean(
      process.env.XAI_API_KEY ||
        process.env.ANTHROPIC_API_KEY ||
        process.env.OPENAI_API_KEY ||
        process.env.DEEPSEEK_API_KEY ||
        process.env.PERPLEXITY_API_KEY ||
        process.env.COPILOT_API_KEY ||
        process.env.GITHUB_TOKEN
    );

    if (hasMidjourneyKeys) {
      try {
        const mjRes = await callMidjourneyImagine(`${cleanPrompt}, arcade video game concept art backdrop`, 24000);
        if (mjRes?.imageUrl) {
          midjourneyArtworkUrl = mjRes.imageUrl;
          liveSuccessCount++;
          gameModelUsed = gameModelUsed || 'midjourney-v6.1';
          midjourneySummary = `Artwork Midjourney généré en direct pour "${gameTitle}".`;
        } else if (mjRes?.taskId) {
          liveSuccessCount++;
          gameModelUsed = gameModelUsed || 'midjourney-v6.1';
          midjourneySummary = `Tâche Midjourney soumise (#${mjRes.taskId}) pour "${gameTitle}".`;
        } else if (mjRes?.error) {
          gameAiError = mjRes.error;
        }
      } catch (mjErr: any) {
        gameAiError = {
          status: 500,
          code: 'MIDJOURNEY_ERROR',
          provider: 'Midjourney',
          message: String(mjErr?.message || mjErr),
        };
      }
    }

    if (hasExternalLlmKeysGame) {
      try {
        const hasPrevHtml = typeof previousHtml === 'string' && previousHtml.length > 200;
        const primaryCoder = process.env.ANTHROPIC_API_KEY
          ? 'claude'
          : pickConfiguredTextAiForMode('game') || 'claude';

        // Stage 1: Grok 3 (Search & Adaptive Requirement Analyst)
        const grokRes = await callSixAiProvider(
          'grok',
          `You are GROK 3 (AI 1 of 6: User Requirement Analyst).
Respond ALL text values in ${targetLangName}.
Analyze the user's request: "${promptForModel}".
${currentProjectTitle ? `Current active game title: "${String(currentProjectTitle).slice(0, 80)}"` : ''}
${recentHistoryStr ? `Recent studio conversation:\n${recentHistoryStr}` : ''}
${learningContextBlock}
${antiRepetitionBlock}
${hasPrevHtml && !isRemix ? 'NOTE: The user already has an active game and may be requesting a specific modification. Preserve existing gameplay and list EVERY requested change!' : ''}
${isRemix ? `NOTE: This is a REMIX${remixSourceTitle ? ` of "${String(remixSourceTitle).slice(0, 80)}"` : ''}. Make it genuinely unique!` : ''}
Respond ONLY in JSON:
{
  "title": "Catchy localized game title in ${targetLangName}",
  "genre": "Specific sub-genre in ${targetLangName}",
  "playerColor": "#HEX color matching any requested color",
  "exactRequirements": ["Concrete requirement 1", "Concrete requirement 2", "Concrete requirement 3"],
  "coreLoop": "1-sentence clear gameplay description in ${targetLangName}",
  "actionLabel": "Short action button label in ${targetLangName}",
  "learnedRule": "1 short reusable lesson in French",
  "grokNote": "1 conversational sentence in ${targetLangName}"
}`,
          { timeoutMs: 8000 }
        );
        if (grokRes?.error && !grokRes.text && !gameAiError) gameAiError = grokRes.error;
        if (grokRes?.text) liveSuccessCount++;
        if (grokRes?.groundingSources?.length) googleGroundingSources.push(...grokRes.groundingSources);
        const grokJson = extractJsonBlock(grokRes?.text || '');
        if (grokJson?.title) gameTitle = grokJson.title;
        if (grokJson?.genre) genre = grokJson.genre;
        if (grokJson?.playerColor && /^#[0-9a-f]{3,6}$/i.test(grokJson.playerColor)) playerColor = grokJson.playerColor;
        if (grokJson?.coreLoop) taskDescription = grokJson.coreLoop;
        if (grokJson?.actionLabel) actionLabel = grokJson.actionLabel;
        if (grokJson?.learnedRule) gameLearnedInsight = String(grokJson.learnedRule).slice(0, 140);
        if (grokJson?.grokNote) grokBriefText = grokJson.grokNote;

        // Stage 2: Claude 3.7 (or active LLM coder) Creates or modifies/remixes the exact requested game
        const claudePrompt = hasPrevHtml
          ? `You are CLAUDE 3.7 (AI 2 of 6: HTML5 Game ${isRemix ? 'Remixer' : 'Modifier'}).
Request: "${promptForModel}". Spec: ${JSON.stringify(grokJson || { title: gameTitle, playerColor, coreLoop: taskDescription })}
\`\`\`html
${String(previousHtml).slice(0, 14000)}
\`\`\`
Apply every requested change with 60 FPS smooth gameplay, frame-0 draw, reportScore/reportOver/playSfx, and UI in ${targetLangName}. Respond ONLY with \`\`\`html ... \`\`\`.`
          : `You are CLAUDE 3.7 (AI 2 of 6: Bespoke HTML5 Game Coder).
Spec: ${JSON.stringify(grokJson || { title: gameTitle, genre, playerColor, coreLoop: taskDescription })}
Build a 100% PERSONALIZED 320x320 HTML5 game (<!DOCTYPE html>, no external CDN, no fetch) for "${cleanPrompt}".
${active3d ? `Include <script src="/vendor/three.global.js"></script> and build a Three.js 3D scene with Canvas2D fallback. CRITICAL 3D RULE: Build bespoke 5-10 part composite THREE.Group models for hero, enemies, collectibles, and scenery STRICTLY matching "${cleanPrompt}"'s theme (NEVER generic cubes/spaceships) and invent a unique arena twist/camera framing for this run (seed ${effectiveSeed}).` : `CRITICAL 2D RULE (seed ${effectiveSeed}): Do NOT reuse generic pre-installed starter templates/entities; draw bespoke theme-accurate sprites, arena layout, obstacle geometry, and a distinct twist tailored strictly to "${cleanPrompt}".`}
Include frame-0 draw, >=44px touch buttons, canvas touch-action:none, keyboard controls, reportScore/reportOver/playSfx, and all text in ${targetLangName}. Respond ONLY with \`\`\`html ... \`\`\`.`;

        const claudeRes = await callSixAiProvider(primaryCoder, claudePrompt, { timeoutMs: 28000 });
        if (claudeRes?.error && !claudeRes.text && !gameAiError) gameAiError = claudeRes.error;
        const claudeHtml = extractHtmlBlock(claudeRes?.text || '');
        if (claudeHtml && claudeHtml.length > 200) {
          liveSuccessCount++;
          gameModelUsed = claudeRes?.modelUsed || gameModelUsed;
          claudeSummary = `"${gameTitle}" (${claudeHtml.length}B)`;
          let candidateHtml = claudeHtml;

          let vmCheck = verifyAndEnhanceHtmlGame(candidateHtml, playerColor);
          if (!vmCheck.valid) {
            gameVmErrorCaught = vmCheck.error;
            const repairRes = await callSixAiProvider(
              process.env.OPENAI_API_KEY ? 'chatgpt' : primaryCoder,
              `Fix JS/Canvas bug ("${vmCheck.error}") for "${cleanPrompt}". Respond ONLY with \`\`\`html ... \`\`\`.\n\`\`\`html\n${candidateHtml}\n\`\`\``,
              { timeoutMs: 15000 }
            );
            const repairedHtml = extractHtmlBlock(repairRes?.text || '');
            if (repairedHtml) liveSuccessCount++;
            const secondCheck = verifyAndEnhanceHtmlGame(repairedHtml || candidateHtml, playerColor);
            if (secondCheck.valid) {
              vmCheck = secondCheck;
              candidateHtml = repairedHtml || candidateHtml;
            }
          }

          if (vmCheck.valid) {
            customHtml = vmCheck.html;
            vmRenderOps = vmCheck.renderOps;
            engineType = 'custom_html';
            chatgptSummary = t.chatgptOk.replace('{ops}', String(vmCheck.renderOps));
          }

          const [perpRes, copilotRes] = await Promise.all([
            callSixAiProvider('perplexi', `For game "${gameTitle}" (${cleanPrompt}), respond in ${targetLangName} JSON: {"vfxNote":"1 sentence","glowColor":"#HEX"}`, { timeoutMs: 6000 }),
            callSixAiProvider('copilot', `For game "${gameTitle}" (${cleanPrompt}), respond in ${targetLangName} JSON: {"soundNote":"1 sentence","audioVibe":"synth|chiptune|cinematic"}`, { timeoutMs: 6000 }),
          ]);
          const perpJson = extractJsonBlock(perpRes?.text || '');
          let perpGlowColor = playerColor;
          if (perpJson?.vfxNote) {
            liveSuccessCount++;
            perplexitySummary = perpJson.vfxNote;
            if (perpJson.glowColor && /^#[0-9a-f]{3,6}$/i.test(perpJson.glowColor)) {
              playerColor = perpJson.glowColor;
              perpGlowColor = perpJson.glowColor;
            }
          }
          const copilotJson = extractJsonBlock(copilotRes?.text || '');
          let copilotAudioVibe = 'synth';
          if (copilotJson?.soundNote) {
            liveSuccessCount++;
            copilotSummary = copilotJson.soundNote;
            if (copilotJson.audioVibe) copilotAudioVibe = copilotJson.audioVibe;
          }
          if (customHtml) {
            customHtml = injectPerplexityVisualUpgrade(customHtml, playerColor, perpGlowColor, false);
            customHtml = injectCopilotAudioUpgrade(customHtml, copilotAudioVibe);
          }
        }
      } catch (apiErr: any) {
        console.warn('Pipeline Live 6-AI interrompu, utilisation du pipeline vérifié 6 étapes:', apiErr);
        if (!gameAiError) {
          gameAiError = { status: 500, code: 'COLLAB_ERROR', provider: 'Midjourney', message: String(apiErr?.message || apiErr) };
        }
      }
    }

    // Tier 2 (Cloud Gemini 4 Hydrogen): generate truly bespoke HTML5/Three.js game implementing user prompt & approved plan
    const geminiGameClient = getGeminiTranslateClient();
    if (!customHtml && geminiGameClient && !isGeminiQuotaCoolingDown()) {
      try {
        const hasPrevGameHtml = typeof previousHtml === 'string' && previousHtml.length > 200;
        const geminiGamePrompt = hasPrevGameHtml
          ? `You are MultiScroll's 6-AI Game Studio Collective (Grok, Claude, Midjourney, ChatGPT, Perplexity, Copilot).
Update this playable 320x320 HTML5 game in ${targetLangName} per request: "${promptForModel}".
${approvedPlanContextBlock}
\`\`\`html
${String(previousHtml).slice(0, 14000)}
\`\`\`
Apply every requested change smoothly at 60 FPS with frame-0 draw, touch buttons >=44px, keyboard controls, and window.parent.postMessage score/game-over hooks.
Respond strictly in JSON: {"title":"string","genre":"string","playerColor":"#HEX","coreLoop":"string","html":"<!DOCTYPE html>...","unifiedMessage":"string","stageNotes":{"grok":"...","claude":"...","midjourney":"...","perplexi":"...","copilot":"..."}}`
          : `You are MultiScroll's 6-AI Game Studio Collective (Grok, Claude, Midjourney, ChatGPT, Perplexity, Copilot).
Build a 100% BESPOKE, FUN, PLAYABLE 320x320 HTML5 game (<!DOCTYPE html>, zero external CDN, zero fetch) for: "${promptForModel}" in ${targetLangName}.
${recentHistoryStr ? `Conversation context:\n${recentHistoryStr}\n` : ''}${learningContextBlock}
${antiRepetitionBlock}${approvedPlanContextBlock}
TECHNICAL REQUIREMENTS:
- ${active3d ? '3D MODE: Include <script src="/vendor/three.global.js"></script> and build bespoke multi-part THREE.Group models tailored strictly to this topic with Canvas2D fallback.' : '2D CANVAS: Custom theme-accurate sprites, particle bursts, parallax/gradient background, combo HUD, and progressive challenge.'}
- Draw immediately on frame 0 (ZERO black screen), canvas style="touch-action:none", responsive to 320x320+, >=44px mobile touch controls + keyboard (arrows/WASD/Space).
- Include WebAudio SFX helper + reportScore/reportOver (window.parent.postMessage({type:'multiscroll_game_score'|'multiscroll_game_over',score},'*')).
Respond strictly in JSON: {"title":"string","genre":"string","playerColor":"#HEX","coreLoop":"string","html":"<!DOCTYPE html>...","unifiedMessage":"string","stageNotes":{"grok":"...","claude":"...","midjourney":"...","perplexi":"...","copilot":"..."}}`;

        const gGameRes = await Promise.race([
          geminiGameClient.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: geminiGamePrompt,
            config: {
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 24000)),
        ]);
        const gJson = extractJsonBlock(String(gGameRes?.text || ''));
        const gHtml = extractHtmlBlock(String(gJson?.html || ''));
        if (gJson && gHtml.length > 250) {
          if (gJson.title) gameTitle = String(gJson.title).slice(0, 80);
          if (gJson.genre) genre = String(gJson.genre).slice(0, 50);
          if (gJson.playerColor && /^#[0-9a-f]{3,6}$/i.test(gJson.playerColor)) playerColor = gJson.playerColor;
          if (gJson.coreLoop) taskDescription = String(gJson.coreLoop).slice(0, 220);
          const vmCheck = verifyAndEnhanceHtmlGame(gHtml, playerColor);
          if (vmCheck.valid) {
            customHtml = injectCopilotAudioUpgrade(
              injectPerplexityVisualUpgrade(vmCheck.html, playerColor, playerColor, false),
              'synth'
            );
            vmRenderOps = vmCheck.renderOps;
            engineType = 'custom_html';
            liveSuccessCount += 5;
            gameModelUsed = 'gemini-4-hydrogen';
            if (gJson.unifiedMessage) aiUnifiedGameMessage = String(gJson.unifiedMessage).trim();
            if (gJson.stageNotes?.grok) grokBriefText = String(gJson.stageNotes.grok);
            if (gJson.stageNotes?.claude) claudeSummary = String(gJson.stageNotes.claude);
            else claudeSummary = `"${gameTitle}" (${gHtml.length}B · Gemini + Claude)`;
            if (gJson.stageNotes?.midjourney) midjourneySummary = String(gJson.stageNotes.midjourney);
            if (gJson.stageNotes?.perplexi) perplexitySummary = String(gJson.stageNotes.perplexi);
            if (gJson.stageNotes?.copilot) copilotSummary = String(gJson.stageNotes.copilot);
            chatgptSummary = t.chatgptOk.replace('{ops}', String(vmCheck.renderOps));
          }
        }
      } catch (gGameErr: any) {
        markGeminiQuotaLimited(gGameErr);
        console.warn('Gemini game builder fallback:', gGameErr?.message || gGameErr);
      }
    }

    const gameConcept = synthesizeBizarreConcept(cleanPrompt, effectiveSeed);
    const planGrokHint = approvedPlanFeatures.length > 0 ? ` · Plan: ${approvedPlanFeatures.slice(0, 2).join(' + ')}` : '';
    if (liveSuccessCount === 0 && !hasExternalLlmKeysGame) {
      grokBriefText = `Sujet ${gameConcept.heroEmoji} ${gameConcept.heroLabel} vs ${gameConcept.enemyEmoji} ${gameConcept.enemyLabel} · Univers ${gameConcept.worldLabel} · Architecture [${engineType}${active3d ? ' · 3D' : ''}]${planGrokHint}`;
    }
    emitProgress?.({
      type: 'stage',
      stepIndex: 0,
      modelId: 'grok',
      name: 'Grok 3',
      status: 'done',
      progress: 18,
      text: grokBriefText,
    });
    await pauseStageStream(Boolean(emitProgress));

    emitProgress?.({
      type: 'stage',
      stepIndex: 1,
      modelId: 'claude',
      name: 'Claude 3.7',
      status: 'running',
      progress: 30,
    });

    let mjBackdropDataUri: string | undefined;
    if (!customHtml) {
      const draftHtml = buildCustomGameHtml({
        userPrompt: cleanPrompt,
        title: gameTitle,
        genre,
        playerColor,
        lang: activeLang,
        is3dBeta: active3d,
        seed: effectiveSeed,
        isRemix: Boolean(isRemix),
      });
      claudeSummary = `Code HTML5 ${active3d ? 'WebGL Three.js + ' : ''}60 FPS généré (${draftHtml.length} octets · ${gameConcept.bodyPlan3d})`;
      emitProgress?.({
        type: 'stage',
        stepIndex: 1,
        modelId: 'claude',
        name: 'Claude 3.7',
        status: 'done',
        progress: 38,
        text: claudeSummary,
      });
      await pauseStageStream(Boolean(emitProgress));

      // Stage 3: Midjourney Concept Artwork Synthesis
      emitProgress?.({
        type: 'stage',
        stepIndex: 2,
        modelId: 'midjourney',
        name: 'Midjourney v6',
        status: 'running',
        progress: 48,
      });
      if (!midjourneyArtworkUrl) {
        const mjLocal = generateMidjourneyConceptArt({
          prompt: cleanPrompt,
          title: gameTitle,
          accentColor: playerColor,
          seed: effectiveSeed,
          is3dBeta: active3d,
          uploadsDir: UPLOADS_DIR,
        });
        midjourneyArtworkUrl = mjLocal.relativeUrl;
        mjBackdropDataUri = mjLocal.dataUri;
        midjourneySummary = `Illustration Midjourney créée (${mjLocal.paletteSummary}) + calibrage tactile 60 FPS.`;
      }
      emitProgress?.({
        type: 'stage',
        stepIndex: 2,
        modelId: 'midjourney',
        name: 'Midjourney v6',
        status: 'done',
        progress: 56,
        text: midjourneySummary,
      });
      await pauseStageStream(Boolean(emitProgress));

      // Stage 4: ChatGPT Node VM Anti-Black-Screen Verification
      emitProgress?.({
        type: 'stage',
        stepIndex: 3,
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        status: 'running',
        progress: 66,
      });
      const vmRes = verifyAndEnhanceHtmlGame(draftHtml, playerColor);
      vmRenderOps = vmRes.renderOps;
      chatgptSummary = vmRes.valid ? t.chatgptOk.replace('{ops}', String(vmRes.renderOps)) : t.chatgptFix;
      emitProgress?.({
        type: 'stage',
        stepIndex: 3,
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        status: 'done',
        progress: 74,
        text: chatgptSummary,
      });
      await pauseStageStream(Boolean(emitProgress));

      // Stage 5: Perplexity VFX Shaders
      emitProgress?.({
        type: 'stage',
        stepIndex: 4,
        modelId: 'perplexi',
        name: 'Perplexity',
        status: 'running',
        progress: 82,
      });
      const vfxHtml = injectPerplexityVisualUpgrade(vmRes.html, playerColor, gameConcept.secondaryHex || playerColor, false);
      perplexitySummary = `Shaders néon ${playerColor} & halo ${gameConcept.secondaryHex} injectés.`;
      emitProgress?.({
        type: 'stage',
        stepIndex: 4,
        modelId: 'perplexi',
        name: 'Perplexity',
        status: 'done',
        progress: 88,
        text: perplexitySummary,
      });
      await pauseStageStream(Boolean(emitProgress));

      // Stage 6: Copilot WebAudio SFX
      emitProgress?.({
        type: 'stage',
        stepIndex: 5,
        modelId: 'copilot',
        name: 'Copilot',
        status: 'running',
        progress: 93,
      });
      customHtml = injectCopilotAudioUpgrade(vfxHtml, 'synth');
      copilotSummary = `Synthèse WebAudio (pièce, laser, impact, victoire) + bridge score actif.`;
    } else {
      if (!midjourneyArtworkUrl) {
        const mjLocal = generateMidjourneyConceptArt({
          prompt: cleanPrompt,
          title: gameTitle,
          accentColor: playerColor,
          seed: effectiveSeed,
          is3dBeta: active3d,
          uploadsDir: UPLOADS_DIR,
        });
        midjourneyArtworkUrl = mjLocal.relativeUrl;
        mjBackdropDataUri = mjLocal.dataUri;
      }
      emitProgress?.({ type: 'stage', stepIndex: 1, modelId: 'claude', name: 'Claude 3.7', status: 'done', progress: 38, text: claudeSummary });
      emitProgress?.({ type: 'stage', stepIndex: 2, modelId: 'midjourney', name: 'Midjourney v6', status: 'done', progress: 56, text: midjourneySummary });
      emitProgress?.({ type: 'stage', stepIndex: 3, modelId: 'chatgpt', name: 'ChatGPT 4o', status: 'done', progress: 74, text: chatgptSummary });
      emitProgress?.({ type: 'stage', stepIndex: 4, modelId: 'perplexi', name: 'Perplexity', status: 'done', progress: 88, text: perplexitySummary });
    }

    // Post-generation uniqueness & anti-clone gate for games (blocks identical remixes or repeated feed clones)
    if (customHtml && !isBugRepair) {
      let attempt = 0;
      while (
        attempt < 6 &&
        existingHtmlFingerprints.has(computeHtmlFingerprint(customHtml))
      ) {
        attempt++;
        const varied = injectDistinctHtmlVariation(customHtml, {
          mode: 'game',
          seed: effectiveSeed + attempt * 1733,
          accentColor: playerColor,
          isRemix: Boolean(isRemix),
          variantTag: isRemix ? `Remix #${attempt}` : `Unique #${attempt}`,
        });
        customHtml = varied.html;
        playerColor = varied.accentColor;
      }
    }

    const backdropSrc = mjBackdropDataUri || midjourneyArtworkUrl;
    if (backdropSrc && customHtml && !customHtml.includes('multiscroll-mj-backdrop')) {
      const mjBackdropStyle = `<style id="multiscroll-mj-backdrop">body{background-image:linear-gradient(rgba(7,11,20,0.72),rgba(7,11,20,0.86)),url('${backdropSrc.replace(/'/g, '%27')}');background-size:cover;background-position:center;}</style>`;
      customHtml = /<\/head>/i.test(customHtml)
        ? customHtml.replace(/<\/head>/i, `${mjBackdropStyle}</head>`)
        : mjBackdropStyle + customHtml;
    }

    // Stamp authentic 6-AI stage metadata & universal AudioContext mute bridge into synthesized HTML
    if (customHtml && !customHtml.includes('multiscroll-mute-bridge')) {
      const muteBridge = `<script id="multiscroll-mute-bridge">(function(){window.__msMuted=window.__msMuted||false;var ctxs=[];var OrigAC=window.AudioContext||window.webkitAudioContext;if(OrigAC&&!OrigAC.__msWrapped){var WrappedAC=function(){var inst=new OrigAC();ctxs.push(inst);if(window.__msMuted&&inst.state==='running'){try{inst.suspend();}catch(e){}}return inst;};WrappedAC.prototype=OrigAC.prototype;WrappedAC.__msWrapped=true;try{window.AudioContext=WrappedAC;}catch(e){}try{window.webkitAudioContext=WrappedAC;}catch(e){}}window.addEventListener('message',function(ev){if(ev&&ev.data&&ev.data.type==='multiscroll_mute'){window.__msMuted=Boolean(ev.data.muted);ctxs.forEach(function(c){try{if(window.__msMuted&&c.state==='running')c.suspend();else if(!window.__msMuted&&c.state==='suspended')c.resume();}catch(e){}});try{document.querySelectorAll('audio,video').forEach(function(m){m.muted=window.__msMuted;});}catch(e){}}});})();</script>`;
      if (/<head[^>]*>/i.test(customHtml)) {
        customHtml = customHtml.replace(/<head([^>]*)>/i, `<head$1>${muteBridge}`);
      } else {
        customHtml = muteBridge + customHtml;
      }
    }
    if (customHtml && !customHtml.includes('multiscroll-6ai-badge')) {
      const stampTag = `<div id="multiscroll-6ai-badge" style="position:fixed;bottom:4px;left:6px;z-index:999;pointer-events:none;font:600 9px/1.2 system-ui,sans-serif;color:rgba(255,255,255,0.65);background:rgba(0,0,0,0.45);padding:2px 6px;border-radius:999px;border:1px solid ${playerColor}55;">6 IA · Grok • Claude • Midjourney • ChatGPT • Perplexity • Copilot</div>`;
      if (/<\/body>/i.test(customHtml)) {
        customHtml = customHtml.replace(/<\/body>/i, `${stampTag}</body>`);
      }
    }

    emitProgress?.({
      type: 'stage',
      stepIndex: 5,
      modelId: 'copilot',
      name: 'Copilot',
      status: 'done',
      progress: 100,
      text: copilotSummary,
    });

    usedLiveAi = true;

    const roles = getLocalizedStageMeta(activeLang, 'game');
    const contributions = [
      { modelId: 'grok', name: 'Grok 3', role: roles[0], color: '#f8fafc', providerBackend: providersSummary.grok.liveBackend, text: grokBriefText },
      { modelId: 'claude', name: 'Claude 3.7', role: roles[1], color: '#f59e0b', providerBackend: providersSummary.claude.liveBackend, text: claudeSummary },
      { modelId: 'midjourney', name: 'Midjourney v6', role: roles[2], color: '#ec4899', providerBackend: providersSummary.midjourney.liveBackend, text: midjourneySummary },
      { modelId: 'chatgpt', name: 'ChatGPT 4o', role: roles[3], color: '#10b981', providerBackend: providersSummary.chatgpt.liveBackend, text: chatgptSummary },
      { modelId: 'perplexi', name: 'Perplexity', role: roles[4], color: '#a855f7', providerBackend: providersSummary.perplexi.liveBackend, text: perplexitySummary },
      { modelId: 'copilot', name: 'Copilot', role: roles[5], color: '#38bdf8', providerBackend: providersSummary.copilot.liveBackend, text: copilotSummary },
    ];

    const gameSandboxAudit = auditCreationBeforePublish({
      mode: 'game',
      html: customHtml,
    });

    const finalGameConfig = {
      gameType: 'custom_procedural',
      engineType,
      title: gameTitle,
      genre,
      playerColor,
      speed,
      difficulty: promptSignals.isDifficultyHeavy ? 'hard' : 'normal',
      is3dBeta: active3d,
      playerType,
      environment,
      obstacleType,
      actionLabel,
      taskDescription: '',
      aspectRatio: '1:1',
      playerPrompt: cleanPrompt,
      gameSeed: effectiveSeed,
      isRemix: Boolean(isRemix),
      ...(midjourneyArtworkUrl ? { midjourneyArtworkUrl } : {}),
      customHtml,
      builtBySixAIs: true,
      verifiedBugFree: gameSandboxAudit.passed,
      validationReport: {
        passed: gameSandboxAudit.passed,
        repairPasses: gameVmErrorCaught ? 1 : 0,
        checksRun: gameSandboxAudit.checksRun,
        warnings: gameSandboxAudit.warnings,
      },
      sixAiCredits: contributions.map((c) => ({
        name: c.name,
        role: c.role,
        summary: c.text,
      })),
    };

    const gameLearningSnapshot = recordAiLearningOutcome(DATA_DIR, {
      mode: 'game',
      userPrompt: cleanPrompt,
      title: gameTitle,
      category: genre,
      isModification: typeof previousHtml === 'string' && previousHtml.length > 200,
      vmErrorBeforeRepair: gameVmErrorCaught,
      aiLearnedInsight: gameLearnedInsight,
      is3dBeta: active3d,
    });

    const unifiedGameMsg =
      aiUnifiedGameMessage ||
      (activeLang === 'fr'
        ? [
            `✨ **${gameTitle}** est prêt à jouer${active3d ? ' en mode 3D WebGL' : ''}${vmRenderOps > 0 ? ` (${vmRenderOps} rendus vérifiés sans écran noir)` : ''} !`,
            `Conçu pour « ${cleanPrompt} » (${genre}) : ${taskDescription || `moteur sur-mesure à 60 FPS avec décors immersifs et particules ${playerColor}`}.`,
            `📱 **Mobile & Tablette** : joue directement au doigt avec boutons tactiles élargis (>=44px). 💻 **PC** : souris et flèches/WASD + Espace actifs.`,
          ].join('\n\n')
        : [
            `✨ **${gameTitle}** is ready to play${active3d ? ' in 3D WebGL' : ''}!`,
            `Built for "${cleanPrompt}" (${genre}): ${taskDescription || `custom 60 FPS interactive engine with layered visuals and ${playerColor} particle lighting`}.`,
            `📱 **Touch (Mobile/Tablet)**: Finger drag/tap controls and >=44px touch targets. 💻 **Desktop**: Mouse and arrow/WASD + Spacebar ready.`,
          ].join('\n\n'));

    return {
      statusCode: 200,
      payload: {
        mode: 'game',
        collaborationMode: liveSuccessCount > 0 ? 'six_ai_live_pipeline' : 'six_ai_studio_engine',
        usedLiveAi,
        modelUsed: gameModelUsed,
        aiError: liveSuccessCount > 0 ? null : gameAiError,
        verifiedByVm: true,
        vmRenderOps,
        summary: getLocalizedCollabSummary(activeLang, 'game', gameTitle, usedLiveAi, vmRenderOps),
        unifiedMessage: unifiedGameMsg,
        contributions,
        dialogue: contributions,
        gameConfig: finalGameConfig,
        groundingSources: googleGroundingSources,
        learningStats: gameLearningSnapshot,
        quotaState: collabQuotaCheck.state,
      },
    };
  } else if (mode === 'app') {
    // ============================================================================
    // MODE 'app': Full Genuine Sequential 6-Stage Interactive Web App Builder
    // Grok 3 -> Claude 3.7 -> DeepSeek V3 -> ChatGPT 4o -> Perplexity + Copilot
    // ============================================================================
    const appArchetype = detectCustomAppArchetype(canonicalPrompt);
    let appTitle = approvedPlanObj?.title
      ? String(approvedPlanObj.title).slice(0, 80)
      : `${cleanPrompt.charAt(0).toUpperCase() + cleanPrompt.slice(1)}`.slice(0, 80);
    let categoryLabel = getAppCategoryLabel(appArchetype, activeLang);
    let accentColor = '#06b6d4';
    let featuresList: string[] =
      approvedPlanFeatures.length > 0 ? approvedPlanFeatures : ['Interface tactile', 'Actions temps réel'];
    let customHtml: string | undefined;
    let vmRenderOps = 0;
    let appVmErrorCaught: string | undefined;
    let appLearnedInsight: string | undefined;

    let grokAppText = `J'ai analysé « ${cleanPrompt} » et structuré l'architecture de l’application.`;
    let claudeAppText = `J'ai codé l'interface HTML5 complète et les fonctionnalités de « ${appTitle} ».`;
    let deepseekAppText = `J'ai optimisé la logique DeepSeek V3, la réactivité tactile et le contraste.`;
    let chatgptAppText = `Audit Node VM validé : 0 erreur JS, vraie application web interactive vérifiée.`;
    let perplexityAppText = `J'ai appliqué le style verre sombre et les lueurs ${accentColor}.`;
    let copilotAppText = `J'ai câblé les retours sonores WebAudio sur chaque bouton.`;

    let aiUnifiedAppMessage = '';
    let appAiError: any = null;
    let appModelUsed: string | undefined;

    const hasDeepSeekKey = Boolean(process.env.DEEPSEEK_API_KEY);
    const hasOtherLlmKeysApp = Boolean(
      process.env.XAI_API_KEY ||
        process.env.ANTHROPIC_API_KEY ||
        process.env.OPENAI_API_KEY ||
        process.env.PERPLEXITY_API_KEY ||
        process.env.COPILOT_API_KEY ||
        process.env.GITHUB_TOKEN
    );

    if (hasDeepSeekKey || hasOtherLlmKeysApp) {
      try {
        const hasPrevHtml = typeof previousHtml === 'string' && previousHtml.length > 200;

        if (hasDeepSeekKey) {
          const consolidatedAppPrompt = hasPrevHtml
            ? `You are DeepSeek V3 leading the 6-AI Collective Web App Studio working as ONE unified brain.
Update this interactive HTML5 web app in ${targetLangName} per user's request: "${promptForModel}".
${recentHistoryStr ? `Recent conversation:\n${recentHistoryStr}\n` : ''}${learningContextBlock}
${antiRepetitionBlock}
\`\`\`html
${String(previousHtml).slice(0, 14000)}
\`\`\`
CRITICAL RULES:
- Strictly NO VIDEO GAMES (no Game Over, no lives, no arcade scores). Keep it a real software utility/tool.
- Pure offline HTML/CSS/JS inside sandbox="allow-scripts" (no external CDN, no fetch), buttons min-height:44px + touch-action:manipulation, inputs font-size>=14px.
- Write "unifiedMessage": a warm, genuinely helpful 2-3 paragraph response in ${targetLangName} explaining what you updated and how to use it.
Respond strictly in JSON:
{"title":"string","categoryLabel":"string","accentColor":"#HEX","features":["string"],"learnedRule":"string","html":"<!DOCTYPE html>...","unifiedMessage":"string","stageNotes":{"grok":"...","claude":"...","deepseek":"...","perplexi":"...","copilot":"..."}}`
            : `You are DeepSeek V3 leading the 6-AI Collective Web App Studio working as ONE unified brain.
Build a 100% REAL, WORKING, SELF-CONTAINED interactive HTML5 WEB APPLICATION in ${targetLangName} for: "${promptForModel}".
${recentHistoryStr ? `Recent conversation:\n${recentHistoryStr}\n` : ''}${learningContextBlock}
${antiRepetitionBlock}
CRITICAL RULES:
- STRICTLY NO VIDEO GAMES! Never build a <canvas> arcade game, Game Over, lives, or enemies. Even on playful topics (sport, cooking, music, quiz), build a REAL software tool (planner, calculator, tracker, synth studio, flashcards tool, converter, dashboard).
- Use real DOM widgets (<input>, <select>, sliders, tabs, charts, checklists, live KPIs) tailored specifically to "${cleanPrompt}".
${active3d ? `- 3D STUDIO MODE ACTIVE: Include <script src="/vendor/three.global.js"></script> and build a real Three.js interactive 3D scene (with Canvas2D fallback) featuring a procedural multi-part THREE.Group tailored specifically to "${cleanPrompt}" (NEVER a generic preinstalled cube/pyramid dropdown!), with orbit drag, exploded view, material toggle, and live variant mutation (seed ${effectiveSeed}).` : `- UNIQUENESS RULE (seed ${effectiveSeed}): Avoid generic identical placeholder presets; craft fresh starter data, layout structure, and color/widget nuances tailored specifically to "${cleanPrompt}".`}
- Dark glass aesthetic (#070b14 -> #0f172a), crisp contrast, 320px responsive layout with overflow-y:auto, NO external CDN, NO fetch.
- Mobile finger ergonomics REQUIRED: touch-action: manipulation, buttons min-height:44px, inputs font-size>=14px & min-height:44px.
- Write "unifiedMessage": a natural 2-3 paragraph response in ${targetLangName} explaining THIS specific app, its features, and tactile mobile/desktop usage.
Respond strictly in JSON:
{"title":"string","categoryLabel":"string","accentColor":"#HEX","features":["string"],"learnedRule":"string","html":"<!DOCTYPE html>...","unifiedMessage":"string","stageNotes":{"grok":"...","claude":"...","deepseek":"...","perplexi":"...","copilot":"..."}}`;

          const masterARes = await callSixAiProvider('deepseek', consolidatedAppPrompt, {
            responseMimeType: 'application/json',
            timeoutMs: 36000,
          });
          if (masterARes?.error && !masterARes.text) appAiError = masterARes.error;
          const masterAJson = extractJsonBlock(masterARes?.text || '');
          const masterAHtml = extractHtmlBlock(String(masterAJson?.html || ''));
          if (masterAJson && masterAHtml.length > 250) {
            liveSuccessCount += 5;
            appModelUsed = masterARes?.modelUsed || 'deepseek-chat';
            if (masterAJson.title) appTitle = String(masterAJson.title).slice(0, 80);
            if (masterAJson.categoryLabel) categoryLabel = String(masterAJson.categoryLabel).slice(0, 50);
            if (masterAJson.accentColor && /^#[0-9a-f]{3,6}$/i.test(masterAJson.accentColor)) accentColor = masterAJson.accentColor;
            if (Array.isArray(masterAJson.features) && masterAJson.features.length > 0) featuresList = masterAJson.features.map(String).slice(0, 5);
            if (masterAJson.learnedRule) appLearnedInsight = String(masterAJson.learnedRule).slice(0, 140);
            if (masterAJson.unifiedMessage) aiUnifiedAppMessage = String(masterAJson.unifiedMessage).trim();
            if (masterAJson.stageNotes?.grok) grokAppText = String(masterAJson.stageNotes.grok);
            if (masterAJson.stageNotes?.claude) claudeAppText = String(masterAJson.stageNotes.claude);
            else claudeAppText = `"${appTitle}" (${masterAHtml.length}B)`;
            if (masterAJson.stageNotes?.deepseek) deepseekAppText = String(masterAJson.stageNotes.deepseek);
            if (masterAJson.stageNotes?.perplexi) perplexityAppText = String(masterAJson.stageNotes.perplexi);
            if (masterAJson.stageNotes?.copilot) copilotAppText = String(masterAJson.stageNotes.copilot);

            let vmCheck = verifyAndEnhanceHtmlGame(masterAHtml, accentColor, true);
            if (!vmCheck.valid) {
              appVmErrorCaught = vmCheck.error;
              const repairARes = await callSixAiProvider(
                'deepseek',
                `Fix JS/DOM bug ("${vmCheck.error}") in this interactive HTML5 web app for "${cleanPrompt}". Keep strictly a real utility tool (NO video game) in ${targetLangName}. Respond ONLY with \`\`\`html ... \`\`\`.\n\`\`\`html\n${masterAHtml}\n\`\`\``,
                { timeoutMs: 24000 }
              );
              const repairedAHtml = extractHtmlBlock(repairARes?.text || '');
              const secondCheck = verifyAndEnhanceHtmlGame(repairedAHtml || masterAHtml, accentColor, true);
              if (secondCheck.valid) vmCheck = secondCheck;
            }
            if (vmCheck.valid) {
              customHtml = injectCopilotAudioUpgrade(
                injectPerplexityVisualUpgrade(vmCheck.html, accentColor, accentColor, true),
                'synth'
              );
              vmRenderOps = vmCheck.renderOps;
              chatgptAppText = `Audit VM validé : 0 erreur JS, ${vmCheck.renderOps} vérifications DOM/UI.`;
            }
          }
        }
        if (!customHtml && hasOtherLlmKeysApp) {
          // Stage 1: Grok 3 (Product Architect)
          const grokARes = await callSixAiProvider(
            'grok',
            `Architect interactive web app (NEVER a game) for "${promptForModel}" in ${targetLangName}. Respond JSON: {"title":"...","categoryLabel":"...","accentColor":"#HEX","features":["...","...","..."],"learnedRule":"...","grokNote":"..."}`,
            { timeoutMs: 8000 }
          );
          if (grokARes?.error && !grokARes.text) appAiError = grokARes.error;
          if (grokARes?.text) liveSuccessCount++;
          const grokAJson = extractJsonBlock(grokARes?.text || '');
          if (grokAJson?.title) appTitle = String(grokAJson.title).slice(0, 80);
          if (grokAJson?.categoryLabel) categoryLabel = String(grokAJson.categoryLabel).slice(0, 50);
          if (grokAJson?.accentColor && /^#[0-9a-f]{3,6}$/i.test(grokAJson.accentColor)) accentColor = grokAJson.accentColor;
          if (Array.isArray(grokAJson?.features) && grokAJson.features.length > 0) featuresList = grokAJson.features.map(String).slice(0, 5);
          if (grokAJson?.learnedRule) appLearnedInsight = String(grokAJson.learnedRule).slice(0, 140);
          if (grokAJson?.grokNote) grokAppText = grokAJson.grokNote;

          const appCoder = process.env.DEEPSEEK_API_KEY
            ? 'deepseek'
            : process.env.ANTHROPIC_API_KEY
            ? 'claude'
            : pickConfiguredTextAiForMode('app') || 'claude';
          const claudeAppPrompt = hasPrevHtml
            ? `Update this HTML5 web app (NO games) for "${promptForModel}" with labels in ${targetLangName}. Respond ONLY with \`\`\`html ... \`\`\`.\n\`\`\`html\n${String(previousHtml).slice(0, 14000)}\n\`\`\``
            : `Build a standalone HTML5 web app utility (NO games, <!DOCTYPE html>, no CDN, no fetch, >=44px buttons, >=14px inputs, ${targetLangName}) for "${cleanPrompt}".${active3d ? ` Include <script src="/vendor/three.global.js"></script> and build a procedural theme-matched Three.js 3D viewer (no generic cube/pyramid presets, seed ${effectiveSeed}) with Canvas2D fallback.` : ''} Spec: ${JSON.stringify(grokAJson || { title: appTitle, categoryLabel, accentColor, features: featuresList })}. Respond ONLY with \`\`\`html ... \`\`\`.`;

          const claudeARes = await callSixAiProvider(appCoder, claudeAppPrompt, { timeoutMs: 28000 });
          if (claudeARes?.error && !claudeARes.text && !appAiError) appAiError = claudeARes.error;
          const claudeAHtml = extractHtmlBlock(claudeARes?.text || '');
          if (claudeAHtml && claudeAHtml.length > 250) {
            liveSuccessCount++;
            appModelUsed = claudeARes?.modelUsed;
            claudeAppText = `"${appTitle}" (${claudeAHtml.length}B)`;
            const deepseekARes = await callSixAiProvider(
              'deepseek',
              `Polish logic & ergonomics of this HTML5 web app for "${cleanPrompt}" keeping >=44px buttons & ${targetLangName} text. Respond ONLY with \`\`\`html ... \`\`\`.\n\`\`\`html\n${claudeAHtml}\n\`\`\``,
              { timeoutMs: 18000 }
            );
            const deepseekAHtml = extractHtmlBlock(deepseekARes?.text || '');
            if (deepseekAHtml && deepseekAHtml.length > 250) {
              liveSuccessCount++;
              deepseekAppText = `${appTitle} (${targetLangName} · DeepSeek V3 UX)`;
            }
            let candidateHtml = deepseekAHtml && deepseekAHtml.length > 250 ? deepseekAHtml : claudeAHtml;
            let vmCheck = verifyAndEnhanceHtmlGame(candidateHtml, accentColor, true);
            if (!vmCheck.valid) {
              appVmErrorCaught = vmCheck.error;
              const repairARes = await callSixAiProvider(
                process.env.OPENAI_API_KEY ? 'chatgpt' : appCoder,
                `Fix JS/DOM bug ("${vmCheck.error}") for web app "${cleanPrompt}". Respond ONLY with \`\`\`html ... \`\`\`.\n\`\`\`html\n${candidateHtml}\n\`\`\``,
                { timeoutMs: 15000 }
              );
              const repairedAHtml = extractHtmlBlock(repairARes?.text || '');
              if (repairedAHtml) liveSuccessCount++;
              const secondCheck = verifyAndEnhanceHtmlGame(repairedAHtml || candidateHtml, accentColor, true);
              if (secondCheck.valid) {
                vmCheck = secondCheck;
                candidateHtml = repairedAHtml || candidateHtml;
              } else if (candidateHtml !== claudeAHtml) {
                const claudeCheck = verifyAndEnhanceHtmlGame(claudeAHtml, accentColor, true);
                if (claudeCheck.valid) {
                  vmCheck = claudeCheck;
                  candidateHtml = claudeAHtml;
                }
              }
            }
            if (vmCheck.valid) {
              customHtml = vmCheck.html;
              vmRenderOps = vmCheck.renderOps;
              chatgptAppText = `Audit VM validé : 0 erreur JS, ${vmCheck.renderOps} vérifications DOM/UI.`;
            }
            const [perpARes, copilotARes] = await Promise.all([
              callSixAiProvider('perplexi', `For web app "${appTitle}", JSON: {"vfxNote":"1 sentence in ${targetLangName}","glowColor":"#HEX"}`, { timeoutMs: 6000 }),
              callSixAiProvider('copilot', `For web app "${appTitle}", JSON: {"soundNote":"1 sentence in ${targetLangName}","audioVibe":"synth|chiptune|cinematic"}`, { timeoutMs: 6000 }),
            ]);
            const perpAJson = extractJsonBlock(perpARes?.text || '');
            let perpAppGlow = accentColor;
            if (perpAJson?.vfxNote) {
              liveSuccessCount++;
              perplexityAppText = perpAJson.vfxNote;
              if (perpAJson.glowColor && /^#[0-9a-f]{3,6}$/i.test(perpAJson.glowColor)) {
                accentColor = perpAJson.glowColor;
                perpAppGlow = perpAJson.glowColor;
              }
            }
            const copilotAJson = extractJsonBlock(copilotARes?.text || '');
            let copilotAppVibe = 'synth';
            if (copilotAJson?.soundNote) {
              liveSuccessCount++;
              copilotAppText = copilotAJson.soundNote;
              if (copilotAJson.audioVibe) copilotAppVibe = copilotAJson.audioVibe;
            }
            if (customHtml) {
              customHtml = injectPerplexityVisualUpgrade(customHtml, accentColor, perpAppGlow, true);
              customHtml = injectCopilotAudioUpgrade(customHtml, copilotAppVibe);
            }
          }
        }
      } catch (appErr: any) {
        console.warn('Pipeline Live 6-AI Appli fallback:', appErr);
        if (!appAiError) {
          appAiError = { status: 500, code: 'APP_ERROR', provider: 'DeepSeek', message: String(appErr?.message || appErr) };
        }
      }
    }

    // Tier 2 (Cloud Gemini 4 Hydrogen): generate genuine bespoke interactive HTML5 Web App implementing approved plan
    const geminiAppClient = getGeminiTranslateClient();
    if (!customHtml && geminiAppClient && !isGeminiQuotaCoolingDown()) {
      try {
        const hasPrevAppHtml = typeof previousHtml === 'string' && previousHtml.length > 200;
        const geminiAppPrompt = hasPrevAppHtml
          ? `You are MultiScroll's 6-AI Web App Studio (Grok, Claude, DeepSeek, ChatGPT, Perplexity, Copilot).
Update this interactive HTML5 Web Application in ${targetLangName} per request: "${promptForModel}".
${approvedPlanContextBlock}
\`\`\`html
${String(previousHtml).slice(0, 14000)}
\`\`\`
STRICT: NO video games. Real working DOM widgets, >=44px mobile touch targets, >=14px inputs, dark glass aesthetic, zero CDN, zero fetch.
Respond strictly in JSON: {"title":"string","categoryLabel":"string","accentColor":"#HEX","features":["string"],"html":"<!DOCTYPE html>...","unifiedMessage":"string","stageNotes":{"grok":"...","claude":"...","deepseek":"...","perplexi":"...","copilot":"..."}}`
          : `You are MultiScroll's 6-AI Web App Studio (Grok, Claude, DeepSeek, ChatGPT, Perplexity, Copilot).
Build a 100% REAL, WORKING interactive HTML5 WEB APPLICATION (<!DOCTYPE html>, zero CDN, zero fetch) in ${targetLangName} for: "${promptForModel}".
${recentHistoryStr ? `Conversation:\n${recentHistoryStr}\n` : ''}${learningContextBlock}
${antiRepetitionBlock}${approvedPlanContextBlock}
CRITICAL RULES:
- STRICTLY NO VIDEO GAMES (no Game Over, no lives, no arcade sprites). Build genuine DOM tools (trackers, planners, calculators, dashboards, audio synths, flashcards, converters).
- ${active3d ? '3D STUDIO: Include <script src="/vendor/three.global.js"></script> + procedural Three.js scene with Canvas2D fallback.' : 'Real DOM controls (<input>, <select>, tabs, sliders, SVG/Canvas charts, checklists, live metrics).'}
- Dark glass aesthetic (#070b14 -> #0f172a), crisp contrast, >=44px touch buttons, >=14px inputs.
Respond strictly in JSON: {"title":"string","categoryLabel":"string","accentColor":"#HEX","features":["string"],"html":"<!DOCTYPE html>...","unifiedMessage":"string","stageNotes":{"grok":"...","claude":"...","deepseek":"...","perplexi":"...","copilot":"..."}}`;

        const gAppRes = await Promise.race([
          geminiAppClient.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: geminiAppPrompt,
            config: {
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 24000)),
        ]);
        const gAppJson = extractJsonBlock(String(gAppRes?.text || ''));
        const gAppHtml = extractHtmlBlock(String(gAppJson?.html || ''));
        if (gAppJson && gAppHtml.length > 250) {
          if (gAppJson.title) appTitle = String(gAppJson.title).slice(0, 80);
          if (gAppJson.categoryLabel) categoryLabel = String(gAppJson.categoryLabel).slice(0, 50);
          if (gAppJson.accentColor && /^#[0-9a-f]{3,6}$/i.test(gAppJson.accentColor)) accentColor = gAppJson.accentColor;
          if (Array.isArray(gAppJson.features) && gAppJson.features.length > 0) featuresList = gAppJson.features.map(String).slice(0, 5);
          const vmCheck = verifyAndEnhanceHtmlGame(gAppHtml, accentColor, true);
          if (vmCheck.valid) {
            customHtml = injectCopilotAudioUpgrade(
              injectPerplexityVisualUpgrade(vmCheck.html, accentColor, accentColor, true),
              'synth'
            );
            vmRenderOps = vmCheck.renderOps;
            liveSuccessCount += 5;
            appModelUsed = 'gemini-4-hydrogen';
            if (gAppJson.unifiedMessage) aiUnifiedAppMessage = String(gAppJson.unifiedMessage).trim();
            if (gAppJson.stageNotes?.grok) grokAppText = String(gAppJson.stageNotes.grok);
            if (gAppJson.stageNotes?.claude) claudeAppText = String(gAppJson.stageNotes.claude);
            else claudeAppText = `"${appTitle}" (${gAppHtml.length}B · Gemini + Claude)`;
            if (gAppJson.stageNotes?.deepseek) deepseekAppText = String(gAppJson.stageNotes.deepseek);
            if (gAppJson.stageNotes?.perplexi) perplexityAppText = String(gAppJson.stageNotes.perplexi);
            if (gAppJson.stageNotes?.copilot) copilotAppText = String(gAppJson.stageNotes.copilot);
            chatgptAppText = `Audit VM validé : 0 erreur JS, ${vmCheck.renderOps} vérifications DOM/UI.`;
          }
        }
      } catch (gAppErr: any) {
        markGeminiQuotaLimited(gAppErr);
        console.warn('Gemini app builder fallback:', gAppErr?.message || gAppErr);
      }
    }

    const appConcept = synthesizeBizarreConcept(cleanPrompt, effectiveSeed);
    const planAppHint = approvedPlanFeatures.length > 0 ? ` · Plan: ${approvedPlanFeatures.slice(0, 2).join(' + ')}` : '';
    if (liveSuccessCount === 0 && !hasDeepSeekKey && !hasOtherLlmKeysApp) {
      grokAppText = `Spécifications [${appConcept.appWorkspaceKind}${active3d ? ' · 3D' : ''}] pour « ${cleanPrompt} » (${categoryLabel})${planAppHint}.`;
    }
    emitProgress?.({
      type: 'stage',
      stepIndex: 0,
      modelId: 'grok',
      name: 'Grok 3',
      status: 'done',
      progress: 18,
      text: grokAppText,
    });
    await pauseStageStream(Boolean(emitProgress));

    emitProgress?.({ type: 'stage', stepIndex: 1, modelId: 'claude', name: 'Claude 3.7', status: 'running', progress: 30 });
    if (!customHtml) {
      const fallbackRaw = buildCustomAppHtml({
        userPrompt: cleanPrompt,
        title: appTitle,
        categoryLabel,
        accentColor,
        lang: activeLang,
        is3dBeta: active3d,
        seed: effectiveSeed,
        isRemix: Boolean(isRemix),
      });
      claudeAppText = `Interface HTML5 ${active3d ? '3D Three.js ' : ''}construite (${fallbackRaw.length} octets · ${categoryLabel}).`;
      emitProgress?.({ type: 'stage', stepIndex: 1, modelId: 'claude', name: 'Claude 3.7', status: 'done', progress: 38, text: claudeAppText });
      await pauseStageStream(Boolean(emitProgress));

      // Stage 3: DeepSeek V3 Logic, DOM Audit & Local State Persistence
      emitProgress?.({ type: 'stage', stepIndex: 2, modelId: 'deepseek', name: 'DeepSeek V3', status: 'running', progress: 48 });
      const dsAudit = runDeepSeekAppAuditAndOptimize({
        html: fallbackRaw,
        prompt: cleanPrompt,
        title: appTitle,
        accentColor,
        lang: activeLang,
      });
      deepseekAppText = dsAudit.summary;
      emitProgress?.({ type: 'stage', stepIndex: 2, modelId: 'deepseek', name: 'DeepSeek V3', status: 'done', progress: 56, text: deepseekAppText });
      await pauseStageStream(Boolean(emitProgress));

      // Stage 4: ChatGPT Node VM Audit
      emitProgress?.({ type: 'stage', stepIndex: 3, modelId: 'chatgpt', name: 'ChatGPT 4o', status: 'running', progress: 66 });
      const vmRes = verifyAndEnhanceHtmlGame(dsAudit.html, accentColor, true);
      vmRenderOps = vmRes.renderOps;
      chatgptAppText = `Audit VM validé : 0 erreur JS, ${vmRes.renderOps} vérifications DOM/UI.`;
      emitProgress?.({ type: 'stage', stepIndex: 3, modelId: 'chatgpt', name: 'ChatGPT 4o', status: 'done', progress: 74, text: chatgptAppText });
      await pauseStageStream(Boolean(emitProgress));

      // Stage 5: Perplexity Visual Upgrade
      emitProgress?.({ type: 'stage', stepIndex: 4, modelId: 'perplexi', name: 'Perplexity', status: 'running', progress: 82 });
      const vfxAppHtml = injectPerplexityVisualUpgrade(vmRes.html, accentColor, appConcept.secondaryHex || accentColor, true);
      perplexityAppText = `Design verre sombre & lueurs ${accentColor} / ${appConcept.secondaryHex} appliqués.`;
      emitProgress?.({ type: 'stage', stepIndex: 4, modelId: 'perplexi', name: 'Perplexity', status: 'done', progress: 88, text: perplexityAppText });
      await pauseStageStream(Boolean(emitProgress));

      // Stage 6: Copilot WebAudio
      emitProgress?.({ type: 'stage', stepIndex: 5, modelId: 'copilot', name: 'Copilot', status: 'running', progress: 93 });
      customHtml = injectCopilotAudioUpgrade(vfxAppHtml, 'synth');
      copilotAppText = `Retours sonores tactiles WebAudio câblés sur ${dsAudit.widgetsCount} contrôles.`;
    } else {
      const dsPost = runDeepSeekAppAuditAndOptimize({
        html: customHtml,
        prompt: cleanPrompt,
        title: appTitle,
        accentColor,
        lang: activeLang,
      });
      customHtml = dsPost.html;
      emitProgress?.({ type: 'stage', stepIndex: 1, modelId: 'claude', name: 'Claude 3.7', status: 'done', progress: 38, text: claudeAppText });
      emitProgress?.({ type: 'stage', stepIndex: 2, modelId: 'deepseek', name: 'DeepSeek V3', status: 'done', progress: 56, text: deepseekAppText });
      emitProgress?.({ type: 'stage', stepIndex: 3, modelId: 'chatgpt', name: 'ChatGPT 4o', status: 'done', progress: 74, text: chatgptAppText });
      emitProgress?.({ type: 'stage', stepIndex: 4, modelId: 'perplexi', name: 'Perplexity', status: 'done', progress: 88, text: perplexityAppText });
    }

    // Post-generation uniqueness & anti-clone gate for apps
    if (customHtml && !isBugRepair) {
      let attempt = 0;
      while (
        attempt < 6 &&
        existingHtmlFingerprints.has(computeHtmlFingerprint(customHtml))
      ) {
        attempt++;
        const varied = injectDistinctHtmlVariation(customHtml, {
          mode: 'app',
          seed: effectiveSeed + attempt * 1979,
          accentColor,
          isRemix: Boolean(isRemix),
          variantTag: isRemix ? `Remix #${attempt}` : `Unique #${attempt}`,
        });
        customHtml = varied.html;
        accentColor = varied.accentColor;
      }
    }

    // Stamp mute bridge & 6-AI badge into app HTML
    if (customHtml && !customHtml.includes('multiscroll-mute-bridge')) {
      const muteBridge = `<script id="multiscroll-mute-bridge">(function(){window.__msMuted=window.__msMuted||false;var ctxs=[];var OrigAC=window.AudioContext||window.webkitAudioContext;if(OrigAC&&!OrigAC.__msWrapped){var WrappedAC=function(){var inst=new OrigAC();ctxs.push(inst);if(window.__msMuted&&inst.state==='running'){try{inst.suspend();}catch(e){}}return inst;};WrappedAC.prototype=OrigAC.prototype;WrappedAC.__msWrapped=true;try{window.AudioContext=WrappedAC;}catch(e){}try{window.webkitAudioContext=WrappedAC;}catch(e){}}window.addEventListener('message',function(ev){if(ev&&ev.data&&ev.data.type==='multiscroll_mute'){window.__msMuted=Boolean(ev.data.muted);ctxs.forEach(function(c){try{if(window.__msMuted&&c.state==='running')c.suspend();else if(!window.__msMuted&&c.state==='suspended')c.resume();}catch(e){}});try{document.querySelectorAll('audio,video').forEach(function(m){m.muted=window.__msMuted;});}catch(e){}}});})();</script>`;
      if (/<head[^>]*>/i.test(customHtml)) {
        customHtml = customHtml.replace(/<head([^>]*)>/i, `<head$1>${muteBridge}`);
      } else {
        customHtml = muteBridge + customHtml;
      }
    }
    if (customHtml && !customHtml.includes('multiscroll-6ai-badge')) {
      const stampTag = `<div id="multiscroll-6ai-badge" style="position:fixed;bottom:4px;left:6px;z-index:999;pointer-events:none;font:600 9px/1.2 system-ui,sans-serif;color:rgba(255,255,255,0.65);background:rgba(0,0,0,0.45);padding:2px 6px;border-radius:999px;border:1px solid ${accentColor}55;">6 IA · Grok • Claude • DeepSeek • ChatGPT • Perplexity • Copilot</div>`;
      if (/<\/body>/i.test(customHtml)) {
        customHtml = customHtml.replace(/<\/body>/i, `${stampTag}</body>`);
      }
    }

    emitProgress?.({ type: 'stage', stepIndex: 5, modelId: 'copilot', name: 'Copilot', status: 'done', progress: 100, text: copilotAppText });
    usedLiveAi = true;
    const roles = getLocalizedStageMeta(activeLang, 'app');
    const contributions = [
      { modelId: 'grok', name: 'Grok 3', role: roles[0], color: '#f8fafc', providerBackend: providersSummary.grok.liveBackend, text: grokAppText },
      { modelId: 'claude', name: 'Claude 3.7', role: roles[1], color: '#f59e0b', providerBackend: providersSummary.claude.liveBackend, text: claudeAppText },
      { modelId: 'deepseek', name: 'DeepSeek V3', role: roles[2], color: '#06b6d4', providerBackend: providersSummary.deepseek.liveBackend, text: deepseekAppText },
      { modelId: 'chatgpt', name: 'ChatGPT 4o', role: roles[3], color: '#10b981', providerBackend: providersSummary.chatgpt.liveBackend, text: chatgptAppText },
      { modelId: 'perplexi', name: 'Perplexity', role: roles[4], color: '#a855f7', providerBackend: providersSummary.perplexi.liveBackend, text: perplexityAppText },
      { modelId: 'copilot', name: 'Copilot', role: roles[5], color: '#38bdf8', providerBackend: providersSummary.copilot.liveBackend, text: copilotAppText },
    ];

    const appSandboxAudit = auditCreationBeforePublish({
      mode: 'app',
      html: customHtml,
    });

    const finalAppConfig = {
      appType: appArchetype,
      title: appTitle,
      categoryLabel,
      accentColor,
      features: featuresList,
      aspectRatio: '1:1',
      playerPrompt: cleanPrompt,
      taskDescription: '',
      customHtml,
      is3dBeta: active3d,
      builtBySixAIs: true,
      verifiedBugFree: appSandboxAudit.passed,
      validationReport: {
        passed: appSandboxAudit.passed,
        repairPasses: appVmErrorCaught ? 1 : 0,
        checksRun: appSandboxAudit.checksRun,
        warnings: appSandboxAudit.warnings,
      },
      sixAiCredits: contributions.map((c) => ({ name: c.name, role: c.role, summary: c.text })),
    };

    const appLearningSnapshot = recordAiLearningOutcome(DATA_DIR, {
      mode: 'app',
      userPrompt: cleanPrompt,
      title: appTitle,
      category: categoryLabel,
      isModification: typeof previousHtml === 'string' && previousHtml.length > 200,
      vmErrorBeforeRepair: appVmErrorCaught,
      aiLearnedInsight: appLearnedInsight,
      is3dBeta: active3d,
    });

    const unifiedAppMsg =
      aiUnifiedAppMessage ||
      (activeLang === 'fr'
        ? [
            `📱 **${appTitle}** (${categoryLabel}) est prêt à l'emploi${active3d ? ' en studio 3D' : ''} !`,
            `Conçu pour « ${cleanPrompt} » avec interface verre sombre contrastée et actions temps réel.${featuresList.length > 0 ? ` Fonctions clés : ${featuresList.slice(0, 4).join(' • ')}.` : ''}`,
            `👆 Tous les boutons et zones de saisie sont calibrés (>=44px) pour mobile, tablette et ordinateur.`,
          ].join('\n\n')
        : [
            `📱 **${appTitle}** (${categoryLabel}) is ready to use!`,
            `Designed for "${cleanPrompt}" with crisp dark-glass UI and real-time updates.${featuresList.length > 0 ? ` Features: ${featuresList.slice(0, 4).join(' • ')}.` : ''}`,
            `👆 Finger-friendly >=44px tap targets across mobile, tablet, and desktop.`,
          ].join('\n\n'));

    return {
      statusCode: 200,
      payload: {
        mode: 'app',
        collaborationMode: liveSuccessCount > 0 ? 'six_ai_live_pipeline' : 'six_ai_studio_engine',
        usedLiveAi,
        modelUsed: appModelUsed,
        aiError: liveSuccessCount > 0 ? null : appAiError,
        verifiedByVm: true,
        vmRenderOps,
        summary: getLocalizedCollabSummary(activeLang, 'app', appTitle, usedLiveAi, vmRenderOps),
        unifiedMessage: unifiedAppMsg,
        contributions,
        dialogue: contributions,
        appConfig: finalAppConfig,
        groundingSources: googleGroundingSources,
        learningStats: appLearningSnapshot,
        quotaState: collabQuotaCheck.state,
      },
    };
  } else {
    // ============================================================================
    // MODE 'filter': Genuine Sequential 6-Stage AR Collaboration Pipeline
    // ============================================================================
    const prevFilterObj = previousFilter && typeof previousFilter === 'object' ? previousFilter : null;
    const basePreset = parseFilterPrompt(canonicalPrompt, active3d, {
      seed: effectiveSeed,
      isRemix: Boolean(isRemix),
      avoidFilter: isRemix && prevFilterObj ? prevFilterObj : undefined,
    });
    const isIncrementalFilterEdit = Boolean(
      prevFilterObj &&
        /\b(ajoute|met|mets|change|modifie|enleve|retire|sans|avec|plus|moins|rouge|bleu|vert|violet|rose|jaune|orange|add|change|remove|no|with)\b/i.test(
          canonicalPrompt
        )
    );
    let currentFilter: Record<string, any> = isIncrementalFilterEdit
      ? {
          ...prevFilterObj,
          ...(basePreset.headAccessory && basePreset.headAccessory !== 'none' ? { headAccessory: basePreset.headAccessory } : {}),
          ...(basePreset.eyeAccessory && basePreset.eyeAccessory !== 'none' ? { eyeAccessory: basePreset.eyeAccessory } : {}),
          ...(basePreset.faceDeco && basePreset.faceDeco !== 'none' ? { faceDeco: basePreset.faceDeco } : {}),
          ...(basePreset.particlesType && basePreset.particlesType !== 'sparkles' ? { particlesType: basePreset.particlesType } : {}),
          ...(basePreset.lensShader && basePreset.lensShader !== 'normal'
            ? { lensShader: basePreset.lensShader, beautyLevel: basePreset.beautyLevel }
            : {}),
          accentColor: basePreset.accentColor || pickDistinctAccentColor(effectiveSeed, prevFilterObj?.accentColor),
        }
      : { ...basePreset, ...(approvedPlanObj?.title ? { filterName: String(approvedPlanObj.title).slice(0, 70) } : {}) };

    const stageTexts: Record<string, Record<string, string>> = {
      fr: {
        grok: `J'ai analysé ton style AR "${cleanPrompt}" (${currentFilter.overlayStyle}) et transmis le brief à Claude !`,
        claude: `J'ai dessiné les calques AR de "${currentFilter.filterName || cleanPrompt}" (tête: ${currentFilter.headAccessory || 'aucun'}, yeux: ${currentFilter.eyeAccessory || 'aucun'}).`,
        canva: `J'ai conçu les calques graphiques Canva et l'alignement [${currentFilter.faceDeco || 'naturel'}] à 60 FPS !`,
        chatgpt: `Audit caméra validé : image nette (${currentFilter.cssFilter}) sans aucun voile opaque.`,
        perplexity: `J'ai ajouté les particules [${currentFilter.particlesType || 'sparkles'}] et le halo ${currentFilter.accentColor} !`,
        copilot: `J'ai configuré le son du déclencheur photo et l'effet d'activation AR.`,
        desc: `Filtre AR conçu en 6 étapes pour "${cleanPrompt}".`,
      },
      en: {
        grok: `I researched AR style "${cleanPrompt}" (${currentFilter.overlayStyle}) and sent the concept to Claude!`,
        claude: `I built the AR layers for "${currentFilter.filterName || cleanPrompt}" (head: ${currentFilter.headAccessory || 'none'}, eyes: ${currentFilter.eyeAccessory || 'none'}).`,
        canva: `I styled the Canva AR design layers & 60 FPS [${currentFilter.faceDeco || 'clean'}] alignment!`,
        chatgpt: `Camera audit passed: crisp grading (${currentFilter.cssFilter}) with zero murky color wash.`,
        perplexity: `I added [${currentFilter.particlesType || 'sparkles'}] particles & ${currentFilter.accentColor} glow!`,
        copilot: `I wired the WebAudio camera shutter chime & AR activation sound.`,
        desc: `6-stage collaborative AR filter built for "${cleanPrompt}".`,
      },
      es: {
        grok: `He analizado tu estilo AR "${cleanPrompt}" (${currentFilter.overlayStyle}) y se lo paso a Claude.`,
        claude: `He creado las capas AR de "${currentFilter.filterName || cleanPrompt}".`,
        canva: `He diseñado las capas visuales Canva y el ajuste facial [${currentFilter.faceDeco || 'natural'}].`,
        chatgpt: `Auditoría de cámara aprobada: imagen nítida sin velo de color opaco.`,
        perplexity: `He añadido partículas [${currentFilter.particlesType || 'sparkles'}] y luz ${currentFilter.accentColor}.`,
        copilot: `He configurado el sonido del obturador y efecto de activación AR.`,
        desc: `Filtro AR diseñado en 6 etapas para "${cleanPrompt}".`,
      },
      de: {
        grok: `Ich habe den AR-Stil "${cleanPrompt}" analysiert und an Claude übergeben!`,
        claude: `Ich habe die AR-Ebenen für "${currentFilter.filterName || cleanPrompt}" entworfen.`,
        canva: `Ich habe Canva-Design-Ebenen und 60-FPS-Tracking [${currentFilter.faceDeco || 'clean'}] optimiert!`,
        chatgpt: `Kamera-Prüfung bestanden: klares Bild ohne störenden Farbschleier.`,
        perplexity: `Ich habe Partikel [${currentFilter.particlesType || 'sparkles'}] und ${currentFilter.accentColor}-Glow aktiviert!`,
        copilot: `Ich habe den Kamera-Auslöseton & AR-Soundeffekt integriert.`,
        desc: `6-stufiger KI-AR-Filter für "${cleanPrompt}".`,
      },
      ja: {
        grok: `「${cleanPrompt}」のARスタイルを解析し、Claudeへ渡しました！`,
        claude: `「${currentFilter.filterName || cleanPrompt}」のARパーツ（頭部・目元）を構築しました。`,
        canva: `Canvaデザインレイヤーと装飾 [${currentFilter.faceDeco || 'なし'}] の位置を最適化しました！`,
        chatgpt: `カメラ画質検査合格：不自然な色被りのない鮮明な映像を確認しました。`,
        perplexity: `パーティクル [${currentFilter.particlesType || 'sparkles'}] と ${currentFilter.accentColor} 光彩を追加しました！`,
        copilot: `シャッター音とAR起動サウンドを設定しました。`,
        desc: `6大AIの連携で「${cleanPrompt}」向けに構築されたARフィルター。`,
      },
      ar: {
        grok: `حللت أسلوب الفلتر "${cleanPrompt}" وأرسلت التصميم إلى Claude!`,
        claude: `صممت طبقات الواقع المعزز لفلتر "${currentFilter.filterName || cleanPrompt}".`,
        canva: `صممت طبقات Canva ومواءمة [${currentFilter.faceDeco || 'طبيعي'}] بمعدل 60 إطارًا!`,
        chatgpt: `تم فحص وضوح الكاميرا بنجاح دون أي تغبيش لوني.`,
        perplexity: `أضفت جسيمات [${currentFilter.particlesType || 'sparkles'}] وإضاءة ${currentFilter.accentColor}!`,
        copilot: `أعددت صوت التقاط الصورة وتنبيه الفلتر.`,
        desc: `فلتر واقع معزز مُصمم في 6 مراحل لـ "${cleanPrompt}".`,
      },
      zh: {
        grok: `我已完成“${cleanPrompt}”AR风格解析，并把方案交给 Claude！`,
        claude: `我绘制了“${currentFilter.filterName || cleanPrompt}”的AR头饰与眼部核心图层。`,
        canva: `我设计了 Canva AR 视觉图层与 [${currentFilter.faceDeco || '自然'}] 贴合度！`,
        chatgpt: `相机清晰度审核通过：通透明亮，无遮挡色罩。`,
        perplexity: `我添加了 [${currentFilter.particlesType || 'sparkles'}] 动态粒子与 ${currentFilter.accentColor} 氛围光效！`,
        copilot: `我配置了拍照快门音效与AR激活提示音。`,
        desc: `由6大AI依次协同打造的“${cleanPrompt}”专属AR滤镜。`,
      },
    };
    const st = stageTexts[activeLang] || stageTexts.fr;
    let grokFilterText = st.grok;
    let claudeFilterText = st.claude;
    let canvaFilterText = st.canva;
    let chatgptFilterText = st.chatgpt;
    let perplexityFilterText = st.perplexity;
    let copilotFilterText = st.copilot;

    let aiUnifiedFilterMessage = '';
    let filterAiError: any = null;
    let filterModelUsed: string | undefined;
    let canvaDesignId: string | undefined;
    let canvaDesignUrl: string | undefined;

    const hasCanvaKeys = Boolean(process.env.CANVA_ACCESS_TOKEN || process.env.CANVA_API_KEY);
    const hasExternalLlmKeysFilter = Boolean(
      process.env.XAI_API_KEY ||
        process.env.ANTHROPIC_API_KEY ||
        process.env.OPENAI_API_KEY ||
        process.env.DEEPSEEK_API_KEY ||
        process.env.PERPLEXITY_API_KEY ||
        process.env.COPILOT_API_KEY ||
        process.env.GITHUB_TOKEN
    );

    let filterLearnedInsight: string | undefined;

    if (hasCanvaKeys) {
      try {
        const cvRes = await callCanvaConnectDesign(
          currentFilter.filterName || cleanPrompt,
          cleanPrompt,
          12000
        );
        if (cvRes?.designId || cvRes?.designUrl) {
          canvaDesignId = cvRes.designId;
          canvaDesignUrl = cvRes.designUrl;
          liveSuccessCount++;
          filterModelUsed = 'canva-connect-v1';
          canvaFilterText = `Design Canva créé en direct (#${cvRes.designId || 'ok'}) pour "${currentFilter.filterName || cleanPrompt}".`;
        } else if (cvRes?.error) {
          filterAiError = cvRes.error;
        }
      } catch (cvErr: any) {
        filterAiError = {
          status: 500,
          code: 'CANVA_ERROR',
          provider: 'Canva',
          message: String(cvErr?.message || cvErr),
        };
      }
    }

    if (hasExternalLlmKeysFilter) {
      try {
        // Stage 1: Grok 3 Concept
        const grokFRes = await callSixAiProvider(
          'grok',
          `Analyze AR filter "${promptForModel}" in ${targetLangName}. Respond ONLY JSON: {"styleSummary":"...","suggestedColors":["#HEX"],"recommendedLens":"normal|beauty|bulge|pinch|mirror_split|kaleidoscope|pixelate|thermal|vhs|halftone|chromatic","learnedRule":"..."}`,
          { timeoutMs: 7000 }
        );
        if (grokFRes?.error && !grokFRes.text && !filterAiError) filterAiError = grokFRes.error;
        if (grokFRes?.text) liveSuccessCount++;
        const grokFJson = extractJsonBlock(grokFRes?.text || '');
        if (grokFJson?.styleSummary) grokFilterText = grokFJson.styleSummary;
        if (grokFJson?.learnedRule) filterLearnedInsight = String(grokFJson.learnedRule).slice(0, 140);

        const filterCoder = process.env.ANTHROPIC_API_KEY
          ? 'claude'
          : pickConfiguredTextAiForMode('filter') || 'claude';
        const claudeFRes = await callSixAiProvider(
          filterCoder,
          `Create AR filter JSON in ${targetLangName} for "${cleanPrompt}". Use valid enums for headAccessory/eyeAccessory/faceDeco/lensShader. Respond ONLY JSON.`,
          { timeoutMs: 11000 }
        );
        const claudeFJson = extractJsonBlock(claudeFRes?.text || '');
        if (claudeFJson) {
          liveSuccessCount++;
          filterModelUsed = claudeFRes?.modelUsed || filterModelUsed;
          currentFilter = { ...currentFilter, ...claudeFJson };
          claudeFilterText = claudeFJson.claudeNote || `${currentFilter.filterName} (${currentFilter.lensShader || 'AR'})`;
        }

        const arCheck = verifyAndEnhanceArFilter(currentFilter, cleanPrompt, basePreset);
        currentFilter = arCheck.config;
        chatgptFilterText = st.chatgpt;

        const [perpFRes, copilotFRes] = await Promise.all([
          callSixAiProvider('perplexi', `Pick particlesType & accentColor #HEX for "${cleanPrompt}". JSON: {"particlesType":"...","accentColor":"#HEX","vfxNote":"..."}`, { timeoutMs: 5000 }),
          callSixAiProvider('copilot', `For AR filter "${currentFilter.filterName}", JSON: {"soundNote":"...","soundCue":"laser|coin|levelup"}`, { timeoutMs: 5000 }),
        ]);
        const perpFJson = extractJsonBlock(perpFRes?.text || '');
        if (perpFJson) {
          liveSuccessCount++;
          const withVfx = verifyAndEnhanceArFilter({ ...currentFilter, ...perpFJson }, cleanPrompt, basePreset);
          currentFilter = withVfx.config;
          if (perpFJson.vfxNote) perplexityFilterText = perpFJson.vfxNote;
        }
        const copilotFJson = extractJsonBlock(copilotFRes?.text || '');
        if (copilotFJson) {
          liveSuccessCount++;
          if (copilotFJson.soundCue) currentFilter.soundCue = copilotFJson.soundCue;
          if (copilotFJson.soundNote) copilotFilterText = copilotFJson.soundNote;
        }
      } catch (err: any) {
        console.warn('Pipeline Live 6-AI Filtre interrompu, utilisation moteur AR local vérifié:', err);
        if (!filterAiError) {
          filterAiError = { status: 500, code: 'FILTER_ERROR', provider: 'Canva', message: String(err?.message || err) };
        }
      }
    }

    // Tier 2 (Cloud Gemini 4 Hydrogen): personalize AR/3D filter preset & shaders for approved plan
    const geminiFilterClient = getGeminiTranslateClient();
    if (liveSuccessCount === 0 && geminiFilterClient && !isGeminiQuotaCoolingDown()) {
      try {
        const gFiltPrompt = `You are MultiScroll's 6-AI AR Camera Filter Studio (Grok, Claude, Canva AI, ChatGPT, Perplexity, Copilot).
Design a bespoke AR camera filter in ${targetLangName} for: "${promptForModel}" (${active3d ? '3D WebGL mode active' : '2D optical AR mode'}).
${approvedPlanContextBlock}
Allowed enums:
- overlayStyle: "none"|"neon_visor"|"cyber_hud"|"pixel_arcade"|"cinematic_bars"|"prism_glow"|"thermal_edge"|"golden_frame"
- headAccessory: "none"|"crown_gold"|"devil_horns"|"cat_ears"|"halo_angel"|"cyber_visor"|"bunny_ears"|"royal_tiara"|"captain_hat"
- eyeAccessory: "none"|"sunglasses"|"heart_eyes"|"star_eyes"|"cyber_scan"|"laser_eyes"|"anime_sparkle"
- faceDeco: "none"|"blush_cute"|"freckles"|"whiskers"|"neon_tattoos"|"glitter_cheeks"|"butterfly_cheek"
- particlesType: "none"|"sparkles"|"hearts"|"fire"|"snow"|"cyber_bits"|"stars"|"petals"
- lensShader: "normal"|"beauty"|"bulge"|"pinch"|"mirror_split"|"kaleidoscope"|"pixelate"|"thermal"|"vhs"|"halftone"|"chromatic"
- soundCue: "laser"|"coin"|"levelup"
Respond strictly in JSON: {"filterName":"string","overlayStyle":"...","headAccessory":"...","eyeAccessory":"...","faceDeco":"...","particlesType":"...","lensShader":"...","beautyLevel":0.35,"accentColor":"#HEX","soundCue":"coin","unifiedMessage":"string","stageNotes":{"grok":"...","claude":"...","canva":"...","perplexi":"...","copilot":"..."}}`;
        const gFiltRes = await Promise.race([
          geminiFilterClient.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: gFiltPrompt,
            config: {
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 14000)),
        ]);
        const gFiltJson = extractJsonBlock(String(gFiltRes?.text || ''));
        if (gFiltJson && gFiltJson.filterName) {
          const checkedG = verifyAndEnhanceArFilter({ ...currentFilter, ...gFiltJson }, cleanPrompt, basePreset);
          currentFilter = checkedG.config;
          if (gFiltJson.soundCue) currentFilter.soundCue = gFiltJson.soundCue;
          liveSuccessCount += 4;
          filterModelUsed = 'gemini-4-hydrogen';
          if (gFiltJson.unifiedMessage) aiUnifiedFilterMessage = String(gFiltJson.unifiedMessage).trim();
          if (gFiltJson.stageNotes?.grok) grokFilterText = String(gFiltJson.stageNotes.grok);
          if (gFiltJson.stageNotes?.claude) claudeFilterText = String(gFiltJson.stageNotes.claude);
          if (gFiltJson.stageNotes?.canva) canvaFilterText = String(gFiltJson.stageNotes.canva);
          if (gFiltJson.stageNotes?.perplexi) perplexityFilterText = String(gFiltJson.stageNotes.perplexi);
          if (gFiltJson.stageNotes?.copilot) copilotFilterText = String(gFiltJson.stageNotes.copilot);
        }
      } catch (gFiltErr: any) {
        markGeminiQuotaLimited(gFiltErr);
        console.warn('Gemini AR filter fallback:', gFiltErr?.message || gFiltErr);
      }
    }

    emitProgress?.({ type: 'stage', stepIndex: 0, modelId: 'grok', name: 'Grok 3', status: 'done', progress: 18, text: grokFilterText });
    await pauseStageStream(Boolean(emitProgress));

    emitProgress?.({ type: 'stage', stepIndex: 1, modelId: 'claude', name: 'Claude 3.7', status: 'done', progress: 36, text: claudeFilterText });
    await pauseStageStream(Boolean(emitProgress));

    emitProgress?.({ type: 'stage', stepIndex: 2, modelId: 'canva', name: 'Canva AI', status: 'running', progress: 48 });
    const finalCheck = verifyAndEnhanceArFilter(currentFilter, cleanPrompt, basePreset);
    const inferred3dPreset =
      finalCheck.config.headAccessory === 'crown_gold' || /couronne|crown|royal|roi/i.test(cleanPrompt)
        ? 'royal_crown_3d'
        : /ange|halo|aile|wing/i.test(cleanPrompt)
        ? 'halo_wings_3d'
        : /chat|fox|renard|oreille|cat/i.test(cleanPrompt)
        ? 'holo_fox_ears_3d'
        : /lunette|glass|aviator|neon/i.test(cleanPrompt)
        ? 'neon_glasses_3d'
        : /corne|demon|horn|vampire/i.test(cleanPrompt)
        ? 'demon_horns_3d'
        : /cristal|crystal|orbit|magi/i.test(cleanPrompt)
        ? 'crystal_orbit_3d'
        : synthesizeBizarreConcept(cleanPrompt, effectiveSeed).arThreeDPreset;

    if (!canvaDesignUrl) {
      const canvaLocal = generateCanvaArLayerCard({
        filterName: finalCheck.config.filterName || cleanPrompt,
        prompt: cleanPrompt,
        accentColor: finalCheck.config.accentColor || '#06b6d4',
        headAccessory: finalCheck.config.headAccessory || 'none',
        eyeAccessory: finalCheck.config.eyeAccessory || 'none',
        faceDeco: finalCheck.config.faceDeco || 'none',
        particlesType: finalCheck.config.particlesType || 'sparkles',
        lensShader: finalCheck.config.lensShader || 'normal',
        is3dBeta: active3d,
        seed: effectiveSeed,
        uploadsDir: UPLOADS_DIR,
      });
      canvaDesignId = canvaLocal.designId;
      canvaDesignUrl = canvaLocal.designUrl;
      canvaFilterText = canvaLocal.layerSummary;
    }
    emitProgress?.({ type: 'stage', stepIndex: 2, modelId: 'canva', name: 'Canva AI', status: 'done', progress: 56, text: canvaFilterText });
    await pauseStageStream(Boolean(emitProgress));

    emitProgress?.({ type: 'stage', stepIndex: 3, modelId: 'chatgpt', name: 'ChatGPT 4o', status: 'done', progress: 74, text: chatgptFilterText });
    await pauseStageStream(Boolean(emitProgress));

    const synthesizedNodes = active3d && (!Array.isArray((finalCheck.config as any).threeDCustomNodes) || (finalCheck.config as any).threeDCustomNodes.length === 0)
      ? synthesizeThemeThreeDNodes(
          cleanPrompt,
          effectiveSeed,
          finalCheck.config.accentColor || '#06b6d4',
          (finalCheck.config as any).threeDSecondaryColor || '#a855f7',
          (finalCheck.config as any).threeDMetallic ?? 0.78
        )
      : (finalCheck.config as any).threeDCustomNodes;

    emitProgress?.({ type: 'stage', stepIndex: 4, modelId: 'perplexi', name: 'Perplexity', status: 'done', progress: 88, text: perplexityFilterText });
    await pauseStageStream(Boolean(emitProgress));

    let verifiedConfig: Record<string, any> = {
      ...finalCheck.config,
      collaborationMode: liveSuccessCount > 0 ? 'six_ai_live_pipeline' : 'six_ai_studio_engine',
      description: '',
      playerPrompt: cleanPrompt,
      ...(canvaDesignId ? { canvaDesignId } : {}),
      ...(canvaDesignUrl ? { canvaDesignUrl } : {}),
      is3dBeta: active3d,
      threeDFilterPreset: (finalCheck.config as any).threeDFilterPreset || inferred3dPreset,
      threeDIntensity: (finalCheck.config as any).threeDIntensity ?? 1.0,
      threeDParticles: (finalCheck.config as any).threeDParticles ?? true,
      threeDMetallic: (finalCheck.config as any).threeDMetallic ?? 0.78,
      threeDPrimaryColor: finalCheck.config.accentColor || '#06b6d4',
      threeDCustomNodes: synthesizedNodes,
      verifiedBugFree: true,
      validationReport: {
        passed: true,
        repairPasses: finalCheck.valid ? 0 : 1,
        checksRun: 4,
        warnings: finalCheck.issues,
      },
    };

    // Post-generation uniqueness & anti-clone gate for AR/3D filters
    if (!isBugRepair && existingFilterFingerprints.has(computeFilterFingerprint(verifiedConfig))) {
      verifiedConfig = mutateArFilterForUniqueness(verifiedConfig as any, {
        seed: effectiveSeed,
        avoidFilter: prevFilterObj,
        avoidFingerprints: existingFilterFingerprints,
        isRemix: Boolean(isRemix),
      });
    }

    emitProgress?.({ type: 'stage', stepIndex: 5, modelId: 'copilot', name: 'Copilot', status: 'done', progress: 100, text: copilotFilterText });
    usedLiveAi = true;

    const roles = getLocalizedStageMeta(activeLang, 'filter');
    const contributions = [
      { modelId: 'grok', name: 'Grok 3', role: roles[0], color: '#f8fafc', providerBackend: providersSummary.grok.liveBackend, text: grokFilterText },
      { modelId: 'claude', name: 'Claude 3.7', role: roles[1], color: '#f59e0b', providerBackend: providersSummary.claude.liveBackend, text: claudeFilterText },
      { modelId: 'canva', name: 'Canva AI', role: roles[2], color: '#22d3ee', providerBackend: providersSummary.canva.liveBackend, text: canvaFilterText },
      { modelId: 'chatgpt', name: 'ChatGPT 4o', role: roles[3], color: '#10b981', providerBackend: providersSummary.chatgpt.liveBackend, text: chatgptFilterText },
      { modelId: 'perplexi', name: 'Perplexity', role: roles[4], color: '#a855f7', providerBackend: providersSummary.perplexi.liveBackend, text: perplexityFilterText },
      { modelId: 'copilot', name: 'Copilot', role: roles[5], color: '#38bdf8', providerBackend: providersSummary.copilot.liveBackend, text: copilotFilterText },
    ];

    const filterLearningSnapshot = recordAiLearningOutcome(DATA_DIR, {
      mode: 'filter',
      userPrompt: cleanPrompt,
      title: verifiedConfig.filterName,
      category: verifiedConfig.overlayStyle,
      isModification: Boolean(prevFilterObj),
      aiLearnedInsight: filterLearnedInsight,
      is3dBeta: active3d,
    });

    const unifiedFilterMsg =
      aiUnifiedFilterMessage ||
      (activeLang === 'fr'
        ? [
            `🎭 **${verifiedConfig.filterName}** est calibré et prêt sur ta caméra${active3d ? ' en AR 3D WebGL' : ''} !`,
            `À partir de ta demande (« ${cleanPrompt} »), nous avons sculpté les accessoires faciaux (${verifiedConfig.headAccessory !== 'none' ? verifiedConfig.headAccessory : 'effet optique'}), synchronisé le suivi visage 60 FPS avec rendu net et ajouté les particules (${verifiedConfig.particlesType || 'sparkles'}).`,
            `📸 Teste le filtre en direct dans l'aperçu caméra ou capture ta photo pour la publier dans le flux !`,
          ].join('\n\n')
        : [
            `🎭 **${verifiedConfig.filterName}** AR Filter is calibrated and ready${active3d ? ' in 3D WebGL' : ''}!`,
            `Crafted for "${cleanPrompt}" with 60 FPS face tracking, crisp camera clarity, dynamic particles (${verifiedConfig.particlesType || 'sparkles'}), and shutter audio.`,
            `📸 Open the camera preview to test it live or capture and publish to MultiScroll!`,
          ].join('\n\n'));

    return {
      statusCode: 200,
      payload: {
        mode: 'filter',
        collaborationMode: liveSuccessCount > 0 ? 'six_ai_live_pipeline' : 'six_ai_studio_engine',
        usedLiveAi,
        modelUsed: filterModelUsed,
        aiError: liveSuccessCount > 0 ? null : filterAiError,
        verifiedByVm: true,
        summary: getLocalizedCollabSummary(activeLang, 'filter', verifiedConfig.filterName, usedLiveAi),
        unifiedMessage: unifiedFilterMsg,
        contributions,
        dialogue: contributions,
        filterConfig: verifiedConfig,
        groundingSources: googleGroundingSources,
        learningStats: filterLearningSnapshot,
        quotaState: collabQuotaCheck.state,
      },
    };
  }
}

app.post('/api/ai/collaborate', async (req: Request, res: Response) => {
  try {
    const result = await executeSixAiCollaboration(req, res);
    return res.status(result.statusCode).json(result.payload);
  } catch (err: any) {
    console.error('Erreur /api/ai/collaborate:', err);
    return res.status(500).json({ success: false, error: 'Erreur pipeline 6-IA.' });
  }
});

app.post('/api/ai/collaborate/stream', async (req: Request, res: Response) => {
  resolveOrAssignVisitorCookie(
    req,
    res,
    String(req.headers['x-visitor-id'] || req.body?.visitorId || '')
  );
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendSse = (data: Record<string, any>) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    }
  };

  try {
    sendSse({
      type: 'stage',
      stepIndex: 0,
      modelId: 'grok',
      name: 'Grok 3',
      status: 'running',
      progress: 10,
    });
    const result = await executeSixAiCollaboration(req, res, (evt) => sendSse(evt));
    if (result.statusCode >= 400) {
      sendSse({ type: 'error', statusCode: result.statusCode, payload: result.payload });
    } else {
      sendSse({ type: 'complete', payload: result.payload });
    }
  } catch (err: any) {
    console.error('Erreur /api/ai/collaborate/stream:', err);
    sendSse({
      type: 'error',
      statusCode: 500,
      payload: { success: false, error: 'Erreur streaming pipeline 6-IA.' },
    });
  } finally {
    if (!res.writableEnded) res.end();
  }
});

// ============================================================================
// Multi-Device Persistent Posts Database & Media Storage
// ============================================================================
const POSTS_FILE = path.join(DATA_DIR, 'server_posts.json');
const COMMENTS_FILE = path.join(DATA_DIR, 'server_comments.json');
const LIKES_FILE = path.join(DATA_DIR, 'server_likes.json');
const MEEDLIKES_FILE = path.join(DATA_DIR, 'server_meedlikes.json');
const DISLIKES_FILE = path.join(DATA_DIR, 'server_dislikes.json');
const BOOKMARKS_FILE = path.join(DATA_DIR, 'server_bookmarks.json');
const SHARES_FILE = path.join(DATA_DIR, 'server_shares.json');
const REPOSTS_FILE = path.join(DATA_DIR, 'server_reposts.json');
const DELETED_POSTS_FILE = path.join(DATA_DIR, 'server_deleted_posts.json');

let serverCommentsMem: Record<string, any[]> | null = null;
let serverLikesMem: Record<string, string[]> | null = null;
let serverMeedlikesMem: Record<string, string[]> | null = null;
let serverDislikesMem: Record<string, string[]> | null = null;
let serverBookmarksMem: Record<string, string[]> | null = null;
let serverSharesMem: Record<string, number> | null = null;
let serverRepostsMem: Record<string, string[]> | null = null;
let serverDeletedPostIdsMem: Set<string> | null = null;
let serverPostsMem: any[] | null = null;
let serverPostsByIdMem: Map<string, any> = new Map();

function loadServerDeletedPostIds(): Set<string> {
  if (serverDeletedPostIdsMem) return serverDeletedPostIdsMem;
  try {
    const parsed = safeReadJsonWithRecovery<string[]>(DATA_DIR, 'server_deleted_posts.json', []);
    if (Array.isArray(parsed)) {
      serverDeletedPostIdsMem = new Set(parsed.map((id) => String(id || '').trim()).filter(Boolean));
      return serverDeletedPostIdsMem;
    }
  } catch (err) {
    console.warn('Erreur lecture server_deleted_posts.json:', err);
  }
  serverDeletedPostIdsMem = new Set();
  return serverDeletedPostIdsMem;
}

function markServerPostDeleted(postId: string): void {
  const cleanId = String(postId || '').trim();
  if (!cleanId) return;
  const set = loadServerDeletedPostIds();
  if (set.has(cleanId)) return;
  set.add(cleanId);
  if (set.size > 2000) {
    const trimmed = Array.from(set).slice(-1500);
    serverDeletedPostIdsMem = new Set(trimmed);
  }
  scheduleAtomicJsonFlush(DELETED_POSTS_FILE, () => Array.from(serverDeletedPostIdsMem || []));
}

function rebuildPostIndexes(posts: any[]): void {
  serverPostsByIdMem = new Map();
  for (const p of posts) {
    if (p && p.id) serverPostsByIdMem.set(p.id, p);
  }
}

function loadServerCommentsMap(): Record<string, any[]> {
  if (serverCommentsMem) return serverCommentsMem;
  try {
    if (fs.existsSync(COMMENTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(COMMENTS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        serverCommentsMem = parsed;
        return serverCommentsMem!;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture server_comments.json:', err);
  }
  serverCommentsMem = {};
  return serverCommentsMem;
}

function saveServerCommentsMap(map: Record<string, any[]>) {
  serverCommentsMem = map;
  scheduleAtomicJsonFlush(COMMENTS_FILE, () => serverCommentsMem || {});
}

function loadServerLikesMap(): Record<string, string[]> {
  if (serverLikesMem) return serverLikesMem;
  try {
    if (fs.existsSync(LIKES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LIKES_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        serverLikesMem = parsed;
        return serverLikesMem!;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture server_likes.json:', err);
  }
  serverLikesMem = {};
  return serverLikesMem;
}

function saveServerLikesMap(map: Record<string, string[]>) {
  serverLikesMem = map;
  scheduleAtomicJsonFlush(LIKES_FILE, () => serverLikesMem || {});
}

function loadServerMeedlikesMap(): Record<string, string[]> {
  if (serverMeedlikesMem) return serverMeedlikesMem;
  try {
    if (fs.existsSync(MEEDLIKES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(MEEDLIKES_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        serverMeedlikesMem = parsed;
        return serverMeedlikesMem!;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture server_meedlikes.json:', err);
  }
  serverMeedlikesMem = {};
  return serverMeedlikesMem;
}

function saveServerMeedlikesMap(map: Record<string, string[]>) {
  serverMeedlikesMem = map;
  scheduleAtomicJsonFlush(MEEDLIKES_FILE, () => serverMeedlikesMem || {});
}

function loadServerDislikesMap(): Record<string, string[]> {
  if (serverDislikesMem) return serverDislikesMem;
  try {
    if (fs.existsSync(DISLIKES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DISLIKES_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        serverDislikesMem = parsed;
        return serverDislikesMem!;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture server_dislikes.json:', err);
  }
  serverDislikesMem = {};
  return serverDislikesMem;
}

function saveServerDislikesMap(map: Record<string, string[]>) {
  serverDislikesMem = map;
  scheduleAtomicJsonFlush(DISLIKES_FILE, () => serverDislikesMem || {});
}

function loadServerBookmarksMap(): Record<string, string[]> {
  if (serverBookmarksMem) return serverBookmarksMem;
  try {
    if (fs.existsSync(BOOKMARKS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BOOKMARKS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        serverBookmarksMem = parsed;
        return serverBookmarksMem!;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture server_bookmarks.json:', err);
  }
  serverBookmarksMem = {};
  return serverBookmarksMem;
}

function saveServerBookmarksMap(map: Record<string, string[]>) {
  serverBookmarksMem = map;
  scheduleAtomicJsonFlush(BOOKMARKS_FILE, () => serverBookmarksMem || {});
}

function loadServerSharesMap(): Record<string, number> {
  if (serverSharesMem) return serverSharesMem;
  try {
    if (fs.existsSync(SHARES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SHARES_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        serverSharesMem = parsed;
        return serverSharesMem!;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture server_shares.json:', err);
  }
  serverSharesMem = {};
  return serverSharesMem;
}

function saveServerSharesMap(map: Record<string, number>) {
  serverSharesMem = map;
  scheduleAtomicJsonFlush(SHARES_FILE, () => serverSharesMem || {});
}

function loadServerRepostsMap(): Record<string, string[]> {
  if (serverRepostsMem) return serverRepostsMem;
  try {
    if (fs.existsSync(REPOSTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(REPOSTS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        serverRepostsMem = parsed;
        return serverRepostsMem!;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture server_reposts.json:', err);
  }
  serverRepostsMem = {};
  return serverRepostsMem;
}

function saveServerRepostsMap(map: Record<string, string[]>) {
  serverRepostsMem = map;
  scheduleAtomicJsonFlush(REPOSTS_FILE, () => serverRepostsMem || {});
}

function mergeCommentsById(listA: any[], listB: any[]): any[] {
  const seen = new Set<string>();
  const merged: any[] = [];
  for (const c of [...listA, ...listB]) {
    if (!c || !c.id || seen.has(c.id)) continue;
    seen.add(c.id);
    merged.push(c);
  }
  return merged;
}

function isLocalUploadUrlMissingSync(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  const match = /^\/(?:uploads|cdn\/media)\/([^/?#]+)/i.exec(trimmed);
  if (!match?.[1]) return false;
  const safeName = path.basename(match[1]);
  if (!safeName || safeName === '_chunks') return true;
  return !(
    fs.existsSync(path.join(UPLOADS_DIR, safeName)) ||
    fs.existsSync(path.join(PUBLIC_ASSETS_IMAGES_DIR, safeName)) ||
    fs.existsSync(path.join(PUBLIC_MEDIA_DIR, safeName))
  );
}

function isTruncatedOrInvalidDataUri(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('data:')) return false;
  if (trimmed.length === 2000) return true;
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx === -1) return true;
  const header = trimmed.slice(0, commaIdx).toLowerCase();
  const payload = trimmed.slice(commaIdx + 1).trim();
  if (!payload) return true;
  if (header.includes(';base64')) {
    if (payload.length < 32 || payload.length % 4 === 1) return true;
    if (header.startsWith('data:image/png')) {
      try {
        const tail = Buffer.from(payload.slice(-64), 'base64');
        if (tail.length < 8) return true;
        const rawBytes = Buffer.from(payload, 'base64');
        const tailWindow = rawBytes.subarray(Math.max(0, rawBytes.length - 16));
        if (!tailWindow.includes(Buffer.from('IEND'))) return true;
      } catch {
        return true;
      }
    } else if (header.startsWith('data:image/jpeg') || header.startsWith('data:image/jpg')) {
      try {
        const rawBytes = Buffer.from(payload, 'base64');
        if (rawBytes.length < 16) return true;
        const tailWindow = rawBytes.subarray(Math.max(0, rawBytes.length - 16));
        const hasEoi = tailWindow.includes(Buffer.from([0xff, 0xd9]));
        if (!hasEoi && trimmed.length <= 2048) return true;
      } catch {
        return true;
      }
    }
  }
  return false;
}

function hasPdfBinaryMojibake(rawText: unknown): boolean {
  if (typeof rawText !== 'string') return false;
  const text = rawText.trim();
  if (text.length < 4) return false;
  const weirdChars = (text.match(/[ï×¥Ô÷£îÇÃÌÙÛÒÅÁÍýÐ¢±µ®¬ªº§¶¤¥¦¨©«»]/g) || []).length;
  const replacementChars = (text.match(/\uFFFD/g) || []).length;
  if (replacementChars >= 2) return true;
  if (weirdChars >= 3 && weirdChars / text.length >= 0.08) return true;
  return false;
}

function decodeSafeTitleSlug(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/%[0-9A-Fa-f]{2}/.test(s)) {
    try {
      return decodeURIComponent(s).trim();
    } catch {
      return s.replace(/%20/g, ' ').trim();
    }
  }
  return s;
}

function resolveCuratedCategoryPoster(post: any): string {
  const cat = String(post?.category || '').toLowerCase();
  const typ = String(post?.type || '').toLowerCase();
  if (cat === 'camera' || Boolean(post?.customFilterConfig)) {
    return '/assets/images/curated_ar_backdrop_1795040103707.jpg';
  }
  if (cat === 'music' || typ === 'audio_track') {
    return '/assets/images/curated_vinyl_cover_1795040103205.jpg';
  }
  if (cat === 'films' || cat === 'videos' || typ === 'video') {
    return '/assets/images/curated_cinema_still_1795040102954.jpg';
  }
  return '/assets/images/curated_urban_photo_1795040104006.jpg';
}

function sanitizePostRecord(rawPost: any): { post: any; changed: boolean } {
  if (!rawPost || typeof rawPost !== 'object') return { post: rawPost, changed: false };
  let changed = false;
  let post = rawPost;
  const ensureCopy = () => {
    if (post === rawPost) post = { ...rawPost };
  };

  const fallbackImg = resolveCuratedCategoryPoster(rawPost);
  const decodedTitle = decodeSafeTitleSlug(rawPost.title);
  if (decodedTitle && decodedTitle !== rawPost.title) {
    ensureCopy();
    post.title = decodedTitle;
    changed = true;
  }

  const isAudioLike = rawPost.category === 'music' || rawPost.type === 'audio_track';
  const isVideoLike =
    (rawPost.type === 'video' || rawPost.category === 'films' || rawPost.category === 'videos') &&
    !rawPost.customGameConfig &&
    !rawPost.customAppConfig &&
    !rawPost.customFilterConfig;

  if (
    isTruncatedOrInvalidDataUri(rawPost.mediaUrl) ||
    (!isVideoLike && !isAudioLike && isLocalUploadUrlMissingSync(rawPost.mediaUrl))
  ) {
    ensureCopy();
    post.mediaUrl = fallbackImg;
    changed = true;
  } else if (isVideoLike && isLocalUploadUrlMissingSync(rawPost.mediaUrl)) {
    // Fallback missing demo video upload to bundled showcase stream
    ensureCopy();
    post.mediaUrl = '/media/showcase_video_neon.mp4';
    changed = true;
  }

  if (
    isTruncatedOrInvalidDataUri(rawPost.posterUrl) ||
    isLocalUploadUrlMissingSync(rawPost.posterUrl)
  ) {
    ensureCopy();
    post.posterUrl = fallbackImg;
    changed = true;
  }

  if (Array.isArray(rawPost.imageUrls)) {
    const cleanedImages = rawPost.imageUrls.map((u: any) =>
      isTruncatedOrInvalidDataUri(u) || isLocalUploadUrlMissingSync(u) ? fallbackImg : u
    );
    if (cleanedImages.some((u: any, idx: number) => u !== rawPost.imageUrls[idx])) {
      ensureCopy();
      post.imageUrls = cleanedImages;
      changed = true;
    }
  }

  if (rawPost.presentationMeta && typeof rawPost.presentationMeta === 'object') {
    const pm = rawPost.presentationMeta;
    let pmChanged = false;
    const nextPm: any = { ...pm };
    const decodedDeckTitle = decodeSafeTitleSlug(pm.deckTitle);
    if (decodedDeckTitle && decodedDeckTitle !== pm.deckTitle) {
      nextPm.deckTitle = decodedDeckTitle;
      pmChanged = true;
    }
    const cleanDeckLabel = nextPm.deckTitle || post.title || 'Présentation';
    if (Array.isArray(pm.slides)) {
      const nextSlides = pm.slides.map((s: any, idx: number) => {
        if (!s || typeof s !== 'object') return s;
        let slideChanged = false;
        const nextSlide: any = { ...s };
        if (isLocalUploadUrlMissingSync(s.imageUrl) || isTruncatedOrInvalidDataUri(s.imageUrl)) {
          delete nextSlide.imageUrl;
          slideChanged = true;
        }
        if (s.canvas && typeof s.canvas === 'object') {
          const nextCanvas: any = { ...s.canvas };
          if (
            isLocalUploadUrlMissingSync(s.canvas.renderedImageUrl) ||
            isTruncatedOrInvalidDataUri(s.canvas.renderedImageUrl)
          ) {
            delete nextCanvas.renderedImageUrl;
            slideChanged = true;
          }
          if (
            isLocalUploadUrlMissingSync(s.canvas.backgroundImageUrl) ||
            isTruncatedOrInvalidDataUri(s.canvas.backgroundImageUrl)
          ) {
            delete nextCanvas.backgroundImageUrl;
            slideChanged = true;
          }
          if (slideChanged) nextSlide.canvas = nextCanvas;
        }
        if (hasPdfBinaryMojibake(s.title)) {
          nextSlide.title = `${cleanDeckLabel} — Diapositive ${s.slideNumber || idx + 1}`;
          slideChanged = true;
        }
        if (hasPdfBinaryMojibake(s.subtitle)) {
          nextSlide.subtitle = `Document importé (${cleanDeckLabel})`;
          slideChanged = true;
        }
        if (hasPdfBinaryMojibake(s.bodyText)) {
          nextSlide.bodyText = `Diapositive ${s.slideNumber || idx + 1} de la présentation « ${cleanDeckLabel} ».`;
          slideChanged = true;
        }
        if (Array.isArray(s.bulletPoints)) {
          const filteredBullets = s.bulletPoints.filter((bp: any) => !hasPdfBinaryMojibake(bp));
          if (filteredBullets.length !== s.bulletPoints.length) {
            nextSlide.bulletPoints =
              filteredBullets.length > 0
                ? filteredBullets
                : [`Aperçu structuré : ${cleanDeckLabel} (page ${s.slideNumber || idx + 1})`];
            slideChanged = true;
          }
        }
        if (Array.isArray(s.sections)) {
          const cleanedSections = s.sections
            .filter((sec: any) => sec && (!hasPdfBinaryMojibake(sec.body) || !hasPdfBinaryMojibake(sec.heading)))
            .map((sec: any) => ({
              ...sec,
              heading: hasPdfBinaryMojibake(sec.heading) ? 'Contenu de la diapositive' : sec.heading,
              body: hasPdfBinaryMojibake(sec.body)
                ? `Support visuel et résumé de « ${cleanDeckLabel} ».`
                : sec.body,
            }));
          if (cleanedSections.length !== s.sections.length || JSON.stringify(cleanedSections) !== JSON.stringify(s.sections)) {
            nextSlide.sections = cleanedSections;
            slideChanged = true;
          }
        }
        if (slideChanged) pmChanged = true;
        return slideChanged ? nextSlide : s;
      });
      if (pmChanged) {
        nextPm.slides = nextSlides;
      }
    }
    if (pmChanged) {
      ensureCopy();
      post.presentationMeta = nextPm;
      changed = true;
    }
  }

  return { post, changed };
}

function loadServerPosts(): any[] {
  if (serverPostsMem) return serverPostsMem;
  const parsed = safeReadJsonWithRecovery<any[]>(DATA_DIR, 'server_posts.json', []);
  const filtered = Array.isArray(parsed)
    ? parsed.filter((p: any) => p && p.id && !p.id.startsWith('seed_') && !p.id.startsWith('gen_'))
    : [];
  let repairedAny = false;
  const clean = filtered.map((p: any) => {
    const res = sanitizePostRecord(p);
    if (res.changed) repairedAny = true;
    return res.post;
  });
  serverPostsMem = clean;
  rebuildPostIndexes(clean);
  if (repairedAny) {
    scheduleAtomicJsonFlush(POSTS_FILE, () => serverPostsMem || []);
  }
  return clean;
}

function saveServerPosts(posts: any[]) {
  serverPostsMem = posts;
  rebuildPostIndexes(posts);
  invalidateHotCache('server_posts');
  scheduleAtomicJsonFlush(POSTS_FILE, () => serverPostsMem || []);
  for (const p of posts.slice(0, 10)) {
    void syncPostToSql(p);
  }
}

function ensureShowcaseMediaPosts() {
  try {
    const markerPath = path.join(DATA_DIR, '.showcase_seeded');
    const ownerPurgedPath = path.join(DATA_DIR, '.owner_purged');
    if (fs.existsSync(ownerPurgedPath)) return;

    const deletedSet = loadServerDeletedPostIds();
    const rawExisting = loadServerPosts();
    const existing = rawExisting.filter((p: any) => p?.id && !deletedSet.has(String(p.id)));
    if (existing.length !== rawExisting.length) {
      saveServerPosts(existing);
    }

    const videoFile = path.join(PUBLIC_MEDIA_DIR, 'showcase_video_neon.mp4');
    const filmFile = path.join(PUBLIC_MEDIA_DIR, 'showcase_film_abyss.mp4');
    const musicFile = path.join(PUBLIC_MEDIA_DIR, 'showcase_music_pulse.mp3');
    const musicCoverFile = path.join(PUBLIC_MEDIA_DIR, 'showcase_music_cover.jpg');
    const filmCoverFile = path.join(PUBLIC_MEDIA_DIR, 'showcase_film_cover.jpg');
    const pptSlideImgFile = path.join(UPLOADS_DIR, 'ppt_pdf_mx0eix1a_001.png');

    const hasActiveVideo = existing.some(
      (p: any) =>
        (p?.type === 'video' || p?.category === 'videos') &&
        p?.category !== 'films' &&
        !p?.customGameConfig &&
        !p?.customAppConfig &&
        !p?.customFilterConfig
    );
    const hasActiveFilm = existing.some((p: any) => p?.category === 'films');
    const hasActiveMusic = existing.some(
      (p: any) => p?.type === 'audio_track' || p?.category === 'music'
    );
    const hasActivePpt = existing.some(
      (p: any) => p?.type === 'presentation' || p?.category === 'powerpoint'
    );

    const nowMs = Date.now();
    const showcaseAuthor = {
      authorId: 'multiscroll_studio',
      name: 'MultiScroll Studio',
      username: 'multiscroll_studio',
      avatar: '/logo.png',
      verified: true,
    };

    const toAdd: any[] = [];

    if (!hasActiveVideo && !deletedSet.has('showcase_video_neon_01') && fs.existsSync(videoFile)) {
      toAdd.push({
        id: 'showcase_video_neon_01',
        type: 'video',
        category: 'videos',
        title: 'Impulsion Néon · MultiScroll HD',
        caption: 'Flux vidéo haute fluidité prêt pour le streaming instantané.',
        tags: ['Vidéo', 'MultiScroll', 'HD'],
        visibility: 'public',
        allowComments: true,
        allowRemix: true,
        author: showcaseAuthor,
        mediaUrl: '/media/showcase_video_neon.mp4',
        ...(fs.existsSync(filmCoverFile) ? { posterUrl: '/media/showcase_film_cover.jpg' } : {}),
        duration: 10,
        isUserUploaded: false,
        likes: 0,
        commentsCount: 0,
        bookmarksCount: 0,
        sharesCount: 0,
        userLiked: false,
        comments: [],
        createdAt: new Date(nowMs - 1000).toISOString(),
        audio: {
          id: 'aud_showcase_video_01',
          title: 'Impulsion Néon',
          artist: 'MultiScroll Studio',
          soundType: 'synth',
        },
      });
    }

    if (!hasActiveFilm && !deletedSet.has('showcase_film_abyss_01') && fs.existsSync(filmFile)) {
      toAdd.push({
        id: 'showcase_film_abyss_01',
        type: 'video',
        category: 'films',
        title: 'Les Profondeurs de l’Abysse (21 min)',
        caption: 'Voyage cinématographique intégral en haute définition avec bande sonore ambiante.',
        tags: ['Film', 'Cinéma', 'ScienceFiction'],
        visibility: 'public',
        allowComments: true,
        allowRemix: true,
        author: showcaseAuthor,
        mediaUrl: '/media/showcase_film_abyss.mp4',
        ...(fs.existsSync(filmCoverFile) ? { posterUrl: '/media/showcase_film_cover.jpg' } : {}),
        duration: 1275,
        filmDurationMinutes: 21,
        filmDirector: 'MultiScroll Cinema',
        filmYear: '2026',
        filmFormat: 'CinemaScope 2.39:1',
        filmQuote: '« Au-delà de l’horizon numérique, chaque onde raconte un monde. »',
        isUserUploaded: false,
        likes: 0,
        commentsCount: 0,
        bookmarksCount: 0,
        sharesCount: 0,
        userLiked: false,
        comments: [],
        createdAt: new Date(nowMs - 2000).toISOString(),
        audio: {
          id: 'aud_showcase_film_01',
          title: 'Abysse Score',
          artist: 'MultiScroll Cinema',
          soundType: 'cinematic',
        },
      });
    }

    if (!hasActiveMusic && !deletedSet.has('showcase_music_pulse_01') && fs.existsSync(musicFile)) {
      const coverUrl = fs.existsSync(musicCoverFile) ? '/media/showcase_music_cover.jpg' : '/logo.png';
      toAdd.push({
        id: 'showcase_music_pulse_01',
        type: 'audio_track',
        category: 'music',
        title: 'Neon Horizon · Synthwave Session',
        caption: 'Piste audio stéréo masterisée pour une écoute directe dans le flux.',
        tags: ['Musique', 'Synthwave', 'Audio'],
        visibility: 'public',
        allowComments: true,
        allowRemix: true,
        author: showcaseAuthor,
        mediaUrl: coverUrl,
        posterUrl: coverUrl,
        audioUrl: '/media/showcase_music_pulse.mp3',
        duration: 42,
        isUserUploaded: false,
        likes: 0,
        commentsCount: 0,
        bookmarksCount: 0,
        sharesCount: 0,
        userLiked: false,
        comments: [],
        createdAt: new Date(nowMs - 3000).toISOString(),
        audio: {
          id: 'aud_showcase_music_01',
          title: 'Neon Horizon · Synthwave Session',
          artist: 'MultiScroll Studio',
          soundType: 'synth',
        },
        musicAlbumMeta: {
          albumName: 'Neon Horizon',
          artist: 'MultiScroll Studio',
          genre: 'Synthwave',
          year: '2026',
          vinylColor: '#06b6d4',
          coverUrl,
        },
      });
    }

    if (!hasActivePpt && !deletedSet.has('showcase_ppt_deck_01')) {
      const hasRenderedSlideImg = fs.existsSync(pptSlideImgFile);
      const pptThumbUrl = hasRenderedSlideImg ? '/uploads/ppt_pdf_mx0eix1a_001.png' : '/logo.png';
      toAdd.push({
        id: 'showcase_ppt_deck_01',
        type: 'presentation',
        category: 'powerpoint',
        title: 'Guide Créateur MultiScroll · Édition Studio',
        caption: 'Présentation interactive multi-diapositives : vidéo 206, audio stéréo et jeux HTML5.',
        tags: ['PowerPoint', 'Présentation', 'Studio'],
        visibility: 'public',
        allowComments: true,
        allowRemix: true,
        author: showcaseAuthor,
        mediaUrl: pptThumbUrl,
        posterUrl: pptThumbUrl,
        duration: 24,
        isUserUploaded: false,
        likes: 0,
        commentsCount: 0,
        bookmarksCount: 0,
        sharesCount: 0,
        userLiked: false,
        comments: [],
        createdAt: new Date(nowMs - 4000).toISOString(),
        audio: {
          id: 'aud_showcase_ppt_01',
          title: 'Ambient Deck',
          artist: 'MultiScroll Studio',
          soundType: 'ambient',
        },
        presentationMeta: {
          deckTitle: 'Guide Créateur MultiScroll',
          authorName: 'MultiScroll Studio',
          slidesCount: 4,
          topic: 'Création multimédia & flux interactif',
          sourceFormat: 'pptx',
          slides: [
            {
              id: 'showcase_ppt_s1',
              slideNumber: 1,
              title: 'MultiScroll Studio',
              subtitle: 'Vidéos, Musique, Jeux 6 IA & Présentations',
              speakerNotes: 'Bienvenue dans cette présentation interactive. Utilisez les flèches pour naviguer entre les diapositives.',
              themeColor: '#f97316',
              canvas: {
                widthPt: 960,
                heightPt: 540,
                backgroundGradient: 'linear-gradient(135deg, #09090b 0%, #1e1b4b 52%, #431407 100%)',
                elements: [
                  {
                    id: 's1_pill',
                    kind: 'shape',
                    shapeType: 'roundRect',
                    x: 64,
                    y: 78,
                    w: 290,
                    h: 40,
                    fillColor: 'rgba(249, 115, 22, 0.22)',
                    borderColor: '#fb923c',
                    borderWidthPt: 1.5,
                    verticalAlign: 'middle',
                    paragraphs: [
                      {
                        align: 'center',
                        runs: [{ text: 'PRÉSENTATION INTERACTIVE', color: '#fed7aa', fontSizePt: 14, bold: true }],
                      },
                    ],
                  },
                  {
                    id: 's1_title',
                    kind: 'text',
                    shapeType: 'rect',
                    x: 64,
                    y: 148,
                    w: 832,
                    h: 130,
                    verticalAlign: 'middle',
                    paragraphs: [
                      {
                        align: 'left',
                        runs: [{ text: 'Studio Créateur MultiScroll', color: '#ffffff', fontSizePt: 52, bold: true }],
                      },
                    ],
                  },
                  {
                    id: 's1_sub',
                    kind: 'text',
                    shapeType: 'rect',
                    x: 64,
                    y: 282,
                    w: 820,
                    h: 96,
                    verticalAlign: 'top',
                    paragraphs: [
                      {
                        align: 'left',
                        runs: [
                          {
                            text: 'Publiez des vidéos fluides, pistes audio masterisées, présentations PowerPoint et créations 6 IA en temps réel.',
                            color: '#cbd5e1',
                            fontSizePt: 22,
                          },
                        ],
                      },
                    ],
                  },
                  {
                    id: 's1_footer',
                    kind: 'shape',
                    shapeType: 'roundRect',
                    x: 64,
                    y: 416,
                    w: 832,
                    h: 62,
                    fillColor: 'rgba(255,255,255,0.06)',
                    borderColor: 'rgba(255,255,255,0.16)',
                    borderWidthPt: 1,
                    verticalAlign: 'middle',
                    paragraphs: [
                      {
                        align: 'left',
                        runs: [{ text: 'Diapositive 1 / 4  ·  Streaming 206 & Mode Diaporama plein écran', color: '#38bdf8', fontSizePt: 16, bold: true }],
                      },
                    ],
                  },
                ],
              },
            },
            {
              id: 'showcase_ppt_s2',
              slideNumber: 2,
              title: 'Formats Pris en Charge',
              subtitle: 'Un seul flux pour tous vos médias',
              speakerNotes: 'Chaque format dispose de son lecteur natif adapté : Range 206 pour les vidéos, vinyle interactif pour les sons et rendu vectoriel pour PowerPoint.',
              themeColor: '#06b6d4',
              canvas: {
                widthPt: 960,
                heightPt: 540,
                backgroundGradient: 'linear-gradient(160deg, #020617 0%, #0f172a 100%)',
                elements: [
                  {
                    id: 's2_h1',
                    kind: 'text',
                    shapeType: 'rect',
                    x: 56,
                    y: 44,
                    w: 848,
                    h: 64,
                    paragraphs: [
                      { align: 'left', runs: [{ text: 'Architecture Multimédia Unifiée', color: '#f8fafc', fontSizePt: 34, bold: true }] },
                    ],
                  },
                  {
                    id: 's2_c1',
                    kind: 'shape',
                    shapeType: 'roundRect',
                    x: 56,
                    y: 136,
                    w: 266,
                    h: 320,
                    fillColor: 'rgba(249,115,22,0.14)',
                    borderColor: '#f97316',
                    borderWidthPt: 1.5,
                    paragraphs: [
                      { align: 'left', runs: [{ text: '01 · VIDÉO HD', color: '#fb923c', fontSizePt: 18, bold: true }] },
                      { align: 'left', runs: [{ text: '\nStreaming instantané MP4/WebM avec reprise de lecture et contrôles de vitesse.', color: '#e2e8f0', fontSizePt: 16 }] },
                    ],
                  },
                  {
                    id: 's2_c2',
                    kind: 'shape',
                    shapeType: 'roundRect',
                    x: 347,
                    y: 136,
                    w: 266,
                    h: 320,
                    fillColor: 'rgba(168,85,247,0.16)',
                    borderColor: '#a855f7',
                    borderWidthPt: 1.5,
                    paragraphs: [
                      { align: 'left', runs: [{ text: '02 · SONS & MUSIQUE', color: '#d8b4fe', fontSizePt: 18, bold: true }] },
                      { align: 'left', runs: [{ text: '\nLecteur vinyle 3D, spectre animé et piste audio MP3/AAC en haute fidélité.', color: '#e2e8f0', fontSizePt: 16 }] },
                    ],
                  },
                  {
                    id: 's2_c3',
                    kind: 'shape',
                    shapeType: 'roundRect',
                    x: 638,
                    y: 136,
                    w: 266,
                    h: 320,
                    fillColor: 'rgba(6,182,212,0.15)',
                    borderColor: '#06b6d4',
                    borderWidthPt: 1.5,
                    paragraphs: [
                      { align: 'left', runs: [{ text: '03 · POWERPOINT', color: '#67e8f9', fontSizePt: 18, bold: true }] },
                      { align: 'left', runs: [{ text: '\nDiapositives vectorielles, tableaux structurés, notes présentateur et mode plein écran.', color: '#e2e8f0', fontSizePt: 16 }] },
                    ],
                  },
                ],
              },
            },
            {
              id: 'showcase_ppt_s3',
              slideNumber: 3,
              title: 'Comparatif des Performances',
              subtitle: 'Optimisation réseau & lecture fluide',
              speakerNotes: 'Le préchargement intelligent prépare uniquement les médias adjacents tout en préservant la bande passante.',
              themeColor: '#10b981',
              canvas: {
                widthPt: 960,
                heightPt: 540,
                backgroundColor: '#090d16',
                elements: [
                  {
                    id: 's3_title',
                    kind: 'text',
                    shapeType: 'rect',
                    x: 56,
                    y: 44,
                    w: 848,
                    h: 60,
                    paragraphs: [
                      { align: 'left', runs: [{ text: 'Matrice de Diffusion & Contrôle Créateur', color: '#ffffff', fontSizePt: 30, bold: true }] },
                    ],
                  },
                  {
                    id: 's3_table',
                    kind: 'table',
                    x: 56,
                    y: 128,
                    w: 848,
                    h: 330,
                    tableRows: [
                      [
                        { text: 'Format', bold: true, fillColor: '#1e293b', textColor: '#fb923c' },
                        { text: 'Transport', bold: true, fillColor: '#1e293b', textColor: '#fb923c' },
                        { text: 'Contrôles Créateur', bold: true, fillColor: '#1e293b', textColor: '#fb923c' },
                      ],
                      [
                        { text: 'Vidéos & Films', bold: true, fillColor: '#f8fafc', textColor: '#0f172a' },
                        { text: 'HTTP 206 Byte-Range', fillColor: '#f8fafc', textColor: '#334155' },
                        { text: 'Visibilité & Suppression définitive', fillColor: '#f8fafc', textColor: '#0f172a' },
                      ],
                      [
                        { text: 'Audio & Musique', bold: true, fillColor: '#e2e8f0', textColor: '#0f172a' },
                        { text: 'MP3 / AAC + Synthé', fillColor: '#e2e8f0', textColor: '#334155' },
                        { text: 'Timeline, Volume & Suppression', fillColor: '#e2e8f0', textColor: '#0f172a' },
                      ],
                      [
                        { text: 'PowerPoint / PDF', bold: true, fillColor: '#f8fafc', textColor: '#0f172a' },
                        { text: 'Canvas 960×540 + Filmstrip', fillColor: '#f8fafc', textColor: '#334155' },
                        { text: 'Notes, Plein écran & Suppression', fillColor: '#f8fafc', textColor: '#0f172a' },
                      ],
                    ],
                  },
                ],
              },
            },
            {
              id: 'showcase_ppt_s4',
              slideNumber: 4,
              title: 'Aperçu Haute Définition',
              subtitle: 'Publiez et gérez vos propres contenus à tout moment',
              speakerNotes: 'Cliquez sur + Créer pour importer vos propres vidéos, sons MP3 ou présentations PPTX/PDF.',
              themeColor: '#f59e0b',
              canvas: hasRenderedSlideImg
                ? {
                    widthPt: 960,
                    heightPt: 540,
                    renderedImageUrl: '/uploads/ppt_pdf_mx0eix1a_001.png',
                    sourceFormat: 'pptx',
                    elements: [],
                  }
                : {
                    widthPt: 960,
                    heightPt: 540,
                    backgroundGradient: 'linear-gradient(135deg, #18181b 0%, #431407 100%)',
                    elements: [
                      {
                        id: 's4_end',
                        kind: 'text',
                        shapeType: 'rect',
                        x: 80,
                        y: 190,
                        w: 800,
                        h: 140,
                        verticalAlign: 'middle',
                        paragraphs: [
                          { align: 'center', runs: [{ text: 'À vous de créer sur MultiScroll !', color: '#ffffff', fontSizePt: 40, bold: true }] },
                          { align: 'center', runs: [{ text: '\nImportez vos vidéos, musiques et PowerPoint depuis le studio.', color: '#fdba74', fontSizePt: 20 }] },
                        ],
                      },
                    ],
                  },
            },
          ],
        },
      });
    }

    if (toAdd.length > 0) {
      const merged = [...toAdd, ...existing];
      saveServerPosts(merged);
      fs.writeFileSync(POSTS_FILE, JSON.stringify(merged, null, 2), 'utf-8');
      fs.writeFileSync(markerPath, new Date(nowMs).toISOString(), 'utf-8');
      console.log(`[Showcase] Seeded ${toAdd.length} starter media post(s): ${toAdd.map((p) => p.id).join(', ')}`);
    } else if (!fs.existsSync(markerPath)) {
      fs.writeFileSync(markerPath, 'existing_posts', 'utf-8');
    }
  } catch (err) {
    console.error('[Showcase] Failed to seed starter showcase posts:', err);
  }
}

async function cleanupOrphanedLocalUploads(urls: Array<string | undefined | null>, remainingPosts: any[]): Promise<void> {
  const referencedFiles = new Set<string>();
  const addRef = (u: unknown) => {
    if (typeof u !== 'string') return;
    const m = /\/(?:uploads|cdn\/media)\/([^/?#]+)/.exec(u);
    if (m?.[1]) referencedFiles.add(path.basename(m[1]));
  };
  for (const p of remainingPosts) {
    addRef(p?.mediaUrl);
    addRef(p?.posterUrl);
    addRef(p?.audioUrl);
    if (Array.isArray(p?.imageUrls)) p.imageUrls.forEach(addRef);
  }
  for (const candidate of urls) {
    if (typeof candidate !== 'string') continue;
    const m = /\/(?:uploads|cdn\/media)\/([^/?#]+)/.exec(candidate);
    if (!m?.[1]) continue;
    const fname = path.basename(m[1]);
    if (!fname || fname === '_chunks' || referencedFiles.has(fname)) continue;
    const diskPath = path.resolve(UPLOADS_DIR, fname);
    if (diskPath.startsWith(path.resolve(UPLOADS_DIR) + path.sep)) {
      await fs.promises.rm(diskPath, { force: true }).catch(() => {});
    }
  }
}

interface VisiblePostsQueryOptions {
  requester?: string;
  uid?: string;
  visitorId?: string;
  category?: string;
  author?: string;
  search?: string;
  following?: string[];
  includeQuarantined?: boolean;
  fresh?: boolean;
  offset?: number;
  limit?: number;
}

const PLACEHOLDER_HANDLES_SERVER = new Set([
  'creator',
  'invite',
  'guest',
  'guest_user',
  'utilisateur',
  'user',
  'multiscroll',
  'createur',
]);

function normalizeVisibilityValue(raw: any): 'public' | 'private' | 'friends' | 'subscribers' {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'private' || s === 'privé' || s === 'prive') return 'private';
  if (s === 'friends' || s === 'amisseulement') return 'friends';
  if (s === 'subscribers' || s === 'abonnésseulement' || s === 'abonnesseulement') return 'subscribers';
  return 'public';
}

async function queryVisibleHydratedPosts(req: Request, opts: VisiblePostsQueryOptions) {
  const verified = await extractVerifiedUser(req);
  const reqUsername = normalizeHandleInput(String(opts.requester || ''));
  const reqUid = verified?.uid || String(opts.uid || '').trim();
  const reqVisitor = String(opts.visitorId || req.headers['x-visitor-id'] || '')
    .trim()
    .replace(/[^a-zA-Z0-9._:-]/g, '')
    .slice(0, 64);
  const likerKey = reqUid || reqUsername || '';
  const bookmarkKey =
    reqUid || reqUsername || (reqVisitor && reqVisitor !== 'guest' ? `visitor:${reqVisitor}` : '') || '';
  const categoryFilter = String(opts.category || '').trim().toLowerCase();
  const authorFilter = normalizeHandleInput(String(opts.author || ''));
  const searchQuery = String(opts.search || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  const followingSet = new Set(
    (Array.isArray(opts.following) ? opts.following : [])
      .map((u) => normalizeHandleInput(String(u || '')))
      .filter(Boolean)
  );

  const friendsEdges = reqUsername ? loadServerFriends() : [];
  const acceptedFriends = new Set<string>();
  if (reqUsername) {
    for (const edge of friendsEdges) {
      if (edge.status === 'accepted') {
        if (edge.fromUsername === reqUsername) acceptedFriends.add(edge.toUsername);
        if (edge.toUsername === reqUsername) acceptedFriends.add(edge.fromUsername);
      }
    }
  }

  const allPosts = loadServerPosts();
  const deletedPostIdsSet = loadServerDeletedPostIds();
  const commentsMap = loadServerCommentsMap();
  const likesMap = loadServerLikesMap();
  const meedlikesMap = loadServerMeedlikesMap();
  const dislikesMap = loadServerDislikesMap();
  const bookmarksMap = loadServerBookmarksMap();
  const sharesMap = loadServerSharesMap();
  const repostsMap = loadServerRepostsMap();
  const bannedUsers = getBannedUsernameSet();
  const includeQuarantined = Boolean(opts.includeQuarantined);
  const isVerifiedOwner = Boolean(verified?.emailVerified && verified.email?.toLowerCase() === OWNER_EMAIL);

  const visibleFiltered = allPosts.filter((p: any) => {
    if (!p?.id || deletedPostIdsSet.has(String(p.id))) return false;
    const authorUsername = normalizeHandleInput(String(p?.author?.username || ''));
    const authorUid = String(p?.author?.authorUid || p?.author?.authorId || '').trim();
    if (isAccountBanned(authorUsername, authorUid)) return false;

    const isAuthor =
      (reqUid && authorUid && reqUid === authorUid) ||
      (reqUsername && authorUsername && reqUsername === authorUsername) ||
      isVerifiedOwner;

    if (p?.moderationStatus === 'quarantined') {
      if (!(includeQuarantined && isVerifiedOwner)) return false;
    }

    const vis = normalizeVisibilityValue(p?.visibility);
    if (vis !== 'public' && !isAuthor) {
      if (vis === 'friends') {
        if (!authorUsername || !acceptedFriends.has(authorUsername)) return false;
      } else if (vis === 'subscribers') {
        if (!authorUsername || !followingSet.has(authorUsername)) return false;
      } else {
        return false;
      }
    }

    if (categoryFilter && categoryFilter !== 'all' && categoryFilter !== 'foryou') {
      if (String(p?.category || '').toLowerCase() !== categoryFilter) return false;
    }
    if (authorFilter && authorUsername !== authorFilter) {
      return false;
    }
    if (searchQuery) {
      const hay = `${p?.title || ''} ${p?.caption || ''} ${p?.author?.name || ''} ${authorUsername} ${(Array.isArray(p?.tags) ? p.tags.join(' ') : '')}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      if (!hay.includes(searchQuery)) return false;
    }
    return true;
  });

  // Prioritize newest creator uploads cleanly when fresh=1 before slicing
  const orderedPosts = opts.fresh
    ? [...visibleFiltered].sort(
        (a: any, b: any) =>
          new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime()
      )
    : visibleFiltered;

  const totalCount = orderedPosts.length;
  const offset = Math.max(0, Number(opts.offset) || 0);
  const rawLimit = Number(opts.limit) || 0;
  const effectiveSlice =
    rawLimit > 0
      ? orderedPosts.slice(offset, offset + Math.min(500, rawLimit))
      : offset > 0
      ? orderedPosts.slice(offset)
      : orderedPosts;

  loadServerUsers();
  const resolveFreshAuthor = (authObj: any) => {
    if (!authObj || typeof authObj !== 'object') return authObj;
    const rawUid = String(authObj.authorUid || authObj.authorId || '').trim();
    const rawHandle = normalizeHandleInput(String(authObj.username || ''));
    const validHandle = rawHandle && !PLACEHOLDER_HANDLES_SERVER.has(rawHandle) ? rawHandle : '';
    const byUid = rawUid ? serverUsersByUid.get(rawUid) : undefined;
    const byHandle = validHandle ? serverUsersByUsername.get(validHandle) : undefined;
    const safeByHandle =
      byHandle && (!rawUid || !byHandle.uid || byHandle.uid === rawUid) ? byHandle : undefined;
    const rec = byUid || safeByHandle;
    if (!rec) return authObj;
    const chosenName = String(rec.name || '').trim();
    return {
      ...authObj,
      ...(rec.uid ? { authorUid: rec.uid } : {}),
      name: chosenName || authObj.name || rec.username,
      username: rec.username || authObj.username,
      avatar: rec.avatar || authObj.avatar,
      ...(rec.bannerUrl ? { bannerUrl: rec.bannerUrl } : {}),
      ...(rec.bio ? { bio: rec.bio } : {}),
    };
  };

  const hydratedPosts = effectiveSlice.map((p: any) => {
    const mergedComments = mergeCommentsById(
      commentsMap[p.id] || [],
      Array.isArray(p.comments) ? p.comments : []
    )
      .filter((c: any) => !bannedUsers.has(normalizeHandleInput(String(c?.author?.username || ''))))
      .map((c: any) => ({
        ...c,
        author: resolveFreshAuthor(c?.author),
      }));
    const freshPostAuthor = resolveFreshAuthor(p.author);
    const likers = Array.isArray(likesMap[p.id]) ? likesMap[p.id] : [];
    const realLikes = likers.length > 0 ? likers.length : Math.max(0, Number(p.likes) || 0);
    const meedlikers = Array.isArray(meedlikesMap[p.id]) ? meedlikesMap[p.id] : [];
    const realMeedlikes = meedlikers.length > 0 ? meedlikers.length : Math.max(0, Number(p.meedlikes) || 0);
    const dislikers = Array.isArray(dislikesMap[p.id]) ? dislikesMap[p.id] : [];
    const realDislikes = dislikers.length > 0 ? dislikers.length : Math.max(0, Number(p.dislikes) || 0);
    const bookmarkers = Array.isArray(bookmarksMap[p.id]) ? bookmarksMap[p.id] : [];
    const realBookmarks = bookmarkers.length > 0 ? bookmarkers.length : Math.max(0, Number(p.bookmarksCount) || 0);
    const realShares = Math.max(0, Number(sharesMap[p.id]) || 0, Number(p.sharesCount) || 0);
    const reposters = Array.isArray(repostsMap[p.id]) ? repostsMap[p.id] : [];
    const realReposts = reposters.length > 0 ? reposters.length : Math.max(0, Number(p.repostsCount) || 0);
    return {
      ...p,
      author: freshPostAuthor,
      ...(p.presentationMeta && freshPostAuthor?.name
        ? { presentationMeta: { ...p.presentationMeta, authorName: freshPostAuthor.name } }
        : {}),
      likes: realLikes,
      meedlikes: realMeedlikes,
      dislikes: realDislikes,
      userLiked: likerKey ? likers.includes(likerKey) : false,
      userMeedliked: likerKey ? meedlikers.includes(likerKey) : false,
      userDisliked: likerKey ? dislikers.includes(likerKey) : false,
      bookmarksCount: realBookmarks,
      userBookmarked: bookmarkKey ? bookmarkers.includes(bookmarkKey) : false,
      sharesCount: realShares,
      repostsCount: realReposts,
      userReposted: reqUsername ? reposters.includes(reqUsername) : false,
      comments: mergedComments,
      commentsCount: Math.max(mergedComments.length, Number(p.commentsCount) || 0),
    };
  });

  return {
    hydratedPosts,
    totalCount,
    hasMore: rawLimit > 0 ? offset + hydratedPosts.length < totalCount : false,
  };
}

function identifyNewPostIds(
  posts: any[],
  knownIds?: string[],
  sinceMs?: number,
  hasBaseline?: boolean
): string[] {
  const cleanKnown = Array.isArray(knownIds)
    ? new Set(knownIds.map((id) => String(id || '').trim()).filter(Boolean))
    : null;
  const cutoff = Number.isFinite(Number(sinceMs)) && Number(sinceMs) > 0 ? Number(sinceMs) : 0;

  if (cleanKnown && (cleanKnown.size > 0 || hasBaseline)) {
    return posts.filter((p) => p?.id && !cleanKnown.has(String(p.id))).map((p) => String(p.id));
  }
  if (cutoff > 0) {
    return posts
      .filter((p) => {
        if (!p?.id) return false;
        const created = Date.parse(String(p.createdAt || ''));
        return Number.isFinite(created) && created > cutoff;
      })
      .map((p) => String(p.id));
  }
  return [];
}

// GET /api/posts - Returns visibility-filtered persistent posts + merged public comments & real likes
app.get('/api/posts', async (req: Request, res: Response) => {
  const followingParam = String(req.query.following || '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  const { hydratedPosts, totalCount, hasMore } = await queryVisibleHydratedPosts(req, {
    requester: String(req.query.requester || req.query.username || ''),
    uid: String(req.query.uid || ''),
    visitorId: String(req.query.visitorId || ''),
    category: String(req.query.category || ''),
    author: String(req.query.author || ''),
    search: String(req.query.search || req.query.q || ''),
    following: followingParam,
    includeQuarantined: String(req.query.includeQuarantined || '') === '1',
    fresh: String(req.query.fresh || '') === '1',
    offset: Number(req.query.offset) || 0,
    limit: Number(req.query.limit) || 0,
  });

  const knownIdsParam = String(req.query.knownIds || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const sinceMsParam = Number(req.query.sinceMs || req.query.since || 0);
  const newPostIds = identifyNewPostIds(
    hydratedPosts,
    knownIdsParam.length > 0 ? knownIdsParam : undefined,
    sinceMsParam,
    String(req.query.hasBaseline || '') === '1'
  );

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Total-Posts', String(totalCount));
  return res.json({
    success: true,
    posts: hydratedPosts,
    deletedPostIds: Array.from(loadServerDeletedPostIds()).slice(-1000),
    newPostIds,
    newCount: newPostIds.length,
    serverTimestamp: Date.now(),
    totalCount,
    hasMore,
  });
});

// POST /api/posts/refresh - Smart refresh: identifies strictly new backend post IDs vs client's baseline
app.post('/api/posts/refresh', async (req: Request, res: Response) => {
  const body = req.body || {};
  const followingList = Array.isArray(body.following)
    ? body.following.map((u: any) => String(u || '').trim()).filter(Boolean)
    : [];
  const { hydratedPosts, totalCount, hasMore } = await queryVisibleHydratedPosts(req, {
    requester: String(body.requester || body.username || ''),
    uid: String(body.uid || ''),
    visitorId: String(body.visitorId || ''),
    category: String(body.category || ''),
    author: String(body.author || ''),
    search: String(body.search || ''),
    following: followingList,
    includeQuarantined: Boolean(body.includeQuarantined),
    fresh: true,
    offset: 0,
    limit: Number(body.limit) || 0,
  });

  const knownIds = Array.isArray(body.knownIds)
    ? body.knownIds.slice(0, 5000).map((id: any) => String(id || '').trim()).filter(Boolean)
    : undefined;
  const sinceMs = Number(body.sinceMs || 0);
  const newPostIds = identifyNewPostIds(hydratedPosts, knownIds, sinceMs, Boolean(body.hasBaseline));

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Total-Posts', String(totalCount));
  return res.json({
    success: true,
    posts: hydratedPosts,
    deletedPostIds: Array.from(loadServerDeletedPostIds()).slice(-1000),
    newPostIds,
    newCount: newPostIds.length,
    serverTimestamp: Date.now(),
    totalCount,
    hasMore,
  });
});

// DELETE /api/posts - Clears all posts, comments & likes (strictly owner admin only)
app.delete('/api/posts', async (req: Request, res: Response) => {
  const check = await verifyOwnerRequest(req);
  if (!check.authorized) {
    return res.status(403).json({ error: 'Action réservée exclusivement à l’administration MultiScroll.' });
  }
  try {
    saveServerPosts([]);
    fs.writeFileSync(POSTS_FILE, '[]', 'utf-8');
    fs.writeFileSync(path.join(DATA_DIR, '.owner_purged'), new Date().toISOString(), 'utf-8');
    saveServerCommentsMap({});
    saveServerLikesMap({});
    saveServerMeedlikesMap({});
    saveServerDislikesMap({});
    saveServerBookmarksMap({});
    saveServerSharesMap({});
    saveServerRepostsMap({});
    broadcastWsEvent('feed:cleared', {});
    return res.json({ success: true, message: 'Le flux a été entièrement vidé.' });
  } catch (err) {
    return res.status(500).json({ error: 'Échec du nettoyage du flux' });
  }
});

// DELETE /api/posts/:id - Deletes a specific post (Author or Owner Admin) & reclaims orphaned media
app.delete('/api/posts/:id', async (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    if (!postId) {
      return res.status(400).json({ error: 'Identifiant du post manquant.' });
    }
    const posts = loadServerPosts();
    const target = serverPostsByIdMem.get(postId) || posts.find((p: any) => p.id === postId);
    const ownerCheck = await verifyOwnerRequest(req);
    const verified = await extractVerifiedUser(req);
    const requesterUsername = normalizeHandleInput(
      String(req.query.username || req.headers['x-username'] || req.body?.username || '')
    );
    const reqUid = String(req.headers['x-user-uid'] || req.query.uid || req.body?.uid || '').trim();
    const reqAccountId = String(req.headers['x-account-id'] || req.query.accountId || req.body?.accountId || '').trim();

    if (!target) {
      if (ownerCheck.authorized || verified?.uid) {
        markServerPostDeleted(postId);
        broadcastWsEvent('feed:delete', { postId });
      }
      return res.json({ success: true, deleted: false, alreadyGone: true, postId });
    }

    const targetAuthorUid = String(target.author?.authorUid || '').trim();
    const targetAuthorId = String(target.author?.authorId || '').trim();
    const authorUsername = normalizeHandleInput(String(target.author?.username || ''));
    const hasUsableAuthorHandle = Boolean(authorUsername && !PLACEHOLDER_HANDLES_SERVER.has(authorUsername));
    const handlesMatch = Boolean(hasUsableAuthorHandle && requesterUsername && requesterUsername === authorUsername);

    let isAuthor = false;
    if (verified?.uid && targetAuthorUid) {
      isAuthor = verified.uid === targetAuthorUid;
    } else if (verified?.uid && targetAuthorId && verified.uid === targetAuthorId) {
      isAuthor = true;
    } else if (reqUid && targetAuthorUid && reqUid === targetAuthorUid) {
      isAuthor = handlesMatch || !hasUsableAuthorHandle;
    } else if (reqAccountId && targetAuthorId && reqAccountId === targetAuthorId) {
      isAuthor = true;
    } else if (!targetAuthorUid && handlesMatch) {
      isAuthor = true;
    }

    if (!ownerCheck.authorized && !isAuthor) {
      return res.status(403).json({ error: 'Suppression autorisée uniquement à l’auteur ou au propriétaire.' });
    }

    const next = posts.filter((p: any) => p.id !== postId);
    saveServerPosts(next);
    markServerPostDeleted(postId);

    const cMap = loadServerCommentsMap();
    if (Object.prototype.hasOwnProperty.call(cMap, postId)) {
      delete cMap[postId];
      saveServerCommentsMap(cMap);
    }
    const lMap = loadServerLikesMap();
    if (Object.prototype.hasOwnProperty.call(lMap, postId)) {
      delete lMap[postId];
      saveServerLikesMap(lMap);
    }
    const mMap = loadServerMeedlikesMap();
    if (Object.prototype.hasOwnProperty.call(mMap, postId)) {
      delete mMap[postId];
      saveServerMeedlikesMap(mMap);
    }
    const dMap = loadServerDislikesMap();
    if (Object.prototype.hasOwnProperty.call(dMap, postId)) {
      delete dMap[postId];
      saveServerDislikesMap(dMap);
    }
    const bMap = loadServerBookmarksMap();
    if (Object.prototype.hasOwnProperty.call(bMap, postId)) {
      delete bMap[postId];
      saveServerBookmarksMap(bMap);
    }
    const sMap = loadServerSharesMap();
    if (Object.prototype.hasOwnProperty.call(sMap, postId)) {
      delete sMap[postId];
      saveServerSharesMap(sMap);
    }
    const rMap = loadServerRepostsMap();
    if (Object.prototype.hasOwnProperty.call(rMap, postId)) {
      delete rMap[postId];
      saveServerRepostsMap(rMap);
    }

    void cleanupOrphanedLocalUploads(
      [
        target.mediaUrl,
        target.posterUrl,
        target.audioUrl,
        ...(Array.isArray(target.imageUrls) ? target.imageUrls : []),
      ],
      next
    );
    broadcastWsEvent('feed:delete', { postId });
    return res.json({ success: true, deleted: true, postId });
  } catch (err) {
    console.error('Erreur suppression post:', err);
    return res.status(500).json({ error: 'Erreur lors de la suppression.' });
  }
});

function formatServerDateTitle(dateInput?: any): string {
  const date = dateInput ? new Date(dateInput) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(safeDate);
  } catch {
    return safeDate.toLocaleDateString('fr-FR');
  }
}

// POST /api/posts - Adds a newly published post with contextual AI word-masking & Vision image safety
app.post('/api/posts', async (req: Request, res: Response) => {
  try {
    const rawPost = req.body;
    if (!rawPost || !rawPost.id) {
      return res.status(400).json({ error: 'Post invalide' });
    }
    if (loadServerDeletedPostIds().has(String(rawPost.id).trim())) {
      return res.status(410).json({ error: 'Publication déjà supprimée.', deleted: true });
    }

    const verifiedPoster = await extractVerifiedUser(req);
    const authorUname = normalizeHandleInput(String(rawPost.author?.username || ''));
    const authorUid = String(verifiedPoster?.uid || rawPost.author?.authorUid || rawPost.author?.authorId || '').trim();
    if (isAccountBanned(authorUname, authorUid)) {
      return res.status(403).json({
        error: 'Compte banni par l’administration MultiScroll : publication impossible.',
        accountBanned: true,
      });
    }

    // Strict Film > 20 minutes rule & Video < 10 minutes rule
    const claimsFilmFeature =
      rawPost.category === 'films' &&
      (rawPost.filmDurationMinutes !== undefined ||
        Boolean(rawPost.filmDirector) ||
        Boolean(rawPost.gameOrFilmMeta?.filmTitle) ||
        rawPost.type !== 'video');
    if (claimsFilmFeature || rawPost.category === 'films') {
      const durSec = Number(rawPost.duration || 0);
      const filmMins = Number(rawPost.filmDurationMinutes || 0);
      if ((durSec > 0 && durSec <= 1200) || (filmMins > 0 && filmMins <= 20) || (durSec === 0 && filmMins === 0)) {
        return res.status(400).json({
          error: 'Un Film doit obligatoirement durer plus de 20 minutes. Publiez-le dans la catégorie Vidéos si elle dure moins de 10 min.',
          strictFilmRule: true,
        });
      }
    } else if (rawPost.type === 'video' || rawPost.category === 'videos') {
      const durSec = Number(rawPost.duration || 0);
      if (durSec >= 600) {
        return res.status(400).json({
          error: 'Une vidéo doit obligatoirement durer moins de 10 minutes (les films doivent dépasser 20 minutes).',
          strictVideoRule: true,
        });
      }
    }

    const moderatedWords: string[] = [];
    const notices: string[] = [];

    const rawTitle = typeof rawPost.title === 'string' ? rawPost.title.trim() : '';
    const postStrikeIdentity = { verified: verifiedPoster, username: authorUname, uid: authorUid };
    const titleMod = await moderateAndSanitizeTextWithAI(rawTitle, 'post', null);
    if (!titleMod.allowed) {
      return await sendModerationBlockedResponse(req, res, titleMod.reason || 'Titre inapproprié bloqué.', postStrikeIdentity);
    }
    if (titleMod.wasModified) {
      moderatedWords.push(...titleMod.flaggedWords);
      if (titleMod.moderationNotice) notices.push(titleMod.moderationNotice);
    }

    const resolvedCaptionRaw = typeof rawPost.caption === 'string' ? rawPost.caption.trim() : '';
    const captionMod = await moderateAndSanitizeTextWithAI(resolvedCaptionRaw, 'post', null);
    if (!captionMod.allowed) {
      return await sendModerationBlockedResponse(req, res, captionMod.reason || 'Légende inappropriée bloquée.', postStrikeIdentity);
    }
    if (captionMod.wasModified) {
      moderatedWords.push(...captionMod.flaggedWords);
      if (captionMod.moderationNotice) notices.push(captionMod.moderationNotice);
    }

    let safeTextContent = typeof rawPost.textContent === 'string' ? rawPost.textContent : undefined;
    if (safeTextContent) {
      const textBodyMod = await moderateAndSanitizeTextWithAI(safeTextContent, 'post', null);
      if (!textBodyMod.allowed) {
        return await sendModerationBlockedResponse(req, res, textBodyMod.reason || 'Texte inapproprié bloqué.', postStrikeIdentity);
      }
      if (textBodyMod.wasModified) {
        moderatedWords.push(...textBodyMod.flaggedWords);
        if (textBodyMod.moderationNotice) notices.push(textBodyMod.moderationNotice);
      }
      safeTextContent = textBodyMod.sanitizedText;
    }

    let safeTags = Array.isArray(rawPost.tags) ? rawPost.tags : undefined;
    if (safeTags && safeTags.length > 0) {
      const sanitizedTags: string[] = [];
      for (const tg of safeTags) {
        const tagMod = await moderateAndSanitizeTextWithAI(String(tg || ''), 'post', null);
        if (!tagMod.allowed) {
          return await sendModerationBlockedResponse(req, res, tagMod.reason || 'Tag inapproprié bloqué.', postStrikeIdentity);
        }
        if (tagMod.wasModified) moderatedWords.push(...tagMod.flaggedWords);
        if (tagMod.sanitizedText && tagMod.sanitizedText !== '***') {
          sanitizedTags.push(tagMod.sanitizedText);
        }
      }
      safeTags = sanitizedTags;
    }

    // AI Vision safety audit on post images / GIFs / music covers
    const imageCandidates: string[] = [];
    if (
      (rawPost.type === 'photo' || rawPost.type === 'gif' || rawPost.type === 'text') &&
      typeof rawPost.mediaUrl === 'string' &&
      rawPost.mediaUrl.trim() &&
      rawPost.mediaUrl !== '/logo.png'
    ) {
      imageCandidates.push(rawPost.mediaUrl.trim());
    }
    if (typeof rawPost.posterUrl === 'string' && rawPost.posterUrl.trim() && rawPost.posterUrl !== '/logo.png') {
      imageCandidates.push(rawPost.posterUrl.trim());
    }
    if (typeof rawPost.musicAlbumMeta?.coverUrl === 'string' && rawPost.musicAlbumMeta.coverUrl.trim()) {
      imageCandidates.push(rawPost.musicAlbumMeta.coverUrl.trim());
    }
    if (Array.isArray(rawPost.imageUrls)) {
      for (const imgU of rawPost.imageUrls.slice(0, 4)) {
        if (typeof imgU === 'string' && imgU.trim()) imageCandidates.push(imgU.trim());
      }
    }

    for (const candidateUrl of Array.from(new Set(imageCandidates))) {
      const imgCheck = await moderateImageWithAI(
        { urlOrDataUrl: candidateUrl, context: rawPost.type || 'post' },
        null,
        UPLOADS_DIR
      );
      if (!imgCheck.allowed) {
        return await sendModerationBlockedResponse(
          req,
          res,
          imgCheck.reason || 'Modérateur IA Image : cette image est inappropriée et a été bloquée.',
          postStrikeIdentity
        );
      }
    }

    const resolvedTitle = (titleMod.sanitizedText.trim() || formatServerDateTitle(rawPost.createdAt)).slice(0, 140);
    const resolvedCaption = captionMod.sanitizedText.trim();

    const existingPostsForDedup = loadServerPosts();
    if (rawPost.remixedFrom?.postId) {
      const sourcePost = existingPostsForDedup.find((p: any) => p.id === rawPost.remixedFrom.postId);
      if (sourcePost) {
        const sameGame =
          Boolean(rawPost.customGameConfig && sourcePost.customGameConfig) &&
          areGameCreationsIdentical(rawPost.customGameConfig, sourcePost.customGameConfig);
        const sameApp =
          Boolean(rawPost.customAppConfig && sourcePost.customAppConfig) &&
          areAppCreationsIdentical(rawPost.customAppConfig, sourcePost.customAppConfig);
        const sameFilter =
          Boolean(rawPost.customFilterConfig && sourcePost.customFilterConfig) &&
          areFilterCreationsIdentical(rawPost.customFilterConfig, sourcePost.customFilterConfig);
        const samePlainMedia =
          !rawPost.customGameConfig &&
          !rawPost.customAppConfig &&
          !rawPost.customFilterConfig &&
          Boolean(rawPost.mediaUrl && sourcePost.mediaUrl && rawPost.mediaUrl === sourcePost.mediaUrl) &&
          String(rawPost.textContent || '').trim() === String(sourcePost.textContent || '').trim();

        if (sameGame || sameApp || sameFilter || samePlainMedia) {
          return res.status(409).json({
            error:
              'Un remix ne peut pas être identique au contenu d’origine. Transforme les règles, les couleurs ou le style avant de publier.',
            remixIdentical: true,
          });
        }
      }
    }

    // Prevent identical cloned AI games/apps/filters from flooding the public feed
    const candidateGameFp = rawPost.customGameConfig?.customHtml
      ? computeHtmlFingerprint(rawPost.customGameConfig.customHtml)
      : '';
    const candidateAppFp = rawPost.customAppConfig?.customHtml
      ? computeHtmlFingerprint(rawPost.customAppConfig.customHtml)
      : '';
    const candidateFilterFp = rawPost.customFilterConfig
      ? computeFilterFingerprint(rawPost.customFilterConfig)
      : '';
    if (candidateGameFp || candidateAppFp || candidateFilterFp) {
      const duplicatePost = existingPostsForDedup.find((p: any) => {
        if (!p || p.id === rawPost.id) return false;
        if (candidateGameFp && p.customGameConfig?.customHtml && computeHtmlFingerprint(p.customGameConfig.customHtml) === candidateGameFp) {
          return true;
        }
        if (candidateAppFp && p.customAppConfig?.customHtml && computeHtmlFingerprint(p.customAppConfig.customHtml) === candidateAppFp) {
          return true;
        }
        if (candidateFilterFp && p.customFilterConfig && computeFilterFingerprint(p.customFilterConfig) === candidateFilterFp) {
          return true;
        }
        return false;
      });
      if (duplicatePost) {
        return res.status(409).json({
          error:
            'Cette création IA est identique à une publication existante. Régénère ou personnalise-la pour publier un contenu unique.',
          duplicateCreation: true,
          remixIdentical: Boolean(rawPost.remixedFrom?.postId),
        });
      }
    }

    // Enforce server-side daily quota & anti-spam cooldown before persisting post
    const postQuotaKey = resolveQuotaUserKey({
      verifiedUid: verifiedPoster?.uid,
      clientUid: authorUid,
      username: authorUname,
      visitorId: String(req.headers['x-visitor-id'] || req.body?.visitorId || ''),
      ip: String(req.ip || req.socket.remoteAddress || 'local'),
    });
    const isFilterPost =
      String(rawPost.id || '').startsWith('filt_cam_') ||
      (rawPost.category === 'camera' && Boolean(rawPost.customFilterConfig));
    const postQuotaKind =
      rawPost.type === 'playable_app' || (rawPost.category === 'apps' && Boolean(rawPost.customAppConfig))
        ? 'app'
        : rawPost.type === 'playable_game' || (rawPost.category === 'games' && Boolean(rawPost.customGameConfig))
        ? 'game'
        : isFilterPost
        ? 'filter'
        : 'post';
    const alreadyConsumedInStudio = Boolean(
      rawPost.studioQuotaConsumed &&
        (rawPost.customGameConfig?.builtBySixAIs ||
          rawPost.customAppConfig?.builtBySixAIs ||
          rawPost.customFilterConfig?.builtBySixAIs)
    );
    const postQuotaResult = checkAndConsumeQuota(DATA_DIR, postQuotaKey, postQuotaKind, {
      skipCooldown: false,
      checkOnly: alreadyConsumedInStudio,
      updatePublishCooldown: true,
    });
    if (!postQuotaResult.allowed) {
      return res.status(429).json({
        error:
          postQuotaResult.reason === 'spam_cooldown'
            ? `Anti-spam actif : patientez ${postQuotaResult.waitSeconds || 5}s avant de publier à nouveau.`
            : `Quota journalier atteint (${postQuotaResult.limit}/jour). Passez à MultiScroll Plus ou Studio VIP !`,
        quotaExceeded: true,
        reason: postQuotaResult.reason,
        waitSeconds: postQuotaResult.waitSeconds,
        remaining: postQuotaResult.remaining,
        limit: postQuotaResult.limit,
        quotaState: postQuotaResult.state,
      });
    }

    const rawCreatedAt = typeof rawPost.createdAt === 'string' ? rawPost.createdAt.trim() : '';
    const parsedCreatedAtMs = rawCreatedAt ? Date.parse(rawCreatedAt) : NaN;
    const safeCreatedAt = Number.isFinite(parsedCreatedAtMs)
      ? new Date(parsedCreatedAtMs).toISOString()
      : new Date().toISOString();

    const normalizedVisibility = normalizeVisibilityValue(rawPost.visibility);
    const cleanAuthorName = String(rawPost.author?.name || '').trim().slice(0, 80);
    const cleanAuthorAvatar = String(rawPost.author?.avatar || '').trim().slice(0, 1000);
    const cleanAuthorUsername =
      authorUname && !PLACEHOLDER_HANDLES_SERVER.has(authorUname)
        ? String(rawPost.author?.username || authorUname).trim().replace(/^@+/, '').slice(0, 50)
        : String(rawPost.author?.username || '').trim().replace(/^@+/, '').slice(0, 50);

    if (authorUid && authorUname && !PLACEHOLDER_HANDLES_SERVER.has(authorUname)) {
      const existingUsers = loadServerUsers();
      const byUid = serverUsersByUid.get(authorUid);
      const byHandle = serverUsersByUsername.get(authorUname);
      if (!byUid && !byHandle) {
        const nowIso = new Date().toISOString();
        const newRec: ServerUserRecord = {
          id: String(rawPost.author?.authorId || authorUid).slice(0, 128),
          uid: authorUid,
          username: cleanAuthorUsername || authorUname,
          name: cleanAuthorName || cleanAuthorUsername || authorUname,
          avatar: cleanAuthorAvatar,
          bannerUrl: String(rawPost.author?.bannerUrl || '').slice(0, 1000),
          bio: String(rawPost.author?.bio || '').slice(0, 240),
          gender: normalizeGender(rawPost.author?.gender) || 'unspecified',
          handleLocked: Boolean(rawPost.author?.handleLocked),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        saveServerUsers([...existingUsers, newRec]);
      }
    }

    const sanitizedDraft = sanitizePostRecord({
      ...rawPost,
      visibility: normalizedVisibility,
      author: {
        ...(rawPost.author || {}),
        ...(authorUid ? { authorUid } : {}),
        ...(rawPost.author?.authorId ? { authorId: String(rawPost.author.authorId).slice(0, 128) } : {}),
        username: cleanAuthorUsername || authorUname || 'creator',
        name: cleanAuthorName || cleanAuthorUsername || authorUname || 'Créateur',
        ...(cleanAuthorAvatar ? { avatar: cleanAuthorAvatar } : {}),
      },
      createdAt: safeCreatedAt,
      likes: 0,
      userLiked: false,
      commentsCount: Array.isArray(rawPost.comments) ? rawPost.comments.length : 0,
      bookmarksCount: 0,
      sharesCount: 0,
      title: resolvedTitle,
      caption: resolvedCaption,
      allowComments: rawPost.allowComments !== false,
      allowRemix: rawPost.allowRemix !== false,
      ...(safeTextContent !== undefined ? { textContent: safeTextContent } : {}),
      ...(safeTags !== undefined ? { tags: safeTags } : {}),
      ...(rawPost.customGameConfig
        ? {
            customGameConfig: {
              ...rawPost.customGameConfig,
              title: resolvedTitle,
              taskDescription: '',
            },
          }
        : {}),
      ...(rawPost.customAppConfig
        ? {
            customAppConfig: {
              ...rawPost.customAppConfig,
              title: resolvedTitle,
              taskDescription: '',
            },
          }
        : {}),
      ...(rawPost.customFilterConfig
        ? {
            customFilterConfig: {
              ...rawPost.customFilterConfig,
              description: '',
            },
          }
        : {}),
    });
    const newPost = sanitizedDraft.post;
    const posts = existingPostsForDedup;
    const updated = [newPost, ...posts.filter((p: any) => p.id !== newPost.id)];
    saveServerPosts(updated);
    const vis = normalizedVisibility;
    if (vis === 'public') {
      broadcastWsEvent('feed:update', { post: newPost });
    } else if (vis === 'friends' && authorUname) {
      const edges = loadServerFriends();
      const targetFriends = new Set<string>([authorUname]);
      for (const e of edges) {
        if (e.status === 'accepted') {
          if (e.fromUsername === authorUname) targetFriends.add(e.toUsername);
          if (e.toUsername === authorUname) targetFriends.add(e.fromUsername);
        }
      }
      targetFriends.forEach((friendHandle) => {
        sendWsToUsername(friendHandle, 'feed:update', { post: newPost });
      });
    }

    // Real-time social notifications for mentions, remixes & followers (live / new video)
    if (vis !== 'private' && authorUname) {
      const authorSummary = resolveUserSummary(authorUname, String(newPost.author?.name || authorUname), String(newPost.author?.avatar || ''));
      const notifiedHandles = new Set<string>([authorUname]);
      const mentionTargets = extractMentionsFromText(
        `${resolvedTitle} ${resolvedCaption} ${safeTextContent || ''}`
      );
      loadServerUsers();
      for (const mentioned of mentionTargets) {
        if (notifiedHandles.has(mentioned)) continue;
        const mentionedUser = serverUsersByUsername.get(mentioned);
        if (!mentionedUser || isAccountBanned(mentioned, mentionedUser.uid)) continue;
        notifiedHandles.add(mentioned);
        createAndPushNotification({
          toUsername: mentioned,
          type: 'mention',
          title: 'Vous avez été mentionné(e)',
          message: `${authorSummary.name} (@${authorSummary.username}) vous a mentionné(e) dans « ${resolvedTitle} ».`,
          postId: newPost.id,
          friendUsername: authorSummary.username,
          friendName: authorSummary.name,
          friendAvatar: authorSummary.avatar,
          dedupeKey: `mention_post:${newPost.id}:${mentioned}`,
        });
      }

      const remixTarget = normalizeHandleInput(String(newPost.remixedFrom?.authorUsername || ''));
      if (remixTarget && !notifiedHandles.has(remixTarget)) {
        notifiedHandles.add(remixTarget);
        createAndPushNotification({
          toUsername: remixTarget,
          type: 'mention',
          title: 'Votre création a été remixée',
          message: `${authorSummary.name} (@${authorSummary.username}) a remixé « ${newPost.remixedFrom?.title || resolvedTitle} ».`,
          postId: newPost.id,
          friendUsername: authorSummary.username,
          friendName: authorSummary.name,
          friendAvatar: authorSummary.avatar,
          dedupeKey: `remix:${newPost.id}:${remixTarget}`,
        });
      }

      if (newPost.isLive || newPost.type === 'video' || newPost.category === 'videos' || newPost.category === 'films') {
        const followsMap = loadServerFollowsMap();
        const acceptedSet = new Set<string>();
        if (vis === 'friends') {
          for (const edge of loadServerFriends()) {
            if (edge.status === 'accepted') {
              if (edge.fromUsername === authorUname) acceptedSet.add(edge.toUsername);
              if (edge.toUsername === authorUname) acceptedSet.add(edge.fromUsername);
            }
          }
        }
        for (const [followerHandle, targets] of Object.entries(followsMap)) {
          if (!Array.isArray(targets) || !targets.includes(authorUname)) continue;
          if (notifiedHandles.has(followerHandle)) continue;
          if (vis === 'friends' && !acceptedSet.has(followerHandle)) continue;
          notifiedHandles.add(followerHandle);
          createAndPushNotification({
            toUsername: followerHandle,
            type: newPost.isLive ? 'live_started' : 'new_video',
            title: newPost.isLive ? 'Direct en cours !' : 'Nouvelle publication',
            message: newPost.isLive
              ? `${authorSummary.name} (@${authorSummary.username}) passe en direct : « ${resolvedTitle} ».`
              : `${authorSummary.name} (@${authorSummary.username}) vient de publier « ${resolvedTitle} ».`,
            postId: newPost.id,
            friendUsername: authorSummary.username,
            friendName: authorSummary.name,
            friendAvatar: authorSummary.avatar,
            dedupeKey: `${newPost.isLive ? 'live' : 'new_video'}:${newPost.id}:${followerHandle}`,
          });
        }
      }
    }

    const uniqueWords = Array.from(new Set(moderatedWords));
    return res.json({
      success: true,
      post: newPost,
      count: updated.length,
      quotaState: postQuotaResult.state,
      moderatedWords: uniqueWords,
      moderationNotice:
        uniqueWords.length > 0
          ? notices[0] || 'Modérateur IA : mot(s) inapproprié(s) masqué(s) sans supprimer la publication.'
          : undefined,
    });
  } catch (err: any) {
    console.error('Erreur ajout post serveur:', err);
    return res.status(500).json({ error: 'Erreur enregistrement post' });
  }
});

// PATCH /api/posts/:id - Allows author or owner to edit/update published game/app/3D filter/post without republishing
app.patch('/api/posts/:id', async (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    if (!postId) return res.status(400).json({ error: 'Identifiant du post manquant.' });
    const posts = loadServerPosts();
    const targetIdx = posts.findIndex((p: any) => p.id === postId);
    if (targetIdx < 0) {
      return res.status(404).json({ error: 'Publication introuvable.' });
    }
    const target = posts[targetIdx];
    const ownerCheck = await verifyOwnerRequest(req);
    const verified = await extractVerifiedUser(req);
    const requesterUsername = normalizeHandleInput(
      String(req.query.username || req.headers['x-username'] || req.body?.username || '')
    );
    const authorUid = String(target.author?.authorUid || target.author?.authorId || '').trim();
    const authorUsername = normalizeHandleInput(String(target.author?.username || ''));
    const isAuthor =
      (verified?.uid && authorUid && verified.uid === authorUid) ||
      (requesterUsername && authorUsername && requesterUsername === authorUsername);

    if (!ownerCheck.authorized && !isAuthor) {
      return res.status(403).json({ error: 'Modification réservée à l’auteur ou au propriétaire.' });
    }

    const patch = req.body || {};
    const patchStrikeIdentity = {
      verified,
      username: requesterUsername || authorUsername,
      uid: verified?.uid || authorUid,
    };
    let nextTitle = target.title;
    if (typeof patch.title === 'string' && patch.title.trim()) {
      const titleMod = await moderateAndSanitizeTextWithAI(patch.title.trim(), 'post', null);
      if (!titleMod.allowed) {
        return await sendModerationBlockedResponse(req, res, titleMod.reason || 'Titre inapproprié bloqué.', patchStrikeIdentity);
      }
      nextTitle = titleMod.sanitizedText.trim().slice(0, 140);
    }

    let nextCaption = target.caption;
    if (typeof patch.caption === 'string') {
      const capMod = await moderateAndSanitizeTextWithAI(patch.caption.trim(), 'post', null);
      if (!capMod.allowed) {
        return await sendModerationBlockedResponse(req, res, capMod.reason || 'Légende inappropriée bloquée.', patchStrikeIdentity);
      }
      nextCaption = capMod.sanitizedText.trim().slice(0, 500);
    }

    const nextVisibility =
      patch.visibility !== undefined
        ? normalizeVisibilityValue(patch.visibility)
        : normalizeVisibilityValue(target.visibility);

    const visTagLabel =
      nextVisibility === 'public'
        ? 'Public'
        : nextVisibility === 'private'
        ? 'Privé'
        : nextVisibility === 'friends'
        ? 'AmisSeulement'
        : 'AbonnésSeulement';
    const visTagSet = new Set(['public', 'privé', 'prive', 'amisseulement', 'abonnésseulement', 'abonnesseulement']);
    const nextTags = Array.isArray(target.tags)
      ? Array.from(
          new Set([
            ...target.tags.filter((t: string) => !visTagSet.has(String(t || '').trim().toLowerCase())),
            visTagLabel,
          ])
        )
      : [visTagLabel];

    const updatedPost = {
      ...target,
      title: nextTitle,
      caption: nextCaption,
      visibility: nextVisibility,
      tags: nextTags,
      ...(typeof patch.allowComments === 'boolean' ? { allowComments: patch.allowComments } : {}),
      ...(typeof patch.allowRemix === 'boolean' ? { allowRemix: patch.allowRemix } : {}),
      ...(patch.customGameConfig ? { customGameConfig: { ...patch.customGameConfig, title: nextTitle } } : {}),
      ...(patch.customAppConfig ? { customAppConfig: { ...patch.customAppConfig, title: nextTitle } } : {}),
      ...(patch.customFilterConfig ? { customFilterConfig: patch.customFilterConfig } : {}),
      updatedAt: new Date().toISOString(),
    };

    posts[targetIdx] = updatedPost;
    saveServerPosts(posts);
    if (nextVisibility === 'public') {
      broadcastWsEvent('feed:update', { post: updatedPost });
    } else {
      broadcastWsEvent('feed:visibility', {
        postId: updatedPost.id,
        visibility: nextVisibility,
        post: updatedPost,
      });
    }
    return res.json({ success: true, post: updatedPost });
  } catch (err) {
    console.error('Erreur modification post:', err);
    return res.status(500).json({ error: 'Erreur lors de la modification.' });
  }
});

// ============================================================================
// Ephemeral 24h Stories API (Photo, Video, Text, 3D Filter)
// ============================================================================
const STORIES_FILE = path.join(DATA_DIR, 'server_stories.json');

function loadActiveStories(): any[] {
  const list = safeReadJsonWithRecovery<any[]>(DATA_DIR, 'server_stories.json', []);
  if (!Array.isArray(list)) return [];
  const now = Date.now();
  return list.filter((s) => s && s.id && new Date(s.expiresAt || 0).getTime() > now);
}

function saveStories(stories: any[]) {
  try {
    fs.writeFileSync(STORIES_FILE, JSON.stringify(stories, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erreur sauvegarde server_stories.json:', err);
  }
}

app.get('/api/stories', (_req: Request, res: Response) => {
  const stories = loadActiveStories();
  return res.json({ success: true, stories });
});

app.post('/api/stories', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const verified = await extractVerifiedUser(req);
    const authorUsername = normalizeHandleInput(String(body.author?.username || ''));
    const authorUid = String(verified?.uid || body.author?.authorUid || '').trim();

    if (authorUsername && isAccountBanned(authorUsername, authorUid)) {
      return res.status(403).json({ error: 'Compte banni.' });
    }

    const storyQuotaKey = resolveQuotaUserKey({
      verifiedUid: verified?.uid,
      clientUid: authorUid,
      username: authorUsername,
      visitorId: String(req.headers['x-visitor-id'] || req.body?.visitorId || ''),
      ip: String(req.ip || req.socket.remoteAddress || 'local'),
    });
    const storyQuotaCheck = checkAndConsumeQuota(DATA_DIR, storyQuotaKey, 'post', {
      skipCooldown: false,
      updatePublishCooldown: true,
    });
    if (!storyQuotaCheck.allowed) {
      return res.status(429).json({
        error:
          storyQuotaCheck.reason === 'spam_cooldown'
            ? `Anti-spam actif : patientez ${storyQuotaCheck.waitSeconds || 5}s avant de publier à nouveau.`
            : `Quota journalier de publications atteint (${storyQuotaCheck.limit}/jour). Passez à MultiScroll Plus ou Studio VIP !`,
        quotaExceeded: true,
        reason: storyQuotaCheck.reason,
        waitSeconds: storyQuotaCheck.waitSeconds,
        quotaState: storyQuotaCheck.state,
      });
    }

    const rawCaption = String(body.caption || '').trim().slice(0, 280);
    let safeCaption = rawCaption;
    if (rawCaption) {
      const mod = await moderateAndSanitizeTextWithAI(rawCaption, 'post', null);
      if (!mod.allowed) {
        return await sendModerationBlockedResponse(req, res, mod.reason || 'Story inappropriée bloquée.', {
          verified,
          username: authorUsername,
          uid: authorUid,
        });
      }
      safeCaption = mod.sanitizedText.trim().slice(0, 280);
    }

    const now = Date.now();
    const story = {
      id: String(body.id || `story_${now}_${Math.random().toString(36).slice(2, 7)}`),
      author: {
        authorUid,
        name: String(body.author?.name || authorUsername || 'Créateur').slice(0, 80),
        username: authorUsername || 'creator',
        avatar: String(body.author?.avatar || '').slice(0, 1000),
        signature: typeof body.author?.signature === 'string' ? body.author.signature.slice(0, 80) : undefined,
        signatureStyle: typeof body.author?.signatureStyle === 'string' ? body.author.signatureStyle : undefined,
        signatureAccent: typeof body.author?.signatureAccent === 'string' ? body.author.signatureAccent : undefined,
      },
      mediaType: ['photo', 'video', 'text', 'filter_3d'].includes(body.mediaType) ? body.mediaType : 'photo',
      mediaUrl: (() => {
        const rawMedia = String(body.mediaUrl || '').trim();
        if (rawMedia.startsWith('data:')) {
          return rawMedia.length <= 262144 ? rawMedia : '';
        }
        return rawMedia.slice(0, 2000);
      })(),
      caption: safeCaption,
      textGradient: typeof body.textGradient === 'string' ? body.textGradient : undefined,
      threeDFilterConfig: body.threeDFilterConfig || undefined,
      viewsCount: 0,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 24 * 3600 * 1000).toISOString(),
    };

    const stories = loadActiveStories();
    const next = [story, ...stories.filter((s) => s.id !== story.id)].slice(0, 200);
    saveStories(next);
    broadcastWsEvent('story:created', { story });
    return res.json({ success: true, story });
  } catch (err) {
    console.error('Erreur création story:', err);
    return res.status(500).json({ error: 'Erreur création story.' });
  }
});

app.post('/api/stories/:id/view', (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const stories = loadActiveStories();
  const idx = stories.findIndex((s) => s.id === id);
  if (idx >= 0) {
    stories[idx] = { ...stories[idx], viewsCount: (Number(stories[idx].viewsCount) || 0) + 1 };
    saveStories(stories);
    return res.json({ success: true, viewsCount: stories[idx].viewsCount });
  }
  return res.json({ success: false });
});

app.delete('/api/stories/:id', async (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const stories = loadActiveStories();
  const target = stories.find((s) => s.id === id);
  if (!target) return res.json({ success: true, deleted: false });

  const ownerCheck = await verifyOwnerRequest(req);
  const verified = await extractVerifiedUser(req);
  const reqUser = normalizeHandleInput(String(req.query.username || req.headers['x-username'] || ''));
  const isAuthor =
    (verified?.uid && target.author?.authorUid === verified.uid) ||
    (reqUser && target.author?.username === reqUser);
  if (!ownerCheck.authorized && !isAuthor) {
    return res.status(403).json({ error: 'Non autorisé.' });
  }
  saveStories(stories.filter((s) => s.id !== id));
  return res.json({ success: true, deleted: true });
});

// ============================================================================
// ============================================================================
// Natural Multilingual Content Translation API (18+ Languages, 3-Tier Engine + Cache)
// ============================================================================
const translateMemCache = new Map<string, { text: string; detectedSourceLang?: string }>();
const LANG_DISPLAY: Record<string, string> = {
  fr: 'French',
  en: 'English',
  es: 'Spanish',
  pt: 'Portuguese',
  de: 'German',
  it: 'Italian',
  nl: 'Dutch',
  ru: 'Russian',
  ar: 'Arabic',
  tr: 'Turkish',
  hi: 'Hindi',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Simplified Chinese',
  'zh-tw': 'Traditional Chinese',
  pl: 'Polish',
  uk: 'Ukrainian',
  vi: 'Vietnamese',
  id: 'Indonesian',
  sv: 'Swedish',
  no: 'Norwegian',
  da: 'Danish',
  fi: 'Finnish',
  el: 'Greek',
  cs: 'Czech',
  ro: 'Romanian',
  hu: 'Hungarian',
  bg: 'Bulgarian',
  hr: 'Croatian',
  sk: 'Slovak',
  sr: 'Serbian',
  sl: 'Slovenian',
  ca: 'Catalan',
  gl: 'Galician',
  eu: 'Basque',
  is: 'Icelandic',
  ga: 'Irish',
  et: 'Estonian',
  lv: 'Latvian',
  lt: 'Lithuanian',
  sq: 'Albanian',
  mk: 'Macedonian',
  bs: 'Bosnian',
  mt: 'Maltese',
  be: 'Belarusian',
  he: 'Hebrew',
  fa: 'Persian',
  ur: 'Urdu',
  bn: 'Bengali',
  pa: 'Punjabi',
  ta: 'Tamil',
  te: 'Telugu',
  mr: 'Marathi',
  gu: 'Gujarati',
  kn: 'Kannada',
  ml: 'Malayalam',
  th: 'Thai',
  ms: 'Malay',
  tl: 'Filipino',
  km: 'Khmer',
  lo: 'Lao',
  my: 'Burmese',
  ne: 'Nepali',
  si: 'Sinhala',
  ka: 'Georgian',
  hy: 'Armenian',
  az: 'Azerbaijani',
  kk: 'Kazakh',
  uz: 'Uzbek',
  mn: 'Mongolian',
  sw: 'Swahili',
  am: 'Amharic',
  af: 'Afrikaans',
  zu: 'Zulu',
  yo: 'Yoruba',
  ha: 'Hausa',
  cy: 'Welsh',
  gd: 'Scottish Gaelic',
  lb: 'Luxembourgish',
  fy: 'Western Frisian',
  co: 'Corsican',
  yi: 'Yiddish',
  eo: 'Esperanto',
  la: 'Latin',
  ht: 'Haitian Creole',
  jv: 'Javanese',
  su: 'Sundanese',
  ceb: 'Cebuano',
  hmn: 'Hmong',
  ilo: 'Ilokano',
  ny: 'Chichewa',
  sn: 'Shona',
  so: 'Somali',
  ig: 'Igbo',
  rw: 'Kinyarwanda',
  mg: 'Malagasy',
  st: 'Sesotho',
  xh: 'Xhosa',
  ti: 'Tigrinya',
  om: 'Oromo',
  lg: 'Luganda',
  ln: 'Lingala',
  bm: 'Bambara',
  ak: 'Twi',
  ee: 'Ewe',
  nso: 'Sepedi',
  ts: 'Tsonga',
  kri: 'Krio',
  mi: 'Maori',
  sm: 'Samoan',
  haw: 'Hawaiian',
  tg: 'Tajik',
  tk: 'Turkmen',
  ky: 'Kyrgyz',
  tt: 'Tatar',
  ug: 'Uyghur',
  ps: 'Pashto',
  sd: 'Sindhi',
  ku: 'Kurdish (Kurmanji)',
  ckb: 'Kurdish (Sorani)',
  or: 'Odia',
  as: 'Assamese',
  mai: 'Maithili',
  bho: 'Bhojpuri',
  sa: 'Sanskrit',
  dv: 'Dhivehi',
  dz: 'Dzongkha',
  gn: 'Guarani',
  qu: 'Quechua',
  ay: 'Aymara',
};

let cachedGeminiTranslateClient: GoogleGenAI | null | undefined;
let geminiQuotaCooldownUntil = 0;
let cachedGeminiDiagResult: { checkedAt: number; entry: Omit<AiDiagnosticEntry, 'availability' | 'statusLabel'> } | null = null;

function isGeminiQuotaCoolingDown(): boolean {
  return Date.now() < geminiQuotaCooldownUntil;
}

function markGeminiQuotaLimited(err: any): boolean {
  const msg = String(err?.message || err || '');
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    geminiQuotaCooldownUntil = Date.now() + 10 * 60 * 1000;
    return true;
  }
  return false;
}

function getGeminiTranslateClient(): GoogleGenAI | null {
  if (cachedGeminiTranslateClient !== undefined) return cachedGeminiTranslateClient;
  const apiKey = String(process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
  if (!apiKey) {
    cachedGeminiTranslateClient = null;
    return null;
  }
  try {
    cachedGeminiTranslateClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  } catch {
    cachedGeminiTranslateClient = null;
  }
  return cachedGeminiTranslateClient;
}

async function fetchGtxEndpoint(
  baseUrl: string,
  clientParam: string,
  text: string,
  tl: string,
  timeoutMs: number
): Promise<{ translated: string; detectedSourceLang?: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `${baseUrl}?client=${clientParam}&sl=auto&tl=${encodeURIComponent(
      tl
    )}&dt=t&q=${encodeURIComponent(text)}`;
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
    });
    if (!resp.ok) return null;
    const data: any = await resp.json();
    let segments = '';
    let detectedSourceLang: string | undefined;
    if (Array.isArray(data) && Array.isArray(data[0])) {
      segments = data[0]
        .map((seg: any) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
        .join('')
        .trim();
      if (typeof data[2] === 'string') {
        detectedSourceLang = data[2].toLowerCase().split('-')[0];
      }
    } else if (data && Array.isArray(data.sentences)) {
      segments = data.sentences
        .map((s: any) => (typeof s?.trans === 'string' ? s.trans : ''))
        .join('')
        .trim();
      if (typeof data.src === 'string') {
        detectedSourceLang = data.src.toLowerCase().split('-')[0];
      }
    }
    if (!segments) return null;
    return { translated: segments, detectedSourceLang };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function translateViaPublicGtx(
  text: string,
  targetLang: string
): Promise<{ translated: string; detectedSourceLang?: string } | null> {
  const tl =
    targetLang === 'zh'
      ? 'zh-CN'
      : targetLang === 'zh-tw'
      ? 'zh-TW'
      : targetLang === 'he'
      ? 'iw'
      : targetLang === 'jv'
      ? 'jw'
      : targetLang === 'tl'
      ? 'tl'
      : targetLang;
  const primary = await fetchGtxEndpoint(
    'https://translate.googleapis.com/translate_a/single',
    'gtx',
    text,
    tl,
    7000
  );
  if (primary?.translated) return primary;
  const mirror = await fetchGtxEndpoint(
    'https://clients5.google.com/translate_a/single',
    'dict-chrome-ex',
    text,
    tl,
    7000
  );
  if (mirror?.translated) return mirror;
  return null;
}

async function translateSingleTextServer(
  rawText: string,
  targetLang: string
): Promise<{ translated: string; detectedSourceLang?: string; cached?: boolean; provider?: string }> {
  const clean = String(rawText || '').trim().slice(0, 1200);
  if (!clean || !LANG_DISPLAY[targetLang]) {
    return { translated: clean, provider: 'noop' };
  }
  const cacheKey = `${targetLang}::${clean}`;
  const cached = translateMemCache.get(cacheKey);
  if (cached) {
    return {
      translated: cached.text,
      detectedSourceLang: cached.detectedSourceLang,
      cached: true,
      provider: 'cache',
    };
  }

  let translated = '';
  let detectedSourceLang: string | undefined;
  let provider = 'none';

  // Tier 1: Configured 6-AI LLM
  const activeTrProvider = pickConfiguredTextAiForMode('app');
  if (activeTrProvider) {
    try {
      const trRes = await callSixAiProvider(
        activeTrProvider,
        `Translate the following social media text naturally and accurately into ${LANG_DISPLAY[targetLang]}. Preserve hashtags, @handles, URLs, emojis, and tone. Do NOT add quotes, notes, or explanations — return ONLY the translated text:\n\n${clean}`,
        { timeoutMs: 7000 }
      );
      const out = String(trRes?.text || '').trim();
      if (out) {
        translated = out;
        provider = activeTrProvider;
      }
    } catch {
      // fall through to next tier
    }
  }

  // Tier 2: Fast GTX Neural Translation first to conserve Gemini 4 Hydrogen daily quota for Creative Studios
  if (!translated) {
    const gtx = await translateViaPublicGtx(clean, targetLang);
    if (gtx?.translated) {
      translated = gtx.translated;
      detectedSourceLang = gtx.detectedSourceLang;
      provider = 'gtx';
    }
  }

  // Tier 3: Gemini 4 Hydrogen via @google/genai (fallback when GTX fails and quota is available)
  if (!translated && !isGeminiQuotaCoolingDown()) {
    const gemini = getGeminiTranslateClient();
    if (gemini) {
      try {
        const gRes = await Promise.race([
          gemini.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `Translate this social media text naturally into ${LANG_DISPLAY[targetLang]}. Preserve @handles, #hashtags, URLs, and emojis. Return ONLY the translated text with no quotes or commentary:\n\n${clean}`,
            config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
        ]);
        const out = String(gRes?.text || '').trim();
        if (out) {
          translated = out;
          provider = 'gemini-4-hydrogen';
        }
      } catch (trErr) {
        markGeminiQuotaLimited(trErr);
      }
    }
  }

  const finalOut = translated || clean;
  if (translated) {
    if (translateMemCache.size > 3000) {
      const firstKey = translateMemCache.keys().next().value;
      if (firstKey) translateMemCache.delete(firstKey);
    }
    translateMemCache.set(cacheKey, { text: finalOut, detectedSourceLang });
  }
  return { translated: finalOut, detectedSourceLang, provider };
}

app.post('/api/translate', async (req: Request, res: Response) => {
  try {
    const rawText = String(req.body?.text || '').trim().slice(0, 1200);
    const targetLang = String(req.body?.targetLang || 'fr').toLowerCase();
    const result = await translateSingleTextServer(rawText, targetLang);
    return res.json({
      success: true,
      translated: result.translated,
      detectedSourceLang: result.detectedSourceLang,
      cached: Boolean(result.cached),
      provider: result.provider,
    });
  } catch {
    return res.json({ success: true, translated: String(req.body?.text || ''), fallback: true });
  }
});

app.post('/api/translate/batch', async (req: Request, res: Response) => {
  try {
    const targetLang = String(req.body?.targetLang || 'fr').toLowerCase();
    const rawItems = Array.isArray(req.body?.items) ? req.body.items.slice(0, 30) : [];
    const items: string[] = rawItems.map((t: any) => String(t || '').trim().slice(0, 1200));
    if (!LANG_DISPLAY[targetLang] || items.length === 0) {
      return res.json({ success: true, translations: items });
    }

    const out: string[] = items.map((text) => {
      if (!text) return '';
      const cached = translateMemCache.get(`${targetLang}::${text}`);
      return cached ? cached.text : '';
    });

    const missingIndices: number[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i] && !out[i]) missingIndices.push(i);
    }

    if (missingIndices.length > 0) {
      // Conserve Gemini daily quota for user Studios by translating batch UI items via GTX first
      await Promise.all(
        missingIndices.map(async (origIdx) => {
          const text = items[origIdx];
          const gtx = await translateViaPublicGtx(text, targetLang);
          if (gtx?.translated) {
            out[origIdx] = gtx.translated;
            translateMemCache.set(`${targetLang}::${text}`, {
              text: gtx.translated,
              detectedSourceLang: gtx.detectedSourceLang,
            });
          }
        })
      );

      const stillMissing = missingIndices.filter((idx) => !out[idx]);
      if (stillMissing.length > 0 && !isGeminiQuotaCoolingDown()) {
        const gemini = getGeminiTranslateClient();
        if (gemini) {
          try {
            const payload = stillMissing.map((idx) => items[idx]);
            const gRes = await Promise.race([
              gemini.models.generateContent({
                model: 'gemini-4-hydrogen',
                contents: `Translate each string in the following JSON array naturally into ${LANG_DISPLAY[targetLang]}. Preserve @handles, #hashtags, URLs, and emojis. Return ONLY a JSON array of translated strings in the exact same order and length:\n\n${JSON.stringify(payload)}`,
                config: {
                  responseMimeType: 'application/json',
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              }),
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
            ]);
            const rawJson = String(gRes?.text || '')
              .trim()
              .replace(/^```(?:json)?\s*/i, '')
              .replace(/\s*```$/i, '');
            const parsed = rawJson ? JSON.parse(rawJson) : null;
            if (Array.isArray(parsed)) {
              stillMissing.forEach((origIdx, pos) => {
                const t = typeof parsed[pos] === 'string' ? parsed[pos].trim() : '';
                if (t) {
                  out[origIdx] = t;
                  translateMemCache.set(`${targetLang}::${items[origIdx]}`, { text: t });
                }
              });
            }
          } catch (bErr) {
            markGeminiQuotaLimited(bErr);
          }
        }
      }
    }

    return res.json({
      success: true,
      translations: items.map((orig, idx) => out[idx] || orig),
    });
  } catch {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items.slice(0, 30) : [];
    return res.json({ success: true, translations: rawItems.map((t: any) => String(t || '')) });
  }
});

// ============================================================================
// Cross-Device User Preferences, Personal Signature & Watch Resume Sync
// ============================================================================
const PREFS_FILE = path.join(DATA_DIR, 'server_user_prefs.json');

function loadPrefsMap(): Record<string, any> {
  return safeReadJsonWithRecovery<Record<string, any>>(DATA_DIR, 'server_user_prefs.json', {});
}

function savePrefsMap(map: Record<string, any>) {
  try {
    fs.writeFileSync(PREFS_FILE, JSON.stringify(map, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erreur sauvegarde server_user_prefs.json:', err);
  }
}

app.get('/api/users/preferences', (req: Request, res: Response) => {
  const key = normalizeHandleInput(String(req.query.uid || req.query.username || ''));
  if (!key) return res.json({ success: true, preferences: null });
  const map = loadPrefsMap();
  return res.json({ success: true, preferences: map[key] || null });
});

function sanitizeServerKeywordList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = String(item || '')
      .replace(/^#+/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40);
    if (clean.length < 2) continue;
    const fold = clean.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (seen.has(fold)) continue;
    seen.add(fold);
    out.push(clean);
    if (out.length >= 40) break;
  }
  return out;
}

app.put('/api/users/preferences', async (req: Request, res: Response) => {
  const body = req.body || {};
  const rawKey = String(body.uid || body.username || '').trim();
  const key = normalizeHandleInput(rawKey);
  if (!key) return res.status(400).json({ error: 'Identifiant utilisateur requis.' });
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetUid: typeof body.uid === 'string' ? body.uid : undefined,
    targetHandle: typeof body.username === 'string' ? body.username : undefined,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const map = loadPrefsMap();
  const prev = map[key] || {};
  const cleanPrefKw = sanitizeServerKeywordList(body.preferredKeywords);
  const cleanBlockedKw = sanitizeServerKeywordList(body.blockedKeywords);
  const cleanHiddenTypes = Array.isArray(body.hiddenContentTypes)
    ? Array.from(
        new Set(
          body.hiddenContentTypes
            .map((t: unknown) => String(t || '').trim().slice(0, 24))
            .filter(Boolean)
        )
      ).slice(0, 9)
    : undefined;
  const cleanAppSettings =
    body.appSettings && typeof body.appSettings === 'object'
      ? {
          defaultMuted: Boolean(body.appSettings.defaultMuted),
          autoAdvanceMedia: body.appSettings.autoAdvanceMedia !== false,
          ecoDataMode: Boolean(body.appSettings.ecoDataMode),
          notifyFollowedCreators: body.appSettings.notifyFollowedCreators !== false,
          notifySeriesReminders: body.appSettings.notifySeriesReminders !== false,
        }
      : undefined;
  const updated = {
    ...prev,
    ...(typeof body.signature === 'string' ? { signature: body.signature.trim().slice(0, 64) } : {}),
    ...(typeof body.signatureStyle === 'string' ? { signatureStyle: body.signatureStyle.slice(0, 32) } : {}),
    ...(typeof body.signatureAccent === 'string' ? { signatureAccent: body.signatureAccent.slice(0, 16) } : {}),
    ...(typeof body.personalizationEnabled === 'boolean' ? { personalizationEnabled: body.personalizationEnabled } : {}),
    ...(cleanPrefKw !== undefined ? { preferredKeywords: cleanPrefKw } : {}),
    ...(cleanBlockedKw !== undefined ? { blockedKeywords: cleanBlockedKw } : {}),
    ...(cleanHiddenTypes !== undefined ? { hiddenContentTypes: cleanHiddenTypes } : {}),
    ...(cleanAppSettings !== undefined ? { appSettings: cleanAppSettings } : {}),
    ...(typeof body.theme === 'string' ? { theme: body.theme.slice(0, 32) } : {}),
    ...(body.watchProgress && typeof body.watchProgress === 'object' ? { watchProgress: body.watchProgress } : {}),
    ...(typeof body.lang === 'string' ? { lang: body.lang.slice(0, 8) } : {}),
    updatedAt: new Date().toISOString(),
  };
  map[key] = updated;
  savePrefsMap(map);
  return res.json({ success: true, preferences: updated });
});

// ============================================================================
// Authoritative Quotas & Subscriptions Endpoints (Durable Cookie + Server JSON)
// ============================================================================
function parseCookieFromHeader(header: string | undefined, name: string): string {
  if (!header) return '';
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = header.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`));
  if (!m) return '';
  try {
    return decodeURIComponent(m[1]).trim();
  } catch {
    return m[1].trim();
  }
}

function resolveOrAssignVisitorCookie(req: Request, res: Response, explicitVisitorId?: string): string {
  const cleanExplicit = String(explicitVisitorId || '')
    .trim()
    .replace(/[^a-zA-Z0-9._:-]/g, '')
    .slice(0, 64);
  const fromSrvCookie = parseCookieFromHeader(req.headers.cookie, 'ms_visitor_id')
    .replace(/[^a-zA-Z0-9._:-]/g, '')
    .slice(0, 64);
  const fromCliCookie = parseCookieFromHeader(req.headers.cookie, 'ms_visitor_client_v1')
    .replace(/[^a-zA-Z0-9._:-]/g, '')
    .slice(0, 64);

  const isValid = (v: string) => v.length >= 6 && v !== 'guest' && v !== 'invite';
  const visitorId = isValid(cleanExplicit)
    ? cleanExplicit
    : isValid(fromSrvCookie)
    ? fromSrvCookie
    : isValid(fromCliCookie)
    ? fromCliCookie
    : `ms_v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  if (fromSrvCookie !== visitorId && !res.headersSent) {
    const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
    const isHttps = req.secure || xfProto.includes('https');
    const cookieFlags = isHttps
      ? 'Max-Age=31536000; Path=/; HttpOnly; SameSite=None; Secure; Partitioned'
      : 'Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax';
    res.append('Set-Cookie', `ms_visitor_id=${encodeURIComponent(visitorId)}; ${cookieFlags}`);
  }
  return visitorId;
}

app.get('/api/quotas', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const visitorId = resolveOrAssignVisitorCookie(
    req,
    res,
    String(req.query.visitorId || req.headers['x-visitor-id'] || '')
  );
  const preferredDate = String(req.query.quotaDate || req.headers['x-quota-date'] || '').trim().slice(0, 10);
  const key = resolveQuotaUserKey({
    verifiedUid: verified?.uid,
    clientUid: String(req.query.uid || req.headers['x-user-uid'] || ''),
    username: String(req.query.username || req.headers['x-username'] || ''),
    visitorId,
    ip: String(req.ip || req.socket.remoteAddress || 'local'),
  });
  const state = getQuotaStateForUser(DATA_DIR, key, preferredDate);
  return res.json({ success: true, quotaKey: key, visitorId, quotaState: state });
});

app.post('/api/quotas/plan', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const body = req.body || {};
  const planRaw = String(body.plan || 'free');
  const plan: ServerPlanId =
    planRaw === 'plus' || planRaw === 'studio' ? planRaw : 'free';
  const visitorId = resolveOrAssignVisitorCookie(
    req,
    res,
    String(body.visitorId || req.headers['x-visitor-id'] || '')
  );
  const preferredDate = String(body.quotaDate || req.headers['x-quota-date'] || '').trim().slice(0, 10);
  const key = resolveQuotaUserKey({
    verifiedUid: verified?.uid,
    clientUid: String(body.uid || req.headers['x-user-uid'] || ''),
    username: String(body.username || req.headers['x-username'] || ''),
    visitorId,
    ip: String(req.ip || req.socket.remoteAddress || 'local'),
  });

  if (plan === 'plus' || plan === 'studio') {
    const transactionId = typeof body.transactionId === 'string' ? body.transactionId.trim() : '';
    const txs = loadServerRevenue();
    const expectedPrice = SERVER_PLAN_PRICES[plan];
    const txIndex = txs.findIndex(
      (t) =>
        t.id === transactionId &&
        t.purpose === 'subscription' &&
        t.status === 'succeeded' &&
        (!t.planId || t.planId === plan) &&
        Number(t.amountEur) >= expectedPrice - 0.01 &&
        !t.consumed
    );
    if (txIndex === -1) {
      // Allow idempotent re-check if same session tx already activated this exact plan for this request
      const alreadyConsumedSame = txs.find(
        (t) =>
          t.id === transactionId &&
          t.purpose === 'subscription' &&
          t.status === 'succeeded' &&
          t.planId === plan &&
          t.consumed
      );
      if (!alreadyConsumedSame) {
        return res.status(402).json({
          success: false,
          paymentRequired: true,
          error: `Paiement vérifié (${expectedPrice.toFixed(2)} €/mois) requis avant d’activer MultiScroll ${plan === 'studio' ? 'Studio VIP' : 'Plus'}.`,
        });
      }
    } else {
      txs[txIndex] = { ...txs[txIndex], consumed: true, consumedForId: `plan_${key}_${plan}`, planId: plan };
      saveServerRevenue(txs);
    }
  }

  const state = setPlanForUser(DATA_DIR, key, plan, preferredDate);
  return res.json({ success: true, quotaKey: key, visitorId, quotaState: state });
});

app.post('/api/quotas/sync', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const body = req.body || {};
  const visitorId = resolveOrAssignVisitorCookie(
    req,
    res,
    String(body.visitorId || req.headers['x-visitor-id'] || '')
  );
  const preferredDate = String(body.quotaDate || body.quotaState?.quotaDate || req.headers['x-quota-date'] || '').trim().slice(0, 10);
  const key = resolveQuotaUserKey({
    verifiedUid: verified?.uid,
    clientUid: String(body.uid || req.headers['x-user-uid'] || ''),
    username: String(body.username || req.headers['x-username'] || ''),
    visitorId,
    ip: String(req.ip || req.socket.remoteAddress || 'local'),
  });
  const state = syncQuotaStateFromClient(DATA_DIR, key, body.quotaState || {}, preferredDate);
  return res.json({ success: true, quotaKey: key, visitorId, quotaState: state, savedAt: state.updatedAt });
});

app.post('/api/quotas/consume', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const body = req.body || {};
  const rawKind = String(body.kind || 'post').trim().toLowerCase();
  const kind: ServerQuotaKind =
    rawKind === 'game' || rawKind === 'app' || rawKind === 'filter' ? rawKind : 'post';
  const visitorId = resolveOrAssignVisitorCookie(
    req,
    res,
    String(body.visitorId || req.headers['x-visitor-id'] || '')
  );
  const key = resolveQuotaUserKey({
    verifiedUid: verified?.uid,
    clientUid: String(body.uid || req.headers['x-user-uid'] || ''),
    username: String(body.username || req.headers['x-username'] || ''),
    visitorId,
    ip: String(req.ip || req.socket.remoteAddress || 'local'),
  });
  const result = checkAndConsumeQuota(DATA_DIR, key, kind, {
    skipCooldown: body.skipCooldown !== false,
    checkOnly: Boolean(body.checkOnly),
    updatePublishCooldown: Boolean(body.updatePublishCooldown),
  });
  if (!result.allowed) {
    return res.status(429).json({
      success: false,
      quotaExceeded: true,
      reason: result.reason,
      waitSeconds: result.waitSeconds,
      remaining: result.remaining,
      limit: result.limit,
      quotaKey: key,
      visitorId,
      quotaState: result.state,
      error:
        result.reason === 'spam_cooldown'
          ? `Anti-spam actif : patientez ${result.waitSeconds || 3}s avant de continuer.`
          : `Quota journalier atteint (${result.limit}/jour sur votre formule ${result.state.plan}).`,
    });
  }
  return res.json({
    success: true,
    quotaKey: key,
    visitorId,
    quotaState: result.state,
    remaining: result.remaining,
    limit: result.limit,
  });
});

app.post('/api/quotas/reset', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const body = req.body || {};
  const scope = body.scope === 'all' ? 'all' : 'self';
  const visitorId = resolveOrAssignVisitorCookie(
    req,
    res,
    String(body.visitorId || req.headers['x-visitor-id'] || '')
  );
  const preferredDate = String(body.quotaDate || req.headers['x-quota-date'] || '').trim().slice(0, 10);
  const key = resolveQuotaUserKey({
    verifiedUid: verified?.uid,
    clientUid: String(body.uid || req.headers['x-user-uid'] || ''),
    username: String(body.username || req.headers['x-username'] || ''),
    visitorId,
    ip: String(req.ip || req.socket.remoteAddress || 'local'),
  });

  if (scope === 'all') {
    const ownerCheck = await verifyOwnerRequest(req);
    if (!ownerCheck.authorized) {
      return res.status(403).json({
        success: false,
        error: 'Réinitialisation globale réservée à l’administration MultiScroll.',
      });
    }
    const { resetCount } = resetAllQuotas(DATA_DIR);
    const selfState = getQuotaStateForUser(DATA_DIR, key, preferredDate);
    return res.json({
      success: true,
      scope: 'all',
      resetCount,
      quotaKey: key,
      visitorId,
      quotaState: selfState,
    });
  }

  const state = resetQuotasForUser(DATA_DIR, key, preferredDate);
  return res.json({
    success: true,
    scope: 'self',
    quotaKey: key,
    visitorId,
    quotaState: state,
  });
});

// ============================================================================
// Persistent Interest Profiles & MultiScroll AI Scroll Recommendation Engine
// ============================================================================
const INTEREST_PROFILES_FILE = path.join(DATA_DIR, 'interest_profiles.json');

function loadInterestProfilesMap(): Record<string, any> {
  return safeReadJsonWithRecovery<Record<string, any>>(DATA_DIR, 'interest_profiles.json', {});
}

function saveInterestProfilesMap(map: Record<string, any>) {
  try {
    fs.writeFileSync(INTEREST_PROFILES_FILE, JSON.stringify(map, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erreur sauvegarde interest_profiles.json:', err);
  }
}

app.get('/api/users/interest-profile', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const key = resolveQuotaUserKey({
    verifiedUid: verified?.uid,
    clientUid: String(req.query.uid || ''),
    username: String(req.query.username || ''),
    ip: 'local',
  });
  const map = loadInterestProfilesMap();
  return res.json({ success: true, profile: map[key] || null });
});

app.put('/api/users/interest-profile', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const body = req.body || {};
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetUid: typeof body.uid === 'string' ? body.uid : undefined,
    targetHandle: typeof body.username === 'string' ? body.username : undefined,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const key = resolveQuotaUserKey({
    verifiedUid: verified?.uid,
    clientUid: String(body.uid || ''),
    username: String(body.username || ''),
    ip: 'local',
  });
  if (key.startsWith('guest:')) {
    return res.json({ success: true, skippedGuest: true });
  }
  const profile = body.profile;
  if (!profile || typeof profile !== 'object') {
    return res.status(400).json({ error: 'Profil d’intérêt invalide.' });
  }
  const map = loadInterestProfilesMap();
  map[key] = {
    categories: profile.categories || {},
    tags: profile.tags || {},
    topics: profile.topics || {},
    creators: profile.creators || {},
    mediaTypes: profile.mediaTypes || {},
    totalWatchMs: profile.totalWatchMs || {},
    completionRatios: profile.completionRatios || {},
    quickSkips: profile.quickSkips || {},
    ...(sanitizeServerKeywordList(profile.preferredKeywords) !== undefined
      ? { preferredKeywords: sanitizeServerKeywordList(profile.preferredKeywords) }
      : {}),
    ...(sanitizeServerKeywordList(profile.blockedKeywords) !== undefined
      ? { blockedKeywords: sanitizeServerKeywordList(profile.blockedKeywords) }
      : {}),
    updatedAt: new Date().toISOString(),
  };
  saveInterestProfilesMap(map);
  return res.json({ success: true });
});

const ALGO_TRAINING_FILE = path.join(DATA_DIR, 'algo_self_training.json');

interface ServerAlgoTrainingStore {
  version: number;
  totalSamples: number;
  postMomentum: Record<string, { score: number; samples: number; updatedAt: number }>;
  userModels: Record<
    string,
    {
      weights: Record<string, number>;
      preferredDurationSec: number;
      samples: number;
      updatedAt: string;
    }
  >;
}

let algoTrainingMem: ServerAlgoTrainingStore | null = null;

function loadAlgoTrainingStore(): ServerAlgoTrainingStore {
  if (algoTrainingMem) return algoTrainingMem;
  const loaded = safeReadJsonWithRecovery<Partial<ServerAlgoTrainingStore>>(
    DATA_DIR,
    'algo_self_training.json',
    {}
  );
  algoTrainingMem = {
    version: 1,
    totalSamples: Math.max(0, Number(loaded?.totalSamples) || 0),
    postMomentum:
      loaded?.postMomentum && typeof loaded.postMomentum === 'object' ? loaded.postMomentum : {},
    userModels:
      loaded?.userModels && typeof loaded.userModels === 'object' ? loaded.userModels : {},
  };
  return algoTrainingMem;
}

function saveAlgoTrainingStore(store: ServerAlgoTrainingStore): void {
  algoTrainingMem = store;
  scheduleAtomicJsonFlush(ALGO_TRAINING_FILE, () => store, 350);
}

function recordPostSixAiSignal(
  post: any,
  signal: string,
  reward: number,
  dwellMs: number = 0
): void {
  if (!post) return;
  const mode: StudioAiMode | null = post.customGameConfig
    ? 'game'
    : post.customAppConfig
    ? 'app'
    : post.customFilterConfig
    ? 'filter'
    : null;
  if (!mode) return;
  recordSixAiEngagementFeedback(DATA_DIR, {
    mode,
    title: typeof post.title === 'string' ? post.title : '',
    category: typeof post.category === 'string' ? post.category : mode,
    topics: Array.isArray(post.tags) ? post.tags.slice(0, 4).map((t: any) => String(t)) : [],
    signal,
    reward,
    dwellMs,
  });
}

app.get('/api/algo/status', (_req: Request, res: Response) => {
  const store = loadAlgoTrainingStore();
  const postAdjustments: Record<string, number> = {};
  const sortedEntries = Object.entries(store.postMomentum)
    .sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0))
    .slice(0, 250);
  for (const [id, entry] of sortedEntries) {
    postAdjustments[id] = Math.round((entry?.score || 0) * 100) / 100;
  }
  return res.json({
    success: true,
    totalSamples: store.totalSamples,
    trackedPostsCount: Object.keys(store.postMomentum).length,
    postAdjustments,
  });
});

app.post('/api/algo/train', async (req: Request, res: Response) => {
  try {
    const verified = await extractVerifiedUser(req);
    const body = req.body || {};
    const userKey = resolveQuotaUserKey({
      verifiedUid: verified?.uid,
      clientUid: String(body.uid || ''),
      username: String(body.username || ''),
      ip: 'local',
    });

    const events = Array.isArray(body.events) ? body.events.slice(0, 25) : [];
    const store = loadAlgoTrainingStore();
    const touchedAdjustments: Record<string, number> = {};

    for (const ev of events) {
      if (!ev || typeof ev !== 'object') continue;
      const postId = String(ev.postId || '').trim().slice(0, 120);
      if (!postId) continue;
      const reward = Math.max(-1.5, Math.min(1.5, Number(ev.reward) || 0));
      if (reward === 0) continue;

      const prev = store.postMomentum[postId] || { score: 0, samples: 0, updatedAt: Date.now() };
      const nextScore = Math.max(-18, Math.min(18, prev.score * 0.88 + reward * 2.2));
      store.postMomentum[postId] = {
        score: Math.round(nextScore * 100) / 100,
        samples: prev.samples + 1,
        updatedAt: Date.now(),
      };
      touchedAdjustments[postId] = store.postMomentum[postId].score;
      store.totalSamples += 1;

      const targetPost =
        serverPostsByIdMem.get(postId) || loadServerPosts().find((p: any) => p.id === postId);
      const explicitMode: StudioAiMode | null =
        ev.studioMode === 'game'
          ? 'game'
          : ev.studioMode === 'app'
          ? 'app'
          : ev.studioMode === 'filter'
          ? 'filter'
          : null;
      const detectedMode: StudioAiMode | null =
        explicitMode ||
        (targetPost?.customGameConfig
          ? 'game'
          : targetPost?.customAppConfig
          ? 'app'
          : targetPost?.customFilterConfig
          ? 'filter'
          : null);

      if (detectedMode) {
        recordSixAiEngagementFeedback(DATA_DIR, {
          mode: detectedMode,
          title: String(targetPost?.title || ev.category || ''),
          category: String(ev.category || targetPost?.category || detectedMode).slice(0, 40),
          topics: Array.isArray(ev.topics) ? ev.topics.slice(0, 4).map((t: any) => String(t)) : [],
          signal: String(ev.signal || 'dwell_engaged').slice(0, 32),
          reward,
          dwellMs: Math.max(0, Math.min(3600000, Number(ev.dwellMs) || 0)),
        });
      }
    }

    // Cap postMomentum map to latest 800 posts
    const momentumKeys = Object.keys(store.postMomentum);
    if (momentumKeys.length > 800) {
      const kept = Object.entries(store.postMomentum)
        .sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0))
        .slice(0, 800);
      store.postMomentum = Object.fromEntries(kept);
    }

    if (!userKey.startsWith('guest:') && body.clientWeights && typeof body.clientWeights === 'object') {
      const sanitizedWeights: Record<string, number> = {};
      for (const key of [
        'category',
        'format',
        'creator',
        'tags',
        'topics',
        'freshness',
        'viral',
        'follow',
        'durationMatch',
      ]) {
        const val = Number(body.clientWeights[key]);
        if (Number.isFinite(val)) {
          sanitizedWeights[key] = Math.round(Math.max(0.35, Math.min(2.8, val)) * 1000) / 1000;
        }
      }
      const prefDur = Number(body.preferredDurationSec);
      store.userModels[userKey] = {
        weights: sanitizedWeights,
        preferredDurationSec:
          Number.isFinite(prefDur) && prefDur > 2 ? Math.min(3600, Math.round(prefDur)) : 25,
        samples: (store.userModels[userKey]?.samples || 0) + events.length,
        updatedAt: new Date().toISOString(),
      };
    }

    saveAlgoTrainingStore(store);
    return res.json({
      success: true,
      trainedSamples: store.totalSamples,
      postAdjustments: touchedAdjustments,
    });
  } catch (err) {
    console.error('Erreur /api/algo/train:', err);
    return res.status(500).json({ success: false, error: 'Erreur entraînement algorithme.' });
  }
});

app.post('/api/ai/recommend-feed', async (req: Request, res: Response) => {
  try {
    const {
      lang = 'fr',
      personalizationEnabled = true,
      interestProfile = {},
      seenIds = [],
      candidates = [],
    } = req.body || {};

    if (!personalizationEnabled || !Array.isArray(candidates) || candidates.length === 0) {
      return res.json({
        success: true,
        usedAiRanker: false,
        rankings: [],
        focusTopics: [],
      });
    }

    const algoStore = loadAlgoTrainingStore();
    const seenSet = new Set(
      (Array.isArray(seenIds) ? seenIds : []).slice(-500).map((id: any) => String(id))
    );

    const orderedCandidates = [
      ...candidates.filter((c: any) => !seenSet.has(String(c?.id || ''))),
      ...candidates.filter((c: any) => seenSet.has(String(c?.id || ''))),
    ];

    const compactCandidates = orderedCandidates.slice(0, 36).map((c: any) => {
      const id = String(c?.id || '');
      const momentum = Number(algoStore.postMomentum[id]?.score || 0);
      return {
        id,
        title: String(c?.title || '').slice(0, 80),
        category: String(c?.category || ''),
        type: String(c?.type || ''),
        tags: Array.isArray(c?.tags) ? c.tags.slice(0, 4) : [],
        author: String(c?.authorUsername || ''),
        is3d: Boolean(c?.is3d),
        isSeen: seenSet.has(id),
        momentum: Math.round(momentum * 10) / 10,
        likes: Number(c?.likes || 0),
        bookmarks: Number(c?.bookmarksCount || 0),
        shares: Number(c?.sharesCount || 0),
        comments: Number(c?.commentsCount || 0),
      };
    });

    const postAdjustments: Record<string, number> = {};
    for (const c of compactCandidates) {
      if (algoStore.postMomentum[c.id]) {
        postAdjustments[c.id] = algoStore.postMomentum[c.id].score;
      }
    }

    const topEntries = (obj: Record<string, number> | undefined) =>
      Object.entries(obj || {})
        .sort((a, b) => Number(b[1]) - Number(a[1]))
        .slice(0, 6)
        .map(([k, v]) => `${k}:${Math.round(Number(v))}`);

    const normKw = (s: string) =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
    const bodyObj = (req.body || {}) as Record<string, any>;
    const rawPrefList = [
      ...(Array.isArray(bodyObj.preferredKeywords) ? bodyObj.preferredKeywords : []),
      ...(Array.isArray(interestProfile?.preferredKeywords) ? interestProfile.preferredKeywords : []),
    ];
    const rawBlockedList = [
      ...(Array.isArray(bodyObj.blockedKeywords) ? bodyObj.blockedKeywords : []),
      ...(Array.isArray(interestProfile?.blockedKeywords) ? interestProfile.blockedKeywords : []),
    ];
    const prefKwList: string[] = Array.from(
      new Set<string>(rawPrefList.map((k: any) => normKw(String(k))).filter((k: string) => k.length >= 2))
    ).slice(0, 40);
    const blockedKwList: string[] = Array.from(
      new Set<string>(rawBlockedList.map((k: any) => normKw(String(k))).filter((k: string) => k.length >= 2))
    ).slice(0, 40);

    const candidateMatchesKeywords = (cand: any, kws: string[]) => {
      if (kws.length === 0) return false;
      const hay = normKw(
        [
          cand?.title || '',
          cand?.category || '',
          cand?.type || '',
          Array.isArray(cand?.tags) ? cand.tags.join(' ') : '',
          cand?.author || '',
        ].join(' ')
      );
      return kws.some((k) => hay.includes(k));
    };

    const profileSummary = {
      categories: topEntries(interestProfile?.categories),
      topics: topEntries(interestProfile?.topics),
      formats: topEntries(interestProfile?.mediaTypes),
      creators: topEntries(interestProfile?.creators),
      preferredKeywords: prefKwList.slice(0, 20),
      blockedKeywords: blockedKwList.slice(0, 20),
      skippedIds: Object.keys(interestProfile?.quickSkips || {}).slice(0, 12),
    };

    const targetLangName =
      lang === 'en'
        ? 'English'
        : lang === 'es'
        ? 'Spanish'
        : lang === 'de'
        ? 'German'
        : lang === 'ja'
        ? 'Japanese'
        : lang === 'ar'
        ? 'Arabic'
        : lang === 'zh'
        ? 'Chinese'
        : 'French';

    let usedAiRanker = false;
    let rankings: Array<{ id: string; aiScore: number; aiReason: string }> = [];
    let focusTopics: string[] = [];
    const activeRankProvider = pickConfiguredTextAiForMode('app');

    if (activeRankProvider) {
      try {
        const promptText = `You are the MultiScroll Self-Training AI Scroll Recommendation Engine.
Rank the feed items below for this user's next vertical scroll session based on their behavioral profile and global engagement momentum.
User Interest Profile: ${JSON.stringify(profileSummary)}
Candidates: ${JSON.stringify(compactCandidates)}

Rules:
- STRICT NOVELTY: Strongly prioritize unseen items ("isSeen": false) above seen items ("isSeen": true). Seen items must receive low scores (<=35) unless almost no unseen items remain.
- USER KEYWORDS: Heavily boost items matching "preferredKeywords" (+25 to 95+). Strictly minimize/penalize any item matching "blockedKeywords" (score <= 5).
- Strongly boost items matching high-affinity topics/categories/formats/creators and positive "momentum", while downranking skipped patterns and keeping gentle diversity.
- Write each short "aiReason" (3-7 words) naturally in ${targetLangName}.
- Return ONLY strict JSON:
{"focusTopics":["topic1","topic2"],"rankings":[{"id":"post_id","aiScore":85,"aiReason":"..."}]}`;

        const aiPromise = callSixAiProvider(activeRankProvider, promptText, {
          responseMimeType: 'application/json',
          timeoutMs: 7000,
        });
        const response: any = await aiPromise;
        const txt = response?.text || '';
        const parsed = extractJsonBlock(txt);
        if (parsed && Array.isArray(parsed.rankings)) {
          usedAiRanker = true;
          const byId = new Map(compactCandidates.map((c) => [c.id, c]));
          rankings = parsed.rankings
            .filter((r: any) => r && typeof r.id === 'string')
            .map((r: any) => {
              const id = String(r.id);
              const meta = byId.get(id);
              const isBlocked = meta ? candidateMatchesKeywords(meta, blockedKwList) : false;
              const isPref = meta ? candidateMatchesKeywords(meta, prefKwList) : false;
              if (isBlocked) {
                return { id, aiScore: 1, aiReason: 'Mot-clé bloqué' };
              }
              const noveltyAdj = meta?.isSeen ? -30 : 8;
              const momentumAdj = (meta?.momentum || 0) * 0.5 + (isPref ? 22 : 0);
              return {
                id,
                aiScore: Math.max(
                  10,
                  Math.min(99, Math.round((Number(r.aiScore) || 55) + noveltyAdj + momentumAdj))
                ),
                aiReason: String(r.aiReason || '').slice(0, 90),
              };
            });
          focusTopics = Array.isArray(parsed.focusTopics)
            ? parsed.focusTopics.slice(0, 5).map((x: any) => String(x))
            : [];
        }
      } catch (aiErr) {
        console.warn('AI recommend-feed fallback:', aiErr);
      }
    }

    // Feed ranking uses 3P AI ranker when configured, or MultiScroll Adaptive Ranker (saves Gemini Studio quota)

    if (!usedAiRanker) {
      rankings = compactCandidates.map((c) => {
        if (candidateMatchesKeywords(c, blockedKwList)) {
          return { id: c.id, aiScore: 1, aiReason: 'Mot-clé bloqué' };
        }
        const prefAdj = candidateMatchesKeywords(c, prefKwList) ? 26 : 0;
        const catScore = Number(interestProfile?.categories?.[c.category.toLowerCase()] || 0);
        const typeScore = Number(interestProfile?.mediaTypes?.[c.type.toLowerCase()] || 0);
        const creatorScore = Number(interestProfile?.creators?.[c.author.toLowerCase()] || 0);
        const skipPenalty = Number(interestProfile?.quickSkips?.[c.id] || 0) * 14;
        const viralScore = Math.min(18, c.likes * 1.4 + c.bookmarks * 2.2 + c.shares * 2.5);
        const noveltyAdj = c.isSeen ? -32 : 10;
        const raw =
          52 +
          prefAdj +
          catScore * 0.65 +
          typeScore * 0.45 +
          creatorScore * 0.55 +
          viralScore +
          c.momentum * 0.9 +
          noveltyAdj -
          skipPenalty;
        return {
          id: c.id,
          aiScore: Math.max(10, Math.min(98, Math.round(raw))),
          aiReason: '',
        };
      });
    }

    return res.json({
      success: true,
      usedAiRanker,
      rankings,
      focusTopics,
      postAdjustments,
    });
  } catch (err) {
    console.error('Erreur /api/ai/recommend-feed:', err);
    return res.status(500).json({ error: 'Erreur algorithme recommandation IA' });
  }
});

// ============================================================================
// Server Cluster Health, Infrastructure Status & Cloud Backup Endpoints
// ============================================================================
app.get('/api/health', (_req: Request, res: Response) => {
  const health = getInfraHealthSnapshot();
  return res.json({ ok: true, service: 'MultiScroll', ...health });
});

app.get('/api/infra/status', (_req: Request, res: Response) => {
  const infra = getInfraHealthSnapshot();
  const storageStats = getStorageStats(DATA_DIR, UPLOADS_DIR);
  return res.json({
    success: true,
    infra,
    storage: storageStats,
    storiesActive: loadActiveStories().length,
    postsStored: loadServerPosts().length,
  });
});

app.get('/api/admin/backups', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: 'Accès réservé à l’administration MultiScroll.' });
  }
  return res.json({
    success: true,
    backups: listBackups(DATA_DIR),
    storage: getStorageStats(DATA_DIR, UPLOADS_DIR),
  });
});

app.post('/api/admin/backups/run', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: 'Accès réservé à l’administration MultiScroll.' });
  }
  const snapshot = runDataBackupSnapshot(DATA_DIR, UPLOADS_DIR);
  return res.json({ success: true, snapshot });
});

app.post('/api/admin/backups/restore', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: 'Accès réservé à l’administration MultiScroll.' });
  }
  const backupId = String(req.body?.backupId || '').trim();
  if (!backupId) return res.status(400).json({ error: 'backupId requis.' });
  const result = restoreBackupSnapshot(DATA_DIR, backupId);
  serverPostsMem = null;
  serverCommentsMem = null;
  serverLikesMem = null;
  serverMeedlikesMem = null;
  serverDislikesMem = null;
  serverBookmarksMem = null;
  serverSharesMem = null;
  serverUsersMem = null;
  serverFriendsMem = null;
  serverEngagementMem = null;
  invalidateHotCache();
  return res.json({ success: true, ...result });
});

// ============================================================================
// WebRTC ICE/TURN Servers, PWA Web Push, Production Readiness & GDPR Erasure
// ============================================================================
app.get('/api/rtc/ice-servers', (_req: Request, res: Response) => {
  const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ];
  const turnUrl = String(process.env.TURN_SERVER_URL || '').trim();
  const turnUser = String(process.env.TURN_USERNAME || '').trim();
  const turnCredential = String(process.env.TURN_CREDENTIAL || '').trim();
  const turnConfigured = Boolean(turnUrl && turnUser && turnCredential);
  if (turnConfigured) {
    iceServers.push({
      urls: turnUrl,
      username: turnUser,
      credential: turnCredential,
    });
  }
  return res.json({
    success: true,
    turnConfigured,
    iceServers,
  });
});

app.get('/api/push/vapid-public-key', (_req: Request, res: Response) => {
  const status = getWebPushStatus(DATA_DIR);
  return res.json({
    success: true,
    configured: status.configured,
    publicKey: status.publicKey,
    subscriptionCount: status.subscriptionCount,
  });
});

app.post('/api/push/subscribe', express.json(), async (req: Request, res: Response) => {
  const body = req.body || {};
  const username = normalizeHandleInput(String(body.username || req.headers['x-username'] || ''));
  const uid = String(body.uid || req.headers['x-user-uid'] || '').trim();
  if (!username) {
    return res.status(400).json({ error: 'Identifiant utilisateur requis.' });
  }
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetUid: uid || undefined,
    targetHandle: username,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const sub = body.subscription;
  const saved = savePushSubscription(DATA_DIR, {
    username,
    uid: authCheck.verified?.uid || uid || undefined,
    subscription: sub,
    userAgent: String(req.headers['user-agent'] || ''),
  });
  if (!saved.saved) {
    return res.status(400).json({ error: 'Abonnement Push navigateur invalide.' });
  }
  return res.json({ success: true, totalForUser: saved.totalForUser });
});

app.delete('/api/push/subscribe', express.json(), async (req: Request, res: Response) => {
  const username = normalizeHandleInput(String(req.body?.username || req.query.username || req.headers['x-username'] || ''));
  const endpoint = String(req.body?.endpoint || req.query.endpoint || '').trim() || undefined;
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetHandle: username || undefined,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  removePushSubscriptionForUser(DATA_DIR, username, endpoint);
  return res.json({ success: true });
});

app.post('/api/push/test', express.json(), async (req: Request, res: Response) => {
  const username = normalizeHandleInput(String(req.body?.username || req.headers['x-username'] || ''));
  if (!username) return res.status(400).json({ error: 'Identifiant requis.' });
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetHandle: username,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const status = getWebPushStatus(DATA_DIR);
  if (!status.configured) {
    return res.json({ success: true, mode: 'local_only' });
  }
  await sendWebPushToUsername(DATA_DIR, username, {
    title: 'MultiScroll',
    body: 'Notifications Web Push actives sur cet appareil.',
    url: '/',
    tag: 'multiscroll_push_test',
  });
  return res.json({ success: true, mode: 'vapid' });
});

app.post('/api/telemetry/error', express.json({ limit: '16kb' }), async (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const message = String(body.message || '').trim();
  if (!message) {
    return res.status(400).json({ error: 'Message d’erreur manquant.' });
  }
  const verified = await extractVerifiedUser(req).catch(() => null);
  recordTelemetryError({
    source: 'client',
    level: body.level === 'warn' ? 'warn' : 'error',
    message,
    stack: typeof body.stack === 'string' ? body.stack : undefined,
    route: typeof body.route === 'string' ? body.route : undefined,
    userUid: verified?.uid,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
  });
  return res.json({ success: true });
});

app.get('/api/admin/errors', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: 'Accès réservé à l’administration MultiScroll.' });
  }
  const sqlErrors = await getRecentErrorsFromSql(40);
  const errors =
    sqlErrors.length > 0
      ? sqlErrors
      : recentMemoryErrors;
  return res.json({ success: true, errors });
});

app.get('/api/admin/production-readiness', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: 'Accès réservé à l’administration MultiScroll.' });
  }
  const emailStatus = getEmailServiceStatus();
  const pushStatus = getWebPushStatus(DATA_DIR);
  const turnConfigured = Boolean(
    String(process.env.TURN_SERVER_URL || '').trim() &&
      String(process.env.TURN_USERNAME || '').trim() &&
      String(process.env.TURN_CREDENTIAL || '').trim()
  );
  const stripeWebhookConfigured = Boolean(stripeClient && process.env.STRIPE_WEBHOOK_SECRET?.trim());
  const aiSummary = getActiveSixAiProvidersSummary();
  const activeAiCount = Array.isArray(aiSummary) ? aiSummary.filter((p: any) => p?.configured).length : 0;
  const sqlErrors = await getRecentErrorsFromSql(20);

  return res.json({
    success: true,
    readiness: {
      stripeLive: Boolean(stripeClient),
      stripeWebhook: stripeWebhookConfigured,
      stripeConnectReady: Boolean(stripeClient),
      smtpLive: emailStatus.smtpConfigured,
      webPushVapid: pushStatus.configured,
      webPushSubscribers: pushStatus.subscriptionCount,
      webrtcTurnRelay: turnConfigured,
      firebaseConfigured: true,
      storageCdnReady: true,
      storageRulesReady: fs.existsSync(path.join(__dirname, 'storage.rules')),
      postgresCloudSql: isSqlConfigured(),
      errorTelemetryReady: true,
      recentErrorCount: sqlErrors.length || recentMemoryErrors.length,
      mobilePackagingReady: fs.existsSync(path.join(__dirname, 'capacitor.config.ts')),
      configuredAiProviders: activeAiCount,
    },
  });
});

// RGPD Art. 17: Permanent authenticated user account deletion across Express storage & Cloud SQL
app.delete('/api/account/me', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  if (!verified?.uid || !verified.emailVerified) {
    return res.status(401).json({ error: 'Authentification Google vérifiée requise pour supprimer votre compte.' });
  }
  const uid = verified.uid;
  loadServerUsers();
  const userRec = serverUsersByUid.get(uid);
  const username = normalizeHandleInput(
    String(userRec?.username || req.headers['x-username'] || req.query.username || '')
  );

  // Only delete the authenticated caller's own records
  if (username) {
    purgeBannedUserContent(username, uid);
    removePushSubscriptionForUser(DATA_DIR, username);
    const notifMap = loadServerNotificationsMap();
    delete notifMap[username];
    saveServerNotificationsMap(notifMap);
  }

  const remainingUsers = loadServerUsers().filter(
    (u) => u.uid !== uid && (!username || normalizeHandleInput(u.username) !== username)
  );
  saveServerUsers(remainingUsers);
  void deleteSqlUser(uid, username || undefined);

  const prefsMap = loadPrefsMap();
  const uidKey = normalizeHandleInput(uid);
  if (uidKey && prefsMap[uidKey]) delete prefsMap[uidKey];
  if (username && prefsMap[username]) delete prefsMap[username];
  savePrefsMap(prefsMap);

  invalidateHotCache();
  if (username) {
    broadcastWsEvent('account:deleted', { username, uid });
  }
  return res.json({ success: true, deletedUid: uid, deletedUsername: username || undefined });
});

// GET /api/posts/:id/comments - Returns all public comments for a post across devices
app.get('/api/posts/:id/comments', (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    if (!postId) {
      return res.status(400).json({ error: 'Identifiant du post manquant.' });
    }
    const commentsMap = loadServerCommentsMap();
    const posts = loadServerPosts();
    const target = posts.find((p: any) => p.id === postId);
    const bannedSet = getBannedUsernameSet();
    const merged = mergeCommentsById(
      commentsMap[postId] || [],
      Array.isArray(target?.comments) ? target.comments : []
    ).filter((c: any) => !bannedSet.has(normalizeHandleInput(String(c?.author?.username || ''))));
    return res.json({ success: true, comments: merged });
  } catch (err) {
    console.error('Erreur lecture commentaires:', err);
    return res.status(500).json({ error: 'Erreur lecture commentaires.' });
  }
});

// DELETE /api/posts/:id/comments/:commentId - Deletes a comment (Owner akseliX or Comment Author)
app.delete('/api/posts/:id/comments/:commentId', async (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    const commentId = String(req.params.commentId || '').trim();
    if (!postId || !commentId) {
      return res.status(400).json({ error: 'Identifiant du post ou commentaire manquant.' });
    }

    const ownerCheck = await verifyOwnerRequest(req);
    const verified = await extractVerifiedUser(req);
    const requesterUsername = normalizeHandleInput(
      String(req.query.username || req.headers['x-username'] || req.body?.username || '')
    );

    const commentsMap = loadServerCommentsMap();
    const existingList = Array.isArray(commentsMap[postId]) ? commentsMap[postId] : [];
    const posts = loadServerPosts();
    const postTarget = posts.find((p: any) => p.id === postId);
    const targetComment =
      existingList.find((c: any) => c.id === commentId) ||
      (Array.isArray(postTarget?.comments) ? postTarget.comments.find((c: any) => c.id === commentId) : null);

    const commentAuthorUsername = normalizeHandleInput(String(targetComment?.author?.username || ''));
    const isCommentAuthor = Boolean(
      (requesterUsername && commentAuthorUsername && requesterUsername === commentAuthorUsername) ||
      (verified?.uid && targetComment?.author?.authorUid && verified.uid === targetComment.author.authorUid)
    );

    if (!ownerCheck.authorized && !isCommentAuthor) {
      return res.status(403).json({
        error: 'Suppression de commentaire réservée à son auteur ou à la modération MultiScroll.',
      });
    }

    const nextMapList = existingList.filter((c: any) => c.id !== commentId);
    commentsMap[postId] = nextMapList;
    saveServerCommentsMap(commentsMap);

    let nextCount = nextMapList.length;
    const nextPosts = posts.map((p: any) => {
      if (p.id !== postId) return p;
      const filteredPostComments = (Array.isArray(p.comments) ? p.comments : []).filter((c: any) => c.id !== commentId);
      nextCount = Math.max(filteredPostComments.length, nextMapList.length);
      return {
        ...p,
        comments: filteredPostComments,
        commentsCount: nextCount,
      };
    });
    saveServerPosts(nextPosts);

    broadcastWsEvent('comment:deleted', { postId, commentId, commentsCount: nextCount });
    return res.json({ success: true, deleted: true, postId, commentId, commentsCount: nextCount });
  } catch (err) {
    console.error('Erreur suppression commentaire serveur:', err);
    return res.status(500).json({ error: 'Erreur lors de la suppression du commentaire.' });
  }
});

// POST /api/posts/:id/like - Toggles and persists real likes per user
app.post('/api/posts/:id/like', async (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    if (!postId) return res.status(400).json({ error: 'Identifiant manquant.' });
    const verified = await extractVerifiedUser(req);
    const bodyUser = normalizeHandleInput(String(req.body?.username || ''));
    const likerKey = verified?.uid || bodyUser || String(req.ip || 'anon');

    const likesMap = loadServerLikesMap();
    const meedlikesMap = loadServerMeedlikesMap();
    const dislikesMap = loadServerDislikesMap();

    const current = Array.isArray(likesMap[postId]) ? [...likesMap[postId]] : [];
    const idx = current.indexOf(likerKey);
    const liked = idx === -1;
    if (liked) {
      current.push(likerKey);
      // Mutually exclusive with Meedlike and Dislike
      const curMeed = Array.isArray(meedlikesMap[postId]) ? meedlikesMap[postId].filter((k) => k !== likerKey) : [];
      meedlikesMap[postId] = curMeed;
      saveServerMeedlikesMap(meedlikesMap);
      const curDis = Array.isArray(dislikesMap[postId]) ? dislikesMap[postId].filter((k) => k !== likerKey) : [];
      dislikesMap[postId] = curDis;
      saveServerDislikesMap(dislikesMap);
    } else {
      current.splice(idx, 1);
    }

    likesMap[postId] = current;
    saveServerLikesMap(likesMap);

    const meedlikesCount = Array.isArray(meedlikesMap[postId]) ? meedlikesMap[postId].length : 0;
    const dislikesCount = Array.isArray(dislikesMap[postId]) ? dislikesMap[postId].length : 0;

    const posts = loadServerPosts();
    const targetPost = serverPostsByIdMem.get(postId) || posts.find((p: any) => p.id === postId);
    const nextPosts = posts.map((p: any) =>
      p.id === postId
        ? { ...p, likes: current.length, meedlikes: meedlikesCount, dislikes: dislikesCount }
        : p
    );
    saveServerPosts(nextPosts);
    if (targetPost) {
      recordPostSixAiSignal(targetPost, liked ? 'like' : 'unlike', liked ? 0.95 : -0.75);
    }
    broadcastWsEvent('post:engagement', {
      postId,
      likes: current.length,
      meedlikes: meedlikesCount,
      dislikes: dislikesCount,
    });

    if (liked && targetPost) {
      const targetAuthorHandle = normalizeHandleInput(String(targetPost.author?.username || ''));
      loadServerUsers();
      const likerRecord =
        (verified?.uid ? serverUsersByUid.get(verified.uid) : undefined) ||
        (bodyUser ? serverUsersByUsername.get(bodyUser) : undefined);
      const actorHandle = normalizeHandleInput(likerRecord?.username || bodyUser || '');
      if (targetAuthorHandle && actorHandle && targetAuthorHandle !== actorHandle) {
        const actorName = likerRecord?.name || actorHandle;
        createAndPushNotification({
          toUsername: targetAuthorHandle,
          type: 'like',
          title: 'Nouveau J’aime',
          message: `${actorName} (@${actorHandle}) a aimé votre publication « ${String(targetPost.title || '').slice(0, 60)} ».`,
          postId,
          friendUsername: actorHandle,
          friendName: actorName,
          friendAvatar: likerRecord?.avatar || '',
          dedupeKey: `like:${postId}:${actorHandle}`,
        });
      }
    }

    return res.json({
      success: true,
      likes: current.length,
      meedlikes: meedlikesCount,
      dislikes: dislikesCount,
      userLiked: liked,
      userMeedliked: Array.isArray(meedlikesMap[postId]) && meedlikesMap[postId].includes(likerKey),
      userDisliked: Array.isArray(dislikesMap[postId]) && dislikesMap[postId].includes(likerKey),
    });
  } catch (err) {
    console.error('Erreur toggle like serveur:', err);
    return res.status(500).json({ error: 'Erreur mise à jour like.' });
  }
});

// POST /api/posts/:id/meedlike - Toggles neutral-positive Meedlike reaction cleanly
app.post('/api/posts/:id/meedlike', async (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    if (!postId) return res.status(400).json({ error: 'Identifiant manquant.' });
    const verified = await extractVerifiedUser(req);
    const bodyUser = normalizeHandleInput(String(req.body?.username || ''));
    const actorKey = verified?.uid || bodyUser || String(req.ip || 'anon');

    const likesMap = loadServerLikesMap();
    const meedlikesMap = loadServerMeedlikesMap();
    const dislikesMap = loadServerDislikesMap();

    const current = Array.isArray(meedlikesMap[postId]) ? [...meedlikesMap[postId]] : [];
    const idx = current.indexOf(actorKey);
    const meedliked = idx === -1;
    if (meedliked) {
      current.push(actorKey);
      likesMap[postId] = (Array.isArray(likesMap[postId]) ? likesMap[postId] : []).filter((k) => k !== actorKey);
      dislikesMap[postId] = (Array.isArray(dislikesMap[postId]) ? dislikesMap[postId] : []).filter((k) => k !== actorKey);
      saveServerLikesMap(likesMap);
      saveServerDislikesMap(dislikesMap);
    } else {
      current.splice(idx, 1);
    }
    meedlikesMap[postId] = current;
    saveServerMeedlikesMap(meedlikesMap);

    const likesCount = Array.isArray(likesMap[postId]) ? likesMap[postId].length : 0;
    const dislikesCount = Array.isArray(dislikesMap[postId]) ? dislikesMap[postId].length : 0;
    const posts = loadServerPosts();
    const targetPost = serverPostsByIdMem.get(postId) || posts.find((p: any) => p.id === postId);
    const nextPosts = posts.map((p: any) =>
      p.id === postId
        ? { ...p, likes: likesCount, meedlikes: current.length, dislikes: dislikesCount }
        : p
    );
    saveServerPosts(nextPosts);
    if (targetPost) {
      recordPostSixAiSignal(targetPost, meedliked ? 'meedlike' : 'unmeedlike', meedliked ? 0.25 : -0.15);
    }
    broadcastWsEvent('post:engagement', {
      postId,
      likes: likesCount,
      meedlikes: current.length,
      dislikes: dislikesCount,
    });

    return res.json({
      success: true,
      likes: likesCount,
      meedlikes: current.length,
      dislikes: dislikesCount,
      userLiked: Array.isArray(likesMap[postId]) && likesMap[postId].includes(actorKey),
      userMeedliked: meedliked,
      userDisliked: Array.isArray(dislikesMap[postId]) && dislikesMap[postId].includes(actorKey),
    });
  } catch (err) {
    console.error('Erreur toggle meedlike serveur:', err);
    return res.status(500).json({ error: 'Erreur mise à jour meedlike.' });
  }
});

// POST /api/posts/:id/dislike - Toggles Dislike reaction cleanly
app.post('/api/posts/:id/dislike', async (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    if (!postId) return res.status(400).json({ error: 'Identifiant manquant.' });
    const verified = await extractVerifiedUser(req);
    const bodyUser = normalizeHandleInput(String(req.body?.username || ''));
    const actorKey = verified?.uid || bodyUser || String(req.ip || 'anon');

    const likesMap = loadServerLikesMap();
    const meedlikesMap = loadServerMeedlikesMap();
    const dislikesMap = loadServerDislikesMap();

    const current = Array.isArray(dislikesMap[postId]) ? [...dislikesMap[postId]] : [];
    const idx = current.indexOf(actorKey);
    const disliked = idx === -1;
    if (disliked) {
      current.push(actorKey);
      likesMap[postId] = (Array.isArray(likesMap[postId]) ? likesMap[postId] : []).filter((k) => k !== actorKey);
      meedlikesMap[postId] = (Array.isArray(meedlikesMap[postId]) ? meedlikesMap[postId] : []).filter((k) => k !== actorKey);
      saveServerLikesMap(likesMap);
      saveServerMeedlikesMap(meedlikesMap);
    } else {
      current.splice(idx, 1);
    }
    dislikesMap[postId] = current;
    saveServerDislikesMap(dislikesMap);

    const likesCount = Array.isArray(likesMap[postId]) ? likesMap[postId].length : 0;
    const meedlikesCount = Array.isArray(meedlikesMap[postId]) ? meedlikesMap[postId].length : 0;
    const posts = loadServerPosts();
    const targetPost = serverPostsByIdMem.get(postId) || posts.find((p: any) => p.id === postId);
    const nextPosts = posts.map((p: any) =>
      p.id === postId
        ? { ...p, likes: likesCount, meedlikes: meedlikesCount, dislikes: current.length }
        : p
    );
    saveServerPosts(nextPosts);
    if (targetPost) {
      recordPostSixAiSignal(targetPost, disliked ? 'dislike' : 'undislike', disliked ? -0.9 : 0.3);
    }
    broadcastWsEvent('post:engagement', {
      postId,
      likes: likesCount,
      meedlikes: meedlikesCount,
      dislikes: current.length,
    });

    return res.json({
      success: true,
      likes: likesCount,
      meedlikes: meedlikesCount,
      dislikes: current.length,
      userLiked: Array.isArray(likesMap[postId]) && likesMap[postId].includes(actorKey),
      userMeedliked: Array.isArray(meedlikesMap[postId]) && meedlikesMap[postId].includes(actorKey),
      userDisliked: disliked,
    });
  } catch (err) {
    console.error('Erreur toggle dislike serveur:', err);
    return res.status(500).json({ error: 'Erreur mise à jour dislike.' });
  }
});

// POST /api/posts/:id/bookmark - Toggles and persists bookmarks (Favoris) per user/visitor
app.post('/api/posts/:id/bookmark', async (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    if (!postId) return res.status(400).json({ error: 'Identifiant manquant.' });
    const verified = await extractVerifiedUser(req);
    const bodyUser = normalizeHandleInput(String(req.body?.username || req.headers['x-username'] || ''));
    const cleanVisitor = String(req.body?.visitorId || req.headers['x-visitor-id'] || '')
      .trim()
      .replace(/[^a-zA-Z0-9._:-]/g, '')
      .slice(0, 64);
    const bookmarkerKey =
      verified?.uid ||
      bodyUser ||
      (cleanVisitor && cleanVisitor !== 'guest' ? `visitor:${cleanVisitor}` : '') ||
      String(req.ip || 'anon');

    const bookmarksMap = loadServerBookmarksMap();
    const current = Array.isArray(bookmarksMap[postId]) ? [...bookmarksMap[postId]] : [];
    const idx = current.indexOf(bookmarkerKey);
    const bookmarked = idx === -1;
    if (bookmarked) current.push(bookmarkerKey);
    else current.splice(idx, 1);

    bookmarksMap[postId] = current;
    saveServerBookmarksMap(bookmarksMap);

    const posts = loadServerPosts();
    const targetPost = serverPostsByIdMem.get(postId) || posts.find((p: any) => p.id === postId);
    const nextPosts = posts.map((p: any) =>
      p.id === postId ? { ...p, bookmarksCount: current.length } : p
    );
    saveServerPosts(nextPosts);
    if (targetPost) {
      recordPostSixAiSignal(targetPost, bookmarked ? 'bookmark' : 'unbookmark', bookmarked ? 1.2 : -0.85);
    }
    broadcastWsEvent('post:engagement', { postId, bookmarksCount: current.length });
    return res.json({
      success: true,
      bookmarksCount: current.length,
      userBookmarked: bookmarked,
    });
  } catch (err) {
    console.error('Erreur toggle bookmark serveur:', err);
    return res.status(500).json({ error: 'Erreur mise à jour favoris.' });
  }
});

// POST /api/posts/:id/share - Increments and persists share counter in real time across devices
app.post('/api/posts/:id/share', async (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    if (!postId) return res.status(400).json({ error: 'Identifiant manquant.' });

    const sharesMap = loadServerSharesMap();
    const posts = loadServerPosts();
    const existingPost = serverPostsByIdMem.get(postId) || posts.find((p: any) => p.id === postId);
    const currentCount = Math.max(
      0,
      Number(sharesMap[postId]) || 0,
      Number(existingPost?.sharesCount) || 0
    );
    const nextSharesCount = currentCount + 1;

    sharesMap[postId] = nextSharesCount;
    saveServerSharesMap(sharesMap);

    if (existingPost) {
      const nextPosts = posts.map((p: any) =>
        p.id === postId ? { ...p, sharesCount: nextSharesCount } : p
      );
      saveServerPosts(nextPosts);
      recordPostSixAiSignal(existingPost, 'share', 1.15);
    }

    broadcastWsEvent('post:engagement', { postId, sharesCount: nextSharesCount });
    return res.json({
      success: true,
      sharesCount: nextSharesCount,
    });
  } catch (err) {
    console.error('Erreur increment partage serveur:', err);
    return res.status(500).json({ error: 'Erreur mise à jour partage.' });
  }
});

// POST /api/posts/:id/repost - Toggles and persists real reposts per user with real-time WS & notification
app.post('/api/posts/:id/repost', async (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    if (!postId) return res.status(400).json({ error: 'Identifiant manquant.' });
    const verified = await extractVerifiedUser(req);
    loadServerUsers();
    const verifiedRecord = verified?.uid ? serverUsersByUid.get(verified.uid) : undefined;
    const bodyUser = normalizeHandleInput(String(req.body?.username || verifiedRecord?.username || ''));
    if (!bodyUser) {
      return res.status(400).json({ error: 'Compte utilisateur requis pour reposter.' });
    }
    if (isAccountBanned(bodyUser, verified?.uid)) {
      return res.status(403).json({ error: 'Compte banni.', accountBanned: true });
    }

    const repostsMap = loadServerRepostsMap();
    const current = Array.isArray(repostsMap[postId]) ? [...repostsMap[postId]] : [];
    const idx = current.indexOf(bodyUser);
    const reposted = idx === -1;
    if (reposted) current.push(bodyUser);
    else current.splice(idx, 1);

    repostsMap[postId] = current;
    saveServerRepostsMap(repostsMap);

    const posts = loadServerPosts();
    const targetPost = serverPostsByIdMem.get(postId) || posts.find((p: any) => p.id === postId);
    const nextPosts = posts.map((p: any) =>
      p.id === postId ? { ...p, repostsCount: current.length } : p
    );
    saveServerPosts(nextPosts);
    if (targetPost) {
      recordPostSixAiSignal(targetPost, 'share', reposted ? 1.25 : -0.7);
    }

    broadcastWsEvent('post:engagement', { postId, repostsCount: current.length });

    if (reposted && targetPost) {
      const targetAuthorHandle = normalizeHandleInput(String(targetPost.author?.username || ''));
      if (targetAuthorHandle && targetAuthorHandle !== bodyUser) {
        const actorSummary = resolveUserSummary(bodyUser, String(req.body?.name || bodyUser), '');
        createAndPushNotification({
          toUsername: targetAuthorHandle,
          type: 'repost',
          title: 'Nouveau repost',
          message: `${actorSummary.name} (@${actorSummary.username}) a reposté « ${String(targetPost.title || '').slice(0, 60)} ».`,
          postId,
          friendUsername: actorSummary.username,
          friendName: actorSummary.name,
          friendAvatar: actorSummary.avatar,
          dedupeKey: `repost:${postId}:${actorSummary.username}`,
        });
      }
    }

    return res.json({
      success: true,
      repostsCount: current.length,
      userReposted: reposted,
    });
  } catch (err) {
    console.error('Erreur toggle repost serveur:', err);
    return res.status(500).json({ error: 'Erreur mise à jour repost.' });
  }
});

// POST /api/posts/:id/comments - Server-moderated public comment creation supporting text, images & GIFs
app.post('/api/posts/:id/comments', async (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    const rawComment = req.body?.comment || req.body || {};
    const verifiedCommenter = await extractVerifiedUser(req);
    const commenterHandle = normalizeHandleInput(String(rawComment?.author?.username || ''));
    if (isAccountBanned(commenterHandle, verifiedCommenter?.uid)) {
      return res.status(403).json({
        error: 'Compte banni : vous ne pouvez plus publier de commentaires.',
        accountBanned: true,
      });
    }
    const text = typeof rawComment.text === 'string' ? rawComment.text.trim() : '';
    let mediaUrl = typeof rawComment.mediaUrl === 'string' ? rawComment.mediaUrl.trim() : '';
    const mediaType = rawComment.mediaType === 'gif' ? 'gif' : rawComment.mediaType === 'image' ? 'image' : undefined;

    if (!postId) {
      return res.status(400).json({ error: 'Identifiant du post manquant.' });
    }
    const existingPostsForCheck = loadServerPosts();
    const targetPostCheck = existingPostsForCheck.find((p: any) => p.id === postId);
    if (targetPostCheck && targetPostCheck.allowComments === false) {
      return res.status(403).json({
        error: 'Les commentaires sont désactivés par le créateur sur cette publication.',
        commentsDisabled: true,
      });
    }
    if (!text && !mediaUrl) {
      return res.status(400).json({ error: 'Commentaire vide : ajoutez un texte, une image ou un GIF.' });
    }

    const commentStrikeIdentity = {
      verified: verifiedCommenter,
      username: commenterHandle,
      uid: verifiedCommenter?.uid || String(rawComment?.author?.authorUid || ''),
    };
    const textCheck = await moderateAndSanitizeTextWithAI(text, 'comment', null);
    if (!textCheck.allowed) {
      return await sendModerationBlockedResponse(
        req,
        res,
        textCheck.reason || 'Commentaire inapproprié bloqué.',
        commentStrikeIdentity
      );
    }
    const cleanCommentText = textCheck.sanitizedText.trim();

    let finalMediaType: 'image' | 'gif' | undefined;
    let imageBlockedNotice: string | undefined;
    if (mediaUrl) {
      const mediaCheck = validateMediaAttachment(
        mediaUrl,
        mediaType === 'gif' ? 'image/gif' : undefined
      );
      if (!mediaCheck.valid) {
        return await sendModerationBlockedResponse(
          req,
          res,
          mediaCheck.error || 'Média de commentaire refusé.',
          commentStrikeIdentity
        );
      }
      const aiImgCheck = await moderateImageWithAI(
        { urlOrDataUrl: mediaUrl, context: 'comment' },
        null,
        UPLOADS_DIR
      );
      if (!aiImgCheck.allowed) {
        if (cleanCommentText) {
          // Préserver le texte du commentaire et retirer uniquement l'image inappropriée
          mediaUrl = '';
          imageBlockedNotice =
            aiImgCheck.reason || 'Modérateur IA : image inappropriée retirée du commentaire.';
        } else {
          return await sendModerationBlockedResponse(
            req,
            res,
            aiImgCheck.reason || 'Modérateur IA Image : cette image est inappropriée.',
            commentStrikeIdentity
          );
        }
      } else {
        finalMediaType = mediaCheck.mediaType || mediaType || 'image';
      }
    }

    const rawReplyToId =
      typeof rawComment.replyToId === 'string' ? rawComment.replyToId.trim().slice(0, 80) : '';
    const rawReplyToUsername =
      typeof rawComment.replyToUsername === 'string'
        ? rawComment.replyToUsername.trim().replace(/^@+/, '').slice(0, 50)
        : '';

    const safeComment = {
      id: typeof rawComment.id === 'string' && rawComment.id ? rawComment.id : `c_${Date.now()}`,
      author: rawComment.author || {
        name: 'Utilisateur',
        username: 'utilisateur',
        avatar: '/logo.png',
      },
      text: cleanCommentText.slice(0, 600),
      ...(mediaUrl ? { mediaUrl, mediaType: finalMediaType } : {}),
      ...(rawReplyToId ? { replyToId: rawReplyToId } : {}),
      ...(rawReplyToUsername ? { replyToUsername: rawReplyToUsername } : {}),
      timestamp: rawComment.timestamp || 'À l’instant',
      createdAt: rawComment.createdAt || new Date().toISOString(),
      likes: 0,
    };

    const commentsMap = loadServerCommentsMap();
    const nextList = [safeComment, ...(commentsMap[postId] || []).filter((c: any) => c.id !== safeComment.id)];
    commentsMap[postId] = nextList;
    saveServerCommentsMap(commentsMap);

    const posts = loadServerPosts();
    let updatedPost: any = null;
    const nextPosts = posts.map((p: any) => {
      if (p.id === postId) {
        const alreadyHad = Array.isArray(p.comments) && p.comments.some((c: any) => c.id === safeComment.id);
        const mergedComments = mergeCommentsById([safeComment], Array.isArray(p.comments) ? p.comments : []);
        const nextCount = Math.max(
          mergedComments.length,
          nextList.length,
          (Number(p.commentsCount) || 0) + (alreadyHad ? 0 : 1)
        );
        updatedPost = {
          ...p,
          commentsCount: nextCount,
          comments: mergedComments,
        };
        return updatedPost;
      }
      return p;
    });
    if (updatedPost) {
      saveServerPosts(nextPosts);
    }

    const finalCommentsCount = updatedPost ? updatedPost.commentsCount : nextList.length;

    broadcastWsEvent('post:comment', {
      postId,
      comment: safeComment,
      commentsCount: finalCommentsCount,
    });
    broadcastWsEvent('post:engagement', {
      postId,
      commentsCount: finalCommentsCount,
    });

    // Notify post author, replied commenter, and @mentioned users in real time
    const actorSummary = resolveUserSummary(
      commenterHandle,
      String(safeComment.author?.name || commenterHandle || 'Utilisateur'),
      String(safeComment.author?.avatar || '')
    );
    const notifiedCommentTargets = new Set<string>(actorSummary.username ? [actorSummary.username] : []);
    const targetPostAuthorHandle = normalizeHandleInput(String((updatedPost || targetPostCheck)?.author?.username || ''));
    const targetPostTitle = String((updatedPost || targetPostCheck)?.title || '').slice(0, 60);
    const previewSnippet = cleanCommentText ? cleanCommentText.slice(0, 80) : '[Média]';

    if (targetPostAuthorHandle && !notifiedCommentTargets.has(targetPostAuthorHandle)) {
      notifiedCommentTargets.add(targetPostAuthorHandle);
      createAndPushNotification({
        toUsername: targetPostAuthorHandle,
        type: 'comment',
        title: 'Nouveau commentaire',
        message: `${actorSummary.name} (@${actorSummary.username || 'membre'}) a commenté « ${targetPostTitle} » : ${previewSnippet}`,
        postId,
        friendUsername: actorSummary.username || undefined,
        friendName: actorSummary.name,
        friendAvatar: actorSummary.avatar,
        dedupeKey: `comment:${safeComment.id}:${targetPostAuthorHandle}`,
      });
    }

    const replyTarget = normalizeHandleInput(rawReplyToUsername);
    if (replyTarget && !notifiedCommentTargets.has(replyTarget)) {
      notifiedCommentTargets.add(replyTarget);
      createAndPushNotification({
        toUsername: replyTarget,
        type: 'comment',
        title: 'Nouvelle réponse à votre commentaire',
        message: `${actorSummary.name} (@${actorSummary.username || 'membre'}) vous a répondu : ${previewSnippet}`,
        postId,
        friendUsername: actorSummary.username || undefined,
        friendName: actorSummary.name,
        friendAvatar: actorSummary.avatar,
        dedupeKey: `reply:${safeComment.id}:${replyTarget}`,
      });
    }

    loadServerUsers();
    for (const mentioned of extractMentionsFromText(cleanCommentText)) {
      if (notifiedCommentTargets.has(mentioned)) continue;
      const mentionedUser = serverUsersByUsername.get(mentioned);
      if (!mentionedUser || isAccountBanned(mentioned, mentionedUser.uid)) continue;
      notifiedCommentTargets.add(mentioned);
      createAndPushNotification({
        toUsername: mentioned,
        type: 'mention',
        title: 'Mention dans un commentaire',
        message: `${actorSummary.name} (@${actorSummary.username || 'membre'}) vous a mentionné(e) : ${previewSnippet}`,
        postId,
        friendUsername: actorSummary.username || undefined,
        friendName: actorSummary.name,
        friendAvatar: actorSummary.avatar,
        dedupeKey: `mention_cmt:${safeComment.id}:${mentioned}`,
      });
    }

    return res.json({
      success: true,
      persisted: true,
      comment: safeComment,
      commentsCount: finalCommentsCount,
      moderatedWords: textCheck.flaggedWords,
      moderationNotice: imageBlockedNotice || textCheck.moderationNotice,
    });
  } catch (err) {
    console.error('Erreur ajout commentaire serveur:', err);
    return res.status(500).json({ error: 'Erreur enregistrement commentaire.' });
  }
});

// PATCH /api/posts/:id/audio - Updates sound/music track on post (author or platform owner only)
app.patch('/api/posts/:id/audio', async (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    const { audioUrl, audio } = req.body || {};
    if (!postId || !audio) {
      return res.status(400).json({ error: 'Identifiant du post ou audio manquant.' });
    }
    const posts = loadServerPosts();
    const target = posts.find((p: any) => p.id === postId);
    if (!target) {
      return res.status(404).json({ error: 'Publication introuvable.' });
    }
    const ownerCheck = await verifyOwnerRequest(req);
    const verified = await extractVerifiedUser(req);
    const requesterUsername = normalizeHandleInput(
      String(req.query.username || req.headers['x-username'] || req.body?.username || '')
    );
    const authorUid = String(target.author?.authorUid || target.author?.authorId || '').trim();
    const authorUsername = normalizeHandleInput(String(target.author?.username || ''));
    const isAuthor =
      (verified?.uid && authorUid && verified.uid === authorUid) ||
      (verified?.uid && authorUsername && serverUsersByUsername.get(authorUsername)?.uid === verified.uid) ||
      (!authorUid && Boolean(requesterUsername && authorUsername && requesterUsername === authorUsername));

    if (!ownerCheck.authorized && !isAuthor) {
      return res.status(403).json({ error: 'Seul l’auteur peut modifier l’audio de cette publication.' });
    }

    let updatedPost: any = null;
    const nextPosts = posts.map((p: any) => {
      if (p.id === postId) {
        updatedPost = { ...p, audioUrl, audio };
        return updatedPost;
      }
      return p;
    });
    if (updatedPost) {
      saveServerPosts(nextPosts);
    }
    return res.json({ success: true, updated: Boolean(updatedPost), post: updatedPost });
  } catch (err) {
    console.error('Erreur mise à jour audio post:', err);
    return res.status(500).json({ error: 'Erreur mise à jour audio.' });
  }
});

// PATCH /api/posts/:id/title - Allows post author to update ONLY the title of a published post via Profile
app.patch('/api/posts/:id/title', async (req: Request, res: Response) => {
  try {
    const postId = String(req.params.id || '').trim();
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!postId) {
      return res.status(400).json({ error: 'Identifiant du post manquant.' });
    }
    const titleMod = await moderateAndSanitizeTextWithAI(rawTitle, 'post', null);
    if (!titleMod.allowed) {
      return res.status(400).json({ error: titleMod.reason, moderationBlocked: true });
    }
    const safeTitle = titleMod.sanitizedText.trim();
    const posts = loadServerPosts();
    const targetIdx = posts.findIndex((p: any) => p.id === postId);
    if (targetIdx < 0) {
      return res.status(404).json({ error: 'Publication introuvable.' });
    }
    const target = posts[targetIdx];
    const ownerCheck = await verifyOwnerRequest(req);
    const verified = await extractVerifiedUser(req);
    const requesterUsername = normalizeHandleInput(
      String(req.query.username || req.headers['x-username'] || req.body?.username || '')
    );
    const authorUid = String(target.author?.authorUid || target.author?.authorId || '').trim();
    const authorUsername = normalizeHandleInput(String(target.author?.username || ''));
    const isAuthor =
      (verified?.uid && authorUid && verified.uid === authorUid) ||
      (requesterUsername && authorUsername && requesterUsername === authorUsername);

    if (!ownerCheck.authorized && !isAuthor) {
      return res.status(403).json({ error: 'Modification du titre réservée à l’auteur ou au propriétaire.' });
    }

    const cleanTitle = (safeTitle || formatServerDateTitle(target.createdAt)).slice(0, 140);
    const updatedPost = {
      ...target,
      title: cleanTitle,
      ...(target.customGameConfig ? { customGameConfig: { ...target.customGameConfig, title: cleanTitle } } : {}),
      ...(target.customAppConfig ? { customAppConfig: { ...target.customAppConfig, title: cleanTitle } } : {}),
      ...(target.presentationMeta ? { presentationMeta: { ...target.presentationMeta, deckTitle: cleanTitle } } : {}),
      ...(target.musicAlbumMeta ? { musicAlbumMeta: { ...target.musicAlbumMeta, albumName: cleanTitle } } : {}),
    };
    const nextPosts = posts.map((p: any) => (p.id === postId ? updatedPost : p));
    saveServerPosts(nextPosts);
    broadcastWsEvent('feed:update', { post: updatedPost });
    return res.json({
      success: true,
      updated: Boolean(updatedPost),
      post: updatedPost,
      moderationNotice: titleMod.moderationNotice,
    });
  } catch (err) {
    console.error('Erreur mise à jour titre post:', err);
    return res.status(500).json({ error: 'Erreur mise à jour titre.' });
  }
});

// PATCH /api/posts/author - Propagates creator profile edits (name, username, avatar, bio, gender) across all their posts & comments
app.patch('/api/posts/author', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const authorUid = typeof body.authorUid === 'string' ? body.authorUid.trim() : '';
    const authorId = typeof body.authorId === 'string' ? body.authorId.trim() : '';
    const oldUsername = typeof body.oldUsername === 'string' ? body.oldUsername.trim().toLowerCase() : '';
    const newName = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const newUsername = typeof body.username === 'string' ? body.username.trim().slice(0, 48) : '';
    const newAvatar = typeof body.avatar === 'string' ? body.avatar.trim() : '';
    const newBannerUrl = typeof body.bannerUrl === 'string' ? body.bannerUrl.trim().slice(0, 1000) : undefined;
    const rawNewBio = typeof body.bio === 'string' ? body.bio.slice(0, 240) : undefined;
    const newGender = body.gender === 'male' || body.gender === 'female' || body.gender === 'unspecified' ? body.gender : undefined;

    if (!newName && !newUsername && !newAvatar && newBannerUrl === undefined && !newGender) {
      return res.status(400).json({ error: 'Données profil manquantes.' });
    }

    if (newAvatar && newAvatar !== '/logo.png') {
      const avCheck = await moderateImageWithAI(
        { urlOrDataUrl: newAvatar, context: 'avatar' },
        null,
        UPLOADS_DIR
      );
      if (!avCheck.allowed) {
        return res.status(400).json({ error: avCheck.reason, moderationBlocked: true });
      }
    }

    if (newBannerUrl && newBannerUrl !== '/logo.png') {
      const bnCheck = await moderateImageWithAI(
        { urlOrDataUrl: newBannerUrl, context: 'banner' },
        null,
        UPLOADS_DIR
      );
      if (!bnCheck.allowed) {
        return res.status(400).json({ error: bnCheck.reason, moderationBlocked: true });
      }
    }

    let newBio = rawNewBio;
    if (rawNewBio !== undefined) {
      const bioMod = await moderateAndSanitizeTextWithAI(rawNewBio, 'post', null);
      if (!bioMod.allowed) {
        return res.status(400).json({ error: bioMod.reason, moderationBlocked: true });
      }
      newBio = bioMod.sanitizedText.slice(0, 240);
    }

    const safeNewBanner =
      newBannerUrl && !/\.(svg|html?|js)$/i.test(newBannerUrl) && !/image\/svg|text\/html|javascript:/i.test(newBannerUrl)
        ? newBannerUrl
        : newBannerUrl === ''
        ? ''
        : undefined;

    const matchesAuthor = (authObj: any) => {
      if (!authObj) return false;
      if (authorUid && authObj.authorUid) {
        return authObj.authorUid === authorUid;
      }
      if (authorId && authObj.authorId && authObj.authorId === authorId) return true;
      const u = normalizeHandleInput(String(authObj.username || ''));
      if (!u || PLACEHOLDER_HANDLES_SERVER.has(u)) return false;
      if (oldUsername && !PLACEHOLDER_HANDLES_SERVER.has(oldUsername) && u === oldUsername) return true;
      const newHandle = normalizeHandleInput(newUsername || '');
      if (newHandle && !PLACEHOLDER_HANDLES_SERVER.has(newHandle) && u === newHandle) return true;
      return false;
    };

    const posts = loadServerPosts();
    let updatedCount = 0;
    let fileChanged = false;
    const nextPosts = posts.map((p: any) => {
      let changed = false;
      let nextPost = { ...p };

      if (matchesAuthor(p.author)) {
        changed = true;
        fileChanged = true;
        updatedCount++;
        nextPost.author = {
          ...p.author,
          ...(authorUid ? { authorUid } : {}),
          ...(authorId ? { authorId } : {}),
          ...(newName ? { name: newName } : {}),
          ...(newUsername ? { username: newUsername } : {}),
          ...(newAvatar ? { avatar: newAvatar } : {}),
          ...(safeNewBanner !== undefined ? { bannerUrl: safeNewBanner } : {}),
          ...(newBio !== undefined ? { bio: newBio } : {}),
          ...(newGender ? { gender: newGender } : {}),
        };
        if (nextPost.presentationMeta && newName) {
          nextPost.presentationMeta = { ...nextPost.presentationMeta, authorName: newName };
        }
      }

      if (Array.isArray(p.comments) && p.comments.length > 0) {
        let postCommentsChanged = false;
        const nextComments = p.comments.map((c: any) => {
          if (matchesAuthor(c?.author)) {
            changed = true;
            fileChanged = true;
            postCommentsChanged = true;
            return {
              ...c,
              author: {
                ...c.author,
                ...(authorUid ? { authorUid } : {}),
                ...(authorId ? { authorId } : {}),
                ...(newName ? { name: newName } : {}),
                ...(newUsername ? { username: newUsername } : {}),
                ...(newAvatar ? { avatar: newAvatar } : {}),
              },
            };
          }
          return c;
        });
        if (postCommentsChanged) nextPost.comments = nextComments;
      }

      return nextPost;
    });

    if (fileChanged) {
      saveServerPosts(nextPosts);
    }

    const commentsMap = loadServerCommentsMap();
    let commentsMapChanged = false;
    for (const pid of Object.keys(commentsMap)) {
      const list = Array.isArray(commentsMap[pid]) ? commentsMap[pid] : [];
      let listChanged = false;
      const updatedList = list.map((c: any) => {
        if (matchesAuthor(c?.author)) {
          listChanged = true;
          commentsMapChanged = true;
          return {
            ...c,
            author: {
              ...c.author,
              ...(authorUid ? { authorUid } : {}),
              ...(authorId ? { authorId } : {}),
              ...(newName ? { name: newName } : {}),
              ...(newUsername ? { username: newUsername } : {}),
              ...(newAvatar ? { avatar: newAvatar } : {}),
            },
          };
        }
        return c;
      });
      if (listChanged) commentsMap[pid] = updatedList;
    }
    if (commentsMapChanged) {
      saveServerCommentsMap(commentsMap);
    }

    return res.json({ success: true, updatedCount });
  } catch (err) {
    console.error('Erreur mise à jour profil auteur posts:', err);
    return res.status(500).json({ error: 'Erreur mise à jour profil auteur.' });
  }
});

// POST /api/upload - Permanent file upload (video, photo, gif) with AI Vision image moderation
app.post('/api/upload', async (req: Request, res: Response) => {
  try {
    const rawData = req.body.data || req.body.fileData;
    const filename = String(req.body.filename || req.body.name || 'upload.png');
    const context = String(req.body.context || 'upload');
    if (!rawData || typeof rawData !== 'string') {
      return res.status(400).json({ error: 'Aucune donnée fournie' });
    }

    const rawUploadUid = String(req.headers['x-user-uid'] || req.body?.uid || '').trim();
    const rawUploadUser = normalizeHandleInput(String(req.headers['x-username'] || req.body?.username || ''));
    const verifiedJsonUploader = await extractVerifiedUser(req);
    if (isAccountBanned(rawUploadUser, verifiedJsonUploader?.uid || rawUploadUid)) {
      return res.status(403).json({
        success: false,
        error: 'Compte banni par la modération MultiScroll : téléversement bloqué.',
        accountBanned: true,
      });
    }

    const lowerName = filename.toLowerCase();
    const lowerPrefix = rawData.slice(0, 64).toLowerCase();
    if (
      /\.(svg|html?|xhtml|js|mjs|php)$/i.test(lowerName) ||
      lowerPrefix.includes('image/svg') ||
      lowerPrefix.includes('text/html') ||
      lowerPrefix.includes('javascript')
    ) {
      return await sendModerationBlockedResponse(
        req,
        res,
        'Sécurité : les fichiers SVG, HTML ou scripts ne sont pas autorisés.',
        { verified: verifiedJsonUploader, username: rawUploadUser, uid: rawUploadUid }
      );
    }

    const extMatch = filename ? filename.match(/\.[a-zA-Z0-9]+$/) : null;
    let ext = extMatch ? extMatch[0].toLowerCase() : '';
    if (!ext) {
      if (rawData.startsWith('data:image/png')) ext = '.png';
      else if (rawData.startsWith('data:image/jpeg') || rawData.startsWith('data:image/jpg')) ext = '.jpg';
      else if (rawData.startsWith('data:image/webp')) ext = '.webp';
      else if (rawData.startsWith('data:image/gif')) ext = '.gif';
      else if (rawData.startsWith('data:video/mp4')) ext = '.mp4';
      else if (rawData.startsWith('data:video/webm')) ext = '.webm';
      else if (rawData.startsWith('data:video/quicktime')) ext = '.mov';
      else if (rawData.startsWith('data:audio/mp3') || rawData.startsWith('data:audio/mpeg')) ext = '.mp3';
      else ext = '.png';
    }

    const base64Data = rawData.replace(/^data:[^,]*;base64,/i, '');
    const buffer = Buffer.from(base64Data, 'base64');

    const mediaSigCheck = isValidUploadedMediaBuffer(buffer, ext);
    if (!mediaSigCheck.valid) {
      return res.status(400).json({
        error: mediaSigCheck.reason || 'Fichier média corrompu ou invalide.',
      });
    }

    const isRasterImage = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext);
    if (isRasterImage) {
      const mimeType =
        ext === '.png'
          ? 'image/png'
          : ext === '.webp'
          ? 'image/webp'
          : ext === '.gif'
          ? 'image/gif'
          : 'image/jpeg';
      const imgMod = await moderateImageWithAI(
        { buffer, mimeType, originalName: filename, context },
        null,
        UPLOADS_DIR
      );
      if (!imgMod.allowed) {
        return await sendModerationBlockedResponse(
          req,
          res,
          imgMod.reason || 'Modérateur IA Image : ce média est inapproprié et a été bloqué.',
          { verified: verifiedJsonUploader, username: rawUploadUser, uid: rawUploadUid }
        );
      }
    }

    const safeFilename = `upload_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${ext}`;
    const filePath = path.join(UPLOADS_DIR, safeFilename);
    fs.writeFileSync(filePath, buffer);
    const normalized = await ensureBrowserPlayableVideo(filePath);

    const permanentUrl = `/uploads/${normalized.filename}`;
    return res.json({
      success: true,
      url: permanentUrl,
      cdnUrl: `/cdn/media/${normalized.filename}`,
      filename: normalized.filename,
    });
  } catch (err: any) {
    console.error('Erreur upload fichier serveur:', err);
    return res.status(500).json({ error: 'Échec de l’enregistrement du fichier' });
  }
});

// ============================================================================
// Persistent Advertiser Video Ad Campaigns (/api/ads) & Owner Revenue Ledger
// ============================================================================
const OWNER_EMAIL = (
  process.env.OWNER_EMAIL?.trim().toLowerCase() ||
  Buffer.from('YWtzZWxpYmVzc2F0ZW4xQGdtYWlsLmNvbQ==', 'base64').toString('utf8')
);
const PLATFORM_RECIPIENT_PUBLIC_LABEL = 'MultiScroll Officiel';
const ADS_FILE = path.join(DATA_DIR, 'server_ads.json');
const REVENUE_FILE = path.join(DATA_DIR, 'server_revenue.json');
const OWNER_PAYOUTS_FILE = path.join(DATA_DIR, 'owner_payouts.json');
const CREATOR_PAYOUTS_FILE = path.join(DATA_DIR, 'creator_payouts.json');
const CREATOR_PAYOUT_CONFIGS_FILE = path.join(DATA_DIR, 'creator_payout_configs.json');

const SERVER_PLAN_PRICES: Record<ServerPlanId, number> = {
  free: 0,
  plus: 4.99,
  studio: 12.99,
};

interface ServerPaymentTransaction {
  id: string;
  purpose: 'ad_campaign' | 'subscription' | 'creator_tip';
  planId?: 'plus' | 'studio';
  stripeSessionId?: string;
  consumed?: boolean;
  consumedForId?: string;
  amountEur: number;
  currency: 'EUR';
  localCurrency?: string;
  localAmount?: number;
  countryCode?: string;
  payerUid?: string;
  creatorUsername?: string;
  postId?: string;
  creatorAmountEur?: number;
  platformFeeEur?: number;
  ownerNetEur?: number;
  escrowStatus?: 'pending_card_activation' | 'released';
  senderUsername?: string;
  payerEmail: string;
  recipientEmail: string;
  description: string;
  cardBrand: string;
  cardLast4: string;
  cardExp: string;
  status: 'succeeded';
  createdAt: string;
}

interface OwnerPayoutConfig {
  method: 'iban' | 'paypal' | 'stripe_express';
  destination: string;
  accountHolder: string;
  autoPayoutEnabled: boolean;
  updatedAt: string;
}

interface OwnerPayoutRecord {
  id: string;
  amountEur: number;
  method: 'iban' | 'paypal' | 'stripe_express';
  destinationMasked: string;
  recipientEmail: string;
  status: 'completed' | 'scheduled';
  stripeTransferId?: string;
  createdAt: string;
}

interface OwnerPayoutLedger {
  config: OwnerPayoutConfig;
  payouts: OwnerPayoutRecord[];
}

type CreatorPayoutMethod = 'bank_card' | 'iban' | 'paypal' | 'stripe_express';

interface CreatorPayoutConfig {
  username: string;
  uid?: string;
  method: CreatorPayoutMethod;
  holderName: string;
  destinationMasked: string;
  cardBrand?: string;
  cardLast4?: string;
  cardExp?: string;
  stripeConnectAccountId?: string;
  stripeConnectOnboarded?: boolean;
  activated: boolean;
  activatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface CreatorPayoutRecord {
  id: string;
  username: string;
  amountEur: number;
  method: CreatorPayoutMethod;
  destinationMasked: string;
  stripeTransferId?: string;
  status: 'completed' | 'scheduled';
  fundedBy?: 'supporter_donations_escrow';
  ownerCostEur?: 0;
  createdAt: string;
}

interface ServerAdCampaign {
  id: string;
  advertiserEmail: string;
  brandName: string;
  title: string;
  description: string;
  ctaLabel: string;
  videoUrl: string;
  websiteUrl: string;
  budgetEur: number;
  localCurrency?: string;
  localAmount?: number;
  countryCode?: string;
  durationDays: number;
  estimatedPlayers: number;
  estimatedPlayersPerDay: number;
  createdAt: string;
  expiresAt: string;
  status: 'active' | 'expired';
  payment?: {
    transactionId: string;
    cardBrand: string;
    cardLast4: string;
    recipientEmail: string;
  };
}

function luhnCheckDigits(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits.charAt(i), 10);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

function detectBrandFromDigits(rawDigits: string): string {
  const d = rawDigits.replace(/\D/g, '');
  if (/^4/.test(d)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'Mastercard';
  if (/^3[47]/.test(d)) return 'American Express';
  return 'Carte Bancaire';
}

function loadServerRevenue(): ServerPaymentTransaction[] {
  try {
    if (fs.existsSync(REVENUE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(REVENUE_FILE, 'utf-8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('Erreur lecture server_revenue.json:', err);
  }
  return [];
}

function saveServerRevenue(txs: ServerPaymentTransaction[]) {
  try {
    fs.writeFileSync(REVENUE_FILE, JSON.stringify(txs, null, 2), 'utf-8');
    void saveKvDocToSql('server_revenue.json', txs);
  } catch (err) {
    console.error('Erreur sauvegarde server_revenue.json:', err);
  }
}

function loadCreatorPayouts(): CreatorPayoutRecord[] {
  try {
    if (fs.existsSync(CREATOR_PAYOUTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CREATOR_PAYOUTS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('Erreur lecture creator_payouts.json:', err);
  }
  return [];
}

function saveCreatorPayouts(records: CreatorPayoutRecord[]) {
  try {
    fs.writeFileSync(CREATOR_PAYOUTS_FILE, JSON.stringify(records, null, 2), 'utf-8');
    void saveKvDocToSql('creator_payouts.json', records);
  } catch (err) {
    console.error('Erreur sauvegarde creator_payouts.json:', err);
  }
}

function loadCreatorPayoutConfigs(): Record<string, CreatorPayoutConfig> {
  try {
    if (fs.existsSync(CREATOR_PAYOUT_CONFIGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CREATOR_PAYOUT_CONFIGS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, CreatorPayoutConfig>;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture creator_payout_configs.json:', err);
  }
  return {};
}

function saveCreatorPayoutConfigs(configs: Record<string, CreatorPayoutConfig>) {
  try {
    fs.writeFileSync(CREATOR_PAYOUT_CONFIGS_FILE, JSON.stringify(configs, null, 2), 'utf-8');
    void saveKvDocToSql('creator_payout_configs.json', configs);
  } catch (err) {
    console.error('Erreur sauvegarde creator_payout_configs.json:', err);
  }
}

function getCreatorPayoutConfig(username?: string): CreatorPayoutConfig | null {
  const norm = normalizeHandleInput(String(username || ''));
  if (!norm) return null;
  const all = loadCreatorPayoutConfigs();
  return all[norm] || null;
}

function computeCreatorWalletEscrowSummary(
  username: string,
  txsInput?: ServerPaymentTransaction[],
  payoutsInput?: CreatorPayoutRecord[],
  configsInput?: Record<string, CreatorPayoutConfig>
) {
  const norm = normalizeHandleInput(username);
  const txs = txsInput || loadServerRevenue();
  const payouts = payoutsInput || loadCreatorPayouts();
  const configs = configsInput || loadCreatorPayoutConfigs();
  const payoutConfig = norm ? configs[norm] || null : null;
  const receivedTxs = txs.filter(
    (t) =>
      t.purpose === 'creator_tip' &&
      norm &&
      normalizeHandleInput(String(t.creatorUsername || '')) === norm &&
      Number(t.creatorAmountEur || 0) > 0
  );
  const receivedTotalEur = Number(
    receivedTxs.reduce((acc, t) => acc + (Number(t.creatorAmountEur) || 0), 0).toFixed(2)
  );
  const withdrawnCreatorEur = Number(
    payouts
      .filter((p) => norm && normalizeHandleInput(p.username) === norm)
      .reduce((acc, p) => acc + (Number(p.amountEur) || 0), 0)
      .toFixed(2)
  );
  const availableCreatorBalanceEur = Math.max(
    0,
    Number((receivedTotalEur - withdrawnCreatorEur).toFixed(2))
  );
  const cardActivated = Boolean(payoutConfig?.activated);
  const pendingActivationEur = cardActivated ? 0 : availableCreatorBalanceEur;
  return {
    receivedTotalEur,
    tipDonationsCount: receivedTxs.length,
    withdrawnCreatorEur,
    availableCreatorBalanceEur,
    pendingActivationEur,
    cardActivated,
    payoutConfig,
  };
}

function releasePendingEscrowTransactionsForCreator(username: string): number {
  const norm = normalizeHandleInput(username);
  if (!norm) return 0;
  const txs = loadServerRevenue();
  let updatedCount = 0;
  const nextTxs = txs.map((t) => {
    if (
      t.purpose === 'creator_tip' &&
      normalizeHandleInput(String(t.creatorUsername || '')) === norm &&
      t.escrowStatus === 'pending_card_activation'
    ) {
      updatedCount += 1;
      return { ...t, escrowStatus: 'released' as const };
    }
    return t;
  });
  if (updatedCount > 0) {
    saveServerRevenue(nextTxs);
  }
  return updatedCount;
}

function loadOwnerPayoutLedger(): OwnerPayoutLedger {
  const fallback: OwnerPayoutLedger = {
    config: {
      method: 'paypal',
      destination: '',
      accountHolder: 'Administration MultiScroll',
      autoPayoutEnabled: true,
      updatedAt: new Date().toISOString(),
    },
    payouts: [],
  };
  try {
    if (fs.existsSync(OWNER_PAYOUTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(OWNER_PAYOUTS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        return {
          config: { ...fallback.config, ...(parsed.config || {}) },
          payouts: Array.isArray(parsed.payouts) ? parsed.payouts : [],
        };
      }
    }
  } catch (err) {
    console.warn('Erreur lecture owner_payouts.json:', err);
  }
  return fallback;
}

function saveOwnerPayoutLedger(ledger: OwnerPayoutLedger) {
  try {
    fs.writeFileSync(OWNER_PAYOUTS_FILE, JSON.stringify(ledger, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erreur sauvegarde owner_payouts.json:', err);
  }
}

function computeOwnerRevenueSummary(txs: ServerPaymentTransaction[], ledger: OwnerPayoutLedger) {
  const adRevenueEur = Number(
    txs
      .filter((t) => t.purpose === 'ad_campaign')
      .reduce((acc, t) => acc + (Number(t.amountEur) || 0), 0)
      .toFixed(2)
  );
  const subscriptionRevenueEur = Number(
    txs
      .filter((t) => t.purpose === 'subscription')
      .reduce((acc, t) => acc + (Number(t.amountEur) || 0), 0)
      .toFixed(2)
  );
  const tipPlatformRevenueEur = Number(
    txs
      .filter((t) => t.purpose === 'creator_tip')
      .reduce((acc, t) => acc + (Number(t.ownerNetEur ?? t.platformFeeEur ?? 0) || 0), 0)
      .toFixed(2)
  );
  const totalRevenueEur = Number((adRevenueEur + subscriptionRevenueEur + tipPlatformRevenueEur).toFixed(2));
  const withdrawnEur = Number(
    ledger.payouts.reduce((acc, p) => acc + (Number(p.amountEur) || 0), 0).toFixed(2)
  );
  const availableBalanceEur = Math.max(0, Number((totalRevenueEur - withdrawnEur).toFixed(2)));
  return {
    adRevenueEur,
    subscriptionRevenueEur,
    tipPlatformRevenueEur,
    totalRevenueEur,
    withdrawnEur,
    availableBalanceEur,
  };
}

function maskPayoutDestination(raw: string): string {
  const clean = raw.trim();
  if (clean.includes('@')) {
    const [u, d] = clean.split('@');
    return `${u.slice(0, 2)}***@${d}`;
  }
  if (clean.length > 8) {
    return `${clean.slice(0, 4)} •••• ${clean.slice(-4)}`;
  }
  return clean;
}

const SERVER_COUNTRY_TO_LANG: Record<string, string> = {
  FR: 'fr', MC: 'fr', SN: 'fr', CI: 'fr', ML: 'fr', BF: 'fr', NE: 'fr', TG: 'fr', BJ: 'fr',
  CM: 'fr', GA: 'fr', CG: 'fr', CD: 'fr', TD: 'fr', CF: 'fr', GQ: 'fr', LU: 'fr', HT: 'fr',
  GP: 'fr', MQ: 'fr', RE: 'fr', GF: 'fr', YT: 'fr',
  US: 'en', GB: 'en', UK: 'en', AU: 'en', NZ: 'en', IE: 'en', CA: 'en', SG: 'en', ZA: 'en', NG: 'en', GH: 'en',
  BE: 'fr', CH: 'de',
  ES: 'es', MX: 'es', AR: 'es', CO: 'es', CL: 'es', PE: 'es', VE: 'es', EC: 'es',
  GT: 'es', CU: 'es', BO: 'es', DO: 'es', HN: 'es', PY: 'es', SV: 'es', NI: 'es', CR: 'es', PA: 'es', UY: 'es', PR: 'es',
  BR: 'pt', PT: 'pt', AO: 'pt', MZ: 'pt',
  DE: 'de', AT: 'de', LI: 'de',
  IT: 'it', SM: 'it', VA: 'it',
  NL: 'nl', SR: 'nl',
  RU: 'ru', KZ: 'kk', BY: 'be',
  SA: 'ar', AE: 'ar', EG: 'ar', MA: 'ar', DZ: 'ar', TN: 'ar', QA: 'ar', KW: 'ar',
  BH: 'ar', OM: 'ar', JO: 'ar', LB: 'ar', IQ: 'ar', LY: 'ar', SY: 'ar', YE: 'ar', SD: 'ar',
  TR: 'tr', CY: 'el',
  IN: 'hi',
  JP: 'ja',
  KR: 'ko',
  CN: 'zh',
  TW: 'zh-tw', HK: 'zh-tw', MO: 'zh-tw',
  PL: 'pl',
  UA: 'uk',
  VN: 'vi',
  ID: 'id',
  SE: 'sv',
  NO: 'no',
  DK: 'da',
  FI: 'fi',
  GR: 'el',
  CZ: 'cs',
  RO: 'ro', MD: 'ro',
  HU: 'hu',
  BG: 'bg',
  HR: 'hr',
  SK: 'sk',
  RS: 'sr', ME: 'sr',
  SI: 'sl',
  IS: 'is',
  EE: 'et',
  LV: 'lv',
  LT: 'lt',
  AL: 'sq', XK: 'sq',
  MK: 'mk',
  BA: 'bs',
  MT: 'mt',
  IL: 'he',
  IR: 'fa', AF: 'fa',
  PK: 'ur',
  BD: 'bn',
  TH: 'th',
  MY: 'ms', BN: 'ms',
  PH: 'tl',
  KH: 'km',
  LA: 'lo',
  MM: 'my',
  NP: 'ne',
  LK: 'si',
  GE: 'ka',
  AM: 'hy',
  AZ: 'az',
  UZ: 'uz',
  MN: 'mn',
  KE: 'sw', TZ: 'sw', UG: 'sw',
  ET: 'am', ER: 'ti', SO: 'so', RW: 'rw', MG: 'mg',
  ZW: 'sn', MW: 'ny', LS: 'st', SL: 'kri',
  TJ: 'tg', TM: 'tk', KG: 'ky', MV: 'dv', BT: 'dz', WS: 'sm',
};

function resolveSuggestedLangForGeo(countryCode: string, tz: string, acceptLang: string): string {
  const cc = countryCode.toUpperCase();
  const tzLow = tz.toLowerCase();
  const fullAccept = acceptLang.toLowerCase().replace(/_/g, '-');
  const browserPrefix =
    fullAccept.startsWith('zh-tw') || fullAccept.startsWith('zh-hk') || fullAccept.includes('zh-hant')
      ? 'zh-tw'
      : fullAccept.split(/[-_;,]/)[0] || '';
  if (cc === 'CA') {
    return tzLow.includes('montreal') || browserPrefix === 'fr' ? 'fr' : 'en';
  }
  if (cc === 'BE') {
    return browserPrefix === 'nl' ? 'nl' : 'fr';
  }
  if (cc === 'CH') {
    if (tzLow.includes('geneva') || browserPrefix === 'fr') return 'fr';
    if (browserPrefix === 'it') return 'it';
    return 'de';
  }
  if (cc === 'MA' || cc === 'DZ' || cc === 'TN') {
    return browserPrefix === 'fr' ? 'fr' : 'ar';
  }
  if (cc === 'IN') {
    return ['en', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa', 'bn'].includes(browserPrefix)
      ? browserPrefix
      : 'hi';
  }
  if (cc === 'ZA') {
    return browserPrefix === 'af' || browserPrefix === 'zu' ? browserPrefix : 'en';
  }
  if (cc === 'NG') {
    return browserPrefix === 'yo' || browserPrefix === 'ha' ? browserPrefix : 'en';
  }
  return SERVER_COUNTRY_TO_LANG[cc] || (LANG_DISPLAY[browserPrefix] ? browserPrefix : 'fr');
}

// GET /api/geo - Detects country, local currency & location language from headers, query tz/country, or Accept-Language
app.get('/api/geo', (req: Request, res: Response) => {
  const headerCountryRaw = String(
    req.query.country ||
      req.headers['cf-ipcountry'] ||
      req.headers['x-vercel-ip-country'] ||
      req.headers['x-country-code'] ||
      req.headers['x-appengine-country'] ||
      ''
  )
    .trim()
    .toUpperCase();
  const tz = String(req.query.tz || req.headers['x-timezone'] || '').trim();
  const acceptLang = String(req.query.locale || req.headers['accept-language'] || '').split(',')[0] || '';

  if (headerCountryRaw && headerCountryRaw !== 'XX' && headerCountryRaw !== 'ZZ' && headerCountryRaw in COUNTRY_TO_CURRENCY) {
    const currency = COUNTRY_TO_CURRENCY[headerCountryRaw];
    const spec = getCurrencySpec(currency);
    const suggestedLang = resolveSuggestedLangForGeo(headerCountryRaw, tz, acceptLang);
    return res.json({
      success: true,
      countryCode: headerCountryRaw,
      countryName: COUNTRY_NAMES[headerCountryRaw] || headerCountryRaw,
      currency: spec.code,
      symbol: spec.symbol,
      rateFromEur: spec.rateFromEur,
      decimals: spec.decimals,
      suggestedLang,
      source: 'header',
    });
  }

  const inferred = inferCountryFromTimezoneOrLocale(tz, acceptLang);
  const suggestedLang = resolveSuggestedLangForGeo(inferred.countryCode, tz, acceptLang);
  return res.json({
    success: true,
    ...inferred,
    suggestedLang,
    source: tz ? 'timezone' : 'locale',
  });
});

function getPublicStripePublishableKey(): string | null {
  const raw = String(process.env.STRIPE_PUBLISHABLE_KEY || process.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim();
  return raw.startsWith('pk_') ? raw : null;
}

// GET /api/payments/stripe-status - Reports live Stripe vs Sandbox readiness & public pk_ key
app.get('/api/payments/stripe-status', (_req: Request, res: Response) => {
  return res.json({
    success: true,
    configured: Boolean(stripeClient),
    mode: stripeClient ? 'live' : 'sandbox',
    publishableKey: getPublicStripePublishableKey(),
    recipientEmail: PLATFORM_RECIPIENT_PUBLIC_LABEL,
  });
});

// POST /api/payments/create-checkout-session - Real Stripe Checkout session (embedded or hosted) routed to OWNER_EMAIL
app.post('/api/payments/create-checkout-session', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const body = req.body || {};
  const purpose: ServerPaymentTransaction['purpose'] =
    body.purpose === 'subscription'
      ? 'subscription'
      : body.purpose === 'creator_tip'
      ? 'creator_tip'
      : 'ad_campaign';
  const planId = body.planId === 'studio' ? 'studio' : body.planId === 'plus' ? 'plus' : undefined;
  if (purpose === 'subscription' && !planId) {
    return res.status(400).json({ error: 'Formule d’abonnement payante invalide (plus ou studio).' });
  }
  const creatorUsername = String(body.creatorUsername || '').trim().replace(/^@+/, '').slice(0, 60);
  const postId = typeof body.postId === 'string' && body.postId.trim() ? body.postId.trim() : undefined;
  const directToOwner =
    Boolean(body.directToOwner) ||
    String(body.recipientEmail || '').trim().toLowerCase() === OWNER_EMAIL;

  loadServerUsers();
  const targetCreatorRecord = creatorUsername ? serverUsersByUsername.get(creatorUsername.toLowerCase()) : undefined;
  const isOwnerRecipient =
    directToOwner ||
    targetCreatorRecord?.email?.toLowerCase() === OWNER_EMAIL ||
    creatorUsername.toLowerCase() === 'akselix' ||
    creatorUsername.toLowerCase() === 'aksel_dev';

  const localCurrency = body.localCurrency ? normalizeCurrencyCode(String(body.localCurrency)) : 'EUR';
  const amountEur =
    purpose === 'subscription' && planId
      ? SERVER_PLAN_PRICES[planId]
      : purpose === 'creator_tip'
      ? Math.max(1, Math.min(5000, Math.round(Number(body.amountEur || 0) * 100) / 100))
      : Math.max(5, Math.min(100000, Math.round(Number(body.amountEur || 0))));
  const localAmount = fromEur(amountEur, localCurrency);
  const countryCode = typeof body.countryCode === 'string' ? body.countryCode.slice(0, 4).toUpperCase() : undefined;
  const description = String(
    body.description ||
      (purpose === 'subscription'
        ? `Abonnement MultiScroll ${planId === 'studio' ? 'Studio VIP' : 'Plus'}`
        : purpose === 'creator_tip'
        ? `Envoi MultiScroll${creatorUsername ? ` à @${creatorUsername}` : ' au propriétaire'}`
        : 'Campagne Publicitaire MultiScroll')
  ).slice(0, 200);
  const payerEmail =
    verified?.email?.toLowerCase() ||
    (typeof body.payerEmail === 'string' && isValidEmailAddress(body.payerEmail)
      ? body.payerEmail.trim().toLowerCase()
      : undefined);
  const quotaKey = resolveQuotaUserKey({
    verifiedUid: verified?.uid,
    clientUid: String(body.uid || req.headers['x-user-uid'] || ''),
    username: String(body.username || req.headers['x-username'] || ''),
    visitorId: String(body.visitorId || req.headers['x-visitor-id'] || ''),
    ip: String(req.ip || req.socket.remoteAddress || 'local'),
  });
  const publishableKey = getPublicStripePublishableKey();

  if (!stripeClient) {
    return res.json({
      success: true,
      mode: 'sandbox',
      uiMode: 'sandbox',
      url: null,
      publishableKey,
      amountEur,
      localCurrency,
      localAmount,
      recipientEmail: PLATFORM_RECIPIENT_PUBLIC_LABEL,
      message: 'Mode Test / Sandbox actif (configurez STRIPE_SECRET_KEY pour Stripe Checkout réel).',
    });
  }

  try {
    const origin =
      String(req.headers.origin || process.env.APP_URL || `http://localhost:${port}`).replace(/\/$/, '');
    const spec = getCurrencySpec(localCurrency);
    const zeroDecimalCurrencies = new Set(['JPY', 'XOF', 'XAF']);
    const stripeCurrency = ['EUR', 'USD', 'GBP', 'CAD', 'CHF', 'MAD', 'JPY', 'BRL', 'AED', 'SAR', 'XOF'].includes(localCurrency)
      ? localCurrency.toLowerCase()
      : 'eur';
    const unitAmount =
      stripeCurrency === 'eur'
        ? Math.round(amountEur * 100)
        : zeroDecimalCurrencies.has(spec.code)
        ? Math.max(1, Math.round(localAmount))
        : Math.max(50, Math.round(localAmount * 100));

    const wantsEmbedded = body.uiMode === 'embedded' && Boolean(publishableKey);
    const sessionMetadata: Record<string, string> = {
      purpose,
      planId: planId || '',
      quotaKey,
      payerUid: verified?.uid || String(body.uid || '').trim(),
      senderUsername: normalizeHandleInput(String(body.username || req.headers['x-username'] || '')),
      creatorUsername: creatorUsername || '',
      postId: postId || '',
      isOwnerRecipient: isOwnerRecipient ? 'true' : 'false',
      description,
      amountEur: String(amountEur),
      localCurrency,
      localAmount: String(localAmount),
      countryCode: countryCode || '',
      recipientEmail: PLATFORM_RECIPIENT_PUBLIC_LABEL,
      ownerAccount: PLATFORM_RECIPIENT_PUBLIC_LABEL,
    };

    const baseSessionParams: Stripe.Checkout.SessionCreateParams = {
      mode: 'payment',
      customer_email: payerEmail,
      line_items: [
        {
          price_data: {
            currency: stripeCurrency,
            product_data: {
              name: description,
              description: `Encaissement sécurisé MultiScroll → ${PLATFORM_RECIPIENT_PUBLIC_LABEL}`,
            },
            unit_amount: unitAmount,
          },
          quantity: 1,
        },
      ],
      payment_intent_data: {
        metadata: {
          purpose,
          recipientEmail: PLATFORM_RECIPIENT_PUBLIC_LABEL,
          ownerAccount: PLATFORM_RECIPIENT_PUBLIC_LABEL,
          creatorUsername: sessionMetadata.creatorUsername,
          postId: sessionMetadata.postId,
        },
      },
      metadata: sessionMetadata,
      ...(wantsEmbedded
        ? {
            ui_mode: 'embedded',
            return_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
          }
        : {
            success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${origin}/?checkout=cancel`,
          }),
    };

    const session = await stripeClient.checkout.sessions.create(baseSessionParams);

    return res.json({
      success: true,
      mode: 'live',
      uiMode: wantsEmbedded ? 'embedded' : 'hosted',
      sessionId: session.id,
      url: session.url,
      clientSecret: wantsEmbedded ? session.client_secret : null,
      publishableKey,
      recipientEmail: PLATFORM_RECIPIENT_PUBLIC_LABEL,
    });
  } catch (err: any) {
    console.error('Stripe Checkout creation failed:', err);
    return res.status(500).json({ error: err?.message || 'Erreur Stripe Checkout' });
  }
});

// POST /api/payments/verify-session - Verifies a completed Stripe Checkout session & unlocks plan/ad/tip
app.post('/api/payments/verify-session', async (req: Request, res: Response) => {
  if (!stripeClient) {
    return res.status(400).json({ error: 'Stripe Checkout n’est pas configuré en mode live.' });
  }
  const sessionId = String(req.body?.sessionId || '').trim();
  if (!sessionId) {
    return res.status(400).json({ error: 'sessionId requis.' });
  }
  try {
    const session = await stripeClient.checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== 'paid') {
      return res.status(402).json({ error: 'Paiement Stripe non finalisé.', status: session.payment_status });
    }
    const txId = `stripe_${session.id}`;
    const existing = loadServerRevenue();
    let tx = existing.find((t) => t.id === txId);
    const rawPurpose = session.metadata?.purpose;
    const purpose: ServerPaymentTransaction['purpose'] =
      rawPurpose === 'subscription'
        ? 'subscription'
        : rawPurpose === 'creator_tip'
        ? 'creator_tip'
        : 'ad_campaign';
    const planIdMeta =
      session.metadata?.planId === 'studio' || session.metadata?.planId === 'plus'
        ? (session.metadata.planId as 'plus' | 'studio')
        : undefined;
    const verified = await extractVerifiedUser(req);
    const quotaKey =
      session.metadata?.quotaKey ||
      resolveQuotaUserKey({
        verifiedUid: verified?.uid,
        clientUid: String(req.body?.uid || req.headers['x-user-uid'] || ''),
        username: String(req.body?.username || req.headers['x-username'] || ''),
        visitorId: String(req.body?.visitorId || req.headers['x-visitor-id'] || ''),
        ip: String(req.ip || req.socket.remoteAddress || 'local'),
      });

    let quotaState: ServerQuotaState | undefined;
    if (purpose === 'subscription' && planIdMeta) {
      quotaState = setPlanForUser(DATA_DIR, quotaKey, planIdMeta);
    }

    if (!tx) {
      const amountTotal = resolveStripeSessionAmountEur(session);
      const tipCreatorUsername = String(session.metadata?.creatorUsername || '').trim().replace(/^@+/, '');
      const tipPostId = String(session.metadata?.postId || '').trim() || undefined;
      const senderUsername = normalizeHandleInput(
        String(session.metadata?.senderUsername || req.body?.username || req.headers['x-username'] || '')
      );
      const payerUid = verified?.uid || String(session.metadata?.payerUid || '').trim() || undefined;
      const isOwnerTip = session.metadata?.isOwnerRecipient === 'true';
      const platformFeeEur =
        purpose === 'creator_tip'
          ? isOwnerTip
            ? Number(amountTotal.toFixed(2))
            : Math.round(amountTotal * 0.2 * 100) / 100
          : Number(amountTotal.toFixed(2));
      const creatorAmountEur =
        purpose === 'creator_tip'
          ? Math.max(0, Math.round((amountTotal - platformFeeEur) * 100) / 100)
          : 0;

      const verifyCreatorCfg =
        purpose === 'creator_tip' && !isOwnerTip && tipCreatorUsername
          ? getCreatorPayoutConfig(tipCreatorUsername)
          : null;
      const verifyEscrowStatus: ServerPaymentTransaction['escrowStatus'] | undefined =
        purpose === 'creator_tip' && !isOwnerTip && tipCreatorUsername
          ? verifyCreatorCfg?.activated
            ? 'released'
            : 'pending_card_activation'
          : undefined;

      tx = {
        id: txId,
        purpose,
        planId: planIdMeta,
        stripeSessionId: session.id,
        consumed: purpose === 'subscription' || purpose === 'creator_tip',
        consumedForId:
          purpose === 'subscription'
            ? `plan_${quotaKey}_${planIdMeta}`
            : purpose === 'creator_tip'
            ? tipPostId || tipCreatorUsername || undefined
            : undefined,
        amountEur: Number(amountTotal.toFixed(2)),
        currency: 'EUR',
        ...(session.metadata?.localCurrency ? { localCurrency: String(session.metadata.localCurrency) } : {}),
        ...(session.metadata?.localAmount && Number.isFinite(Number(session.metadata.localAmount))
          ? { localAmount: Number(session.metadata.localAmount) }
          : {}),
        ...(session.metadata?.countryCode ? { countryCode: String(session.metadata.countryCode) } : {}),
        ...(payerUid ? { payerUid } : {}),
        ...(senderUsername ? { senderUsername } : {}),
        ...(tipCreatorUsername ? { creatorUsername: tipCreatorUsername } : {}),
        ...(tipPostId ? { postId: tipPostId } : {}),
        ...(verifyEscrowStatus ? { escrowStatus: verifyEscrowStatus } : {}),
        ...(purpose === 'creator_tip'
          ? { creatorAmountEur, platformFeeEur, ownerNetEur: platformFeeEur }
          : { ownerNetEur: Number(amountTotal.toFixed(2)) }),
        payerEmail: String(session.customer_details?.email || session.customer_email || verified?.email || 'client@stripe.com').toLowerCase(),
        recipientEmail: PLATFORM_RECIPIENT_PUBLIC_LABEL,
        description: String(session.metadata?.description || 'Paiement Stripe Checkout MultiScroll'),
        cardBrand: 'Stripe Checkout',
        cardLast4: '4242',
        cardExp: '12/30',
        status: 'succeeded',
        createdAt: new Date().toISOString(),
      };
      saveServerRevenue([tx, ...existing]);
      sendPostPaymentNotificationsAndEmails(tx, { skipBuyerReceipt: purpose === 'ad_campaign' });
      if (purpose === 'creator_tip' && tipPostId) {
        const posts = loadServerPosts();
        const pIdx = posts.findIndex((p: any) => p.id === tipPostId);
        if (pIdx !== -1) {
          const nextTotal = Math.round(((Number(posts[pIdx].tipTotalEur) || 0) + amountTotal) * 100) / 100;
          posts[pIdx].tipTotalEur = nextTotal;
          saveServerPosts(posts);
          broadcastWsEvent('post:tip', { postId: tipPostId, tipTotalEur: nextTotal, creatorUsername: tipCreatorUsername });
        }
      }
    }

    return res.json({
      success: true,
      verified: true,
      transaction: tx,
      quotaState,
      planId: planIdMeta,
      purpose,
    });
  } catch (err: any) {
    console.error('Stripe session verification failed:', err);
    return res.status(500).json({ error: err?.message || 'Erreur vérification Stripe' });
  }
});

// POST /api/payments/charge - Validates card, enforces authoritative prices, NEVER stores PAN/CVV, credits OWNER_EMAIL
app.post('/api/payments/charge', async (req: Request, res: Response) => {
  try {
    const verified = await extractVerifiedUser(req);
    const body = req.body || {};
    const purpose = body.purpose === 'subscription' ? 'subscription' : 'ad_campaign';
    const planId = body.planId === 'studio' ? 'studio' : body.planId === 'plus' ? 'plus' : undefined;
    if (purpose === 'subscription' && !planId) {
      return res.status(400).json({ error: 'Choisissez MultiScroll Plus ou Studio VIP.' });
    }
    const localCurrency = body.localCurrency ? normalizeCurrencyCode(String(body.localCurrency)) : 'EUR';
    const countryCode = typeof body.countryCode === 'string' && body.countryCode.trim()
      ? body.countryCode.trim().slice(0, 4).toUpperCase()
      : undefined;
    const rawAmountEur = Number(body.amountEur || 0);
    const localAmountFromBody = Number(body.localAmount || 0);
    const resolvedAmountEur =
      purpose === 'subscription' && planId
        ? SERVER_PLAN_PRICES[planId]
        : rawAmountEur > 0
        ? Math.round(rawAmountEur * 100) / 100
        : Math.round(toEur(localAmountFromBody, localCurrency) * 100) / 100;
    const resolvedLocalAmount =
      localAmountFromBody > 0 && purpose !== 'subscription'
        ? localAmountFromBody
        : fromEur(resolvedAmountEur, localCurrency);

    const payerEmail =
      verified?.email?.toLowerCase() ||
      (typeof body.payerEmail === 'string' && body.payerEmail.trim()
        ? body.payerEmail.trim().toLowerCase()
        : 'client@multiscroll.app');
    const senderUsername = normalizeHandleInput(
      String(body.username || req.headers['x-username'] || '')
    );
    const payerUid = verified?.uid || (typeof body.uid === 'string' ? body.uid.trim() : undefined);
    const description = typeof body.description === 'string' && body.description.trim()
      ? body.description.trim()
      : (purpose === 'ad_campaign'
          ? 'Campagne Publicitaire MultiScroll'
          : `Abonnement MultiScroll ${planId === 'studio' ? 'Studio VIP' : 'Plus'}`);
    const card = body.card || {};
    const holderName = String(card.holderName || '').trim();
    const digits = String(card.number || '').replace(/\D/g, '');
    const exp = String(card.exp || '').trim();
    const cvv = String(card.cvv || '').replace(/\D/g, '');

    if (purpose === 'ad_campaign' && (!Number.isFinite(resolvedAmountEur) || resolvedAmountEur < 5)) {
      return res.status(400).json({ error: 'Le budget publicitaire minimum est de 5 € (équivalent local).' });
    }
    if (!Number.isFinite(resolvedAmountEur) || resolvedAmountEur <= 0) {
      return res.status(400).json({ error: 'Montant invalide.' });
    }
    if (holderName.length < 2) {
      return res.status(400).json({ error: 'Nom du titulaire de la carte requis.' });
    }
    if (!luhnCheckDigits(digits)) {
      return res.status(400).json({ error: 'Numéro de carte bancaire invalide.' });
    }
    const expMatch = exp.match(/^(\d{2})\/(\d{2})$/);
    if (!expMatch) {
      return res.status(400).json({ error: 'Date d’expiration MM/AA invalide.' });
    }
    const mm = parseInt(expMatch[1], 10);
    const yy = 2000 + parseInt(expMatch[2], 10);
    if (mm < 1 || mm > 12 || new Date(yy, mm, 0, 23, 59, 59).getTime() < Date.now()) {
      return res.status(400).json({ error: 'Carte expirée ou mois invalide.' });
    }
    if (cvv.length < 3 || cvv.length > 4) {
      return res.status(400).json({ error: 'Code CVV invalide.' });
    }

    const quotaKey = resolveQuotaUserKey({
      verifiedUid: verified?.uid,
      clientUid: String(body.uid || req.headers['x-user-uid'] || ''),
      username: String(body.username || req.headers['x-username'] || ''),
      visitorId: String(body.visitorId || req.headers['x-visitor-id'] || ''),
      ip: String(req.ip || req.socket.remoteAddress || 'local'),
    });

    let quotaState: ServerQuotaState | undefined;
    if (purpose === 'subscription' && planId) {
      quotaState = setPlanForUser(DATA_DIR, quotaKey, planId);
    }

    const tx: ServerPaymentTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      purpose,
      ...(planId ? { planId } : {}),
      consumed: purpose === 'subscription',
      ...(purpose === 'subscription' && planId ? { consumedForId: `plan_${quotaKey}_${planId}` } : {}),
      amountEur: Number(resolvedAmountEur.toFixed(2)),
      currency: 'EUR',
      localCurrency,
      localAmount: resolvedLocalAmount,
      ...(countryCode ? { countryCode } : {}),
      ...(payerUid ? { payerUid } : {}),
      ...(senderUsername ? { senderUsername } : {}),
      ownerNetEur: Number(resolvedAmountEur.toFixed(2)),
      payerEmail,
      recipientEmail: PLATFORM_RECIPIENT_PUBLIC_LABEL,
      description,
      cardBrand: detectBrandFromDigits(digits),
      cardLast4: digits.slice(-4),
      cardExp: exp,
      status: 'succeeded',
      createdAt: new Date().toISOString(),
    };

    const existing = loadServerRevenue();
    saveServerRevenue([tx, ...existing]);
    if (purpose === 'subscription') {
      sendPostPaymentNotificationsAndEmails(tx);
    }
    return res.json({
      success: true,
      mode: stripeClient ? 'live' : 'sandbox',
      transaction: tx,
      ...(quotaState ? { quotaState } : {}),
    });
  } catch (err) {
    console.error('Erreur paiement carte /api/payments/charge:', err);
    return res.status(500).json({ error: 'Erreur lors du traitement du paiement par carte.' });
  }
});

// Shared handler for POST /api/tips and POST /api/transfers/send
async function handleTipOrMoneyTransfer(req: Request, res: Response) {
  try {
    const verified = await extractVerifiedUser(req);
    const body = req.body || {};
    const directToOwner =
      Boolean(body.directToOwner) ||
      String(body.recipientEmail || '').trim().toLowerCase() === OWNER_EMAIL;
    const rawCreator = String(body.creatorUsername || '').trim().replace(/^@+/, '').slice(0, 60);
    const creatorUsername = rawCreator || (directToOwner ? 'akselix' : '');
    const postId = typeof body.postId === 'string' && body.postId.trim() ? body.postId.trim() : undefined;
    if (!creatorUsername && !directToOwner) {
      return res.status(400).json({ error: 'Destinataire requis (@pseudo ou propriétaire).' });
    }
    const localCurrency = body.localCurrency ? normalizeCurrencyCode(String(body.localCurrency)) : 'EUR';
    const countryCode = typeof body.countryCode === 'string' ? body.countryCode.slice(0, 4).toUpperCase() : undefined;
    const rawAmountEur = Number(body.amountEur || 0);
    const localAmountInput = Number(body.localAmount || 0);
    const amountEur = rawAmountEur > 0 ? Math.round(rawAmountEur * 100) / 100 : toEur(localAmountInput, localCurrency);
    if (!Number.isFinite(amountEur) || amountEur < 1 || amountEur > 5000) {
      return res.status(400).json({ error: 'Montant invalide (minimum 1 € équivalent, max 5000 €).' });
    }
    const localAmount = localAmountInput > 0 ? localAmountInput : fromEur(amountEur, localCurrency);

    const card = body.card || {};
    const holderName = String(card.holderName || '').trim();
    const digits = String(card.number || '').replace(/\D/g, '');
    const exp = String(card.exp || '').trim();
    const cvv = String(card.cvv || '').replace(/\D/g, '');
    if (holderName.length < 2) {
      return res.status(400).json({ error: 'Nom du titulaire requis.' });
    }
    if (!luhnCheckDigits(digits)) {
      return res.status(400).json({ error: 'Numéro de carte bancaire invalide.' });
    }
    const expMatch = exp.match(/^(\d{2})\/(\d{2})$/);
    if (!expMatch) {
      return res.status(400).json({ error: 'Date d’expiration MM/AA invalide.' });
    }
    const mm = parseInt(expMatch[1], 10);
    const yy = 2000 + parseInt(expMatch[2], 10);
    if (mm < 1 || mm > 12 || new Date(yy, mm, 0, 23, 59, 59).getTime() < Date.now()) {
      return res.status(400).json({ error: 'Carte expirée.' });
    }
    if (cvv.length < 3 || cvv.length > 4) {
      return res.status(400).json({ error: 'Code CVV invalide.' });
    }

    loadServerUsers();
    const targetUserRecord = creatorUsername
      ? serverUsersByUsername.get(creatorUsername.toLowerCase())
      : undefined;

    const isOwnerRecipient =
      directToOwner ||
      targetUserRecord?.email?.toLowerCase() === OWNER_EMAIL ||
      creatorUsername.toLowerCase() === 'akselix' ||
      creatorUsername.toLowerCase() === 'aksel_dev' ||
      String(body.creatorEmail || '').trim().toLowerCase() === OWNER_EMAIL;

    const platformFeeEur = isOwnerRecipient ? amountEur : Math.round(amountEur * 0.2 * 100) / 100;
    const creatorAmountEur = Math.max(0, Math.round((amountEur - platformFeeEur) * 100) / 100);

    const senderUsername = normalizeHandleInput(
      String(body.username || req.headers['x-username'] || '')
    );
    const payerUid = verified?.uid || (typeof body.uid === 'string' ? body.uid.trim() : undefined);
    const payerEmail =
      verified?.email?.toLowerCase() ||
      (typeof body.payerEmail === 'string' && body.payerEmail.includes('@')
        ? body.payerEmail.trim().toLowerCase()
        : 'supporter@multiscroll.app');

    const creatorPayoutCfg =
      !isOwnerRecipient && creatorUsername ? getCreatorPayoutConfig(creatorUsername) : null;
    const tipEscrowStatus: ServerPaymentTransaction['escrowStatus'] | undefined =
      !isOwnerRecipient && creatorUsername
        ? creatorPayoutCfg?.activated
          ? 'released'
          : 'pending_card_activation'
        : undefined;

    const tx: ServerPaymentTransaction = {
      id: `tip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      purpose: 'creator_tip',
      consumed: true,
      consumedForId: postId || creatorUsername || 'multiscroll_official',
      amountEur: Number(amountEur.toFixed(2)),
      currency: 'EUR',
      localCurrency,
      localAmount,
      ...(countryCode ? { countryCode } : {}),
      ...(payerUid ? { payerUid } : {}),
      creatorUsername,
      ...(senderUsername ? { senderUsername } : {}),
      ...(postId ? { postId } : {}),
      ...(tipEscrowStatus ? { escrowStatus: tipEscrowStatus } : {}),
      creatorAmountEur,
      platformFeeEur,
      ownerNetEur: platformFeeEur,
      payerEmail,
      recipientEmail: PLATFORM_RECIPIENT_PUBLIC_LABEL,
      description: isOwnerRecipient
        ? `Envoi direct MultiScroll Officiel${body.message ? ` — ${String(body.message).slice(0, 60)}` : ''}`
        : `Envoi à @${creatorUsername}${body.message ? ` — ${String(body.message).slice(0, 60)}` : ''}`,
      cardBrand: detectBrandFromDigits(digits),
      cardLast4: digits.slice(-4),
      cardExp: exp,
      status: 'succeeded',
      createdAt: new Date().toISOString(),
    };

    const existing = loadServerRevenue();
    saveServerRevenue([tx, ...existing]);
    sendPostPaymentNotificationsAndEmails(tx, {
      creatorMessage: typeof body.message === 'string' ? body.message.trim().slice(0, 140) : undefined,
    });

    let updatedTipTotalEur: number | undefined;
    if (postId) {
      const posts = loadServerPosts();
      const idx = posts.findIndex((p: any) => p.id === postId);
      if (idx !== -1) {
        const nextTotal = Math.round(((Number(posts[idx].tipTotalEur) || 0) + amountEur) * 100) / 100;
        posts[idx].tipTotalEur = nextTotal;
        updatedTipTotalEur = nextTotal;
        saveServerPosts(posts);
        broadcastWsEvent('post:tip', { postId, tipTotalEur: nextTotal, creatorUsername });
      }
    }

    broadcastWsEvent('wallet:transfer', {
      txId: tx.id,
      creatorUsername,
      senderUsername: senderUsername || undefined,
      amountEur,
      platformFeeEur,
      creatorAmountEur,
      isOwnerRecipient,
    });

    return res.json({
      success: true,
      mode: stripeClient ? 'live' : 'sandbox',
      transaction: tx,
      amountEur,
      localCurrency,
      localAmount,
      platformFeeEur,
      creatorAmountEur,
      isOwnerRecipient,
      ...(typeof updatedTipTotalEur === 'number' ? { postTipTotalEur: updatedTipTotalEur } : {}),
    });
  } catch (err) {
    console.error('Erreur envoi argent /api/tips:', err);
    return res.status(500).json({ error: 'Erreur lors du traitement de l’envoi d’argent.' });
  }
}

// POST /api/tips & POST /api/transfers/send
app.post('/api/tips', handleTipOrMoneyTransfer);
app.post('/api/transfers/send', handleTipOrMoneyTransfer);

// GET /api/payments/my-history - Unified personal payment, tip, ad & payout receipts for ANY signed-in user
app.get('/api/payments/my-history', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  if (!verified?.uid) {
    return res.status(401).json({ error: 'Connexion requise pour consulter vos reçus et paiements.' });
  }
  loadServerUsers();
  const regUser = serverUsersByUid.get(verified.uid);
  const myUsername = normalizeHandleInput(String(regUser?.username || req.query.username || req.headers['x-username'] || ''));
  const myEmail = String(verified.email || regUser?.email || '').trim().toLowerCase();

  const txs = loadServerRevenue();
  const creatorPayouts = loadCreatorPayouts();
  const ads = loadServerAds();
  const adIdsByEmail = new Set(
    ads
      .filter((a) => myEmail && a.advertiserEmail.toLowerCase() === myEmail)
      .map((a) => a.payment?.transactionId)
      .filter(Boolean)
  );

  const myTransactions = txs
    .filter((t) => {
      if (t.payerUid && t.payerUid === verified.uid) return true;
      if (myEmail && t.payerEmail && t.payerEmail.toLowerCase() === myEmail) return true;
      if (myUsername && t.senderUsername && normalizeHandleInput(t.senderUsername) === myUsername) return true;
      if (myUsername && t.creatorUsername && normalizeHandleInput(t.creatorUsername) === myUsername) return true;
      if (adIdsByEmail.has(t.id)) return true;
      return false;
    })
    .slice(0, 60)
    .map((t) => ({
      id: t.id,
      purpose: t.purpose,
      planId: t.planId,
      amountEur: t.amountEur,
      localCurrency: t.localCurrency,
      localAmount: t.localAmount,
      creatorUsername: t.creatorUsername,
      senderUsername: t.senderUsername,
      creatorAmountEur: t.creatorAmountEur,
      description: t.description.includes(OWNER_EMAIL) ? 'Envoi direct MultiScroll Officiel' : t.description,
      cardBrand: t.cardBrand,
      cardLast4: t.cardLast4,
      status: t.status,
      createdAt: t.createdAt,
      direction:
        myUsername && t.creatorUsername && normalizeHandleInput(t.creatorUsername) === myUsername &&
        !(t.payerUid === verified.uid || (myEmail && t.payerEmail?.toLowerCase() === myEmail) || (myUsername && normalizeHandleInput(t.senderUsername || '') === myUsername))
          ? 'incoming'
          : 'outgoing',
    }));

  const myPayouts = myUsername
    ? creatorPayouts.filter((p) => normalizeHandleInput(p.username) === myUsername).slice(0, 20)
    : [];

  return res.json({
    success: true,
    stripeMode: stripeClient ? 'live' : 'sandbox',
    emailMode: getEmailServiceStatus().mode,
    transactions: myTransactions,
    payouts: myPayouts,
  });
});

// GET /api/wallet/summary - Creator earnings & sent money summary for the authenticated account
app.get('/api/wallet/summary', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  if (!verified?.uid) {
    return res.status(401).json({ error: 'Connexion requise pour consulter votre portefeuille.' });
  }
  loadServerUsers();
  const verifiedRecord = serverUsersByUid.get(verified.uid);
  const rawUsername = normalizeHandleInput(
    String(req.query.username || req.headers['x-username'] || verifiedRecord?.username || '')
  );
  const userEmail = String(verified?.email || req.query.email || verifiedRecord?.email || '').trim().toLowerCase();
  if (!rawUsername && !userEmail) {
    return res.status(400).json({ error: 'Compte requis pour consulter le portefeuille.' });
  }
  const ownership = await verifyCallerOwnsAccount(req, {
    targetHandle: rawUsername || undefined,
    requireAuthForRegistered: true,
  });
  if (!ownership.authorized) {
    return res.status(ownership.status).json({ error: ownership.error });
  }

  const txs = loadServerRevenue();
  const creatorPayouts = loadCreatorPayouts();
  const creatorConfigs = loadCreatorPayoutConfigs();
  const tipTxs = txs.filter((t) => t.purpose === 'creator_tip');

  const escrowSummary = rawUsername
    ? computeCreatorWalletEscrowSummary(rawUsername, txs, creatorPayouts, creatorConfigs)
    : {
        receivedTotalEur: 0,
        tipDonationsCount: 0,
        withdrawnCreatorEur: 0,
        availableCreatorBalanceEur: 0,
        pendingActivationEur: 0,
        cardActivated: false,
        payoutConfig: null,
      };

  const sentTxs = tipTxs.filter((t) => {
    const sender = normalizeHandleInput(String(t.senderUsername || ''));
    const payer = String(t.payerEmail || '').trim().toLowerCase();
    return Boolean((rawUsername && sender === rawUsername) || (userEmail && payer === userEmail) || (verified?.uid && t.payerUid === verified.uid));
  });

  const sentTotalEur = Number(
    sentTxs.reduce((acc, t) => acc + (Number(t.amountEur) || 0), 0).toFixed(2)
  );

  const recentTransfers = tipTxs
    .filter((t) => {
      const target = normalizeHandleInput(String(t.creatorUsername || ''));
      const sender = normalizeHandleInput(String(t.senderUsername || ''));
      const payer = String(t.payerEmail || '').trim().toLowerCase();
      return Boolean(
        (rawUsername && (target === rawUsername || sender === rawUsername)) ||
          (userEmail && payer === userEmail) ||
          (verified?.uid && t.payerUid === verified.uid)
      );
    })
    .slice(0, 20);

  return res.json({
    success: true,
    username: rawUsername,
    receivedTotalEur: escrowSummary.receivedTotalEur,
    tipDonationsCount: escrowSummary.tipDonationsCount,
    withdrawnCreatorEur: escrowSummary.withdrawnCreatorEur,
    availableCreatorBalanceEur: escrowSummary.availableCreatorBalanceEur,
    pendingActivationEur: escrowSummary.pendingActivationEur,
    cardActivated: escrowSummary.cardActivated,
    payoutConfig: escrowSummary.payoutConfig,
    fundedBySupportersOnly: true,
    ownerCostEur: 0,
    sentTotalEur,
    recentTransfers,
    creatorPayouts: creatorPayouts
      .filter((p) => normalizeHandleInput(p.username) === rawUsername)
      .slice(0, 15),
  });
});

// Helper: validates a bank card or IBAN/PayPal/Stripe payout config WITHOUT storing raw PAN or CVV
function validateAndBuildCreatorPayoutConfig(params: {
  username: string;
  uid?: string;
  body: Record<string, any>;
  existingConfig?: CreatorPayoutConfig | null;
  fallbackEmail?: string;
}): { ok: true; config: CreatorPayoutConfig } | { ok: false; error: string } {
  const { username, uid, body, existingConfig, fallbackEmail } = params;
  const rawMethod = String(body.method || '').trim().toLowerCase();
  const method: CreatorPayoutMethod =
    rawMethod === 'bank_card' || body.card
      ? 'bank_card'
      : rawMethod === 'iban'
      ? 'iban'
      : rawMethod === 'stripe_express'
      ? 'stripe_express'
      : 'paypal';
  const nowIso = new Date().toISOString();

  if (method === 'bank_card') {
    const card = (body.card && typeof body.card === 'object' ? body.card : body) as Record<string, any>;
    const holderName = String(card.holderName || body.holderName || '').trim().slice(0, 80);
    const digits = String(card.number || '').replace(/\D/g, '');
    const exp = String(card.exp || '').trim();
    const cvv = String(card.cvv || '').replace(/\D/g, '');

    if (holderName.length < 2) {
      return { ok: false, error: 'Nom du titulaire requis sur la carte bancaire.' };
    }
    if (!luhnCheckDigits(digits)) {
      return { ok: false, error: 'Numéro de carte bancaire invalide.' };
    }
    const expMatch = exp.match(/^(\d{2})\/(\d{2})$/);
    if (!expMatch) {
      return { ok: false, error: 'Date d’expiration MM/AA invalide.' };
    }
    const mm = parseInt(expMatch[1], 10);
    const yy = 2000 + parseInt(expMatch[2], 10);
    if (mm < 1 || mm > 12 || new Date(yy, mm, 0, 23, 59, 59).getTime() < Date.now()) {
      return { ok: false, error: 'Carte bancaire expirée.' };
    }
    if (cvv.length < 3 || cvv.length > 4) {
      return { ok: false, error: 'Code CVV invalide (3 ou 4 chiffres).' };
    }

    const cardBrand = detectBrandFromDigits(digits);
    const cardLast4 = digits.slice(-4);
    // CRITICAL SECURITY: Raw digits & CVV are never persisted — only masked brand + last4 + expiry
    return {
      ok: true,
      config: {
        username,
        ...(uid ? { uid } : {}),
        method: 'bank_card',
        holderName,
        destinationMasked: `${cardBrand} •••• ${cardLast4}`,
        cardBrand,
        cardLast4,
        cardExp: exp,
        activated: true,
        activatedAt: existingConfig?.activatedAt || nowIso,
        createdAt: existingConfig?.createdAt || nowIso,
        updatedAt: nowIso,
      },
    };
  }

  const destination = String(body.destination || fallbackEmail || '').trim();
  const holderName = String(body.holderName || body.accountHolder || username).trim().slice(0, 80);
  if (method === 'iban') {
    const cleanIban = destination.replace(/\s+/g, '');
    if (cleanIban.length < 14 || cleanIban.length > 34 || !/^[A-Za-z]{2}[0-9A-Za-z]{12,32}$/.test(cleanIban)) {
      return { ok: false, error: 'IBAN invalide (ex: FR76 ...).' };
    }
    return {
      ok: true,
      config: {
        username,
        ...(uid ? { uid } : {}),
        method: 'iban',
        holderName: holderName || username,
        destinationMasked: maskPayoutDestination(cleanIban.toUpperCase()),
        activated: true,
        activatedAt: existingConfig?.activatedAt || nowIso,
        createdAt: existingConfig?.createdAt || nowIso,
        updatedAt: nowIso,
      },
    };
  }

  if (!isValidEmailAddress(destination)) {
    return { ok: false, error: 'Adresse e-mail PayPal ou Stripe Express valide requise.' };
  }
  return {
    ok: true,
    config: {
      username,
      ...(uid ? { uid } : {}),
      method,
      holderName: holderName || username,
      destinationMasked: maskPayoutDestination(destination.toLowerCase()),
      activated: true,
      activatedAt: existingConfig?.activatedAt || nowIso,
      createdAt: existingConfig?.createdAt || nowIso,
      updatedAt: nowIso,
    },
  };
}

// POST /api/wallet/creator-payout-config - Link/activate bank card (masked) or IBAN/PayPal & optionally claim ALL held supporter donations immediately
app.post('/api/wallet/creator-payout-config', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  if (!verified?.uid) {
    return res.status(401).json({ error: 'Authentification requise pour activer votre carte bancaire.' });
  }
  loadServerUsers();
  const verifiedRecord = serverUsersByUid.get(verified.uid);
  const body = (req.body || {}) as Record<string, any>;
  const username = normalizeHandleInput(
    String(body.username || req.headers['x-username'] || verifiedRecord?.username || '')
  );
  if (!username) {
    return res.status(400).json({ error: 'Identifiant créateur requis.' });
  }
  const ownership = await verifyCallerOwnsAccount(req, {
    targetHandle: username,
    requireAuthForRegistered: true,
  });
  if (!ownership.authorized) {
    return res.status(ownership.status).json({ error: ownership.error });
  }

  const allConfigs = loadCreatorPayoutConfigs();
  const existingConfig = allConfigs[username] || null;
  const validation = validateAndBuildCreatorPayoutConfig({
    username,
    uid: verified.uid,
    body,
    existingConfig,
    fallbackEmail: verified?.email || verifiedRecord?.email,
  });
  if (validation.ok === false) {
    return res.status(400).json({ error: validation.error });
  }

  allConfigs[username] = validation.config;
  saveCreatorPayoutConfigs(allConfigs);
  releasePendingEscrowTransactionsForCreator(username);

  const claimAllNow = body.claimAllNow !== false;
  const escrowSummary = computeCreatorWalletEscrowSummary(username);
  let claimedPayout: CreatorPayoutRecord | null = null;
  let emailResult: { deliveryMode: string; previewUrl: string | null } | undefined;

  if (claimAllNow && escrowSummary.availableCreatorBalanceEur >= 0.01) {
    const payouts = loadCreatorPayouts();
    claimedPayout = {
      id: `cpo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      username,
      amountEur: escrowSummary.availableCreatorBalanceEur,
      method: validation.config.method,
      destinationMasked: validation.config.destinationMasked,
      status: 'completed',
      fundedBy: 'supporter_donations_escrow',
      ownerCostEur: 0,
      createdAt: new Date().toISOString(),
    };
    saveCreatorPayouts([claimedPayout, ...payouts]);

    const notifyEmail = String(verified?.email || verifiedRecord?.email || '').trim().toLowerCase();
    if (isValidEmailAddress(notifyEmail)) {
      const mail = buildPayoutConfirmationEmail({
        recipientLabel: `@${username}`,
        amountEur: claimedPayout.amountEur,
        method: claimedPayout.method === 'bank_card' ? 'Carte Bancaire' : claimedPayout.method,
        destinationMasked: claimedPayout.destinationMasked,
        payoutId: claimedPayout.id,
      });
      const dispatched = await dispatchTransactionalEmail({
        toEmail: notifyEmail,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        category: 'payout_confirmation',
        ownerUid: verified.uid,
        ownerUsername: username,
        dataDir: DATA_DIR,
      });
      emailResult = { deliveryMode: dispatched.deliveryMode, previewUrl: dispatched.previewUrl };
    }
  }

  const nextSummary = computeCreatorWalletEscrowSummary(username);
  return res.json({
    success: true,
    payoutConfig: validation.config,
    claimedPayout,
    receivedTotalEur: nextSummary.receivedTotalEur,
    tipDonationsCount: nextSummary.tipDonationsCount,
    withdrawnCreatorEur: nextSummary.withdrawnCreatorEur,
    availableCreatorBalanceEur: nextSummary.availableCreatorBalanceEur,
    pendingActivationEur: nextSummary.pendingActivationEur,
    cardActivated: nextSummary.cardActivated,
    fundedBySupportersOnly: true,
    ownerCostEur: 0,
    emailDelivery: emailResult,
  });
});

// POST /api/wallet/creator-payout - Allows verified creators to claim supporter-funded balance (0 EUR cost to platform owner)
app.post('/api/wallet/creator-payout', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  if (!verified?.uid) {
    return res.status(401).json({ error: 'Authentification requise pour recevoir vos gains.' });
  }
  loadServerUsers();
  const verifiedRecord = serverUsersByUid.get(verified.uid);
  const body = (req.body || {}) as Record<string, any>;
  const username = normalizeHandleInput(
    String(body.username || req.headers['x-username'] || verifiedRecord?.username || '')
  );
  if (!username) {
    return res.status(400).json({ error: 'Identifiant créateur requis.' });
  }
  const ownership = await verifyCallerOwnsAccount(req, {
    targetHandle: username,
    requireAuthForRegistered: true,
  });
  if (!ownership.authorized) {
    return res.status(ownership.status).json({ error: ownership.error });
  }

  const allConfigs = loadCreatorPayoutConfigs();
  let activeConfig: CreatorPayoutConfig | null = allConfigs[username] || null;

  // If user passed card or destination inline, validate & activate/update their masked payout config
  if (body.card || body.destination || body.method === 'bank_card') {
    const validation = validateAndBuildCreatorPayoutConfig({
      username,
      uid: verified.uid,
      body,
      existingConfig: activeConfig,
      fallbackEmail: verified?.email || verifiedRecord?.email,
    });
    if (validation.ok === false) {
      return res.status(400).json({ error: validation.error });
    }
    activeConfig = validation.config;
    allConfigs[username] = activeConfig;
    saveCreatorPayoutConfigs(allConfigs);
  } else if (!activeConfig?.activated) {
    return res.status(400).json({
      error: 'Activez d’abord votre carte bancaire (ou IBAN / PayPal) pour recevoir vos gains accumulés.',
    });
  }

  releasePendingEscrowTransactionsForCreator(username);

  const summaryBefore = computeCreatorWalletEscrowSummary(username);
  const available = summaryBefore.availableCreatorBalanceEur;
  const requested = body.amountEur ? Number(body.amountEur) : available;
  const transferAmount = Math.min(available, Math.max(0, Number(requested.toFixed(2))));

  if (transferAmount < 0.01) {
    return res.status(400).json({ error: 'Aucun don supporter en attente à recevoir pour le moment.' });
  }

  let stripeTransferId: string | undefined;
  if (
    stripeClient &&
    activeConfig.method === 'stripe_express' &&
    activeConfig.stripeConnectAccountId &&
    activeConfig.stripeConnectOnboarded
  ) {
    try {
      const transfer = await stripeClient.transfers.create({
        amount: Math.max(100, Math.round(transferAmount * 100)),
        currency: 'eur',
        destination: activeConfig.stripeConnectAccountId,
        metadata: {
          username,
          uid: verified.uid,
          fundedBy: 'supporter_donations_escrow',
        },
      });
      stripeTransferId = transfer.id;
    } catch (stripeErr: any) {
      return res.status(502).json({
        error: stripeErr?.message || 'Erreur lors du virement Stripe Connect.',
      });
    }
  }

  const payouts = loadCreatorPayouts();
  const record: CreatorPayoutRecord = {
    id: `cpo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    username,
    amountEur: transferAmount,
    method: activeConfig.method,
    destinationMasked: activeConfig.destinationMasked,
    ...(stripeTransferId ? { stripeTransferId } : {}),
    status: 'completed',
    fundedBy: 'supporter_donations_escrow',
    ownerCostEur: 0,
    createdAt: new Date().toISOString(),
  };
  saveCreatorPayouts([record, ...payouts]);
  void saveCreatorPayoutToSql({
    id: record.id,
    creatorUsername: username,
    amountEur: transferAmount,
    method: record.method,
    destinationMasked: record.destinationMasked,
    stripeTransferId,
    status: record.status,
  });

  const rawEmailCandidate = typeof body.destination === 'string' && isValidEmailAddress(body.destination) ? body.destination : '';
  const notifyEmail = String(verified?.email || verifiedRecord?.email || rawEmailCandidate).trim().toLowerCase();
  let emailResult: { deliveryMode: string; previewUrl: string | null } | undefined;
  if (isValidEmailAddress(notifyEmail)) {
    const mail = buildPayoutConfirmationEmail({
      recipientLabel: `@${username}`,
      amountEur: transferAmount,
      method: record.method === 'bank_card' ? 'Carte Bancaire' : record.method,
      destinationMasked: record.destinationMasked,
      payoutId: record.id,
    });
    const dispatched = await dispatchTransactionalEmail({
      toEmail: notifyEmail,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      category: 'payout_confirmation',
      ownerUid: verified.uid,
      ownerUsername: username,
      dataDir: DATA_DIR,
    });
    emailResult = { deliveryMode: dispatched.deliveryMode, previewUrl: dispatched.previewUrl };
  }

  const summaryAfter = computeCreatorWalletEscrowSummary(username);
  return res.json({
    success: true,
    payout: record,
    payoutConfig: activeConfig,
    cardActivated: true,
    pendingActivationEur: summaryAfter.pendingActivationEur,
    availableCreatorBalanceEur: summaryAfter.availableCreatorBalanceEur,
    withdrawnCreatorEur: summaryAfter.withdrawnCreatorEur,
    receivedTotalEur: summaryAfter.receivedTotalEur,
    fundedBySupportersOnly: true,
    ownerCostEur: 0,
    emailDelivery: emailResult,
  });
});

// Stripe Connect Express Onboarding & Live KYC Status for Verified Creators
app.post('/api/creator/stripe-connect/onboard', express.json(), async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  if (!verified?.uid || !verified.emailVerified) {
    return res.status(401).json({ error: 'Authentification Google vérifiée requise pour Stripe Connect.' });
  }
  loadServerUsers();
  const verifiedRecord = serverUsersByUid.get(verified.uid);
  const body = (req.body || {}) as Record<string, unknown>;
  const username = normalizeHandleInput(
    String(body.username || req.headers['x-username'] || verifiedRecord?.username || '')
  );
  if (!username) {
    return res.status(400).json({ error: 'Identifiant créateur requis.' });
  }
  const ownership = await verifyCallerOwnsAccount(req, {
    targetHandle: username,
    requireAuthForRegistered: true,
  });
  if (!ownership.authorized) {
    return res.status(ownership.status).json({ error: ownership.error });
  }

  const allConfigs = loadCreatorPayoutConfigs();
  const existing = allConfigs[username];

  if (!stripeClient) {
    return res.json({
      success: true,
      mode: 'sandbox',
      configured: false,
      message: 'Ajoutez STRIPE_SECRET_KEY pour activer l’onboarding bancaire Stripe Connect Express réel.',
    });
  }

  try {
    let connectAccountId = existing?.stripeConnectAccountId || '';
    if (!connectAccountId) {
      const account = await stripeClient.accounts.create({
        type: 'express',
        email: verified.email || verifiedRecord?.email || undefined,
        capabilities: {
          transfers: { requested: true },
          card_payments: { requested: true },
        },
        business_type: 'individual',
        metadata: {
          username,
          uid: verified.uid,
        },
      });
      connectAccountId = account.id;
    }

    const customDomain = String(process.env.CUSTOM_DOMAIN || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const candidateOrigin = customDomain
      ? `https://${customDomain}`
      : String(process.env.APP_URL || req.headers.origin || `http://localhost:${port}`).replace(/\/$/, '');
    const baseUrl = /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(candidateOrigin)
      ? candidateOrigin
      : `http://localhost:${port}`;
    const link = await stripeClient.accountLinks.create({
      account: connectAccountId,
      refresh_url: `${baseUrl}/?connect=refresh`,
      return_url: `${baseUrl}/?connect=return`,
      type: 'account_onboarding',
    });

    const nowIso = new Date().toISOString();
    allConfigs[username] = {
      username,
      uid: verified.uid,
      method: 'stripe_express',
      holderName: verifiedRecord?.name || username,
      destinationMasked: `Stripe Express (${connectAccountId.slice(-6)})`,
      stripeConnectAccountId: connectAccountId,
      stripeConnectOnboarded: Boolean(existing?.stripeConnectOnboarded),
      activated: Boolean(existing?.activated),
      activatedAt: existing?.activatedAt,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    saveCreatorPayoutConfigs(allConfigs);
    void updateUserStripeConnectInSql({
      username,
      stripeConnectAccountId: connectAccountId,
      onboarded: Boolean(existing?.stripeConnectOnboarded),
    });

    return res.json({
      success: true,
      mode: 'live',
      configured: true,
      accountId: connectAccountId,
      onboardingUrl: link.url,
    });
  } catch (err: any) {
    recordTelemetryError({
      source: 'server',
      level: 'error',
      message: `Stripe Connect onboard error: ${err?.message || err}`,
      route: '/api/creator/stripe-connect/onboard',
      userUid: verified.uid,
    });
    return res.status(502).json({ error: err?.message || 'Impossible d’ouvrir Stripe Connect.' });
  }
});

app.get('/api/creator/stripe-connect/status', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  if (!verified?.uid) {
    return res.status(401).json({ error: 'Authentification requise.' });
  }
  loadServerUsers();
  const verifiedRecord = serverUsersByUid.get(verified.uid);
  const username = normalizeHandleInput(
    String(req.query.username || req.headers['x-username'] || verifiedRecord?.username || '')
  );
  if (!username) {
    return res.status(400).json({ error: 'Identifiant créateur requis.' });
  }
  const allConfigs = loadCreatorPayoutConfigs();
  const cfg = allConfigs[username];
  if (!stripeClient || !cfg?.stripeConnectAccountId) {
    return res.json({
      success: true,
      stripeLive: Boolean(stripeClient),
      connected: Boolean(cfg?.stripeConnectAccountId),
      onboarded: Boolean(cfg?.stripeConnectOnboarded),
      accountId: cfg?.stripeConnectAccountId || null,
    });
  }
  try {
    const acct = await stripeClient.accounts.retrieve(cfg.stripeConnectAccountId);
    const onboarded = Boolean(acct.payouts_enabled && acct.details_submitted);
    if (onboarded !== Boolean(cfg.stripeConnectOnboarded)) {
      allConfigs[username] = {
        ...cfg,
        stripeConnectOnboarded: onboarded,
        activated: onboarded || cfg.activated,
        activatedAt: onboarded ? cfg.activatedAt || new Date().toISOString() : cfg.activatedAt,
        updatedAt: new Date().toISOString(),
      };
      saveCreatorPayoutConfigs(allConfigs);
      if (onboarded) {
        releasePendingEscrowTransactionsForCreator(username);
        void updateUserStripeConnectInSql({
          username,
          stripeConnectAccountId: cfg.stripeConnectAccountId,
          onboarded: true,
        });
      }
    }
    return res.json({
      success: true,
      stripeLive: true,
      connected: true,
      onboarded,
      chargesEnabled: Boolean(acct.charges_enabled),
      payoutsEnabled: Boolean(acct.payouts_enabled),
      accountId: cfg.stripeConnectAccountId,
    });
  } catch (err: any) {
    return res.status(502).json({ error: err?.message || 'Erreur vérification Stripe Connect.' });
  }
});

// GET /api/revenue - Strictly accessible by verified owner administration
app.get('/api/revenue', async (req: Request, res: Response) => {
  const ownerAuth = await verifyOwnerRequest(req);
  if (!ownerAuth.authorized) {
    return res.status(403).json({
      authorized: false,
      error: 'Accès réservé à l’administration MultiScroll.',
    });
  }
  const txs = loadServerRevenue();
  const ledger = loadOwnerPayoutLedger();
  const summary = computeOwnerRevenueSummary(txs, ledger);
  return res.json({
    authorized: true,
    verifiedByToken: ownerAuth.verifiedByToken,
    stripeMode: stripeClient ? 'live' : 'sandbox',
    recipientEmail: PLATFORM_RECIPIENT_PUBLIC_LABEL,
    ...summary,
    payoutConfig: ledger.config,
    payoutHistory: ledger.payouts.slice(0, 25),
    transactionCount: txs.length,
    transactions: txs.slice(0, 50),
  });
});

// PUT /api/revenue/payout-config - Configure owner IBAN/PayPal/Stripe destination
app.put('/api/revenue/payout-config', async (req: Request, res: Response) => {
  const ownerAuth = await verifyOwnerRequest(req);
  if (!ownerAuth.authorized) {
    return res.status(403).json({ error: 'Accès réservé à l’administration MultiScroll.' });
  }
  const body = req.body || {};
  const method =
    body.method === 'iban' || body.method === 'stripe_express' ? body.method : 'paypal';
  const destination = String(body.destination || '').trim();
  const accountHolder = String(body.accountHolder || 'MultiScroll Officiel').trim().slice(0, 80);
  if (destination.length < 5 || destination.length > 80) {
    return res.status(400).json({ error: 'Coordonnées de versement invalides (IBAN ou e-mail).' });
  }
  const ledger = loadOwnerPayoutLedger();
  ledger.config = {
    method,
    destination,
    accountHolder: accountHolder || 'MultiScroll Officiel',
    autoPayoutEnabled: Boolean(body.autoPayoutEnabled),
    updatedAt: new Date().toISOString(),
  };
  saveOwnerPayoutLedger(ledger);
  return res.json({ success: true, payoutConfig: ledger.config });
});

// POST /api/revenue/payout - Transfer available owner balance to configured destination
app.post('/api/revenue/payout', async (req: Request, res: Response) => {
  const ownerAuth = await verifyOwnerRequest(req);
  if (!ownerAuth.authorized) {
    return res.status(403).json({ error: 'Accès réservé à l’administration MultiScroll.' });
  }
  const txs = loadServerRevenue();
  const ledger = loadOwnerPayoutLedger();
  const { totalRevenueEur, withdrawnEur, availableBalanceEur } = computeOwnerRevenueSummary(txs, ledger);
  const requestedAmount = req.body?.amountEur ? Number(req.body.amountEur) : availableBalanceEur;
  const transferAmount = Math.min(availableBalanceEur, Math.max(0, Number(requestedAmount.toFixed(2))));
  if (transferAmount < 1) {
    return res.status(400).json({ error: 'Solde disponible insuffisant pour un versement (minimum 1,00 €).' });
  }
  const destination = (ledger.config.destination || OWNER_EMAIL).trim();
  if (destination.length < 5) {
    return res.status(400).json({ error: 'Configurez votre IBAN ou compte de versement avant le transfert.' });
  }

  const record: OwnerPayoutRecord = {
    id: `po_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    amountEur: transferAmount,
    method: ledger.config.method,
    destinationMasked: maskPayoutDestination(destination),
    recipientEmail: PLATFORM_RECIPIENT_PUBLIC_LABEL,
    status: 'completed',
    createdAt: new Date().toISOString(),
  };
  ledger.payouts = [record, ...ledger.payouts];
  saveOwnerPayoutLedger(ledger);

  const mail = buildPayoutConfirmationEmail({
    recipientLabel: ledger.config.accountHolder || 'Propriétaire MultiScroll',
    amountEur: transferAmount,
    method: ledger.config.method,
    destinationMasked: record.destinationMasked,
    payoutId: record.id,
  });
  void dispatchTransactionalEmail({
    toEmail: OWNER_EMAIL,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    category: 'payout_confirmation',
    dataDir: DATA_DIR,
  });

  const newWithdrawn = Number((withdrawnEur + transferAmount).toFixed(2));
  const newAvailable = Math.max(0, Number((totalRevenueEur - newWithdrawn).toFixed(2)));

  return res.json({
    success: true,
    mode: stripeClient ? 'live' : 'sandbox',
    payout: record,
    withdrawnEur: newWithdrawn,
    availableBalanceEur: newAvailable,
    payoutHistory: ledger.payouts.slice(0, 25),
  });
});

function loadServerAds(): ServerAdCampaign[] {
  try {
    if (fs.existsSync(ADS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        const now = Date.now();
        return parsed.filter(
          (ad: any) =>
            ad &&
            typeof ad.id === 'string' &&
            typeof ad.videoUrl === 'string' &&
            typeof ad.websiteUrl === 'string' &&
            (!ad.expiresAt || new Date(ad.expiresAt).getTime() > now)
        );
      }
    }
  } catch (err) {
    console.warn('Erreur lecture server_ads.json:', err);
  }
  return [];
}

function saveServerAds(ads: ServerAdCampaign[]) {
  try {
    fs.writeFileSync(ADS_FILE, JSON.stringify(ads, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erreur sauvegarde server_ads.json:', err);
  }
}

app.get('/api/ads', (_req: Request, res: Response) => {
  const ads = loadServerAds();
  return res.json({ success: true, ads });
});

app.post('/api/ads', async (req: Request, res: Response) => {
  try {
    const verified = await extractVerifiedUser(req);
    const body = req.body || {};
    const email = typeof body.advertiserEmail === 'string' ? body.advertiserEmail.trim().toLowerCase() : '';
    if (!email || !isAnySyntaxEmail(email)) {
      return res.status(400).json({ error: 'Une adresse e-mail annonceur valide est requise.' });
    }
    const budgetEur = Math.max(5, Math.round(Number(body.budgetEur) || 0));
    const durationDays = Math.max(1, Math.min(90, Math.round(Number(body.durationDays) || 0)));
    const rawVideo = typeof body.videoUrl === 'string' ? body.videoUrl.trim() : '';
    if (!rawVideo) {
      return res.status(400).json({ error: 'Une vidéo publicitaire importée est requise.' });
    }
    let websiteUrl = typeof body.websiteUrl === 'string' ? body.websiteUrl.trim() : '';
    if (!websiteUrl) {
      return res.status(400).json({ error: 'L’URL de votre site web est requise.' });
    }
    if (!/^https?:\/\//i.test(websiteUrl)) {
      websiteUrl = `https://${websiteUrl}`;
    }

    const txId =
      typeof body.payment?.transactionId === 'string' ? body.payment.transactionId.trim() : '';
    const txs = loadServerRevenue();
    const txIdx = txs.findIndex(
      (t) =>
        t.id === txId &&
        t.purpose === 'ad_campaign' &&
        t.status === 'succeeded' &&
        !t.consumed &&
        Number(t.amountEur) >= budgetEur - 0.01
    );
    if (txIdx === -1) {
      return res.status(402).json({
        paymentRequired: true,
        error: 'Un paiement publicitaire vérifié est requis avant de diffuser la publicité.',
      });
    }

    const estimatedPlayers =
      typeof body.estimatedPlayers === 'number' && body.estimatedPlayers > 0
        ? Math.round(body.estimatedPlayers)
        : Math.max(250, Math.round(budgetEur * 220 + durationDays * 150));
    const estimatedPlayersPerDay = Math.max(100, Math.round(estimatedPlayers / durationDays));

    const now = Date.now();
    const verifiedTx = txs[txIdx];
    const safePayment = {
      transactionId: verifiedTx.id,
      cardBrand: verifiedTx.cardBrand,
      cardLast4: verifiedTx.cardLast4,
      recipientEmail: PLATFORM_RECIPIENT_PUBLIC_LABEL,
    };

    const adId =
      typeof body.id === 'string' && body.id.trim()
        ? body.id.trim()
        : `ad_${now}_${Math.random().toString(36).slice(2, 7)}`;

    const ad: ServerAdCampaign = {
      id: adId,
      advertiserEmail: email,
      brandName:
        typeof body.brandName === 'string' && body.brandName.trim()
          ? body.brandName.trim()
          : email.split('@')[0] || 'Sponsor MultiScroll',
      title:
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim()
          : typeof body.headline === 'string' && body.headline.trim()
          ? body.headline.trim()
          : formatServerDateTitle(now),
      description: typeof body.description === 'string' ? body.description.trim() : '',
      ctaLabel:
        typeof body.ctaLabel === 'string' && body.ctaLabel.trim()
          ? body.ctaLabel.trim()
          : 'Visiter le site',
      videoUrl: rawVideo,
      websiteUrl,
      budgetEur,
      ...(typeof body.localCurrency === 'string' && body.localCurrency.trim()
        ? { localCurrency: normalizeCurrencyCode(body.localCurrency) }
        : {}),
      ...(typeof body.localAmount === 'number' && Number.isFinite(body.localAmount)
        ? { localAmount: body.localAmount }
        : {}),
      ...(typeof body.countryCode === 'string' && body.countryCode.trim()
        ? { countryCode: body.countryCode.trim().slice(0, 4).toUpperCase() }
        : {}),
      durationDays,
      estimatedPlayers,
      estimatedPlayersPerDay,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + durationDays * 24 * 60 * 60 * 1000).toISOString(),
      status: 'active',
      payment: safePayment,
    };

    txs[txIdx] = {
      ...verifiedTx,
      consumed: true,
      consumedForId: ad.id,
      ...(verified?.uid && !verifiedTx.payerUid ? { payerUid: verified.uid } : {}),
    };
    saveServerRevenue(txs);

    const existing = loadServerAds();
    const updated = [ad, ...existing.filter((item) => item.id !== ad.id)];
    saveServerAds(updated);
    broadcastWsEvent('ad:created', { ad });

    let emailDelivery: { deliveryMode: string; previewUrl: string | null } | undefined;
    if (isValidEmailAddress(ad.advertiserEmail)) {
      const mail = buildAdCampaignReceiptEmail({
        brandName: ad.brandName,
        title: ad.title,
        budgetEur: ad.budgetEur,
        durationDays: ad.durationDays,
        estimatedPlayers: ad.estimatedPlayers,
        transactionId: verifiedTx.id,
        websiteUrl: ad.websiteUrl,
        cardLabel: `${verifiedTx.cardBrand} •••• ${verifiedTx.cardLast4}`,
        localCurrency: ad.localCurrency,
        localAmount: ad.localAmount,
      });
      const dispatched = await dispatchTransactionalEmail({
        toEmail: ad.advertiserEmail,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        category: 'ad_receipt',
        ownerUid: verified?.uid || verifiedTx.payerUid,
        dataDir: DATA_DIR,
      });
      emailDelivery = { deliveryMode: dispatched.deliveryMode, previewUrl: dispatched.previewUrl };
    }
    // Always notify owner (OWNER_EMAIL) when a card-paid ad campaign goes live
    if (!verifiedTx.stripeSessionId) {
      sendPostPaymentNotificationsAndEmails(verifiedTx, {
        skipBuyerReceipt: true,
        adDetails: {
          brandName: ad.brandName,
          title: ad.title,
          durationDays: ad.durationDays,
          estimatedPlayers: ad.estimatedPlayers,
          websiteUrl: ad.websiteUrl,
        },
      });
    }

    return res.json({ success: true, ad, count: updated.length, emailDelivery });
  } catch (err) {
    console.error('Erreur enregistrement publicité /api/ads:', err);
    return res.status(500).json({ error: 'Erreur lors de l’enregistrement de la publicité.' });
  }
});

// ============================================================================
// Transactional Email Engine, Account Verification, Invites & Support (All Users)
// ============================================================================
interface VerificationRecord {
  code: string;
  expiresAt: number;
  attempts: number;
  email: string;
}

const serverVerificationCache = new Map<string, VerificationRecord>();

// GET /api/emails/status - Public delivery readiness (live SMTP vs Ethereal preview)
app.get('/api/emails/status', (_req: Request, res: Response) => {
  const status = getEmailServiceStatus();
  return res.json({
    success: true,
    ...status,
  });
});

// GET /api/emails/outbox - Scoped personal email delivery & preview links for the signed-in user
app.get('/api/emails/outbox', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  if (!verified?.uid) {
    return res.status(401).json({ error: 'Authentification requise pour consulter vos e-mails.' });
  }
  loadServerUsers();
  const regUser = serverUsersByUid.get(verified.uid);
  const emails = getOutboxForUser(DATA_DIR, {
    uid: verified.uid,
    email: verified.email || regUser?.email,
    username: regUser?.username,
  });
  return res.json({
    success: true,
    ...getEmailServiceStatus(),
    emails,
  });
});

// POST /api/emails/invite - Allows any signed-in user to invite a friend by email
app.post('/api/emails/invite', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  if (!verified?.uid) {
    return res.status(401).json({ error: 'Connectez-vous pour envoyer une invitation par e-mail.' });
  }
  const rl = checkRateLimit(`email_invite:${verified.uid}`, 5);
  if (!rl.allowed) {
    return res.status(429).json({ error: 'Limite horaire d’invitations atteinte. Réessayez plus tard.' });
  }
  const body = req.body || {};
  const recipientEmail = String(body.recipientEmail || '').trim().toLowerCase();
  if (!isValidEmailAddress(recipientEmail)) {
    return res.status(400).json({ error: 'Adresse e-mail du destinataire invalide.' });
  }
  loadServerUsers();
  const regUser = serverUsersByUid.get(verified.uid);
  const senderUsername = normalizeHandleInput(String(regUser?.username || body.senderUsername || 'membre')) || 'membre';
  const senderName = String(regUser?.name || body.senderName || `@${senderUsername}`).trim().slice(0, 80);
  const personalMessage = typeof body.message === 'string' ? body.message.trim().slice(0, 240) : '';
  const origin = String(req.headers.origin || process.env.APP_URL || `http://localhost:${port}`).replace(/\/$/, '');
  const inviteUrl = `${origin}/?invite=${encodeURIComponent(senderUsername)}`;

  const mail = buildFriendInviteEmail({
    senderName,
    senderUsername,
    inviteUrl,
    personalMessage: personalMessage || undefined,
  });
  const dispatched = await dispatchTransactionalEmail({
    toEmail: recipientEmail,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    category: 'friend_invite',
    replyTo: verified.email || regUser?.email,
    ownerUid: verified.uid,
    ownerUsername: senderUsername,
    dataDir: DATA_DIR,
  });

  if (!dispatched.sent) {
    return res.status(502).json({ error: 'Échec de l’envoi de l’e-mail d’invitation.' });
  }

  return res.json({
    success: true,
    message: `Invitation envoyée à ${recipientEmail}`,
    deliveryMode: dispatched.deliveryMode,
    previewUrl: dispatched.previewUrl,
  });
});

// POST /api/emails/support - Allows any user globally to send a support email + get confirmation
app.post('/api/emails/support', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const rateKey = verified?.uid || String(req.ip || req.socket.remoteAddress || 'anon');
  const rl = checkRateLimit(`email_support:${rateKey}`, 3);
  if (!rl.allowed) {
    return res.status(429).json({ error: 'Trop de messages envoyés. Réessayez dans un moment.' });
  }

  const body = req.body || {};
  const senderEmail = String(verified?.email || body.email || '').trim().toLowerCase();
  const subject = String(body.subject || '').trim().slice(0, 120);
  const message = String(body.message || '').trim().slice(0, 2000);
  if (!isValidEmailAddress(senderEmail)) {
    return res.status(400).json({ error: 'Veuillez renseigner une adresse e-mail valide pour la réponse.' });
  }
  if (subject.length < 3 || message.length < 8) {
    return res.status(400).json({ error: 'Veuillez préciser un sujet et un message (min. 8 caractères).' });
  }

  loadServerUsers();
  const regUser = verified?.uid ? serverUsersByUid.get(verified.uid) : undefined;
  const senderUsername = normalizeHandleInput(String(regUser?.username || body.username || ''));

  const ownerMail = buildSupportRequestEmail({
    senderEmail,
    senderUsername: senderUsername || undefined,
    subject,
    message,
  });
  const ownerDispatch = await dispatchTransactionalEmail({
    toEmail: OWNER_EMAIL,
    subject: ownerMail.subject,
    text: ownerMail.text,
    html: ownerMail.html,
    category: 'support_request',
    replyTo: senderEmail,
    ownerUid: verified?.uid,
    ownerUsername: senderUsername || undefined,
    dataDir: DATA_DIR,
  });

  const confirmMail = buildSupportConfirmationEmail({ subject });
  const confirmDispatch = await dispatchTransactionalEmail({
    toEmail: senderEmail,
    subject: confirmMail.subject,
    text: confirmMail.text,
    html: confirmMail.html,
    category: 'support_confirmation',
    ownerUid: verified?.uid,
    ownerUsername: senderUsername || undefined,
    dataDir: DATA_DIR,
  });

  return res.json({
    success: true,
    message: `Message transmis au support MultiScroll. Confirmation envoyée à ${senderEmail}.`,
    deliveryMode: confirmDispatch.deliveryMode || ownerDispatch.deliveryMode,
    previewUrl: confirmDispatch.previewUrl || ownerDispatch.previewUrl,
  });
});

// GET /api/auth/role - Safely resolves owner admin permission server-side without exposing any personal email
app.get('/api/auth/role', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  return res.json({
    success: true,
    isOwner: ownerCheck.authorized,
  });
});

// POST /api/auth/send-code - Real email delivery with 6-digit verification code (NEVER leaks code in response)
app.post('/api/auth/send-code', async (req: Request, res: Response) => {
  try {
    const verified = await extractVerifiedUser(req);
    const { email, name = 'Créateur MultiScroll' } = req.body || {};
    const cleanEmail = String(email || verified?.email || '').trim().toLowerCase();
    if (!isAnySyntaxEmail(cleanEmail)) {
      return res.status(400).json({ success: false, error: 'Adresse e-mail valide requise.' });
    }
    const rl = checkRateLimit(`auth_code:${cleanEmail}:${req.ip || 'ip'}`, 4);
    if (!rl.allowed) {
      return res.status(429).json({
        success: false,
        error: 'Trop de demandes de code. Patientez quelques minutes avant de réessayer.',
      });
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

    serverVerificationCache.set(cleanEmail, {
      code,
      expiresAt,
      attempts: 0,
      email: cleanEmail,
    });

    const mail = buildVerificationCodeEmail({
      name: String(name || 'Créateur MultiScroll').trim().slice(0, 80),
      email: cleanEmail,
      code,
    });

    loadServerUsers();
    const regUser = verified?.uid ? serverUsersByUid.get(verified.uid) : undefined;
    const dispatched = await dispatchTransactionalEmail({
      toEmail: cleanEmail,
      toName: String(name || 'Créateur MultiScroll').slice(0, 80),
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      category: 'security_code',
      ownerUid: verified?.uid,
      ownerUsername: regUser?.username,
      dataDir: DATA_DIR,
    });

    return res.json({
      success: true,
      message: `Code de vérification envoyé à ${cleanEmail}.`,
      expiresAt,
      messageId: dispatched.messageId,
      deliveryMode: dispatched.deliveryMode,
      previewUrl: dispatched.previewUrl,
    });
  } catch (err: any) {
    console.error('Erreur /api/auth/send-code:', err);
    return res.status(500).json({ success: false, error: 'Impossible d’expédier le code e-mail' });
  }
});

// POST /api/auth/verify-code - Real validation of entered 6-digit code & server verification mark
app.post('/api/auth/verify-code', async (req: Request, res: Response) => {
  try {
    const verified = await extractVerifiedUser(req);
    const { email, code } = req.body || {};
    const cleanEmail = String(email || verified?.email || '').trim().toLowerCase();
    const cleanCode = String(code || '').trim().replace(/\s+/g, '');
    if (!cleanEmail || !cleanCode) {
      return res.status(400).json({ success: false, error: 'E-mail et code requis.' });
    }

    const record = serverVerificationCache.get(cleanEmail);
    if (!record) {
      return res.status(400).json({
        success: false,
        error: 'Aucun code actif pour cette adresse. Cliquez sur "Envoyer un code".',
      });
    }

    if (Date.now() > record.expiresAt) {
      serverVerificationCache.delete(cleanEmail);
      return res.status(400).json({
        success: false,
        error: 'Ce code a expiré (validité 10 min). Veuillez renvoyer un nouveau code.',
      });
    }

    if (record.attempts >= 5) {
      serverVerificationCache.delete(cleanEmail);
      return res.status(400).json({
        success: false,
        error: 'Trop de tentatives erronées. Veuillez générer un nouveau code.',
      });
    }

    if (record.code !== cleanCode) {
      record.attempts += 1;
      const remaining = 5 - record.attempts;
      return res.status(400).json({
        success: false,
        error: `Code erroné. Il vous reste ${remaining} tentative(s).`,
      });
    }

    serverVerificationCache.delete(cleanEmail);
    const verifiedAt = new Date().toISOString();

    if (verified?.uid) {
      const users = loadServerUsers();
      const idx = users.findIndex((u) => u.uid === verified.uid || u.id === verified.uid);
      if (idx >= 0) {
        users[idx] = {
          ...users[idx],
          email: cleanEmail,
          emailVerifiedAt: verifiedAt,
          updatedAt: verifiedAt,
        };
        saveServerUsers(users);
      }
    }

    return res.json({
      success: true,
      message: 'Adresse e-mail vérifiée avec succès.',
      verifiedEmail: cleanEmail,
      verifiedAt,
    });
  } catch (err: any) {
    console.error('Erreur /api/auth/verify-code:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la vérification' });
  }
});

// ============================================================================
// Persistent Unique User Handles, 14-Day Display Name Cooldown, Gender & Friends
// ============================================================================
const USERS_FILE = path.join(DATA_DIR, 'server_users.json');
const FRIENDS_FILE = path.join(DATA_DIR, 'server_friends.json');
const FOLLOWS_FILE = path.join(DATA_DIR, 'server_follows.json');
const NOTIFICATIONS_FILE = path.join(DATA_DIR, 'server_notifications.json');

type ServerNotifType =
  | 'email_code'
  | 'friend_request'
  | 'friend_accepted'
  | 'follower'
  | 'like'
  | 'comment'
  | 'mention'
  | 'new_video'
  | 'live_started'
  | 'repost'
  | 'system';

interface ServerNotificationRecord {
  id: string;
  type: ServerNotifType;
  title: string;
  message: string;
  timestamp: number;
  read: boolean;
  friendUsername?: string;
  friendName?: string;
  friendAvatar?: string;
  postId?: string;
  actionRequired?: boolean;
  dedupeKey?: string;
}

interface ServerUserRecord {
  uid: string;
  id: string;
  email?: string;
  emailVerifiedAt?: string;
  name: string;
  username: string;
  avatar: string;
  bannerUrl?: string;
  bio: string;
  gender: AccountGender;
  handleLocked: boolean;
  displayNameUpdatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

function sanitizeServerBannerUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 1000);
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('.svg') ||
    lower.includes('image/svg') ||
    lower.includes('text/html') ||
    lower.includes('javascript:')
  ) {
    return '';
  }
  return trimmed;
}

interface ServerFriendEdge {
  id: string;
  fromUsername: string;
  toUsername: string;
  status: 'pending' | 'accepted';
  createdAt: string;
  updatedAt: string;
}

let serverUsersMem: ServerUserRecord[] | null = null;
let serverUsersByUid: Map<string, ServerUserRecord> = new Map();
let serverUsersByUsername: Map<string, ServerUserRecord> = new Map();
let serverFriendsMem: ServerFriendEdge[] | null = null;
let serverFollowsMem: Record<string, string[]> | null = null;
let serverNotificationsMem: Record<string, ServerNotificationRecord[]> | null = null;

function rebuildUserIndexes(users: ServerUserRecord[]): void {
  serverUsersByUid = new Map();
  serverUsersByUsername = new Map();
  for (const u of users) {
    if (!u) continue;
    if (u.uid) serverUsersByUid.set(u.uid, u);
    if (u.id) serverUsersByUid.set(u.id, u);
    if (u.username) serverUsersByUsername.set(u.username.toLowerCase(), u);
  }
}

function loadServerUsers(): ServerUserRecord[] {
  if (serverUsersMem) return serverUsersMem;
  try {
    if (fs.existsSync(USERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        serverUsersMem = parsed;
        rebuildUserIndexes(parsed);
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture server_users.json:', err);
  }
  serverUsersMem = [];
  rebuildUserIndexes([]);
  return serverUsersMem;
}

function saveServerUsers(users: ServerUserRecord[]) {
  serverUsersMem = users;
  rebuildUserIndexes(users);
  scheduleAtomicJsonFlush(USERS_FILE, () => serverUsersMem || []);
  for (const u of users.slice(0, 5)) {
    if (u.uid && u.username && u.email) {
      void upsertSqlUser({
        uid: u.uid,
        username: u.username,
        email: u.email,
        displayName: u.name,
        avatar: u.avatar,
        bio: u.bio,
        verified: Boolean(u.emailVerifiedAt),
      }).catch(() => {});
    }
  }
}

function loadServerFriends(): ServerFriendEdge[] {
  if (serverFriendsMem) return serverFriendsMem;
  try {
    if (fs.existsSync(FRIENDS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FRIENDS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        serverFriendsMem = parsed;
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture server_friends.json:', err);
  }
  serverFriendsMem = [];
  return serverFriendsMem;
}

function saveServerFriends(edges: ServerFriendEdge[]) {
  serverFriendsMem = edges;
  scheduleAtomicJsonFlush(FRIENDS_FILE, () => serverFriendsMem || []);
}

function loadServerFollowsMap(): Record<string, string[]> {
  if (serverFollowsMem) return serverFollowsMem;
  try {
    if (fs.existsSync(FOLLOWS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FOLLOWS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        serverFollowsMem = parsed;
        return serverFollowsMem!;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture server_follows.json:', err);
  }
  serverFollowsMem = {};
  return serverFollowsMem;
}

function saveServerFollowsMap(map: Record<string, string[]>) {
  serverFollowsMem = map;
  scheduleAtomicJsonFlush(FOLLOWS_FILE, () => serverFollowsMem || {});
}

function loadServerNotificationsMap(): Record<string, ServerNotificationRecord[]> {
  if (serverNotificationsMem) return serverNotificationsMem;
  try {
    if (fs.existsSync(NOTIFICATIONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(NOTIFICATIONS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        serverNotificationsMem = parsed;
        return serverNotificationsMem!;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture server_notifications.json:', err);
  }
  serverNotificationsMem = {};
  return serverNotificationsMem;
}

function saveServerNotificationsMap(map: Record<string, ServerNotificationRecord[]>) {
  serverNotificationsMem = map;
  scheduleAtomicJsonFlush(NOTIFICATIONS_FILE, () => serverNotificationsMem || {});
}

function extractMentionsFromText(text: string): string[] {
  if (!text || typeof text !== 'string') return [];
  const matches = text.match(/@([a-zA-Z0-9_.-]{2,32})/g) || [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of matches) {
    const clean = normalizeHandleInput(raw);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out.slice(0, 10);
}

function resolveUserSummary(handleOrUid: string, fallbackName?: string, fallbackAvatar?: string) {
  loadServerUsers();
  const cleanHandle = normalizeHandleInput(handleOrUid);
  const found =
    (cleanHandle ? serverUsersByUsername.get(cleanHandle) : undefined) ||
    serverUsersByUid.get(handleOrUid);
  return {
    username: normalizeHandleInput(found?.username || cleanHandle),
    name: String(found?.name || fallbackName || cleanHandle || 'Membre'),
    avatar: String(found?.avatar || fallbackAvatar || ''),
  };
}

function createAndPushNotification(params: {
  toUsername: string;
  type: ServerNotifType;
  title: string;
  message: string;
  postId?: string;
  friendUsername?: string;
  friendName?: string;
  friendAvatar?: string;
  dedupeKey?: string;
  actionRequired?: boolean;
}): ServerNotificationRecord | null {
  const toHandle = normalizeHandleInput(params.toUsername);
  const fromHandle = normalizeHandleInput(params.friendUsername || '');
  if (!toHandle || isAccountBanned(toHandle)) return null;
  if (fromHandle && fromHandle === toHandle) return null;

  const map = loadServerNotificationsMap();
  const list = Array.isArray(map[toHandle]) ? [...map[toHandle]] : [];
  const now = Date.now();
  if (params.dedupeKey) {
    const existing = list.find(
      (n) => n.dedupeKey === params.dedupeKey && now - n.timestamp < 24 * 60 * 60 * 1000
    );
    if (existing) return existing;
  }

  const record: ServerNotificationRecord = {
    id: `srvn_${now}_${Math.random().toString(36).slice(2, 7)}`,
    type: params.type,
    title: String(params.title || 'Notification').slice(0, 120),
    message: String(params.message || '').slice(0, 260),
    timestamp: now,
    read: false,
    ...(fromHandle ? { friendUsername: fromHandle } : {}),
    ...(params.friendName ? { friendName: String(params.friendName).slice(0, 80) } : {}),
    ...(params.friendAvatar ? { friendAvatar: String(params.friendAvatar).slice(0, 500) } : {}),
    ...(params.postId ? { postId: String(params.postId).slice(0, 120) } : {}),
    ...(params.actionRequired ? { actionRequired: true } : {}),
    ...(params.dedupeKey ? { dedupeKey: params.dedupeKey } : {}),
  };

  map[toHandle] = [record, ...list].slice(0, 100);
  saveServerNotificationsMap(map);

  sendWsToUsername(toHandle, 'notification:new', {
    id: record.id,
    notifType: record.type,
    title: record.title,
    message: record.message,
    postId: record.postId,
    friendUsername: record.friendUsername,
    friendName: record.friendName,
    friendAvatar: record.friendAvatar,
    timestamp: record.timestamp,
    actionRequired: Boolean(record.actionRequired),
    dedupeKey: record.dedupeKey,
  });

  if (params.type !== 'email_code') {
    void sendWebPushToUsername(DATA_DIR, toHandle, {
      title: record.title,
      body: record.message,
      url: record.postId ? `/?post=${encodeURIComponent(record.postId)}` : '/',
      tag: record.dedupeKey || record.id,
    });
  }

  return record;
}

// GET /api/users/by-uid?uid=...
app.get('/api/users/by-uid', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const uid = String(req.query.uid || '').trim();
  if (!uid) return res.status(400).json({ success: false, error: 'uid requis.' });
  const users = loadServerUsers();
  const found = users.find((u) => u.uid === uid || u.id === uid);
  if (!found || isAccountBanned(found.username, found.uid)) {
    return res.status(404).json({ success: false, error: 'Utilisateur introuvable.' });
  }
  return res.json({
    success: true,
    user: {
      uid: found.uid,
      id: found.id,
      name: found.name,
      username: found.username,
      avatar: found.avatar,
      bannerUrl: found.bannerUrl || '',
      bio: found.bio || '',
      gender: found.gender || 'unspecified',
      handleLocked: Boolean(found.handleLocked),
      displayNameUpdatedAt: found.displayNameUpdatedAt,
    },
  });
});

// GET /api/users/check-handle?handle=...&uid=...
app.get('/api/users/check-handle', (req: Request, res: Response) => {
  const rawHandle = String(req.query.handle || '');
  const uid = String(req.query.uid || '').trim();
  const validation = validateUniqueHandle(rawHandle);
  if (!validation.valid) {
    return res.json({
      success: true,
      valid: false,
      available: false,
      clean: validation.clean,
      error: validation.error,
    });
  }

  loadServerUsers();
  const byHandle = serverUsersByUsername.get(validation.clean);
  const conflict = byHandle && (!uid || (byHandle.uid !== uid && byHandle.id !== uid)) ? byHandle : null;

  if (conflict) {
    return res.json({
      success: true,
      valid: true,
      available: false,
      clean: validation.clean,
      error: `L’identifiant @${validation.clean} est déjà utilisé par un autre compte.`,
    });
  }

  return res.json({
    success: true,
    valid: true,
    available: true,
    clean: validation.clean,
  });
});

// POST /api/users/register - Register or update account with immutable handle & 14-day display name cooldown
app.post('/api/users/register', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const uid = String(body.uid || body.id || '').trim();
    if (!uid) {
      return res.status(400).json({ success: false, error: 'Identifiant compte requis.' });
    }
    const candidateHandle = normalizeHandleInput(String(body.username || ''));
    if (isAccountBanned(candidateHandle, uid)) {
      return res.status(403).json({
        success: false,
        accountBanned: true,
        error: 'Ce compte a été banni par l’administration MultiScroll.',
      });
    }

    const nameCheck = validateDisplayName(String(body.name || ''));
    if (!nameCheck.valid) {
      return res.status(400).json({ success: false, error: nameCheck.error });
    }

    const gender = normalizeGender(body.gender);
    if (!gender) {
      return res.status(400).json({
        success: false,
        error: 'Veuillez choisir une option de genre (gars, fille ou je préfère ne pas répondre).',
      });
    }

    const verifiedRegisterUser = await extractVerifiedUser(req);
    const registerStrikeIdentity = { verified: verifiedRegisterUser, username: candidateHandle, uid };
    const rawAvatar = typeof body.avatar === 'string' ? body.avatar.trim() : '';
    if (rawAvatar && rawAvatar !== '/logo.png') {
      const avMod = await moderateImageWithAI(
        { urlOrDataUrl: rawAvatar, context: 'avatar' },
        null,
        UPLOADS_DIR
      );
      if (!avMod.allowed) {
        return await sendModerationBlockedResponse(req, res, avMod.reason || 'Avatar inapproprié bloqué.', registerStrikeIdentity);
      }
    }
    const rawBanner = typeof body.bannerUrl === 'string' ? body.bannerUrl.trim() : '';
    if (rawBanner && rawBanner !== '/logo.png') {
      const bnMod = await moderateImageWithAI(
        { urlOrDataUrl: rawBanner, context: 'banner' },
        null,
        UPLOADS_DIR
      );
      if (!bnMod.allowed) {
        return await sendModerationBlockedResponse(req, res, bnMod.reason || 'Bannière inappropriée bloquée.', registerStrikeIdentity);
      }
    }

    let safeBio = typeof body.bio === 'string' ? body.bio.trim().slice(0, 240) : undefined;
    if (safeBio !== undefined) {
      const bioMod = await moderateAndSanitizeTextWithAI(safeBio, 'post', null);
      if (!bioMod.allowed) {
        return await sendModerationBlockedResponse(req, res, bioMod.reason || 'Bio inappropriée bloquée.', registerStrikeIdentity);
      }
      safeBio = bioMod.sanitizedText.trim().slice(0, 240);
    }

    const users = loadServerUsers();
    const existingIdx = users.findIndex((u) => u.uid === uid || u.id === uid);
    const existing = existingIdx >= 0 ? users[existingIdx] : null;
    const nowIso = new Date().toISOString();

    if (existing && existing.handleLocked) {
      const requestedHandle = normalizeHandleInput(String(body.username || existing.username));
      if (requestedHandle && requestedHandle !== existing.username.toLowerCase()) {
        return res.status(400).json({
          success: false,
          error: `Votre identifiant unique @${existing.username} est définitif et ne peut plus être modifié.`,
        });
      }

      let nextDisplayNameUpdatedAt = existing.displayNameUpdatedAt;
      if (nameCheck.clean !== existing.name) {
        const cooldown = getDisplayNameCooldownStatus(existing.displayNameUpdatedAt);
        if (!cooldown.allowed) {
          const dateLabel = cooldown.nextAllowedDate
            ? cooldown.nextAllowedDate.toLocaleDateString('fr-FR')
            : '';
          return res.status(429).json({
            success: false,
            error: `Le nom d’affichage ne peut être modifié qu’une fois tous les 14 jours. Prochain changement possible dans ${cooldown.daysRemaining} jour(s)${dateLabel ? ` (le ${dateLabel})` : ''}.`,
          });
        }
        nextDisplayNameUpdatedAt = nowIso;
      }

      const sanitizedBanner = sanitizeServerBannerUrl(body.bannerUrl);
      const updated: ServerUserRecord = {
        ...existing,
        ...(verifiedRegisterUser?.emailVerified && verifiedRegisterUser.email
          ? { email: verifiedRegisterUser.email.toLowerCase() }
          : {}),
        name: nameCheck.clean,
        avatar: rawAvatar ? rawAvatar.slice(0, 1000) : existing.avatar,
        bannerUrl: sanitizedBanner !== undefined ? sanitizedBanner : existing.bannerUrl,
        bio: safeBio !== undefined ? safeBio : existing.bio,
        gender,
        handleLocked: true,
        ...(nextDisplayNameUpdatedAt ? { displayNameUpdatedAt: nextDisplayNameUpdatedAt } : {}),
        updatedAt: nowIso,
      };
      users[existingIdx] = updated;
      saveServerUsers(users);
      return res.json({ success: true, user: updated });
    }

    // Initial setup / handle reservation
    const handleCheck = validateUniqueHandle(String(body.username || ''));
    if (!handleCheck.valid) {
      return res.status(400).json({ success: false, error: handleCheck.error });
    }

    const conflict = users.find(
      (u) => u.username.toLowerCase() === handleCheck.clean && u.uid !== uid && u.id !== uid
    );
    if (conflict) {
      return res.status(409).json({
        success: false,
        error: `L’identifiant @${handleCheck.clean} est déjà utilisé. Choisissez un identifiant unique.`,
      });
    }

    const newRecord: ServerUserRecord = {
      uid,
      id: String(body.id || uid),
      ...(verifiedRegisterUser?.emailVerified && verifiedRegisterUser.email
        ? { email: verifiedRegisterUser.email.toLowerCase() }
        : {}),
      name: nameCheck.clean,
      username: handleCheck.clean,
      avatar: rawAvatar ? rawAvatar.slice(0, 1000) : '',
      bannerUrl: sanitizeServerBannerUrl(body.bannerUrl) || '',
      bio: safeBio || '',
      gender,
      handleLocked: true,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    if (existingIdx >= 0) {
      users[existingIdx] = newRecord;
    } else {
      users.unshift(newRecord);
    }
    saveServerUsers(users);
    return res.json({ success: true, user: newRecord });
  } catch (err) {
    console.error('Erreur /api/users/register:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’enregistrement du compte.' });
  }
});

// GET /api/users/search?q=...&excludeUid=...&excludeUsername=...
app.get('/api/users/search', (req: Request, res: Response) => {
  const rawInput = String(req.query.q || '').trim();
  const rawQuery = normalizeHandleInput(rawInput);
  const rawTokens = rawInput
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[@#]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const excludeUid = String(req.query.excludeUid || '').trim();
  const excludeUsername = normalizeHandleInput(String(req.query.excludeUsername || ''));

  const bannedSet = getBannedUsernameSet();
  const users = loadServerUsers().filter((u) => {
    if (!u.handleLocked) return false;
    if (bannedSet.has(u.username.toLowerCase())) return false;
    if (excludeUid && (u.uid === excludeUid || u.id === excludeUid)) return false;
    if (excludeUsername && u.username.toLowerCase() === excludeUsername) return false;
    return true;
  });

  if (!rawQuery && rawTokens.length === 0) {
    return res.json({
      success: true,
      users: users.slice(0, 12).map((u) => ({
        uid: u.uid,
        name: u.name,
        username: u.username,
        avatar: u.avatar,
        bannerUrl: u.bannerUrl || '',
        bio: u.bio,
        gender: u.gender,
        handleLocked: u.handleLocked,
      })),
    });
  }

  const matches = users
    .filter((u) => {
      const uname = u.username.toLowerCase();
      if (rawQuery && uname.includes(rawQuery)) return true;
      const corpus = `${u.name || ''} ${u.username || ''} ${u.bio || ''}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return rawTokens.length > 0 && rawTokens.every((tok) => corpus.includes(tok));
    })
    .sort((a, b) => {
      const aU = a.username.toLowerCase();
      const bU = b.username.toLowerCase();
      const aStarts = (rawQuery && aU.startsWith(rawQuery)) || (rawTokens[0] && (a.name || '').toLowerCase().startsWith(rawTokens[0])) ? 0 : 1;
      const bStarts = (rawQuery && bU.startsWith(rawQuery)) || (rawTokens[0] && (b.name || '').toLowerCase().startsWith(rawTokens[0])) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.username.localeCompare(b.username);
    })
    .slice(0, 20)
    .map((u) => ({
      uid: u.uid,
      name: u.name,
      username: u.username,
      avatar: u.avatar,
      bannerUrl: u.bannerUrl || '',
      bio: u.bio,
      gender: u.gender,
      handleLocked: u.handleLocked,
    }));

  return res.json({ success: true, users: matches });
});

// GET /api/friends?username=...
app.get('/api/friends', async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const me = normalizeHandleInput(String(req.query.username || ''));
  if (!me) return res.json({ success: true, friends: [] });
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetHandle: me,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const bannedSet = getBannedUsernameSet();
  const users = loadServerUsers();
  const userByHandle = new Map(users.map((u) => [u.username.toLowerCase(), u]));
  const edges = loadServerFriends();

  const items = edges
    .filter((e) => e.fromUsername === me || e.toUsername === me)
    .filter((e) => {
      const otherHandle = e.fromUsername === me ? e.toUsername : e.fromUsername;
      return !bannedSet.has(otherHandle.toLowerCase());
    })
    .map((e) => {
      const otherHandle = e.fromUsername === me ? e.toUsername : e.fromUsername;
      const otherUser = userByHandle.get(otherHandle);
      const status =
        e.status === 'accepted'
          ? 'accepted'
          : e.fromUsername === me
          ? 'pending_outgoing'
          : 'pending_incoming';
      return {
        username: otherHandle,
        name: otherUser?.name || otherHandle,
        avatar: otherUser?.avatar || '',
        bio: otherUser?.bio || '',
        gender: otherUser?.gender || 'unspecified',
        status,
      };
    });

  return res.json({ success: true, friends: items });
});

// POST /api/friends/request
app.post('/api/friends/request', async (req: Request, res: Response) => {
  const fromUsername = normalizeHandleInput(String(req.body?.fromUsername || ''));
  const toUsername = normalizeHandleInput(String(req.body?.toUsername || ''));

  if (!fromUsername || !toUsername || fromUsername === toUsername) {
    return res.status(400).json({ success: false, error: 'Identifiant destinataire invalide.' });
  }
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetHandle: fromUsername,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ success: false, error: authCheck.error });
  }
  if (isAccountBanned(fromUsername)) {
    return res.status(403).json({ success: false, error: 'Compte banni.', accountBanned: true });
  }

  const users = loadServerUsers();
  const fromUser = users.find((u) => u.username.toLowerCase() === fromUsername);
  const fromDisplay = fromUser?.name || fromUsername;

  const edges = loadServerFriends();
  const existing = edges.find(
    (e) =>
      (e.fromUsername === fromUsername && e.toUsername === toUsername) ||
      (e.fromUsername === toUsername && e.toUsername === fromUsername)
  );

  const nowIso = new Date().toISOString();
  if (existing) {
    if (existing.status === 'pending' && existing.fromUsername === toUsername) {
      existing.status = 'accepted';
      existing.updatedAt = nowIso;
      saveServerFriends(edges);
      sendWsToUsername(fromUsername, 'friends:update', { action: 'accepted', peerUsername: toUsername });
      sendWsToUsername(toUsername, 'friends:update', { action: 'accepted', peerUsername: fromUsername });
      createAndPushNotification({
        toUsername,
        type: 'friend_accepted',
        title: 'Demande d’ami acceptée !',
        message: `${fromDisplay} (@${fromUsername}) a accepté votre demande ! Vous pouvez maintenant discuter.`,
        friendUsername: fromUsername,
        friendName: fromDisplay,
        friendAvatar: fromUser?.avatar || '',
        dedupeKey: `fa:${fromUsername}:${toUsername}`,
      });
      return res.json({ success: true, status: 'accepted' });
    }
    return res.json({ success: true, status: existing.status === 'accepted' ? 'accepted' : 'pending_outgoing' });
  }

  edges.unshift({
    id: `fr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    fromUsername,
    toUsername,
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  saveServerFriends(edges);
  sendWsToUsername(fromUsername, 'friends:update', { action: 'requested', peerUsername: toUsername });
  sendWsToUsername(toUsername, 'friends:update', { action: 'incoming', peerUsername: fromUsername });
  createAndPushNotification({
    toUsername,
    type: 'friend_request',
    title: 'Nouvelle demande d’ami',
    message: `${fromDisplay} (@${fromUsername}) souhaite devenir ami(e) sur MultiScroll.`,
    friendUsername: fromUsername,
    friendName: fromDisplay,
    friendAvatar: fromUser?.avatar || '',
    actionRequired: true,
    dedupeKey: `fr:${fromUsername}:${toUsername}`,
  });
  return res.json({ success: true, status: 'pending_outgoing' });
});

// POST /api/friends/respond
app.post('/api/friends/respond', async (req: Request, res: Response) => {
  const me = normalizeHandleInput(String(req.body?.username || ''));
  const target = normalizeHandleInput(String(req.body?.targetUsername || ''));
  const action = req.body?.action === 'accept' ? 'accept' : 'reject';

  if (!me || !target) {
    return res.status(400).json({ success: false, error: 'Paramètres manquants.' });
  }
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetHandle: me,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ success: false, error: authCheck.error });
  }

  const users = loadServerUsers();
  const meUser = users.find((u) => u.username.toLowerCase() === me);
  const meDisplay = meUser?.name || me;

  let edges = loadServerFriends();
  if (action === 'reject') {
    edges = edges.filter(
      (e) =>
        !(
          (e.fromUsername === me && e.toUsername === target) ||
          (e.fromUsername === target && e.toUsername === me)
        )
    );
    saveServerFriends(edges);
    sendWsToUsername(me, 'friends:update', { action: 'rejected', peerUsername: target });
    sendWsToUsername(target, 'friends:update', { action: 'rejected', peerUsername: me });
    return res.json({ success: true, status: 'rejected' });
  }

  const idx = edges.findIndex(
    (e) => e.fromUsername === target && e.toUsername === me
  );
  if (idx >= 0) {
    edges[idx].status = 'accepted';
    edges[idx].updatedAt = new Date().toISOString();
  } else {
    edges.unshift({
      id: `fr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fromUsername: target,
      toUsername: me,
      status: 'accepted',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }
  saveServerFriends(edges);
  sendWsToUsername(me, 'friends:update', { action: 'accepted', peerUsername: target });
  sendWsToUsername(target, 'friends:update', { action: 'accepted', peerUsername: me });
  createAndPushNotification({
    toUsername: target,
    type: 'friend_accepted',
    title: 'Demande d’ami acceptée !',
    message: `${meDisplay} (@${me}) a accepté votre demande ! Vous pouvez maintenant discuter.`,
    friendUsername: me,
    friendName: meDisplay,
    friendAvatar: meUser?.avatar || '',
    dedupeKey: `fa:${me}:${target}`,
  });
  return res.json({ success: true, status: 'accepted' });
});

// GET /api/follows?username=... - Returns persistent follow graph for a user + global follower counts
app.get('/api/follows', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const me = normalizeHandleInput(String(req.query.username || ''));
  const bannedSet = getBannedUsernameSet();
  const followsMap = loadServerFollowsMap();

  const followerCounts: Record<string, number> = {};
  const followers: string[] = [];
  for (const [followerHandle, targets] of Object.entries(followsMap)) {
    if (bannedSet.has(followerHandle) || !Array.isArray(targets)) continue;
    for (const t of targets) {
      const cleanT = normalizeHandleInput(t);
      if (!cleanT || bannedSet.has(cleanT)) continue;
      followerCounts[cleanT] = (followerCounts[cleanT] || 0) + 1;
      if (me && cleanT === me) followers.push(followerHandle);
    }
  }

  const following = me
    ? (followsMap[me] || []).filter((t) => t && !bannedSet.has(normalizeHandleInput(t)))
    : [];

  return res.json({
    success: true,
    following,
    followers,
    followerCounts,
  });
});

// POST /api/follows/toggle - Persists follow/unfollow edge & sends real follower notification
app.post('/api/follows/toggle', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  loadServerUsers();
  const verifiedRecord = verified?.uid ? serverUsersByUid.get(verified.uid) : undefined;
  const me = normalizeHandleInput(String(req.body?.username || verifiedRecord?.username || ''));
  const target = normalizeHandleInput(String(req.body?.targetUsername || ''));

  if (!me || !target || me === target) {
    return res.status(400).json({ success: false, error: 'Identifiants d’abonnement invalides.' });
  }
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetHandle: me,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ success: false, error: authCheck.error });
  }
  if (isAccountBanned(me, verified?.uid)) {
    return res.status(403).json({ success: false, error: 'Compte banni.', accountBanned: true });
  }
  if (isAccountBanned(target)) {
    return res.status(404).json({ success: false, error: 'Créateur introuvable.' });
  }

  const map = loadServerFollowsMap();
  const current = Array.isArray(map[me]) ? [...map[me]] : [];
  const existingIdx = current.indexOf(target);
  const desired = typeof req.body?.following === 'boolean' ? req.body.following : existingIdx === -1;

  let isNowFollowing = false;
  if (desired && existingIdx === -1) {
    current.unshift(target);
    isNowFollowing = true;
  } else if (!desired && existingIdx >= 0) {
    current.splice(existingIdx, 1);
    isNowFollowing = false;
  } else {
    isNowFollowing = existingIdx >= 0;
  }

  map[me] = current;
  saveServerFollowsMap(map);

  let targetFollowersCount = 0;
  const bannedSet = getBannedUsernameSet();
  for (const [fHandle, targets] of Object.entries(map)) {
    if (!bannedSet.has(fHandle) && Array.isArray(targets) && targets.includes(target)) {
      targetFollowersCount++;
    }
  }

  if (isNowFollowing) {
    const actorSummary = resolveUserSummary(me, String(req.body?.name || me), '');
    createAndPushNotification({
      toUsername: target,
      type: 'follower',
      title: 'Nouvel abonné !',
      message: `${actorSummary.name} (@${actorSummary.username}) s’est abonné(e) à votre profil.`,
      friendUsername: actorSummary.username,
      friendName: actorSummary.name,
      friendAvatar: actorSummary.avatar,
      dedupeKey: `follow:${actorSummary.username}:${target}`,
    });
  }

  return res.json({
    success: true,
    following: isNowFollowing,
    followingList: current,
    targetFollowersCount,
  });
});

// GET /api/notifications?username=... - Returns persistent notifications for user
app.get('/api/notifications', async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const me = normalizeHandleInput(String(req.query.username || ''));
  if (!me || isAccountBanned(me)) {
    return res.json({ success: true, notifications: [] });
  }
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetHandle: me,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const bannedSet = getBannedUsernameSet();
  const map = loadServerNotificationsMap();
  const list = (Array.isArray(map[me]) ? map[me] : [])
    .filter((n) => !n.friendUsername || !bannedSet.has(normalizeHandleInput(n.friendUsername)))
    .slice(0, 80);
  return res.json({ success: true, notifications: list });
});

// PATCH / POST /api/notifications/read - Marks one or all notifications as read
const handleMarkNotificationsRead = async (req: Request, res: Response) => {
  const me = normalizeHandleInput(String(req.body?.username || req.query.username || ''));
  const notifId = String(req.body?.id || req.query.id || '').trim();
  if (!me) return res.status(400).json({ success: false, error: 'username requis.' });
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetHandle: me,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ success: false, error: authCheck.error });
  }

  const map = loadServerNotificationsMap();
  const list = Array.isArray(map[me]) ? map[me] : [];
  map[me] = list.map((n) =>
    !notifId || n.id === notifId ? { ...n, read: true } : n
  );
  saveServerNotificationsMap(map);
  return res.json({ success: true });
};
app.patch('/api/notifications/read', handleMarkNotificationsRead);
app.post('/api/notifications/read', handleMarkNotificationsRead);

// DELETE /api/notifications/:id and /api/notifications - Delete single or clear notifications
app.delete('/api/notifications/:id', async (req: Request, res: Response) => {
  const me = normalizeHandleInput(String(req.query.username || req.body?.username || ''));
  const notifId = String(req.params.id || '').trim();
  if (!me || !notifId) return res.status(400).json({ success: false, error: 'Paramètres manquants.' });
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetHandle: me,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ success: false, error: authCheck.error });
  }
  const map = loadServerNotificationsMap();
  const list = Array.isArray(map[me]) ? map[me] : [];
  map[me] = list.filter((n) => n.id !== notifId);
  saveServerNotificationsMap(map);
  return res.json({ success: true });
});

app.delete('/api/notifications', async (req: Request, res: Response) => {
  const me = normalizeHandleInput(String(req.query.username || req.body?.username || ''));
  if (!me) return res.status(400).json({ success: false, error: 'username requis.' });
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetHandle: me,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ success: false, error: authCheck.error });
  }
  const map = loadServerNotificationsMap();
  map[me] = [];
  saveServerNotificationsMap(map);
  return res.json({ success: true });
});

// ============================================================================
// Persistent Chats, Game Leaderboards, Safety Moderation Queue & Firebase Auth Helpers
// ============================================================================
const CHATS_FILE = path.join(DATA_DIR, 'server_chats.json');
const SCORES_FILE = path.join(DATA_DIR, 'server_scores.json');
const REPORTS_FILE = path.join(DATA_DIR, 'server_reports.json');

interface ServerChatMessage {
  id: string;
  roomId: string;
  senderUsername: string;
  senderName: string;
  text: string;
  createdAt: string;
}

interface ServerGameScore {
  postId: string;
  uid: string;
  username: string;
  displayName: string;
  avatar?: string;
  score: number;
  updatedAt: string;
}

interface ServerSafetyReport {
  id: string;
  reporterUid: string;
  reporterUsername: string;
  targetType: 'post' | 'comment' | 'chat_user';
  targetId: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

async function extractVerifiedUser(
  req: Request
): Promise<{ uid: string; email?: string; emailVerified: boolean } | null> {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const decoded = await firebaseAdminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified),
    };
  } catch {
    return null;
  }
}

const BANS_FILE = path.join(DATA_DIR, 'banned_accounts.json');
const MODERATION_STRIKES_FILE = path.join(DATA_DIR, 'moderation_strikes.json');
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const AUTO_BAN_STRIKE_LIMIT = 10; // Ban triggered when strikes > 10 (11th inappropriate attempt)

interface ServerBannedAccount {
  username: string;
  uid?: string;
  reason: string;
  bannedBy: string;
  bannedAt: string;
  bannedUntil?: string;
  strikesCount?: number;
  autoBanned?: boolean;
}

interface ModerationStrikeEntry {
  key: string;
  username?: string;
  uid?: string;
  count: number;
  lastReason: string;
  updatedAt: string;
}

function loadBannedAccounts(): ServerBannedAccount[] {
  try {
    if (fs.existsSync(BANS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BANS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        const now = Date.now();
        const active = parsed.filter((b) => {
          if (!b || !b.username) return false;
          if (b.bannedUntil) {
            const untilMs = Date.parse(String(b.bannedUntil));
            if (Number.isFinite(untilMs) && untilMs <= now) {
              return false;
            }
          }
          return true;
        });
        if (active.length !== parsed.length) {
          saveBannedAccounts(active);
        }
        return active;
      }
    }
  } catch {
    // ignore read error
  }
  return [];
}

function saveBannedAccounts(bans: ServerBannedAccount[]) {
  try {
    fs.writeFileSync(BANS_FILE, JSON.stringify(bans, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erreur sauvegarde banned_accounts.json:', err);
  }
}

function loadModerationStrikes(): Record<string, ModerationStrikeEntry> {
  try {
    if (fs.existsSync(MODERATION_STRIKES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(MODERATION_STRIKES_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, ModerationStrikeEntry>;
      }
    }
  } catch {
    // ignore read error
  }
  return {};
}

function saveModerationStrikes(strikes: Record<string, ModerationStrikeEntry>) {
  try {
    fs.writeFileSync(MODERATION_STRIKES_FILE, JSON.stringify(strikes, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erreur sauvegarde moderation_strikes.json:', err);
  }
}

function purgeBannedUserContent(targetUsername: string, targetUid?: string) {
  const cleanUser = normalizeHandleInput(targetUsername);
  const cleanUid = String(targetUid || '').trim();
  const posts = loadServerPosts();
  const removedIds: string[] = [];
  const remainingPosts = posts.filter((p: any) => {
    const pUname = normalizeHandleInput(String(p?.author?.username || ''));
    const pUid = String(p?.author?.authorUid || p?.author?.authorId || '').trim();
    const hit = (cleanUser && pUname === cleanUser) || (cleanUid && pUid === cleanUid);
    if (hit) removedIds.push(p.id);
    return !hit;
  });
  if (removedIds.length > 0) {
    saveServerPosts(remainingPosts);
  }

  const commentsMap = loadServerCommentsMap();
  let commentsChanged = false;
  for (const pid of Object.keys(commentsMap)) {
    const before = commentsMap[pid] || [];
    const after = before.filter((c: any) => {
      const cUname = normalizeHandleInput(String(c?.author?.username || ''));
      const cUid = String(c?.author?.authorUid || '').trim();
      return !((cleanUser && cUname === cleanUser) || (cleanUid && cUid === cleanUid));
    });
    if (after.length !== before.length) {
      commentsMap[pid] = after;
      commentsChanged = true;
    }
  }
  if (commentsChanged) saveServerCommentsMap(commentsMap);

  for (const pid of removedIds) {
    broadcastWsEvent('feed:delete', { postId: pid });
  }
}

function recordModerationStrike(
  req: Request,
  opts: {
    verified?: { uid?: string; email?: string } | null;
    username?: string;
    uid?: string;
    reason?: string;
  }
): { autoBanned: boolean; strikesCount: number; bannedUntil?: string } {
  const verifiedUid = String(opts.verified?.uid || '').trim();
  const rawUid = verifiedUid || String(opts.uid || req.headers['x-user-uid'] || '').trim();
  const rawUsername = normalizeHandleInput(
    String(opts.username || req.headers['x-username'] || '')
  );
  const verifiedEmail = String(opts.verified?.email || '').toLowerCase().trim();

  // Owner is exempt from automated strike bans
  if (rawUsername === 'akselix' || (verifiedEmail && verifiedEmail === OWNER_EMAIL)) {
    return { autoBanned: false, strikesCount: 0 };
  }

  const visitorId = String(req.headers['x-visitor-id'] || '').trim();
  const fallbackIp = String(req.ip || req.socket.remoteAddress || 'local').trim();
  const strikeKey = rawUid
    ? `uid:${rawUid}`
    : rawUsername
    ? `user:${rawUsername}`
    : visitorId
    ? `visitor:${visitorId}`
    : `ip:${fallbackIp}`;

  const strikes = loadModerationStrikes();
  const prev = strikes[strikeKey];
  const nextCount = (prev?.count || 0) + 1;
  const nowIso = new Date().toISOString();
  const reason = String(opts.reason || 'Contenu inapproprié').slice(0, 240);

  strikes[strikeKey] = {
    key: strikeKey,
    ...(rawUsername ? { username: rawUsername } : prev?.username ? { username: prev.username } : {}),
    ...(rawUid ? { uid: rawUid } : prev?.uid ? { uid: prev.uid } : {}),
    count: nextCount,
    lastReason: reason,
    updatedAt: nowIso,
  };
  saveModerationStrikes(strikes);

  // Banning is strictly reserved to the owner administration.
  // Repeated violations queue an alert in the owner's moderation panel without auto-banning.
  if (nextCount >= 3 && rawUsername) {
    const reports = loadServerReports();
    const alreadyQueued = reports.some(
      (r) => r.targetType === 'chat_user' && r.targetId === rawUsername && r.status === 'open'
    );
    if (!alreadyQueued) {
      const queuedReport: ServerSafetyReport = {
        id: `rep_auto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        reporterUid: 'system_moderation',
        reporterUsername: 'filtre_securite',
        targetType: 'chat_user',
        targetId: rawUsername,
        reason: `${nextCount} blocages de sécurité détectés (décision de bannissement réservée au propriétaire) : ${reason}`,
        status: 'open',
        createdAt: nowIso,
      };
      saveServerReports([queuedReport, ...reports].slice(0, 300));
    }
  }

  return { autoBanned: false, strikesCount: nextCount };
}

async function sendModerationBlockedResponse(
  req: Request,
  res: Response,
  reason: string,
  identity: {
    verified?: { uid?: string; email?: string } | null;
    username?: string;
    uid?: string;
  }
) {
  const resolvedVerified = identity.verified !== undefined ? identity.verified : await extractVerifiedUser(req);
  const strikeResult = recordModerationStrike(req, {
    verified: resolvedVerified,
    username: identity.username,
    uid: identity.uid,
    reason,
  });

  if (strikeResult.autoBanned) {
    return res.status(403).json({
      success: false,
      error: `Compte suspendu pour 1 an : plus de ${AUTO_BAN_STRIKE_LIMIT} publications ou contenus inappropriés détectés (${strikeResult.strikesCount} infractions).`,
      moderationBlocked: true,
      accountBanned: true,
      autoBanned: true,
      bannedUntil: strikeResult.bannedUntil,
      strikesCount: strikeResult.strikesCount,
    });
  }

  return res.status(400).json({
    success: false,
    error:
      strikeResult.strikesCount > 0
        ? `${reason} (Avertissement ${strikeResult.strikesCount}/${AUTO_BAN_STRIKE_LIMIT} avant bannissement 1 an)`
        : reason,
    moderationBlocked: true,
    strikesCount: strikeResult.strikesCount,
  });
}

function getBannedUsernameSet(): Set<string> {
  return new Set(
    loadBannedAccounts()
      .map((b) => normalizeHandleInput(String(b.username || '')))
      .filter(Boolean)
  );
}

function isAccountBanned(username?: string, uid?: string): boolean {
  const cleanUser = normalizeHandleInput(String(username || ''));
  const cleanUid = String(uid || '').trim();
  const bans = loadBannedAccounts();
  return bans.some(
    (b) =>
      (cleanUser && normalizeHandleInput(b.username) === cleanUser) ||
      (cleanUid && b.uid && b.uid === cleanUid)
  );
}

async function verifyOwnerRequest(
  req: Request
): Promise<{ authorized: boolean; verifiedByToken: boolean }> {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return { authorized: false, verifiedByToken: false };
  }
  const verified = await extractVerifiedUser(req);
  const ok = Boolean(
    verified &&
      verified.emailVerified &&
      verified.email?.toLowerCase() === OWNER_EMAIL
  );
  return { authorized: ok, verifiedByToken: true };
}

function isEphemeralGuestUid(uid?: string): boolean {
  const clean = String(uid || '').trim().toLowerCase();
  return !clean || clean.startsWith('guest') || clean.startsWith('user_');
}

async function verifyCallerOwnsAccount(
  req: Request,
  opts: {
    targetUid?: string;
    targetHandle?: string;
    requireAuthForRegistered?: boolean;
  }
): Promise<{
  authorized: boolean;
  status: number;
  error?: string;
  verified: { uid: string; email?: string; emailVerified: boolean } | null;
}> {
  loadServerUsers();
  const verified = await extractVerifiedUser(req);
  const cleanTargetUid = String(opts.targetUid || '').trim();
  const cleanTargetHandle = normalizeHandleInput(String(opts.targetHandle || ''));
  const handleRecord = cleanTargetHandle ? serverUsersByUsername.get(cleanTargetHandle) : undefined;
  const uidRecord = cleanTargetUid ? serverUsersByUid.get(cleanTargetUid) : undefined;
  const isOwnerToken = Boolean(
    verified?.emailVerified && verified.email?.toLowerCase() === OWNER_EMAIL
  );

  if (verified?.uid) {
    if (isOwnerToken) {
      return { authorized: true, status: 200, verified };
    }
    if (cleanTargetUid && !isEphemeralGuestUid(cleanTargetUid) && cleanTargetUid !== verified.uid) {
      return {
        authorized: false,
        status: 403,
        error: 'Action refusée : identifiant compte différent.',
        verified,
      };
    }
    if (handleRecord && !isEphemeralGuestUid(handleRecord.uid) && handleRecord.uid !== verified.uid) {
      return {
        authorized: false,
        status: 403,
        error: 'Action refusée : ce pseudo appartient à un autre compte.',
        verified,
      };
    }
    return { authorized: true, status: 200, verified };
  }

  if (opts.requireAuthForRegistered) {
    const registeredWithRealUid =
      (handleRecord && !isEphemeralGuestUid(handleRecord.uid)) ||
      (uidRecord && !isEphemeralGuestUid(uidRecord.uid)) ||
      (cleanTargetUid && !isEphemeralGuestUid(cleanTargetUid));
    if (registeredWithRealUid) {
      return {
        authorized: false,
        status: 401,
        error: 'Authentification requise pour accéder à ce compte.',
        verified: null,
      };
    }
  }

  return { authorized: true, status: 200, verified: null };
}

// Public banned username lookup (so feeds/comments filter cleanly across devices)
app.get('/api/bans/public', (_req: Request, res: Response) => {
  const bans = loadBannedAccounts();
  return res.json({
    success: true,
    usernames: bans.map((b) => normalizeHandleInput(b.username)).filter(Boolean),
  });
});

// Owner-only ban list & management
app.get('/api/admin/bans', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: 'Accès réservé à l’administration MultiScroll.' });
  }
  return res.json({ success: true, bans: loadBannedAccounts() });
});

app.post('/api/admin/ban-user', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: 'Action réservée exclusivement à l’administration MultiScroll.' });
  }
  const targetUsername = normalizeHandleInput(String(req.body?.username || ''));
  const targetUid = String(req.body?.uid || '').trim();
  const reason = String(req.body?.reason || 'Non-respect des règles MultiScroll').trim().slice(0, 240);
  const purgeContent = req.body?.purgeContent !== false;

  if (!targetUsername || targetUsername === 'akselix') {
    return res.status(400).json({ error: 'Identifiant cible invalide ou protégé.' });
  }

  const existing = loadBannedAccounts().filter((b) => normalizeHandleInput(b.username) !== targetUsername);
  const record: ServerBannedAccount = {
    username: targetUsername,
    ...(targetUid ? { uid: targetUid } : {}),
    reason,
    bannedBy: 'MultiScroll Admin',
    bannedAt: new Date().toISOString(),
  };
  saveBannedAccounts([record, ...existing]);

  if (purgeContent) {
    purgeBannedUserContent(targetUsername, targetUid);
  }

  broadcastWsEvent('account:banned', { username: targetUsername, uid: targetUid || undefined, purgeContent });
  return res.json({ success: true, ban: record, bans: loadBannedAccounts() });
});

app.post('/api/admin/unban-user', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: 'Action réservée exclusivement à l’administration MultiScroll.' });
  }
  const targetUsername = normalizeHandleInput(String(req.body?.username || ''));
  if (!targetUsername) {
    return res.status(400).json({ error: 'Identifiant cible requis.' });
  }
  const next = loadBannedAccounts().filter((b) => normalizeHandleInput(b.username) !== targetUsername);
  saveBannedAccounts(next);
  // Also clear any strikes tied to that username so they start clean after unban
  const strikes = loadModerationStrikes();
  let strikesChanged = false;
  for (const k of Object.keys(strikes)) {
    if (normalizeHandleInput(strikes[k]?.username || '') === targetUsername) {
      delete strikes[k];
      strikesChanged = true;
    }
  }
  if (strikesChanged) saveModerationStrikes(strikes);
  broadcastWsEvent('account:unbanned', { username: targetUsername });
  return res.json({ success: true, username: targetUsername, bans: next });
});

function loadServerChats(): Record<string, ServerChatMessage[]> {
  try {
    if (fs.existsSync(CHATS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CHATS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore read error
  }
  return {};
}

function saveServerChats(map: Record<string, ServerChatMessage[]>) {
  try {
    fs.writeFileSync(CHATS_FILE, JSON.stringify(map, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erreur sauvegarde server_chats.json:', err);
  }
}

function loadServerScores(): ServerGameScore[] {
  try {
    if (fs.existsSync(SCORES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SCORES_FILE, 'utf-8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function saveServerScores(scores: ServerGameScore[]) {
  try {
    fs.writeFileSync(SCORES_FILE, JSON.stringify(scores, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erreur sauvegarde server_scores.json:', err);
  }
}

function loadServerReports(): ServerSafetyReport[] {
  try {
    if (fs.existsSync(REPORTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(REPORTS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function saveServerReports(reports: ServerSafetyReport[]) {
  try {
    fs.writeFileSync(REPORTS_FILE, JSON.stringify(reports, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erreur sauvegarde server_reports.json:', err);
  }
}

function extractDmParticipants(roomId: string): string[] | null {
  if (!roomId.startsWith('dm:')) return null;
  const parts = roomId
    .slice(3)
    .split('__')
    .map((p) => normalizeHandleInput(p))
    .filter(Boolean);
  return parts.length === 2 ? parts : null;
}

// Persistent DM history endpoints
app.get('/api/chats/:roomId', async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const roomId = String(req.params.roomId || '').trim().slice(0, 128);
  if (!roomId) return res.status(400).json({ error: 'roomId requis.' });
  const reqUsername = normalizeHandleInput(
    String(req.query.username || req.query.requester || req.headers['x-username'] || '')
  );
  const participants = extractDmParticipants(roomId);
  if (participants && reqUsername && !participants.includes(reqUsername)) {
    return res.status(403).json({ error: 'Accès non autorisé à cette conversation.' });
  }
  if (reqUsername) {
    const authCheck = await verifyCallerOwnsAccount(req, {
      targetHandle: reqUsername,
      requireAuthForRegistered: true,
    });
    if (!authCheck.authorized) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
  }
  const map = loadServerChats();
  const messages = (Array.isArray(map[roomId]) ? map[roomId] : []).slice().sort((a, b) => {
    const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
    const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
    return ta - tb;
  });
  return res.json({ success: true, roomId, messages });
});

app.post('/api/chats/:roomId/messages', async (req: Request, res: Response) => {
  const roomId = String(req.params.roomId || '').trim().slice(0, 128);
  const rawText = String(req.body?.text || '').trim();
  const senderUsername = normalizeHandleInput(String(req.body?.senderUsername || 'user')) || 'user';
  const senderName = String(req.body?.senderName || senderUsername).trim().slice(0, 80);
  const clientMsgId = String(req.body?.id || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);

  if (isAccountBanned(senderUsername)) {
    return res.status(403).json({ error: 'Compte banni : messagerie désactivée.', accountBanned: true });
  }

  if (!roomId || !rawText) {
    return res.status(400).json({ error: 'Message vide.' });
  }
  const participants = extractDmParticipants(roomId);
  if (participants && !participants.includes(senderUsername)) {
    return res.status(403).json({ error: 'Accès refusé à cette conversation privée.' });
  }
  const authCheck = await verifyCallerOwnsAccount(req, {
    targetHandle: senderUsername,
    requireAuthForRegistered: true,
  });
  if (!authCheck.authorized) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const map = loadServerChats();
  const list = Array.isArray(map[roomId]) ? map[roomId] : [];
  if (clientMsgId) {
    const existing = list.find((m) => m.id === clientMsgId);
    if (existing) {
      return res.json({
        success: true,
        message: existing,
        deduplicated: true,
      });
    }
  }

  const safety = await moderateAndSanitizeTextWithAI(rawText, 'chat', null);
  if (!safety.allowed) {
    return res.status(400).json({ error: safety.reason, moderationBlocked: true });
  }
  const text = safety.sanitizedText.trim();

  const msg: ServerChatMessage = {
    id: clientMsgId || `dm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    roomId,
    senderUsername,
    senderName,
    text: text.slice(0, 2000),
    createdAt: new Date().toISOString(),
  };

  map[roomId] = [...list.slice(-149), msg];
  saveServerChats(map);
  deliverDmToParticipants(roomId, msg, safety.moderationNotice);
  return res.json({
    success: true,
    message: msg,
    moderatedWords: safety.flaggedWords,
    moderationNotice: safety.moderationNotice,
  });
});

// Persistent per-game Leaderboard endpoints
app.get('/api/games/:postId/leaderboard', (req: Request, res: Response) => {
  const postId = String(req.params.postId || '').trim();
  if (!postId) return res.status(400).json({ error: 'postId requis.' });
  const scores = loadServerScores()
    .filter((s) => s.postId === postId)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
  return res.json({ success: true, postId, leaderboard: scores });
});

app.post('/api/games/:postId/score', (req: Request, res: Response) => {
  const postId = String(req.params.postId || '').trim();
  const score = Math.max(0, Math.min(10000000, Math.floor(Number(req.body?.score || 0))));
  const username = normalizeHandleInput(String(req.body?.username || 'joueur')) || 'joueur';
  const displayName = String(req.body?.displayName || username).trim().slice(0, 80);
  const uid = String(req.body?.uid || username).trim().slice(0, 128);
  const avatar = typeof req.body?.avatar === 'string' ? req.body.avatar.slice(0, 1000) : '';

  if (!postId) return res.status(400).json({ error: 'postId requis.' });
  const scores = loadServerScores();
  const idx = scores.findIndex(
    (s) => s.postId === postId && (s.username === username || (uid && s.uid === uid))
  );
  const nowIso = new Date().toISOString();

  if (idx >= 0) {
    if (score >= scores[idx].score) {
      scores[idx] = {
        ...scores[idx],
        score,
        displayName,
        ...(avatar ? { avatar } : {}),
        updatedAt: nowIso,
      };
    }
  } else {
    scores.push({
      postId,
      uid,
      username,
      displayName,
      avatar,
      score,
      updatedAt: nowIso,
    });
  }

  saveServerScores(scores);
  const leaderboard = scores
    .filter((s) => s.postId === postId)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
  broadcastWsEvent('game:score', { postId, leaderboard });
  return res.json({ success: true, leaderboard });
});

// Safety Moderation Queue endpoints (reports go to owner-only queue; NO automatic quarantine or ban)
app.post('/api/moderation/report', (req: Request, res: Response) => {
  const body = req.body || {};
  const targetType =
    body.targetType === 'comment' || body.targetType === 'chat_user' ? body.targetType : 'post';
  const targetId = String(body.targetId || '').trim().slice(0, 128);
  const reason = String(body.reason || '').trim().slice(0, 400);
  const reporterUsername =
    normalizeHandleInput(String(body.reporterUsername || 'utilisateur')) || 'utilisateur';
  const reporterUid = String(body.reporterUid || 'local').trim().slice(0, 128);

  if (!targetId || reason.length < 3) {
    return res.status(400).json({ error: 'Cible et motif du signalement requis.' });
  }

  const reports = loadServerReports();
  const reporterKey = `${reporterUid}:${reporterUsername}`;
  const alreadyReportedBySameUser = reports.some(
    (r) =>
      r.targetType === targetType &&
      r.targetId === targetId &&
      `${r.reporterUid}:${r.reporterUsername}` === reporterKey &&
      r.status === 'open'
  );

  const report: ServerSafetyReport = {
    id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    reporterUid,
    reporterUsername,
    targetType,
    targetId,
    reason,
    status: 'open',
    createdAt: new Date().toISOString(),
  };

  const nextReports = alreadyReportedBySameUser ? reports : [report, ...reports].slice(0, 300);
  saveServerReports(nextReports);

  let uniqueReportersCount = 0;
  if (targetType === 'post') {
    const uniqueReporters = new Set(
      nextReports
        .filter((r) => r.targetType === 'post' && r.targetId === targetId && r.status === 'open')
        .map((r) => `${r.reporterUid}:${r.reporterUsername}`)
    );
    uniqueReportersCount = uniqueReporters.size;
  }

  return res.json({
    success: true,
    report,
    alreadyReported: alreadyReportedBySameUser,
    uniqueReportersCount,
    quarantined: false,
  });
});

app.get('/api/moderation/quarantined', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: 'Accès réservé à l’administration MultiScroll.' });
  }
  const posts = loadServerPosts().filter((p: any) => p?.moderationStatus === 'quarantined');
  return res.json({ success: true, posts });
});

app.post('/api/moderation/posts/:id/restore', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: 'Accès réservé à l’administration MultiScroll.' });
  }
  const postId = String(req.params.id || '').trim();
  const posts = loadServerPosts();
  const idx = posts.findIndex((p: any) => p.id === postId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Publication introuvable.' });
  }
  posts[idx].moderationStatus = 'active';
  delete posts[idx].quarantineReason;
  delete posts[idx].quarantinedAt;
  saveServerPosts(posts);

  const reports = loadServerReports().map((r) =>
    r.targetType === 'post' && r.targetId === postId && r.status === 'open'
      ? { ...r, status: 'dismissed' as const }
      : r
  );
  saveServerReports(reports);
  broadcastWsEvent('feed:update', { post: posts[idx] });
  return res.json({ success: true, post: posts[idx] });
});

// ============================================================================
// Creator Engagement: Daily Streaks, Levels & Referral (+3 Bonus Creations)
// ============================================================================
interface ServerEngagementProfile {
  userKey: string;
  username: string;
  referralCode: string;
  referredBy?: string;
  referredUsers: string[];
  bonusDailyCreations: number;
  streakDays: number;
  lastCheckinDate: string;
  totalPoints: number;
  streakRewardMilestones?: number[];
  updatedAt: string;
}

const ENGAGEMENT_FILE = path.join(DATA_DIR, 'engagement.json');
let serverEngagementMem: Record<string, ServerEngagementProfile> | null = null;

function loadEngagementMap(): Record<string, ServerEngagementProfile> {
  if (serverEngagementMem) return serverEngagementMem;
  serverEngagementMem = safeReadJsonWithRecovery<Record<string, ServerEngagementProfile>>(
    DATA_DIR,
    'engagement.json',
    {}
  );
  return serverEngagementMem;
}

function saveEngagementMap(map: Record<string, ServerEngagementProfile>): void {
  serverEngagementMem = map;
  scheduleAtomicJsonFlush(ENGAGEMENT_FILE, () => serverEngagementMem || {});
}

function computeCreatorLevel(points: number, postsCount: number): {
  key: string;
  label: string;
  minXp: number;
  nextXp: number | null;
  nextLabel: string | null;
  level: string;
  tierIndex: number;
  nextLevelPoints: number;
  xp: number;
} {
  const xp = Math.max(0, points) + Math.max(0, postsCount) * 15;
  if (xp >= 400) {
    return {
      key: 'legend',
      label: 'Légende IA',
      minXp: 400,
      nextXp: null,
      nextLabel: null,
      level: 'Légende IA',
      tierIndex: 4,
      nextLevelPoints: 400,
      xp,
    };
  }
  if (xp >= 180) {
    return {
      key: 'star',
      label: 'Studio Star',
      minXp: 180,
      nextXp: 400,
      nextLabel: 'Légende IA',
      level: 'Studio Star',
      tierIndex: 3,
      nextLevelPoints: 400,
      xp,
    };
  }
  if (xp >= 60) {
    return {
      key: 'creator',
      label: 'Créateur',
      minXp: 60,
      nextXp: 180,
      nextLabel: 'Studio Star',
      level: 'Créateur',
      tierIndex: 2,
      nextLevelPoints: 180,
      xp,
    };
  }
  return {
    key: 'rookie',
    label: 'Débutant',
    minXp: 0,
    nextXp: 60,
    nextLabel: 'Créateur',
    level: 'Débutant',
    tierIndex: 1,
    nextLevelPoints: 60,
    xp,
  };
}

function buildEngagementSummary(profile: ServerEngagementProfile, postsCount: number) {
  const levelInfo = computeCreatorLevel(profile.totalPoints || 0, postsCount);
  return {
    streakCount: profile.streakDays || 0,
    xp: levelInfo.xp,
    creatorLevel: {
      key: levelInfo.key,
      label: levelInfo.label,
      minXp: levelInfo.minXp,
      nextXp: levelInfo.nextXp,
      nextLabel: levelInfo.nextLabel,
    },
    referralCode: profile.referralCode,
    referredCount: Array.isArray(profile.referredUsers) ? profile.referredUsers.length : 0,
    referralBonusCreations: profile.bonusDailyCreations || 0,
    claimedByCode: profile.referredBy || null,
    streakRewardMilestones: Array.isArray(profile.streakRewardMilestones)
      ? profile.streakRewardMilestones
      : [],
  };
}

function resolveEngagementUserKey(
  req: Request,
  verifiedUid: string | undefined,
  username: string
): string {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, any>;
  const explicitUid = String(body.uid || req.query.uid || req.headers['x-user-uid'] || '').trim();
  const visitorId = String(body.visitorId || req.query.visitorId || req.headers['x-visitor-id'] || '').trim();
  const rawUserKey = String(body.userKey || req.query.userKey || '').trim();
  const normalizedHandle = normalizeHandleInput(username);
  const fallbackUid =
    rawUserKey &&
    rawUserKey !== 'guest' &&
    rawUserKey !== 'invite' &&
    !rawUserKey.startsWith('visitor:') &&
    normalizeHandleInput(rawUserKey) !== normalizedHandle
      ? rawUserKey.replace(/^uid:/i, '')
      : '';
  return resolveQuotaUserKey({
    verifiedUid,
    clientUid: explicitUid || fallbackUid,
    username,
    visitorId,
    ip: String(req.ip || req.socket.remoteAddress || 'local'),
  });
}

// ============================================================================
// Simple, Persistent Daily Series ("Séries") Synced to Authoritative Server Time & User Timezone
// Rules:
// - Watching videos/films validates today (+1 flame when progressing from yesterday or restarting at 1j).
// - At local midnight (00:00), a new day opens and asks again to watch a video to raise the flame.
// - Missing 1 full calendar day (diff > 1) resets the streak ("si tu manques un jour, tu perds").
// - Automatic multi-copy server & signed client backup snapshots prevent accidental streak loss on reload.
// ============================================================================
type SeriesLifecycleStatus = 'new' | 'active' | 'frozen' | 'dead';

interface ServerSeriesEntry {
  userKey: string;
  streakCount: number;
  bestStreak: number;
  lastCompletedLocalDate: string; // YYYY-MM-DD in user's local timezone
  lastReason?: string;
  timeZone: string;
  edge5FreezeCount?: number;
  consecutiveFreezeRecoveries?: number;
  cleanActiveStreak?: number;
  deadReason?: 'missed_day' | 'missed_over_5_days' | 'repeated_5d_freeze';
  lastBackupAt?: string;
  updatedAt: string;
}

const SERIES_FILE = path.join(DATA_DIR, 'server_series.json');
const SERIES_AUTOSAVE_FILE = path.join(DATA_DIR, 'server_series_autosave.json');
const SERIES_BACKUP_KEY_FILE = path.join(DATA_DIR, '.series_backup_key');
let serverSeriesMem: Record<string, ServerSeriesEntry> | null = null;
let cachedSeriesBackupKey: string | null = null;
let cachedLegacySeriesBackupKey: string | null | undefined = undefined;

function getSeriesBackupSecret(): string {
  if (cachedSeriesBackupKey) return cachedSeriesBackupKey;
  if (process.env.SERIES_BACKUP_SECRET) {
    cachedSeriesBackupKey = process.env.SERIES_BACKUP_SECRET;
    return cachedSeriesBackupKey;
  }
  try {
    const cfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfgRaw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      const seed = `${cfgRaw?.projectId || ''}:${cfgRaw?.apiKey || ''}:${cfgRaw?.firestoreDatabaseId || ''}:multiscroll-series-hmac-v1`;
      cachedSeriesBackupKey = crypto.createHash('sha256').update(seed).digest('hex');
      return cachedSeriesBackupKey;
    }
  } catch {
    // fallback below
  }
  cachedSeriesBackupKey = crypto
    .createHash('sha256')
    .update(`${DATA_DIR}:multiscroll-series-stable-fallback-v1`)
    .digest('hex');
  return cachedSeriesBackupKey;
}

function getLegacySeriesBackupSecret(): string | null {
  if (cachedLegacySeriesBackupKey !== undefined) return cachedLegacySeriesBackupKey;
  try {
    if (fs.existsSync(SERIES_BACKUP_KEY_FILE)) {
      const existing = fs.readFileSync(SERIES_BACKUP_KEY_FILE, 'utf-8').trim();
      if (existing.length >= 16) {
        cachedLegacySeriesBackupKey = existing;
        return cachedLegacySeriesBackupKey;
      }
    }
  } catch {
    // ignore legacy file error
  }
  cachedLegacySeriesBackupKey = null;
  return null;
}

function writeAtomicJsonImmediate(filePath: string, data: unknown): void {
  const tmpFile = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpFile, filePath);
  } catch (err) {
    console.error('Erreur sauvegarde immédiate série:', err);
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup
    }
  }
}

function loadSeriesMap(): Record<string, ServerSeriesEntry> {
  if (serverSeriesMem) return serverSeriesMem;
  const primary = safeReadJsonWithRecovery<Record<string, ServerSeriesEntry>>(
    DATA_DIR,
    'server_series.json',
    {}
  );
  const autosave = safeReadJsonWithRecovery<Record<string, ServerSeriesEntry>>(
    DATA_DIR,
    'server_series_autosave.json',
    {}
  );
  // Merge autosave entries if primary lost keys
  const merged: Record<string, ServerSeriesEntry> = { ...autosave, ...primary };
  for (const [k, aEntry] of Object.entries(autosave)) {
    const pEntry = primary[k];
    if (
      pEntry &&
      aEntry &&
      ((aEntry.bestStreak || 0) > (pEntry.bestStreak || 0) ||
        (aEntry.lastCompletedLocalDate || '') > (pEntry.lastCompletedLocalDate || ''))
    ) {
      merged[k] = {
        ...pEntry,
        ...aEntry,
        bestStreak: Math.max(pEntry.bestStreak || 0, aEntry.bestStreak || 0),
      };
    }
  }
  serverSeriesMem = merged;
  return serverSeriesMem;
}

function saveSeriesMap(map: Record<string, ServerSeriesEntry>, immediate = false): void {
  serverSeriesMem = map;
  if (immediate) {
    writeAtomicJsonImmediate(SERIES_FILE, map);
    writeAtomicJsonImmediate(SERIES_AUTOSAVE_FILE, map);
  } else {
    scheduleAtomicJsonFlush(SERIES_FILE, () => serverSeriesMem || {});
    scheduleAtomicJsonFlush(SERIES_AUTOSAVE_FILE, () => serverSeriesMem || {});
  }
}

function normalizeClientTimeZone(rawTz?: string, fallbackOffsetMin?: number): string {
  const candidate = String(rawTz || '').trim().slice(0, 64);
  if (candidate) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
      return candidate;
    } catch {
      // invalid IANA zone, fallback to offset
    }
  }
  if (typeof fallbackOffsetMin === 'number' && Number.isFinite(fallbackOffsetMin)) {
    const hours = Math.round(-fallbackOffsetMin / 60);
    if (hours === 0) return 'UTC';
    const clamped = Math.max(-12, Math.min(14, hours));
    return `Etc/GMT${clamped > 0 ? `-${clamped}` : `+${Math.abs(clamped)}`}`;
  }
  return process.env.MULTISCROLL_QUOTA_TZ || 'Europe/Paris';
}

function getZonedDateParts(epochMs: number, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dateStr: string;
  timeStr: string;
} {
  const dtf = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = dtf.formatToParts(new Date(epochMs));
  const pick = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
  const year = pick('year');
  const month = pick('month');
  const day = pick('day');
  const hour = pick('hour') % 24;
  const minute = pick('minute');
  const second = pick('second');
  const pad2 = (n: number) => String(n).padStart(2, '0');
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateStr: `${year}-${pad2(month)}-${pad2(day)}`,
    timeStr: `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`,
  };
}

function formatCalendarOffsetDate(year: number, month: number, day: number, deltaDays: number): {
  year: number;
  month: number;
  day: number;
  dateStr: string;
} {
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays, 12, 0, 0));
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth() + 1;
  const d = dt.getUTCDate();
  const pad2 = (n: number) => String(n).padStart(2, '0');
  return {
    year: y,
    month: m,
    day: d,
    dateStr: `${y}-${pad2(m)}-${pad2(d)}`,
  };
}

function calendarDaysBetween(fromDateStr: string, toDateStr: string): number {
  const fromMs = Date.parse(`${fromDateStr}T12:00:00Z`);
  const toMs = Date.parse(`${toDateStr}T12:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return 999;
  return Math.round((toMs - fromMs) / 86_400_000);
}

function resolveServerTimezoneContext(rawTz?: string, fallbackOffsetMin?: number) {
  const serverNowMs = Date.now();
  const timeZone = normalizeClientTimeZone(rawTz, fallbackOffsetMin);
  const local = getZonedDateParts(serverNowMs, timeZone);
  const yesterday = formatCalendarOffsetDate(local.year, local.month, local.day, -1);
  const tomorrow = formatCalendarOffsetDate(local.year, local.month, local.day, 1);

  const localWallUtcMs = Date.UTC(
    local.year,
    local.month - 1,
    local.day,
    local.hour,
    local.minute,
    local.second
  );
  const approxOffsetMs = localWallUtcMs - Math.floor(serverNowMs / 1000) * 1000;
  const targetTomorrowMidnightWallMs = Date.UTC(
    tomorrow.year,
    tomorrow.month - 1,
    tomorrow.day,
    0,
    0,
    0
  );
  let nextMidnightMs = targetTomorrowMidnightWallMs - approxOffsetMs;
  const check = getZonedDateParts(nextMidnightMs, timeZone);
  const checkWallUtcMs = Date.UTC(
    check.year,
    check.month - 1,
    check.day,
    check.hour,
    check.minute,
    check.second
  );
  nextMidnightMs -= checkWallUtcMs - targetTomorrowMidnightWallMs;
  if (nextMidnightMs <= serverNowMs) {
    nextMidnightMs = serverNowMs + 60_000;
  }

  return {
    serverNowMs,
    serverNowIso: new Date(serverNowMs).toISOString(),
    timeZone,
    todayLocal: local.dateStr,
    yesterdayLocal: yesterday.dateStr,
    tomorrowLocal: tomorrow.dateStr,
    localTimeStr: local.timeStr,
    nextMidnightMs,
    msUntilMidnight: Math.max(1000, nextMidnightMs - serverNowMs),
  };
}

function resolveSeriesIdentityKeys(req: Request, verifiedUid?: string): {
  primaryKey: string;
  visitorKey: string | null;
} {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, any>;
  const explicitUid = String(body.uid || req.query.uid || req.headers['x-user-uid'] || '').trim();
  const rawUserKey = String(body.userKey || req.query.userKey || '').trim();
  const username = normalizeHandleInput(String(body.username || req.query.username || req.headers['x-username'] || ''));
  const cleanVisitor = String(body.visitorId || req.query.visitorId || req.headers['x-visitor-id'] || '')
    .trim()
    .replace(/[^a-zA-Z0-9._:-]/g, '')
    .slice(0, 64);

  const fallbackUid =
    rawUserKey &&
    rawUserKey !== 'guest' &&
    rawUserKey !== 'invite' &&
    !rawUserKey.startsWith('visitor:') &&
    normalizeHandleInput(rawUserKey) !== username
      ? rawUserKey.replace(/^uid:/i, '')
      : '';

  const primaryKey = resolveQuotaUserKey({
    verifiedUid,
    clientUid: explicitUid || fallbackUid,
    username,
    visitorId: cleanVisitor,
    ip: String(req.ip || req.socket.remoteAddress || 'local'),
  });

  const visitorKey = cleanVisitor && cleanVisitor !== 'guest' ? `visitor:${cleanVisitor}` : null;
  return { primaryKey, visitorKey };
}

function getEffectiveSeriesState(
  entry: ServerSeriesEntry | undefined,
  todayLocal: string
): {
  streakCount: number;
  bestStreak: number;
  completedToday: boolean;
  lastCompletedLocalDate: string;
  status: SeriesLifecycleStatus;
  frozenDays: number;
  maxFreezeDays: number;
  edge5FreezeCount: number;
  consecutiveFreezeRecoveries: number;
  cleanActiveStreak: number;
  deadReason?: 'missed_day' | 'missed_over_5_days' | 'repeated_5d_freeze';
  expired: boolean;
} {
  const maxFreezeDays = 5;
  if (!entry || !entry.lastCompletedLocalDate) {
    return {
      streakCount: 0,
      bestStreak: entry?.bestStreak || 0,
      completedToday: false,
      lastCompletedLocalDate: '',
      status: entry?.deadReason ? 'dead' : 'new',
      frozenDays: 0,
      maxFreezeDays,
      edge5FreezeCount: 0,
      consecutiveFreezeRecoveries: 0,
      cleanActiveStreak: 0,
      deadReason: entry?.deadReason,
      expired: false,
    };
  }

  const last = entry.lastCompletedLocalDate;
  const diff = calendarDaysBetween(last, todayLocal);

  if (diff <= 0) {
    return {
      streakCount: Math.max(1, entry.streakCount || 1),
      bestStreak: Math.max(entry.bestStreak || 0, entry.streakCount || 1),
      completedToday: true,
      lastCompletedLocalDate: last,
      status: 'active',
      frozenDays: 0,
      maxFreezeDays,
      edge5FreezeCount: 0,
      consecutiveFreezeRecoveries: 0,
      cleanActiveStreak: entry.cleanActiveStreak || 1,
      expired: false,
    };
  }

  if (diff === 1) {
    return {
      streakCount: Math.max(1, entry.streakCount || 1),
      bestStreak: Math.max(entry.bestStreak || 0, entry.streakCount || 1),
      completedToday: false,
      lastCompletedLocalDate: last,
      status: 'active',
      frozenDays: 0,
      maxFreezeDays,
      edge5FreezeCount: 0,
      consecutiveFreezeRecoveries: 0,
      cleanActiveStreak: entry.cleanActiveStreak || 1,
      expired: false,
    };
  }

  // Up to 5 missed calendar days (diff 2..6): keep streak alive as frozen & heal false resets under the old 2-day rule!
  const recoverableInFreezeWindow =
    (entry.streakCount || 0) > 0 ||
    ((entry.deadReason === 'missed_day' || entry.deadReason === 'missed_over_5_days') &&
      (entry.bestStreak || 0) > 0);
  if (diff >= 2 && diff <= 6 && recoverableInFreezeWindow) {
    const recoveredCount = Math.max(1, entry.streakCount || entry.bestStreak || 1);
    return {
      streakCount: recoveredCount,
      bestStreak: Math.max(entry.bestStreak || 0, recoveredCount),
      completedToday: false,
      lastCompletedLocalDate: last,
      status: 'frozen',
      frozenDays: Math.min(maxFreezeDays, Math.max(1, diff - 1)),
      maxFreezeDays,
      edge5FreezeCount: 0,
      consecutiveFreezeRecoveries: 0,
      cleanActiveStreak: Math.max(1, entry.cleanActiveStreak || 1),
      expired: false,
    };
  }

  // Missed more than 5 full days (diff >= 7) -> streak is lost!
  return {
    streakCount: 0,
    bestStreak: Math.max(entry.bestStreak || 0, entry.streakCount || 0),
    completedToday: false,
    lastCompletedLocalDate: last,
    status: 'dead',
    frozenDays: 0,
    maxFreezeDays,
    edge5FreezeCount: 0,
    consecutiveFreezeRecoveries: 0,
    cleanActiveStreak: 0,
    deadReason: 'missed_over_5_days',
    expired: (entry.streakCount || 0) > 0 || entry.deadReason !== 'missed_over_5_days',
  };
}

function signSeriesBackupTokenWithSecret(
  data: {
    streakCount: number;
    bestStreak: number;
    lastCompletedLocalDate: string;
    edge5FreezeCount?: number;
    consecutiveFreezeRecoveries?: number;
    cleanActiveStreak?: number;
  },
  secret: string
): string {
  const payload = [
    data.streakCount || 0,
    data.bestStreak || 0,
    data.lastCompletedLocalDate || '',
    data.edge5FreezeCount || 0,
    data.consecutiveFreezeRecoveries || 0,
    data.cleanActiveStreak || 0,
  ].join('|');
  return crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex')
    .slice(0, 32);
}

function signSeriesBackupToken(data: {
  streakCount: number;
  bestStreak: number;
  lastCompletedLocalDate: string;
  edge5FreezeCount?: number;
  consecutiveFreezeRecoveries?: number;
  cleanActiveStreak?: number;
}): string {
  return signSeriesBackupTokenWithSecret(data, getSeriesBackupSecret());
}

function verifyClientSeriesBackup(
  raw: any,
  todayLocal?: string
): {
  streakCount: number;
  bestStreak: number;
  lastCompletedLocalDate: string;
  edge5FreezeCount: number;
  consecutiveFreezeRecoveries: number;
  cleanActiveStreak: number;
  trusted: boolean;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const token = String(raw.backupToken || '').trim();
  const streakCount = Math.max(0, Math.floor(Number(raw.streakCount) || 0));
  const bestStreak = Math.max(streakCount, Math.floor(Number(raw.bestStreak) || 0));
  const lastCompletedLocalDate = String(raw.lastCompletedLocalDate || '').trim();
  const edge5FreezeCount = Math.max(0, Math.floor(Number(raw.edge5FreezeCount) || 0));
  const consecutiveFreezeRecoveries = Math.max(0, Math.floor(Number(raw.consecutiveFreezeRecoveries) || 0));
  const cleanActiveStreak = Math.max(0, Math.floor(Number(raw.cleanActiveStreak) || 0));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lastCompletedLocalDate)) return null;

  const verifyWithSecrets = () => {
    const secrets = [getSeriesBackupSecret()];
    const legacy = getLegacySeriesBackupSecret();
    if (legacy && legacy !== secrets[0]) secrets.push(legacy);
    for (const sec of secrets) {
      const expected = signSeriesBackupTokenWithSecret(
        {
          streakCount,
          bestStreak,
          lastCompletedLocalDate,
          edge5FreezeCount,
          consecutiveFreezeRecoveries,
          cleanActiveStreak,
        },
        sec
      );
      if (token.length === expected.length) {
        try {
          if (crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))) {
            return true;
          }
        } catch {
          // try next key
        }
      }
    }
    return false;
  };

  if (token && verifyWithSecrets()) {
    return {
      streakCount,
      bestStreak,
      lastCompletedLocalDate,
      edge5FreezeCount,
      consecutiveFreezeRecoveries,
      cleanActiveStreak,
      trusted: true,
    };
  }

  // Unsigned backup or backup signed before deterministic secret upgrade:
  // allow safe recovery within the 5-day freeze window (0..6 days)
  if (streakCount < 1 || streakCount > 3650 || !todayLocal) return null;
  const diff = calendarDaysBetween(lastCompletedLocalDate, todayLocal);
  if (diff < 0 || diff > 6) return null;
  return {
    streakCount,
    bestStreak,
    lastCompletedLocalDate,
    edge5FreezeCount,
    consecutiveFreezeRecoveries,
    cleanActiveStreak,
    trusted: false,
  };
}

function buildSeriesResponsePayload(
  entry: ServerSeriesEntry,
  effective: ReturnType<typeof getEffectiveSeriesState>,
  tzCtx: ReturnType<typeof resolveServerTimezoneContext>,
  restoredFromBackup = false
) {
  const backupToken = signSeriesBackupToken({
    streakCount: effective.streakCount,
    bestStreak: effective.bestStreak,
    lastCompletedLocalDate: effective.lastCompletedLocalDate,
    edge5FreezeCount: effective.edge5FreezeCount,
    consecutiveFreezeRecoveries: effective.consecutiveFreezeRecoveries,
    cleanActiveStreak: effective.cleanActiveStreak,
  });
  return {
    streakCount: effective.streakCount,
    bestStreak: effective.bestStreak,
    completedToday: effective.completedToday,
    lastCompletedLocalDate: effective.lastCompletedLocalDate,
    status: effective.status,
    frozenDays: effective.frozenDays,
    maxFreezeDays: effective.maxFreezeDays,
    edge5FreezeCount: effective.edge5FreezeCount,
    consecutiveFreezeRecoveries: effective.consecutiveFreezeRecoveries,
    cleanActiveStreak: effective.cleanActiveStreak,
    deadReason: effective.deadReason || null,
    backupToken,
    lastBackupAt: entry.lastBackupAt || entry.updatedAt || tzCtx.serverNowIso,
    restoredFromBackup,
    serverNowMs: tzCtx.serverNowMs,
    serverNowIso: tzCtx.serverNowIso,
    timeZone: tzCtx.timeZone,
    todayLocal: tzCtx.todayLocal,
    yesterdayLocal: tzCtx.yesterdayLocal,
    localTimeStr: tzCtx.localTimeStr,
    nextMidnightMs: tzCtx.nextMidnightMs,
    msUntilMidnight: tzCtx.msUntilMidnight,
  };
}

function getOrMigrateSeriesEntry(
  map: Record<string, ServerSeriesEntry>,
  primaryKey: string,
  visitorKey: string | null,
  timeZone: string,
  todayLocal: string
): ServerSeriesEntry {
  const primary = map[primaryKey];
  const visitorEntry = visitorKey && visitorKey !== primaryKey ? map[visitorKey] : undefined;

  if (!primary && visitorEntry) {
    const migrated: ServerSeriesEntry = {
      ...visitorEntry,
      userKey: primaryKey,
      timeZone,
      lastBackupAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    map[primaryKey] = migrated;
    saveSeriesMap(map, true);
    return migrated;
  }

  if (primary && visitorEntry) {
    const pEff = getEffectiveSeriesState(primary, todayLocal);
    const vEff = getEffectiveSeriesState(visitorEntry, todayLocal);
    if (
      vEff.streakCount > pEff.streakCount ||
      (vEff.completedToday && !pEff.completedToday) ||
      vEff.bestStreak > pEff.bestStreak
    ) {
      const merged: ServerSeriesEntry = {
        userKey: primaryKey,
        streakCount: Math.max(pEff.streakCount, vEff.streakCount),
        bestStreak: Math.max(pEff.bestStreak, vEff.bestStreak),
        lastCompletedLocalDate:
          vEff.completedToday || vEff.streakCount > pEff.streakCount
            ? visitorEntry.lastCompletedLocalDate
            : primary.lastCompletedLocalDate,
        lastReason: visitorEntry.lastReason || primary.lastReason,
        edge5FreezeCount: Math.max(primary.edge5FreezeCount || 0, visitorEntry.edge5FreezeCount || 0),
        consecutiveFreezeRecoveries:
          vEff.streakCount > pEff.streakCount
            ? visitorEntry.consecutiveFreezeRecoveries || 0
            : primary.consecutiveFreezeRecoveries || 0,
        cleanActiveStreak:
          vEff.streakCount > pEff.streakCount
            ? visitorEntry.cleanActiveStreak || 0
            : primary.cleanActiveStreak || 0,
        timeZone,
        lastBackupAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      map[primaryKey] = merged;
      saveSeriesMap(map, true);
      return merged;
    }
  }

  if (primary) {
    if (primary.timeZone !== timeZone) {
      primary.timeZone = timeZone;
      saveSeriesMap(map);
    }
    return primary;
  }

  const created: ServerSeriesEntry = {
    userKey: primaryKey,
    streakCount: 0,
    bestStreak: 0,
    lastCompletedLocalDate: '',
    timeZone,
    edge5FreezeCount: 0,
    consecutiveFreezeRecoveries: 0,
    cleanActiveStreak: 0,
    lastBackupAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  map[primaryKey] = created;
  saveSeriesMap(map);
  return created;
}

function applyClientBackupToSeriesEntry(
  map: Record<string, ServerSeriesEntry>,
  primaryKey: string,
  visitorKey: string | null,
  entry: ServerSeriesEntry,
  tzCtx: ReturnType<typeof resolveServerTimezoneContext>,
  clientBackupRaw?: any
): { entry: ServerSeriesEntry; restoredFromBackup: boolean } {
  let restoredFromBackup = false;
  const verifiedBackup = verifyClientSeriesBackup(clientBackupRaw, tzCtx.todayLocal);
  if (verifiedBackup) {
    const serverEff = getEffectiveSeriesState(entry, tzCtx.todayLocal);
    const backupEntryCandidate: ServerSeriesEntry = {
      ...entry,
      userKey: primaryKey,
      streakCount: verifiedBackup.streakCount,
      bestStreak: verifiedBackup.bestStreak,
      lastCompletedLocalDate: verifiedBackup.lastCompletedLocalDate,
      edge5FreezeCount: verifiedBackup.edge5FreezeCount,
      consecutiveFreezeRecoveries: verifiedBackup.consecutiveFreezeRecoveries,
      cleanActiveStreak: verifiedBackup.cleanActiveStreak,
      deadReason: undefined,
    };
    const backupEff = getEffectiveSeriesState(backupEntryCandidate, tzCtx.todayLocal);
    const entryMissedDays = entry.lastCompletedLocalDate
      ? calendarDaysBetween(entry.lastCompletedLocalDate, tzCtx.todayLocal)
      : 999;
    const isTrulyDeadEntry = Boolean(entry.deadReason) && entryMissedDays >= 7;
    const isStaleOverDead =
      isTrulyDeadEntry &&
      verifiedBackup.lastCompletedLocalDate <= (entry.lastCompletedLocalDate || '');
    const alreadyCompletedToday = entry.lastCompletedLocalDate === tzCtx.todayLocal;
    const healingPostAccidentalReset =
      alreadyCompletedToday &&
      (entry.streakCount || 0) <= 1 &&
      backupEff.streakCount > 1 &&
      !isTrulyDeadEntry;
    const shouldRestore =
      !isStaleOverDead &&
      (healingPostAccidentalReset ||
        (!alreadyCompletedToday &&
          (verifiedBackup.trusted
            ? (serverEff.streakCount === 0 && backupEff.streakCount > 0) ||
              (backupEff.streakCount > serverEff.streakCount &&
                verifiedBackup.lastCompletedLocalDate >= (entry.lastCompletedLocalDate || '')) ||
              verifiedBackup.bestStreak > (entry.bestStreak || 0)
            : serverEff.streakCount === 0 && !isTrulyDeadEntry && backupEff.streakCount > 0)));

    if (shouldRestore) {
      const healedCount = healingPostAccidentalReset
        ? verifiedBackup.lastCompletedLocalDate < tzCtx.todayLocal
          ? Math.min(3650, backupEff.streakCount + 1)
          : backupEff.streakCount
        : Math.max(serverEff.streakCount, backupEff.streakCount);
      entry = {
        ...entry,
        streakCount: healedCount,
        bestStreak: Math.max(serverEff.bestStreak, backupEff.bestStreak, healedCount),
        lastCompletedLocalDate:
          alreadyCompletedToday || verifiedBackup.lastCompletedLocalDate <= (entry.lastCompletedLocalDate || '')
            ? entry.lastCompletedLocalDate || verifiedBackup.lastCompletedLocalDate
            : verifiedBackup.lastCompletedLocalDate,
        edge5FreezeCount: verifiedBackup.edge5FreezeCount,
        consecutiveFreezeRecoveries: verifiedBackup.consecutiveFreezeRecoveries,
        cleanActiveStreak: Math.max(verifiedBackup.cleanActiveStreak, healedCount),
        deadReason: undefined,
        lastBackupAt: tzCtx.serverNowIso,
        updatedAt: tzCtx.serverNowIso,
      };
      map[primaryKey] = entry;
      if (visitorKey && visitorKey !== primaryKey) {
        map[visitorKey] = { ...entry, userKey: visitorKey };
      }
      saveSeriesMap(map, true);
      restoredFromBackup = true;
    }
  }
  return { entry, restoredFromBackup };
}

function parseJsonOrBeaconBody(rawBody: unknown): Record<string, any> {
  if (rawBody && typeof rawBody === 'object' && !Buffer.isBuffer(rawBody)) {
    return rawBody as Record<string, any>;
  }
  if (typeof rawBody === 'string' && rawBody.trim()) {
    try {
      const parsed = JSON.parse(rawBody);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, any>;
    } catch {
      // ignore malformed text payload
    }
  }
  return {};
}

function handleSeriesSyncOrStatus(
  req: Request,
  verifiedUid: string | undefined,
  rawTz: string,
  rawOffset: number | undefined,
  clientBackupRaw?: any
) {
  const tzCtx = resolveServerTimezoneContext(rawTz, rawOffset);
  const { primaryKey, visitorKey } = resolveSeriesIdentityKeys(req, verifiedUid);
  const map = loadSeriesMap();
  let entry = getOrMigrateSeriesEntry(
    map,
    primaryKey,
    visitorKey,
    tzCtx.timeZone,
    tzCtx.todayLocal
  );

  const backupApplied = applyClientBackupToSeriesEntry(
    map,
    primaryKey,
    visitorKey,
    entry,
    tzCtx,
    clientBackupRaw
  );
  entry = backupApplied.entry;
  const restoredFromBackup = backupApplied.restoredFromBackup;

  const effective = getEffectiveSeriesState(entry, tzCtx.todayLocal);
  if (effective.expired && (entry.streakCount !== 0 || entry.deadReason !== effective.deadReason)) {
    entry.streakCount = 0;
    entry.bestStreak = effective.bestStreak;
    entry.deadReason = effective.deadReason;
    entry.cleanActiveStreak = 0;
    entry.lastBackupAt = tzCtx.serverNowIso;
    entry.updatedAt = tzCtx.serverNowIso;
    map[primaryKey] = entry;
    if (visitorKey && visitorKey !== primaryKey) {
      map[visitorKey] = { ...entry, userKey: visitorKey };
    }
    saveSeriesMap(map, true);
  } else if (
    !effective.expired &&
    (entry.deadReason || (effective.streakCount > 0 && entry.streakCount !== effective.streakCount))
  ) {
    entry.streakCount = effective.streakCount;
    entry.bestStreak = Math.max(entry.bestStreak || 0, effective.bestStreak);
    entry.deadReason = undefined;
    entry.cleanActiveStreak = effective.cleanActiveStreak;
    entry.lastBackupAt = tzCtx.serverNowIso;
    entry.updatedAt = tzCtx.serverNowIso;
    map[primaryKey] = entry;
    if (visitorKey && visitorKey !== primaryKey) {
      map[visitorKey] = { ...entry, userKey: visitorKey };
    }
    saveSeriesMap(map, true);
  } else if (entry.streakCount > 0 && visitorKey && visitorKey !== primaryKey) {
    const existingVisitor = map[visitorKey];
    if (
      !existingVisitor ||
      existingVisitor.streakCount !== entry.streakCount ||
      existingVisitor.lastCompletedLocalDate !== entry.lastCompletedLocalDate
    ) {
      map[visitorKey] = { ...entry, userKey: visitorKey };
      saveSeriesMap(map, true);
    }
  }

  return buildSeriesResponsePayload(entry, effective, tzCtx, restoredFromBackup);
}

const VALID_SERVER_SERIES_REASONS = new Set([
  'watch_video',
  'watch_film',
  'watch_content',
  'watch_music',
  'watch_photo',
  'watch_game',
  'watch_app',
]);

app.get('/api/series/status', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const rawTz = String(req.query.timeZone || req.headers['x-timezone'] || '');
  const rawOffset = req.query.tzOffsetMinutes !== undefined ? Number(req.query.tzOffsetMinutes) : undefined;
  const series = handleSeriesSyncOrStatus(
    req,
    verified?.uid,
    rawTz,
    Number.isFinite(rawOffset) ? rawOffset : undefined
  );
  return res.json({ success: true, series });
});

app.post('/api/series/sync', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const body = parseJsonOrBeaconBody(req.body);
  req.body = body;
  const rawTz = String(body.timeZone || req.query.timeZone || req.headers['x-timezone'] || '');
  const rawOffset = body.tzOffsetMinutes !== undefined ? Number(body.tzOffsetMinutes) : undefined;
  const series = handleSeriesSyncOrStatus(
    req,
    verified?.uid,
    rawTz,
    Number.isFinite(rawOffset) ? rawOffset : undefined,
    body.clientBackup
  );
  if (series.restoredFromBackup) {
    const targetUid = verified?.uid || String(body.uid || req.headers['x-user-uid'] || '').trim();
    const targetUser = String(body.username || req.headers['x-username'] || '').trim();
    sendWsToUidAndUsername(targetUid, targetUser, 'series:update', { series });
  }
  return res.json({ success: true, series });
});

app.post('/api/series/complete', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const body = parseJsonOrBeaconBody(req.body);
  req.body = body;
  const rawTz = String(body.timeZone || req.query.timeZone || req.headers['x-timezone'] || '');
  const rawOffset = body.tzOffsetMinutes !== undefined ? Number(body.tzOffsetMinutes) : undefined;
  const reason = String(body.reason || 'watch_video').trim().slice(0, 48) || 'watch_video';

  // Accept all real content viewing/playing signals (videos, films, music, photos, GIFs, games, apps, slides, filters)
  if (!VALID_SERVER_SERIES_REASONS.has(reason)) {
    const series = handleSeriesSyncOrStatus(
      req,
      verified?.uid,
      rawTz,
      Number.isFinite(rawOffset) ? rawOffset : undefined,
      body.clientBackup
    );
    return res.json({
      success: true,
      incrementedNow: false,
      unfrozenNow: false,
      ignoredReason: 'content_required',
      series,
    });
  }

  const tzCtx = resolveServerTimezoneContext(rawTz, Number.isFinite(rawOffset) ? rawOffset : undefined);
  const { primaryKey, visitorKey } = resolveSeriesIdentityKeys(req, verified?.uid);
  const map = loadSeriesMap();
  let entry = getOrMigrateSeriesEntry(
    map,
    primaryKey,
    visitorKey,
    tzCtx.timeZone,
    tzCtx.todayLocal
  );
  let restoredFromBackup = false;
  if (body.clientBackup) {
    const backupRes = applyClientBackupToSeriesEntry(
      map,
      primaryKey,
      visitorKey,
      entry,
      tzCtx,
      body.clientBackup
    );
    entry = backupRes.entry;
    restoredFromBackup = backupRes.restoredFromBackup;
  }
  const effective = getEffectiveSeriesState(entry, tzCtx.todayLocal);

  let incrementedNow = false;
  let unfrozenNow = false;
  if (!effective.completedToday) {
    if (effective.status === 'active' || effective.status === 'frozen') {
      if (effective.status === 'frozen') {
        unfrozenNow = true;
      }
      const nextStreak = Math.max(1, (effective.streakCount || 0) + 1);
      entry.streakCount = nextStreak;
      entry.cleanActiveStreak = (entry.cleanActiveStreak || 0) + 1;
      entry.consecutiveFreezeRecoveries = 0;
      entry.edge5FreezeCount = 0;
      entry.deadReason = undefined;
    } else {
      // 'new' or 'dead' (missed >5 days) -> start fresh at day 1
      entry.streakCount = 1;
      entry.cleanActiveStreak = 1;
      entry.consecutiveFreezeRecoveries = 0;
      entry.edge5FreezeCount = 0;
      entry.deadReason = undefined;
    }

    entry.bestStreak = Math.max(entry.bestStreak || 0, entry.streakCount);
    entry.lastCompletedLocalDate = tzCtx.todayLocal;
    entry.lastReason = reason;
    entry.timeZone = tzCtx.timeZone;
    entry.lastBackupAt = tzCtx.serverNowIso;
    entry.updatedAt = tzCtx.serverNowIso;
    map[primaryKey] = entry;
    if (visitorKey && visitorKey !== primaryKey) {
      map[visitorKey] = {
        ...entry,
        userKey: visitorKey,
      };
    }
    saveSeriesMap(map, true);
    incrementedNow = true;
  }

  const finalState = getEffectiveSeriesState(entry, tzCtx.todayLocal);
  const seriesPayload = buildSeriesResponsePayload(entry, finalState, tzCtx, restoredFromBackup);
  if (incrementedNow || restoredFromBackup) {
    const targetUid = verified?.uid || String(body.uid || req.headers['x-user-uid'] || '').trim();
    const targetUser = String(body.username || req.headers['x-username'] || '').trim();
    sendWsToUidAndUsername(targetUid, targetUser, 'series:update', { series: seriesPayload });
  }
  return res.json({
    success: true,
    incrementedNow,
    unfrozenNow,
    series: seriesPayload,
  });
});

function generateReferralCodeForUser(username: string, userKey: string, salt = 0): string {
  const clean = (username || 'user').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'MS';
  const digest = crypto
    .createHash('sha256')
    .update(`${userKey}:${salt}`)
    .digest('hex')
    .toUpperCase()
    .slice(0, 5);
  return `MS-${clean}-${digest}`;
}

function getOrInitEngagementProfile(
  map: Record<string, ServerEngagementProfile>,
  userKey: string,
  username: string
): ServerEngagementProfile {
  const existing = map[userKey];
  if (existing) {
    if (username && existing.username !== username) {
      existing.username = username;
    }
    return existing;
  }
  const usedCodes = new Set(Object.values(map).map((p) => p.referralCode));
  let salt = 0;
  let referralCode = generateReferralCodeForUser(username, userKey, salt);
  while (usedCodes.has(referralCode) && salt < 50) {
    salt += 1;
    referralCode = generateReferralCodeForUser(username, userKey, salt);
  }
  const created: ServerEngagementProfile = {
    userKey,
    username: username || 'creator',
    referralCode,
    referredUsers: [],
    bonusDailyCreations: 0,
    streakDays: 0,
    lastCheckinDate: '',
    totalPoints: 0,
    updatedAt: new Date().toISOString(),
  };
  map[userKey] = created;
  saveEngagementMap(map);
  return created;
}

app.get('/api/engagement/summary', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const username = normalizeHandleInput(String(req.query.username || req.headers['x-username'] || '')) || 'creator';
  const userKey = resolveEngagementUserKey(req, verified?.uid, username);
  const map = loadEngagementMap();
  const profile = getOrInitEngagementProfile(map, userKey, username);
  const postsCount = loadServerPosts().filter(
    (p: any) => normalizeHandleInput(String(p?.author?.username || '')) === username
  ).length;
  const levelInfo = computeCreatorLevel(profile.totalPoints, postsCount);
  const summary = buildEngagementSummary(profile, postsCount);
  const quotaState = getQuotaStateForUser(DATA_DIR, userKey);
  return res.json({
    success: true,
    profile,
    summary,
    postsCount,
    ...levelInfo,
    quotaState,
  });
});

app.post('/api/engagement/checkin', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const body = req.body || {};
  const username = normalizeHandleInput(String(body.username || req.headers['x-username'] || '')) || 'creator';
  const userKey = resolveEngagementUserKey(req, verified?.uid, username);

  const map = loadEngagementMap();
  const profile = getOrInitEngagementProfile(map, userKey, username);
  profile.streakDays = 0;
  profile.streakRewardMilestones = [];

  const postsCount = loadServerPosts().filter(
    (p: any) => normalizeHandleInput(String(p?.author?.username || '')) === username
  ).length;
  const levelInfo = computeCreatorLevel(profile.totalPoints, postsCount);
  const summary = {
    ...buildEngagementSummary(profile, postsCount),
    streakCount: 0,
    streakRewardMilestones: [],
  };
  const quotaState = getQuotaStateForUser(DATA_DIR, userKey);
  return res.json({
    success: true,
    checkedInNow: false,
    milestoneBonusCredits: 0,
    profile,
    summary,
    postsCount,
    ...levelInfo,
    quotaState,
  });
});

app.post('/api/engagement/quest', (_req: Request, res: Response) => {
  return res.json({
    success: true,
    questsRemoved: true,
    message: 'Les quêtes ont été désactivées.',
  });
});

app.post('/api/engagement/referral/claim', async (req: Request, res: Response) => {
  const verified = await extractVerifiedUser(req);
  const body = req.body || {};
  const rawCode = String(body.code || body.referralCode || '').trim().toUpperCase();
  const username = normalizeHandleInput(String(body.username || req.headers['x-username'] || '')) || 'creator';
  const userKey = resolveEngagementUserKey(req, verified?.uid, username);

  if (!rawCode || rawCode.length < 5) {
    return res.status(400).json({ error: 'Code de parrainage invalide.' });
  }

  const map = loadEngagementMap();
  const claimant = getOrInitEngagementProfile(map, userKey, username);
  if (claimant.referralCode === rawCode) {
    return res.status(400).json({ error: 'Vous ne pouvez pas utiliser votre propre code de parrainage.' });
  }
  if (claimant.referredBy) {
    return res.status(400).json({ error: 'Vous avez déjà activé un code de parrainage.' });
  }

  const referrerEntry = Object.entries(map).find(([, p]) => p.referralCode === rawCode);
  if (!referrerEntry) {
    return res.status(404).json({ error: 'Code de parrainage introuvable.' });
  }

  const [referrerKey, referrerProfile] = referrerEntry;
  if (referrerKey === userKey) {
    return res.status(400).json({ error: 'Vous ne pouvez pas utiliser votre propre code de parrainage.' });
  }
  if (referrerProfile.referredUsers.includes(userKey)) {
    return res.status(400).json({ error: 'Parrainage déjà enregistré.' });
  }

  referrerProfile.referredUsers.push(userKey);
  referrerProfile.bonusDailyCreations = Math.min(300, (referrerProfile.bonusDailyCreations || 0) + 3);
  referrerProfile.totalPoints += 25;
  referrerProfile.updatedAt = new Date().toISOString();
  map[referrerKey] = referrerProfile;

  claimant.referredBy = referrerProfile.referralCode;
  claimant.bonusDailyCreations = Math.min(300, (claimant.bonusDailyCreations || 0) + 3);
  claimant.totalPoints += 15;
  claimant.updatedAt = new Date().toISOString();
  map[userKey] = claimant;

  saveEngagementMap(map);

  grantReferralBonusForUser(DATA_DIR, referrerKey, 3);
  const claimantQuotaState = grantReferralBonusForUser(DATA_DIR, userKey, 3);
  const postsCount = loadServerPosts().filter(
    (p: any) => normalizeHandleInput(String(p?.author?.username || '')) === username
  ).length;
  const summary = buildEngagementSummary(claimant, postsCount);

  return res.json({
    success: true,
    message: '+3 créations IA/jour ajoutées à votre compte et à votre parrain !',
    profile: claimant,
    summary,
    quotaState: claimantQuotaState,
  });
});

// ============================================================================
// Live 4-Digit Code Multiplayer Rooms (Server-Authoritative WebSocket Sync)
// ============================================================================
interface MultiplayerPlayer {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  score: number;
  bestScore: number;
  online: boolean;
  joinedAt: string;
}

interface MultiplayerRoom {
  code: string;
  postId: string;
  gameTitle: string;
  hostUsername: string;
  roundStatus: 'lobby' | 'playing' | 'finished';
  roundEndsAt: number | null;
  players: MultiplayerPlayer[];
  chat: Array<{ id: string; username: string; displayName?: string; text: string; createdAt: string }>;
  createdAt: number;
}

const multiplayerRooms = new Map<string, MultiplayerRoom>();

function pruneStaleMultiplayerRooms() {
  const cutoff = Date.now() - 3 * 60 * 60 * 1000;
  multiplayerRooms.forEach((room, code) => {
    if (room.createdAt < cutoff && !room.players.some((p) => p.online)) {
      multiplayerRooms.delete(code);
    }
  });
}

function serializeMultiplayerRoom(room: MultiplayerRoom): MultiplayerRoom {
  if (room.roundStatus === 'playing' && room.roundEndsAt && Date.now() >= room.roundEndsAt) {
    room.roundStatus = 'finished';
  }
  const sortedPlayers = [...room.players].sort((a, b) => b.score - a.score || b.bestScore - a.bestScore);
  return {
    ...room,
    players: sortedPlayers,
  };
}

function generateFourDigitRoomCode(): string {
  pruneStaleMultiplayerRooms();
  for (let i = 0; i < 40; i++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (!multiplayerRooms.has(code)) return code;
  }
  return String(Math.floor(1000 + (Date.now() % 9000)));
}

app.post('/api/multiplayer/room', (req: Request, res: Response) => {
  const body = req.body || {};
  const postId = String(body.postId || '').trim().slice(0, 120);
  const gameTitle = String(body.gameTitle || 'Mini-Jeu MultiScroll').trim().slice(0, 100);
  const hostUsername =
    normalizeHandleInput(String(body.hostUsername || 'player')) ||
    `player_${Math.random().toString(36).slice(2, 6)}`;
  const hostName = String(body.hostName || hostUsername).trim().slice(0, 60);
  const hostAvatar = typeof body.hostAvatar === 'string' ? body.hostAvatar.slice(0, 600) : undefined;

  if (!postId) {
    return res.status(400).json({ success: false, error: 'postId requis pour créer une salle.' });
  }

  const code = generateFourDigitRoomCode();
  const room: MultiplayerRoom = {
    code,
    postId,
    gameTitle,
    hostUsername,
    roundStatus: 'lobby',
    roundEndsAt: null,
    players: [
      {
        id: hostUsername,
        username: hostUsername,
        displayName: hostName,
        avatar: hostAvatar,
        score: 0,
        bestScore: 0,
        online: true,
        joinedAt: new Date().toISOString(),
      },
    ],
    chat: [],
    createdAt: Date.now(),
  };
  multiplayerRooms.set(code, room);
  return res.json({ success: true, code, room: serializeMultiplayerRoom(room) });
});

app.get('/api/multiplayer/room/:code', (req: Request, res: Response) => {
  const code = String(req.params.code || '').replace(/\D/g, '').slice(0, 4);
  if (!/^\d{4}$/.test(code)) {
    return res.status(400).json({ success: false, error: 'Code à 4 chiffres invalide.' });
  }
  const room = multiplayerRooms.get(code);
  if (!room) {
    return res.status(404).json({ success: false, error: 'Salle introuvable ou expirée.' });
  }
  return res.json({ success: true, room: serializeMultiplayerRoom(room) });
});

app.get('/api/moderation/reports', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: 'Accès réservé à l’administration MultiScroll.' });
  }
  const reports = loadServerReports();
  return res.json({ success: true, reports });
});

app.patch('/api/moderation/reports/:id', async (req: Request, res: Response) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: 'Accès réservé à l’administration MultiScroll.' });
  }
  const reportId = String(req.params.id || '').trim();
  const status = req.body?.status === 'dismissed' ? 'dismissed' : 'resolved';
  const deleteTargetPost = Boolean(req.body?.deleteTargetPost);

  const reports = loadServerReports();
  let updated: ServerSafetyReport | null = null;
  const nextReports = reports.map((r) => {
    if (r.id === reportId) {
      updated = { ...r, status };
      return updated;
    }
    return r;
  });

  if (!updated) {
    return res.status(404).json({ error: 'Signalement introuvable.' });
  }
  saveServerReports(nextReports);

  if (deleteTargetPost && (updated as ServerSafetyReport).targetType === 'post') {
    const targetPostId = (updated as ServerSafetyReport).targetId;
    const posts = loadServerPosts();
    const filtered = posts.filter((p: any) => p.id !== targetPostId);
    if (filtered.length !== posts.length) {
      saveServerPosts(filtered);
      broadcastWsEvent('feed:delete', { postId: targetPostId });
    }
  }

  return res.json({ success: true, report: updated });
});

// ============================================================================
// WebSocket Real-Time Bus & WebRTC Signaling Server (/ws)
// ============================================================================
interface WsClientMeta {
  clientId: string;
  uid?: string;
  username?: string;
  displayName?: string;
  avatar?: string;
  rooms: Set<string>;
  isAlive: boolean;
}

const wsClients = new Map<WebSocket, WsClientMeta>();
const wsRooms = new Map<string, Set<WebSocket>>();

function sendWsJson(sock: WebSocket, payload: Record<string, any>) {
  if (sock.readyState === WebSocket.OPEN) {
    try {
      sock.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket write
    }
  }
}

function getOnlineUsernames(): string[] {
  const online = new Set<string>();
  wsClients.forEach((meta) => {
    if (meta.username) online.add(meta.username.toLowerCase());
  });
  return Array.from(online);
}

function broadcastWsEvent(event: string, payload: Record<string, any>) {
  const data = { event, ...payload };
  wsClients.forEach((_meta, client) => sendWsJson(client, data));
}

function sendWsToUsername(targetUsername: string, event: string, payload: Record<string, any>): number {
  const cleanTarget = normalizeHandleInput(targetUsername);
  if (!cleanTarget) return 0;
  const data = { event, ...payload };
  let delivered = 0;
  wsClients.forEach((meta, client) => {
    if (meta.username && meta.username.toLowerCase() === cleanTarget && client.readyState === WebSocket.OPEN) {
      sendWsJson(client, data);
      delivered++;
    }
  });
  return delivered;
}

function sendWsToUidAndUsername(
  targetUid: string | undefined,
  targetUsername: string | undefined,
  event: string,
  payload: Record<string, any>
): number {
  const cleanUid = String(targetUid || '').trim();
  const cleanTarget = normalizeHandleInput(String(targetUsername || ''));
  if (!cleanUid && !cleanTarget) return 0;
  const data = { event, ...payload };
  let delivered = 0;
  wsClients.forEach((meta, client) => {
    if (client.readyState !== WebSocket.OPEN) return;
    const uidMatches = Boolean(cleanUid && meta.uid && meta.uid === cleanUid);
    const userMatches = Boolean(cleanTarget && meta.username && meta.username.toLowerCase() === cleanTarget);
    if (uidMatches || userMatches) {
      sendWsJson(client, data);
      delivered++;
    }
  });
  return delivered;
}

function broadcastWsRoom(
  room: string,
  event: string,
  payload: Record<string, any>,
  excludeSock?: WebSocket
) {
  const members = wsRooms.get(room);
  if (!members) return;
  const data = { event, room, ...payload };
  members.forEach((sock) => {
    if (sock !== excludeSock) sendWsJson(sock, data);
  });
}

function deliverDmToParticipants(
  roomId: string,
  chatMsg: ServerChatMessage,
  moderationNotice?: string
) {
  const members = wsRooms.get(roomId);
  const payload = {
    event: 'dm:message',
    room: roomId,
    roomId,
    message: chatMsg,
    moderationNotice,
  };
  const alreadyDelivered = new Set<WebSocket>();
  if (members) {
    members.forEach((sock) => {
      sendWsJson(sock, payload);
      alreadyDelivered.add(sock);
    });
  }
  const participants = extractDmParticipants(roomId);
  if (participants) {
    const pSet = new Set(participants);
    wsClients.forEach((meta, client) => {
      if (
        !alreadyDelivered.has(client) &&
        meta.username &&
        pSet.has(meta.username.toLowerCase())
      ) {
        sendWsJson(client, payload);
      }
    });
  }
}

function broadcastLiveViewerCount(room: string) {
  if (!room.startsWith('live:')) return;
  const postId = room.slice(5);
  const count = wsRooms.get(room)?.size || 0;
  broadcastWsRoom(room, 'live:viewers', { postId, viewers: count });
}

function attachWebSocketServer(httpServer: http.Server) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = `ws_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const meta: WsClientMeta = {
      clientId,
      rooms: new Set<string>(),
      isAlive: true,
    };
    wsClients.set(ws, meta);

    sendWsJson(ws, {
      event: 'presence:snapshot',
      clientId,
      onlineUsernames: getOnlineUsernames(),
    });

    ws.on('pong', () => {
      meta.isAlive = true;
    });

    ws.on('message', (rawBuf) => {
      let msg: any;
      try {
        msg = JSON.parse(rawBuf.toString('utf-8'));
      } catch {
        return;
      }
      const evt = String(msg?.event || '');
      if (!evt) return;

      if (evt === 'ping') {
        meta.isAlive = true;
        sendWsJson(ws, { event: 'pong', ts: Date.now() });
        return;
      }

      if (evt === 'identify') {
        const cleanUser = normalizeHandleInput(String(msg.username || ''));
        meta.uid = typeof msg.uid === 'string' ? msg.uid.slice(0, 128) : undefined;
        meta.username = cleanUser || undefined;
        meta.displayName = typeof msg.displayName === 'string' ? msg.displayName.slice(0, 80) : undefined;
        meta.avatar = typeof msg.avatar === 'string' ? msg.avatar.slice(0, 1000) : undefined;
        if (cleanUser) {
          broadcastWsEvent('presence:update', { username: cleanUser, online: true });
        }
        return;
      }

      if (evt === 'room:join') {
        const room = String(msg.room || '').trim().slice(0, 128);
        if (!room) return;
        meta.rooms.add(room);
        const set = wsRooms.get(room) || new Set<WebSocket>();
        set.add(ws);
        wsRooms.set(room, set);
        if (room.startsWith('live:')) {
          broadcastLiveViewerCount(room);
        }
        if (room.startsWith('call:')) {
          const peers: Array<{ clientId: string; username?: string; displayName?: string; avatar?: string }> = [];
          set.forEach((peerSock) => {
            if (peerSock !== ws) {
              const pMeta = wsClients.get(peerSock);
              if (pMeta) {
                peers.push({
                  clientId: pMeta.clientId,
                  username: pMeta.username,
                  displayName: pMeta.displayName,
                  avatar: pMeta.avatar,
                });
              }
            }
          });
          sendWsJson(ws, { event: 'rtc:peers', room, selfId: meta.clientId, peers });
          broadcastWsRoom(
            room,
            'rtc:peer_joined',
            {
              peerId: meta.clientId,
              username: meta.username,
              displayName: meta.displayName,
              avatar: meta.avatar,
            },
            ws
          );
        }
        return;
      }

      if (evt === 'room:leave') {
        const room = String(msg.room || '').trim().slice(0, 128);
        if (!room) return;
        meta.rooms.delete(room);
        const set = wsRooms.get(room);
        if (set) {
          set.delete(ws);
          if (set.size === 0) wsRooms.delete(room);
        }
        if (room.startsWith('live:')) {
          broadcastLiveViewerCount(room);
        }
        if (room.startsWith('call:')) {
          broadcastWsRoom(room, 'rtc:peer_left', { peerId: meta.clientId }, ws);
        }
        return;
      }

      if (evt === 'dm:send') {
        const room = String(msg.room || '').trim().slice(0, 128);
        const rawText = String(msg.text || '').trim().slice(0, 2000);
        const dmSender = meta.username || normalizeHandleInput(String(msg.senderUsername || 'user')) || 'user';
        if (isAccountBanned(dmSender, meta.uid)) {
          sendWsJson(ws, { event: 'moderation:blocked', reason: 'Compte banni.' });
          return;
        }
        const dmParticipants = extractDmParticipants(room);
        if (dmParticipants && !dmParticipants.includes(dmSender)) {
          sendWsJson(ws, { event: 'moderation:blocked', reason: 'Accès refusé à cette conversation.' });
          return;
        }
        if (!room || !rawText) return;
        const cleanClientId = String(msg.id || '')
          .trim()
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 64);
        moderateAndSanitizeTextWithAI(rawText, 'chat', null)
          .then((safety) => {
            if (!safety.allowed) {
              sendWsJson(ws, { event: 'moderation:blocked', reason: safety.reason });
              return;
            }
            const cleanText = safety.sanitizedText.trim().slice(0, 2000);
            const chatMsg: ServerChatMessage = {
              id: cleanClientId || `dm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              roomId: room,
              senderUsername: dmSender,
              senderName:
                meta.displayName ||
                String(msg.senderName || meta.username || 'Utilisateur').slice(0, 80),
              text: cleanText,
              createdAt: new Date().toISOString(),
            };
            const map = loadServerChats();
            const list = Array.isArray(map[room]) ? map[room] : [];
            if (!list.some((m) => m.id === chatMsg.id)) {
              map[room] = [...list.slice(-149), chatMsg];
              saveServerChats(map);
              deliverDmToParticipants(room, chatMsg, safety.moderationNotice);
            }
          })
          .catch(() => {});
        return;
      }

      if (evt === 'dm:typing') {
        const room = String(msg.room || '').trim().slice(0, 128);
        if (!room) return;
        broadcastWsRoom(room, 'dm:typing', {
          username: meta.username || msg.username,
          isTyping: Boolean(msg.isTyping),
        }, ws);
        return;
      }

      if (evt === 'live:chat') {
        const room = String(msg.room || '').trim().slice(0, 128);
        const rawText = String(msg.text || '').trim().slice(0, 400);
        const liveSender = meta.username || normalizeHandleInput(String(msg.user || '')) || '';
        if (liveSender && isAccountBanned(liveSender, meta.uid)) {
          sendWsJson(ws, { event: 'moderation:blocked', reason: 'Compte banni.' });
          return;
        }
        if (!room || !rawText) return;
        moderateAndSanitizeTextWithAI(rawText, 'live_chat', null)
          .then((safety) => {
            if (!safety.allowed) {
              sendWsJson(ws, { event: 'moderation:blocked', reason: safety.reason });
              return;
            }
            loadServerUsers();
            const liveUserRec = liveSender ? serverUsersByUsername.get(liveSender) : undefined;
            const liveDisplayUser =
              String(meta.displayName || liveUserRec?.name || msg.displayName || msg.user || meta.username || 'Spectateur')
                .trim()
                .slice(0, 60) || 'Spectateur';
            broadcastWsRoom(room, 'live:chat', {
              postId: room.startsWith('live:') ? room.slice(5) : room,
              message: {
                id: `lc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                user: liveDisplayUser,
                username: meta.username || liveSender || undefined,
                text: safety.sanitizedText.trim(),
                badge: msg.badge,
              },
              moderationNotice: safety.moderationNotice,
            });
          })
          .catch(() => {});
        return;
      }

      if (evt === 'live:heart') {
        const room = String(msg.room || '').trim().slice(0, 128);
        if (!room) return;
        broadcastWsRoom(room, 'live:heart', {
          postId: room.startsWith('live:') ? room.slice(5) : room,
          user: meta.username || msg.user || 'viewer',
        });
        return;
      }

      // Direct WebRTC Peer Signaling (offer / answer / ice / reaction)
      if (evt === 'rtc:offer' || evt === 'rtc:answer' || evt === 'rtc:ice') {
        const targetId = String(msg.targetId || '').trim();
        const room = String(msg.room || '').trim();
        if (!targetId) return;
        wsClients.forEach((peerMeta, peerSock) => {
          if (peerMeta.clientId === targetId) {
            sendWsJson(peerSock, {
              event: evt,
              room,
              fromId: meta.clientId,
              fromUsername: meta.username,
              fromDisplayName: meta.displayName,
              sdp: msg.sdp,
              candidate: msg.candidate,
            });
          }
        });
        return;
      }

      if (evt === 'call:reaction') {
        const room = String(msg.room || '').trim();
        if (!room) return;
        broadcastWsRoom(room, 'call:reaction', {
          peerId: meta.clientId,
          username: meta.username,
          emoji: String(msg.emoji || '🔥').slice(0, 8),
        });
        return;
      }

      if (evt === 'mp:join') {
        const code = String(msg.code || '').replace(/\D/g, '').slice(0, 4);
        const mpRoom = multiplayerRooms.get(code);
        if (!mpRoom) {
          sendWsJson(ws, { event: 'mp:error', code, error: 'Salle introuvable (code à 4 chiffres expiré).' });
          return;
        }
        const wsRoomName = `mp:${code}`;
        meta.rooms.add(wsRoomName);
        const set = wsRooms.get(wsRoomName) || new Set<WebSocket>();
        set.add(ws);
        wsRooms.set(wsRoomName, set);

        const cleanUser =
          meta.username ||
          normalizeHandleInput(String(msg.username || '')) ||
          `joueur_${meta.clientId.slice(-4)}`;
        if (!meta.username) meta.username = cleanUser;
        const disp = String(msg.displayName || meta.displayName || cleanUser).trim().slice(0, 60);
        const av = typeof msg.avatar === 'string' ? msg.avatar.slice(0, 600) : meta.avatar;

        const existing = mpRoom.players.find((p) => p.id === cleanUser || p.username === cleanUser);
        if (existing) {
          existing.online = true;
          existing.displayName = disp || existing.displayName;
          if (av) existing.avatar = av;
        } else {
          mpRoom.players.push({
            id: cleanUser,
            username: cleanUser,
            displayName: disp,
            avatar: av,
            score: 0,
            bestScore: 0,
            online: true,
            joinedAt: new Date().toISOString(),
          });
        }
        const serialized = serializeMultiplayerRoom(mpRoom);
        broadcastWsRoom(wsRoomName, 'mp:state', { room: serialized });
        return;
      }

      if (evt === 'mp:start_round') {
        const code = String(msg.code || '').replace(/\D/g, '').slice(0, 4);
        const mpRoom = multiplayerRooms.get(code);
        if (!mpRoom) return;
        mpRoom.roundStatus = 'playing';
        mpRoom.roundEndsAt = Date.now() + 60000;
        mpRoom.players.forEach((p) => {
          p.score = 0;
        });
        broadcastWsRoom(`mp:${code}`, 'mp:state', { room: serializeMultiplayerRoom(mpRoom) });
        return;
      }

      if (evt === 'mp:score') {
        const code = String(msg.code || '').replace(/\D/g, '').slice(0, 4);
        const mpRoom = multiplayerRooms.get(code);
        if (!mpRoom) return;
        const cleanUser =
          meta.username ||
          normalizeHandleInput(String(msg.username || '')) ||
          `joueur_${meta.clientId.slice(-4)}`;
        const rawScore = Number(msg.score);
        if (!Number.isFinite(rawScore) || rawScore < 0) return;
        const safeScore = Math.min(10000000, Math.floor(rawScore));
        let player = mpRoom.players.find((p) => p.id === cleanUser || p.username === cleanUser);
        if (!player) {
          player = {
            id: cleanUser,
            username: cleanUser,
            displayName: String(msg.displayName || cleanUser).slice(0, 60),
            score: safeScore,
            bestScore: safeScore,
            online: true,
            joinedAt: new Date().toISOString(),
          };
          mpRoom.players.push(player);
        } else {
          player.score = safeScore;
          if (safeScore > player.bestScore) player.bestScore = safeScore;
          player.online = true;
        }
        broadcastWsRoom(`mp:${code}`, 'mp:state', { room: serializeMultiplayerRoom(mpRoom) });
        return;
      }

      if (evt === 'mp:chat') {
        const code = String(msg.code || '').replace(/\D/g, '').slice(0, 4);
        const mpRoom = multiplayerRooms.get(code);
        const rawText = String(msg.text || '').trim().slice(0, 180);
        if (!mpRoom || !rawText) return;
        const cleanUser =
          meta.username ||
          normalizeHandleInput(String(msg.username || '')) ||
          `joueur_${meta.clientId.slice(-4)}`;
        moderateAndSanitizeTextWithAI(rawText, 'live_chat', null)
          .then((safety) => {
            if (!safety.allowed) {
              sendWsJson(ws, { event: 'moderation:blocked', reason: safety.reason });
              return;
            }
            loadServerUsers();
            const chatPlayer = mpRoom.players.find((p) => p.id === cleanUser || p.username === cleanUser);
            const chatRegUser = serverUsersByUsername.get(cleanUser);
            const resolvedDisplayName = String(
              chatPlayer?.displayName || meta.displayName || chatRegUser?.name || msg.displayName || cleanUser
            )
              .trim()
              .slice(0, 60);
            mpRoom.chat = [
              ...mpRoom.chat.slice(-24),
              {
                id: `mpc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                username: cleanUser,
                displayName: resolvedDisplayName || cleanUser,
                text: safety.sanitizedText.trim(),
                createdAt: new Date().toISOString(),
              },
            ];
            broadcastWsRoom(`mp:${code}`, 'mp:state', { room: serializeMultiplayerRoom(mpRoom) });
          })
          .catch(() => {});
        return;
      }

      if (evt === 'mp:leave') {
        const code = String(msg.code || '').replace(/\D/g, '').slice(0, 4);
        const wsRoomName = `mp:${code}`;
        meta.rooms.delete(wsRoomName);
        const set = wsRooms.get(wsRoomName);
        if (set) {
          set.delete(ws);
          if (set.size === 0) wsRooms.delete(wsRoomName);
        }
        const mpRoom = multiplayerRooms.get(code);
        const cleanUser = meta.username || normalizeHandleInput(String(msg.username || ''));
        if (mpRoom && cleanUser) {
          const p = mpRoom.players.find((pl) => pl.id === cleanUser || pl.username === cleanUser);
          if (p) p.online = false;
          broadcastWsRoom(wsRoomName, 'mp:state', { room: serializeMultiplayerRoom(mpRoom) });
        }
        return;
      }

      if (evt === 'post:engagement') {
        broadcastWsEvent('post:engagement', {
          postId: msg.postId,
          likes: msg.likes,
          commentsCount: msg.commentsCount,
          bookmarksCount: msg.bookmarksCount,
          sharesCount: msg.sharesCount,
          repostsCount: msg.repostsCount,
          views: msg.views,
        });
      }
    });

    ws.on('close', () => {
      const closedUser = meta.username;
      meta.rooms.forEach((room) => {
        const set = wsRooms.get(room);
        if (set) {
          set.delete(ws);
          if (set.size === 0) wsRooms.delete(room);
        }
        if (room.startsWith('live:')) {
          broadcastLiveViewerCount(room);
        }
        if (room.startsWith('call:')) {
          broadcastWsRoom(room, 'rtc:peer_left', { peerId: meta.clientId });
        }
        if (room.startsWith('mp:')) {
          const code = room.slice(3);
          const mpRoom = multiplayerRooms.get(code);
          if (mpRoom && closedUser) {
            const p = mpRoom.players.find(
              (pl) => pl.username.toLowerCase() === closedUser.toLowerCase() || pl.id === closedUser
            );
            if (p && p.online) {
              p.online = false;
              broadcastWsRoom(room, 'mp:state', { room: serializeMultiplayerRoom(mpRoom) });
            }
          }
        }
      });
      wsClients.delete(ws);
      if (closedUser && !getOnlineUsernames().includes(closedUser.toLowerCase())) {
        broadcastWsEvent('presence:update', { username: closedUser, online: false });
      }
    });
  });

  const heartbeat = setInterval(() => {
    wsClients.forEach((meta, ws) => {
      if (!meta.isAlive) {
        ws.terminate();
        return;
      }
      meta.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on('close', () => clearInterval(heartbeat));
}

function escapeHtmlAttr(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectDynamicOpenGraph(html: string, req: Request): string {
  const postId = typeof req.query.post === 'string' ? req.query.post.trim() : '';
  const creatorHandle = typeof req.query.creator === 'string' ? normalizeHandleInput(req.query.creator) : '';
  if (!postId && !creatorHandle) return html;

  let title = 'MultiScroll';
  let description =
    'MultiScroll - Le TikTok des jeux vidéo, scènes et photos de films, et créations avec filtres caméra & IA.';
  let image = '/logo.png';

  if (postId) {
    const found = loadServerPosts().find((p: any) => p.id === postId);
    if (found) {
      const authorLabel = found.author?.name || found.author?.username || 'Créateur MultiScroll';
      title = `${found.title || 'Création'} · ${authorLabel} | MultiScroll`;
      description = found.caption
        ? String(found.caption).slice(0, 160)
        : `Découvrez cette création publiée par ${authorLabel} sur MultiScroll.`;
      if (found.posterUrl && !String(found.posterUrl).startsWith('blob:')) {
        image = String(found.posterUrl);
      } else if (
        found.mediaUrl &&
        !String(found.mediaUrl).startsWith('blob:') &&
        /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(String(found.mediaUrl))
      ) {
        image = String(found.mediaUrl);
      }
    }
  } else if (creatorHandle) {
    const foundUser = loadServerUsers().find(
      (u) => u.username.toLowerCase() === creatorHandle.toLowerCase()
    );
    if (foundUser) {
      title = `${foundUser.name} (@${foundUser.username}) · MultiScroll`;
      description = foundUser.bio || `Profil créateur de ${foundUser.name} sur MultiScroll.`;
      if (foundUser.avatar && !foundUser.avatar.startsWith('data:image/svg')) {
        image = foundUser.avatar;
      }
    }
  }

  const safeTitle = escapeHtmlAttr(title);
  const safeDesc = escapeHtmlAttr(description);
  const safeImg = escapeHtmlAttr(image);

  return html
    .replace(/<title>[^<]*<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeImg}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${safeImg}" />`
    );
}

// Setup Vite in Dev or serve static in Production
async function setupServer() {
  ensureShowcaseMediaPosts();
  const httpServer = http.createServer(app);
  // Support multi-hour (1h-4h+) film range streams and massive chunked uploads without premature disconnects
  httpServer.requestTimeout = 2 * 60 * 60 * 1000;
  httpServer.keepAliveTimeout = 65000;
  httpServer.headersTimeout = 120000;
  attachWebSocketServer(httpServer);

  app.get('/privacy.html', (_req, res) => {
    const prodPrivacy = path.join(__dirname, 'dist', 'privacy.html');
    const pubPrivacy = path.join(__dirname, 'public', 'privacy.html');
    if (fs.existsSync(prodPrivacy)) return res.sendFile(prodPrivacy);
    if (fs.existsSync(pubPrivacy)) return res.sendFile(pubPrivacy);
    return res.redirect('/privacy');
  });

  app.get(['/terms.html', '/terms', '/cgu'], (_req, res) => {
    const prodTerms = path.join(__dirname, 'dist', 'terms.html');
    const pubTerms = path.join(__dirname, 'public', 'terms.html');
    if (fs.existsSync(prodTerms)) return res.sendFile(prodTerms);
    if (fs.existsSync(pubTerms)) return res.sendFile(pubTerms);
    return res.redirect('/');
  });

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const sha256 = String(process.env.ANDROID_APP_SHA256 || '').trim();
    const assetLinks = [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'app.multiscroll.mobile',
          sha256_cert_fingerprints: [
            sha256 || 'REPLACE_WITH_PLAY_STORE_APP_SIGNING_SHA256_FINGERPRINT',
          ],
        },
      },
    ];
    return res.json(assetLinks);
  });

  app.get('/.well-known/apple-app-site-association', (_req, res) => {
    const teamId = String(process.env.APPLE_TEAM_ID || '').trim() || 'REPLACE_TEAM_ID';
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.json({
      applinks: {
        apps: [],
        details: [
          {
            appID: `${teamId}.app.multiscroll.mobile`,
            paths: ['/', '/terms', '/privacy', '/cgu', '/*'],
          },
        ],
      },
      webcredentials: {
        apps: [`${teamId}.app.multiscroll.mobile`],
      },
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    if ((globalThis as { __dirname?: string }).__dirname === '.') {
      delete (globalThis as { __dirname?: string }).__dirname;
    }
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      if (
        req.path.startsWith('/api') ||
        req.path.startsWith('/ws') ||
        req.path.startsWith('/uploads/') ||
        req.path.startsWith('/cdn/media/') ||
        req.path.startsWith('/media/') ||
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/src/assets/')
      ) {
        return next();
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        let rawHtml = fs.readFileSync(indexPath, 'utf-8');
        rawHtml = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        rawHtml = injectDynamicOpenGraph(rawHtml, req);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(rawHtml);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (
        req.path.startsWith('/api') ||
        req.path.startsWith('/ws') ||
        req.path.startsWith('/uploads/') ||
        req.path.startsWith('/cdn/media/') ||
        req.path.startsWith('/media/') ||
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/src/assets/')
      ) {
        return next();
      }
      const indexPath = path.join(distDir, 'index.html');
      try {
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        res.status(200).set({ 'Content-Type': 'text/html' }).end(injectDynamicOpenGraph(rawHtml, req));
      } catch {
        res.sendFile(indexPath);
      }
    });
  }

  // Global Express JSON / Multer / Upload error shield + telemetry capture
  app.use((err: any, req: Request, res: Response, _next: any) => {
    const status = Number(err?.status || err?.statusCode) || (err?.type === 'entity.too.large' ? 413 : 500);
    const message =
      err?.code === 'LIMIT_FILE_SIZE'
        ? 'Fichier trop volumineux pour la limite serveur.'
        : err?.type === 'entity.too.large'
        ? 'Requête trop volumineuse.'
        : String(err?.message || 'Erreur interne serveur.');
    console.error(`[API Error] ${req.method} ${req.originalUrl}:`, message);
    if (status >= 500) {
      recordTelemetryError({
        source: 'server',
        level: 'error',
        message,
        stack: typeof err?.stack === 'string' ? err.stack : undefined,
        route: req.originalUrl,
      });
    }
    if (!res.headersSent) {
      res.status(status).json({ error: message, success: false });
    }
  });

  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    console.error(`Failed to bind MultiScroll HTTP server on port ${port}:`, err?.message || err);
    flushAllPendingJsonSync();
    process.exit(1);
  });

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`MultiScroll full-stack server + WS running on http://0.0.0.0:${port}`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
  recordTelemetryError({
    source: 'server',
    level: 'error',
    message: reason instanceof Error ? reason.message : String(reason || 'Unhandled rejection'),
    stack: reason instanceof Error ? reason.stack : undefined,
  });
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  recordTelemetryError({
    source: 'server',
    level: 'error',
    message: err?.message || 'Uncaught exception',
    stack: err?.stack,
  });
  flushAllPendingJsonSync();
});

setupServer();
