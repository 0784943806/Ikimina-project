import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, Modal } from './ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export function LogoutConfirmDialog({ open, onClose }) {
  const { logout } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const confirmRef = useRef(null);

  const close = () => {
    if (!loggingOut) onClose();
  };

  const confirm = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      onClose();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={t('appShell.logoutTitle')}
      size="sm"
      initialFocusRef={confirmRef}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={close} disabled={loggingOut}>
            {t('common.cancel')}
          </Button>
          <Button type="button" ref={confirmRef} variant="primary" loading={loggingOut} onClick={confirm}>
            {loggingOut ? t('appShell.loggingOut') : t('appShell.confirmLogout')}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
          <LogOut aria-hidden="true" className="h-5 w-5" />
        </span>
        <p className="pt-0.5 text-sm leading-relaxed text-muted">{t('appShell.logoutMessage')}</p>
      </div>
    </Modal>
  );
}

export function LogoutButton({
  trigger = 'button',
  variant = 'secondary',
  size = 'md',
  className = '',
  iconClassName = 'h-4 w-4',
  label
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const labelText = label || t('appShell.signOut');

  return (
    <>
      {trigger === 'icon' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={className || 'rounded-lg p-2 text-muted transition hover:bg-canvas hover:text-navy focus-ring'}
          title={labelText}
          aria-label={labelText}
          aria-haspopup="dialog"
        >
          <LogOut aria-hidden="true" className={iconClassName} />
        </button>
      ) : (
        <Button
          type="button"
          variant={variant}
          size={size}
          className={className}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
        >
          <LogOut aria-hidden="true" className={iconClassName} /> {labelText}
        </Button>
      )}
      <LogoutConfirmDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
