import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { ScanBarcode, X, AlertTriangle, Check } from 'lucide-react';

function playScanBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    // Ignore audio errors
  }
}

export default function BarcodeScannerModal({ isOpen, onScan, onClose }) {
  const { t } = useTranslation();
  const [cameraError, setCameraError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const scannedRef = useRef(false);
  const scannerRef = useRef(null);
  const regionId = 'gramin-barcode-reader';

  useEffect(() => {
    if (!isOpen) return undefined;

    let active = true;
    scannedRef.current = false;
    setCameraError('');
    setManualCode('');

    const startScanner = async () => {
      try {
        const html5Qr = new Html5Qrcode(regionId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.ITF,
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
          verbose: false,
        });
        scannerRef.current = html5Qr;

        await html5Qr.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 250, height: 150 },
            aspectRatio: 1.333,
          },
          (decodedText) => {
            if (!active || scannedRef.current) return;
            scannedRef.current = true;
            playScanBeep();
            if (navigator.vibrate) navigator.vibrate(75);
            const clean = String(decodedText || '').trim();
            html5Qr
              .stop()
              .catch(() => {})
              .finally(() => {
                if (active) onScan(clean);
              });
          },
          () => {
            // Ignore per-frame decode misses
          }
        );
      } catch (err) {
        if (active) {
          setCameraError(err?.message || t('inventory.cameraError'));
        }
      }
    };

    const timer = setTimeout(startScanner, 100);

    return () => {
      active = false;
      clearTimeout(timer);
      if (scannerRef.current) {
        const inst = scannerRef.current;
        scannerRef.current = null;
        if (inst.isScanning) {
          inst.stop().catch(() => {});
        }
      }
    };
  }, [isOpen, onScan, t]);

  if (!isOpen) return null;

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    onScan(clean);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ScanBarcode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-stone-900">
                {t('inventory.scannerTitle')}
              </h3>
              <p className="text-[11px] text-stone-500">{t('inventory.scannerHint')}</p>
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

        <div className="mt-4 overflow-hidden rounded-2xl bg-stone-900">
          <div id={regionId} className="w-full min-h-[220px]" />
        </div>

        {cameraError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
            <span>{t('inventory.cameraError')}</span>
          </div>
        )}

        {/* Manual Barcode Fallback */}
        <form onSubmit={handleManualSubmit} className="mt-4 flex gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder={t('inventory.manualBarcode')}
            className="flex-1 rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-semibold focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!manualCode.trim()}
            className="flex items-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            <span>{t('inventory.useBarcode')}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
