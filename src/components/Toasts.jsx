import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '../lib/utils';
import { useApp } from '../lib/app';

const ICONS = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const STYLES = {
  success: 'border-emerald-400/25 text-emerald-300',
  error: 'border-rose-400/25 text-rose-300',
  warning: 'border-amber-400/25 text-amber-300',
  info: 'border-sky-400/25 text-sky-300',
};

export default function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex w-[360px] flex-col gap-2.5">
      {toasts.map((t) => {
        const Icon = ICONS[t.type] || Info;
        return (
          <div
            key={t.id}
            className={cn(
              'toast-in pointer-events-auto flex items-start gap-3 rounded-xl border bg-ink-800/95 px-4 py-3 shadow-2xl backdrop-blur-xl',
              STYLES[t.type] || STYLES.info
            )}
          >
            <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0" />
            <div className="min-w-0 flex-1">
              {t.title && <div className="text-[13px] font-semibold text-white">{t.title}</div>}
              <div className="text-[13px] leading-snug text-slate-300">{t.message}</div>
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="rounded-md p-0.5 text-slate-500 transition hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
