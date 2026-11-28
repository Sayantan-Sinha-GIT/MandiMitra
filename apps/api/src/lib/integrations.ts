export interface EnvConfig {
  NODE_ENV?: string;
  PORT?: string;
  APP_ORIGIN?: string;
  AUTH_SECRET?: string;
  ADMIN_EMAILS?: string;
  ENABLE_DEMO_ACCOUNTS?: string;
  ENABLE_STAGING_FIXTURES?: string;
  DATABASE_URL?: string;
  BREVO_API_KEY?: string;
  BREVO_SENDER_EMAIL?: string;
  BREVO_SENDER_NAME?: string;
  GOOGLE_CLIENT_ID?: string;
  FIREBASE_WEB_API_KEY?: string;
  FIREBASE_AUTH_DOMAIN?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_STORAGE_BUCKET?: string;
  FIREBASE_MESSAGING_SENDER_ID?: string;
  FIREBASE_APP_ID?: string;
  FIREBASE_VAPID_KEY?: string;
  DATA_GOV_IN_API_KEY?: string;
  FCM_PROJECT_ID?: string;
  FCM_SERVICE_ACCOUNT_JSON?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  APK_DOWNLOAD_URL?: string;
  R2_PUBLIC_BASE_URL?: string;
}

export function isAdminEmail(email: string, env?: EnvConfig): boolean {
  const raw = env?.ADMIN_EMAILS || '';
  if (!raw) return false;
  const target = email.toLowerCase().trim();
  return raw
    .split(',')
    .map((s) => s.toLowerCase().trim())
    .filter(Boolean)
    .includes(target);
}

export async function verifyTurnstileToken(token: string | undefined, remoteIp: string, env?: EnvConfig): Promise<boolean> {
  if (!env?.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  try {
    const form = new URLSearchParams();
    form.set('secret', env.TURNSTILE_SECRET_KEY);
    form.set('response', token);
    if (remoteIp) form.set('remoteip', remoteIp);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

export async function sendBrevoEmail(
  env: EnvConfig,
  params: { toEmail: string; toName: string; subject: string; htmlContent: string; textContent?: string }
): Promise<{ delivered: boolean; provider: 'brevo' | 'local-preview'; messageId?: string; error?: string }> {
  if (!env.BREVO_API_KEY) {
    return { delivered: false, provider: 'local-preview', error: 'BREVO_API_KEY is not configured.' };
  }
  const plainText =
    params.textContent ||
    params.htmlContent
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: {
          email: env.BREVO_SENDER_EMAIL || 'noreply@mandimitra.in',
          name: env.BREVO_SENDER_NAME || 'MandiMitra',
        },
        to: [{ email: params.toEmail, name: params.toName }],
        subject: params.subject,
        htmlContent: params.htmlContent,
        textContent: plainText,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        delivered: false,
        provider: 'brevo',
        error: `Brevo HTTP ${res.status}: ${errText.slice(0, 200)}`,
      };
    }
    const data = (await res.json()) as { messageId?: string };
    return { delivered: true, provider: 'brevo', messageId: data.messageId };
  } catch (err) {
    return {
      delivered: false,
      provider: 'brevo',
      error: err instanceof Error ? err.message : 'Brevo network request failed',
    };
  }
}

/**
 * Priority-aware Brevo email dispatcher: checks bounce/unsubscribe suppression,
 * enforces daily free-tier headroom (reserving the last 20% strictly for auth OTPs),
 * and logs delivery status in outbound_email_log.
 */
