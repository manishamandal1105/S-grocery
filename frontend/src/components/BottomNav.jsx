import React from 'react';
import { useTranslation } from 'react-i18next';
import { Home, ReceiptIndianRupee, BookOpenCheck, Package, Store } from 'lucide-react';

export default function BottomNav({ activeTab, billCartCount = 0, onNavigate }) {
  const { t } = useTranslation();

  const tabs = [
    { id: 'dashboard', label: t('nav.home'), icon: Home },
    { id: 'billing', label: t('nav.billing'), icon: ReceiptIndianRupee },
    { id: 'khata', label: t('nav.baki'), icon: BookOpenCheck },
    { id: 'inventory', label: t('nav.stock'), icon: Package },
    { id: 'mahajan', label: t('nav.more'), icon: Store },
  ];

  return (
    <nav
      aria-label="Primary Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur-xl shadow-nav safe-bottom dark:border-white/10 dark:bg-stone-950/75 md:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            activeTab === tab.id ||
            (tab.id === 'mahajan' && (activeTab === 'reports' || activeTab === 'settings'));

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 transition-colors active:scale-95 ${
                isActive
                  ? 'text-emerald-700 dark:text-emerald-300 font-bold'
                  : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-100 font-medium'
              }`}
            >
              <div
                className={`relative flex h-8 w-12 items-center justify-center rounded-full transition-colors ${
                  isActive
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'bg-transparent'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.4 : 2} />
                {tab.id === 'billing' && billCartCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-extrabold text-amber-950 ring-1 ring-white dark:ring-stone-950">
                    {billCartCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-tight truncate max-w-full">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
