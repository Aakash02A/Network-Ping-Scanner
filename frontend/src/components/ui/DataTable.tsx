import type { ReactNode } from 'react';

interface DataTableContainerProps {
  title?: string;
  subtitle?: string;
  headerActions?: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function DataTableContainer({
  title,
  subtitle,
  headerActions,
  toolbar,
  footer,
  children,
  className = '',
}: DataTableContainerProps) {
  return (
    <section className={`noc-card overflow-hidden flex flex-col ${className}`}>
      {(title || headerActions || toolbar) && (
        <header className="px-5 py-4 border-b border-noc-border flex flex-col gap-3">
          {(title || headerActions) && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                {title && (
                  <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">
                    {title}
                  </h3>
                )}
                {subtitle && (
                  <p className="text-[12px] text-noc-text-secondary mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
              {headerActions && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {headerActions}
                </div>
              )}
            </div>
          )}
          {toolbar}
        </header>
      )}

      <div className="w-full overflow-x-auto noc-scroll">{children}</div>

      {footer && (
        <footer className="px-5 py-3 border-t border-noc-border bg-noc-surface/40 flex flex-wrap items-center justify-between gap-3">
          {footer}
        </footer>
      )}
    </section>
  );
}
