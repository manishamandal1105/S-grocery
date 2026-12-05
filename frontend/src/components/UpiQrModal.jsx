import React from 'react';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, X, QrCode, AlertTriangle } from 'lucide-react';
import { buildUpiDeepLink } from '../utils/upiGenerator';
import { formatINR } from '../utils/formatters';

export default function UpiQrModal({
  isOpen,
  amount,
  shop,
  onConfirmPaid,
  onCancel,
  saving = false,
}) {
  const { t } = useTranslation();

  if (!isOpen) return null;

  const upiUri = buildUpiDeepLink({
    upiId: shop?.upi_id,
    shopName: shop?.shop_name,
    amount,
    note: `Bill - ${shop?.shop_name || 'Gramin Dokan'}`,
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl animate-in fade-in">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900">{t('billing.upiModalTitle')}</h3>
              <p className="text-xs text-stone-500">{shop?.shop_name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-stone-100 text-stone-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center text-center">
          <div className="rounded-2xl bg-emerald-50 px-5 py-2.5 text-center">
            <p className="text-xs font-medium text-emerald-700">{t('billing.upiAmount')}</p>
            <p className="text-3xl font-extrabold text-emerald-900">{formatINR(amount, 2)}</p>
          </div>

          {upiUri ? (
            <div className="qr-light-box mt-4 rounded-2xl border-2 border-emerald-200 bg-white p-4 shadow-sm">
              <QRCodeSVG value={upiUri} size={200} level="M" includeMargin />
              <p className="mt-2 text-xs font-semibold text-stone-600">{shop?.upi_id}</p>
            </div>
          ) : (
            <div className="mt-4 flex w-full items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-left text-xs text-amber-900">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <span>{t('billing.upiMissing')}</span>
            </div>
          )}

          <p className="mt-3 text-xs text-stone-500">{t('billing.upiScanHint')}</p>
          <p className="mt-2 text-xs font-semibold text-emerald-800">
            {t('billing.upiSoundboxHint')}
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={onConfirmPaid}
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3.5 text-base font-bold text-white shadow-md hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-60"
          >
            <CheckCircle2 className="h-5 w-5" />
            <span>{t('billing.paymentReceivedBtn')}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-stone-100 text-sm font-semibold text-stone-700 active:scale-[0.98]"
          >
            {t('billing.cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}
