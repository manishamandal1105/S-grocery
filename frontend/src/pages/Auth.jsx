import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Store,
  Phone,
  Lock,
  AlertCircle,
  CheckCircle2,
  Languages,
  Sun,
  Moon,
  Eye,
  EyeOff,
  ArrowLeft,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { SUPPORTED_LANGUAGES, setAppLanguage } from '../lib/i18n';
import {
  filterAuthIdentifierInput,
  validateAuthIdentifier,
  isValidUpiId,
} from '../utils/validators';

function normalizeAuthEmail(input) {
  const trimmed = String(input || '').trim();
  if (trimmed.includes('@')) return trimmed;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits}@gramindokan.local`;
  }
  return null;
}

export default function Auth({
  mode = 'login',
  user,
  theme = 'light',
  onToggleTheme,
  onShopSaved,
  onCancelSetup,
}) {
  const { t, i18n } = useTranslation();
  const [tab, setTab] = useState('login'); // 'login' | 'signup'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authErrors, setAuthErrors] = useState({ identifier: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // One-time Shop Profile Setup state (auto-fill 10-digit phone if mapped from mobile login)
  const inferredPhone =
    user?.email && user.email.endsWith('@gramindokan.local')
      ? user.email.replace('@gramindokan.local', '')
      : '';
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [setupErrors, setSetupErrors] = useState({ shopName: '', ownerName: '', upiId: '' });

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (!isSupabaseConfigured || !supabase) {
      setError(t('auth.missingEnv'));
      return;
    }

    const idStatus = validateAuthIdentifier(identifier);
    const nextAuthErrors = {
      identifier:
        idStatus === 'invalid_email'
          ? t('auth.invalidEmail')
          : idStatus === 'invalid_mobile'
          ? t('auth.invalidMobile')
          : '',
      password: !password || password.length < 6 ? t('auth.invalidPassword') : '',
    };
    setAuthErrors(nextAuthErrors);
    if (nextAuthErrors.identifier || nextAuthErrors.password) {
      return;
    }

    const email = normalizeAuthEmail(identifier);
    if (!email) {
      setAuthErrors((prev) => ({ ...prev, identifier: t('auth.invalidMobile') }));
      return;
    }

    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      if (tab === 'login') {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
      } else {
        const { data, error: err } = await supabase.auth.signUp({ email, password });
        if (err) throw err;
        if (data?.user && !data?.session) {
          setInfoMsg(t('auth.signupSuccess'));
          setTab('login');
        }
      }
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleShopSetupSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {
      shopName: !shopName.trim() ? t('auth.shopNameRequired') : '',
      ownerName: !ownerName.trim() ? t('auth.ownerNameRequired') : '',
      upiId: upiId.trim() && !isValidUpiId(upiId) ? t('auth.invalidUpi') : '',
    };
    setSetupErrors(nextErrors);
    if (nextErrors.shopName || nextErrors.ownerName || nextErrors.upiId) return;

    setLoading(true);
    setError('');
    try {
      await onShopSaved({
        shop_name: shopName.trim(),
        owner_name: ownerName.trim(),
        phone: inferredPhone,
        upi_id: upiId.trim(),
        language: i18n.language || 'en',
      });
    } catch (err) {
      setError(err.message || 'Could not save shop profile');
    } finally {
      setLoading(false);
    }
  };

  if (mode === 'setup' && user) {
    const handleSkipSetup = async () => {
      setLoading(true);
      setError('');
      try {
        await onShopSaved({
          shop_name: t('app.name'),
          owner_name: inferredPhone || t('auth.defaultOwner'),
          phone: inferredPhone,
          upi_id: '',
          language: i18n.language || 'en',
        });
      } catch (err) {
        setError(err.message || 'Could not open shop');
      } finally {
        setLoading(false);
      }
    };

    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-100 dark:bg-transparent px-4 py-8">
        <div className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-8 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Store className="h-6 w-6" />
            </div>

            {onCancelSetup && (
              <button
                type="button"
                disabled={loading}
                onClick={onCancelSetup}
                className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-100 active:scale-95 disabled:opacity-60"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{t('auth.backToLogin')}</span>
              </button>
            )}
          </div>

          <h2 className="mt-4 text-xl font-extrabold text-stone-900">{t('auth.setupTitle')}</h2>
          <p className="mt-1 text-sm text-stone-500">{t('auth.setupSubtitle')}</p>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form noValidate onSubmit={handleShopSetupSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">
                {t('auth.shopName')} *
              </label>
              <input
                required
                type="text"
                value={shopName}
                onChange={(e) => {
                  setShopName(e.target.value);
                  if (setupErrors.shopName) {
                    setSetupErrors((prev) => ({ ...prev, shopName: '' }));
                  }
                }}
                placeholder={t('auth.shopNamePlaceholder')}
                className={`w-full rounded-xl border px-3.5 py-3 text-sm font-medium focus:outline-none focus:ring-2 ${
                  setupErrors.shopName
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-stone-300 focus:border-emerald-600 focus:ring-emerald-200'
                }`}
              />
              {setupErrors.shopName && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">
                  {setupErrors.shopName}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">
                {t('auth.ownerName')} *
              </label>
              <input
                required
                type="text"
                value={ownerName}
                onChange={(e) => {
                  setOwnerName(e.target.value);
                  if (setupErrors.ownerName) {
                    setSetupErrors((prev) => ({ ...prev, ownerName: '' }));
                  }
                }}
                placeholder={t('auth.ownerNamePlaceholder')}
                className={`w-full rounded-xl border px-3.5 py-3 text-sm font-medium focus:outline-none focus:ring-2 ${
                  setupErrors.ownerName
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-stone-300 focus:border-emerald-600 focus:ring-emerald-200'
                }`}
              />
              {setupErrors.ownerName && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">
                  {setupErrors.ownerName}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">{t('auth.upiId')}</label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => {
                  setUpiId(e.target.value);
                  if (setupErrors.upiId) {
                    setSetupErrors((prev) => ({ ...prev, upiId: '' }));
                  }
                }}
                placeholder={t('auth.upiPlaceholder')}
                className={`w-full rounded-xl border px-3.5 py-3 text-sm font-medium focus:outline-none focus:ring-2 ${
                  setupErrors.upiId
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-stone-300 focus:border-emerald-600 focus:ring-emerald-200'
                }`}
              />
              {setupErrors.upiId && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">
                  {setupErrors.upiId}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3 text-base font-bold text-white shadow-md hover:bg-emerald-800 active:scale-[0.98]"
            >
              <CheckCircle2 className="h-5 w-5" />
              <span>{t('auth.saveShopBtn')}</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={handleSkipSetup}
              className="flex w-full items-center justify-center rounded-xl py-2 text-xs font-bold text-stone-500 hover:bg-stone-100 hover:text-stone-800 disabled:opacity-60"
            >
              {t('auth.skipSetup')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-900 via-emerald-800 to-stone-900 dark:from-stone-950 dark:via-emerald-950 dark:to-black px-4 py-8">
      <div className="w-full max-w-md">
        {/* Header Bar */}
        <div className="flex items-center justify-center gap-3 text-white">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
            <Store className="h-7 w-7 text-amber-300" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold leading-tight">{t('app.name')}</h1>
            <p className="text-xs text-emerald-100">{t('app.tagline')}</p>
          </div>
        </div>

        {/* Sign In & Sign Up Card */}
        <div className="mt-6 rounded-3xl bg-white p-6 sm:p-8 shadow-2xl">
          {/* 3-Language & Theme Selector */}
          <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl bg-stone-50 p-1.5">
            <span className="flex items-center gap-1 pl-2 text-[11px] font-bold text-stone-500">
              <Languages className="h-3.5 w-3.5 text-emerald-700" />
            </span>
            <div className="grid flex-1 grid-cols-3 gap-1">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setAppLanguage(lang.code)}
                  className={`rounded-xl py-1.5 text-[11px] font-extrabold transition ${
                    i18n.language === lang.code
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-stone-600 hover:bg-stone-200/60'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={t('app.themeLabel')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-stone-700 ring-1 ring-stone-200 active:scale-95"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            )}
          </div>

          <h2 className="text-xl font-extrabold text-stone-900">{t('auth.welcome')}</h2>
          <p className="mt-1 text-xs leading-relaxed text-stone-500">{t('auth.subtitle')}</p>

          {/* Sign In / Sign Up Tabs */}
          <div className="mt-5 grid grid-cols-2 rounded-2xl bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError('');
                setAuthErrors({ identifier: '', password: '' });
              }}
              className={`rounded-xl py-2.5 text-xs font-bold transition ${
                tab === 'login' ? 'bg-white text-emerald-800 shadow-sm' : 'text-stone-500'
              }`}
            >
              {t('auth.loginTab')}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('signup');
                setError('');
                setInfoMsg('');
                setAuthErrors({ identifier: '', password: '' });
              }}
              className={`rounded-xl py-2.5 text-xs font-bold transition ${
                tab === 'signup' ? 'bg-white text-emerald-800 shadow-sm' : 'text-stone-500'
              }`}
            >
              {t('auth.signupTab')}
            </button>
          </div>

          {!isSupabaseConfigured && (
            <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
              {t('auth.missingEnv')}
            </div>
          )}

          {infoMsg && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form noValidate onSubmit={handleAuthSubmit} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">
                {t('auth.mobileOrEmail')}
              </label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-3.5 h-4 w-4 text-stone-400" />
                <input
                  type="text"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  value={identifier}
                  onChange={(e) => {
                    const nextVal = filterAuthIdentifierInput(e.target.value);
                    setIdentifier(nextVal);
                    if (authErrors.identifier) {
                      setAuthErrors((prev) => ({ ...prev, identifier: '' }));
                    }
                  }}
                  placeholder={t('auth.mobileOrEmailPlaceholder')}
                  className={`w-full rounded-xl border py-3 pl-10 pr-3.5 text-sm font-medium focus:outline-none focus:ring-2 ${
                    authErrors.identifier
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                      : 'border-stone-300 focus:border-emerald-600 focus:ring-emerald-200'
                  }`}
                />
              </div>
              {authErrors.identifier && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">
                  {authErrors.identifier}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">
                {t('auth.password')}
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-stone-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => {
                    const nextPass = e.target.value;
                    setPassword(nextPass);
                    if (authErrors.password && nextPass.length >= 6) {
                      setAuthErrors((prev) => ({ ...prev, password: '' }));
                    }
                  }}
                  placeholder={t('auth.passwordPlaceholder')}
                  className={`w-full rounded-xl border py-3 pl-10 pr-11 text-sm font-medium focus:outline-none focus:ring-2 ${
                    authErrors.password
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                      : 'border-stone-300 focus:border-emerald-600 focus:ring-emerald-200'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {authErrors.password && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">
                  {authErrors.password}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || !isSupabaseConfigured}
              className="flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-emerald-700 px-4 py-3 text-sm font-extrabold text-white shadow-md hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-50"
            >
              {loading
                ? t('app.loading')
                : tab === 'login'
                ? t('auth.loginBtn')
                : t('auth.signupBtn')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
