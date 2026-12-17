import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { db } from './lib/db';
import { applyTheme, getSavedTheme } from './lib/theme';
import {
  buildShopNotifications,
  getReadNotificationIds,
  saveReadNotificationIds,
  getClearedNotificationIds,
  saveClearedNotificationIds,
  hasAlreadyBrowserNotified,
  markBrowserNotified,
  showInstantBrowserNotification,
} from './utils/notifications';
import { setAppLanguage } from './lib/i18n';
import {
  isNotificationApiSupported,
  getNotificationPermission,
  getCurrentPushSubscription,
  subscribeToWebPush,
  unsubscribeFromWebPush,
  triggerTestNotification,
  triggerDailyAlertPushCheck,
} from './lib/pushService';
import {
  syncFromCloud,
  loadShopBundle,
  saveShopProfile,
  upsertProduct,
  restockProduct,
  deleteProduct,
  saveCustomer,
  deleteCustomer,
  createBillAtomic,
  cancelBillAtomic,
  addKhataEntry,
  deleteKhataEntry,
  saveSupplier,
  deleteSupplier,
  addSupplierEntry,
  deleteSupplierEntry,
  addExpense,
  deleteExpense,
} from './lib/dataService';
import {
  initSyncListeners,
  subscribeSync,
  processSyncQueue,
  retryFailedSyncItems,
} from './lib/syncEngine';

import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import BottomNav from './components/BottomNav';
import NotificationPanel from './components/NotificationPanel';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Billing from './pages/Billing';
import BakiKhata from './pages/BakiKhata';
import Inventory from './pages/Inventory';
import Mahajan from './pages/Mahajan';
import Reports from './pages/Reports';
import Settings from './pages/Settings';

