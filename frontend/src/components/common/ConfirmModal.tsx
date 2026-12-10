'use client';

import { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, X } from 'lucide-react';

export type ConfirmVariant = 'primary' | 'danger' | 'warning';

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
  onConfirm: () => void | Promise<void>;
}

interface ConfirmModalProps {
  dialog: ConfirmDialogState | null;
  loading?: boolean;
  onClose: () => void;
}

export default function ConfirmModal({
  dialog,
  loading = false,
  onClose,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!dialog) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dialog, loading, onClose]);

  if (!dialog) return null;

  const variant: ConfirmVariant = dialog.variant ?? 'primary';
  const palette =
    variant === 'danger'
      ? {
          iconBg: '#ffe4e6',
          iconColor: '#be123c',
          iconBorder: '#fecdd3',
          btnClass: 'btn d',
          Icon: AlertTriangle,
        }
      : variant === 'warning'
        ? {
            iconBg: '#fef3c7',
            iconColor: '#b45309',
            iconBorder: '#fde68a',
            btnClass: 'btn warn',
            Icon: HelpCircle,
          }
        : {
            iconBg: '#dcfce7',
            iconColor: '#006a55',
            iconBorder: '#bbf7d0',
            btnClass: 'btn',
            Icon: CheckCircle2,
          };

  const { Icon } = palette;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div
        className="modal-card"
        style={{
          maxWidth: 460,
          padding: 24,
          borderRadius: 18,
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.18)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                background: palette.iconBg,
                color: palette.iconColor,
                border: `1px solid ${palette.iconBorder}`,
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <Icon size={20} />
            </div>
            <div>
              <h3
                id="confirm-modal-title"
                style={{
                  margin: 0,
                  fontSize: 16.5,
                  fontWeight: 800,
                  color: '#0f172a',
                  lineHeight: 1.3,
                }}
              >
                {dialog.title}
              </h3>
              <p
                style={{
                  margin: '8px 0 0',
                  fontSize: 13.5,
                  color: '#475569',
                  lineHeight: 1.55,
                  whiteSpace: 'pre-line',
                }}
              >
                {dialog.message}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn o sm"
            disabled={loading}
            onClick={onClose}
            aria-label="Tutup konfirmasi"
            style={{ padding: '4px 6px', borderRadius: 8, flexShrink: 0 }}
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            marginTop: 22,
          }}
        >
          <button
            type="button"
            className="btn o"
            disabled={loading}
            onClick={onClose}
          >
            {dialog.cancelLabel ?? 'Batal'}
          </button>
          <button
            type="button"
            className={palette.btnClass}
            disabled={loading}
            onClick={() => void dialog.onConfirm()}
          >
            {loading ? 'Memproses...' : (dialog.confirmLabel ?? 'Ya, Lanjutkan')}
          </button>
        </div>
      </div>
    </div>
  );
}
