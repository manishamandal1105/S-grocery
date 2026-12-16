import { daysUntil, daysSince, formatINR, formatQty } from './formatters';

const READ_STORAGE_KEY = 'gramin_read_notification_ids';
const CLEARED_STORAGE_KEY = 'gramin_cleared_notification_ids';
const NOTIFIED_SESSION_KEY = 'gramin_browser_notified_ids';

const SEVERITY_ORDER = {
  critical: 0,
  warning: 1,
  info: 2,
};

/**
 * Generates structured in-app & browser alert notifications from live shop data.
 */
export function buildShopNotifications({
  products = [],
  customers = [],
  syncState = {},
  t,
}) {
  const items = [];

  for (const p of products) {
    const qty = Number(p.stock_qty || 0);
    const minAlert = Number(p.min_stock_alert ?? 5);

    if (qty <= 0) {
      items.push({
        id: `out_stock:${p.id}`,
        severity: 'critical',
        type: 'low_stock',
        title: p.name,
        body: t('notifications.outOfStockBody'),
        targetTab: 'inventory',
        targetFilter: 'low',
      });
    } else if (qty <= minAlert) {
      items.push({
        id: `low_stock:${p.id}:${qty}`,
        severity: 'warning',
        type: 'low_stock',
        title: p.name,
        body: t('notifications.lowStockBody', {
          qty: formatQty(qty, p.unit),
        }),
        targetTab: 'inventory',
        targetFilter: 'low',
      });
    }

    if (p.expiry_date) {
      const days = daysUntil(p.expiry_date);
      if (days !== null && days < 0) {
        items.push({
          id: `expired:${p.id}:${p.expiry_date}`,
          severity: 'critical',
          type: 'expiry',
          title: p.name,
          body: t('notifications.expiredBody'),
          targetTab: 'inventory',
          targetFilter: 'expiry',
        });
      } else if (days !== null && days <= 15) {
        items.push({
          id: `expiring:${p.id}:${p.expiry_date}`,
          severity: 'warning',
          type: 'expiry',
          title: p.name,
          body: t('notifications.expiringBody', { days }),
          targetTab: 'inventory',
          targetFilter: 'expiry',
        });
      }
    }
  }

  for (const c of customers) {
    const baki = Number(c.current_baki || 0);
    if (baki > 0 && c.last_baki_date) {
      const days = daysSince(c.last_baki_date);
      if (days >= 15) {
        items.push({
          id: `overdue_baki:${c.id}:${Math.floor(days / 7)}`,
          severity: 'warning',
          type: 'baki',
          title: c.name,
          body: t('notifications.overdueBakiBody', {
            amount: formatINR(baki),
            days,
          }),
          targetTab: 'khata',
          targetFilter: null,
        });
      }
    }
  }

  if (Number(syncState?.pendingCount || 0) > 0) {
    items.push({
      id: `pending_sync:${syncState.pendingCount}`,
      severity: 'info',
      type: 'sync',
      title: t('notifications.pendingSyncTitle'),
      body: t('notifications.pendingSyncBody', {
        count: syncState.pendingCount,
      }),
      targetTab: 'sync',
      targetFilter: null,
    });
  }

  if (Number(syncState?.failedCount || 0) > 0) {
    items.push({
      id: `failed_sync:${syncState.failedCount}`,
      severity: 'critical',
      type: 'sync',
      title: t('notifications.failedSyncTitle'),
      body: t('notifications.failedSyncBody', {
        count: syncState.failedCount,
      }),
      targetTab: 'retry_failed_sync',
      targetFilter: null,
    });
  }

  items.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  return items;
}

export function getReadNotificationIds() {
  try {
    const raw = localStorage.getItem(READ_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function saveReadNotificationIds(idSet) {
  try {
    const list = Array.from(idSet).slice(-200);
    localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function getClearedNotificationIds() {
  try {
    const raw = localStorage.getItem(CLEARED_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function saveClearedNotificationIds(idSet) {
  try {
    const list = Array.from(idSet).slice(-300);
    localStorage.setItem(CLEARED_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function hasAlreadyBrowserNotified(id) {
  try {
    const raw = sessionStorage.getItem(NOTIFIED_SESSION_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) && parsed.includes(id);
  } catch {
    return false;
  }
}

export function markBrowserNotified(ids) {
  try {
    const raw = sessionStorage.getItem(NOTIFIED_SESSION_KEY);
    const prev = raw ? JSON.parse(raw) : [];
    const next = Array.from(new Set([...(Array.isArray(prev) ? prev : []), ...ids])).slice(-100);
    sessionStorage.setItem(NOTIFIED_SESSION_KEY, JSON.stringify(next));
  } catch {
    // ignore session storage errors
  }
}

/**
 * Displays an instant native OS/Browser notification via Service Worker (preferred)
 * or Notification constructor fallback when permission is granted.
 */
export async function showInstantBrowserNotification({
  title,
  body,
  tag = 'gramin-instant',
}) {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options = {
    body,
    icon: '/icon-192.svg',
    badge: '/icon-192.svg',
    tag,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
    // eslint-disable-next-line no-new
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}
