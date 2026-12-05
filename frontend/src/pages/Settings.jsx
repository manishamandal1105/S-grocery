import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Store, CheckCircle2, LogOut, Languages } from 'lucide-react';
import { SUPPORTED_LANGUAGES, setAppLanguage } from '../lib/i18n';

export default function Settings({ shop, onSaveShop, onLogout }) {
  const { t, i18n } = useTranslation();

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
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center gap-2.5 md:hidden">
        <Store className="h-5 w-5 text-emerald-700" />
        <h2 className="text-lg font-extrabold text-stone-900">{t('reports.settingsTitle')}</h2>
      </div>

      <section className="rounded-3xl bg-white p-5 sm:p-6 shadow-card">
        <div className="mb-4 flex items-center gap-2.5 border-b border-stone-100 pb-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-stone-900">
              {t('reports.settingsTitle')}
            </h3>
            <p className="text-xs text-stone-500">
              {t('reports.settingsSubtitle')}
            </p>
          </div>
        </div>

        {/* 3-Language Selector */}
        <div className="mb-4 rounded-2xl bg-stone-50 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-stone-700">
            <Languages className="h-4 w-4 text-emerald-700" />
            <span>{t('app.languageLabel')}</span>
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const active = i18n.language === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setAppLanguage(lang.code)}
                  className={`rounded-xl py-2 text-xs font-extrabold transition ${
                    active
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">
              {t('auth.shopName')}
            </label>
            <input
              required
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-semibold focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200"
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
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-semibold focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-600">
                {t('auth.phone')}
              </label>
              <input
                type="tel"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-semibold focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200"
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
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-semibold focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200"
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
            className="flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-700 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-800 active:scale-[0.98]"
          >
            {t('reports.saveSettings')}
          </button>
        </form>

        <div className="mt-5 border-t border-stone-100 pt-4">
          <button
            type="button"
            onClick={onLogout}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 text-xs font-bold text-red-700 hover:bg-red-100 active:scale-[0.98]"
          >
            <LogOut className="h-4 w-4" />
            <span>{t('auth.logout')}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
