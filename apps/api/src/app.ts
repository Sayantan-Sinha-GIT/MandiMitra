import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { DbClient } from './db/types.js';
import type { EnvConfig } from './lib/integrations.js';
import { attachAuthMiddleware, type AppBindings } from './middleware.js';
import type { RealtimePublisher } from './realtime/hub.js';
import { adminRoutes, announcementPublicRoute } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { dealRoutes, disputeRoutes } from './routes/deals.js';
import { demandRoutes } from './routes/demands.js';
import { auctionStreamRoute, catalogAndUploadRoutes, listingRoutes } from './routes/listings.js';
import { logisticsRoutes } from './routes/logistics.js';
import { notificationRoutes } from './routes/notifications.js';
import { paymentRoutes } from './routes/payments.js';
import { priceRoutes } from './routes/prices.js';
import { supportRoutes } from './routes/support.js';

export interface CreateAppOptions {
  db: DbClient;
  env: EnvConfig;
  realtime: RealtimePublisher;
  r2Bucket?: AppBindings['Variables']['r2Bucket'];
}

export function createApiApp(opts: CreateAppOptions) {
  const app = new Hono<AppBindings>();
  const startedAt = Date.now();
  const configuredOrigin = (opts.env.APP_ORIGIN || '').replace(/\/$/, '');

  app.use(
    '*',
    cors({
      origin: (origin) => {
        if (!origin) return '*';
        const clean = origin.replace(/\/$/, '');
        if (
          clean === configuredOrigin ||
          clean.startsWith('http://localhost:') ||
          clean.startsWith('http://127.0.0.1:') ||
          clean.endsWith('.workers.dev') ||
          clean.endsWith('.pages.dev')
        ) {
          return clean;
        }
        return configuredOrigin || clean;
      },
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    })
  );

  // Security headers + inject runtime dependencies
  app.use('*', async (c, next) => {
    c.set('db', opts.db);
    c.set('env', opts.env);
    c.set('realtime', opts.realtime);
    if (opts.r2Bucket) c.set('r2Bucket', opts.r2Bucket);
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    if (c.req.path.startsWith('/api/')) {
      c.header('Cache-Control', 'no-store');
    }
  });

  app.use('/api/*', attachAuthMiddleware);

  // Structured request logging for /api/*
  app.use('/api/*', async (c, next) => {
    const start = Date.now();
    await next();
    const durationMs = Date.now() - start;
    if (opts.env.NODE_ENV !== 'test') {
      console.log(
        JSON.stringify({
          level: 'info',
          method: c.req.method,
          path: c.req.path,
          status: c.res.status,
          durationMs,
        })
      );
    }
  });

  app.get('/health', async (c) => {
    try {
      const ping = await opts.db.query<{ ok: number }>('SELECT 1 AS ok');
      const run = await opts.db
        .query<{ source_name: string; data_as_of: string }>(
          `SELECT source_name, data_as_of FROM price_ingestion_runs ORDER BY created_at DESC LIMIT 1`
        )
        .catch(() => ({ rows: [] as Array<{ source_name: string; data_as_of: string }> }));
      return c.json({
        status: 'ok',
        db: ping.rows[0]?.ok === 1 ? 'connected' : 'degraded',
        uptimeSec: Math.round((Date.now() - startedAt) / 1000),
        priceDataAsOf: run.rows[0]?.data_as_of ?? null,
        priceSource: run.rows[0]?.source_name ?? 'Seeded Agmarknet Reference',
        timestampIso: new Date().toISOString(),
      });
    } catch (err) {
      return c.json({ status: 'error', error: err instanceof Error ? err.message : 'DB failure' }, 500);
    }
  });

  app.get('/.well-known/security.txt', (c) => {
    const origin = (opts.env.APP_ORIGIN || 'https://mandimitra.workers.dev').replace(/\/$/, '');
    return c.text(
      `Contact: mailto:srimantasutapa123@gmail.com\nContact: ${origin}/help\nExpires: 2027-12-31T23:59:59Z\nPreferred-Languages: en, hi, bn\nPolicy: ${origin}/privacy\n`
    );
  });

  app.get('/robots.txt', (c) => {
    const origin = (opts.env.APP_ORIGIN || 'https://mandimitra.workers.dev').replace(/\/$/, '');
    return c.text(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nSitemap: ${origin}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (c) => {
    const origin = (opts.env.APP_ORIGIN || 'https://mandimitra.workers.dev').replace(/\/$/, '');
    const routes = ['/', '/auctions', '/prices', '/logistics', '/mobile', '/help', '/privacy', '/terms', '/refunds', '/delete-account'];
    const urls = routes
      .map((r) => `  <url><loc>${origin}${r}</loc><changefreq>daily</changefreq></url>`)
      .join('\n');
    return c.text(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`, 200, {
      'content-type': 'application/xml; charset=utf-8',
    });
  });

  app.route('/api/v1/auth', authRoutes);
  app.route('/api/v1', catalogAndUploadRoutes);
  app.route('/api/v1/listings', listingRoutes);
  app.route('/api/v1/auctions', auctionStreamRoute);
  app.route('/api/v1/demands', demandRoutes);
  app.route('/api/v1/prices', priceRoutes);
  app.route('/api/v1/logistics', logisticsRoutes);
  app.route('/api/v1/deals', dealRoutes);
  app.route('/api/v1/payments', paymentRoutes);
  app.route('/api/v1/disputes', disputeRoutes);
  app.route('/api/v1/notifications', notificationRoutes);
  app.route('/api/v1/announcements', announcementPublicRoute);
  app.route('/api/v1/support', supportRoutes);
  app.route('/api/v1/admin', adminRoutes);

  app.notFound((c) => {
    if (c.req.path.startsWith('/api/')) {
      return c.json({ error: 'API endpoint not found.' }, 404);
    }
    return c.text('Not found', 404);
  });

  app.onError((err, c) => {
    console.error(JSON.stringify({ level: 'error', path: c.req.path, message: err.message }));
    return c.json({ error: 'Internal server error.' }, 500);
  });

  return app;
}
