import React, { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Scale,
  ShoppingBag,
  Wallet,
  QrCode,
  BookOpen,
  Split,
  CheckCircle2,
  Share2,
  FileDown,
  UserPlus,
  X,
  ArrowRight,
  ChevronLeft,
  History,
  ChevronDown,
  ChevronUp,
  Receipt,
  RotateCcw,
  ScanBarcode,
  Volume2,
  VolumeX,
  FilePlus2,
  Clock,
} from 'lucide-react';
import LooseItemCalc from '../components/LooseItemCalc';
import UpiQrModal from '../components/UpiQrModal';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import {
  SearchInputWithVoice,
  VoiceSearchBanner,
} from '../components/SearchInputWithVoice';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import { formatINR, formatQty, isToday } from '../utils/formatters';
import { sanitizeIndianPhone, isValidIndianMobile } from '../utils/validators';
import { buildBillShareLink } from '../utils/whatsappLink';
import { downloadBillReceiptPdf } from '../utils/pdfExport';
import {
  isSpeechSupported,
  speakBillSummary,
  stopSpeaking,
} from '../utils/voiceSpeech';

function VoiceToggleButton({ enabled, onToggle, labelOn, labelOff, compact = false }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={enabled ? labelOn : labelOff}
      className={`flex items-center rounded-xl font-extrabold transition active:scale-95 ${
        compact ? 'gap-1 px-2.5 py-1 text-[11px]' : 'gap-1.5 px-2.5 py-1 text-xs'
      } ${
        enabled
          ? 'bg-emerald-100 text-emerald-800'
          : 'border border-stone-200 bg-stone-100 text-stone-600'
      }`}
    >
      {enabled ? (
        <>
          <Volume2 className="h-3.5 w-3.5" />
          <span>{labelOn}</span>
        </>
      ) : (
        <>
          <VolumeX className="h-3.5 w-3.5" />
          <span>{labelOff}</span>
        </>
      )}
    </button>
  );
}

function createNewEmptyDraft(id) {
  return {
    id,
    cart: [],
    showPaymentStep: false,
    payMode: 'cash',
    customerId: '',
    splitCash: '',
    splitUpi: '',
    splitBaki: '',
  };
}

