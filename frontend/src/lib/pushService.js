import { apiRequest, isApiConfigured } from './apiClient';
import { supabase, isSupabaseConfigured } from './supabase';
import { showInstantBrowserNotification } from '../utils/notifications';

export function isNotificationApiSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function isWebPushSupported() {
  return (
    isNotificationApiSupported() &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function getNotificationPermission() {
  if (!isNotificationApiSupported()) {
    return 'unsupported';
  }
  return Notification.permission;
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buffer) {
  if (!buffer) return '';
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function resolveVapidPublicKey() {
  const envKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY || '').trim();
  if (envKey) return envKey;

  if (isApiConfigured) {
    try {
      const res = await apiRequest('GET', '/api/notifications/vapid-public-key');
      if (res?.public_key) return String(res.public_key).trim();
    } catch {
      // ignore backend fallback error
    }
  }
  return '';
}

export async function getCurrentPushSubscription() {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((resolve) => setTimeout(() => resolve(null), 2000)),
    ]);
    if (!reg?.pushManager) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeToWebPush(
  shopId,
  { welcomeTitle = 'Gramin Dokan', welcomeBody = 'Alerts enabled!' } = {}
) {
  if (!isNotificationApiSupported()) {
    throw new Error('Browser notifications are not supported on this device.');
  }

  // Must invoke synchronously inside the user click gesture before any await
  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

  if (permission !== 'granted') {
    return {
      subscribed: false,
      permission,
      mode: permission,
      endpoint: null,
    };
  }

  // Immediately fire a visible native notification popup as soon as permission is granted
  await showInstantBrowserNotification({
    title: welcomeTitle,
    body: welcomeBody,
    tag: 'gramin-welcome',
  });

  if (!isWebPushSupported()) {
    return {
      subscribed: false,
      permission: 'granted',
      mode: 'browser_only',
      endpoint: null,
    };
  }

  try {
    const [vapidPublicKey, reg] = await Promise.all([
      resolveVapidPublicKey(),
      Promise.race([
        navigator.serviceWorker.ready,
        new Promise((resolve) => setTimeout(() => resolve(null), 3000)),
      ]),
    ]);

    if (reg?.pushManager && vapidPublicKey) {
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const endpoint = sub.endpoint;
      const p256dh = arrayBufferToBase64Url(sub.getKey('p256dh'));
      const auth = arrayBufferToBase64Url(sub.getKey('auth'));
      const payload = {
        endpoint,
        p256dh,
        auth,
        user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      };

      if (isApiConfigured) {
        try {
          await apiRequest('POST', '/api/notifications/subscribe', payload);
        } catch {
          // fall through to direct Supabase upsert
        }
      }

      if (isSupabaseConfigured && supabase && shopId) {
        try {
          const { error: upsertErr } = await supabase.from('push_subscriptions').upsert(
            {
              shop_id: shopId,
              endpoint,
              p256dh,
              auth,
              user_agent: payload.user_agent.slice(0, 240),
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'shop_id,endpoint' }
          );
          if (upsertErr) {
            await supabase.from('push_subscriptions').upsert(
              {
                shop_id: shopId,
                endpoint,
                p256dh,
                auth,
                user_agent: payload.user_agent.slice(0, 240),
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'endpoint' }
            );
          }
        } catch {
          // ignore if SQL migration not run yet
        }
      }

      return { subscribed: true, permission: 'granted', mode: 'web_push', endpoint };
    }
  } catch {
    // PushManager failed (e.g. emulator or unsupported push service), instant alerts still work
  }

  return {
    subscribed: false,
    permission: 'granted',
    mode: 'browser_only',
    endpoint: null,
  };
}

export async function unsubscribeFromWebPush(shopId) {
  const sub = await getCurrentPushSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  try {
    await sub.unsubscribe();
  } catch {
    // ignore unsubscribe failure
  }

  if (isApiConfigured) {
    try {
      await apiRequest('POST', '/api/notifications/unsubscribe', { endpoint });
    } catch {
      // ignore
    }
  }
  if (isSupabaseConfigured && supabase && shopId) {
    try {
      await supabase
        .from('push_subscriptions')
        .delete()
        .eq('endpoint', endpoint)
        .eq('shop_id', shopId);
    } catch {
      // ignore
    }
  }
}

export async function triggerTestNotification({ title, body }) {
  if (isApiConfigured) {
    try {
      const res = await apiRequest('POST', '/api/notifications/test', { title, body });
      if (res?.sent > 0) {
        return { via: 'web_push', sent: res.sent };
      }
    } catch {
      // fall through to instant local notification
    }
  }
  const shown = await showInstantBrowserNotification({ title, body, tag: 'gramin-test' });
  return { via: shown ? 'browser' : 'none', sent: shown ? 1 : 0 };
}

export async function triggerDailyAlertPushCheck(shopId) {
  if (!isApiConfigured || !shopId) return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  const todayKey = `gramin_push_checked_${shopId}_${new Date().toISOString().slice(0, 10)}`;
  try {
    if (localStorage.getItem(todayKey)) return null;
  } catch {
    // ignore storage errors
  }
  try {
    const res = await apiRequest('POST', '/api/notifications/check-alerts');
    try {
      localStorage.setItem(todayKey, '1');
    } catch {
      // ignore storage errors
    }
    return res;
  } catch {
    return null;
  }
}
