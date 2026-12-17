import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Truck,
  Plus,
  Minus,
  Receipt,
  Phone,
  ArrowLeft,
  X,
  Calendar,
  Edit3,
  Trash2,
} from 'lucide-react';
import { formatINR, todayISO } from '../utils/formatters';
import { sanitizeIndianPhone, isValidIndianMobile } from '../utils/validators';
import {
  SearchInputWithVoice,
  VoiceSearchBanner,
} from '../components/SearchInputWithVoice';
import { useVoiceSearch } from '../hooks/useVoiceSearch';

export default function Mahajan({
  suppliers = [],
  supplierTransactions = [],
  expenses = [],
  onSaveSupplier,
  onDeleteSupplier,
  onAddSupplierEntry,
  onDeleteSupplierEntry,
  onAddExpense,
  onDeleteExpense,
}) {
  const { t } = useTranslation();
  const [subTab, setSubTab] = useState('mahajan'); // 'mahajan' | 'expenses'
  const [search, setSearch] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState(null);
  const voice = useVoiceSearch({ onResult: setSearch });

  // Add / Edit Supplier Modal
  const [showAddSupp, setShowAddSupp] = useState(false);
  const [editingSuppId, setEditingSuppId] = useState(null);
  const [suppName, setSuppName] = useState('');
  const [suppPhone, setSuppPhone] = useState('');
  const [suppErrors, setSuppErrors] = useState({ name: '', phone: '' });
  const [savingSupp, setSavingSupp] = useState(false);

  // Supplier Tx Modal
  const [txModal, setTxModal] = useState(null); // { supplierId, type: 'PURCHASE' | 'PAID' }
  const [txAmount, setTxAmount] = useState('');
  const [txNote, setTxNote] = useState('');
  const [txError, setTxError] = useState('');
  const [savingTx, setSavingTx] = useState(false);

  // Expense Form
  const [showExpModal, setShowExpModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(todayISO());
  const [expError, setExpError] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const totalPayable = useMemo(
    () => suppliers.reduce((sum, s) => sum + Number(s.pending_payable || 0), 0),
    [suppliers]
  );

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.phone && s.phone.includes(q))
    );
  }, [suppliers, search]);

  const totalExpenses = useMemo(
    () => expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [expenses]
  );

  const selectedSupplier = suppliers.find((s) => s.id === selectedSupplierId) || null;
  const supplierHistory = useMemo(
    () => supplierTransactions.filter((tx) => tx.supplier_id === selectedSupplierId),
    [supplierTransactions, selectedSupplierId]
  );

  const openAddSupplier = () => {
    setEditingSuppId(null);
    setSuppName('');
    setSuppPhone('');
    setSuppErrors({ name: '', phone: '' });
    setShowAddSupp(true);
  };

  const openEditSupplier = (s) => {
    setEditingSuppId(s.id);
    setSuppName(s.name || '');
    setSuppPhone(s.phone || '');
    setSuppErrors({ name: '', phone: '' });
    setShowAddSupp(true);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    if (savingSupp) return;
    const nextErrors = {
      name: !suppName.trim() ? t('mahajan.supplierNameRequired') : '',
      phone:
        suppPhone.trim() && !isValidIndianMobile(suppPhone)
          ? t('auth.invalidMobile')
          : '',
    };
    setSuppErrors(nextErrors);
    if (nextErrors.name || nextErrors.phone) return;

    setSavingSupp(true);
    try {
      const payload = {
        name: suppName.trim(),
        phone: suppPhone.trim(),
      };
      if (editingSuppId) {
        payload.id = editingSuppId;
      } else {
        payload.pending_payable = 0;
      }
      const saved = await onSaveSupplier(payload);
      setEditingSuppId(null);
      setSuppName('');
      setSuppPhone('');
      setSuppErrors({ name: '', phone: '' });
      setShowAddSupp(false);
      if (saved?.id) setSelectedSupplierId(saved.id);
    } finally {
      setSavingSupp(false);
    }
  };

  const handleSaveTx = async (e) => {
    e.preventDefault();
    if (savingTx) return;
    const amt = parseFloat(txAmount);
    if (!txModal || Number.isNaN(amt) || amt <= 0) {
      setTxError(t('khata.invalidAmount'));
      return;
    }
    setSavingTx(true);
    setTxError('');
    try {
      await onAddSupplierEntry({
        supplierId: txModal.supplierId,
        type: txModal.type,
        amount: amt,
        note: txNote,
      });
      setTxModal(null);
      setTxAmount('');
      setTxNote('');
    } finally {
      setSavingTx(false);
    }
  };

  const openAddExpense = () => {
    setEditingExpense(null);
    setExpTitle('');
    setExpAmount('');
    setExpDate(todayISO());
    setExpError('');
    setShowExpModal(true);
  };

  const openEditExpense = (exp) => {
    setEditingExpense(exp);
    setExpTitle(exp.title || '');
    setExpAmount(String(exp.amount ?? ''));
    setExpDate(exp.expense_date || todayISO());
    setExpError('');
    setShowExpModal(true);
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    if (savingExp) return;
    const amt = parseFloat(expAmount);
    if (!expTitle.trim() || Number.isNaN(amt) || amt <= 0) {
      setExpError(t('mahajan.invalidExpense'));
      return;
    }
    setSavingExp(true);
    setExpError('');
    try {
      await onAddExpense({
        id: editingExpense?.id,
        createdAt: editingExpense?.created_at,
        title: expTitle.trim(),
        amount: amt,
        expenseDate: expDate || todayISO(),
      });
      setEditingExpense(null);
      setExpTitle('');
      setExpAmount('');
      setExpDate(todayISO());
      setShowExpModal(false);
    } finally {
      setSavingExp(false);
    }
  };

  const supplierModalJsx = showAddSupp && (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4">
      <form
        noValidate
        onSubmit={handleSaveSupplier}
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <h3 className="text-base font-extrabold text-stone-900">
            {editingSuppId ? t('mahajan.editSupplier') : t('mahajan.addSupplier')}
          </h3>
          <button
            type="button"
            onClick={() => {
              setSuppErrors({ name: '', phone: '' });
              setEditingSuppId(null);
              setShowAddSupp(false);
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
              value={suppName}
              onChange={(e) => {
                setSuppName(e.target.value);
                if (suppErrors.name) setSuppErrors((prev) => ({ ...prev, name: '' }));
              }}
              placeholder={t('mahajan.supplierName')}
              className={`w-full rounded-xl border px-3.5 py-3 text-sm font-medium ${
                suppErrors.name ? 'border-red-400' : 'border-stone-300'
              }`}
            />
            {suppErrors.name && (
              <p className="mt-1 text-[11px] font-semibold text-red-600">{suppErrors.name}</p>
            )}
          </div>
          <div>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={suppPhone}
              onChange={(e) => {
                const clean = sanitizeIndianPhone(e.target.value);
                setSuppPhone(clean);
                if (suppErrors.phone && (!clean || isValidIndianMobile(clean))) {
                  setSuppErrors((prev) => ({ ...prev, phone: '' }));
                }
              }}
              placeholder={t('mahajan.supplierPhone')}
              className={`w-full rounded-xl border px-3.5 py-3 text-sm font-medium ${
                suppErrors.phone ? 'border-red-400' : 'border-stone-300'
              }`}
            />
            {suppErrors.phone && (
              <p className="mt-1 text-[11px] font-semibold text-red-600">{suppErrors.phone}</p>
            )}
          </div>
        </div>
        <button
          type="submit"
          disabled={savingSupp}
          className="mt-4 flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-700 text-sm font-extrabold text-white disabled:opacity-60"
        >
          {savingSupp ? t('common.saving') : t('common.save')}
        </button>
      </form>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Sub-navigation between Mahajan & Expenses */}
      <div className="grid max-w-sm grid-cols-2 gap-1.5 rounded-2xl bg-stone-200/70 p-1">
        <button
          type="button"
          onClick={() => {
            setSubTab('mahajan');
            setSelectedSupplierId(null);
          }}
          className={`rounded-xl py-2 text-xs sm:text-sm font-bold transition ${
            subTab === 'mahajan' ? 'bg-white text-emerald-800 shadow-sm' : 'text-stone-600'
          }`}
        >
          {t('mahajan.tabMahajan')}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('expenses')}
          className={`rounded-xl py-2 text-xs sm:text-sm font-bold transition ${
            subTab === 'expenses' ? 'bg-white text-emerald-800 shadow-sm' : 'text-stone-600'
          }`}
        >
          {t('mahajan.tabExpenses')}
        </button>
      </div>

      {subTab === 'mahajan' ? (
        selectedSupplier ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setSelectedSupplierId(null)}
              className="flex items-center gap-1.5 text-sm font-bold text-emerald-800"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t('khata.back')}</span>
            </button>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6 lg:items-start">
              <div className="rounded-3xl bg-white p-4 sm:p-5 shadow-card lg:col-span-5">
                <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-extrabold text-stone-900">
                    {selectedSupplier.name}
                  </h2>
                  {selectedSupplier.phone && (
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-stone-500">
                      <Phone className="h-3.5 w-3.5" />
                      <span>{selectedSupplier.phone}</span>
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={`rounded-2xl px-3 py-1.5 text-sm font-extrabold ${
                      Number(selectedSupplier.pending_payable) > 0
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {formatINR(selectedSupplier.pending_payable)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditSupplier(selectedSupplier)}
                    title={t('mahajan.editSupplier')}
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-stone-100 text-stone-700 hover:bg-stone-200"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  {onDeleteSupplier && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(t('mahajan.confirmDeleteSupplier'))) return;
                        await onDeleteSupplier(selectedSupplier.id);
                        setSelectedSupplierId(null);
                      }}
                      title={t('common.delete')}
                      className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-50 text-red-600 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setTxError('');
                    setTxModal({ supplierId: selectedSupplier.id, type: 'PURCHASE' });
                  }}
                  className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl bg-amber-500 px-3 py-2.5 text-xs font-extrabold text-amber-950 active:scale-[0.98]"
                >
                  <Plus className="h-4 w-4" />
                  <span>{t('mahajan.purchase')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTxError('');
                    setTxModal({ supplierId: selectedSupplier.id, type: 'PAID' });
                  }}
                  className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-700 px-3 py-2.5 text-xs font-extrabold text-white active:scale-[0.98]"
                >
                  <Minus className="h-4 w-4" />
                  <span>{t('mahajan.paid')}</span>
                </button>
              </div>
            </div>

            <div className="rounded-3xl bg-white p-4 sm:p-5 shadow-card lg:col-span-7">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-stone-500">
                {t('mahajan.txHistory')}
              </h3>
              {supplierHistory.length === 0 ? (
                <p className="py-6 text-center text-xs text-stone-400">{t('khata.noHistory')}</p>
              ) : (
                <div className="divide-y divide-stone-100">
                  {supplierHistory.map((tx) => {
                    const isPurchase = tx.type === 'PURCHASE';
                    return (
                      <div key={tx.id} className="flex items-center justify-between py-3">
                        <div>
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                              isPurchase
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {isPurchase ? t('mahajan.purchase') : t('mahajan.paid')}
                          </span>
                          <p className="mt-1 text-xs font-medium text-stone-700">
                            {tx.note || '-'}
                          </p>
                          <p className="text-[10px] text-stone-400">
                            {new Date(tx.created_at).toLocaleString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <p
                            className={`text-base font-extrabold ${
                              isPurchase ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {isPurchase ? '+' : '-'} {formatINR(tx.amount)}
                          </p>
                          {onDeleteSupplierEntry && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(t('mahajan.confirmDeleteTx'))) return;
                                await onDeleteSupplierEntry(tx);
                              }}
                              title={t('common.delete')}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            </div>

            {txModal && (
              <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4">
                <form
                  noValidate
                  onSubmit={handleSaveTx}
                  className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                    <h3 className="text-base font-extrabold text-stone-900">
                      {txModal.type === 'PURCHASE' ? t('mahajan.purchase') : t('mahajan.paid')}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setTxError('');
                        setTxModal(null);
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
                        autoFocus
                        type="number"
                        min="0.01"
                        step="0.01"
                        inputMode="decimal"
                        value={txAmount}
                        onChange={(e) => {
                          setTxAmount(e.target.value);
                          if (txError) setTxError('');
                        }}
                        placeholder={t('khata.amount')}
                        className="w-full rounded-xl border border-stone-300 px-3.5 py-3 text-xl font-extrabold"
                      />
                      {txError && (
                        <p className="mt-1 text-[11px] font-semibold text-red-600">{txError}</p>
                      )}
                    </div>
                    <input
                      type="text"
                      value={txNote}
                      onChange={(e) => setTxNote(e.target.value)}
                      placeholder={t('khata.note')}
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingTx}
                    className={`mt-4 flex min-h-[50px] w-full items-center justify-center rounded-2xl text-sm font-extrabold text-white disabled:opacity-60 ${
                      txModal.type === 'PURCHASE' ? 'bg-amber-600' : 'bg-emerald-700'
                    }`}
                  >
                    {savingTx ? t('common.saving') : t('khata.saveEntry')}
                  </button>
                </form>
              </div>
            )}
            {supplierModalJsx}
          </div>
        ) : (
          <div className="space-y-4">
            <SearchInputWithVoice
              value={search}
              onChange={setSearch}
              placeholder={t('mahajan.searchPlaceholder')}
              containerClassName="relative flex-1 md:max-w-md"
              voice={voice}
            />

            <VoiceSearchBanner
              isListening={voice.isListening}
              listeningLabel={t('mahajan.voiceListening')}
              error={voice.voiceError}
            />

            <div className="flex items-center justify-between rounded-3xl bg-white p-4 shadow-card">
              <div>
                <p className="text-xs font-semibold text-stone-500">{t('mahajan.totalPayable')}</p>
                <p className="mt-0.5 text-2xl font-extrabold text-amber-700">
                  {formatINR(totalPayable)}
                </p>
              </div>
              <button
                type="button"
                onClick={openAddSupplier}
                className="flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm active:scale-95"
              >
                <Plus className="h-4 w-4" />
                <span>{t('mahajan.addSupplier')}</span>
              </button>
            </div>

            {filteredSuppliers.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 text-center text-xs text-stone-400 shadow-sm">
                {suppliers.length === 0
                  ? t('mahajan.noSuppliers')
                  : t('mahajan.noMatchingSuppliers')}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {filteredSuppliers.map((s) => {
                  const hasPayable = Number(s.pending_payable || 0) > 0;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedSupplierId(s.id)}
                      className="flex w-full items-center justify-between rounded-2xl bg-white p-3.5 text-left shadow-card active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                          <Truck className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-extrabold text-stone-900">{s.name}</p>
                          <p className="text-xs text-stone-500">{s.phone || '-'}</p>
                        </div>
                      </div>
                      <span
                        className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                          hasPayable
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {hasPayable ? formatINR(s.pending_payable) : t('mahajan.settled')}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {supplierModalJsx}
          </div>
        )
      ) : (
        /* Daily Expenses Tab */
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-3xl bg-white p-4 shadow-card">
            <div>
              <p className="text-xs font-semibold text-stone-500">{t('mahajan.totalExpenses')}</p>
              <p className="mt-0.5 text-2xl font-extrabold text-rose-600">
                {formatINR(totalExpenses)}
              </p>
            </div>
            <button
              type="button"
              onClick={openAddExpense}
              className="flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm active:scale-95"
            >
              <Plus className="h-4 w-4" />
              <span>{t('mahajan.addExpense')}</span>
            </button>
          </div>

          {expenses.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-xs text-stone-400 shadow-sm">
              {t('mahajan.noExpenses')}
            </div>
          ) : (
            <div className="divide-y divide-stone-100 rounded-3xl bg-white px-4 shadow-card">
              {expenses.map((exp) => (
                <div key={exp.id} className="flex items-center justify-between py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                      <Receipt className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-stone-900">{exp.title}</p>
                      <p className="flex items-center gap-1 text-[11px] text-stone-400">
                        <Calendar className="h-3 w-3" />
                        <span>{exp.expense_date}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-extrabold text-rose-600">
                      - {formatINR(exp.amount)}
                    </p>
                    <button
                      type="button"
                      onClick={() => openEditExpense(exp)}
                      title={t('mahajan.editExpense')}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    {onDeleteExpense && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(t('mahajan.confirmDeleteExpense'))) return;
                          await onDeleteExpense(exp.id);
                        }}
                        title={t('common.delete')}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {showExpModal && (
            <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4">
              <form
                noValidate
                onSubmit={handleSaveExpense}
                className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                  <h3 className="text-base font-extrabold text-stone-900">
                    {editingExpense ? t('mahajan.editExpense') : t('mahajan.expensesTitle')}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setExpError('');
                      setEditingExpense(null);
                      setShowExpModal(false);
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-4 space-y-3">
                  <input
                    required
                    type="text"
                    value={expTitle}
                    onChange={(e) => {
                      setExpTitle(e.target.value);
                      if (expError) setExpError('');
                    }}
                    placeholder={t('mahajan.expenseTitle')}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-3 text-sm font-medium"
                  />
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    value={expAmount}
                    onChange={(e) => {
                      setExpAmount(e.target.value);
                      if (expError) setExpError('');
                    }}
                    placeholder={t('mahajan.expenseAmount')}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-3 text-xl font-extrabold"
                  />
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-semibold"
                  />
                  {expError && (
                    <p className="text-[11px] font-semibold text-red-600">{expError}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={savingExp}
                  className="mt-4 flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-700 text-sm font-extrabold text-white disabled:opacity-60"
                >
                  {savingExp ? t('common.saving') : t('common.save')}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
