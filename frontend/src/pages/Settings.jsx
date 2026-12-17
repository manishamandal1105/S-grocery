import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Store, CheckCircle2, LogOut, Languages, Camera, Trash2, AlertCircle, Sun, Moon } from 'lucide-react';
import { SUPPORTED_LANGUAGES, setAppLanguage } from '../lib/i18n';
import { uploadImageToBucket } from '../utils/imageUpload';
import {
  sanitizeIndianPhone,
  isValidIndianMobile,
  isValidUpiId,
} from '../utils/validators';

export default function Settings({ shopId, shop, theme = 'light', onSetTheme, onSaveShop, onLogout }) {
  const { t, i18n } = useTranslation();

  const [shopName, setShopName] = useState(shop?.shop_name || '');
  const [ownerName, setOwnerName] = useState(shop?.owner_name || '');
  const [phone, setPhone] = useState(shop?.phone || '');
  const [upiId, setUpiId] = useState(shop?.upi_id || '');
  const [imageUrl, setImageUrl] = useState(shop?.image_url || '');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({
    shopName: '',
    ownerName: '',
    phone: '',
    upiId: '',
  });

  useEffect(() => {
    if (shop) {
      setShopName(shop.shop_name || '');
      setOwnerName(shop.owner_name || '');
      setPhone(shop.phone || '');
      setUpiId(shop.upi_id || '');
      setImageUrl(shop.image_url || '');
    }
  }, [shop]);

  const handleShopPhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setUploadingImg(true);
    try {
      const publicUrl = await uploadImageToBucket({
        file,
        shopId: shopId || shop?.id,
        folder: 'shop',
      });
      setImageUrl(publicUrl);
      const effShopName = shopName.trim() || shop?.shop_name || '';
      const effOwnerName = ownerName.trim() || shop?.owner_name || '';
      if (effShopName && effOwnerName && onSaveShop) {
        await onSaveShop({
          shop_name: effShopName,
          owner_name: effOwnerName,
          phone: phone.trim(),
          upi_id: upiId.trim(),
          image_url: publicUrl,
          language: i18n.language || 'en',
        });
        setSavedToast(true);
        setTimeout(() => setSavedToast(false), 2500);
      }
    } catch (err) {
      setUploadError(err.message || 'Could not upload shop image');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    const nextErrors = {
      shopName: !shopName.trim() ? t('auth.shopNameRequired') : '',
      ownerName: !ownerName.trim() ? t('auth.ownerNameRequired') : '',
      phone: phone.trim() && !isValidIndianMobile(phone) ? t('auth.invalidMobile') : '',
      upiId: upiId.trim() && !isValidUpiId(upiId) ? t('auth.invalidUpi') : '',
    };
    setFieldErrors(nextErrors);
    if (
      nextErrors.shopName ||
      nextErrors.ownerName ||
      nextErrors.phone ||
      nextErrors.upiId
    ) {
      return;
    }

    setSaving(true);
    try {
      await onSaveShop({
        shop_name: shopName.trim(),
        owner_name: ownerName.trim(),
        phone: phone.trim(),
        upi_id: upiId.trim(),
        image_url: imageUrl || null,
        language: i18n.language || 'en',
      });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center gap-2.5 md:hidden">
        <Store className="h-5 w-5 text-emerald-700" />
        <h2 className="text-lg font-extrabold text-stone-900">{t('reports.settingsTitle')}</h2>
      </div>

      <section className="rounded-3xl bg-white p-5 sm:p-6 shadow-card">
        <div className="mb-4 flex items-center gap-2.5 border-b border-stone-100 pb-3">
          <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-emerald-50 text-emerald-700">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={shopName}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <Store className="h-5 w-5" />
            )}
          </div>
          <div>
            <h3 className="text-base font-extrabold text-stone-900">
              {t('reports.settingsTitle')}
            </h3>
            <p className="text-xs text-stone-500">{t('reports.settingsSubtitle')}</p>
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

        {/* Light / Dark Theme Selector */}
        <div className="mb-4 rounded-2xl bg-stone-50 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-stone-700">
            {theme === 'dark' ? (
              <Moon className="h-4 w-4 text-amber-400" />
            ) : (
              <Sun className="h-4 w-4 text-emerald-700" />
            )}
            <span>{t('app.themeLabel')}</span>
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onSetTheme && onSetTheme('light')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
                theme === 'light'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>{t('app.lightMode')}</span>
            </button>
            <button
              type="button"
              onClick={() => onSetTheme && onSetTheme('dark')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
                theme === 'dark'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>{t('app.darkMode')}</span>
            </button>
          </div>
        </div>

        <form noValidate onSubmit={handleSaveSettings} className="space-y-4">
          {/* Shop Image Upload */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-stone-600">
              {t('reports.shopImage')}
            </label>
            <div className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-3">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt="Shop"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Store className="h-7 w-7 text-stone-400" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 active:scale-95">
                  <Camera className="h-4 w-4" />
                  <span>
                    {uploadingImg
                      ? t('common.uploadingPhoto')
                      : imageUrl
                      ? t('common.changePhoto')
                      : t('common.uploadPhoto')}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingImg}
                    onChange={handleShopPhotoChange}
                    className="hidden"
                  />
                </label>

                {imageUrl && (
                  <button
                    type="button"
                    onClick={async () => {
                      setImageUrl('');
                      const effShopName = shopName.trim() || shop?.shop_name || '';
                      const effOwnerName = ownerName.trim() || shop?.owner_name || '';
                      if (effShopName && effOwnerName && onSaveShop) {
                        await onSaveShop({
                          shop_name: effShopName,
                          owner_name: effOwnerName,
                          phone: phone.trim(),
                          upi_id: upiId.trim(),
                          image_url: null,
                          language: i18n.language || 'en',
                        });
                      }
                    }}
                    className="flex items-center gap-1 rounded-xl border border-red-200 bg-white px-2.5 py-2 text-xs font-bold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t('common.removePhoto')}</span>
                  </button>
                )}
              </div>
            </div>
            {uploadError && (
              <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-red-600">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{uploadError}</span>
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">
              {t('auth.shopName')}
            </label>
            <input
              required
              type="text"
              value={shopName}
              onChange={(e) => {
                setShopName(e.target.value);
                if (fieldErrors.shopName) {
                  setFieldErrors((prev) => ({ ...prev, shopName: '' }));
                }
              }}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 ${
                fieldErrors.shopName
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                  : 'border-stone-300 focus:border-emerald-600 focus:ring-emerald-200'
              }`}
            />
            {fieldErrors.shopName && (
              <p className="mt-1 text-[11px] font-semibold text-red-600">
                {fieldErrors.shopName}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">
              {t('auth.ownerName')}
            </label>
            <input
              required
              type="text"
              value={ownerName}
              onChange={(e) => {
                setOwnerName(e.target.value);
                if (fieldErrors.ownerName) {
                  setFieldErrors((prev) => ({ ...prev, ownerName: '' }));
                }
              }}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 ${
                fieldErrors.ownerName
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                  : 'border-stone-300 focus:border-emerald-600 focus:ring-emerald-200'
              }`}
            />
            {fieldErrors.ownerName && (
              <p className="mt-1 text-[11px] font-semibold text-red-600">
                {fieldErrors.ownerName}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-600">
                {t('auth.phone')}
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) => {
                  const clean = sanitizeIndianPhone(e.target.value);
                  setPhone(clean);
                  if (fieldErrors.phone && (!clean || isValidIndianMobile(clean))) {
                    setFieldErrors((prev) => ({ ...prev, phone: '' }));
                  }
                }}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 ${
                  fieldErrors.phone
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-stone-300 focus:border-emerald-600 focus:ring-emerald-200'
                }`}
              />
              {fieldErrors.phone && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">
                  {fieldErrors.phone}
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-600">
                {t('auth.upiId')}
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => {
                  setUpiId(e.target.value);
                  if (fieldErrors.upiId) {
                    setFieldErrors((prev) => ({ ...prev, upiId: '' }));
                  }
                }}
                placeholder="name@ybl"
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 ${
                  fieldErrors.upiId
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-stone-300 focus:border-emerald-600 focus:ring-emerald-200'
                }`}
              />
              {fieldErrors.upiId && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">
                  {fieldErrors.upiId}
                </p>
              )}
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
            disabled={uploadingImg || saving}
            className="flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-700 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-60"
          >
            {saving ? t('common.saving') : t('reports.saveSettings')}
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
