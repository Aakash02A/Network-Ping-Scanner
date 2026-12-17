import type { ReactNode } from 'react';

export type MetricTone = 'accent' | 'success' | 'warning' | 'critical' | 'info' | 'neutral';

interface MetricCardProps {
  label: string;
  value: string | number;
  unit?: string;
  supporting?: string;
  icon: ReactNode;
  tone?: MetricTone;
  trend?: { label: string; positive?: boolean };
  onClick?: () => void;
}

const TONE_MAP: Record<MetricTone, string> = {
  accent: 'bg-[color:var(--noc-accent-soft)] text-noc-accent border-noc-accent/20',
  success: 'bg-[color:var(--noc-success-soft)] text-noc-success border-noc-success/20',
  warning: 'bg-[color:var(--noc-warning-soft)] text-noc-warning border-noc-warning/20',
  critical: 'bg-[color:var(--noc-critical-soft)] text-noc-critical border-noc-critical/20',
  info: 'bg-[color:var(--noc-info-soft)] text-noc-info border-noc-info/20',
  neutral: 'bg-noc-surface text-noc-text-secondary border-noc-border',
};

const SUPPORTING_TONE: Record<MetricTone, string> = {
  accent: 'text-noc-text-secondary',
  success: 'text-noc-success',
  warning: 'text-noc-warning',
  critical: 'text-noc-critical',
  info: 'text-noc-info',
  neutral: 'text-noc-text-secondary',
};

export function MetricCard({
  label,
  value,
  unit,
  supporting,
  icon,
  tone = 'accent',
  trend,
  onClick,
}: MetricCardProps) {
  const interactiveClasses = onClick
    ? 'cursor-pointer hover:border-noc-accent/60 hover:bg-noc-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-noc-accent text-left w-full'
    : '';

  const content = (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-medium text-noc-text-secondary truncate">
          {label}
        </span>
        <span
          className={`w-8 h-8 rounded-[8px] border flex items-center justify-center shrink-0 ${TONE_MAP[tone]}`}
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>

      <div className="flex items-baseline justify-between gap-2 min-w-0">
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span className="text-[32px] font-semibold tracking-[-0.03em] leading-[1.1] tabular-nums text-noc-text">
            {value}
          </span>
          {unit && (
            <span className="text-[13px] font-medium font-mono text-noc-text-muted">
              {unit}
            </span>
          )}
        </div>
        {trend && (
          <span
            className={`text-[11.5px] font-medium font-mono tabular-nums whitespace-nowrap ${
              trend.positive === false ? 'text-noc-critical' : 'text-noc-success'
            }`}
          >
            {trend.label}
          </span>
        )}
      </div>

      {supporting && (
        <p className={`text-[12px] leading-[1.4] truncate ${SUPPORTING_TONE[tone]}`}>
          {supporting}
        </p>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`noc-card p-5 flex flex-col justify-between gap-3 transition-colors duration-150 ${interactiveClasses}`}
      >
        {content}
      </button>
    );
  }

  return (
    <article className="noc-card p-5 flex flex-col justify-between gap-3">
      {content}
    </article>
  );
}
