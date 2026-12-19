import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Gauge, Info, ShieldCheck, XCircle } from 'lucide-react';
import { scannerApi, type AvailabilityHistory, type AvailabilitySummary, type InventoryDevice, type MonitoringObservation } from '../api/client';
import { ChartCard, DataTableContainer, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader } from '../components/ui';

type TimeRange = '24h' | '7d' | '30d' | 'custom';
interface DeviceAvailability { device: InventoryDevice; summary: AvailabilitySummary; history: AvailabilityHistory; observations: MonitoringObservation[] }

function periodRange(period: TimeRange, startDate: string, endDate: string) {
  if (period !== 'custom') return undefined;
  return { start_time: `${startDate}T00:00:00Z`, end_time: `${endDate}T23:59:59.999Z` };
}
function percent(value: number | null) { return value === null ? 'Insufficient data' : `${value.toFixed(2)}%`; }
function dateLabel(value: string, period: TimeRange) {
  const date = new Date(value);
  return period === '24h' ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function AvailabilityPage() {
  const [range, setRange] = useState<TimeRange>('24h');
  const [startDate, setStartDate] = useState(() => new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [appliedCustom, setAppliedCustom] = useState<{ start_time: string; end_time: string }>();
  const [records, setRecords] = useState<DeviceAvailability[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true); setError(undefined);
    try {
      const firstPage = await scannerApi.listDevices({ limit: 100, offset: 0, sort_by: 'last_seen', sort_order: 'desc' });
      const allDevices = [...firstPage.items];
      for (let offset = firstPage.items.length; offset < firstPage.total; offset += 100) {
        const page = await scannerApi.listDevices({ limit: 100, offset, sort_by: 'last_seen', sort_order: 'desc' });
        allDevices.push(...page.items);
      }
      const queryPeriod = range;
      const rangeParams = range === 'custom' ? appliedCustom : undefined;
      const loaded = await Promise.all(allDevices.map(async (device) => {
        const [summary, history] = await Promise.all([
          scannerApi.deviceAvailability(device.device_id, queryPeriod, rangeParams),
          scannerApi.deviceAvailabilityHistory(device.device_id, queryPeriod, rangeParams),
        ]);
        const observations: MonitoringObservation[] = [];
        let offset = 0;
        while (true) {
          const page = await scannerApi.deviceMonitoringObservations(device.device_id, {
            start_time: summary.start_time, end_time: summary.end_time, limit: 100, offset,
          });
          observations.push(...page.items);
          offset += page.items.length;
          if (offset >= page.total || page.items.length === 0) break;
        }
        return { device, summary, history, observations };
      }));
      setRecords(loaded.filter((record) => record.observations.length > 0));
    } catch (err) {
      setRecords([]);
      setError(err instanceof Error ? err.message : 'Availability data could not be loaded.');
    } finally { setLoading(false); }
  }, [range, appliedCustom]);

  useEffect(() => { if (range !== 'custom' || appliedCustom) void load(); }, [load, range, appliedCustom]);

  const summary = useMemo(() => {
    const observations = records.flatMap((record) => record.observations);
    const successful = observations.filter((item) => item.outcome === 'response');
    const failed = observations.filter((item) => item.outcome === 'no_response');
    const latencies = successful.map((item) => item.response_time_ms).filter((value): value is number => value !== null);
    const uptime = records.reduce((total, item) => total + item.summary.uptime_seconds, 0);
    const known = records.reduce((total, item) => total + item.summary.uptime_seconds + item.summary.confirmed_non_response_seconds, 0);
    const coverage = records.length ? records.reduce((total, item) => total + item.summary.coverage_percentage, 0) / records.length : 0;
    // Percentages from sparse periods are withheld: every monitored device must have complete time coverage.
    const availability = records.length && records.every((item) => item.summary.coverage_percentage >= 100) && known > 0 ? uptime / known * 100 : null;
    return { successful: successful.length, failed: failed.length, latency: latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : null, availability, coverage };
  }, [records]);

  const buckets = useMemo(() => {
    const byStart = new Map<string, { start: string; uptime: number; down: number; unknown: number; availability: number | null }>();
    for (const record of records) for (const point of record.history.items) {
      const current = byStart.get(point.start_time) ?? { start: point.start_time, uptime: 0, down: 0, unknown: 0, availability: null };
      current.uptime += point.uptime_seconds; current.down += point.confirmed_non_response_seconds; current.unknown += point.unknown_seconds;
      const known = current.uptime + current.down;
      current.availability = known > 0 && current.unknown === 0 ? current.uptime / known * 100 : null;
      byStart.set(point.start_time, current);
    }
    return [...byStart.values()].sort((a, b) => a.start.localeCompare(b.start));
  }, [records]);

  const changeRange = (next: TimeRange) => { setRange(next); if (next !== 'custom') setAppliedCustom(undefined); };
  const applyCustom = () => {
    if (!startDate || !endDate || startDate > endDate) { setError('Choose a valid date range with the start date on or before the end date.'); return; }
    setAppliedCustom(periodRange('custom', startDate, endDate));
  };

  return <div className="flex flex-col gap-6">
    <PageHeader title="Availability & Uptime History" subtitle="Availability and probe history calculated from persisted backend monitoring observations"
      actions={<div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[8px] bg-noc-card border border-noc-border" role="group" aria-label="Availability timeframe">
        {([['24h', '24 Hours'], ['7d', '7 Days'], ['30d', '30 Days'], ['custom', 'Custom']] as const).map(([id, label]) => <button key={id} type="button" onClick={() => changeRange(id)} className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition-colors whitespace-nowrap ${range === id ? 'bg-noc-accent text-white' : 'text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface'}`}>{label}</button>)}
      </div>} />
    {range === 'custom' && <section className="noc-card p-4 sm:p-5 flex flex-wrap items-end justify-between gap-4"><div className="flex flex-wrap items-end gap-4">
      <label className="flex flex-col gap-1.5"><span className="text-[12px] font-medium text-noc-text-secondary">Start Date</span><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="noc-input h-9 px-3 font-mono text-[12.5px]" /></label>
      <label className="flex flex-col gap-1.5"><span className="text-[12px] font-medium text-noc-text-secondary">End Date</span><input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="noc-input h-9 px-3 font-mono text-[12.5px]" /></label>
    </div><button type="button" onClick={applyCustom} className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium">Apply Range</button></section>}
    {error && <ErrorState title="Availability data unavailable" description={error} action={<button type="button" onClick={() => void load()} className="h-9 px-4 rounded-[8px] bg-noc-critical text-white text-[13px] font-medium">Retry</button>} />}
    {loading ? <section className="noc-card"><LoadingState label="Loading persisted availability data…" /></section> : !error && records.length === 0 ? <section className="noc-card"><EmptyState icon={<ShieldCheck className="w-6 h-6" />} title="No monitored devices" description="The backend has no monitored device observations for this period. Start monitoring an inventory device to build availability history." /></section> : null}
    {!loading && !error && records.length > 0 && <>
      <section aria-label="Availability summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Overall Availability" value={percent(summary.availability)} supporting={summary.availability === null ? `Insufficient coverage · ${summary.coverage.toFixed(2)}% average` : 'Complete observed coverage'} icon={<ShieldCheck className="w-4 h-4" />} tone={summary.availability === null ? 'warning' : 'success'} />
        <MetricCard label="Successful Checks" value={summary.successful.toLocaleString()} supporting="Persisted ICMP replies" icon={<CheckCircle2 className="w-4 h-4" />} tone="success" />
        <MetricCard label="Failed Checks" value={summary.failed.toLocaleString()} supporting="Confirmed no-response probes" icon={<XCircle className="w-4 h-4" />} tone="critical" />
        <MetricCard label="Average Latency" value={summary.latency === null ? 'No successful checks' : summary.latency.toFixed(2)} unit={summary.latency === null ? undefined : 'ms'} supporting="Successful observations only" icon={<Gauge className="w-4 h-4" />} tone="info" />
      </section>
      <div className="rounded-[10px] bg-[color:var(--noc-info-soft)] border border-noc-info/25 px-4 py-3 flex items-start sm:items-center gap-3"><Info className="w-4 h-4 text-noc-info shrink-0 mt-0.5 sm:mt-0" /><p className="text-[12.5px] leading-[1.5] text-noc-text-secondary">Availability uses the backend’s persisted SQLite observations. Gaps, probe errors, and time outside monitoring coverage remain unknown. Availability is withheld unless every listed device has complete coverage for the selected period.</p></div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Availability & Check Outcomes" subtitle="Backend availability buckets; unobserved buckets remain unknown"><div className="p-4 space-y-3 max-h-[220px] overflow-y-auto">{buckets.length ? buckets.map((point) => <div key={point.start} className="grid grid-cols-[70px_1fr_90px] items-center gap-3 text-[12px]"><span className="font-mono text-noc-text-muted">{dateLabel(point.start, range)}</span><div className="h-2 rounded bg-noc-surface overflow-hidden"><div className={`h-full ${point.availability === null ? 'bg-noc-border' : point.availability < 95 ? 'bg-noc-warning' : 'bg-noc-success'}`} style={{ width: `${point.availability ?? 0}%` }} /></div><span className="text-right font-mono text-noc-text-secondary">{percent(point.availability)}</span></div>) : <p className="text-sm text-noc-text-secondary">No history buckets returned.</p>}</div></ChartCard>
        <ChartCard title="Successful Probe Latency" subtitle="Mean RTT calculated only from successful persisted observations"><div className="p-4 space-y-3 max-h-[220px] overflow-y-auto">{records.flatMap((record) => record.observations.filter((item) => item.outcome === 'response' && item.response_time_ms !== null).map((item) => ({ ip: record.device.ip_address, item }))).map(({ ip, item }) => <div key={item.observation_id} className="grid grid-cols-[130px_1fr_70px] items-center gap-3 text-[12px]"><span className="font-mono text-noc-text-secondary">{ip}</span><span className="font-mono text-noc-text-muted">{new Date(item.observed_at).toLocaleString()}</span><span className="text-right font-mono text-noc-text">{item.response_time_ms?.toFixed(2)} ms</span></div>)}{summary.latency === null && <p className="text-sm text-noc-text-secondary">No successful observations with latency in this period.</p>}</div></ChartCard>
      </div>
      <DataTableContainer title="Device Availability Records" subtitle="Actual inventory devices with monitoring observations"><table className="w-full text-left border-collapse"><thead><tr className="border-b border-noc-border bg-noc-surface/40">{['Device', 'IP Address', 'Successful', 'Failed', 'Availability', 'Coverage'].map((label) => <th key={label} scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right first:text-left">{label}</th>)}</tr></thead><tbody className="divide-y divide-noc-border-subtle">{records.map(({ device, summary: item, observations }) => { const successful = observations.filter((o) => o.outcome === 'response').length; const failed = observations.filter((o) => o.outcome === 'no_response').length; const complete = item.coverage_percentage >= 100; return <tr key={device.device_id} className="hover:bg-noc-surface/50"><td className="px-4 py-3 text-[13px] font-medium text-noc-text">{device.name || device.hostname || device.ip_address}</td><td className="px-4 py-3 font-mono text-[12.5px] text-noc-text">{device.ip_address}</td><td className="px-4 py-3 font-mono text-right text-noc-text">{successful}</td><td className="px-4 py-3 font-mono text-right text-noc-text-secondary">{failed}</td><td className="px-4 py-3 font-mono text-right text-noc-text">{complete ? percent(item.availability_percentage) : 'Insufficient data'}</td><td className="px-4 py-3 font-mono text-right text-noc-text-secondary">{item.coverage_percentage.toFixed(2)}%</td></tr>; })}</tbody></table></DataTableContainer>
    </>}
  </div>;
}
