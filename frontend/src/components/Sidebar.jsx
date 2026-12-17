import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Home,
  ReceiptIndianRupee,
  BookOpenCheck,
  Package,
  Truck,
  BarChart3,
  Settings,
  Store,
  LogOut,
  Wifi,
  WifiOff,
  RefreshCw,
} from 'lucide-react';

export default function Sidebar({
  shop,
  activeTab,
  syncState,
  billCartCount = 0,
  onNavigate,
  onSyncNow,
  onLogout,
}) {
  const { t } = useTranslation();

  const navItems = [
    { id: 'dashboard', label: t('nav.home'), icon: Home },
    { id: 'billing', label: t('nav.billing'), icon: ReceiptIndianRupee },
    { id: 'khata', label: t('nav.baki'), icon: BookOpenCheck },
    { id: 'inventory', label: t('nav.stock'), icon: Package },
    { id: 'mahajan', label: t('dashboard.mahajanMenu'), icon: Truck },
    { id: 'reports', label: t('nav.reports'), icon: BarChart3 },
    { id: 'settings', label: t('nav.settings'), icon: Settings },
  ];

  return (
    <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 z-30 bg-emerald-900 text-white shadow-xl dark:border-r dark:border-white/10 dark:bg-emerald-950/75 dark:backdrop-blur-xl">
      {/* Brand (click to open Settings) */}
      <button
        type="button"
        onClick={() => onNavigate('settings')}
        title={t('nav.settings')}
        className="flex w-full items-center gap-3 border-b border-emerald-800 dark:border-white/10 px-5 py-5 text-left transition hover:bg-emerald-800/40 active:scale-[0.99]"
      >
        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-emerald-800 ring-1 ring-white/15">
          {shop?.image_url ? (
            <img
              src={shop.image_url}
              alt={shop.shop_name}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <Store className="h-6 w-6 text-amber-300" />
          )}
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-base font-extrabold leading-tight">
            {shop?.shop_name || t('app.name')}
          </h1>
          <p className="truncate text-xs text-emerald-200">
            {shop?.owner_name || t('app.tagline')}
          </p>
        </div>
      </button>

      {/* Navigation */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4" aria-label="Sidebar Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-bold transition ${
                isActive
                  ? 'bg-emerald-700 text-white shadow-sm ring-1 ring-emerald-500/40'
                  : 'text-emerald-100/80 hover:bg-emerald-800/70 hover:text-white'
              }`}
            >
              <Icon className={`h-5 w-5 shrink-0 ${isActive ? 'text-amber-300' : ''}`} />
              <span className="flex-1 truncate text-left">{item.label}</span>
              {item.id === 'billing' && billCartCount > 0 && (
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-amber-950">
                  {billCartCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer: Sync Status & Logout */}
      <div className="space-y-2.5 border-t border-emerald-800 dark:border-white/10 p-4">
        <button
          type="button"
          onClick={onSyncNow}
          disabled={!syncState.online || syncState.syncing}
          className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition ${
            !syncState.online
              ? 'bg-red-500/90 text-white'
              : syncState.pendingCount > 0
              ? 'bg-amber-400 text-amber-950'
              : 'bg-emerald-800 text-emerald-100 hover:bg-emerald-700'
          }`}
        >
          {syncState.syncing ? (
            <>
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>{t('app.syncing')}</span>
            </>
          ) : !syncState.online ? (
            <>
              <WifiOff className="h-3.5 w-3.5" />
              <span>{t('app.offline')}</span>
            </>
          ) : syncState.pendingCount > 0 ? (
            <>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t('app.pendingSync', { count: syncState.pendingCount })}</span>
            </>
          ) : (
            <>
              <Wifi className="h-3.5 w-3.5 text-emerald-300" />
              <span>{t('app.online')}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-950/50 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-red-600/80 hover:text-white transition"
        >
          <LogOut className="h-4 w-4" />
          <span>{t('auth.logout')}</span>
        </button>
      </div>
    </aside>
  );
}
