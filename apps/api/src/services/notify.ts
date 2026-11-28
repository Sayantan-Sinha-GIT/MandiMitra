import { generateRandomToken } from '../lib/crypto.js';
import type { EnvConfig } from '../lib/integrations.js';
import type { DbTx } from '../db/types.js';

let cachedAccessToken: { token: string; expiresAtMs: number } | null = null;

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function getFcmAccessToken(serviceAccountJson: string): Promise<string | null> {
  if (cachedAccessToken && Date.now() < cachedAccessToken.expiresAtMs - 60_000) {
    return cachedAccessToken.token;
  }

  let sa: { client_email?: string; private_key?: string; token_uri?: string };
  try {
    sa = JSON.parse(serviceAccountJson);
  } catch {
    return null;
  }
  if (!sa.client_email || !sa.private_key) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncodeBytes(new TextEncoder().encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claim = base64UrlEncodeBytes(
    new TextEncoder().encode(
      JSON.stringify({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
        iat: nowSec,
        exp: nowSec + 3600,
      })
    )
  );
  const signingInput = `${header}.${claim}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(signingInput));
  const jwt = `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(sig))}`;

  const res = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${encodeURIComponent(jwt)}`,
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) return null;
  cachedAccessToken = {
    token: json.access_token,
    expiresAtMs: Date.now() + (json.expires_in || 3600) * 1000,
  };
  return json.access_token;
}

export async function createNotification(
  db: DbTx,
  params: {
    userId: string;
    category: string;
    title: string;
    body: string;
    linkPath?: string;
    env?: EnvConfig;
  }
): Promise<void> {
  const id = `notif-${generateRandomToken(8)}`;
  await db.query(
    `INSERT INTO notifications (id, user_id, category, title, body, link_path) VALUES ($1,$2,$3,$4,$5,$6)`,
    [id, params.userId, params.category, params.title, params.body, params.linkPath ?? '/']
  );

  // Real FCM HTTP v1 dispatch with automatic dead-token cleanup
  if (params.env?.FCM_PROJECT_ID && params.env?.FCM_SERVICE_ACCOUNT_JSON) {
    try {
      const tokens = await db.query<{ id: string; token: string }>(
        `SELECT id, token FROM device_tokens WHERE user_id = $1`,
        [params.userId]
      );
      if (tokens.rows.length === 0) return;

      const accessToken = await getFcmAccessToken(params.env.FCM_SERVICE_ACCOUNT_JSON);
      if (!accessToken) return;

      const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(params.env.FCM_PROJECT_ID)}/messages:send`;
      for (const dev of tokens.rows) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${accessToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token: dev.token,
              notification: { title: params.title, body: params.body },
              data: { category: params.category, linkPath: params.linkPath ?? '/' },
            },
          }),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          if (errText.includes('UNREGISTERED') || errText.includes('NOT_FOUND')) {
            await db.query(`DELETE FROM device_tokens WHERE id = $1`, [dev.id]).catch(() => {});
          }
        }
      }
    } catch {
      // Never block core transaction on downstream push failure
    }
  }
}
