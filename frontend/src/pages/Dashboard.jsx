import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  PlusCircle,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Wallet,
  Smartphone,
  BookOpen,
  Receipt,
  TrendingDown,
  Truck,
  BarChart3,
  Settings,
  ChevronRight,
} from 'lucide-react';
import { formatINR, isToday, daysUntil, todayISO } from '../utils/formatters';

export default function Dashboard({
  products = [],
  customers = [],
  bills = [],
  expenses = [],
  suppliers = [],
  onNavigate,
}) {
  const { t } = useTranslation();

  // Today's metrics
  const todayBills = bills.filter((b) => isToday(b.created_at));
  const todayTotalSales = todayBills.reduce((sum, b) => sum + Number(b.total_amount || 0), 0);
  const todayCash = todayBills.reduce((sum, b) => sum + Number(b.cash_paid || 0), 0);
  const todayUpi = todayBills.reduce((sum, b) => sum + Number(b.upi_paid || 0), 0);
  const todayBaki = todayBills.reduce((sum, b) => sum + Number(b.baki_amount || 0), 0);

  const todayStr = todayISO();
  const todayExpenses = expenses
    .filter((e) => e.expense_date === todayStr)
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const netCashInHand = todayCash - todayExpenses;

  // Smart Alerts
  const lowStockCount = products.filter(
    (p) => Number(p.stock_qty || 0) <= Number(p.min_stock_alert ?? 5)
  ).length;

  const expiringSoonCount = products.filter((p) => {
    if (!p.expiry_date) return false;
    const d = daysUntil(p.expiry_date);
    return d !== null && d <= 15;
  }).length;

  const totalMarketBaki = customers.reduce((sum, c) => sum + Number(c.current_baki || 0), 0);
  const totalMahajanPayable = suppliers.reduce(
    (sum, s) => sum + Number(s.pending_payable || 0),
    0
  );

  const customerMap = new Map(customers.map((c) => [c.id, c]));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
      {/* Left Column on Desktop */}
      <div className="space-y-4 lg:col-span-7 lg:space-y-5">
        {/* Today's Summary Strip */}
        <section className="rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-emerald-900 dark:from-emerald-950/85 dark:via-emerald-900/75 dark:to-teal-950/85 dark:backdrop-blur-xl dark:ring-1 dark:ring-emerald-400/20 p-4 sm:p-6 text-white shadow-card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs sm:text-sm font-medium text-emerald-100">
                {t('dashboard.todaySales')}
              </p>
              <p className="mt-0.5 text-3xl sm:text-4xl font-extrabold tracking-tight">
                {formatINR(todayTotalSales)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 px-3.5 py-2 text-right backdrop-blur-sm">
              <p className="text-[10px] sm:text-xs font-medium text-emerald-100">
                {t('dashboard.netCashInHand')}
              </p>
              <p className="text-base sm:text-lg font-extrabold text-amber-300">
                {formatINR(netCashInHand)}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-2xl bg-white/10 p-2.5 sm:p-3">
              <div className="flex items-center gap-1 text-[11px] text-emerald-100">
                <Wallet className="h-3.5 w-3.5 text-emerald-300" />
                <span className="truncate">{t('dashboard.cash')}</span>
              </div>
              <p className="mt-1 text-sm sm:text-base font-bold">{formatINR(todayCash)}</p>
            </div>
            <div className="rounded-2xl bg-white/10 p-2.5 sm:p-3">
              <div className="flex items-center gap-1 text-[11px] text-emerald-100">
                <Smartphone className="h-3.5 w-3.5 text-sky-300" />
                <span className="truncate">{t('dashboard.upi')}</span>
              </div>
              <p className="mt-1 text-sm sm:text-base font-bold">{formatINR(todayUpi)}</p>
            </div>
            <div className="rounded-2xl bg-white/10 p-2.5 sm:p-3">
              <div className="flex items-center gap-1 text-[11px] text-emerald-100">
                <BookOpen className="h-3.5 w-3.5 text-amber-300" />
                <span className="truncate">{t('dashboard.baki')}</span>
              </div>
              <p className="mt-1 text-sm sm:text-base font-bold text-amber-200">
                {formatINR(todayBaki)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 p-2.5 sm:p-3">
              <div className="flex items-center gap-1 text-[11px] text-emerald-100">
                <TrendingDown className="h-3.5 w-3.5 text-rose-300" />
                <span className="truncate">{t('dashboard.todayExpenses')}</span>
              </div>
              <p className="mt-1 text-sm sm:text-base font-bold text-rose-200">
                {formatINR(todayExpenses)}
              </p>
            </div>
          </div>
        </section>

        {/* Prominent Quick-Action Button */}
        <section>
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-base font-extrabold text-white shadow-md hover:bg-emerald-700 active:scale-[0.98]"
          >
            <PlusCircle className="h-6 w-6 shrink-0" />
            <span>{t('dashboard.newBill')}</span>
          </button>
        </section>

        {/* Market Baki & Mahajan Summary */}
        <section className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('khata')}
            className="rounded-2xl bg-white p-4 text-left shadow-card hover:ring-2 hover:ring-emerald-200 active:scale-[0.98]"
          >
            <p className="text-xs font-semibold text-stone-500">
              {t('dashboard.totalMarketBaki')}
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-extrabold text-red-600">
              {formatINR(totalMarketBaki)}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('mahajan')}
            className="rounded-2xl bg-white p-4 text-left shadow-card hover:ring-2 hover:ring-emerald-200 active:scale-[0.98]"
          >
            <p className="text-xs font-semibold text-stone-500">
              {t('dashboard.mahajanPayable')}
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-extrabold text-amber-700">
              {formatINR(totalMahajanPayable)}
            </p>
          </button>
        </section>

        {/* Mobile Quick Shortcuts (Desktop has Sidebar) */}
        <section className="grid grid-cols-3 gap-2 md:hidden">
          <button
            type="button"
            onClick={() => onNavigate('mahajan')}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-stone-200 bg-white px-2 py-3 text-[11px] font-bold text-stone-700 active:scale-[0.98]"
          >
            <Truck className="h-4 w-4 text-emerald-700" />
            <span className="truncate">{t('mahajan.tabMahajan')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-stone-200 bg-white px-2 py-3 text-[11px] font-bold text-stone-700 active:scale-[0.98]"
          >
            <BarChart3 className="h-4 w-4 text-emerald-700" />
            <span className="truncate">{t('nav.reports')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-stone-200 bg-white px-2 py-3 text-[11px] font-bold text-stone-700 active:scale-[0.98]"
          >
            <Settings className="h-4 w-4 text-emerald-700" />
            <span className="truncate">{t('nav.settings')}</span>
          </button>
        </section>
      </div>

      {/* Right Column on Desktop */}
      <div className="space-y-4 lg:col-span-5 lg:space-y-5">
        {/* Smart Alert Banner */}
        <section className="rounded-2xl bg-white p-4 shadow-card">
          <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-stone-500">
            {t('dashboard.alertsTitle')}
          </h2>

          {lowStockCount === 0 && expiringSoonCount === 0 ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <span>{t('dashboard.allStockOk')}</span>
            </div>
          ) : (
            <div className="space-y-2">
              {lowStockCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('inventory', { filter: 'low' })}
                  className="flex w-full items-center justify-between rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-left hover:bg-red-100/70 active:scale-[0.99]"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-white">
                      <AlertTriangle className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-bold text-red-900">
                      {t('dashboard.lowStockAlert', { count: lowStockCount })}
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-red-600" />
                </button>
              )}

              {expiringSoonCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('inventory', { filter: 'expiry' })}
                  className="flex w-full items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-left hover:bg-amber-100/70 active:scale-[0.99]"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-white">
                      <Clock className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-bold text-amber-950">
                      {t('dashboard.expiryAlert', { count: expiringSoonCount })}
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-amber-700" />
                </button>
              )}
            </div>
          )}
        </section>

        {/* Today's Recent Bills */}
        <section className="rounded-2xl bg-white p-4 shadow-card">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
              {t('dashboard.recentBills')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('billing', { openHistory: true })}
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              {t('dashboard.viewAll')}
            </button>
          </div>

          {todayBills.length === 0 ? (
            <div className="rounded-xl bg-stone-50 p-6 text-center text-xs text-stone-500">
              {t('dashboard.noBillsToday')}
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {todayBills.slice(0, 8).map((bill) => {
                const cust = bill.customer_id ? customerMap.get(bill.customer_id) : null;
                return (
                  <div key={bill.id} className="flex items-center justify-between py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                        <Receipt className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-xs sm:text-sm font-bold text-stone-800">
                          {cust ? cust.name : t('dashboard.walkIn')}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {new Date(bill.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {Number(bill.baki_amount) > 0 && (
                            <span className="ml-1.5 font-semibold text-red-600">
                              • Baki {formatINR(bill.baki_amount)}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <p className="text-sm font-extrabold text-stone-900">
                      {formatINR(bill.total_amount)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
