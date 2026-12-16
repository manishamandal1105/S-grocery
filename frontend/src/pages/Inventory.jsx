import React, { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Plus,
  PackagePlus,
  Edit3,
  Trash2,
  AlertTriangle,
  Clock,
  X,
  ScanBarcode,
  Camera,
  Package,
  AlertCircle,
  Mic,
  MicOff,
} from 'lucide-react';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import {
  SearchInputWithVoice,
  VoiceSearchBanner,
} from '../components/SearchInputWithVoice';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import {
  lookupBarcodeProduct,
  searchLocalCatalogSuggestions,
  searchOnlineCatalogSuggestions,
  fetchProductImageByName,
} from '../lib/dataService';
import { uploadImageToBucket } from '../utils/imageUpload';
import { formatINR, formatQty, daysUntil } from '../utils/formatters';

const UNITS = ['kg', 'g', 'L', 'ml', 'pcs', 'pkt'];

const EMPTY_FORM = {
  id: null,
  name: '',
  barcode: '',
  image_url: '',
  unit: 'kg',
  buying_price: '',
  selling_price: '',
  stock_qty: '',
  min_stock_alert: '5',
  expiry_date: '',
};

export default function Inventory({
  shopId,
  products = [],
  initialFilter = 'all',
  initialAddBarcode = '',
  onClearInitialFilter,
  onClearInitialAddBarcode,
  onSaveProduct,
  onRestockProduct,
  onDeleteProduct,
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(initialFilter || 'all');
  const voice = useVoiceSearch({ onResult: setSearch });

  // Product Form Modal
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showBarcodeScan, setShowBarcodeScan] = useState(false);
  const [barcodeLookupStatus, setBarcodeLookupStatus] = useState(''); // '' | 'loading' | 'found' | 'hint' | 'not_found'
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [catalogSuggestions, setCatalogSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchingCatalog, setSearchingCatalog] = useState(false);
  const [catalogAutoFilled, setCatalogAutoFilled] = useState(false);
  const [nameError, setNameError] = useState('');
  const [sellPriceError, setSellPriceError] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const nameVoice = useVoiceSearch({
    onResult: (spoken) => {
      setForm((prev) => ({ ...prev, name: spoken }));
      setCatalogAutoFilled(false);
      setShowSuggestions(spoken.trim().length >= 2);
    },
  });

  // Restock Modal
  const [restockItem, setRestockItem] = useState(null);
  const [restockQty, setRestockQty] = useState('');
  const [restockBuyPrice, setRestockBuyPrice] = useState('');
  const [restockSellPrice, setRestockSellPrice] = useState('');
  const [restockQtyError, setRestockQtyError] = useState('');
  const [restockSellError, setRestockSellError] = useState('');
  const [savingRestock, setSavingRestock] = useState(false);

  const handleBarcodeLookup = async (code, forceOpenForm = false) => {
    const cleanCode = String(code || '').trim();
    if (!cleanCode) return;

    if (forceOpenForm) {
      setForm({ ...EMPTY_FORM, barcode: cleanCode, unit: 'pkt' });
      setShowForm(true);
    } else {
      setForm((prev) => ({
        ...prev,
        barcode: cleanCode,
        unit: !prev.id && prev.unit === 'kg' && !prev.name ? 'pkt' : prev.unit,
      }));
    }

    setBarcodeLookupStatus('loading');
    const res = await lookupBarcodeProduct(cleanCode);
    if (res?.name || res?.image_url) {
      setForm((prev) => ({
        ...prev,
        name: prev.name.trim() ? prev.name : res.name || '',
        image_url: prev.image_url ? prev.image_url : res.image_url || '',
        unit:
          !prev.id && res.unit && UNITS.includes(res.unit)
            ? res.unit
            : prev.unit,
      }));
      setShowSuggestions(false);
      setBarcodeLookupStatus(res.found ? 'found' : res.name ? 'hint' : 'not_found');

      // If barcode resolved a product name without an image, auto-fetch a matching photo
      if (res.found && res.name && !res.image_url) {
        fetchProductImageByName(res.name).then((fetchedImg) => {
          if (!fetchedImg) return;
          setForm((prev) =>
            prev.barcode === cleanCode && !prev.image_url
              ? { ...prev, image_url: fetchedImg }
              : prev
          );
        });
      }
    } else {
      setBarcodeLookupStatus('not_found');
    }
  };

  useEffect(() => {
    const query = form.name.trim();
    if (!showForm || !showSuggestions || query.length < 2) {
      setCatalogSuggestions([]);
      setSearchingCatalog(false);
      return;
    }

    let cancelled = false;

    searchLocalCatalogSuggestions(query, {
      shopProducts: products,
      limit: 8,
    }).then((localItems) => {
      if (!cancelled) {
        setCatalogSuggestions(localItems);
      }
    });

    setSearchingCatalog(true);
    const timer = setTimeout(async () => {
      try {
        const [localItems, onlineItems] = await Promise.all([
          searchLocalCatalogSuggestions(query, {
            shopProducts: products,
            limit: 6,
          }),
          searchOnlineCatalogSuggestions(query, 8),
        ]);
        if (cancelled) return;
        const byKey = new Map();
        for (const item of [...localItems, ...onlineItems]) {
          const key = item.name.trim().toLowerCase();
          if (!key) continue;
          const prev = byKey.get(key);
          if (!prev) {
            byKey.set(key, { ...item });
          } else {
            if (!prev.image_url && item.image_url) prev.image_url = item.image_url;
            if (!prev.barcode && item.barcode) prev.barcode = item.barcode;
          }
        }
        const merged = Array.from(byKey.values());
        merged.sort((a, b) => (a.image_url ? 0 : 1) - (b.image_url ? 0 : 1));
        setCatalogSuggestions(merged.slice(0, 12));
      } finally {
        if (!cancelled) setSearchingCatalog(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [form.name, showForm, showSuggestions, products]);

  useEffect(() => {
    if (initialFilter) {
      setFilter(initialFilter);
      if (onClearInitialFilter) onClearInitialFilter();
    }
  }, [initialFilter, onClearInitialFilter]);

  useEffect(() => {
    if (initialAddBarcode) {
      handleBarcodeLookup(initialAddBarcode, true);
      if (onClearInitialAddBarcode) onClearInitialAddBarcode();
    }
  }, [initialAddBarcode, onClearInitialAddBarcode]);

  const counts = useMemo(() => {
    const low = products.filter(
      (p) => Number(p.stock_qty || 0) <= Number(p.min_stock_alert ?? 5)
    ).length;
    const expiry = products.filter((p) => {
      if (!p.expiry_date) return false;
      const d = daysUntil(p.expiry_date);
      return d !== null && d <= 15;
    }).length;
    return { all: products.length, low, expiry };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !(p.barcode && p.barcode.toLowerCase().includes(q))
      ) {
        return false;
      }
      if (filter === 'low') {
        return Number(p.stock_qty || 0) <= Number(p.min_stock_alert ?? 5);
      }
      if (filter === 'expiry') {
        if (!p.expiry_date) return false;
        const d = daysUntil(p.expiry_date);
        return d !== null && d <= 15;
      }
      return true;
    });
  }, [products, search, filter]);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setBarcodeLookupStatus('');
    setUploadError('');
    setNameError('');
    setSellPriceError('');
    setCatalogSuggestions([]);
    setShowSuggestions(false);
    setCatalogAutoFilled(false);
    setShowForm(true);
  };

  const openEdit = (p) => {
    setBarcodeLookupStatus('');
    setUploadError('');
    setNameError('');
    setSellPriceError('');
    setCatalogSuggestions([]);
    setShowSuggestions(false);
    setCatalogAutoFilled(false);
    setForm({
      id: p.id,
      name: p.name,
      barcode: p.barcode || '',
      image_url: p.image_url || '',
      unit: p.unit,
      buying_price: String(p.buying_price ?? ''),
      selling_price: String(p.selling_price ?? ''),
      stock_qty: String(p.stock_qty ?? ''),
      min_stock_alert: String(p.min_stock_alert ?? 5),
      expiry_date: p.expiry_date || '',
    });
    setShowForm(true);
  };

  const handleProductPhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setUploadingImg(true);
    try {
      const publicUrl = await uploadImageToBucket({
        file,
        shopId,
        folder: 'products',
      });
      setForm((prev) => ({ ...prev, image_url: publicUrl }));
    } catch (err) {
      setUploadError(err.message || 'Could not upload product image');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (savingProduct) return;
    if (!form.name.trim()) {
      setNameError(t('inventory.productNameRequired'));
      return;
    }
    const sellNum = Number(form.selling_price);
    if (form.selling_price === '' || Number.isNaN(sellNum) || sellNum <= 0) {
      setSellPriceError(t('inventory.sellingPriceInvalid'));
      return;
    }
    setNameError('');
    setSellPriceError('');
    setSavingProduct(true);
    try {
      await onSaveProduct(form);
      setShowForm(false);
      setForm(EMPTY_FORM);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleRestockSubmit = async (e) => {
    e.preventDefault();
    if (savingRestock) return;
    const qty = parseFloat(restockQty);
    if (!restockItem || Number.isNaN(qty) || qty <= 0) {
      setRestockQtyError(t('inventory.invalidRestockQty'));
      return;
    }

    if (
      restockSellPrice !== '' &&
      (Number.isNaN(Number(restockSellPrice)) || Number(restockSellPrice) <= 0)
    ) {
      setRestockSellError(t('inventory.sellingPriceInvalid'));
      return;
    }

    setRestockQtyError('');
    setRestockSellError('');
    setSavingRestock(true);
    try {
      await onRestockProduct(restockItem, qty, restockBuyPrice, restockSellPrice);
      setRestockItem(null);
      setRestockQty('');
      setRestockBuyPrice('');
      setRestockSellPrice('');
    } finally {
      setSavingRestock(false);
    }
  };

  const handleDelete = async (p) => {
    if (window.confirm(t('inventory.confirmDelete'))) {
      await onDeleteProduct(p.id);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header + Add */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg sm:text-xl font-extrabold text-stone-900 md:hidden">
          {t('inventory.title')}
        </h2>
        <div className="hidden md:block" />
        <button
          type="button"
          onClick={openAdd}
          className="flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-emerald-800 active:scale-95"
        >
          <Plus className="h-4 w-4" />
          <span>{t('inventory.addProduct')}</span>
        </button>
      </div>

      {/* Search & Filter Row */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SearchInputWithVoice
          value={search}
          onChange={setSearch}
          placeholder={t('inventory.searchPlaceholder')}
          containerClassName="relative flex-1 md:max-w-md"
          voice={voice}
        />

        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: t('inventory.filterAll', { count: counts.all }) },
            { id: 'low', label: t('inventory.filterLow', { count: counts.low }) },
            { id: 'expiry', label: t('inventory.filterExpiry', { count: counts.expiry }) },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                filter === tab.id
                  ? tab.id === 'low'
                    ? 'bg-red-600 text-white'
                    : tab.id === 'expiry'
                    ? 'bg-amber-500 text-amber-950'
                    : 'bg-emerald-700 text-white'
                  : 'border border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <VoiceSearchBanner
        isListening={voice.isListening}
        listeningLabel={t('billing.voiceListening')}
        error={voice.voiceError}
      />

      {/* Product List */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filteredProducts.length === 0 ? (
          <div className="col-span-full rounded-2xl bg-white p-8 text-center text-xs text-stone-400 shadow-sm">
            {t('inventory.noProducts')}
          </div>
        ) : (
          filteredProducts.map((p) => {
            const isLow = Number(p.stock_qty || 0) <= Number(p.min_stock_alert ?? 5);
            const expDays = p.expiry_date ? daysUntil(p.expiry_date) : null;
            const isExpiring = expDays !== null && expDays <= 15;

            return (
              <div key={p.id} className="flex flex-col justify-between rounded-2xl bg-white p-4 shadow-card">
                <div className="flex items-start justify-between gap-2.5">
                  {p.image_url && (
                    <img
                      src={p.image_url}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="h-12 w-12 shrink-0 rounded-xl border border-stone-200 object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-extrabold text-stone-900">{p.name}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-stone-500">
                      <span>
                        {t('inventory.buyPrice')}:{' '}
                        <strong className="text-stone-700">{formatINR(p.buying_price)}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        {t('inventory.sellPrice')}:{' '}
                        <strong className="text-emerald-700">
                          {formatINR(p.selling_price)}/{p.unit}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <span
                      className={`inline-block rounded-xl px-2.5 py-1 text-xs font-extrabold ${
                        isLow ? 'bg-red-100 text-red-700' : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {formatQty(p.stock_qty, p.unit)}
                    </span>
                  </div>
                </div>

                {/* Alert Badges */}
                {(isLow || isExpiring) && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {isLow && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                        <AlertTriangle className="h-3 w-3" />
                        {t('inventory.lowBadge')}
                      </span>
                    )}
                    {isExpiring && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        <Clock className="h-3 w-3" />
                        {expDays < 0
                          ? t('inventory.expiredBadge')
                          : t('inventory.expiringBadge', { days: expDays })}
                      </span>
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRestockItem(p);
                      setRestockQty('');
                      setRestockBuyPrice(String(p.buying_price ?? ''));
                      setRestockSellPrice(String(p.selling_price ?? ''));
                      setRestockQtyError('');
                      setRestockSellError('');
                    }}
                    className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 active:scale-95"
                  >
                    <PackagePlus className="h-4 w-4" />
                    <span>{t('inventory.restock')}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="flex h-8 items-center gap-1 rounded-lg bg-stone-100 px-2.5 text-xs font-semibold text-stone-700"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{t('inventory.edit')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4">
          <form
            noValidate
            onSubmit={handleSave}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-base font-extrabold text-stone-900">
                {form.id ? t('inventory.edit') : t('inventory.addProduct')}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {t('inventory.productImage')}
                </label>
                <div className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-2.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-stone-200">
                    {form.image_url ? (
                      <img
                        src={form.image_url}
                        alt="Product"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Package className="h-5 w-5 text-stone-400" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white active:scale-95">
                      <Camera className="h-3.5 w-3.5" />
                      <span>
                        {uploadingImg
                          ? t('common.uploadingPhoto')
                          : form.image_url
                          ? t('common.changePhoto')
                          : t('common.uploadPhoto')}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingImg}
                        onChange={handleProductPhotoChange}
                        className="hidden"
                      />
                    </label>
                    {form.image_url && (
                      <button
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, image_url: '' }))}
                        className="rounded-xl border border-red-200 bg-white px-2.5 py-1.5 text-xs font-bold text-red-600"
                      >
                        {t('common.removePhoto')}
                      </button>
                    )}
                  </div>
                </div>
                {uploadError && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-red-600">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{uploadError}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {t('inventory.productName')} *
                </label>
                <div className="relative">
                  <input
                    required
                    type="text"
                    value={form.name}
                    onFocus={() => {
                      if (form.name.trim().length >= 2) setShowSuggestions(true);
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm({ ...form, name: val });
                      if (nameError && val.trim()) setNameError('');
                      setCatalogAutoFilled(false);
                      setShowSuggestions(val.trim().length >= 2);
                    }}
                    placeholder={t('inventory.productPlaceholder')}
                    className={`w-full rounded-xl border py-2.5 pl-3.5 pr-11 text-sm font-medium ${
                      nameError ? 'border-red-400' : 'border-stone-300'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={nameVoice.handleVoiceSearch}
                    title={t('billing.voiceSearch')}
                    aria-label={t('billing.voiceSearch')}
                    className={`absolute right-2 top-1.5 flex h-8 w-8 items-center justify-center rounded-lg transition active:scale-95 ${
                      nameVoice.isListening
                        ? 'animate-pulse bg-red-100 text-red-600 ring-2 ring-red-300'
                        : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {nameVoice.isListening ? (
                      <MicOff className="h-4 w-4" />
                    ) : (
                      <Mic className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {nameError && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">{nameError}</p>
                )}
                {nameVoice.isListening && (
                  <p className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
                    <Mic className="h-3.5 w-3.5 animate-pulse text-red-500" />
                    <span>{t('billing.voiceListening')}</span>
                  </p>
                )}

                {showSuggestions &&
                  (catalogSuggestions.length > 0 || searchingCatalog) && (
                    <div className="mt-1.5 max-h-56 overflow-y-auto rounded-2xl border border-stone-200 bg-white shadow-card">
                      <div className="flex items-center justify-between border-b border-stone-100 px-3 py-1.5">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                          {t('inventory.catalogSuggestions')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowSuggestions(false)}
                          className="rounded-full p-0.5 text-stone-400 hover:bg-stone-100"
                          aria-label="Close suggestions"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="divide-y divide-stone-100">
                        {catalogSuggestions.map((item) => {
                          const sourceTag =
                            item.source === 'starter_catalog'
                              ? t('inventory.catalogStarterTag')
                              : item.source === 'openfoodfacts_in' ||
                                item.source === 'openbeautyfacts'
                              ? t('inventory.catalogOnlineTag')
                              : t('inventory.catalogSharedTag');

                          return (
                            <button
                              key={`${item.name}-${item.barcode || item.source}`}
                              type="button"
                              onClick={() => {
                                setForm((prev) => ({
                                  ...prev,
                                  name: item.name,
                                  unit: UNITS.includes(item.unit)
                                    ? item.unit
                                    : prev.unit,
                                  barcode: prev.barcode.trim()
                                    ? prev.barcode
                                    : item.barcode || '',
                                  image_url: prev.image_url
                                    ? prev.image_url
                                    : item.image_url || '',
                                }));
                                setCatalogAutoFilled(true);
                                setShowSuggestions(false);
                                if (!item.image_url) {
                                  fetchProductImageByName(item.name).then((fetchedImg) => {
                                    if (!fetchedImg) return;
                                    setForm((prev) =>
                                      prev.name === item.name && !prev.image_url
                                        ? { ...prev, image_url: fetchedImg }
                                        : prev
                                    );
                                  });
                                }
                              }}
                              className="flex w-full items-center justify-between gap-2.5 px-3 py-2 text-left transition hover:bg-emerald-50"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-stone-100 ring-1 ring-stone-200">
                                  {item.image_url ? (
                                    <img
                                      src={item.image_url}
                                      alt={item.name}
                                      referrerPolicy="no-referrer"
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <Package className="h-4 w-4 text-stone-400" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-stone-900">
                                    {item.name}
                                  </p>
                                  <p className="truncate text-[10px] text-stone-500">
                                    {sourceTag}
                                    {item.barcode ? ` • ${item.barcode}` : ''}
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 rounded-lg bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                                {item.unit || 'pkt'}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {searchingCatalog && (
                        <p className="border-t border-stone-100 px-3 py-1.5 text-[11px] font-semibold text-emerald-700">
                          {t('inventory.catalogSearching')}
                        </p>
                      )}
                    </div>
                  )}

                {catalogAutoFilled && (
                  <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                    ✓ {t('inventory.catalogAutoFilled')}
                  </p>
                )}

                {!catalogAutoFilled &&
                  !form.id &&
                  form.name.trim().length >= 2 &&
                  !searchingCatalog && (
                    <p className="mt-1 text-[10px] text-stone-400">
                      {t('inventory.catalogCustomHint')}
                    </p>
                  )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {t('inventory.barcodeLabel')}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    placeholder={t('inventory.barcodePlaceholder')}
                    className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowBarcodeScan(true)}
                    className="flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-amber-950 active:scale-95"
                  >
                    <ScanBarcode className="h-4 w-4" />
                    <span>{t('inventory.scanBtn')}</span>
                  </button>
                </div>
                {barcodeLookupStatus === 'loading' && (
                  <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                    {t('inventory.lookingUpBarcode')}
                  </p>
                )}
                {barcodeLookupStatus === 'found' && (
                  <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                    ✓ {t('inventory.barcodeAutoFilled')}
                  </p>
                )}
                {barcodeLookupStatus === 'hint' && (
                  <p className="mt-1 text-[11px] font-semibold text-amber-700">
                    {t('inventory.barcodeBrandHint')}
                  </p>
                )}
                {barcodeLookupStatus === 'not_found' && (
                  <p className="mt-1 text-[11px] text-stone-500">
                    {t('inventory.barcodeNotInPublicDb')}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {t('inventory.unit')}
                  </label>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-semibold"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {t(`common.units.${u}`)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {t('inventory.stock')}
                  </label>
                  <input
                    required
                    type="number"
                    step="0.001"
                    min={form.id ? undefined : '0'}
                    inputMode="decimal"
                    value={form.stock_qty}
                    onChange={(e) => setForm({ ...form, stock_qty: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {t('inventory.buyPrice')} (₹)
                  </label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    value={form.buying_price}
                    onChange={(e) => setForm({ ...form, buying_price: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {t('inventory.sellPrice')} (₹) *
                  </label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0.01"
                    inputMode="decimal"
                    value={form.selling_price}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm({ ...form, selling_price: val });
                      if (sellPriceError && Number(val) > 0) {
                        setSellPriceError('');
                      }
                    }}
                    className={`w-full rounded-xl border px-3 py-2.5 text-sm font-bold ${
                      sellPriceError ? 'border-red-400' : 'border-stone-300'
                    }`}
                  />
                </div>
              </div>

              {sellPriceError && (
                <p className="-mt-1 text-[11px] font-semibold text-red-600">
                  {sellPriceError}
                </p>
              )}

              {form.buying_price !== '' &&
                form.selling_price !== '' &&
                Number(form.selling_price) > 0 &&
                Number(form.buying_price) > Number(form.selling_price) && (
                  <p className="flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('inventory.lossWarning')}</span>
                  </p>
                )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {t('inventory.minAlert')}
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    inputMode="decimal"
                    value={form.min_stock_alert}
                    onChange={(e) => setForm({ ...form, min_stock_alert: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {t('inventory.expiryDate')}
                  </label>
                  <input
                    type="date"
                    value={form.expiry_date}
                    onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-xs font-semibold"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={uploadingImg || savingProduct}
              className="mt-5 flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-700 text-sm font-extrabold text-white disabled:opacity-60"
            >
              {savingProduct ? t('common.saving') : t('inventory.saveProduct')}
            </button>
          </form>
        </div>
      )}

      {/* Quick Restock Modal */}
      {restockItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4">
          <form
            noValidate
            onSubmit={handleRestockSubmit}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-stone-900">
                  {t('inventory.restockTitle')}
                </h3>
                <p className="text-xs font-semibold text-emerald-700">{restockItem.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setRestockItem(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {t('inventory.restockQty', { unit: restockItem.unit })}
                </label>
                <input
                  required
                  autoFocus
                  type="number"
                  step="0.001"
                  min="0.001"
                  inputMode="decimal"
                  value={restockQty}
                  onChange={(e) => {
                    setRestockQty(e.target.value);
                    if (restockQtyError) setRestockQtyError('');
                  }}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-3 text-xl font-extrabold"
                />
                {restockQtyError && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">{restockQtyError}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {t('inventory.newBuyingPrice')}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    value={restockBuyPrice}
                    onChange={(e) => setRestockBuyPrice(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {t('inventory.newSellingPrice')}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    inputMode="decimal"
                    value={restockSellPrice}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRestockSellPrice(val);
                      if (restockSellError && (val === '' || Number(val) > 0)) {
                        setRestockSellError('');
                      }
                    }}
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-bold ${
                      restockSellError ? 'border-red-400' : 'border-stone-300'
                    }`}
                  />
                </div>
              </div>

              {restockSellError && (
                <p className="-mt-1 text-[11px] font-semibold text-red-600">
                  {restockSellError}
                </p>
              )}

              {(() => {
                const effBuy =
                  restockBuyPrice !== ''
                    ? Number(restockBuyPrice)
                    : Number(restockItem.buying_price || 0);
                const effSell =
                  restockSellPrice !== ''
                    ? Number(restockSellPrice)
                    : Number(restockItem.selling_price || 0);
                if (effSell > 0 && effBuy > effSell) {
                  return (
                    <p className="flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>{t('inventory.lossWarning')}</span>
                    </p>
                  );
                }
                return null;
              })()}
            </div>

            <button
              type="submit"
              disabled={savingRestock}
              className="mt-4 flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-700 text-sm font-extrabold text-white disabled:opacity-60"
            >
              {savingRestock ? t('common.saving') : t('inventory.restock')}
            </button>
          </form>
        </div>
      )}

      <BarcodeScannerModal
        isOpen={showBarcodeScan}
        onScan={(code) => {
          setShowBarcodeScan(false);
          handleBarcodeLookup(code, false);
        }}
        onClose={() => setShowBarcodeScan(false)}
      />
    </div>
  );
}
