import React, { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  TrendingUp,
  FileDown,
  Store,
  CheckCircle2,
  LogOut,
  Flame,
  Snowflake,
} from 'lucide-react';
import { formatINR, formatQty, isToday } from '../utils/formatters';
import { downloadMonthlySummaryPdf } from '../utils/pdfExport';

export default function Reports({
  shop,
  products = [],
  customers = [],
  bills = [],
  billItems = [],
  expenses = [],
  onSaveShop,
  onLogout,
}) {
  const { t } = useTranslation();
  const [period, setPeriod] = useState('month'); // 'today' | 'week' | 'month'

  // Shop Settings state
  const [shopName, setShopName] = useState(shop?.shop_name || '');
  const [ownerName, setOwnerName] = useState(shop?.owner_name || '');
  const [phone, setPhone] = useState(shop?.phone || '');
  const [upiId, setUpiId] = useState(shop?.upi_id || '');
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (shop) {
      setShopName(shop.shop_name || '');
      setOwnerName(shop.owner_name || '');
      setPhone(shop.phone || '');
      setUpiId(shop.upi_id || '');
    }
  }, [shop]);

  const { filteredBills, filteredExpenses, periodLabel } = useMemo(() => {
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - 6);
    startOfWeek.setHours(0, 0, 0, 0);

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const matchDate = (dateStr) => {
      if (!dateStr) return false;
      if (period === 'today') return isToday(dateStr);
      const d = new Date(dateStr);
      if (period === 'week') return d >= startOfWeek;
      return d >= startOfMonth;
    };

    const matchExpenseDate = (expDateStr) => {
      if (!expDateStr) return false;
      const d = new Date(`${expDateStr}T00:00:00`);
      if (period === 'today') return isToday(d);
      if (period === 'week') return d >= startOfWeek;
      return d >= startOfMonth;
    };

    return {
      filteredBills: bills.filter((b) => matchDate(b.created_at)),
      filteredExpenses: expenses.filter((e) => matchExpenseDate(e.expense_date)),
      periodLabel:
        period === 'today' ? 'Today' : period === 'week' ? 'Last 7 Days' : 'This Month',
    };
  }, [bills, expenses, period]);

  const summary = useMemo(() => {
    const totalSales = filteredBills.reduce((s, b) => s + Number(b.total_amount || 0), 0);
    const cashSales = filteredBills.reduce((s, b) => s + Number(b.cash_paid || 0), 0);
    const upiSales = filteredBills.reduce((s, b) => s + Number(b.upi_paid || 0), 0);
    const bakiSales = filteredBills.reduce((s, b) => s + Number(b.baki_amount || 0), 0);
    const grossProfit = filteredBills.reduce((s, b) => s + Number(b.total_profit || 0), 0);
    const totalExpenses = filteredExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const netProfit = grossProfit - totalExpenses;
    return {
      periodLabel,
      totalSales,
      cashSales,
      upiSales,
      bakiSales,
      grossProfit,
      totalExpenses,
      netProfit,
    };
  }, [filteredBills, filteredExpenses, periodLabel]);

  const { fastMoving, slowMoving } = useMemo(() => {
    const billIdSet = new Set(filteredBills.map((b) => b.id));
    const statsByProduct = new Map();

    for (const prod of products) {
      statsByProduct.set(prod.id, {
        id: prod.id,
        name: prod.name,
        unit: prod.unit,
        qty: 0,
        revenue: 0,
      });
    }

    for (const item of billItems) {
      if (!billIdSet.has(item.bill_id)) continue;
      const existing = statsByProduct.get(item.product_id) || {
        id: item.product_id || item.product_name,
        name: item.product_name,
        unit: '',
        qty: 0,
        revenue: 0,
      };
      existing.qty += Number(item.qty || 0);
      existing.revenue += Number(item.subtotal || 0);
      statsByProduct.set(existing.id, existing);
    }

    const all = Array.from(statsByProduct.values());
    const fast = [...all]
      .filter((x) => x.qty > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
    const slow = [...all].sort((a, b) => a.qty - b.qty).slice(0, 5);
    return { fastMoving: fast, slowMoving: slow };
  }, [filteredBills, billItems, products]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!shopName.trim() || !ownerName.trim()) return;
    await onSaveShop({
      shop_name: shopName.trim(),
      owner_name: ownerName.trim(),
      phone: phone.trim(),
      upi_id: upiId.trim(),
      language: 'en',
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-extrabold text-stone-900 md:hidden">{t('reports.title')}</h2>

        {/* Period Filter */}
        <div className="grid w-full sm:max-w-sm grid-cols-3 gap-1.5 rounded-2xl bg-stone-200/70 p-1">
          {[
            { id: 'today', label: t('reports.periodToday') },
            { id: 'week', label: t('reports.periodWeek') },
            { id: 'month', label: t('reports.periodMonth') },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`rounded-xl py-2 text-xs sm:text-sm font-bold transition ${
                period === p.id ? 'bg-white text-emerald-800 shadow-sm' : 'text-stone-600'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            downloadMonthlySummaryPdf({
              shop,
              summary,
              bills: filteredBills,
              customersWithBaki: customers.filter((c) => Number(c.current_baki || 0) > 0),
            })
          }
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 py-2 text-xs sm:text-sm font-extrabold text-amber-950 shadow-sm hover:bg-amber-300 active:scale-[0.98]"
        >
          <FileDown className="h-4 w-4" />
          <span>{t('reports.downloadMonthlyPdf')}</span>
        </button>
      </div>

      {/* P&L Overview Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="rounded-3xl bg-white p-4 shadow-card">
          <p className="text-xs font-semibold text-stone-500">{t('reports.totalSales')}</p>
          <p className="mt-1 text-2xl font-extrabold text-stone-900">
            {formatINR(summary.totalSales)}
          </p>
        </div>
        <div className="rounded-3xl bg-emerald-50 p-4 shadow-card">
          <p className="text-xs font-semibold text-emerald-700">
            {t('reports.grossProfit')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-800">
            {formatINR(summary.grossProfit)}
          </p>
        </div>
        <div className="rounded-3xl bg-rose-50 p-4 shadow-card">
          <p className="text-xs font-semibold text-rose-700">
            {t('reports.totalExpenses')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-rose-700">
            {formatINR(summary.totalExpenses)}
          </p>
        </div>
        <div
          className={`rounded-3xl p-4 shadow-card ${
            summary.netProfit >= 0 ? 'bg-emerald-700 text-white' : 'bg-red-600 text-white'
          }`}
        >
          <p className="flex items-center gap-1 text-xs font-semibold opacity-90">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>{t('reports.netProfit')}</span>
          </p>
          <p className="mt-1 text-2xl font-extrabold">{formatINR(summary.netProfit)}</p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Fast vs Slow Moving Items */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
        <div className="rounded-3xl bg-white p-4 shadow-card">
          <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
            <Flame className="h-4 w-4" />
            <span>{t('reports.fastMoving')}</span>
          </h3>
          {fastMoving.length === 0 ? (
            <p className="text-xs text-stone-400">{t('reports.noSalesPeriod')}</p>
          ) : (
            <div className="divide-y divide-stone-100">
              {fastMoving.map((it) => (
                <div key={it.id} className="flex items-center justify-between py-2 text-xs">
                  <span className="font-bold text-stone-800">{it.name}</span>
                  <div className="text-right">
                    <span className="font-extrabold text-emerald-700">
                      {formatINR(it.revenue)}
                    </span>
                    <span className="ml-2 text-[11px] text-stone-500">
                      ({formatQty(it.qty, it.unit)})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-white p-4 shadow-card">
          <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-700">
            <Snowflake className="h-4 w-4" />
            <span>{t('reports.slowMoving')}</span>
          </h3>
          {slowMoving.length === 0 ? (
            <p className="text-xs text-stone-400">{t('inventory.noProducts')}</p>
          ) : (
            <div className="divide-y divide-stone-100">
              {slowMoving.map((it) => (
                <div key={it.id} className="flex items-center justify-between py-2 text-xs">
                  <span className="font-semibold text-stone-700">{it.name}</span>
                  <span className="text-[11px] font-bold text-stone-500">
                    {t('reports.qtySold', { qty: formatQty(it.qty), unit: it.unit })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Shop Profile & Settings */}
      <section className="rounded-3xl bg-white p-4 sm:p-5 shadow-card lg:col-span-5">
        <div className="mb-3 flex items-center gap-2">
          <Store className="h-5 w-5 text-emerald-700" />
          <h3 className="text-sm font-extrabold text-stone-900">
            {t('reports.settingsTitle')}
          </h3>
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">
              {t('auth.shopName')}
            </label>
            <input
              required
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">
              {t('auth.ownerName')}
            </label>
            <input
              required
              type="text"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-semibold"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-600">
                {t('auth.phone')}
              </label>
              <input
                type="tel"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-600">
                {t('auth.upiId')}
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="name@ybl"
                className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-semibold"
              />
            </div>
          </div>

          {savedToast && (
            <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              <span>{t('reports.settingsSaved')}</span>
            </div>
          )}

          <button
            type="submit"
            className="flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-emerald-700 text-sm font-extrabold text-white active:scale-[0.98]"
          >
            {t('reports.saveSettings')}
          </button>
        </form>

        <button
          type="button"
          onClick={onLogout}
          className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 text-xs font-bold text-red-700 active:scale-[0.98]"
        >
          <LogOut className="h-4 w-4" />
          <span>{t('auth.logout')}</span>
        </button>
      </section>
      </div>
    </div>
  );
}
