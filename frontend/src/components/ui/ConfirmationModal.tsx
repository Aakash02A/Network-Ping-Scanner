import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmationModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmationModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmationModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="noc-confirm-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-[440px] rounded-[14px] bg-noc-card border border-noc-border shadow-[var(--noc-shadow-elevated)] p-6 flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className={`w-10 h-10 rounded-[10px] border flex items-center justify-center shrink-0 ${
                tone === 'danger'
                  ? 'bg-[color:var(--noc-critical-soft)] border-noc-critical/30 text-noc-critical'
                  : 'bg-[color:var(--noc-accent-soft)] border-noc-accent/30 text-noc-accent'
              }`}
              aria-hidden="true"
            >
              <AlertTriangle className="w-5 h-5" strokeWidth={1.9} />
            </span>
            <div className="flex flex-col gap-1">
              <h3
                id="noc-confirm-title"
                className="text-[16px] font-semibold text-noc-text leading-[1.3]"
              >
                {title}
              </h3>
              <p className="text-[13px] leading-[1.5] text-noc-text-secondary">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close modal"
            className="p-1.5 rounded-[8px] text-noc-text-muted hover:text-noc-text hover:bg-noc-surface transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-noc-border-subtle">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 rounded-[8px] border border-noc-border bg-noc-surface text-noc-text text-[13px] font-medium hover:bg-noc-surface-hover transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`h-9 px-4 rounded-[8px] text-white text-[13px] font-medium transition-colors ${
              tone === 'danger'
                ? 'bg-noc-critical hover:opacity-90'
                : 'bg-noc-accent hover:bg-noc-accent-hover'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
