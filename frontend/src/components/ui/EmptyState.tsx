import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`w-full px-6 py-12 flex flex-col items-center justify-center text-center ${className}`}
    >
      <div
        className="w-12 h-12 rounded-[12px] bg-noc-surface border border-noc-border flex items-center justify-center text-noc-text-secondary mb-4"
        aria-hidden="true"
      >
        {icon}
      </div>
      <div className="w-full max-w-[440px] flex flex-col items-center gap-2">
        <h4 className="text-[16px] font-semibold leading-[1.3] text-noc-text">
          {title}
        </h4>
        <p className="text-[13px] leading-[1.55] text-noc-text-secondary">
          {description}
        </p>
      </div>
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">{action}</div>}
    </div>
  );
}
