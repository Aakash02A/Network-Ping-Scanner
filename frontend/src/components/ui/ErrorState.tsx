import type { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';

interface ErrorStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function ErrorState({
  title,
  description,
  icon,
  action,
  className = '',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={`rounded-[12px] bg-[color:var(--noc-critical-soft)] border border-noc-critical/35 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${className}`}
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <div
          className="w-10 h-10 rounded-[10px] bg-noc-critical/15 border border-noc-critical/30 flex items-center justify-center text-noc-critical shrink-0"
          aria-hidden="true"
        >
          {icon ?? <AlertCircle className="w-5 h-5" strokeWidth={1.9} />}
        </div>
        <div className="flex flex-col gap-1 min-w-0">
          <h4 className="text-[14px] font-semibold text-noc-text">{title}</h4>
          <p className="text-[13px] leading-[1.5] text-noc-text-secondary">
            {description}
          </p>
        </div>
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}
