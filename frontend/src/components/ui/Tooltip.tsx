import type { ReactNode } from 'react';

interface TooltipProps {
  label: string;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'right';
  disabled?: boolean;
  className?: string;
}

export function Tooltip({
  label,
  children,
  side = 'bottom',
  disabled = false,
  className = 'inline-flex',
}: TooltipProps) {
  const posClasses =
    side === 'right'
      ? 'left-full top-1/2 -translate-y-1/2 ml-2.5'
      : side === 'top'
        ? 'bottom-full left-1/2 -translate-x-1/2 mb-2'
        : 'top-full left-1/2 -translate-x-1/2 mt-2';

  return (
    <span className={`relative group/tooltip ${className}`}>
      {children}
      {!disabled && (
        <span
          role="tooltip"
          className={`pointer-events-none opacity-0 group-hover/tooltip:opacity-100 group-focus-within/tooltip:opacity-100 transition-opacity duration-150 absolute z-50 px-2.5 py-1 rounded-[6px] bg-noc-card border border-noc-border text-noc-text text-[11.5px] font-medium whitespace-nowrap shadow-[var(--noc-shadow-elevated)] ${posClasses}`}
        >
          {label}
        </span>
      )}
    </span>
  );
}
