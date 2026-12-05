import React from 'react';
import { useTranslation } from 'react-i18next';
import { Search, X, Mic, MicOff } from 'lucide-react';

/**
 * Search input with left search icon, optional clear (`X`) button, and right-aligned
 * free Web Speech API Mic toggle button.
 */
export function SearchInputWithVoice({
  value,
  onChange,
  placeholder,
  voice,
  containerClassName = 'relative flex-1',
  inputClassName = '',
  iconSize = 'md',
}) {
  const { t } = useTranslation();
  const isLargeIcon = iconSize === 'lg';

  return (
    <div className={containerClassName}>
      <Search
        className={`absolute left-3.5 top-3.5 text-stone-400 ${
          isLargeIcon ? 'h-5 w-5' : 'h-4 w-4'
        }`}
      />
      <input
        type="text"
        value={value}
        onChange={(e) => {
          if (voice?.voiceError) voice.clearVoiceError();
          onChange(e.target.value);
        }}
        placeholder={placeholder}
        className={`w-full rounded-2xl border border-stone-300 bg-white py-3 ${
          isLargeIcon ? 'pl-11' : 'pl-10'
        } ${
          value ? 'pr-20' : 'pr-12'
        } text-sm font-medium focus:border-emerald-600 focus:outline-none ${inputClassName}`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-11 top-3 rounded-full p-1 text-stone-400 hover:bg-stone-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      <button
        type="button"
        onClick={voice.handleVoiceSearch}
        title={t('billing.voiceSearch')}
        aria-label={t('billing.voiceSearch')}
        className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-xl transition active:scale-95 ${
          voice.isListening
            ? 'animate-pulse bg-red-100 text-red-600 ring-2 ring-red-300'
            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
        }`}
      >
        {voice.isListening ? (
          <MicOff className="h-4 w-4" />
        ) : (
          <Mic className="h-4 w-4" />
        )}
      </button>
    </div>
  );
}

/**
 * Feedback banner displayed while voice recognition is active or on error/unsupported browsers.
 */
export function VoiceSearchBanner({ isListening, listeningLabel, error }) {
  if (!isListening && !error) return null;

  return (
    <>
      {isListening && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
          <Mic className="h-4 w-4 animate-pulse text-red-500" />
          <span>{listeningLabel}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
          <span>{error}</span>
        </div>
      )}
    </>
  );
}
