export interface ApiUser {
  id: string;
  email: string;
  phone?: string;
  full_name: string;
  role: 'farmer' | 'buyer' | 'transporter' | 'admin';
  adminCapable?: boolean;
  verification_tier: 'basic' | 'verified';
  verification_status: string;
  verification_notes?: string;
  village_or_hub?: string;
  district: string;
  state: string;
  business_type?: string;
  crops_grown?: string;
  vehicle_types?: string;
  capacity_quintals?: number;
  is_fpo?: boolean;
  fpo_name?: string;
  rating_avg?: number;
  completed_deals_count?: number;
  on_time_delivery_pct?: number;
  dispute_count?: number;
}

export interface AuthConfigResponse {
  googleClientId: string | null;
  turnstileSiteKey?: string | null;
  apkDownloadUrl?: string | null;
  firebaseConfig: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
    vapidKey: string | null;
  } | null;
  providers: {
    neonPostgres: boolean;
    brevoEmail: boolean;
    googleSignIn: boolean;
    fcmPush: boolean;
    agmarknetLive: boolean;
    razorpayEnabled?: boolean;
    turnstileEnabled?: boolean;
    r2Storage?: boolean;
    stagingFixturesEnabled?: boolean;
    demoModeEnabled: boolean;
  };
}

let cachedAuthConfigPromise: Promise<AuthConfigResponse> | null = null;

export async function fetchAuthConfig(): Promise<AuthConfigResponse> {
  if (!cachedAuthConfigPromise) {
    cachedAuthConfigPromise = apiFetch<AuthConfigResponse>('/api/v1/auth/config').catch((err) => {
      cachedAuthConfigPromise = null;
      throw err;
    });
  }
  return cachedAuthConfigPromise;
}

const STORAGE_KEY = 'mandimitra_auth_v1';

export interface StoredAuth {
  accessToken: string;
  refreshToken: string;
  user: ApiUser;
}

export function loadStoredAuth(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredAuth;
  } catch {
    return null;
  }
}

export function saveStoredAuth(auth: StoredAuth | null): void {
  if (!auth) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(auth));
}

export async function apiFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const auth = loadStoredAuth();
  const headers = new Headers(init.headers);
  if (auth?.accessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${auth.accessToken}`);
  }
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res = await fetch(path, { ...init, headers });

  if (res.status === 401 && auth?.refreshToken && !path.includes('/auth/refresh')) {
    const refRes = await fetch('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: auth.refreshToken }),
    });
    if (refRes.ok) {
      const refJson = (await refRes.json()) as { accessToken: string; refreshToken: string };
      saveStoredAuth({ ...auth, accessToken: refJson.accessToken, refreshToken: refJson.refreshToken });
      headers.set('Authorization', `Bearer ${refJson.accessToken}`);
      res = await fetch(path, { ...init, headers });
    } else {
      saveStoredAuth(null);
    }
  }

  const ct = res.headers.get('content-type') || '';
  if (!res.ok) {
    const errPayload = ct.includes('application/json') ? await res.json().catch(() => ({})) : { error: await res.text() };
    throw new Error((errPayload as { error?: string }).error || `Request failed (${res.status})`);
  }

  if (ct.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export function formatInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '--';
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}
