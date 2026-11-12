import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function AuthField({ label, htmlFor, hint, error, children, className = '' }) {
  return (
    <div className={`space-y-1 ${className}`}>
      {label ? (
        <label htmlFor={htmlFor} className="block text-[13px] font-medium leading-4 text-[#172554] sm:text-sm sm:leading-5">
          {label}
        </label>
      ) : null}
      {children}
      {hint && !error ? <p className="text-xs leading-relaxed text-[#64748B]">{hint}</p> : null}
      {error ? (
        <p className="flex items-start gap-1.5 text-xs font-medium leading-snug text-[#DC2626]">
          <AlertCircle aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

export function AuthInput({ icon: Icon, trailing, className = '', ...props }) {
  return (
    <div className="group relative">
      {Icon ? (
        <Icon
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B] transition-colors duration-200 group-focus-within:text-[#2563EB]"
        />
      ) : null}
      <input
        className={`auth-input w-full rounded-xl border border-[#E2E8F0] bg-white py-[11px] text-sm text-[#172554] shadow-sm outline-none transition-all duration-200 placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/10 disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:text-[#64748B] sm:py-3 ${
          Icon ? 'pl-11' : 'px-4'
        } ${trailing ? 'pr-12' : 'pr-4'} ${className}`}
        {...props}
      />
      {trailing}
    </div>
  );
}

export function PasswordToggle({ visible, onToggle }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
      aria-pressed={visible}
      className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] transition-colors duration-200 hover:bg-[#F1F5F9] hover:text-[#2563EB] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
    >
      {visible ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
    </button>
  );
}

export function AuthButton({ loading = false, className = '', children, disabled, ...props }) {
  return (
    <button
      className={`inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors duration-200 hover:bg-[#1D4ED8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#93C5FD] disabled:shadow-none ${className}`}
      disabled={loading || disabled}
      {...props}
    >
      {loading ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

export function AuthAlert({ message }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-snug text-[#DC2626]"
    >
      <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
