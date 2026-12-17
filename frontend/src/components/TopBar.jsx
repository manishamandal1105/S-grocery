import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  Bell,
  Settings,
  Store,
  PlusCircle,
  Languages,
  Sun,
  Moon,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, setAppLanguage } from '../lib/i18n';

export default function TopBar({
  shop,
  activeTab,
  syncState,
  theme = 'light',
  onToggleTheme,
  onSyncNow,
  unreadNotifications = 0,
  notificationsOpen = false,
  onToggleNotifications,
  onOpenSettings,
  onQuickNewBill,
}) {
  const { t, i18n } = useTranslation();
  const currentLang = i18n.language || 'en';

  const cycleLanguage = () => {
    const idx = SUPPORTED_LANGUAGES.findIndex((l) => l.code === currentLang);
    const next = SUPPORTED_LANGUAGES[(idx + 1) % SUPPORTED_LANGUAGES.length];
    setAppLanguage(next.code);
  };

  const activeLangObj =
    SUPPORTED_LANGUAGES.find((l) => l.code === currentLang) || SUPPORTED_LANGUAGES[0];

  const pageTitles = {
    dashboard: t('nav.home'),
    billing: t('billing.title'),
    khata: t('khata.title'),
    inventory: t('inventory.title'),
    mahajan: t('dashboard.mahajanMenu'),
    reports: t('reports.title'),
    settings: t('nav.settings'),
  };

  return (
    <header className="sticky top-0 z-20 border-b border-emerald-900/10 bg-emerald-800 md:bg-white dark:border-white/10 dark:bg-emerald-950/75 dark:md:bg-stone-950/65 text-white md:text-stone-900 dark:md:text-stone-100 backdrop-blur-xl shadow-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-3.5 py-2.5 sm:px-6 lg:px-8">
        {/* Mobile Brand (tap to open Settings) */}
        <button
          type="button"
          onClick={onOpenSettings}
          title={t('nav.settings')}
          aria-label={t('nav.settings')}
          className="flex min-w-0 items-center gap-2 text-left transition active:scale-[0.98] md:hidden"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-emerald-700/80 ring-1 ring-white/20">
            {shop?.image_url ? (
              <img
                src={shop.image_url}
                alt={shop.shop_name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <Store className="h-5 w-5 text-amber-300" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold leading-tight">
              {shop?.shop_name || t('app.name')}
            </h1>
            <p className="truncate text-[11px] text-emerald-100/90">
              {shop?.owner_name || t('app.tagline')}
            </p>
          </div>
        </button>

        {/* Desktop Page Title + Clickable Shop Avatar */}
        <div className="hidden md:flex items-center gap-3">
          {shop?.image_url && (
            <button
              type="button"
              onClick={onOpenSettings}
              title={t('nav.settings')}
              aria-label={t('nav.settings')}
              className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-emerald-50 ring-1 ring-stone-200 transition hover:ring-emerald-400 active:scale-95 dark:ring-white/15"
            >
              <img
                src={shop.image_url}
                alt={shop.shop_name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </button>
          )}
          <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-100">
            {pageTitles[activeTab] || t('app.name')}
          </h2>
          {shop?.upi_id && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              UPI: {shop.upi_id}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Desktop Quick New Bill */}
          {activeTab !== 'billing' && (
            <button
              type="button"
              onClick={onQuickNewBill}
              className="hidden md:flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 active:scale-95"
            >
              <PlusCircle className="h-4 w-4" />
              <span>{t('dashboard.newBill')}</span>
            </button>
          )}

          {/* Online / Offline / Pending Sync Pill */}
          <button
            type="button"
            onClick={onSyncNow}
            disabled={!syncState.online || syncState.syncing}
            title={t('app.syncNow')}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition active:scale-95 ${
              !syncState.online
                ? 'bg-red-500 text-white'
                : syncState.pendingCount > 0
                ? 'bg-amber-400 text-amber-950'
                : 'bg-emerald-700/90 text-emerald-50 md:bg-emerald-50 md:text-emerald-800 md:ring-1 md:ring-emerald-200 dark:bg-white/10 dark:text-emerald-200 dark:md:bg-emerald-500/15 dark:md:text-emerald-300 dark:md:ring-emerald-400/25'
            }`}
          >
            {syncState.syncing ? (
              <>
                <RefreshCw className="h-3 w-3 animate-spin" />
                <span>{t('app.syncing')}</span>
              </>
            ) : !syncState.online ? (
              <>
                <WifiOff className="h-3 w-3" />
                <span>{t('app.offline')}</span>
              </>
            ) : syncState.pendingCount > 0 ? (
              <>
                <RefreshCw className="h-3 w-3" />
                <span>{t('app.pendingSync', { count: syncState.pendingCount })}</span>
              </>
            ) : (
              <>
                <Wifi className="h-3 w-3" />
                <span>{t('app.online')}</span>
              </>
            )}
          </button>

          {/* Dark / Light Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? t('app.lightMode') : t('app.darkMode')}
            aria-label={t('app.themeLabel')}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700/80 text-white ring-1 ring-white/20 active:scale-95 md:bg-stone-100 md:text-stone-800 md:ring-stone-200 dark:bg-white/10 dark:ring-white/15 dark:md:bg-white/10 dark:md:text-amber-300 dark:md:ring-white/15"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-300" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {/* 3-Language Switcher (English / বাংলা / Banglish) */}
          <button
            type="button"
            onClick={cycleLanguage}
            title={t('app.languageLabel')}
            className="flex h-8 items-center gap-1 rounded-lg bg-emerald-700/80 px-2 text-[11px] font-bold text-white ring-1 ring-white/20 active:scale-95 md:bg-stone-100 md:text-stone-800 md:ring-stone-200 dark:bg-white/10 dark:ring-white/15 dark:md:bg-white/10 dark:md:text-stone-100 dark:md:ring-white/15"
          >
            <Languages className="h-3.5 w-3.5 shrink-0" />
            <span>{activeLangObj.shortLabel}</span>
          </button>

          {/* In-App Notification Bell (Mobile & Desktop) */}
          <button
            type="button"
            onClick={onToggleNotifications}
            aria-label={t('notifications.title')}
            title={t('notifications.title')}
            className={`relative flex h-8 w-8 items-center justify-center rounded-lg ring-1 active:scale-95 ${
              notificationsOpen
                ? 'bg-amber-400 text-amber-950 ring-amber-300'
                : 'bg-emerald-700/80 text-white ring-white/20 md:bg-stone-100 md:text-stone-800 md:ring-stone-200 dark:bg-white/10 dark:ring-white/15 dark:md:bg-white/10 dark:md:text-stone-100 dark:md:ring-white/15'
            }`}
          >
            <Bell className="h-4 w-4" />
            {unreadNotifications > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold text-white ring-2 ring-emerald-800 md:ring-white dark:ring-stone-950">
                {unreadNotifications > 9 ? '9+' : unreadNotifications}
              </span>
            )}
          </button>

          {/* Mobile Shop Settings Shortcut */}
          <button
            type="button"
            onClick={onOpenSettings}
            className={`flex h-8 w-8 items-center justify-center rounded-lg ring-1 ring-white/20 active:scale-95 md:hidden ${
              activeTab === 'settings'
                ? 'bg-amber-400 text-amber-950'
                : 'bg-emerald-700/80 text-white'
            }`}
            aria-label={t('nav.settings')}
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
