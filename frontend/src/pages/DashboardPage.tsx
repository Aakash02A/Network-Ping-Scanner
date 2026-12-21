import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowRight, BellRing, CheckCircle2, Cpu, Gauge, Network, Radar, RefreshCw, Server, ShieldCheck, WifiOff } from 'lucide-react';
import { AlertSeverityBadge, BackendStatusIndicator } from '../components/StatusBadge';
import { ChartCard, DataTableContainer, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader } from '../components/ui';
import { API_BASE_URL, scannerApi, type BackendScanStatus, type DeviceObservedStatus } from '../api/client';
import { useNoc } from '../context/NocContext';
import { loadDashboardData, type DashboardData, type DashboardTrendPoint } from './dashboardData.mjs';

type TrendRange = '2h' | '12h' | '24h';
type TrendMetric = 'latency' | 'hosts';

function MetricStatus({ label, tone }: { label: string; tone: 'success' | 'warning' | 'critical' | 'muted' }) {
  const colors = {
    success: 'text-noc-success bg-[color:var(--noc-success-soft)] border-noc-success/20',
    warning: 'text-noc-warning bg-[color:var(--noc-warning-soft)] border-noc-warning/20',
    critical: 'text-noc-critical bg-[color:var(--noc-critical-soft)] border-noc-critical/20',
    muted: 'text-noc-text-secondary bg-noc-surface border-noc-border',
  }[tone];
  return <span className={`inline-flex items-center px-2.5 py-1 rounded-[6px] border text-[11.5px] font-medium whitespace-nowrap ${colors}`}>{label}</span>;
}

function deviceStatus(status: DeviceObservedStatus) {
  if (status === 'response') return { label: 'Responding', tone: 'success' as const };
  if (status === 'no_response') return { label: 'No Response', tone: 'critical' as const };
  return { label: 'Probe Error', tone: 'warning' as const };
}

function scanStatus(status: BackendScanStatus) {
  const label = status.replaceAll('_', ' ');
  const tone = status === 'completed' ? 'success' : status === 'partial' ? 'warning' : status === 'failed' ? 'critical' : 'muted';
  return <MetricStatus label={label} tone={tone} />;
}

function timestamp(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

function scanDuration(start: string | null, end: string | null) {
  if (!start || !end) return '—';
  const seconds = Math.max(0, Math.round((Date.parse(end) - Date.parse(start)) / 1000));
  if (!Number.isFinite(seconds)) return '—';
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function chartGeometry(series: DashboardTrendPoint[], metric: TrendMetric) {
  const values = series.map((point) => metric === 'latency' ? point.latencyMs : point.hosts);
  const present = values.filter((value): value is number => value !== null);
  const topY = 18;
  const bottomY = 166;
  if (!present.length) return { points: [], paths: [], min: '—', avg: '—', peak: '—', minVal: 0, maxVal: 0, topY, bottomY };
  const minVal = metric === 'latency' ? 0 : 0;
  const maxVal = Math.max(metric === 'latency' ? 1 : 1, Math.ceil(Math.max(...present) * 1.15));
  const span = Math.max(1, maxVal - minVal);
  const points = series.flatMap((point, index) => {
    const value = values[index];
    if (value === null) return [];
    const x = 48 + index * (572 / Math.max(1, series.length - 1));
    const y = bottomY - ((value - minVal) / span) * (bottomY - topY);
    return [{ ...point, value, x: Math.round(x), y: Math.round(y), index }];
  });
  const runs: typeof points[] = [];
  for (const point of points) {
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1].index === point.index - 1) last.push(point);
    else runs.push([point]);
  }
  const paths = runs.map((run) => run.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' '));
  const decimals = metric === 'latency' ? 1 : 0;
  return {
    points, paths, min: Math.min(...present).toFixed(decimals),
    avg: (present.reduce((sum, value) => sum + value, 0) / present.length).toFixed(decimals),
    peak: Math.max(...present).toFixed(decimals), minVal, maxVal, topY, bottomY,
  };
}

