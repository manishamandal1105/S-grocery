import React, { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  UserPlus,
  MessageCircle,
  ArrowLeft,
  Plus,
  Minus,
  FileDown,
  Phone,
  Clock,
  X,
  Edit3,
  Trash2,
} from 'lucide-react';
import {
  SearchInputWithVoice,
  VoiceSearchBanner,
} from '../components/SearchInputWithVoice';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import { formatINR, daysSince } from '../utils/formatters';
import { sanitizeIndianPhone, isValidIndianMobile } from '../utils/validators';
import { buildTagadaLink } from '../utils/whatsappLink';
import { downloadCustomerKhataPdf } from '../utils/pdfExport';

export default function BakiKhata({
  shop,
  customers = [],
  khataTransactions = [],
  onSaveCustomer,
  onDeleteCustomer,
  onAddKhataEntry,
  onDeleteKhataEntry,
}) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'has_baki' | 'overdue'
  const [selectedCustomerId, setSelectedCustomerId] = useState(null);
  const voice = useVoiceSearch({ onResult: setSearch });

  // Add / Edit Customer Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState(null);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custInitBaki, setCustInitBaki] = useState('');
  const [custErrors, setCustErrors] = useState({ name: '', phone: '' });
  const [savingCustomer, setSavingCustomer] = useState(false);

  // Diyechi / Peyechi Modal
  const [entryModal, setEntryModal] = useState(null); // { customerId, type: 'DIYECHI' | 'PEYECHI' }
  const [entryAmount, setEntryAmount] = useState('');
  const [entryNote, setEntryNote] = useState('');
  const [entryError, setEntryError] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  const totalDue = useMemo(
    () => customers.reduce((sum, c) => sum + Number(c.current_baki || 0), 0),
    [customers]
  );

  const counts = useMemo(() => {
    const hasBaki = customers.filter((c) => Number(c.current_baki || 0) > 0).length;
    const overdue = customers.filter(
      (c) => Number(c.current_baki || 0) > 0 && c.last_baki_date && daysSince(c.last_baki_date) >= 15
    ).length;
    return { all: customers.length, hasBaki, overdue };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      const matchesQuery =
        !q || c.name.toLowerCase().includes(q) || String(c.phone || '').includes(q);
      if (!matchesQuery) return false;
      if (filter === 'has_baki') return Number(c.current_baki || 0) > 0;
      if (filter === 'overdue') {
        return (
          Number(c.current_baki || 0) > 0 &&
          c.last_baki_date &&
          daysSince(c.last_baki_date) >= 15
        );
      }
      return true;
    });
  }, [customers, search, filter]);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) || null;
  const customerHistory = useMemo(
    () => khataTransactions.filter((tx) => tx.customer_id === selectedCustomerId),
    [khataTransactions, selectedCustomerId]
  );

  const openAddCustomer = () => {
    setEditingCustomerId(null);
    setCustName('');
    setCustPhone('');
    setCustAddress('');
    setCustInitBaki('');
    setCustErrors({ name: '', phone: '' });
    setShowAddModal(true);
  };

  const openEditCustomer = (c) => {
    setEditingCustomerId(c.id);
    setCustName(c.name || '');
    setCustPhone(c.phone || '');
    setCustAddress(c.address || '');
    setCustInitBaki('');
    setCustErrors({ name: '', phone: '' });
    setShowAddModal(true);
  };

  const handleCreateCustomer = async (e) => {
    e.preventDefault();
    if (savingCustomer) return;
    const nextErrors = {
      name: !custName.trim() ? t('khata.customerNameRequired') : '',
      phone: !isValidIndianMobile(custPhone) ? t('auth.invalidMobile') : '',
    };
    setCustErrors(nextErrors);
    if (nextErrors.name || nextErrors.phone) return;

    setSavingCustomer(true);
    try {
      const payload = {
        name: custName.trim(),
        phone: custPhone.trim(),
        address: custAddress.trim(),
      };
      if (editingCustomerId) {
        payload.id = editingCustomerId;
      } else {
        payload.current_baki = Number(custInitBaki || 0);
      }
      const saved = await onSaveCustomer(payload);
      setEditingCustomerId(null);
      setCustName('');
      setCustPhone('');
      setCustAddress('');
      setCustInitBaki('');
      setCustErrors({ name: '', phone: '' });
      setShowAddModal(false);
      if (saved?.id) setSelectedCustomerId(saved.id);
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    if (savingEntry) return;
    const amt = parseFloat(entryAmount);
    if (!entryModal || !entryModal.customerId || Number.isNaN(amt) || amt <= 0) {
      setEntryError(t('khata.invalidAmount'));
      return;
    }

    setSavingEntry(true);
    setEntryError('');
    try {
      await onAddKhataEntry({
        customerId: entryModal.customerId,
        type: entryModal.type,
        amount: amt,
        note: entryNote,
      });
      setEntryModal(null);
      setEntryAmount('');
      setEntryNote('');
    } finally {
      setSavingEntry(false);
    }
  };

  const addCustomerModalJsx = showAddModal && (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4">
      <form
        noValidate
        onSubmit={handleCreateCustomer}
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <h3 className="text-base font-bold text-stone-900">
            {editingCustomerId ? t('khata.editCustomer') : t('khata.addCustomer')}
          </h3>
          <button
            type="button"
            onClick={() => {
              setCustErrors({ name: '', phone: '' });
              setEditingCustomerId(null);
              setShowAddModal(false);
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
              value={custName}
              onChange={(e) => {
                setCustName(e.target.value);
                if (custErrors.name) setCustErrors((prev) => ({ ...prev, name: '' }));
              }}
              placeholder={t('khata.customerName')}
              className={`w-full rounded-xl border px-3.5 py-3 text-sm font-medium ${
                custErrors.name ? 'border-red-400' : 'border-stone-300'
              }`}
            />
            {custErrors.name && (
              <p className="mt-1 text-[11px] font-semibold text-red-600">{custErrors.name}</p>
            )}
          </div>
          <div>
            <input
              required
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={custPhone}
              onChange={(e) => {
                const clean = sanitizeIndianPhone(e.target.value);
                setCustPhone(clean);
                if (custErrors.phone && isValidIndianMobile(clean)) {
                  setCustErrors((prev) => ({ ...prev, phone: '' }));
                }
              }}
              placeholder={t('khata.customerPhone')}
              className={`w-full rounded-xl border px-3.5 py-3 text-sm font-medium ${
                custErrors.phone ? 'border-red-400' : 'border-stone-300'
              }`}
            />
            {custErrors.phone && (
              <p className="mt-1 text-[11px] font-semibold text-red-600">{custErrors.phone}</p>
            )}
          </div>
          <input
            type="text"
            value={custAddress}
            onChange={(e) => setCustAddress(e.target.value)}
            placeholder={t('khata.customerAddress')}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-3 text-sm font-medium"
          />
          {!editingCustomerId && (
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={custInitBaki}
              onChange={(e) => setCustInitBaki(e.target.value)}
              placeholder={t('khata.initialBaki')}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-3 text-sm font-medium"
            />
          )}
        </div>
        <button
          type="submit"
          disabled={savingCustomer}
          className="mt-4 flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-700 text-sm font-extrabold text-white disabled:opacity-60"
        >
          {savingCustomer ? t('common.saving') : t('khata.saveCustomer')}
        </button>
      </form>
    </div>
  );

  // Customer Detail View
  if (selectedCustomer) {
    const tagadaUrl = buildTagadaLink({
      phone: selectedCustomer.phone,
      customerName: selectedCustomer.name,
      amount: selectedCustomer.current_baki,
      shopName: shop?.shop_name,
      upiId: shop?.upi_id,
      lang: i18n.language,
    });

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedCustomerId(null)}
          className="flex items-center gap-1.5 text-sm font-bold text-emerald-800 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t('khata.back')}</span>
        </button>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6 lg:items-start">
          {/* Customer Header Card */}
          <div className="rounded-3xl bg-white p-4 sm:p-5 shadow-card lg:col-span-5">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-stone-900">{selectedCustomer.name}</h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-500">
                <Phone className="h-3.5 w-3.5" />
                <span>{selectedCustomer.phone}</span>
                {selectedCustomer.address && <span>• {selectedCustomer.address}</span>}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span
                className={`rounded-2xl px-3 py-1.5 text-sm font-extrabold ${
                  Number(selectedCustomer.current_baki) > 0
                    ? 'bg-red-100 text-red-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {formatINR(selectedCustomer.current_baki)}
              </span>
              <button
                type="button"
                onClick={() => openEditCustomer(selectedCustomer)}
                title={t('khata.editCustomer')}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-stone-100 text-stone-700 hover:bg-stone-200"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              {onDeleteCustomer && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(t('khata.confirmDeleteCustomer'))) return;
                    await onDeleteCustomer(selectedCustomer.id);
                    setSelectedCustomerId(null);
                  }}
                  title={t('khata.deleteCustomer')}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-50 text-red-600 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 2-Tap Diyechi & Peyechi */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setEntryError('');
                setEntryModal({ customerId: selectedCustomer.id, type: 'DIYECHI' });
              }}
              className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-red-600 px-3 py-3 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]"
            >
              <Plus className="h-5 w-5" />
              <span>{t('khata.diyechi')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryError('');
                setEntryModal({ customerId: selectedCustomer.id, type: 'PEYECHI' });
              }}
              className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-3 py-3 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]"
            >
              <Minus className="h-5 w-5" />
              <span>{t('khata.peyechi')}</span>
            </button>
          </div>

          {/* One-Tap WhatsApp Tagada + PDF Statement */}
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <a
              href={tagadaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-amber-950 active:scale-[0.98]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{t('khata.sendTagada')}</span>
            </a>
            <button
              type="button"
              onClick={() =>
                downloadCustomerKhataPdf({
                  shop,
                  customer: selectedCustomer,
                  transactions: customerHistory,
                })
              }
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 active:scale-[0.98]"
            >
              <FileDown className="h-4 w-4 text-emerald-700" />
              <span>{t('khata.downloadStatement')}</span>
            </button>
          </div>
        </div>

        {/* Chronological Ledger */}
        <section className="rounded-3xl bg-white p-4 sm:p-5 shadow-card lg:col-span-7">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-stone-500">
            {t('khata.history')}
          </h3>
          {customerHistory.length === 0 ? (
            <p className="py-6 text-center text-xs text-stone-400">{t('khata.noHistory')}</p>
          ) : (
            <div className="divide-y divide-stone-100">
              {customerHistory.map((tx) => {
                const isDiyechi = tx.type === 'DIYECHI';
                return (
                  <div key={tx.id} className="flex items-center justify-between py-3">
                    <div>
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                          isDiyechi
                            ? 'bg-red-100 text-red-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {isDiyechi ? t('khata.diyechi') : t('khata.peyechi')}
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
                          isDiyechi ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {isDiyechi ? '+' : '-'} {formatINR(tx.amount)}
                      </p>
                      {!tx.bill_id && onDeleteKhataEntry && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(t('khata.confirmDeleteEntry'))) return;
                            await onDeleteKhataEntry(tx);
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
        </section>
        </div>

        {/* Entry Modal */}
        {entryModal && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4">
            <form
              noValidate
              onSubmit={handleSaveEntry}
              className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h3 className="text-base font-extrabold text-stone-900">
                  {entryModal.type === 'DIYECHI' ? t('khata.diyechi') : t('khata.peyechi')}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setEntryError('');
                    setEntryModal(null);
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {t('khata.amount')}
                  </label>
                  <input
                    required
                    autoFocus
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    value={entryAmount}
                    onChange={(e) => {
                      setEntryAmount(e.target.value);
                      if (entryError) setEntryError('');
                    }}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-3 text-xl font-extrabold text-stone-900 focus:border-emerald-600 focus:outline-none"
                  />
                  {entryError && (
                    <p className="mt-1 text-[11px] font-semibold text-red-600">{entryError}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {t('khata.note')}
                  </label>
                  <input
                    type="text"
                    value={entryNote}
                    onChange={(e) => setEntryNote(e.target.value)}
                    placeholder={t('khata.note')}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-3 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingEntry}
                className={`mt-4 flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base font-extrabold text-white disabled:opacity-60 ${
                  entryModal.type === 'DIYECHI' ? 'bg-red-600' : 'bg-emerald-700'
                }`}
              >
                {savingEntry ? t('common.saving') : t('khata.saveEntry')}
              </button>
            </form>
          </div>
        )}
        {addCustomerModalJsx}
      </div>
    );
  }

  // Customer Directory View
  return (
    <div className="space-y-4">
      {/* Summary Header */}
      <div className="flex items-center justify-between rounded-3xl bg-white p-4 sm:p-5 shadow-card">
        <div>
          <p className="text-xs font-semibold text-stone-500">{t('khata.totalDue')}</p>
          <p className="mt-0.5 text-2xl sm:text-3xl font-extrabold text-red-600">{formatINR(totalDue)}</p>
        </div>
        <button
          type="button"
          onClick={openAddCustomer}
          className="flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-emerald-800 active:scale-95"
        >
          <UserPlus className="h-4 w-4" />
          <span>{t('khata.addCustomer')}</span>
        </button>
      </div>

      {/* Search & Filters Row */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SearchInputWithVoice
          value={search}
          onChange={setSearch}
          placeholder={t('khata.searchCustomer')}
          containerClassName="relative flex-1 md:max-w-md"
          voice={voice}
        />

        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: t('khata.filterAll', { count: counts.all }) },
            { id: 'has_baki', label: t('khata.filterHasBaki', { count: counts.hasBaki }) },
            { id: 'overdue', label: t('khata.filterOverdue', { count: counts.overdue }) },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                filter === f.id
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <VoiceSearchBanner
        isListening={voice.isListening}
        listeningLabel={t('khata.voiceListening')}
        error={voice.voiceError}
      />

      {/* Customer List */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filteredCustomers.length === 0 ? (
          <div className="col-span-full rounded-2xl bg-white p-8 text-center text-xs text-stone-400 shadow-sm">
            {t('khata.noCustomers')}
          </div>
        ) : (
          filteredCustomers.map((c) => {
            const hasBaki = Number(c.current_baki || 0) > 0;
            const days = c.last_baki_date ? daysSince(c.last_baki_date) : 0;
            const isOverdue = hasBaki && c.last_baki_date && days >= 15;
            const tagadaUrl = buildTagadaLink({
              phone: c.phone,
              customerName: c.name,
              amount: c.current_baki,
              shopName: shop?.shop_name,
              upiId: shop?.upi_id,
              lang: i18n.language,
            });

            return (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-white p-3.5 shadow-card"
              >
                <button
                  type="button"
                  onClick={() => setSelectedCustomerId(c.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-extrabold text-stone-900">{c.name}</p>
                    {isOverdue && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        <Clock className="h-3 w-3" />
                        {t('khata.daysAgo', { days })}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {c.phone} {c.address ? `• ${c.address}` : ''}
                  </p>
                </button>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCustomerId(c.id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                      hasBaki
                        ? 'bg-red-100 text-red-700'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {hasBaki ? formatINR(c.current_baki) : t('khata.clear')}
                  </button>

                  {hasBaki && (
                    <a
                      href={tagadaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={t('khata.sendTagada')}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-amber-950 active:scale-95"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {addCustomerModalJsx}
    </div>
  );
}
