import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FlaskConical,
  Info,
  XCircle,
} from 'lucide-react';
import type { AlertSeverity, BackendStatus, DeviceStatus, ScanStatus } from '../types/noc';

export function SampleDataBadge() {
  return (
    <span
      role="status"
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-noc-surface border border-noc-border text-noc-text-secondary text-[11px] font-medium tracking-[0.01em] whitespace-nowrap"
    >
      <FlaskConical className="w-3.5 h-3.5 text-noc-info shrink-0" strokeWidth={1.85} aria-hidden="true" />
      <span>Sample Preview Data</span>
    </span>
  );
}

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  if (status === 'responding') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[color:var(--noc-success-soft)] text-noc-success border border-noc-success/20 text-[11.5px] font-medium whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-noc-success shrink-0" aria-hidden="true" />
        <span>Responding</span>
      </span>
    );
  }
  if (status === 'degraded') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[color:var(--noc-warning-soft)] text-noc-warning border border-noc-warning/20 text-[11.5px] font-medium whitespace-nowrap">
        <AlertTriangle className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span>Degraded</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[color:var(--noc-critical-soft)] text-noc-critical border border-noc-critical/20 text-[11.5px] font-medium whitespace-nowrap">
      <XCircle className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>No Response</span>
    </span>
  );
}

export function ScanStatusBadge({ status }: { status: ScanStatus }) {
  if (status === 'Completed') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[color:var(--noc-success-soft)] text-noc-success border border-noc-success/20 text-[11.5px] font-medium whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span>Completed</span>
      </span>
    );
  }
  if (status === 'Partial') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[color:var(--noc-warning-soft)] text-noc-warning border border-noc-warning/20 text-[11.5px] font-medium whitespace-nowrap">
        <Clock className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span>Partial</span>
      </span>
    );
  }
  if (status === 'Cancelled' || status === 'Cancelling') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-noc-surface text-noc-text-secondary border border-noc-border text-[11.5px] font-medium whitespace-nowrap">
        <XCircle className="w-3 h-3 shrink-0" strokeWidth={2} /><span>{status}</span>
      </span>
    );
  }
  if (status === 'Queued' || status === 'Running') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[color:var(--noc-info-soft)] text-noc-info border border-noc-info/20 text-[11.5px] font-medium whitespace-nowrap">
        <Clock className="w-3 h-3 shrink-0" strokeWidth={2} /><span>{status}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[color:var(--noc-critical-soft)] text-noc-critical border border-noc-critical/20 text-[11.5px] font-medium whitespace-nowrap">
      <AlertCircle className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>Failed</span>
    </span>
  );
}

export function AlertSeverityBadge({ severity }: { severity: AlertSeverity }) {
  if (severity === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[color:var(--noc-critical-soft)] text-noc-critical border border-noc-critical/25 text-[11.5px] font-medium whitespace-nowrap">
        <AlertCircle className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span>Critical</span>
      </span>
    );
  }
  if (severity === 'Warning') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[color:var(--noc-warning-soft)] text-noc-warning border border-noc-warning/25 text-[11.5px] font-medium whitespace-nowrap">
        <AlertTriangle className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span>Warning</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[color:var(--noc-info-soft)] text-noc-info border border-noc-info/25 text-[11.5px] font-medium whitespace-nowrap">
      <Info className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>Info</span>
    </span>
  );
}

export function BackendStatusIndicator({ status }: { status: BackendStatus }) {
  const cfg = {
    connected: {
      dot: 'bg-noc-success',
      badge: 'bg-[color:var(--noc-success-soft)] text-noc-success border-noc-success/25',
      label: 'Engine Connected',
      pulse: true,
    },
    connecting: {
      dot: 'bg-noc-warning',
      badge: 'bg-[color:var(--noc-warning-soft)] text-noc-warning border-noc-warning/25',
      label: 'Connecting…',
      pulse: true,
    },
    disconnected: {
      dot: 'bg-noc-text-muted',
      badge: 'bg-noc-surface text-noc-text-secondary border-noc-border',
      label: 'Disconnected',
      pulse: false,
    },
    error: {
      dot: 'bg-noc-critical',
      badge: 'bg-[color:var(--noc-critical-soft)] text-noc-critical border-noc-critical/25',
      label: 'Engine Error',
      pulse: false,
    },
  }[status];

  return (
    <span
      className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-[8px] border text-[12px] font-medium whitespace-nowrap ${cfg.badge}`}
    >
      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
        {cfg.pulse && (
          <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-60 ${cfg.dot}`} />
        )}
        <span className={`relative inline-flex rounded-full h-2 w-2 ${cfg.dot}`} />
      </span>
      <span>{cfg.label}</span>
    </span>
  );
}