export function DashboardPage() {
  const { settings, navigate, setSelectedDeviceIp, backendStatus, setBackendStatus } = useNoc();
  const [trendRange, setTrendRange] = useState<TrendRange>('24h');
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('latency');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const requestSequence = useRef(0);

  const load = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError(undefined);
    setData(null);
    setBackendStatus('connecting');
    try {
      const result = await loadDashboardData(scannerApi, trendRange);
      if (sequence !== requestSequence.current) return;
      setData(result);
      setBackendStatus('connected');
    } catch (err) {
      if (sequence !== requestSequence.current) return;
      setData(null);
      setBackendStatus('error');
      setError(err instanceof Error ? err.message : 'Dashboard data could not be loaded.');
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [trendRange]);

  useEffect(() => {
    void load();
    return () => { requestSequence.current += 1; };
  }, [load]);

  const devices = data?.inventory.items ?? [];
  const deviceCounts = data?.inventory.counts;
  const totalDiscovered = data?.inventory.total;
  const avgLatency = useMemo(() => {
    const valid = devices.filter((device) => device.observed_status === 'response' && device.last_response_time_ms !== null);
    return valid.length ? (valid.reduce((sum, device) => sum + (device.last_response_time_ms ?? 0), 0) / valid.length).toFixed(1) : null;
  }, [devices]);
  const recentScans = data?.scans ?? [];
  const keyDevices = devices.slice(0, 5);
  const series = data?.trends ?? [];
  const geometry = useMemo(() => chartGeometry(series, trendMetric), [series, trendMetric]);
  const availability = data?.availability.percentage ?? null;
  const availabilityLabel = availability === null ? 'Insufficient data' : `${availability.toFixed(2)}%`;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Operations Overview"
        subtitle="Fleet-wide ICMP reachability, round-trip latency telemetry, and recent discovery activity"
        actions={<>
          <button type="button" onClick={() => navigate('live-monitor')} className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-surface text-noc-text text-[13px] font-medium inline-flex items-center gap-2 hover:bg-noc-surface-hover transition-colors"><Activity className="w-4 h-4 text-noc-success" strokeWidth={1.9} /><span>Live Monitor</span></button>
          <button type="button" onClick={() => navigate('scanner')} className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-primary-foreground text-[13px] font-medium inline-flex items-center gap-2 transition-colors"><Radar className="w-4 h-4" strokeWidth={1.9} /><span>New Subnet Scan</span></button>
        </>}
      />

      {error && <ErrorState title="Dashboard data unavailable" description={error} action={<button type="button" onClick={() => void load()} className="h-9 px-4 rounded-[8px] bg-noc-critical text-white text-[13px] font-medium">Retry</button>} />}
      {loading && <section className="noc-card"><LoadingState label="Loading current backend data…" /></section>}

      {!loading && !error && data && <>
        <section aria-label="Key network metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          <MetricCard label="Total Discovered" value={totalDiscovered ?? 0} supporting={`Across ${data.networks.total} configured networks`} icon={<Server className="w-4 h-4" strokeWidth={1.9} />} tone="accent" onClick={() => navigate('devices')} />
          <MetricCard label="Responding Devices" value={deviceCounts?.responding ?? 0} supporting="Latest persisted inventory response" icon={<CheckCircle2 className="w-4 h-4" strokeWidth={1.9} />} tone="success" onClick={() => navigate('devices')} />
          <MetricCard label="No Ping Response" value={deviceCounts?.no_response ?? 0} supporting={`${deviceCounts?.probe_error ?? 0} probe errors are separate`} icon={<WifiOff className="w-4 h-4" strokeWidth={1.9} />} tone="critical" onClick={() => navigate('devices')} />
          <MetricCard label="Average Latency" value={avgLatency ?? 'No successful responses'} unit={avgLatency === null ? undefined : 'ms'} supporting="Latest successful inventory RTTs" icon={<Gauge className="w-4 h-4" strokeWidth={1.9} />} tone="info" onClick={() => navigate('devices')} />
          <MetricCard label="Network Availability" value={availabilityLabel} supporting={availability === null ? `Insufficient coverage · ${data.availability.coverage.toFixed(2)}% average` : 'Matches Availability · 24 hours'} icon={<ShieldCheck className="w-4 h-4" strokeWidth={1.9} />} tone={availability === null ? 'warning' : 'success'} onClick={() => navigate('availability')} />
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <ChartCard className="xl:col-span-8" title="Network Activity & Latency Trends" subtitle={trendMetric === 'latency' ? 'Mean successful ICMP RTT from persisted monitoring observations' : 'Unique responding targets observed in each time bucket'}
            actions={<div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-0.5 rounded-[8px] bg-noc-bg border border-noc-border" role="group" aria-label="Chart metric">
                {([['latency', 'Latency (ms)'], ['hosts', 'Active Hosts']] as const).map(([metric, label]) => <button key={metric} type="button" onClick={() => { setTrendMetric(metric); setHoveredIdx(null); }} className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition-colors ${trendMetric === metric ? 'bg-noc-accent text-primary-foreground' : 'text-noc-text-secondary hover:text-noc-text'}`}>{label}</button>)}
              </div>
              <div className="inline-flex p-0.5 rounded-[8px] bg-noc-bg border border-noc-border" role="group" aria-label="Time window">
                {(['2h', '12h', '24h'] as const).map((range) => <button key={range} type="button" onClick={() => { setTrendRange(range); setHoveredIdx(null); }} className={`px-2.5 py-1 rounded-[6px] text-[12px] font-mono font-medium transition-colors ${trendRange === range ? 'bg-noc-surface text-noc-text border border-noc-border' : 'text-noc-text-muted hover:text-noc-text border border-transparent'}`}>{range}</button>)}
              </div>
            </div>}
            footer={<><div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-[12px]"><span>Min: <strong className="text-noc-text">{geometry.min}{geometry.min !== '—' ? (trendMetric === 'latency' ? ' ms' : ' hosts') : ''}</strong></span><span>Avg: <strong className="text-noc-text">{geometry.avg}{geometry.avg !== '—' ? (trendMetric === 'latency' ? ' ms' : ' hosts') : ''}</strong></span><span>Peak: <strong className="text-noc-text">{geometry.peak}{geometry.peak !== '—' ? (trendMetric === 'latency' ? ' ms' : ' hosts') : ''}</strong></span></div><button type="button" onClick={() => navigate('live-monitor')} className="inline-flex items-center gap-1 text-[12px] font-medium text-noc-accent hover:text-noc-accent-hover transition-colors"><span>Open Live Monitor</span><ArrowRight className="w-3.5 h-3.5" strokeWidth={2} /></button></>}
          >
            {geometry.points.length === 0 ? <div className="h-[200px] flex items-center justify-center text-sm text-noc-text-secondary">No persisted monitoring observations in this time range.</div> : <div className="relative w-full">
              <svg viewBox="0 0 640 198" className="w-full h-[200px] overflow-visible" role="img" aria-label="Persisted network latency and activity trend chart">
                {[0, 0.5, 1].map((fraction) => { const y = Math.round(geometry.topY + fraction * (geometry.bottomY - geometry.topY)); const label = Math.round(geometry.maxVal - fraction * (geometry.maxVal - geometry.minVal)); return <g key={fraction}><line x1="48" y1={y} x2="620" y2={y} stroke="var(--noc-border)" strokeWidth="1" strokeDasharray={fraction === 1 ? undefined : '3 4'} /><text x="40" y={y + 4} textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">{label}{trendMetric === 'latency' ? 'ms' : ''}</text></g>; })}
                {geometry.paths.map((path, index) => <path key={index} d={path} fill="none" stroke={trendMetric === 'latency' ? 'hsl(var(--chart-1))' : 'hsl(var(--chart-2))'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />)}
                {geometry.points.map((point) => <g key={point.start}><circle cx={point.x} cy={point.y} r={hoveredIdx === point.index ? 5 : 3.5} fill="var(--noc-surface)" stroke={trendMetric === 'latency' ? 'hsl(var(--chart-1))' : 'hsl(var(--chart-2))'} strokeWidth="2.2" onMouseEnter={() => setHoveredIdx(point.index)} onMouseLeave={() => setHoveredIdx(null)} /><circle cx={point.x} cy={point.y} r="14" fill="transparent" onMouseEnter={() => setHoveredIdx(point.index)} onMouseLeave={() => setHoveredIdx(null)} /><text x={point.x} y="186" textAnchor={point.index === 0 ? 'start' : point.index === series.length - 1 ? 'end' : 'middle'} fill={hoveredIdx === point.index ? 'var(--noc-text)' : 'var(--noc-text-muted)'} className="font-mono text-[11px]">{point.label}</text></g>)}
              </svg>
              {hoveredIdx !== null && geometry.points.find((point) => point.index === hoveredIdx) && (() => { const point = geometry.points.find((item) => item.index === hoveredIdx)!; return <div className="absolute top-2 right-2 px-3 py-1.5 rounded-[8px] bg-noc-surface border border-noc-border shadow-[var(--noc-shadow-elevated)] flex items-center gap-2 pointer-events-none"><span className="text-[11.5px] font-mono text-noc-text-secondary">{point.label}</span><span className="text-[12.5px] font-mono font-semibold tabular-nums text-noc-text">{trendMetric === 'latency' ? `${point.value.toFixed(1)} ms` : `${point.value} hosts`}</span></div>; })()}
            </div>}
          </ChartCard>

          <section className="xl:col-span-4 noc-card p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex flex-col gap-4"><header className="flex items-start justify-between gap-3"><div><h3 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">Collector Engine Status</h3><p className="text-[12px] text-noc-text-secondary mt-0.5">Backend health and monitoring state</p></div><BackendStatusIndicator status={backendStatus} /></header>
              <dl className="grid grid-cols-1 gap-2.5">
                <div className="noc-surface px-3.5 py-2.5 flex items-center justify-between gap-3"><dt className="inline-flex items-center gap-2 text-[12.5px] text-noc-text-secondary"><Network className="w-4 h-4 text-noc-accent" strokeWidth={1.85} /><span>API Endpoint</span></dt><dd className="font-mono text-[12px] tabular-nums text-noc-text truncate">{API_BASE_URL.replace(/^https?:\/\//, '')}</dd></div>
                <div className="noc-surface px-3.5 py-2.5 flex items-center justify-between gap-3"><dt className="inline-flex items-center gap-2 text-[12.5px] text-noc-text-secondary"><Cpu className="w-4 h-4 text-noc-info" strokeWidth={1.85} /><span>Probe Configuration</span></dt><dd className="font-mono text-[12px] tabular-nums text-noc-text">{settings.defaultConcurrency} workers · {settings.defaultTimeoutMs} ms</dd></div>
                <div className="noc-surface px-3.5 py-2.5 flex items-center justify-between gap-3"><dt className="inline-flex items-center gap-2 text-[12.5px] text-noc-text-secondary"><Activity className="w-4 h-4 text-noc-success" strokeWidth={1.85} /><span>Active Sessions</span></dt><dd className="font-mono text-[12px] tabular-nums text-noc-text">{data.activeSessionCount}</dd></div>
              </dl>
            </div>
            <div className="flex items-center gap-2 pt-3 border-t border-noc-border-subtle"><button type="button" onClick={() => void load()} className="flex-1 h-9 px-3 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-[12.5px] font-medium text-noc-text inline-flex items-center justify-center gap-1.5 transition-colors"><RefreshCw className="w-3.5 h-3.5" strokeWidth={1.9} /><span>Refresh Data</span></button><button type="button" onClick={() => navigate('settings')} className="h-9 px-3.5 rounded-[8px] bg-noc-accent/15 border border-noc-accent/30 hover:bg-noc-accent/25 text-[12.5px] font-medium text-noc-text transition-colors">Configure</button></div>
          </section>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <section className="xl:col-span-5 noc-card overflow-hidden flex flex-col">
            <header className="px-5 py-4 border-b border-noc-border flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5"><BellRing className="w-4 h-4 text-noc-text-muted" strokeWidth={1.9} /><div><h3 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">Active Alerts</h3><p className="text-[12px] text-noc-text-secondary">{data.alerts.summary ? `${data.alerts.summary.active} active · ${data.alerts.summary.acknowledged} acknowledged` : 'Persisted alert service'}</p></div></div>
              <button type="button" onClick={() => navigate('alerts')} className="text-[12.5px] font-medium text-noc-accent hover:text-noc-accent-hover inline-flex items-center gap-1 whitespace-nowrap"><span>View All</span><ArrowRight className="w-3.5 h-3.5" strokeWidth={2} /></button>
            </header>
            {data.alerts.error ? <div className="p-4"><ErrorState title="Alert data unavailable" description={data.alerts.error} action={<button type="button" onClick={() => void load()} className="h-8 px-3 rounded-[7px] bg-noc-critical text-white text-[12px] font-medium">Retry</button>} /></div>
              : data.alerts.items.length === 0 ? <EmptyState icon={<BellRing className="w-5 h-5" />} title="No active alerts" description="No active or acknowledged alert events are stored." />
                : <ul className="divide-y divide-noc-border-subtle">{data.alerts.items.map((alert) => <li key={alert.alert_id} className="px-5 py-3 flex items-start gap-3"><AlertSeverityBadge severity={alert.severity} /><div className="min-w-0 flex-1"><p className="text-[12.5px] font-medium text-noc-text truncate" title={alert.description}>{alert.description}</p><p className="mt-1 text-[11.5px] text-noc-text-secondary">{alert.device_name} · <span className="font-mono">{alert.ip_address}</span></p></div><span className="text-[11px] text-noc-text-muted shrink-0">{alert.status}</span></li>)}</ul>}
          </section>

          <DataTableContainer className="xl:col-span-7" title="Recent Scan Activity" subtitle="Latest persisted scan history" headerActions={<button type="button" onClick={() => navigate('scan-history')} className="text-[12.5px] font-medium text-noc-accent hover:text-noc-accent-hover inline-flex items-center gap-1 whitespace-nowrap"><span>Full Archive</span><ArrowRight className="w-3.5 h-3.5" strokeWidth={2} /></button>}>
            <table className="w-full text-left border-collapse"><thead><tr className="border-b border-noc-border bg-noc-surface/40"><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">Scan ID</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">Target</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">Duration</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">Responders</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">Status</th></tr></thead>
              <tbody className="divide-y divide-noc-border-subtle">{recentScans.length ? recentScans.map((scan) => <tr key={scan.scan_id} onClick={() => navigate('scan-history')} className="cursor-pointer hover:bg-noc-surface/50 transition-colors"><td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text" title={scan.scan_id}>{scan.scan_id.slice(0, 8)}</td><td className="px-4 py-3 font-mono text-[12.5px] tabular-nums text-noc-text">{scan.target}</td><td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text-secondary text-right">{scanDuration(scan.start_time, scan.completion_time)}</td><td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text text-right">{scan.responding_targets}/{scan.total_targets}</td><td className="px-4 py-3">{scanStatus(scan.status)}</td></tr>) : <tr><td colSpan={5} className="px-4 py-8 text-center text-[13px] text-noc-text-secondary">No scan history is available.</td></tr>}</tbody>
            </table>
          </DataTableContainer>
        </div>

        <DataTableContainer title="Monitored Infrastructure Hosts" subtitle="Latest persisted inventory observations" headerActions={<button type="button" onClick={() => navigate('devices')} className="text-[12.5px] font-medium text-noc-accent hover:text-noc-accent-hover inline-flex items-center gap-1 whitespace-nowrap"><span>Open Device Inventory</span><ArrowRight className="w-3.5 h-3.5" strokeWidth={2} /></button>}>
          <table className="w-full text-left border-collapse"><thead><tr className="border-b border-noc-border bg-noc-surface/40"><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">IP Address</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">Device</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">Network</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">Status</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">Last RTT</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">Last Successful Response</th></tr></thead>
            <tbody className="divide-y divide-noc-border-subtle">{keyDevices.length ? keyDevices.map((device) => { const status = deviceStatus(device.observed_status); return <tr key={device.device_id} onClick={() => { setSelectedDeviceIp(device.ip_address); navigate('devices'); }} className="cursor-pointer hover:bg-noc-surface/50 transition-colors"><td className="px-4 py-3 font-mono text-[12.5px] font-medium tabular-nums text-noc-text">{device.ip_address}</td><td className="px-4 py-3 text-[13px] text-noc-text">{device.name || device.hostname || '—'}</td><td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text-secondary">{device.networks.length ? device.networks.map((network) => network.cidr).join(', ') : 'Unassigned'}</td><td className="px-4 py-3"><MetricStatus label={status.label} tone={status.tone} /></td><td className="px-4 py-3 font-mono text-[12.5px] tabular-nums text-noc-text text-right">{device.last_response_time_ms !== null ? `${device.last_response_time_ms.toFixed(1)} ms` : '—'}</td><td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text-secondary text-right">{timestamp(device.last_successful_response)}</td></tr>; }) : <tr><td colSpan={6} className="px-4 py-8"><EmptyState icon={<Server className="w-6 h-6" />} title="No inventory devices" description="The backend inventory does not contain any discovered devices yet." /></td></tr>}</tbody>
          </table>
        </DataTableContainer>
      </>}
    </div>
  );
}
