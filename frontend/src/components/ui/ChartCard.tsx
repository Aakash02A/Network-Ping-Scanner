import type { ReactNode } from 'react';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function ChartCard({
  title,
  subtitle,
  actions,
  footer,
  children,
  className = '',
}: ChartCardProps) {
  return (
    <section className={`noc-card p-5 sm:p-6 flex flex-col gap-4 ${className}`}>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">
            {title}
          </h3>
          {subtitle && (
            <p className="text-[12px] text-noc-text-secondary mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {actions}
          </div>
        )}
      </header>
      <div className="w-full min-w-0">{children}</div>
      {footer && (
        <footer className="pt-3 border-t border-noc-border-subtle flex flex-wrap items-center justify-between gap-2 text-[12px] text-noc-text-secondary">
          {footer}
        </footer>
      )}
    </section>
  );
}
