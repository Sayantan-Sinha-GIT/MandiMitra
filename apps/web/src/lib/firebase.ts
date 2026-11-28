import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { fetchAuthConfig } from './api';

let cachedApp: FirebaseApp | null = null;

async function ensureFirebaseApp(): Promise<{ app: FirebaseApp; vapidKey: string | null }> {
  const cfg = await fetchAuthConfig();
  if (!cfg.firebaseConfig?.apiKey || !cfg.firebaseConfig.projectId || !cfg.firebaseConfig.appId) {
    throw new Error('Firebase Web configuration is not available on this server.');
  }
  const app = getApps().length > 0 ? getApp() : initializeApp(cfg.firebaseConfig);
  cachedApp = app;
  return { app: cachedApp, vapidKey: cfg.firebaseConfig.vapidKey };
}

export async function signInWithGooglePopup(): Promise<{ idToken: string; email: string | null; displayName: string | null }> {
  const { app } = await ensureFirebaseApp();
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  const idToken = await cred.user.getIdToken();
  return {
    idToken,
    email: cred.user.email,
    displayName: cred.user.displayName,
  };
}

export async function requestBrowserPushToken(): Promise<string> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    throw new Error('Browser push notifications are not supported in this browser.');
  }
  const supported = await isSupported().catch(() => false);
  if (!supported) {
    throw new Error('Firebase Web Messaging is unsupported in this browser context.');
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    throw new Error('Notification permission was denied by the browser.');
  }

  const { app, vapidKey } = await ensureFirebaseApp();
  if (!vapidKey) {
    throw new Error('Web Push VAPID key is not configured.');
  }

  const registration =
    'serviceWorker' in navigator
      ? await navigator.serviceWorker.register('/firebase-messaging-sw.js')
      : undefined;

  const messaging = getMessaging(app);
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });
  if (!token) {
    throw new Error('Unable to obtain a Firebase Cloud Messaging browser token.');
  }
  return token;
}
