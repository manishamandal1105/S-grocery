import React, { useState, useMemo } from 'react';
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
} from 'lucide-react';
import LooseItemCalc from '../components/LooseItemCalc';
import UpiQrModal from '../components/UpiQrModal';
import { formatINR, formatQty } from '../utils/formatters';
import { buildBillShareLink } from '../utils/whatsappLink';
import { downloadBillReceiptPdf } from '../utils/pdfExport';

export default function Billing({
  shop,
  products = [],
  customers = [],
  onCreateBill,
  onQuickAddCustomer,
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [looseProduct, setLooseProduct] = useState(null);

  // Payment state
  const [payMode, setPayMode] = useState('cash'); // 'cash' | 'upi' | 'baki' | 'split'
  const [customerId, setCustomerId] = useState('');
  const [splitCash, setSplitCash] = useState('');
  const [splitUpi, setSplitUpi] = useState('');
  const [splitBaki, setSplitBaki] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Modals
  const [showUpiModal, setShowUpiModal] = useState(false);
  const [pendingPayment, setPendingPayment] = useState(null);
  const [savedReceipt, setSavedReceipt] = useState(null);

  // Quick Add Customer Modal
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products.slice(0, 24);
    return products.filter((p) => p.name.toLowerCase().includes(q));
  }, [products, search]);

  const totalAmount = useMemo(
    () => Number(cart.reduce((sum, item) => sum + Number(item.subtotal || 0), 0).toFixed(2)),
    [cart]
  );

  const handleTapProduct = (product) => {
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

  const addOrMergeCartItem = ({ product, qty, unit_price, subtotal }) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product_id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        const newQty = Number((next[idx].qty + qty).toFixed(3));
        next[idx] = {
          ...next[idx],
          qty: newQty,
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
    setLooseProduct(null);
    setError('');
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

    if (payMode === 'split' && Math.abs(sum - totalAmount) > 0.5) {
      setError(t('billing.splitMismatch', { total: totalAmount.toFixed(2) }));
      return;
    }

    if (payment.bakiAmount > 0 && !customerId) {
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
      const result = await onCreateBill({
        customerId: customerId || null,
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

      const selectedCustomer = customers.find((c) => c.id === customerId) || null;
      setSavedReceipt({
        bill: result.bill,
        items: result.items,
        customer: selectedCustomer,
      });
      setShowUpiModal(false);
      setPendingPayment(null);
      setCart([]);
      setSplitCash('');
      setSplitUpi('');
      setSplitBaki('');
      setPayMode('cash');
    } catch (err) {
      setError(err.message || 'Failed to save bill');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickCustomerSave = async (e) => {
    e.preventDefault();
    if (!newCustName.trim() || !newCustPhone.trim()) return;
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
    setShowAddCustomer(false);
    setError('');
  };

  // Post-bill success screen
  if (savedReceipt) {
    const waUrl = buildBillShareLink({
      phone: savedReceipt.customer?.phone || '',
      shopName: shop?.shop_name,
      bill: savedReceipt.bill,
      items: savedReceipt.items,
      upiId: shop?.upi_id,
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

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* Left Side: Search & Product Catalog */}
      <div className="space-y-4 lg:col-span-7">
        {/* Search Bar */}
        <div className="relative">
          <Search className="absolute left-3.5 top-3.5 h-5 w-5 text-stone-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('billing.searchPlaceholder')}
            className="w-full rounded-2xl border border-stone-300 bg-white py-3 pl-11 pr-10 text-sm font-medium shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-3 top-3 rounded-full p-1 text-stone-400 hover:bg-stone-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-center text-xs text-stone-400 shadow-sm">
            {t('inventory.noProducts')}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => {
              const isLoose = product.unit === 'kg' || product.unit === 'L';
              const outOfStock = Number(product.stock_qty) <= 0;

              return (
                <div
                  key={product.id}
                  className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-3 shadow-sm hover:border-emerald-300 transition"
                >
                  <button
                    type="button"
                    onClick={() => handleTapProduct(product)}
                    className="text-left active:scale-[0.98]"
                  >
                    <div className="flex items-start justify-between gap-1">
                      <p className="line-clamp-2 text-xs sm:text-sm font-bold leading-snug text-stone-900">
                        {product.name}
                      </p>
                      {isLoose && (
                        <span className="shrink-0 rounded-md bg-amber-100 p-1 text-amber-700">
                          <Scale className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-base font-extrabold text-emerald-700">
                      {formatINR(product.selling_price)}
                      <span className="text-[11px] font-medium text-stone-500">/{product.unit}</span>
                    </p>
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
        )}
      </div>

      {/* Right Side: Cart & Checkout (Sticky on Desktop) */}
      <section className="rounded-3xl bg-white p-4 sm:p-5 shadow-card lg:col-span-5 lg:sticky lg:top-20">
        <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-emerald-700" />
            <h2 className="text-sm font-extrabold text-stone-900">{t('billing.cart')}</h2>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
            {t('billing.itemsCount', { count: cart.length })}
          </span>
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

            {/* Payment Modes */}
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold text-stone-600">{t('billing.paymentMode')}</p>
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
                        setPayMode(mode.id);
                        setError('');
                        if (mode.id === 'split') {
                          setSplitCash(String(Math.floor(totalAmount / 2)));
                          setSplitUpi('0');
                          setSplitBaki(String((totalAmount - Math.floor(totalAmount / 2)).toFixed(2)));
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
            {payMode === 'split' && (
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-stone-50 p-3">
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-stone-600">
                    {t('billing.cashAmount')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="decimal"
                    value={splitCash}
                    onChange={(e) => setSplitCash(e.target.value)}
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
                    step="1"
                    inputMode="decimal"
                    value={splitUpi}
                    onChange={(e) => setSplitUpi(e.target.value)}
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
                    step="1"
                    inputMode="decimal"
                    value={splitBaki}
                    onChange={(e) => setSplitBaki(e.target.value)}
                    className="w-full rounded-xl border border-red-300 bg-white px-2.5 py-2 text-sm font-bold text-red-700"
                  />
                </div>
              </div>
            )}

            {/* Customer Selector */}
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
                <option value="">{t('billing.chooseCustomer')}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone}) {Number(c.current_baki) > 0 ? `- Baki ₹${c.current_baki}` : ''}
                  </option>
                ))}
              </select>
            </div>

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
      </section>

      {/* Loose-Item Calculator Modal */}
      <LooseItemCalc
        product={looseProduct}
        onAdd={addOrMergeCartItem}
        onClose={() => setLooseProduct(null)}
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
            onSubmit={handleQuickCustomerSave}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h3 className="text-base font-bold text-stone-900">
                {t('billing.addCustomerQuick')}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddCustomer(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                required
                type="text"
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                placeholder={t('khata.customerName')}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-3 text-sm font-medium"
              />
              <input
                required
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={newCustPhone}
                onChange={(e) => setNewCustPhone(e.target.value)}
                placeholder={t('khata.customerPhone')}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-3 text-sm font-medium"
              />
            </div>
            <button
              type="submit"
              className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-emerald-700 text-sm font-bold text-white"
            >
              {t('khata.saveCustomer')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
