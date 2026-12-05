import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { db } from './lib/db';
import { applyTheme, getSavedTheme } from './lib/theme';
import {
  buildShopNotifications,
  getReadNotificationIds,
  saveReadNotificationIds,
  hasAlreadyBrowserNotified,
  markBrowserNotified,
  showInstantBrowserNotification,
} from './utils/notifications';
import {
  isWebPushSupported,
  getNotificationPermission,
  getCurrentPushSubscription,
  subscribeToWebPush,
  unsubscribeFromWebPush,
  triggerTestNotification,
} from './lib/pushService';
import {
  syncFromCloud,
  loadShopBundle,
  saveShopProfile,
  upsertProduct,
  restockProduct,
  deleteProduct,
  saveCustomer,
  createBillAtomic,
  cancelBillAtomic,
  addKhataEntry,
  saveSupplier,
  addSupplierEntry,
  addExpense,
} from './lib/dataService';
import { initSyncListeners, subscribeSync, processSyncQueue } from './lib/syncEngine';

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

export default function App() {
  const { t } = useTranslation();

  const [booting, setBooting] = useState(true);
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
  const [pushSupported] = useState(() => isWebPushSupported());
  const [notificationPermission, setNotificationPermission] = useState(() =>
    getNotificationPermission()
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushFeedback, setPushFeedback] = useState('');

  const [syncState, setSyncState] = useState({
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    pendingCount: 0,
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
  const contextRef = useRef({ shopId: null, onSynced: null });

  const notifications = useMemo(
    () =>
      buildShopNotifications({
        products: bundle.products,
        customers: bundle.customers,
        syncState,
        t,
      }),
    [bundle.products, bundle.customers, syncState, t]
  );

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !readNotificationIds.has(n.id)).length,
    [notifications, readNotificationIds]
  );

  // Sync Web Push subscription status when logged in
  useEffect(() => {
    if (!user) return;
    getCurrentPushSubscription().then((sub) => {
      setPushSubscribed(Boolean(sub));
      setNotificationPermission(getNotificationPermission());
    });
  }, [user]);

  // Fire instant browser alert once per session when new unread critical/warning alerts appear
  useEffect(() => {
    if (!user || notificationPermission !== 'granted' || notifications.length === 0) return;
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
  }, [user, notificationPermission, notifications, readNotificationIds, bundle.shop?.shop_name, t]);

  const handleMarkAllRead = () => {
    const next = new Set(readNotificationIds);
    notifications.forEach((n) => next.add(n.id));
    setReadNotificationIds(next);
    saveReadNotificationIds(next);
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
    handleNavigate(
      item.targetTab,
      item.targetFilter ? { filter: item.targetFilter } : {}
    );
  };

  const handleEnablePush = async () => {
    setPushBusy(true);
    setPushFeedback('');
    try {
      const res = await subscribeToWebPush(shopId);
      setNotificationPermission(getNotificationPermission());
      setPushSubscribed(res.mode === 'web_push');
      setPushFeedback(t('notifications.pushEnabledSuccess'));
    } catch (err) {
      setNotificationPermission(getNotificationPermission());
      setPushFeedback(err?.message || t('notifications.permissionBlocked'));
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    setPushFeedback('');
    try {
      await unsubscribeFromWebPush(shopId);
      setPushSubscribed(false);
      setPushFeedback(t('notifications.pushDisabledSuccess'));
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    setPushFeedback('');
    try {
      await triggerTestNotification({
        title: bundle.shop?.shop_name || t('app.name'),
        body: t('notifications.pushEnabledSuccess'),
      });
      setPushFeedback(t('notifications.testSent'));
    } finally {
      setPushBusy(false);
    }
  };

  const refreshLocal = useCallback(async (targetShopId) => {
    if (!targetShopId) return;
    const data = await loadShopBundle(targetShopId);
    setBundle(data);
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
      const { data } = supabase.auth.onAuthStateChange(async (_event, session) => {
        if (!mounted) return;
        const nextUser = session?.user || null;
        setUser(nextUser);
        if (nextUser) {
          await refreshAll(nextUser.id);
        }
      });
      authSub = data.subscription;
    }

    return () => {
      mounted = false;
      if (authSub) authSub.unsubscribe();
    };
  }, [refreshAll]);

  const handleLogout = async () => {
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
    setActiveTab('dashboard');
  };

  const handleNavigate = (tab, options = {}) => {
    if (tab === 'inventory') {
      if (options.filter) setInventoryFilter(options.filter);
      if (options.addBarcode) setInventoryAddBarcode(options.addBarcode);
    }
    if (tab === 'billing') {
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

  if (booting) {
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
              onAddKhataEntry={async (entry) => {
                await addKhataEntry({ ...entry, shopId });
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
              onRestockProduct={async (prod, qty, buyPrice) => {
                await restockProduct(shopId, prod, qty, buyPrice);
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
              onAddSupplierEntry={async (entry) => {
                await addSupplierEntry({ ...entry, shopId });
                await refreshLocal(shopId);
              }}
              onAddExpense={async (expData) => {
                await addExpense({ ...expData, shopId });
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

      <NotificationPanel
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={notifications}
        readIds={readNotificationIds}
        unreadCount={unreadNotifications}
        onMarkAllRead={handleMarkAllRead}
        onSelectNotification={handleSelectNotification}
        pushSupported={pushSupported}
        permission={notificationPermission}
        pushSubscribed={pushSubscribed}
        pushBusy={pushBusy}
        pushFeedback={pushFeedback}
        onEnablePush={handleEnablePush}
        onDisablePush={handleDisablePush}
        onTestPush={handleTestPush}
      />

      <BottomNav activeTab={activeTab} onNavigate={(tab) => handleNavigate(tab)} />
    </div>
  );
}
