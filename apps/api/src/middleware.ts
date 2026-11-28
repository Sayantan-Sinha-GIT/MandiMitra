import type { Context, Next } from 'hono';
import { verifyAccessToken, type JwtPayload } from './lib/crypto.js';
import type { DbClient } from './db/types.js';
import type { EnvConfig } from './lib/integrations.js';
import type { RealtimePublisher } from './realtime/hub.js';

export interface AppBindings {
  Variables: {
    db: DbClient;
    env: EnvConfig;
    realtime: RealtimePublisher;
    user: JwtPayload | null;
    r2Bucket?: {
      put(key: string, value: ArrayBuffer | Uint8Array, opts?: { httpMetadata?: { contentType: string } }): Promise<unknown>;
      get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null>;
    };
  };
}

export function getAuthSecret(env: EnvConfig): string {
  return env.AUTH_SECRET || 'mandimitra-local-dev-secret-change-in-production-2026';
}

export async function attachAuthMiddleware(c: Context<AppBindings>, next: Next): Promise<void> {
  const authHeader = c.req.header('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (token) {
    const payload = await verifyAccessToken(token, getAuthSecret(c.get('env')));
    if (payload) {
      // Ensure session is not revoked
      const sess = await c.get('db').query<{ id: string }>(
        `SELECT id FROM sessions WHERE id = $1 AND revoked_at IS NULL AND expires_at > NOW()`,
        [payload.sid]
      );
      if (sess.rowCount > 0) {
        c.set('user', payload);
        await next();
        return;
      }
    }
  }
  c.set('user', null);
  await next();
}

export function requireAuth(roles?: Array<'farmer' | 'buyer' | 'transporter' | 'admin'>) {
  return async (c: Context<AppBindings>, next: Next) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'Authentication required' }, 401);
    }
    if (roles && !roles.includes(user.role)) {
      return c.json({ error: `Forbidden: requires role ${roles.join(' or ')}` }, 403);
    }
    await next();
  };
}
