import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Loader2, X } from 'lucide-react';
import { avatarColor, cn, initials } from '../lib/utils';

/* ----------------------------- Avatar ----------------------------- */
export function Avatar({ name, size = 'md', className, ring = false }) {
  const sizes = {
    xs: 'h-6 w-6 text-[10px]',
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-12 w-12 text-base',
    xl: 'h-16 w-16 text-xl',
  };
  return (
    <div
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-semibold',
        avatarColor(name),
        sizes[size],
        ring && 'ring-2 ring-ink-850',
        className
      )}
    >
      {initials(name)}
    </div>
  );
}

/* ----------------------------- Badge ------------------------------ */
const BADGE = {
  neutral: 'bg-white/[0.06] text-slate-300 border-white/[0.08]',
  brand: 'bg-brand-500/15 text-brand-200 border-brand-400/25',
  success: 'bg-emerald-500/12 text-emerald-300 border-emerald-400/25',
  warning: 'bg-amber-500/12 text-amber-300 border-amber-400/25',
  danger: 'bg-rose-500/12 text-rose-300 border-rose-400/25',
  info: 'bg-sky-500/12 text-sky-300 border-sky-400/25',
};

export function Badge({ children, variant = 'neutral', dot = false, className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        BADGE[variant],
        className
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

const STATUS_MAP = {
  draft: { label: 'Draft', variant: 'neutral' },
  running: { label: 'Sending', variant: 'brand' },
  paused: { label: 'Paused', variant: 'warning' },
  completed: { label: 'Completed', variant: 'success' },
  stopped: { label: 'Stopped', variant: 'danger' },
  pending: { label: 'Pending', variant: 'neutral' },
  sent: { label: 'Sent', variant: 'info' },
  failed: { label: 'Failed', variant: 'danger' },
  replied: { label: 'Replied', variant: 'success' },
};

export function StatusBadge({ status, className }) {
  const meta = STATUS_MAP[status] || { label: status, variant: 'neutral' };
  return (
    <Badge variant={meta.variant} dot={status === 'running'} className={className}>
      {meta.label}
    </Badge>
  );
}

/* --------------------------- ProgressBar -------------------------- */
export function ProgressBar({ value = 0, className, color = 'brand', height = 'h-2', track = true }) {
  const pct = Math.max(0, Math.min(100, (value || 0) * 100));
  const colors = {
    brand: 'from-brand-400 to-brand-600',
    success: 'from-emerald-400 to-teal-500',
    warning: 'from-amber-400 to-orange-500',
    danger: 'from-rose-400 to-red-500',
    muted: 'from-slate-500 to-slate-600',
  };
  return (
    <div className={cn('w-full overflow-hidden rounded-full', track && 'bg-white/[0.07]', height, className)}>
      <div
        className={cn('h-full rounded-full bg-gradient-to-r transition-all duration-500 ease-out', colors[color])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/* ----------------------------- Toggle ----------------------------- */
export function Toggle({ checked, onChange, disabled, label, description }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3', disabled && 'cursor-not-allowed opacity-50')}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => !disabled && onChange && onChange(!checked)}
        className={cn(
          'relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200',
          checked ? 'border-brand-400/40 bg-brand-500' : 'border-white/10 bg-white/[0.08]'
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200',
            checked ? 'translate-x-6' : 'translate-x-1'
          )}
        />
      </button>
      {(label || description) && (
        <span className="min-w-0">
          {label && <span className="block text-sm font-medium text-slate-200">{label}</span>}
          {description && <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{description}</span>}
        </span>
      )}
    </label>
  );
}

/* ----------------------------- Field ------------------------------ */
export function Field({ label, hint, children, className, required }) {
  return (
    <div className={className}>
      {label && (
        <label className="label">
          {label}
          {required && <span className="ml-0.5 text-brand-300">*</span>}
        </label>
      )}
      {children}
      {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Select({ className, children, ...props }) {
  return (
    <div className="relative">
      <select
        className={cn('input appearance-none pr-9', className)}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
    </div>
  );
}

/* ----------------------------- Buttons ---------------------------- */
export function Spinner({ className }) {
  return <Loader2 className={cn('h-4 w-4 animate-spin', className)} />;
}

/* ----------------------------- Modal ------------------------------ */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md', icon: Icon }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose && onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:p-6">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <div
        className={cn(
          'modal-in relative my-auto w-full rounded-2xl border border-white/[0.08] bg-ink-850 shadow-2xl',
          widths[size]
        )}
      >
        <div className="flex items-start gap-3 border-b border-white/[0.06] px-6 py-5">
          {Icon && (
            <div className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/12 text-brand-300">
              <Icon className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-white">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-white/[0.06] px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/* --------------------------- EmptyState --------------------------- */
export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-16 text-center', className)}>
      {Icon && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.03] text-slate-500">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-200">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* --------------------------- StatCard ----------------------------- */
export function StatCard({ label, value, icon: Icon, accent = 'brand', sub, trend, onClick, delay = 0 }) {
  const accents = {
    brand: 'from-brand-500/20 to-transparent text-brand-300',
    success: 'from-emerald-500/20 to-transparent text-emerald-300',
    info: 'from-sky-500/20 to-transparent text-sky-300',
    warning: 'from-amber-500/20 to-transparent text-amber-300',
    danger: 'from-rose-500/20 to-transparent text-rose-300',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ animationDelay: `${delay}ms` }}
      className={cn(
        'card card-hover animate-fade-up group relative overflow-hidden p-5 text-left',
        onClick ? 'cursor-pointer' : 'cursor-default'
      )}
    >
      <div className="flex items-start justify-between">
        <div className={cn('flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br', accents[accent])}>
          {Icon && <Icon className="h-5 w-5" />}
        </div>
        {trend != null && (
          <span
            className={cn(
              'text-xs font-semibold',
              trend > 0 ? 'text-emerald-400' : trend < 0 ? 'text-rose-400' : 'text-slate-500'
            )}
          >
            {trend > 0 ? '+' : ''}
            {Math.round(trend)}%
          </span>
        )}
      </div>
      <div className="mt-4">
        <div className="stat-value">{value}</div>
        <div className="mt-1 text-sm font-medium text-slate-400">{label}</div>
        {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
      </div>
      <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/[0.02] blur-2xl transition group-hover:bg-white/[0.05]" />
    </button>
  );
}

/* --------------------------- Segmented ---------------------------- */
export function Segmented({ options, value, onChange, className, size = 'md' }) {
  return (
    <div className={cn('inline-flex items-center gap-1 rounded-xl border border-white/[0.07] bg-white/[0.03] p-1', className)}>
      {options.map((opt) => {
        const val = typeof opt === 'string' ? opt : opt.value;
        const label = typeof opt === 'string' ? opt : opt.label;
        const active = val === value;
        return (
          <button
            key={val}
            onClick={() => onChange(val)}
            className={cn(
              'rounded-lg font-medium transition-all duration-200',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm',
              active ? 'bg-white/[0.09] text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------- SectionHeader ------------------------- */
export function SectionHeader({ title, subtitle, action, className }) {
  return (
    <div className={cn('flex items-end justify-between gap-3', className)}>
      <div>
        <h2 className="text-base font-semibold text-white">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* ----------------------------- Check ------------------------------ */
export function Checkbox({ checked, onChange, className, disabled }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        !disabled && onChange && onChange(!checked);
      }}
      className={cn(
        'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all',
        checked ? 'border-brand-400 bg-brand-500 text-white' : 'border-white/20 bg-transparent hover:border-white/40',
        disabled && 'opacity-40',
        className
      )}
    >
      {checked && <Check className="h-3 w-3" strokeWidth={3} />}
    </button>
  );
}