function generateDraftId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function Billing({
  shop,
  products = [],
  customers = [],
  bills = [],
  billItems = [],
  billDrafts = [],
  activeDraftId = null,
  onSelectDraftId,
  onSaveBillDraft,
  onDeleteBillDraft,
  initialMode = null,
  onClearInitialMode,
  onCreateBill,
  onCancelBill,
  onAddScannedProduct,
  onQuickAddCustomer,
}) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');
  const [topTab, setTopTab] = useState('bill'); // 'bill' | 'history'
  const [posMobileStep, setPosMobileStep] = useState('items'); // 'items' | 'cart'
  const [localDrafts, setLocalDrafts] = useState([]);
  const [localActiveDraftId, setLocalActiveDraftId] = useState(null);
  const [pendingEmptyDraft, setPendingEmptyDraft] = useState(null);

  const drafts = onSaveBillDraft ? billDrafts : localDrafts;
  const currentDraftId = onSelectDraftId ? activeDraftId : localActiveDraftId;
  const selectDraftId = onSelectDraftId || setLocalActiveDraftId;

  const saveDraftRecord = (draft) => {
    if (onSaveBillDraft) {
      onSaveBillDraft(draft);
    } else {
      setLocalDrafts((prev) => {
        if (!draft.cart?.length) return prev.filter((d) => d.id !== draft.id);
        const nextDraft = { ...draft, updatedAt: new Date().toISOString() };
        const exists = prev.some((d) => d.id === draft.id);
        return exists ? prev.map((d) => (d.id === draft.id ? nextDraft : d)) : [nextDraft, ...prev];
      });
    }
  };

  const deleteDraftRecord = (id) => {
    if (onDeleteBillDraft) {
      onDeleteBillDraft(id);
    } else {
      setLocalDrafts((prev) => prev.filter((d) => d.id !== id));
      setLocalActiveDraftId((curr) => (curr === id ? null : curr));
    }
  };

  const activeDraft = useMemo(() => {
    if (!currentDraftId) return createNewEmptyDraft('');
    const fromStore = drafts.find((d) => d.id === currentDraftId);
    if (fromStore) return fromStore;
    if (pendingEmptyDraft && pendingEmptyDraft.id === currentDraftId) return pendingEmptyDraft;
    return createNewEmptyDraft(currentDraftId);
  }, [currentDraftId, drafts, pendingEmptyDraft]);

  const cart = activeDraft.cart;
  const showPaymentStep = activeDraft.showPaymentStep;
  const payMode = activeDraft.payMode;
  const customerId = activeDraft.customerId;
  const splitCash = activeDraft.splitCash;
  const splitUpi = activeDraft.splitUpi;
  const splitBaki = activeDraft.splitBaki;

  const updateDraft = (patchOrFn) => {
    const base = activeDraft;
    const patch = typeof patchOrFn === 'function' ? patchOrFn(base) : patchOrFn;
    const next = { ...base, ...patch, id: base.id || currentDraftId || generateDraftId() };
    if (!currentDraftId) {
      selectDraftId(next.id);
    }
    setPendingEmptyDraft(next);
    saveDraftRecord(next);
  };
  const setCart = (updater) =>
    updateDraft((prev) => ({
      cart: typeof updater === 'function' ? updater(prev.cart) : updater,
    }));
  const setShowPaymentStep = (val) => updateDraft({ showPaymentStep: val });
  const setPayMode = (val) => updateDraft({ payMode: val });
  const setCustomerId = (val) => updateDraft({ customerId: val });
  const setSplitCash = (val) => updateDraft({ splitCash: val });
  const setSplitUpi = (val) => updateDraft({ splitUpi: val });
  const setSplitBaki = (val) => updateDraft({ splitBaki: val });

  const handleStartNewBill = () => {
    const newId = generateDraftId();
    const fresh = createNewEmptyDraft(newId);
    setPendingEmptyDraft(fresh);
    selectDraftId(newId);
    setTopTab('bill');
    setPosMobileStep('items');
    setSearch('');
    setError('');
    setLastAddedName('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDraftCapsule = (draftId) => {
    setPendingEmptyDraft(null);
    selectDraftId(draftId);
    setTopTab('bill');
    setPosMobileStep('cart');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [looseProduct, setLooseProduct] = useState(null);
  const [lastAddedName, setLastAddedName] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [scanNotice, setScanNotice] = useState('');
  const [stockNotice, setStockNotice] = useState('');
  const [unknownScannedCode, setUnknownScannedCode] = useState('');
  const [showAllProducts, setShowAllProducts] = useState(false);
  const voice = useVoiceSearch({
    onResult: setSearch,
    onBeforeStart: () => {
      setScanNotice('');
      setUnknownScannedCode('');
    },
    onError: setScanNotice,
  });

  // History filter state
  const [historyFilter, setHistoryFilter] = useState('today'); // 'today' | 'week' | 'month' | 'all'
  const [historySearch, setHistorySearch] = useState('');
  const [expandedBillId, setExpandedBillId] = useState(null);
  const [cancellingBillId, setCancellingBillId] = useState(null);

  useEffect(() => {
    if (initialMode === 'history') {
      setTopTab('history');
      if (onClearInitialMode) onClearInitialMode();
    } else if (initialMode === 'pos') {
      setTopTab('bill');
      if (onClearInitialMode) onClearInitialMode();
    }
  }, [initialMode, onClearInitialMode]);

  // Payment state
  const [voiceReadoutEnabled, setVoiceReadoutEnabled] = useState(() => {
    try {
      return localStorage.getItem('gramin_bill_voice_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  const [isSpeakingBill, setIsSpeakingBill] = useState(false);
  const speechSupported = useMemo(() => isSpeechSupported(), []);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  useEffect(() => {
    if (cart.length === 0 && showPaymentStep) {
      setShowPaymentStep(false);
      stopSpeaking();
      setIsSpeakingBill(false);
    }
  }, [cart.length, showPaymentStep]);

  const speakCurrentBill = () => {
    speakBillSummary({
      cart,
      totalAmount,
      lang: i18n.language,
      onStart: () => setIsSpeakingBill(true),
      onEnd: () => setIsSpeakingBill(false),
    });
  };

  const toggleVoiceReadout = () => {
    const next = !voiceReadoutEnabled;
    setVoiceReadoutEnabled(next);
    try {
      localStorage.setItem('gramin_bill_voice_enabled', String(next));
    } catch {
      // ignore storage errors
    }
    if (!next) {
      stopSpeaking();
      setIsSpeakingBill(false);
    } else if (showPaymentStep && cart.length > 0) {
      speakBillSummary({
        cart,
        totalAmount,
        lang: i18n.language,
        onStart: () => setIsSpeakingBill(true),
        onEnd: () => setIsSpeakingBill(false),
      });
    }
  };

  const handleProceedToPayment = () => {
    setError('');
    setShowPaymentStep(true);
    if (voiceReadoutEnabled && speechSupported) {
      speakCurrentBill();
    }
  };

  // Modals
  const [showUpiModal, setShowUpiModal] = useState(false);
  const [pendingPayment, setPendingPayment] = useState(null);
  const [savedReceipt, setSavedReceipt] = useState(null);

  // Quick Add Customer Modal
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [quickCustErrors, setQuickCustErrors] = useState({ name: '', phone: '' });
  const [savingQuickCust, setSavingQuickCust] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return showAllProducts ? products : products.slice(0, 24);
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
    );
  }, [products, search, showAllProducts]);

  const totalAmount = useMemo(
    () => Number(cart.reduce((sum, item) => sum + Number(item.subtotal || 0), 0).toFixed(2)),
    [cart]
  );

  const cartMap = useMemo(
    () => new Map(cart.map((item) => [item.product_id, item])),
    [cart]
  );

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers]
  );

  const billItemsByBillId = useMemo(() => {
    const map = new Map();
    for (const item of billItems) {
      if (!map.has(item.bill_id)) map.set(item.bill_id, []);
      map.get(item.bill_id).push(item);
    }
    return map;
  }, [billItems]);

  const { historyCounts, filteredHistoryBills, historyTotal } = useMemo(() => {
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - 6);
    startOfWeek.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const todayList = bills.filter((b) => isToday(b.created_at));
    const weekList = bills.filter((b) => new Date(b.created_at) >= startOfWeek);
    const monthList = bills.filter((b) => new Date(b.created_at) >= startOfMonth);

    const baseList =
      historyFilter === 'today'
        ? todayList
        : historyFilter === 'week'
        ? weekList
        : historyFilter === 'month'
        ? monthList
        : bills;

    const q = historySearch.trim().toLowerCase();
    const searched = q
      ? baseList.filter((b) => {
          const cust = b.customer_id ? customerMap.get(b.customer_id) : null;
          const label = cust ? `${cust.name} ${cust.phone}` : 'walk-in customer';
          return label.toLowerCase().includes(q);
        })
      : baseList;

    const total = searched.reduce((s, b) => s + Number(b.total_amount || 0), 0);

    return {
      historyCounts: {
        today: todayList.length,
        week: weekList.length,
        month: monthList.length,
        all: bills.length,
      },
      filteredHistoryBills: searched,
      historyTotal: total,
    };
  }, [bills, historyFilter, historySearch, customerMap]);

  const handleTapProduct = (product) => {
    setScanNotice('');
    const isLoose = product.unit === 'kg' || product.unit === 'L';
    if (isLoose) {
      setLooseProduct(product);
      return;
    }
    addOrMergeCartItem({
      product,
      qty: 1,
      unit_price: Number(product.selling_price),
      subtotal: Number(product.selling_price),
    });
  };

  const handleBarcodeScanned = (code) => {
    setShowScanner(false);
    const cleanCode = String(code || '').trim();
    const matched = products.find((p) => p.barcode && p.barcode.trim() === cleanCode);
    if (matched) {
      setUnknownScannedCode('');
      handleTapProduct(matched);
    } else {
      setUnknownScannedCode(cleanCode);
      setScanNotice(t('billing.barcodeNotFound', { code: cleanCode }));
    }
  };

  const addOrMergeCartItem = ({ product, qty, unit_price, subtotal }) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product_id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        const newQty = Number((next[idx].qty + qty).toFixed(3));
        next[idx] = {
          ...next[idx],
          qty: newQty,
          unit_price,
          subtotal: Number((newQty * unit_price).toFixed(2)),
        };
        return next;
      }
      return [
        ...prev,
        {
          product_id: product.id,
          product_name: product.name,
          unit: product.unit,
          qty,
          unit_price,
          subtotal,
          productRef: product,
        },
      ];
    });
    if (Number(product.stock_qty || 0) <= 0) {
      setStockNotice(t('billing.outOfStockAddedWarning', { name: product.name }));
    } else {
      setStockNotice('');
    }
    setLooseProduct(null);
    setError('');
    setLastAddedName(product.name);
  };

  const adjustCartQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product_id !== productId) return item;
          const step = item.unit === 'kg' || item.unit === 'L' ? 0.25 : 1;
          const nextQty = Number((item.qty + delta * step).toFixed(3));
          if (nextQty <= 0) return null;
          return {
            ...item,
            qty: nextQty,
            subtotal: Number((nextQty * item.unit_price).toFixed(2)),
          };
        })
        .filter(Boolean)
    );
  };

  const removeCartItem = (productId) => {
    setCart((prev) => prev.filter((item) => item.product_id !== productId));
  };

  const computePaymentAmounts = () => {
    if (payMode === 'cash') {
      return { cashPaid: totalAmount, upiPaid: 0, bakiAmount: 0 };
    }
    if (payMode === 'upi') {
      return { cashPaid: 0, upiPaid: totalAmount, bakiAmount: 0 };
    }
    if (payMode === 'baki') {
      return { cashPaid: 0, upiPaid: 0, bakiAmount: totalAmount };
    }
    return {
      cashPaid: Number(parseFloat(splitCash || 0).toFixed(2)),
      upiPaid: Number(parseFloat(splitUpi || 0).toFixed(2)),
      bakiAmount: Number(parseFloat(splitBaki || 0).toFixed(2)),
    };
  };

  const handleCheckout = async () => {
    setError('');
    if (cart.length === 0) return;

    const payment = computePaymentAmounts();
    const sum = Number((payment.cashPaid + payment.upiPaid + payment.bakiAmount).toFixed(2));

    if (payMode === 'split' && Math.abs(sum - totalAmount) > 0.01) {
      setError(t('billing.splitMismatch', { total: totalAmount.toFixed(2) }));
      return;
    }

    const actualCustomerId = customerId && customerId !== 'walk_in' ? customerId : null;
    if (payment.bakiAmount > 0 && !actualCustomerId) {
      setError(t('billing.customerRequiredForBaki'));
      return;
    }

    if (payment.upiPaid > 0) {
      setPendingPayment(payment);
      setShowUpiModal(true);
      return;
    }

    await finalizeBill(payment);
  };

  const finalizeBill = async (payment) => {
    setSaving(true);
    try {
      const actualCustomerId = customerId && customerId !== 'walk_in' ? customerId : null;
      const result = await onCreateBill({
        customerId: actualCustomerId,
        cashPaid: payment.cashPaid,
        upiPaid: payment.upiPaid,
        bakiAmount: payment.bakiAmount,
        items: cart.map((c) => ({
          product_id: c.product_id,
          product_name: c.product_name,
          qty: c.qty,
          unit_price: c.unit_price,
        })),
      });

      const selectedCustomer = actualCustomerId
        ? customers.find((c) => c.id === actualCustomerId) || null
        : null;
      setSavedReceipt({
        bill: result.bill,
        items: result.items,
        customer: selectedCustomer,
      });
      setShowUpiModal(false);
      setPendingPayment(null);
      stopSpeaking();
      setIsSpeakingBill(false);
      if (currentDraftId) {
        deleteDraftRecord(currentDraftId);
      }
      setPendingEmptyDraft(null);
      selectDraftId(null);
      setPosMobileStep('items');
      setLastAddedName('');
    } catch (err) {
      setError(err.message || 'Failed to save bill');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickCustomerSave = async (e) => {
    e.preventDefault();
    if (savingQuickCust) return;
    const nextErrors = {
      name: !newCustName.trim() ? t('khata.customerNameRequired') : '',
      phone: !isValidIndianMobile(newCustPhone) ? t('auth.invalidMobile') : '',
    };
    setQuickCustErrors(nextErrors);
    if (nextErrors.name || nextErrors.phone) return;

    setSavingQuickCust(true);
    try {
      const created = await onQuickAddCustomer({
        name: newCustName.trim(),
        phone: newCustPhone.trim(),
        address: '',
        current_baki: 0,
      });
      if (created?.id) {
        setCustomerId(created.id);
      }
      setNewCustName('');
      setNewCustPhone('');
      setQuickCustErrors({ name: '', phone: '' });
      setShowAddCustomer(false);
      setError('');
    } catch (err) {
      setQuickCustErrors((prev) => ({
        ...prev,
        phone: err?.message || 'Could not save customer',
      }));
    } finally {
      setSavingQuickCust(false);
    }
  };

  // Post-bill success screen
  if (savedReceipt) {
    const waUrl = buildBillShareLink({
      phone: savedReceipt.customer?.phone || '',
      shopName: shop?.shop_name,
      bill: savedReceipt.bill,
      items: savedReceipt.items,
      upiId: shop?.upi_id,
      lang: i18n.language,
    });

    return (
      <div className="mx-auto max-w-lg py-6">
        <div className="rounded-3xl bg-white p-6 text-center shadow-card">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h2 className="mt-3 text-xl font-extrabold text-stone-900">{t('billing.billSaved')}</h2>
          <p className="mt-1 text-3xl font-extrabold text-emerald-700">
            {formatINR(savedReceipt.bill.total_amount, 2)}
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-stone-50 p-3 text-xs">
            <div>
              <p className="text-stone-500">{t('billing.cash')}</p>
              <p className="font-bold text-stone-800">{formatINR(savedReceipt.bill.cash_paid)}</p>
            </div>
            <div>
              <p className="text-stone-500">{t('billing.upi')}</p>
              <p className="font-bold text-stone-800">{formatINR(savedReceipt.bill.upi_paid)}</p>
            </div>
            <div>
              <p className="text-stone-500">{t('billing.baki')}</p>
              <p className="font-bold text-red-600">{formatINR(savedReceipt.bill.baki_amount)}</p>
            </div>
          </div>

          <div className="mt-6 space-y-3">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.98]"
            >
              <Share2 className="h-5 w-5" />
              <span>{t('billing.shareWhatsApp')}</span>
            </a>

            <button
              type="button"
              onClick={() => downloadBillReceiptPdf({ shop, ...savedReceipt })}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-stone-200 bg-white px-4 py-3 text-sm font-bold text-stone-800 active:scale-[0.98]"
            >
              <FileDown className="h-5 w-5 text-emerald-700" />
              <span>{t('billing.downloadPdf')}</span>
            </button>

            <button
              type="button"
              onClick={() => setSavedReceipt(null)}
              className="flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-amber-400 px-4 py-3 text-base font-extrabold text-amber-950 active:scale-[0.98]"
            >
              {t('billing.nextBill')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isEditingBill = topTab === 'bill' && Boolean(currentDraftId);
  const activeCustomerObj =
    customerId && customerId !== 'walk_in' ? customerMap.get(customerId) : null;

  return (
    <div className="pb-24">
      {/* Unified 2-Tab Switcher (Bill & History) for Mobile & Desktop */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="grid w-full max-w-sm grid-cols-2 gap-1.5 rounded-2xl bg-stone-200/80 p-1">
          <button
            type="button"
            onClick={() => {
              setTopTab('bill');
              selectDraftId(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
              topTab === 'bill'
                ? 'bg-white text-emerald-800 shadow-sm'
                : 'text-stone-600'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {t('billing.tabBill', { count: drafts.length })}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTopTab('history');
              selectDraftId(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
              topTab === 'history'
                ? 'bg-white text-emerald-800 shadow-sm'
                : 'text-stone-600'
            }`}
          >
            <History className="h-3.5 w-3.5 shrink-0" />
            <span>{t('billing.tabHistory', { count: historyCounts.today })}</span>
          </button>
        </div>

        {isEditingBill && (
          <button
            type="button"
            onClick={() => selectDraftId(null)}
            className="hidden sm:flex shrink-0 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-extrabold text-stone-700 shadow-sm hover:bg-stone-50 active:scale-95"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>{t('billing.backToDrafts')}</span>
          </button>
        )}
      </div>

      {/* Bill Tab Home: Saved Draft Capsules + Floating Round Icon New Bill Button */}
      {topTab === 'bill' && !currentDraftId && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-stone-500">
              {t('billing.draftsTitle', { count: drafts.length })}
            </h2>
          </div>

          {drafts.length === 0 ? (
            <div className="rounded-3xl bg-white p-8 text-center shadow-card">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                <Receipt className="h-7 w-7" />
              </div>
              <p className="mt-3 text-xs font-semibold text-stone-500">
                {t('billing.noDrafts')}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {drafts.map((draft, idx) => {
                const draftCust =
                  draft.customerId && draft.customerId !== 'walk_in'
                    ? customerMap.get(draft.customerId)
                    : null;
                const draftTotal = (draft.cart || []).reduce(
                  (sum, it) => sum + Number(it.subtotal || 0),
                  0
                );
                const itemNamesPreview = (draft.cart || [])
                  .slice(0, 2)
                  .map((it) => it.product_name)
                  .join(', ');
                const extraCount = Math.max(0, (draft.cart || []).length - 2);
                const title = draftCust
                  ? draftCust.name
                  : t('billing.draftLabel', { num: drafts.length - idx });

                return (
                  <div
                    key={draft.id}
                    className="group flex items-center justify-between gap-2 rounded-full border border-emerald-200 bg-white py-2 pl-3 pr-2 shadow-card transition hover:border-emerald-400 sm:min-w-[300px]"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenDraftCapsule(draft.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left active:scale-[0.99]"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                        <Receipt className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-extrabold text-stone-900">
                            {title}
                          </span>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            {t('billing.itemsCount', { count: (draft.cart || []).length })}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-stone-500">
                          {itemNamesPreview}
                          {extraCount > 0 ? ` +${extraCount}` : ''}
                          {draft.updatedAt && (
                            <span className="ml-1.5 inline-flex items-center gap-0.5 text-stone-400">
                              • <Clock className="inline h-2.5 w-2.5" />{' '}
                              {new Date(draft.updatedAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </p>
                      </div>
                      <span className="shrink-0 pr-1 text-sm font-extrabold text-emerald-700">
                        {formatINR(draftTotal, 2)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(t('billing.confirmDeleteDraft'))) {
                          deleteDraftRecord(draft.id);
                        }
                      }}
                      aria-label={t('common.delete')}
                      title={t('common.delete')}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500 hover:bg-red-100 hover:text-red-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Active POS Bill Editor (Opened via New Bill button or clicking a Draft Capsule) */}
      {isEditingBill && (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Left Side: Search & Product Catalog */}
        <div className={`space-y-4 lg:col-span-7 ${posMobileStep === 'items' ? 'block' : 'hidden lg:block'}`}>
          {/* Mobile Back-to-Bill / Drafts Header */}
          <div className="flex items-center justify-between lg:hidden">
            <button
              type="button"
              onClick={() => {
                if (cart.length > 0) {
                  setPosMobileStep('cart');
                } else {
                  selectDraftId(null);
                }
              }}
              className="flex items-center gap-1.5 rounded-xl bg-stone-200/80 px-3 py-1.5 text-xs font-extrabold text-stone-800 active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>{cart.length > 0 ? t('billing.backToBill') : t('billing.backToDrafts')}</span>
            </button>
            <div className="flex items-center gap-2">
              {activeCustomerObj && (
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-900">
                  {activeCustomerObj.name}
                </span>
              )}
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                {t('billing.itemsCount', { count: cart.length })}
              </span>
            </div>
          </div>

          {/* Search Bar + Mic (Voice Search) + Camera Barcode Scan Button */}
          <div className="flex gap-2">
            <SearchInputWithVoice
              value={search}
              onChange={(val) => {
                setSearch(val);
                if (scanNotice) setScanNotice('');
              }}
              placeholder={t('billing.searchPlaceholder')}
              iconSize="lg"
              inputClassName="shadow-sm focus:ring-2 focus:ring-emerald-200"
              voice={voice}
            />

            <button
              type="button"
              onClick={() => {
                setScanNotice('');
                setShowScanner(true);
              }}
              className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-amber-400 px-3.5 py-3 text-xs font-extrabold text-amber-950 shadow-sm hover:bg-amber-300 active:scale-95"
            >
              <ScanBarcode className="h-5 w-5" />
              <span>{t('billing.scanBarcode')}</span>
            </button>
          </div>

          <VoiceSearchBanner
            isListening={voice.isListening}
            listeningLabel={t('billing.voiceListening')}
          />

          {scanNotice && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
              <span>{scanNotice}</span>
              {unknownScannedCode && onAddScannedProduct && (
                <button
                  type="button"
                  onClick={() => {
                    const codeToPass = unknownScannedCode;
                    setScanNotice('');
                    setUnknownScannedCode('');
                    onAddScannedProduct(codeToPass);
                  }}
                  className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-extrabold text-white active:scale-95"
                >
                  {t('billing.addScannedToStock')}
                </button>
              )}
            </div>
          )}

          {stockNotice && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
              <span>{stockNotice}</span>
              <button
                type="button"
                onClick={() => setStockNotice('')}
                className="rounded-md p-0.5 hover:bg-red-100"
                aria-label="Dismiss warning"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-xs text-stone-400 shadow-sm">
              {t('inventory.noProducts')}
            </div>
          ) : (
            <>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {filteredProducts.map((product) => {
                const isLoose = product.unit === 'kg' || product.unit === 'L';
                const outOfStock = Number(product.stock_qty) <= 0;
                const inCart = cartMap.get(product.id);

                return (
                  <div
                    key={product.id}
                    className={`flex flex-col justify-between rounded-2xl border p-3 shadow-sm transition ${
                      inCart
                        ? 'border-emerald-500 bg-emerald-50/40 ring-1 ring-emerald-200'
                        : 'border-stone-200 bg-white hover:border-emerald-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleTapProduct(product)}
                      className="text-left active:scale-[0.98]"
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="flex items-start gap-2 min-w-0">
                          {product.image_url && (
                            <img
                              src={product.image_url}
                              alt={product.name}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 rounded-lg border border-stone-200 object-cover"
                            />
                          )}
                          <p className="line-clamp-2 text-xs sm:text-sm font-bold leading-snug text-stone-900">
                            {product.name}
                          </p>
                        </div>
                        {isLoose && (
                          <span className="shrink-0 rounded-md bg-amber-100 p-1 text-amber-700">
                            <Scale className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-1">
                        <p className="text-base font-extrabold text-emerald-700">
                          {formatINR(product.selling_price)}
                          <span className="text-[11px] font-medium text-stone-500">/{product.unit}</span>
                        </p>
                        {inCart && (
                          <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-extrabold text-white">
                            ✓ {formatQty(inCart.qty, product.unit)}
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="mt-2 flex items-center justify-between border-t border-stone-100 pt-2">
                      <span
                        className={`text-[10px] font-semibold ${
                          outOfStock ? 'text-red-600' : 'text-stone-500'
                        }`}
                      >
                        {outOfStock
                          ? t('billing.outOfStock')
                          : t('billing.inStock', { qty: formatQty(product.stock_qty), unit: product.unit })}
                      </span>
                      <button
                        type="button"
                        onClick={() => setLooseProduct(product)}
                        title={t('billing.looseCalcTitle')}
                        className="rounded-lg bg-stone-100 px-2 py-1 text-[10px] font-bold text-stone-700 hover:bg-emerald-100 hover:text-emerald-800"
                      >
                        {isLoose ? 'g / ₹' : 'Qty'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {!search.trim() && !showAllProducts && products.length > 24 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-2.5 text-xs">
                <span className="font-medium text-stone-600">
                  {t('billing.showingLimitedItems', { shown: 24, total: products.length })}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllProducts(true)}
                  className="rounded-xl bg-emerald-50 px-3 py-1 font-extrabold text-emerald-700 hover:bg-emerald-100"
                >
                  {t('billing.showAllItems', { total: products.length })}
                </button>
              </div>
            )}
            </>
          )}
        </div>

        {/* Right Side: Cart & Checkout (Sticky on Desktop, Dedicated View on Mobile) */}
        <section
          className={`rounded-3xl bg-white p-4 sm:p-5 shadow-card lg:col-span-5 lg:sticky lg:top-20 ${
            posMobileStep === 'cart' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => selectDraftId(null)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-stone-100 text-stone-700 lg:hidden"
                aria-label={t('billing.backToDrafts')}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <ShoppingBag className="h-5 w-5 text-emerald-700" />
              <h2 className="text-sm font-extrabold text-stone-900">{t('billing.cart')}</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPosMobileStep('items')}
                className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900 lg:hidden"
              >
                {t('billing.addMoreItems')}
              </button>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setIsSpeakingBill(false);
                    if (currentDraftId) {
                      deleteDraftRecord(currentDraftId);
                    }
                    setPendingEmptyDraft(null);
                    setLastAddedName('');
                    setError('');
                  }}
                  className="rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-600 hover:bg-red-100"
                >
                  {t('billing.clearCart')}
                </button>
              )}
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                {t('billing.itemsCount', { count: cart.length })}
              </span>
            </div>
          </div>

        {cart.length === 0 ? (
          <p className="py-6 text-center text-xs text-stone-400">{t('billing.emptyCart')}</p>
        ) : (
          <>
            <div className="divide-y divide-stone-100">
              {cart.map((item) => (
                <div key={item.product_id} className="flex items-center justify-between gap-2 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-stone-900">{item.product_name}</p>
                    <p className="text-[11px] text-stone-500">
                      {formatQty(item.qty, item.unit)} × {formatINR(item.unit_price)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => adjustCartQty(item.product_id, -1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100 text-stone-700 active:scale-95"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[44px] text-center text-xs font-bold text-stone-900">
                      {formatINR(item.subtotal)}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustCartQty(item.product_id, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 active:scale-95"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCartItem(item.product_id)}
                      className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Total */}
            <div className="mt-2 flex items-center justify-between rounded-2xl bg-emerald-50 px-4 py-3">
              <span className="text-sm font-bold text-emerald-900">{t('billing.total')}</span>
              <span className="text-2xl font-extrabold text-emerald-800">
                {formatINR(totalAmount, 2)}
              </span>
            </div>

            {/* Customer Selector (available immediately so drafts can be tagged by customer) */}
            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-bold text-stone-600">
                  {t('billing.selectCustomer')}
                </label>
                <button
                  type="button"
                  onClick={() => setShowAddCustomer(true)}
                  className="flex items-center gap-1 text-xs font-bold text-emerald-700"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{t('billing.addCustomerQuick')}</span>
                </button>
              </div>
              <select
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setError('');
                }}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-semibold text-stone-800 focus:border-emerald-600 focus:outline-none"
              >
                <option value="" disabled hidden>
                  {t('billing.chooseCustomer')}
                </option>
                <option value="walk_in">{t('dashboard.walkIn')}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone}) {Number(c.current_baki) > 0 ? `- Baki ₹${c.current_baki}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Step 1: Proceed to Payment + Voice Toggle OR Step 2: Payment Modes & Save */}
            {!showPaymentStep ? (
              <div className="mt-4 space-y-2.5">
                {speechSupported && (
                  <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2">
                    <span className="text-xs font-bold text-stone-600">
                      {t('billing.voiceSummaryLabel')}
                    </span>
                    <VoiceToggleButton
                      enabled={voiceReadoutEnabled}
                      onToggle={toggleVoiceReadout}
                      labelOn={t('billing.voiceOn')}
                      labelOff={t('billing.voiceOff')}
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleProceedToPayment}
                  className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3.5 text-base font-extrabold text-white shadow-md hover:bg-emerald-800 active:scale-[0.98]"
                >
                  <span>{t('billing.proceedToPayment')}</span>
                  <ArrowRight className="h-5 w-5" />
                </button>
              </div>
            ) : (
              <>
                {/* Payment Modes Header + Voice On/Off & Replay Controls */}
                <div className="mt-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-stone-600">{t('billing.paymentMode')}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowPaymentStep(false);
                          stopSpeaking();
                          setIsSpeakingBill(false);
                        }}
                        className="rounded-lg bg-stone-100 px-2 py-0.5 text-[11px] font-bold text-stone-600 hover:bg-stone-200"
                      >
                        {t('billing.hidePayment')}
                      </button>
                    </div>

                    {speechSupported && (
                      <div className="flex items-center gap-1.5">
                        {voiceReadoutEnabled && (
                          <button
                            type="button"
                            onClick={
                              isSpeakingBill
                                ? () => {
                                    stopSpeaking();
                                    setIsSpeakingBill(false);
                                  }
                                : speakCurrentBill
                            }
                            className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-extrabold transition active:scale-95 ${
                              isSpeakingBill
                                ? 'animate-pulse bg-amber-100 text-amber-900'
                                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            <span>
                              {isSpeakingBill
                                ? t('billing.speakingNow')
                                : t('billing.speakAgain')}
                            </span>
                          </button>
                        )}
                        <VoiceToggleButton
                          enabled={voiceReadoutEnabled}
                          onToggle={toggleVoiceReadout}
                          labelOn={t('billing.voiceOn')}
                          labelOff={t('billing.voiceOff')}
                          compact
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                {[
                  { id: 'cash', label: t('billing.cash'), icon: Wallet },
                  { id: 'upi', label: t('billing.upi'), icon: QrCode },
                  { id: 'baki', label: t('billing.baki'), icon: BookOpen },
                  { id: 'split', label: t('billing.split'), icon: Split },
                ].map((mode) => {
                  const Icon = mode.icon;
                  const active = payMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setError('');
                        if (mode.id === 'split') {
                          updateDraft({
                            payMode: mode.id,
                            splitCash: String(Math.floor(totalAmount / 2)),
                            splitUpi: '0',
                            splitBaki: String((totalAmount - Math.floor(totalAmount / 2)).toFixed(2)),
                          });
                        } else {
                          setPayMode(mode.id);
                        }
                      }}
                      className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-1 py-2 text-[11px] font-bold transition ${
                        active
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                          : 'border-stone-200 bg-white text-stone-600'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Split Inputs */}
            {payMode === 'split' && (() => {
              const splitEntered = Number(
                (
                  parseFloat(splitCash || 0) +
                  parseFloat(splitUpi || 0) +
                  parseFloat(splitBaki || 0)
                ).toFixed(2)
              );
              const splitDiff = Number((totalAmount - splitEntered).toFixed(2));
              const isMatched = Math.abs(splitDiff) <= 0.01;

              return (
                <div className="mt-3 rounded-2xl bg-stone-50 p-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-stone-600">
                        {t('billing.cashAmount')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={splitCash}
                        onChange={(e) => {
                          if (Number(e.target.value) < 0) return;
                          setSplitCash(e.target.value);
                        }}
                        className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-stone-600">
                        {t('billing.upiAmount')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={splitUpi}
                        onChange={(e) => {
                          if (Number(e.target.value) < 0) return;
                          setSplitUpi(e.target.value);
                        }}
                        className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-red-700">
                        {t('billing.bakiAmount')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={splitBaki}
                        onChange={(e) => {
                          if (Number(e.target.value) < 0) return;
                          setSplitBaki(e.target.value);
                        }}
                        className="w-full rounded-xl border border-red-300 bg-white px-2.5 py-2 text-sm font-bold text-red-700"
                      />
                    </div>
                  </div>
                  <p
                    className={`mt-2 text-[11px] font-bold ${
                      isMatched
                        ? 'text-emerald-700'
                        : splitDiff > 0
                        ? 'text-amber-700'
                        : 'text-red-600'
                    }`}
                  >
                    {isMatched
                      ? `✓ ${t('billing.splitMatched')}`
                      : splitDiff > 0
                      ? t('billing.splitRemaining', { amount: splitDiff.toFixed(2) })
                      : t('billing.splitOver', { amount: Math.abs(splitDiff).toFixed(2) })}
                  </p>
                </div>
              );
            })()}

            {error && (
              <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={handleCheckout}
              className="mt-4 flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3.5 text-base font-extrabold text-white shadow-md hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-60"
            >
              {payMode === 'upi' || (payMode === 'split' && Number(splitUpi) > 0) ? (
                <>
                  <QrCode className="h-5 w-5" />
                  <span>{t('billing.showUpiQr')}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-5 w-5" />
                  <span>{t('billing.saveBill')}</span>
                </>
              )}
            </button>
              </>
            )}
          </>
        )}
      </section>
      </div>
      )}

      {/* Bill History Section */}
      {topTab === 'history' && (
        <section className="space-y-4">
          {/* Period Filter Pills + Summary */}
          <div className="flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: 'today', label: t('billing.historyToday', { count: historyCounts.today }) },
                { id: 'week', label: t('billing.historyWeek', { count: historyCounts.week }) },
                { id: 'month', label: t('billing.historyMonth', { count: historyCounts.month }) },
                { id: 'all', label: t('billing.historyAll', { count: historyCounts.all }) },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setHistoryFilter(pill.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    historyFilter === pill.id
                      ? 'bg-emerald-700 text-white'
                      : 'border border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <span className="text-xs font-semibold text-stone-500">
                {t('billing.historyBillsCount', { count: filteredHistoryBills.length })}
              </span>
              <span className="rounded-xl bg-emerald-50 px-3 py-1 text-sm font-extrabold text-emerald-800">
                {formatINR(historyTotal, 2)}
              </span>
            </div>
          </div>

          {/* Search by Customer */}
          <div className="relative md:max-w-md">
            <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-stone-400" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder={t('billing.historySearch')}
              className="w-full rounded-2xl border border-stone-300 bg-white py-2.5 pl-10 pr-4 text-sm font-medium focus:border-emerald-600 focus:outline-none"
            />
          </div>

          {/* History List */}
          {filteredHistoryBills.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-xs text-stone-400 shadow-sm">
              {t('billing.historyEmpty')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {filteredHistoryBills.map((bill) => {
                const cust = bill.customer_id ? customerMap.get(bill.customer_id) : null;
                const itemsForBill = billItemsByBillId.get(bill.id) || [];
                const isExpanded = expandedBillId === bill.id;
                const waUrl = buildBillShareLink({
                  phone: cust?.phone || '',
                  shopName: shop?.shop_name,
                  bill,
                  items: itemsForBill,
                  upiId: shop?.upi_id,
                  lang: i18n.language,
                });

                return (
                  <div
                    key={bill.id}
                    className="rounded-2xl bg-white p-4 shadow-card transition"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedBillId(isExpanded ? null : bill.id)}
                      className="flex w-full items-start justify-between gap-2 text-left"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                          <Receipt className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-stone-900">
                            {cust ? cust.name : t('dashboard.walkIn')}
                          </p>
                          <p className="text-[11px] text-stone-500">
                            {new Date(bill.created_at).toLocaleString([], {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-base font-extrabold text-emerald-800">
                          {formatINR(bill.total_amount, 2)}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4 text-stone-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-stone-400" />
                        )}
                      </div>
                    </button>

                    {/* Payment Mode Badges */}
                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px] font-bold">
                      {Number(bill.cash_paid) > 0 && (
                        <span className="rounded-md bg-stone-100 px-2 py-0.5 text-stone-700">
                          {t('billing.cash')}: {formatINR(bill.cash_paid)}
                        </span>
                      )}
                      {Number(bill.upi_paid) > 0 && (
                        <span className="rounded-md bg-sky-50 px-2 py-0.5 text-sky-700">
                          {t('billing.upi')}: {formatINR(bill.upi_paid)}
                        </span>
                      )}
                      {Number(bill.baki_amount) > 0 && (
                        <span className="rounded-md bg-red-100 px-2 py-0.5 text-red-700">
                          {t('billing.baki')}: {formatINR(bill.baki_amount)}
                        </span>
                      )}
                    </div>

                    {/* Expanded Bill Items + Actions */}
                    {isExpanded && (
                      <div className="mt-3 border-t border-stone-100 pt-3">
                        {itemsForBill.length > 0 ? (
                          <div className="space-y-1.5">
                            {itemsForBill.map((it) => (
                              <div
                                key={it.id}
                                className="flex items-center justify-between text-xs text-stone-700"
                              >
                                <span className="truncate pr-2">
                                  {it.product_name} ({formatQty(it.qty)} × {formatINR(it.unit_price)})
                                </span>
                                <span className="shrink-0 font-bold">
                                  {formatINR(it.subtotal, 2)}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-stone-400">{t('billing.noCachedItems')}</p>
                        )}

                        <div className="mt-3 grid grid-cols-3 gap-2">
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-emerald-600 px-2 py-1.5 text-[11px] font-bold text-white active:scale-95"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            <span>WhatsApp</span>
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              downloadBillReceiptPdf({
                                shop,
                                bill,
                                items: itemsForBill,
                                customer: cust,
                              })
                            }
                            className="flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-stone-300 bg-white px-2 py-1.5 text-[11px] font-bold text-stone-700 active:scale-95"
                          >
                            <FileDown className="h-3.5 w-3.5 text-emerald-700" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            disabled={cancellingBillId === bill.id}
                            onClick={async () => {
                              if (!onCancelBill || !window.confirm(t('billing.confirmCancelBill'))) {
                                return;
                              }
                              setCancellingBillId(bill.id);
                              try {
                                await onCancelBill(bill, itemsForBill);
                                setExpandedBillId(null);
                              } finally {
                                setCancellingBillId(null);
                              }
                            }}
                            className="flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100 active:scale-95 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span className="truncate">
                              {cancellingBillId === bill.id
                                ? t('billing.cancellingBill')
                                : t('billing.cancelBill')}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Floating Round Icon New Bill Button (Both Mobile & Desktop on Bill Drafts View) */}
      {topTab === 'bill' && !currentDraftId && (
        <div className="fixed bottom-[76px] right-4 md:bottom-7 md:right-8 z-30">
          <button
            type="button"
            onClick={handleStartNewBill}
            aria-label={t('billing.newBillBtn')}
            className="group flex flex-col items-center gap-1 active:scale-95"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-700 text-white shadow-2xl ring-4 ring-emerald-400/35 transition group-hover:bg-emerald-800">
              <FilePlus2 className="h-6 w-6 text-amber-300" />
            </span>
            <span className="rounded-full bg-stone-900/90 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow">
              {t('billing.newBillBtn')}
            </span>
          </button>
        </div>
      )}

      {/* Sticky Floating Mobile Cart Bar (always visible while adding items on mobile) */}
      {isEditingBill && posMobileStep === 'items' && cart.length > 0 && (
        <div className="fixed bottom-[70px] inset-x-3 z-30 lg:hidden">
          <button
            type="button"
            onClick={() => {
              setPosMobileStep('cart');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex w-full items-center justify-between rounded-2xl bg-emerald-800 px-4 py-3 text-white shadow-xl ring-2 ring-emerald-400/40 active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5 text-left">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700">
                <ShoppingBag className="h-5 w-5 text-amber-300" />
              </div>
              <div>
                <p className="text-xs font-extrabold">
                  {t('billing.itemsCount', { count: cart.length })} •{' '}
                  <span className="text-amber-300">{formatINR(totalAmount, 2)}</span>
                </p>
                {lastAddedName && (
                  <p className="max-w-[165px] truncate text-[10px] text-emerald-100">
                    {t('billing.addedPrefix', { name: lastAddedName })}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-amber-950">
              <span>{t('billing.viewBill')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </div>
          </button>
        </div>
      )}

      {/* Loose-Item Calculator Modal */}
      <LooseItemCalc
        product={looseProduct}
        onAdd={addOrMergeCartItem}
        onClose={() => setLooseProduct(null)}
      />

      {/* Rear Camera Barcode Scanner Modal */}
      <BarcodeScannerModal
        isOpen={showScanner}
        onScan={handleBarcodeScanned}
        onClose={() => setShowScanner(false)}
      />

      {/* Dynamic UPI QR Modal */}
      <UpiQrModal
        isOpen={showUpiModal}
        amount={pendingPayment?.upiPaid || 0}
        shop={shop}
        saving={saving}
        onConfirmPaid={() => pendingPayment && finalizeBill(pendingPayment)}
        onCancel={() => {
          setShowUpiModal(false);
          setPendingPayment(null);
        }}
      />

      {/* Quick Add Customer Modal */}
      {showAddCustomer && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4">
          <form
            noValidate
            onSubmit={handleQuickCustomerSave}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h3 className="text-base font-bold text-stone-900">
                {t('billing.addCustomerQuick')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setQuickCustErrors({ name: '', phone: '' });
                  setShowAddCustomer(false);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <input
                  required
                  type="text"
                  value={newCustName}
                  onChange={(e) => {
                    setNewCustName(e.target.value);
                    if (quickCustErrors.name) {
                      setQuickCustErrors((prev) => ({ ...prev, name: '' }));
                    }
                  }}
                  placeholder={t('khata.customerName')}
                  className={`w-full rounded-xl border px-3.5 py-3 text-sm font-medium ${
                    quickCustErrors.name ? 'border-red-400' : 'border-stone-300'
                  }`}
                />
                {quickCustErrors.name && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">
                    {quickCustErrors.name}
                  </p>
                )}
              </div>
              <div>
                <input
                  required
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={newCustPhone}
                  onChange={(e) => {
                    const clean = sanitizeIndianPhone(e.target.value);
                    setNewCustPhone(clean);
                    if (quickCustErrors.phone && isValidIndianMobile(clean)) {
                      setQuickCustErrors((prev) => ({ ...prev, phone: '' }));
                    }
                  }}
                  placeholder={t('khata.customerPhone')}
                  className={`w-full rounded-xl border px-3.5 py-3 text-sm font-medium ${
                    quickCustErrors.phone ? 'border-red-400' : 'border-stone-300'
                  }`}
                />
                {quickCustErrors.phone && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">
                    {quickCustErrors.phone}
                  </p>
                )}
              </div>
            </div>
            <button
              type="submit"
              disabled={savingQuickCust}
              className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-emerald-700 text-sm font-bold text-white disabled:opacity-60"
            >
              {savingQuickCust ? t('common.saving') : t('khata.saveCustomer')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
