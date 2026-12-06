import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bell,
  BellRing,
  BellOff,
  CheckCheck,
  Trash2,
  X,
  AlertTriangle,
  Clock,
  RefreshCw,
  CheckCircle2,
  Send,
  ShieldAlert,
} from 'lucide-react';

function NotificationIcon({ type, severity }) {
  if (type === 'sync') {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
        <RefreshCw className="h-4 w-4" />
      </div>
    );
  }
  if (type === 'expiry' || type === 'baki') {
    return (
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
          severity === 'critical'
            ? 'bg-red-100 text-red-700'
            : 'bg-amber-100 text-amber-800'
        }`}
      >
        <Clock className="h-4 w-4" />
      </div>
    );
  }
  return (
    <div
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
        severity === 'critical'
          ? 'bg-red-100 text-red-700'
          : 'bg-amber-100 text-amber-800'
      }`}
    >
      <AlertTriangle className="h-4 w-4" />
    </div>
  );
}

export default function NotificationPanel({
  isOpen,
  onClose,
  notifications = [],
  readIds,
  unreadCount = 0,
  onMarkAllRead,
  onClearAll,
  onSelectNotification,
  pushSupported = false,
  alertsActive = false,
  pushBusy = false,
  pushFeedback = '',
  blockedModalOpen = false,
  blockedModalFeedback = '',
  onTurnOnClick,
  onRecheckBlocked,
  onCloseBlockedModal,
  onDisablePush,
  onTestPush,
}) {
  const { t } = useTranslation();

  const blockedSteps = [
    t('notifications.blockedStep1'),
    t('notifications.blockedStep2'),
    t('notifications.blockedStep3'),
    t('notifications.blockedStep4'),
  ];

  return (
    <>
      {isOpen && (
        <>
          {/* Click-outside backdrop */}
          <div
            className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]"
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Dropdown Panel */}
          <div
            role="dialog"
            aria-label={t('notifications.title')}
            className="fixed right-3 top-14 z-50 w-[calc(100vw-24px)] max-w-sm overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl sm:right-6 lg:right-8"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="h-4 w-4 shrink-0 text-emerald-700" />
                <h3 className="truncate text-sm font-extrabold text-stone-900">
                  {t('notifications.title')}
                </h3>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700">
                    {unreadCount}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close notifications"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-600 hover:bg-stone-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Quick Actions Bar: Mark All Read & Clear All */}
            {notifications.length > 0 && (
              <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-4 py-2">
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>{t('notifications.markAllRead')}</span>
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  onClick={onClearAll}
                  className="flex items-center gap-1 rounded-xl bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('notifications.clearAll')}</span>
                </button>
              </div>
            )}

            {/* Notification Turn On / Active Bar */}
            {pushSupported && (
              <div className="border-b border-stone-100 bg-stone-50 px-4 py-2.5">
                {alertsActive ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                      <BellRing className="h-3.5 w-3.5" />
                      <span>{t('notifications.alertsActive')}</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={onTestPush}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        <Send className="h-3 w-3" />
                        <span>{t('notifications.testBtn')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={onDisablePush}
                        className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2 py-1 text-[11px] font-bold text-stone-600 hover:bg-stone-100 disabled:opacity-60"
                      >
                        <BellOff className="h-3 w-3" />
                        <span>{t('notifications.disableBtn')}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-stone-600">
                      {t('notifications.enableHint')}
                    </p>
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={onTurnOnClick}
                      className="flex shrink-0 items-center gap-1 rounded-xl bg-emerald-700 px-2.5 py-1.5 text-[11px] font-extrabold text-white shadow-sm hover:bg-emerald-800 active:scale-95 disabled:opacity-60"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      <span>{t('notifications.enableBtn')}</span>
                    </button>
                  </div>
                )}

                {pushFeedback && (
                  <p className="mt-1.5 text-[11px] font-semibold leading-snug text-emerald-700">
                    {pushFeedback}
                  </p>
                )}
              </div>
            )}

            {/* Notifications List */}
            <div className="max-h-80 overflow-y-auto divide-y divide-stone-100">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-8 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <p className="mt-2.5 text-xs font-bold text-stone-700">
                    {t('notifications.allClearTitle')}
                  </p>
                  <p className="mt-0.5 text-[11px] text-stone-500">
                    {t('notifications.allClearSubtitle')}
                  </p>
                </div>
              ) : (
                notifications.map((item) => {
                  const isRead = readIds?.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectNotification(item)}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-stone-50 ${
                        isRead ? 'opacity-70' : ''
                      }`}
                    >
                      <NotificationIcon type={item.type} severity={item.severity} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-xs font-extrabold text-stone-900">
                            {item.title}
                          </p>
                          {!isRead && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug text-stone-600">
                          {item.body}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}

      {/* Dedicated Popup Card when Browser Settings Block Notifications */}
      {blockedModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={onCloseBlockedModal}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label={t('notifications.blockedModalTitle')}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-stone-200 bg-white p-5 sm:p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <h3 className="text-sm sm:text-base font-extrabold leading-snug text-stone-900">
                  {t('notifications.blockedModalTitle')}
                </h3>
              </div>
              <button
                type="button"
                onClick={onCloseBlockedModal}
                aria-label={t('notifications.closeBtn')}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-600 hover:bg-stone-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-stone-600">
              {t('notifications.blockedModalSubtitle')}
            </p>

            <ol className="mt-3 space-y-2 rounded-2xl border border-stone-200 bg-stone-50 p-3.5">
              {blockedSteps.map((stepText, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs text-stone-800">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-[10px] font-extrabold text-white">
                    {idx + 1}
                  </span>
                  <span className="leading-snug">{stepText}</span>
                </li>
              ))}
            </ol>

            <p className="mt-2.5 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
              {t('notifications.blockedIncognitoHint')}
            </p>

            {blockedModalFeedback && (
              <p className="mt-2.5 rounded-xl bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700">
                {blockedModalFeedback}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onRecheckBlocked}
                className="flex min-h-[42px] items-center justify-center rounded-xl bg-emerald-700 px-3 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-800 active:scale-[0.98]"
              >
                {t('notifications.checkAgainBtn')}
              </button>
              <button
                type="button"
                onClick={onCloseBlockedModal}
                className="flex min-h-[42px] items-center justify-center rounded-xl border border-stone-200 bg-stone-100 px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-200 active:scale-[0.98]"
              >
                {t('notifications.closeBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