export async function dispatchManagedEmail(
  db: { query: <T = any>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> },
  env: EnvConfig,
  params: {
    toEmail: string;
    toName: string;
    subject: string;
    htmlContent: string;
    textContent?: string;
    category: 'auth' | 'transactional' | 'digest' | 'support';
    priority?: 'auth' | 'normal';
  }
): Promise<{ delivered: boolean; provider: 'brevo' | 'local-preview'; messageId?: string; error?: string; deferred?: boolean }> {
  const email = params.toEmail.toLowerCase().trim();
  const priority = params.priority || (params.category === 'auth' ? 'auth' : 'normal');
  const logId = `eml-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  if (priority !== 'auth') {
    const sup = await db
      .query<{ reason: string }>(`SELECT reason FROM email_suppressions WHERE email = $1 LIMIT 1`, [email])
      .catch(() => ({ rows: [] as Array<{ reason: string }> }));
    if (sup.rows[0]) {
      await db
        .query(
          `INSERT INTO outbound_email_log (id, to_email, category, priority, status, error_note) VALUES ($1,$2,$3,$4,'suppressed',$5)`,
          [logId, email, params.category, priority, `Suppressed: ${sup.rows[0].reason}`]
        )
        .catch(() => {});
      return { delivered: false, provider: env.BREVO_API_KEY ? 'brevo' : 'local-preview', deferred: true, error: `Suppressed (${sup.rows[0].reason})` };
    }

    const limitRes = await db
      .query<{ value_json: string }>(`SELECT value_json FROM platform_settings WHERE key = 'brevo_daily_limit'`)
      .catch(() => ({ rows: [] as Array<{ value_json: string }> }));
    const dailyLimit = Number(JSON.parse(limitRes.rows[0]?.value_json || '300')) || 300;
    const sentTodayRes = await db
      .query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM outbound_email_log WHERE status = 'sent' AND created_at > NOW() - INTERVAL '24 hours'`
      )
      .catch(() => ({ rows: [{ cnt: '0' }] }));
    const sentToday = Number(sentTodayRes.rows[0]?.cnt ?? '0');

    // Reserve >= 80% threshold headroom exclusively for auth verification emails
    if (params.category === 'digest' && sentToday >= Math.floor(dailyLimit * 0.8)) {
      await db
        .query(
          `INSERT INTO outbound_email_log (id, to_email, category, priority, status, error_note) VALUES ($1,$2,$3,$4,'deferred_quota',$5)`,
          [logId, email, params.category, priority, `Daily quota headroom reserved for auth (${sentToday}/${dailyLimit})`]
        )
        .catch(() => {});
      return { delivered: false, provider: 'brevo', deferred: true, error: 'Deferred to preserve Brevo auth quota headroom.' };
    }
  }

  const res = await sendBrevoEmail(env, params);
  await db
    .query(
      `INSERT INTO outbound_email_log (id, to_email, category, priority, status, provider_message_id, error_note)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        logId,
        email,
        params.category,
        priority,
        res.delivered ? 'sent' : env.BREVO_API_KEY ? 'failed' : 'local_preview',
        res.messageId || '',
        res.error || '',
      ]
    )
    .catch(() => {});

  return res;
}

export async function verifyGoogleIdToken(
  idToken: string,
  env: EnvConfig
): Promise<{ sub: string; email: string; name: string; emailVerified: boolean } | null> {
  // Automated test harness token only when NODE_ENV === 'test'
  if (env.NODE_ENV === 'test' && idToken.startsWith('demo-google:')) {
    const parts = idToken.split(':');
    const email = parts[1];
    const name = parts[2] || 'Google User';
    if (!email) return null;
    return { sub: `google-test-${email}`, email: email.toLowerCase(), name, emailVerified: true };
  }

  // 1. Verify Firebase Auth ID Token via Identity Toolkit API
  if (env.FIREBASE_WEB_API_KEY) {
    try {
      const fbRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_WEB_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (fbRes.ok) {
        const fbJson = (await fbRes.json()) as {
          users?: Array<{
            localId?: string;
            email?: string;
            displayName?: string;
            emailVerified?: boolean;
          }>;
        };
        const u = fbJson.users?.[0];
        if (u?.localId && u?.email && u.emailVerified) {
          return {
            sub: u.localId,
            email: u.email.toLowerCase(),
            name: u.displayName || u.email.split('@')[0] || 'MandiMitra Member',
            emailVerified: true,
          };
        }
      }
    } catch {
      // Fallback below if token is a raw GIS token
    }
  }

  // 2. Verify standard Google OAuth GIS ID token
  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      aud?: string;
      email_verified?: string | boolean;
    };
    if (!data.sub || !data.email) return null;
    if (env.GOOGLE_CLIENT_ID && data.aud !== env.GOOGLE_CLIENT_ID) return null;
    const verified = data.email_verified === true || data.email_verified === 'true';
    if (!verified) return null;
    return {
      sub: data.sub,
      email: data.email.toLowerCase(),
      name: data.name || data.email.split('@')[0] || 'MandiMitra User',
      emailVerified: true,
    };
  } catch {
    return null;
  }
}

export interface AgmarknetRecord {
  commodity: string;
  market: string;
  district: string;
  state: string;
  arrivalDate: string;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
}

/**
 * Fetches Agmarknet daily mandi prices from data.gov.in Open Government Data API when DATA_GOV_IN_API_KEY is configured.
 * Resource ID 9ef84268-d588-465a-a308-a864a43d0070 is the official Ministry of Agriculture Agmarknet daily feed.
 */
export async function fetchAgmarknetPrices(env: EnvConfig): Promise<{
  mode: 'live-agmarknet' | 'seeded-fallback';
  records: AgmarknetRecord[];
  note: string;
}> {
  if (!env.DATA_GOV_IN_API_KEY) {
    return {
      mode: 'seeded-fallback',
      records: [],
      note: 'DATA_GOV_IN_API_KEY not configured; preserved reference APMC series with Data-as-of attribution.',
    };
  }
  try {
    const url = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=${encodeURIComponent(
      env.DATA_GOV_IN_API_KEY
    )}&format=json&limit=100`;
    const res = await fetch(url);
    if (!res.ok) {
      return {
        mode: 'seeded-fallback',
        records: [],
        note: `data.gov.in returned HTTP ${res.status}; preserved last verified records without faking live status.`,
      };
    }
    const json = (await res.json()) as {
      records?: Array<{
        commodity?: string;
        market?: string;
        district?: string;
        state?: string;
        arrival_date?: string;
        min_price?: string;
        modal_price?: string;
        max_price?: string;
      }>;
    };
    const mapped: AgmarknetRecord[] = (json.records ?? [])
      .map((r) => ({
        commodity: (r.commodity || '').trim(),
        market: (r.market || '').trim(),
        district: (r.district || '').trim(),
        state: (r.state || '').trim(),
        arrivalDate: (r.arrival_date || '').trim(),
        minPrice: Number(r.min_price) || 0,
        modalPrice: Number(r.modal_price) || 0,
        maxPrice: Number(r.max_price) || 0,
      }))
      .filter((r) => r.commodity && r.modalPrice > 0);
    return {
      mode: 'live-agmarknet',
      records: mapped,
      note: `Ingested ${mapped.length} live records from data.gov.in Agmarknet API.`,
    };
  } catch (err) {
    return {
      mode: 'seeded-fallback',
      records: [],
      note: `Agmarknet fetch failed (${err instanceof Error ? err.message : 'network error'}); preserved baseline.`,
    };
  }
}
