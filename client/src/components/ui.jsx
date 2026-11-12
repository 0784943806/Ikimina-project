import { forwardRef, useEffect, useId, useRef } from 'react';
import { X, Loader2, ChevronLeft, ChevronRight, Inbox, AlertTriangle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { statusTone, humanize } from '../utils/format.js';
import Illustration from './media/Illustration.jsx';

const VARIANTS = {
  primary: 'bg-brand text-white shadow-sm hover:bg-brand-strong disabled:bg-blue-300',
  secondary: 'border border-line bg-surface text-navy hover:bg-canvas',
  success: 'bg-success-strong text-white shadow-sm hover:bg-green-800',
  danger: 'bg-danger-strong text-white shadow-sm hover:bg-red-800',
  ghost: 'text-muted hover:bg-canvas hover:text-navy',
  subtle: 'bg-brand-soft text-brand-strong hover:bg-blue-100'
};

const SIZES = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2.5 text-sm',
  lg: 'px-5 py-3 text-sm'
};

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading = false, className = '', children, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition focus-ring disabled:cursor-not-allowed disabled:opacity-70 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      disabled={loading || props.disabled}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {children}
    </button>
  );
});

export function Field({ label, hint, error, required, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      {label ? (
        <span className="mb-1.5 block text-sm font-medium text-navy">
          {label} {required ? <span className="text-danger">*</span> : null}
        </span>
      ) : null}
      {children}
      {hint && !error ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
      {error ? <span className="mt-1 block text-xs font-medium text-danger">{error}</span> : null}
    </label>
  );
}

const inputClass =
  'w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-navy shadow-sm placeholder:text-muted-soft focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:bg-canvas disabled:text-muted';

export function Input({ className = '', ...props }) {
  return <input className={`${inputClass} ${className}`} {...props} />;
}

export function Textarea({ className = '', rows = 4, ...props }) {
  return <textarea rows={rows} className={`${inputClass} resize-y ${className}`} {...props} />;
}

export function Select({ className = '', children, ...props }) {
  return (
    <select className={`${inputClass} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Card({ className = '', children }) {
  return <section className={`card ${className}`}>{children}</section>;
}

export function CardHeader({ title, description, action, className = '' }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 border-b border-line-soft px-5 py-4 ${className}`}>
      <div>
        <h2 className="text-base font-semibold text-navy">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ className = '', children }) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}

export function Badge({ status, children, className = '' }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${status ? statusTone(status) : 'bg-canvas text-muted ring-line'} ${className}`}>
      {children || humanize(status)}
    </span>
  );
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'blue' }) {
  const tones = {
    blue: 'bg-brand-soft text-brand',
    emerald: 'bg-emerald-50 text-success',
    amber: 'bg-amber-50 text-warning',
    red: 'bg-red-50 text-danger',
    slate: 'bg-canvas text-muted'
  };
  return (
    <div className="card flex items-start gap-4 p-5">
      {Icon ? (
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${tones[tone]}`}>
          <Icon className="h-5 w-5" />
        </div>
      ) : null}
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted">{label}</p>
        <p className="mt-1 truncate text-2xl font-bold tracking-tight text-navy">{value}</p>
        {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}

export function PageHeader({ title, description, actions, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy sm:text-[1.75rem]">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p> : null}
        {children}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Spinner({ className = 'h-8 w-8' }) {
  return <Loader2 className={`animate-spin text-brand ${className}`} />;
}

export function PageLoader({ label }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-sm text-muted">
      <Spinner />
      {label || t('common.loading')}
    </div>
  );
}

export function EmptyState({ title, description, action, icon: Icon = Inbox, illustration }) {
  const art =
    typeof illustration === 'string' ? (
      <Illustration name={illustration} decorative width={240} height={180} className="mx-auto h-auto w-full" />
    ) : (
      illustration
    );

  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {art ? (
        <div className="mb-4 w-full max-w-[168px]">{art}</div>
      ) : (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-canvas text-muted-soft ring-1 ring-line">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-navy">{title}</h3>
      {description ? <p className="mt-1 max-w-sm text-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  const { t } = useTranslation();
  return (
    <div className="card flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <AlertTriangle className="h-8 w-8 text-warning" />
      <div>
        <p className="text-sm font-semibold text-navy">{t('common.couldNotLoad')}</p>
        <p className="mt-1 text-sm text-muted">{error?.message || t('common.pleaseTryAgain')}</p>
      </div>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {t('common.tryAgain')}
        </Button>
      ) : null}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, size = 'md', initialFocusRef }) {
  const { t } = useTranslation();
  const titleId = useId();
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const restoreFocusRef = useRef(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;

    restoreFocusRef.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const getFocusable = () =>
      dialogRef.current
        ? Array.from(
            dialogRef.current.querySelectorAll(
              'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          )
        : [];

    const focusTimer = window.setTimeout(() => {
      const target = initialFocusRef?.current || getFocusable()[0] || dialogRef.current;
      target?.focus();
    }, 0);

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      const previous = restoreFocusRef.current;
      if (previous?.isConnected) previous.focus();
    };
  }, [open, initialFocusRef]);

  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="absolute inset-0 bg-navy/50 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`dialog-enter relative max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-line bg-surface shadow-2xl ${widths[size]}`}
      >
        <div className="flex items-start justify-between border-b border-line-soft px-6 py-4">
          <h3 id={titleId} className="text-base font-semibold text-navy">{title}</h3>
          <button className="rounded-lg p-1.5 text-muted transition hover:bg-canvas hover:text-navy focus-ring" onClick={onClose} aria-label={t('common.close')}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-line-soft px-6 py-4">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Pagination({ pagination, onPage }) {
  const { t } = useTranslation();
  if (!pagination) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft px-4 py-3 text-sm text-muted">
      <span>
        {t('common.pageOf', { page: pagination.page, totalPages: pagination.totalPages, total: pagination.total })}
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={pagination.page <= 1} onClick={() => onPage(pagination.page - 1)}>
          <ChevronLeft className="h-4 w-4" /> {t('common.previous')}
        </Button>
        <Button variant="secondary" size="sm" disabled={pagination.page >= pagination.totalPages} onClick={() => onPage(pagination.page + 1)}>
          {t('common.next')} <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export function ProgressBar({ value, max, tone = 'blue' }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const tones = { blue: 'bg-brand', emerald: 'bg-success', amber: 'bg-warning' };
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-line-soft">
      <div className={`h-full rounded-full ${tones[tone]}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