function loadBillDrafts(shopId) {
  if (!shopId || typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`gramin_bill_drafts_${shopId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((d) => d && d.id && Array.isArray(d.cart) && d.cart.length > 0)
      : [];
  } catch {
    return [];
  }
}

export default function App() {
  const { t } = useTranslation();

  const [booting, setBooting] = useState(true);
  const [checkingShop, setCheckingShop] = useState(false);
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [theme, setTheme] = useState(() => getSavedTheme());
  const [inventoryFilter, setInventoryFilter] = useState('all');

  const handleSetTheme = (nextTheme) => {
    setTheme(applyTheme(nextTheme));
  };

  const handleToggleTheme = () => {
    handleSetTheme(theme === 'dark' ? 'light' : 'dark');
  };
  const [inventoryAddBarcode, setInventoryAddBarcode] = useState('');
  const [billingInitialMode, setBillingInitialMode] = useState(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState(() =>
    getReadNotificationIds()
  );
  const [clearedNotificationIds, setClearedNotificationIds] = useState(() =>
    getClearedNotificationIds()
  );
  const [pushSupported] = useState(() => isNotificationApiSupported());
  const [notificationPermission, setNotificationPermission] = useState(() =>
    getNotificationPermission()
  );
  const [alertsEnabled, setAlertsEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem('gramin_alerts_enabled');
      if (saved !== null) return saved === 'true';
      return getNotificationPermission() === 'granted';
    } catch {
      return false;
    }
  });
  const [blockedModalOpen, setBlockedModalOpen] = useState(false);
  const [blockedModalFeedback, setBlockedModalFeedback] = useState('');
  const [pushBusy, setPushBusy] = useState(false);
  const [pushFeedback, setPushFeedback] = useState('');
  const [popupToast, setPopupToast] = useState(null);
  const toastTimerRef = useRef(null);

  const alertsActive = alertsEnabled && notificationPermission === 'granted';

  const showPopupToast = (title, body) => {
    setPopupToast({ title, body });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setPopupToast(null), 4500);
  };

  const [syncState, setSyncState] = useState({
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    pendingCount: 0,
    failedCount: 0,
    syncing: false,
  });

  const [bundle, setBundle] = useState({
    shop: null,
    products: [],
    customers: [],
    bills: [],
    billItems: [],
    khataTransactions: [],
    suppliers: [],
    supplierTransactions: [],
    expenses: [],
  });

  const shopId = user?.id || null;
  const [billDrafts, setBillDrafts] = useState([]);
  const [activeDraftId, setActiveDraftId] = useState(null);

  useEffect(() => {
    setBillDrafts(loadBillDrafts(shopId));
    setActiveDraftId(null);
  }, [shopId]);

  useEffect(() => {
    if (!shopId || typeof window === 'undefined') return;
    try {
      if (billDrafts.length === 0) {
        localStorage.removeItem(`gramin_bill_drafts_${shopId}`);
      } else {
        localStorage.setItem(`gramin_bill_drafts_${shopId}`, JSON.stringify(billDrafts));
      }
    } catch {
      // ignore storage errors
    }
  }, [shopId, billDrafts]);

  const handleSaveBillDraft = useCallback((draft) => {
    if (!draft?.id) return;
    setBillDrafts((prev) => {
      const hasItems = Array.isArray(draft.cart) && draft.cart.length > 0;
      if (!hasItems) {
        return prev.filter((d) => d.id !== draft.id);
      }
      const nextDraft = {
        ...draft,
        createdAt: draft.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const exists = prev.some((d) => d.id === draft.id);
      return exists
        ? prev.map((d) => (d.id === draft.id ? nextDraft : d))
        : [nextDraft, ...prev];
    });
  }, []);

  const handleDeleteBillDraft = useCallback((draftId) => {
    setBillDrafts((prev) => prev.filter((d) => d.id !== draftId));
    setActiveDraftId((curr) => (curr === draftId ? null : curr));
  }, []);

  const contextRef = useRef({ shopId: null, onSynced: null });
  const pendingEntryPromptRef = useRef(false);

  const notifications = useMemo(
    () =>
      buildShopNotifications({
        products: bundle.products,
        customers: bundle.customers,
        syncState,
        t,
      }).filter((n) => !clearedNotificationIds.has(n.id)),
    [bundle.products, bundle.customers, syncState, t, clearedNotificationIds]
  );

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !readNotificationIds.has(n.id)).length,
    [notifications, readNotificationIds]
  );

  // Sync Web Push subscription status & trigger daily server alert check when logged in
  useEffect(() => {
    if (!user) return;
    getCurrentPushSubscription().then((sub) => {
      const perm = getNotificationPermission();
      setNotificationPermission(perm);
      if (sub && perm === 'granted') {
        try {
          if (localStorage.getItem('gramin_alerts_enabled') !== 'false') {
            setAlertsEnabled(true);
            triggerDailyAlertPushCheck(user.id);
          }
        } catch {
          setAlertsEnabled(true);
        }
      }
    });
  }, [user]);

  // Fire instant browser alert once per session when new unread critical/warning alerts appear
  useEffect(() => {
    if (!user || !alertsActive || notifications.length === 0) return;
    const freshCritical = notifications.filter(
      (n) =>
        (n.severity === 'critical' || n.severity === 'warning') &&
        !readNotificationIds.has(n.id) &&
        !hasAlreadyBrowserNotified(n.id)
    );
    if (freshCritical.length === 0) return;

    markBrowserNotified(freshCritical.map((n) => n.id));
    const first = freshCritical[0];
    const bodyText =
      freshCritical.length === 1
        ? `${first.title}: ${first.body}`
        : `${first.title}: ${first.body} (+${freshCritical.length - 1} more)`;
    showInstantBrowserNotification({
      title: bundle.shop?.shop_name || t('app.name'),
      body: bodyText,
      tag: 'gramin-instant-alerts',
    });
  }, [user, alertsActive, notifications, readNotificationIds, bundle.shop?.shop_name, t]);

  const handleMarkAllRead = () => {
    const next = new Set(readNotificationIds);
    notifications.forEach((n) => next.add(n.id));
    setReadNotificationIds(next);
    saveReadNotificationIds(next);
  };

  const handleClearAllNotifications = () => {
    const nextCleared = new Set(clearedNotificationIds);
    notifications.forEach((n) => nextCleared.add(n.id));
    setClearedNotificationIds(nextCleared);
    saveClearedNotificationIds(nextCleared);
  };

  const handleSelectNotification = (item) => {
    const next = new Set(readNotificationIds);
    next.add(item.id);
    setReadNotificationIds(next);
    saveReadNotificationIds(next);
    setNotificationsOpen(false);
    if (item.targetTab === 'sync') {
      handleSyncNow();
      return;
    }
    if (item.targetTab === 'retry_failed_sync') {
      retryFailedSyncItems(shopId).then(() => handleSyncNow());
      return;
    }
    handleNavigate(
      item.targetTab,
      item.targetFilter ? { filter: item.targetFilter } : {}
    );
  };

  const activateNotifications = useCallback(
    async (targetUserId, targetShopName, { openBlockedOnDeny = false } = {}) => {
      const appTitle = targetShopName || t('app.name');
      const welcomeMsg = t('notifications.pushEnabledSuccess');
      try {
        const res = await subscribeToWebPush(targetUserId, {
          welcomeTitle: appTitle,
          welcomeBody: welcomeMsg,
        });
        const finalPerm = res?.permission || getNotificationPermission();
        setNotificationPermission(finalPerm);

        if (finalPerm === 'granted') {
          setAlertsEnabled(true);
          try {
            localStorage.setItem('gramin_alerts_enabled', 'true');
          } catch {
            // ignore storage errors
          }
          setBlockedModalOpen(false);
          setBlockedModalFeedback('');
          setPushFeedback(welcomeMsg);
          showPopupToast(appTitle, welcomeMsg);
        } else {
          setAlertsEnabled(false);
          if (openBlockedOnDeny) {
            if (finalPerm === 'denied') {
              setBlockedModalFeedback('');
              setBlockedModalOpen(true);
              setPushFeedback(t('notifications.permissionBlocked'));
            } else {
              setPushFeedback(t('notifications.permissionDismissed'));
            }
          }
        }
        return finalPerm;
      } catch {
        const fallbackPerm = getNotificationPermission();
        setNotificationPermission(fallbackPerm);
        setAlertsEnabled(false);
        if (openBlockedOnDeny) {
          if (fallbackPerm === 'denied') {
            setBlockedModalFeedback('');
            setBlockedModalOpen(true);
            setPushFeedback(t('notifications.permissionBlocked'));
          } else {
            setPushFeedback(t('notifications.permissionDismissed'));
          }
        }
        return fallbackPerm;
      }
    },
    [t]
  );

  const handleTurnOnClick = async () => {
    setPushFeedback('');
    const currentPerm = getNotificationPermission();
    setNotificationPermission(currentPerm);

    if (currentPerm === 'denied') {
      setBlockedModalFeedback('');
      setBlockedModalOpen(true);
      return;
    }

    setPushBusy(true);
    try {
      await activateNotifications(shopId, bundle.shop?.shop_name, {
        openBlockedOnDeny: true,
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleRecheckBlocked = async () => {
    const latest = getNotificationPermission();
    setNotificationPermission(latest);
    if (latest === 'granted') {
      setBlockedModalOpen(false);
      setBlockedModalFeedback('');
      await handleTurnOnClick();
      return;
    }
    setBlockedModalFeedback(t('notifications.stillBlockedMsg'));
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    setPushFeedback('');
    try {
      setAlertsEnabled(false);
      try {
        localStorage.setItem('gramin_alerts_enabled', 'false');
      } catch {
        // ignore storage errors
      }
      await unsubscribeFromWebPush(shopId);
      setPushFeedback(t('notifications.pushDisabledSuccess'));
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    setPushFeedback('');
    const appTitle = bundle.shop?.shop_name || t('app.name');
    const msg = t('notifications.pushEnabledSuccess');
    try {
      await triggerTestNotification({
        title: appTitle,
        body: msg,
      });
      setPushFeedback(t('notifications.testSent'));
      showPopupToast(appTitle, msg);
    } finally {
      setPushBusy(false);
    }
  };

  const refreshLocal = useCallback(async (targetShopId) => {
    if (!targetShopId) return;
    const data = await loadShopBundle(targetShopId);
    setBundle(data);
    if (data?.shop?.language) {
      try {
        const localSaved = localStorage.getItem('gramin_lang');
        if (!localSaved) {
          setAppLanguage(data.shop.language);
        }
      } catch {
        setAppLanguage(data.shop.language);
      }
    }
  }, []);

  const refreshAll = useCallback(
    async (targetShopId) => {
      if (!targetShopId) return;
      await refreshLocal(targetShopId);
      if (isSupabaseConfigured) {
        try {
          await syncFromCloud(targetShopId);
          await refreshLocal(targetShopId);
        } catch (err) {
          console.warn('Cloud sync skipped/failed (offline fallback active):', err);
        }
      }
    },
    [refreshLocal]
  );

  // Sync status listener + online auto-sync
  useEffect(() => {
    contextRef.current = {
      shopId,
      onSynced: () => refreshAll(shopId),
    };
  }, [shopId, refreshAll]);

  useEffect(() => {
    const unsub = subscribeSync(setSyncState);
    initSyncListeners(() => contextRef.current);
    return unsub;
  }, []);

  // Auth & Bootstrapping (also purge any leftover demo data from IndexedDB)
  useEffect(() => {
    let mounted = true;

    async function initAuth() {
      try {
        // Clear any leftover demo storage if it existed from earlier sessions
        if (localStorage.getItem('gramin_demo_mode')) {
          localStorage.removeItem('gramin_demo_mode');
          const demoId = 'demo-shop-0001';
          await Promise.all([
            db.shops.delete(demoId),
            db.products.where('shop_id').equals(demoId).delete(),
            db.customers.where('shop_id').equals(demoId).delete(),
            db.bills.where('shop_id').equals(demoId).delete(),
            db.khata_transactions.where('shop_id').equals(demoId).delete(),
            db.suppliers.where('shop_id').equals(demoId).delete(),
            db.supplier_transactions.where('shop_id').equals(demoId).delete(),
            db.expenses.where('shop_id').equals(demoId).delete(),
          ]);
        }

        if (isSupabaseConfigured && supabase) {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (mounted && session?.user) {
            setUser(session.user);
            await refreshAll(session.user.id);
          }
        }
      } finally {
        if (mounted) setBooting(false);
      }
    }

    initAuth();

    let authSub = null;
    if (isSupabaseConfigured && supabase) {
      const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
        if (!mounted) return;
        const nextUser = session?.user || null;
        if (event === 'SIGNED_IN' && nextUser) {
          pendingEntryPromptRef.current = true;
        }
        if (nextUser) {
          const cachedShop = await db.shops.get(nextUser.id);
          if (!cachedShop) {
            setCheckingShop(true);
          }
          setUser(nextUser);
          try {
            await refreshAll(nextUser.id);
          } finally {
            if (mounted) setCheckingShop(false);
          }
        } else {
          setUser(null);
          setCheckingShop(false);
        }
      });
      authSub = data.subscription;
    }

    return () => {
      mounted = false;
      if (authSub) authSub.unsubscribe();
    };
  }, [refreshAll]);

  // Auto-trigger native notification Allow popup once right after Sign Up / Sign In entry
  useEffect(() => {
    if (booting || !user || !bundle.shop || !pendingEntryPromptRef.current) return;
    pendingEntryPromptRef.current = false;

    const sessionKey = `gramin_login_notif_prompted_${user.id}`;
    try {
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, '1');
    } catch {
      // ignore sessionStorage errors
    }

    if (!isNotificationApiSupported()) return;
    const perm = getNotificationPermission();
    setNotificationPermission(perm);
    if (perm !== 'default') return;

    activateNotifications(user.id, bundle.shop?.shop_name, {
      openBlockedOnDeny: false,
    });
  }, [booting, user, bundle.shop, activateNotifications]);

  const handleLogout = async () => {
    if (shopId) {
      try {
        sessionStorage.removeItem(`gramin_login_notif_prompted_${shopId}`);
      } catch {
        // ignore sessionStorage errors
      }
      await unsubscribeFromWebPush(shopId).catch(() => {});
    }
    pendingEntryPromptRef.current = false;
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setBundle({
      shop: null,
      products: [],
      customers: [],
      bills: [],
      billItems: [],
      khataTransactions: [],
      suppliers: [],
      supplierTransactions: [],
      expenses: [],
    });
    setBillDrafts([]);
    setActiveDraftId(null);
    setActiveTab('dashboard');
  };

  const handleNavigate = (tab, options = {}) => {
    // Collapses any active bill into its saved draft capsule when leaving Billing
    if (activeTab === 'billing' && tab !== 'billing') {
      setActiveDraftId(null);
    }
    if (tab === 'inventory') {
      if (options.filter) setInventoryFilter(options.filter);
      if (options.addBarcode) setInventoryAddBarcode(options.addBarcode);
    }
    if (tab === 'billing') {
      if (!options.keepActiveDraft) {
        setActiveDraftId(null);
      }
      setBillingInitialMode(options.openHistory ? 'history' : 'pos');
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSyncNow = async () => {
    if (!shopId) return;
    await processSyncQueue(shopId);
    await syncFromCloud(shopId);
    await refreshLocal(shopId);
  };

  if (booting || (user && checkingShop && !bundle.shop)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-emerald-800 text-white">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/30 border-t-amber-300" />
        <p className="mt-3 text-sm font-bold">{t('app.loading')}</p>
      </div>
    );
  }

  if (!user) {
    return <Auth mode="login" theme={theme} onToggleTheme={handleToggleTheme} />;
  }

  if (user && !bundle.shop) {
    return (
      <Auth
        mode="setup"
        user={user}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onCancelSetup={handleLogout}
        onShopSaved={async (profile) => {
          await saveShopProfile(user.id, profile);
          await refreshLocal(user.id);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-stone-100 dark:bg-transparent">
      <Sidebar
        shop={bundle.shop}
        activeTab={activeTab}
        syncState={syncState}
        billCartCount={billDrafts.length}
        onNavigate={(tab) => handleNavigate(tab)}
        onSyncNow={handleSyncNow}
        onLogout={handleLogout}
      />

      <div className="md:pl-64 pb-24 md:pb-10">
        <TopBar
          shop={bundle.shop}
          activeTab={activeTab}
          syncState={syncState}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onSyncNow={handleSyncNow}
          unreadNotifications={unreadNotifications}
          notificationsOpen={notificationsOpen}
          onToggleNotifications={() => {
            setPushFeedback('');
            setNotificationsOpen((prev) => !prev);
          }}
          onOpenSettings={() => handleNavigate('settings')}
          onQuickNewBill={() => handleNavigate('billing')}
        />

        <main className="mx-auto max-w-7xl px-3.5 py-4 sm:px-6 lg:px-8">
          {activeTab === 'dashboard' && (
            <Dashboard
              products={bundle.products}
              customers={bundle.customers}
              bills={bundle.bills}
              expenses={bundle.expenses}
              suppliers={bundle.suppliers}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'billing' && (
            <Billing
              shop={bundle.shop}
              products={bundle.products}
              customers={bundle.customers}
              bills={bundle.bills}
              billItems={bundle.billItems}
              billDrafts={billDrafts}
              activeDraftId={activeDraftId}
              onSelectDraftId={setActiveDraftId}
              onSaveBillDraft={handleSaveBillDraft}
              onDeleteBillDraft={handleDeleteBillDraft}
              initialMode={billingInitialMode}
              onClearInitialMode={() => setBillingInitialMode(null)}
              onCreateBill={async (payload) => {
                const res = await createBillAtomic({
                  ...payload,
                  shopId,
                });
                await refreshLocal(shopId);
                return res;
              }}
              onCancelBill={async (bill, items) => {
                await cancelBillAtomic(shopId, bill, items);
                await refreshLocal(shopId);
              }}
              onAddScannedProduct={(code) => handleNavigate('inventory', { addBarcode: code })}
              onQuickAddCustomer={async (custData) => {
                const created = await saveCustomer(shopId, custData);
                await refreshLocal(shopId);
                return created;
              }}
            />
          )}

          {activeTab === 'khata' && (
            <BakiKhata
              shop={bundle.shop}
              customers={bundle.customers}
              khataTransactions={bundle.khataTransactions}
              onSaveCustomer={async (custData) => {
                const created = await saveCustomer(shopId, custData);
                await refreshLocal(shopId);
                return created;
              }}
              onDeleteCustomer={async (custId) => {
                await deleteCustomer(shopId, custId);
                await refreshLocal(shopId);
              }}
              onAddKhataEntry={async (entry) => {
                await addKhataEntry({ ...entry, shopId });
                await refreshLocal(shopId);
              }}
              onDeleteKhataEntry={async (tx) => {
                await deleteKhataEntry(shopId, tx);
                await refreshLocal(shopId);
              }}
            />
          )}

          {activeTab === 'inventory' && (
            <Inventory
              shopId={shopId}
              products={bundle.products}
              initialFilter={inventoryFilter}
              initialAddBarcode={inventoryAddBarcode}
              onClearInitialFilter={() => setInventoryFilter('all')}
              onClearInitialAddBarcode={() => setInventoryAddBarcode('')}
              onSaveProduct={async (prodData) => {
                await upsertProduct(shopId, prodData);
                await refreshLocal(shopId);
              }}
              onRestockProduct={async (prod, qty, buyPrice, sellPrice) => {
                await restockProduct(shopId, prod, qty, buyPrice, sellPrice);
                await refreshLocal(shopId);
              }}
              onDeleteProduct={async (prodId) => {
                await deleteProduct(shopId, prodId);
                await refreshLocal(shopId);
              }}
            />
          )}

          {activeTab === 'mahajan' && (
            <Mahajan
              suppliers={bundle.suppliers}
              supplierTransactions={bundle.supplierTransactions}
              expenses={bundle.expenses}
              onSaveSupplier={async (suppData) => {
                const created = await saveSupplier(shopId, suppData);
                await refreshLocal(shopId);
                return created;
              }}
              onDeleteSupplier={async (suppId) => {
                await deleteSupplier(shopId, suppId);
                await refreshLocal(shopId);
              }}
              onAddSupplierEntry={async (entry) => {
                await addSupplierEntry({ ...entry, shopId });
                await refreshLocal(shopId);
              }}
              onDeleteSupplierEntry={async (tx) => {
                await deleteSupplierEntry(shopId, tx);
                await refreshLocal(shopId);
              }}
              onAddExpense={async (expData) => {
                await addExpense({ ...expData, shopId });
                await refreshLocal(shopId);
              }}
              onDeleteExpense={async (expId) => {
                await deleteExpense(shopId, expId);
                await refreshLocal(shopId);
              }}
            />
          )}

          {activeTab === 'reports' && (
            <Reports
              shop={bundle.shop}
              products={bundle.products}
              customers={bundle.customers}
              bills={bundle.bills}
              billItems={bundle.billItems}
              expenses={bundle.expenses}
            />
          )}

          {activeTab === 'settings' && (
            <Settings
              shopId={shopId}
              shop={bundle.shop}
              theme={theme}
              onSetTheme={handleSetTheme}
              onSaveShop={async (profile) => {
                await saveShopProfile(shopId, profile);
                await refreshLocal(shopId);
              }}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {popupToast && (
        <div
          role="status"
          onClick={() => setPopupToast(null)}
          className="fixed right-3 top-16 z-[60] flex max-w-xs cursor-pointer items-start gap-2.5 rounded-2xl border border-emerald-200 bg-white px-4 py-3 shadow-2xl sm:right-6 lg:right-8"
        >
          <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600 animate-pulse" />
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-stone-900">
              {popupToast.title}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-emerald-700">
              {popupToast.body}
            </p>
          </div>
        </div>
      )}

      <NotificationPanel
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={notifications}
        readIds={readNotificationIds}
        unreadCount={unreadNotifications}
        onMarkAllRead={handleMarkAllRead}
        onClearAll={handleClearAllNotifications}
        onSelectNotification={handleSelectNotification}
        pushSupported={pushSupported}
        alertsActive={alertsActive}
        pushBusy={pushBusy}
        pushFeedback={pushFeedback}
        blockedModalOpen={blockedModalOpen}
        blockedModalFeedback={blockedModalFeedback}
        onTurnOnClick={handleTurnOnClick}
        onRecheckBlocked={handleRecheckBlocked}
        onCloseBlockedModal={() => {
          setBlockedModalOpen(false);
          setBlockedModalFeedback('');
        }}
        onDisablePush={handleDisablePush}
        onTestPush={handleTestPush}
      />

      <BottomNav
        activeTab={activeTab}
        billCartCount={billDrafts.length}
        onNavigate={(tab) => handleNavigate(tab)}
      />
    </div>
  );
}
