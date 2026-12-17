import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useNoc, type ToastTone } from '../../context/NocContext';

const TONE_STYLES: Record<ToastTone, { border: string; iconColor: string }> = {
  success: { border: 'border-noc-success/40', iconColor: 'text-noc-success' },
  info: { border: 'border-noc-info/40', iconColor: 'text-noc-info' },
  warning: { border: 'border-noc-warning/40', iconColor: 'text-noc-warning' },
  critical: { border: 'border-noc-critical/40', iconColor: 'text-noc-critical' },
};

function ToastIcon({ tone }: { tone: ToastTone }) {
  const cls = `w-4 h-4 shrink-0 ${TONE_STYLES[tone].iconColor}`;
  if (tone === 'success') return <CheckCircle2 className={cls} strokeWidth={2} />;
  if (tone === 'warning') return <AlertTriangle className={cls} strokeWidth={2} />;
  if (tone === 'critical') return <AlertCircle className={cls} strokeWidth={2} />;
  return <Info className={cls} strokeWidth={2} />;
}

export function ToastContainer() {
  const { toasts, dismissToast } = useNoc();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-full max-w-[360px] pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto rounded-[10px] bg-noc-card border ${TONE_STYLES[toast.tone].border} shadow-[var(--noc-shadow-elevated)] px-4 py-3 flex items-start gap-3`}
        >
          <span className="mt-0.5" aria-hidden="true">
            <ToastIcon tone={toast.tone} />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-medium text-noc-text leading-[1.35]">
              {toast.title}
            </p>
            {toast.message && (
              <p className="text-[12px] text-noc-text-secondary mt-0.5 leading-[1.4]">
                {toast.message}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="p-1 rounded-[6px] text-noc-text-muted hover:text-noc-text hover:bg-noc-surface transition-colors"
          >
            <X className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>
      ))}
    </div>
  );
}
