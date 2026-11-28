import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createApiApp } from './app.js';
import { runMigrations } from './db/migrations-sql.js';
import { createNeonDb } from './db/neon.js';
import { createPgliteDb } from './db/pglite-local.js';
import { seedCatalogReference, seedDemoDatabase } from './db/seed.js';
import type { EnvConfig } from './lib/integrations.js';
import { loadLocalEnv } from './lib/load-env.js';
import { LocalEventHub } from './realtime/hub.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../..');

loadLocalEnv(repoRoot);

function mimeTypeFor(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.apk': 'application/vnd.android.package-archive',
  };
  return map[ext] || 'application/octet-stream';
}

async function startServer() {
  const env: EnvConfig = {
    NODE_ENV: process.env.NODE_ENV || 'development',
    PORT: process.env.PORT || '8787',
    APP_ORIGIN: process.env.APP_ORIGIN || `http://localhost:${process.env.PORT || '8787'}`,
    AUTH_SECRET: process.env.AUTH_SECRET || 'mandimitra-local-dev-secret-change-in-production-2026',
    ADMIN_EMAILS: process.env.ADMIN_EMAILS,
    ENABLE_DEMO_ACCOUNTS: process.env.ENABLE_DEMO_ACCOUNTS || 'false',
    ENABLE_STAGING_FIXTURES: process.env.ENABLE_STAGING_FIXTURES || 'false',
    DATABASE_URL: process.env.DATABASE_URL,
    BREVO_API_KEY: process.env.BREVO_API_KEY,
    BREVO_SENDER_EMAIL: process.env.BREVO_SENDER_EMAIL,
    BREVO_SENDER_NAME: process.env.BREVO_SENDER_NAME || 'MandiMitra',
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    FIREBASE_WEB_API_KEY: process.env.FIREBASE_WEB_API_KEY,
    FIREBASE_AUTH_DOMAIN: process.env.FIREBASE_AUTH_DOMAIN,
    FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
    FIREBASE_STORAGE_BUCKET: process.env.FIREBASE_STORAGE_BUCKET,
    FIREBASE_MESSAGING_SENDER_ID: process.env.FIREBASE_MESSAGING_SENDER_ID,
    FIREBASE_APP_ID: process.env.FIREBASE_APP_ID,
    FIREBASE_VAPID_KEY: process.env.FIREBASE_VAPID_KEY,
    DATA_GOV_IN_API_KEY: process.env.DATA_GOV_IN_API_KEY,
    FCM_PROJECT_ID: process.env.FCM_PROJECT_ID,
    FCM_SERVICE_ACCOUNT_JSON: process.env.FCM_SERVICE_ACCOUNT_JSON,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
    TURNSTILE_SITE_KEY: process.env.TURNSTILE_SITE_KEY,
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
    APK_DOWNLOAD_URL: process.env.APK_DOWNLOAD_URL,
    R2_PUBLIC_BASE_URL: process.env.R2_PUBLIC_BASE_URL,
  };

  const db = env.DATABASE_URL
    ? createNeonDb(env.DATABASE_URL)
    : await createPgliteDb(path.join(repoRoot, '.data', 'mandimitra-pg'));

  await runMigrations(db);
  if (env.ENABLE_DEMO_ACCOUNTS === 'true' || env.ENABLE_STAGING_FIXTURES === 'true') {
    await seedDemoDatabase(db, false);
  } else {
    await seedCatalogReference(db);
  }

  const realtime = new LocalEventHub();
  const app = createApiApp({ db, env, realtime });

  // Serve built web frontend + static assets (including /downloads/mandimitra-v1.apk)
  const webDistDir = path.join(repoRoot, 'apps', 'web', 'dist');
  app.get('*', (c) => {
    if (c.req.path.startsWith('/api/')) {
      return c.json({ error: 'API endpoint not found.' }, 404);
    }
    if (!fs.existsSync(webDistDir)) {
      return c.text('MandiMitra API running. Build apps/web (`npm run build`) to serve the web UI.', 200);
    }
    const cleanRel = c.req.path === '/' ? 'index.html' : c.req.path.replace(/^\/+/, '');
    const candidate = path.resolve(webDistDir, cleanRel);
    if (candidate.startsWith(webDistDir) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const buf = fs.readFileSync(candidate);
      return new Response(buf, { headers: { 'content-type': mimeTypeFor(candidate) } });
    }
    const indexPath = path.join(webDistDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      return new Response(fs.readFileSync(indexPath), {
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }
    return c.text('Not found', 404);
  });

  const sweepTimer = setInterval(async () => {
    await db
      .query(
        `UPDATE listings SET status = 'bidding_closed', updated_at = NOW()
         WHERE status = 'live' AND sale_mode = 'open_auction' AND closes_at <= NOW()`
      )
      .catch(() => {});
  }, 15_000);
  sweepTimer.unref();

  const port = Number(env.PORT || 8787);
  serve({ fetch: app.fetch, port }, () => {
    console.log(
      `MandiMitra server listening on http://localhost:${port} (db=${env.DATABASE_URL ? 'neon' : 'pglite'}, brevo=${Boolean(env.BREVO_API_KEY)}, google=${Boolean(env.FIREBASE_WEB_API_KEY || env.GOOGLE_CLIENT_ID)})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start MandiMitra server:', err);
  process.exit(1);
});
