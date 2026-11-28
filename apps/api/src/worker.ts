import { createApiApp } from './app.js';
import { runMigrations } from './db/migrations-sql.js';
import { createNeonDb } from './db/neon.js';
import { seedCatalogReference, seedDemoDatabase } from './db/seed.js';
import type { EnvConfig } from './lib/integrations.js';
import { LocalEventHub, type RealtimeAuctionEvent } from './realtime/hub.js';

export interface WorkerEnv extends EnvConfig {
  AUCTION_ROOMS?: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(req: Request): Promise<Response> };
  };
  PRODUCE_BUCKET?: {
    put(key: string, value: ArrayBuffer | Uint8Array, opts?: { httpMetadata?: { contentType: string } }): Promise<unknown>;
    get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null>;
  };
  ASSETS?: {
    fetch(request: Request): Promise<Response>;
  };
}

/**
 * Cloudflare Durable Object providing a single source of truth for real-time auction room broadcasts.
 */
export class AuctionRoomDO {
  private sessions = new Set<WritableStreamDefaultWriter<Uint8Array>>();
  private encoder = new TextEncoder();

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname.endsWith('/broadcast')) {
      const event = (await request.json()) as RealtimeAuctionEvent;
      const msg = this.encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      for (const writer of this.sessions) {
        writer.write(msg).catch(() => {
          this.sessions.delete(writer);
        });
      }
      return new Response(JSON.stringify({ delivered: this.sessions.size }), {
        headers: { 'content-type': 'application/json' },
      });
    }

    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const writer = writable.getWriter();
    this.sessions.add(writer);
    void writer.write(this.encoder.encode(`event: connected\ndata: {"source":"durable-object"}\n\n`));
    request.signal?.addEventListener('abort', () => {
      this.sessions.delete(writer);
      writer.close().catch(() => {});
    });

    return new Response(readable, {
      headers: {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      },
    });
  }
}

let bootstrapped = false;

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (!env.DATABASE_URL) {
      return new Response(JSON.stringify({ error: 'DATABASE_URL secret is not configured on Worker.' }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      });
    }

    try {
      const url = new URL(request.url);
      const isApiOrSys =
        url.pathname.startsWith('/api/') ||
        url.pathname === '/health' ||
        url.pathname === '/.well-known/security.txt' ||
        url.pathname === '/robots.txt' ||
        url.pathname === '/sitemap.xml';

      // Serve built static SPA + assets immediately from Edge ASSETS without opening DB calls
      if (!isApiOrSys && env.ASSETS) {
        return env.ASSETS.fetch(request);
      }

      // Forward SSE stream subscriptions directly to Durable Object when available
      if (request.method === 'GET' && /^\/api\/v1\/auctions\/[^/]+\/stream$/.test(url.pathname) && env.AUCTION_ROOMS) {
        const listingId = url.pathname.split('/')[4] || 'default';
        const stub = env.AUCTION_ROOMS.get(env.AUCTION_ROOMS.idFromName(listingId));
        return stub.fetch(request);
      }

      const db = createNeonDb(env.DATABASE_URL);
      if (!bootstrapped) {
        // Single-query schema readiness check stays well under Cloudflare Free Plan's 50 subrequest cap
        try {
          await db.query('SELECT key FROM platform_settings LIMIT 1');
        } catch {
          await runMigrations(db);
          await (env.ENABLE_STAGING_FIXTURES === 'true' ? seedDemoDatabase(db, false) : seedCatalogReference(db));
        }
        bootstrapped = true;
      }

      const hub = new LocalEventHub();
      const publisher = {
        async publishAuctionEvent(event: RealtimeAuctionEvent) {
          await hub.publishAuctionEvent(event);
          if (env.AUCTION_ROOMS) {
            const stub = env.AUCTION_ROOMS.get(env.AUCTION_ROOMS.idFromName(event.listingId));
            await stub.fetch(
              new Request('https://do.internal/broadcast', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(event),
              })
            );
          }
        },
        subscribeAuction: hub.subscribeAuction.bind(hub),
      };

      const app = createApiApp({ db, env, realtime: publisher, r2Bucket: env.PRODUCE_BUCKET });
      return await app.fetch(request, env);
    } catch (err) {
      return new Response(
        JSON.stringify({
          error: err instanceof Error ? err.message : 'Unexpected Worker error',
        }),
        { status: 500, headers: { 'content-type': 'application/json' } }
      );
    }
  },

  async scheduled(_controller: unknown, env: WorkerEnv): Promise<void> {
    if (!env.DATABASE_URL) return;
    const t0 = Date.now();
    const db = createNeonDb(env.DATABASE_URL);
    await runMigrations(db);
    // Close expired live auctions cleanly using server timestamp
    const closedRes = await db.query(
      `UPDATE listings SET status = 'bidding_closed', updated_at = NOW()
       WHERE status = 'live' AND sale_mode = 'open_auction' AND closes_at <= NOW()`
    );
    // Mark stale open load requests past ready_until as cancelled
    const staleRes = await db.query(
      `UPDATE load_requests SET status = 'cancelled' WHERE status = 'open' AND ready_until < NOW() - INTERVAL '24 hours'`
    );
    await db
      .query(
        `INSERT INTO job_runs (id, job_name, status, summary, duration_ms)
         VALUES ($1,'cron_5min_housekeeping','success',$2,$3)`,
        [
          `job-${Date.now().toString(36)}`,
          `Closed ${closedRes.rowCount ?? 0} expired auctions; expired ${staleRes.rowCount ?? 0} stale loads`,
          Date.now() - t0,
        ]
      )
      .catch(() => {});
  },
};
