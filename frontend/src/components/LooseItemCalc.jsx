import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Scale, IndianRupee, Plus, X } from 'lucide-react';
import { formatINR } from '../utils/formatters';

/**
 * Two-way Loose-Item Calculator for kg / L (and flexible quantity input for g/ml/pcs/pkt).
 * Enter Weight (kg or g / L or ml) -> auto-calculates exact price.
 * Enter Rupee Amount (₹) -> auto-calculates exact quantity (e.g., ₹20 at ₹160/L = 0.125 L).
 */
export default function LooseItemCalc({ product, onAdd, onClose }) {
  const { t } = useTranslation();
  const [unitQty, setUnitQty] = useState('1');
  const [subQty, setSubQty] = useState('1000');
  const [rupeeAmt, setRupeeAmt] = useState('');

  const isWeightOrVolume = product?.unit === 'kg' || product?.unit === 'L';
  const subUnitLabel = product?.unit === 'kg' ? 'g' : 'ml';
  const rate = Number(product?.selling_price || 0);

  useEffect(() => {
    if (!product) return;
    if (isWeightOrVolume) {
      setUnitQty('0.5');
      setSubQty('500');
      setRupeeAmt((0.5 * rate).toFixed(2));
    } else {
      setUnitQty('1');
      setSubQty('');
      setRupeeAmt(rate.toFixed(2));
    }
  }, [product, isWeightOrVolume, rate]);

  if (!product) return null;

  const handleMainQtyChange = (val) => {
    setUnitQty(val);
    const num = parseFloat(val);
    if (!Number.isNaN(num) && num >= 0) {
      if (isWeightOrVolume) {
        setSubQty(String(Math.round(num * 1000)));
      }
      setRupeeAmt((num * rate).toFixed(2));
    } else {
      if (isWeightOrVolume) setSubQty('');
      setRupeeAmt('');
    }
  };

  const handleSubQtyChange = (val) => {
    setSubQty(val);
    const grams = parseFloat(val);
    if (!Number.isNaN(grams) && grams >= 0) {
      const main = grams / 1000;
      setUnitQty(String(Number(main.toFixed(3))));
      setRupeeAmt((main * rate).toFixed(2));
    } else {
      setUnitQty('');
      setRupeeAmt('');
    }
  };

  const handleRupeeChange = (val) => {
    setRupeeAmt(val);
    const rs = parseFloat(val);
    if (!Number.isNaN(rs) && rs >= 0 && rate > 0) {
      const main = rs / rate;
      setUnitQty(String(Number(main.toFixed(3))));
      if (isWeightOrVolume) {
        setSubQty(String(Math.round(main * 1000)));
      }
    } else {
      setUnitQty('');
      if (isWeightOrVolume) setSubQty('');
    }
  };

  const parsedQty = parseFloat(unitQty) || 0;
  const parsedPrice = Number((parsedQty * rate).toFixed(2));

  const presets = isWeightOrVolume
    ? [
        { label: `100 ${subUnitLabel}`, qty: 0.1 },
        { label: `250 ${subUnitLabel}`, qty: 0.25 },
        { label: `500 ${subUnitLabel}`, qty: 0.5 },
        { label: `1 ${product.unit}`, qty: 1 },
        { label: `₹20`, rs: 20 },
        { label: `₹50`, rs: 50 },
      ]
    : [
        { label: '1', qty: 1 },
        { label: '2', qty: 2 },
        { label: '3', qty: 3 },
        { label: '5', qty: 5 },
      ];

  const handleSubmit = (e) => {
    e.preventDefault();
    if (parsedQty <= 0) return;
    onAdd({
      product,
      qty: Number(parsedQty.toFixed(3)),
      unit_price: rate,
      subtotal: parsedPrice,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900">{product.name}</h3>
              <p className="text-xs font-semibold text-emerald-700">
                {t('billing.ratePerUnit', { price: rate, unit: product.unit })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-stone-100 text-stone-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Quick Presets */}
        <div className="mt-3 flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() =>
                p.rs ? handleRupeeChange(String(p.rs)) : handleMainQtyChange(String(p.qty))
              }
              className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-bold text-stone-700 hover:border-emerald-400 hover:bg-emerald-50 active:scale-95"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">
              {t('billing.byWeight', { unit: product.unit })}
            </label>
            <input
              type="number"
              step="0.001"
              min="0"
              inputMode="decimal"
              value={unitQty}
              onChange={(e) => handleMainQtyChange(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-3 text-lg font-bold text-stone-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            />
          </div>

          {isWeightOrVolume && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">
                {t('billing.byGrams', { subUnit: subUnitLabel })}
              </label>
              <input
                type="number"
                step="1"
                min="0"
                inputMode="numeric"
                value={subQty}
                onChange={(e) => handleSubQtyChange(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-3 text-lg font-bold text-stone-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200"
              />
            </div>
          )}

          <div className={isWeightOrVolume ? 'col-span-2' : ''}>
            <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-amber-700">
              <IndianRupee className="h-3.5 w-3.5" />
              <span>{t('billing.byRupees')}</span>
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              value={rupeeAmt}
              onChange={(e) => handleRupeeChange(e.target.value)}
              className="w-full rounded-xl border-2 border-amber-300 bg-amber-50/40 px-3 py-3 text-lg font-extrabold text-amber-950 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-2xl bg-emerald-50 px-4 py-3">
          <div>
            <p className="text-[11px] font-medium text-emerald-700">{t('billing.calculatedQty')}</p>
            <p className="text-base font-bold text-emerald-950">
              {Number(parsedQty.toFixed(3))} {product.unit}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-medium text-emerald-700">{t('billing.calculatedPrice')}</p>
            <p className="text-xl font-extrabold text-emerald-900">{formatINR(parsedPrice, 2)}</p>
          </div>
        </div>

        <button
          type="submit"
          disabled={parsedQty <= 0}
          className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3 text-base font-bold text-white shadow-md hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-50"
        >
          <Plus className="h-5 w-5" />
          <span>{t('billing.addToBill')}</span>
        </button>
      </form>
    </div>
  );
}
