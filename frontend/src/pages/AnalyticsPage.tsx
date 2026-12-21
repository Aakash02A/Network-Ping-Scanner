import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Gauge, History, RefreshCw, Server, ShieldCheck } from 'lucide-react';
import { scannerApi } from '../api/client';
import { ChartCard, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader } from '../components/ui';
import { useNoc } from '../context/NocContext';
import { localDateValue, periodRange } from './availabilityData.mjs';
import { loadAnalyticsData, type AnalyticsData, type AnalyticsRange, type AnalyticsRangeInput, type AnalyticsBucket } from './analyticsData.mjs';

const RANGE_OPTIONS: Array<{ id: AnalyticsRange; label: string }> = [
  { id: '24h', label: '24 Hours' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'custom', label: 'Custom' },
];

function lineGeometry(buckets: AnalyticsBucket[], values: Array<number | null>, maxOverride?: number) {
  const max = maxOverride ?? Math.max(1, ...values.filter((value): value is number => value !== null)) * 1.1;
  const points = buckets.flatMap((bucket, index) => {
    const value = values[index];
    if (value === null) return [];
    const x = 48 + index * (448 / Math.max(1, buckets.length - 1));
    const y = 124 - Math.max(0, Math.min(max, value)) / max * 102;
    return [{ ...bucket, index, value, x: Math.round(x), y: Math.round(y) }];
  });
  const runs: typeof points[] = [];
  for (const point of points) {
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1].index === point.index - 1) last.push(point);
    else runs.push([point]);
  }
  return { points, paths: runs.filter((run) => run.length > 1).map((run) => run.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')), max };
}

function displayRange(data: AnalyticsData) {
  return `${data.start.toLocaleString()} – ${data.end.toLocaleString()}`;
}

export function AnalyticsPage() {
  const { navigate } = useNoc();
  const [range, setRange] = useState<AnalyticsRange>('7d');
  const [customStart, setCustomStart] = useState(() => { const date = new Date(); date.setDate(date.getDate() - 7); return localDateValue(date); });
  const [customEnd, setCustomEnd] = useState(() => localDateValue(new Date()));
  const [appliedRange, setAppliedRange] = useState<AnalyticsRangeInput>();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [inputError, setInputError] = useState<string>();
  const [hoveredLatency, setHoveredLatency] = useState<number | null>(null);
  const [hoveredOutcome, setHoveredOutcome] = useState<number | null>(null);
  const [hoveredScan, setHoveredScan] = useState<number | null>(null);
  const requestSequence = useRef(0);

  const load = useCallback(async () => {
    if (range === 'custom' && !appliedRange) return;
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError(undefined);
    setData(null);
    try {
      const result = await loadAnalyticsData(scannerApi, range, appliedRange);
      if (sequence !== requestSequence.current) return;
      setData(result);
    } catch (err) {
      if (sequence !== requestSequence.current) return;
      setData(null);
      setError(err instanceof Error ? err.message : 'Analytics data could not be loaded.');
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [range, appliedRange]);

  useEffect(() => {
    if (range === 'custom' && !appliedRange) {
      requestSequence.current += 1;
      setData(null);
      setError(undefined);
      setLoading(false);
      return () => { requestSequence.current += 1; };
    }
    void load();
    return () => { requestSequence.current += 1; };
  }, [load, range, appliedRange]);

  const latencyBuckets = data?.monitoring.buckets ?? [];
  const latencyChart = useMemo(() => lineGeometry(latencyBuckets, latencyBuckets.map((bucket) => bucket.latencyMs)), [latencyBuckets]);
  const scanBuckets = data?.scanBuckets ?? [];
  const scanChart = useMemo(() => lineGeometry(scanBuckets, scanBuckets.map((bucket) => bucket.scanCount)), [scanBuckets]);
  const maxOutcomeCount = Math.max(1, ...latencyBuckets.map((bucket) => bucket.responseCount + bucket.noResponseCount + bucket.errorCount));

  const selectRange = (next: AnalyticsRange) => {
    setRange(next);
    setAppliedRange(undefined);
    setInputError(undefined);
    setHoveredLatency(null);
    setHoveredOutcome(null);
    setHoveredScan(null);
  };

  const applyCustom = () => {
    if (!customStart || !customEnd || customStart > customEnd) {
      requestSequence.current += 1;
      setData(null);
      setLoading(false);
      setError(undefined);
      setAppliedRange(undefined);
      setInputError('Choose a valid date range with the start date on or before the end date.');
      return;
    }
    setInputError(undefined);
    setError(undefined);
    setAppliedRange(periodRange(customStart, customEnd));
  };

  return <div className="flex flex-col gap-6">
    <PageHeader title="Network Analytics" subtitle="Persisted scan and monitoring history for the selected time range"
      actions={<div className="flex flex-wrap items-center gap-2"><div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[8px] bg-noc-card border border-noc-border" role="group" aria-label="Time range filter">
        {RANGE_OPTIONS.map((option) => <button key={option.id} type="button" onClick={() => selectRange(option.id)} className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium whitespace-nowrap transition-colors ${range === option.id ? 'bg-noc-accent text-primary-foreground' : 'text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface'}`}>{option.label}</button>)}
      </div><button type="button" onClick={() => void load()} disabled={loading || (range === 'custom' && !appliedRange)} className="h-9 px-3 rounded-[8px] border border-noc-border bg-noc-surface text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface-hover disabled:opacity-50 text-[12.5px] font-medium inline-flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" /><span>Refresh</span></button></div>} />

    {range === 'custom' && <section className="noc-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"><span className="text-[13px] font-medium text-noc-text">Custom Analytics Window</span><div className="flex flex-wrap items-center gap-3">
      <label className="inline-flex items-center gap-2"><span className="text-[12px] text-noc-text-secondary">From</span><input type="date" value={customStart} onChange={(event) => setCustomStart(event.target.value)} className="noc-input h-9 px-3 font-mono text-[12px]" /></label>
      <label className="inline-flex items-center gap-2"><span className="text-[12px] text-noc-text-secondary">To</span><input type="date" value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} className="noc-input h-9 px-3 font-mono text-[12px]" /></label>
      <button type="button" onClick={applyCustom} className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-primary-foreground text-[12.5px] font-medium">Apply Range</button>
    </div></section>}

    {inputError && <p role="alert" className="text-[13px] text-noc-critical">{inputError}</p>}
    {data && <p className="text-[11.5px] text-noc-text-muted">Selected data window: {displayRange(data)}</p>}
    {error && <ErrorState title="Analytics data unavailable" description={error} action={<button type="button" onClick={() => void load()} className="h-9 px-4 rounded-[8px] bg-noc-critical text-white text-[13px] font-medium">Retry</button>} />}
    {loading && <section className="noc-card"><LoadingState label="Loading persisted analytics data…" /></section>}

    {!loading && !error && data && <>
      <section aria-label="Analytics summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Total Discovered Devices" value={data.inventoryCount} supporting="Current backend inventory; not a historical count" icon={<Server className="w-4 h-4" strokeWidth={1.9} />} tone="accent" />
        <MetricCard label="Average Latency" value={data.monitoring.averageLatency === null ? 'No successful observations' : data.monitoring.averageLatency.toFixed(2)} unit={data.monitoring.averageLatency === null ? undefined : 'ms'} supporting="Successful persisted observations in range" icon={<Gauge className="w-4 h-4" strokeWidth={1.9} />} tone="info" />
        <MetricCard label="Network Availability" value={data.availability.percentage === null ? 'Insufficient data' : `${data.availability.percentage.toFixed(2)}%`} supporting={data.availability.percentage === null ? `Average coverage ${data.availability.coverage.toFixed(2)}%` : 'Matches Availability page for this range'} icon={<ShieldCheck className="w-4 h-4" strokeWidth={1.9} />} tone={data.availability.percentage === null ? 'warning' : 'success'} />
        <MetricCard label="Total Scans" value={data.scanCount} supporting={`From ${data.scanHistoryCount} retained scan records`} icon={<History className="w-4 h-4" strokeWidth={1.9} />} tone="accent" />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-noc-border-subtle"><h2 className="text-[17px] font-semibold tracking-[-0.01em] text-noc-text">Continuous Monitoring Statistics</h2><span className="text-[12px] text-noc-text-muted">Source: persisted monitoring observations · {data.monitoring.observationCount.toLocaleString()} records</span></div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title={`Average Latency Over Time (${range})`} subtitle="Mean RTT per time bucket; successful observations only" actions={hoveredLatency !== null && latencyChart.points.find((point) => point.index === hoveredLatency) ? (() => { const point = latencyChart.points.find((item) => item.index === hoveredLatency)!; return <span className="px-2.5 py-1 rounded-[6px] bg-noc-surface border border-noc-border font-mono text-[11.5px] text-noc-text">{point.label}: {point.value.toFixed(2)} ms</span>; })() : undefined}>
          {latencyChart.points.length === 0 ? <div className="h-[160px] flex items-center justify-center text-sm text-noc-text-secondary">No successful monitoring observations in this range.</div> : <svg viewBox="0 0 520 154" className="w-full h-[160px]" role="img" aria-label={`Average successful monitoring latency over ${range}`}>
            {[0, 0.5, 1].map((fraction) => { const y = 22 + fraction * 102; const value = latencyChart.max * (1 - fraction); return <g key={fraction}><line x1="40" y1={y} x2="500" y2={y} stroke="var(--noc-border)" strokeWidth="1" strokeDasharray={fraction === 1 ? undefined : '3 4'} /><text x="34" y={y + 4} textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">{value.toFixed(1)} ms</text></g>; })}
            {latencyChart.paths.map((path, index) => <path key={index} d={path} fill="none" stroke="hsl(var(--chart-5))" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />)}
            {latencyChart.points.map((point) => <g key={point.start}><circle cx={point.x} cy={point.y} r={hoveredLatency === point.index ? 5.5 : 3.5} fill="var(--noc-card)" stroke="hsl(var(--chart-5))" strokeWidth="2" onMouseEnter={() => setHoveredLatency(point.index)} onMouseLeave={() => setHoveredLatency(null)} /><circle cx={point.x} cy={point.y} r="12" fill="transparent" onMouseEnter={() => setHoveredLatency(point.index)} onMouseLeave={() => setHoveredLatency(null)} />{(point.index === 0 || point.index === Math.floor(latencyBuckets.length / 2) || point.index === latencyBuckets.length - 1) && <text x={point.x} y="144" textAnchor={point.index === 0 ? 'start' : point.index === latencyBuckets.length - 1 ? 'end' : 'middle'} fill="var(--noc-text-muted)" className="font-mono text-[11px]">{point.label}</text>}</g>)}
          </svg>}
        </ChartCard>

        <ChartCard title="Monitoring Outcomes" subtitle="Persisted response, no-response, and error observation counts; errors and gaps remain unknown" actions={<div className="flex flex-wrap items-center gap-3 text-[12px] text-noc-text-secondary"><span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-[2px] bg-noc-success" />Response</span><span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-[2px] bg-noc-critical" />No response</span><span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-[2px] bg-noc-warning" />Error</span></div>}>
          {data.monitoring.observationCount === 0 ? <div className="h-[160px] flex items-center justify-center text-sm text-noc-text-secondary">No monitoring observations in this range. Unobserved time is unknown.</div> : <svg viewBox="0 0 520 154" className="w-full h-[160px]" role="img" aria-label="Persisted monitoring observation outcomes by time bucket">
            {[0, 0.5, 1].map((fraction) => { const y = 22 + fraction * 102; const value = Math.round(maxOutcomeCount * (1 - fraction)); return <g key={fraction}><line x1="40" y1={y} x2="500" y2={y} stroke="var(--noc-border)" strokeWidth="1" strokeDasharray={fraction === 1 ? undefined : '3 4'} /><text x="34" y={y + 4} textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">{value}</text></g>; })}
            {latencyBuckets.map((bucket, index) => { const step = 420 / Math.max(1, latencyBuckets.length); const x = 48 + index * step; const height = 102 / maxOutcomeCount; const responseH = bucket.responseCount * height; const noResponseH = bucket.noResponseCount * height; const errorH = bucket.errorCount * height; const total = bucket.responseCount + bucket.noResponseCount + bucket.errorCount; return <g key={bucket.start} className="cursor-pointer" onMouseEnter={() => setHoveredOutcome(index)} onMouseLeave={() => setHoveredOutcome(null)}><rect x={x} y={124 - responseH} width={Math.max(4, step * 0.48)} height={responseH} fill="hsl(var(--chart-2))" rx="2" /><rect x={x} y={124 - responseH - noResponseH} width={Math.max(4, step * 0.48)} height={noResponseH} fill="hsl(var(--chart-3))" rx="2" /><rect x={x} y={124 - responseH - noResponseH - errorH} width={Math.max(4, step * 0.48)} height={errorH} fill="hsl(var(--chart-4))" rx="2" />{!bucket.hasObservations && <line x1={x} y1="123" x2={x + Math.max(4, step * 0.48)} y2="123" stroke="var(--noc-text-muted)" strokeWidth="2" strokeDasharray="2 2" />}{(index === 0 || index === Math.floor(latencyBuckets.length / 2) || index === latencyBuckets.length - 1) && <text x={x + step * 0.24} y="144" textAnchor="middle" fill="var(--noc-text-muted)" className="font-mono text-[10px]">{bucket.label}</text>}{hoveredOutcome === index && <title>{bucket.label}: {total ? `${bucket.responseCount} response, ${bucket.noResponseCount} no response, ${bucket.errorCount} error` : 'No observation; unknown coverage'}</title>}</g>; })}
          </svg>}
        </ChartCard>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-noc-border-subtle"><h2 className="text-[17px] font-semibold tracking-[-0.01em] text-noc-text">Scan History &amp; Network Inventory</h2><span className="text-[12px] text-noc-text-muted">Scan records are retained up to 100; network membership is current</span></div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Scan Activity" subtitle={`Persisted scans created per time bucket (${range})`}>
          {data.scans.length === 0 ? <div className="h-[160px] flex items-center justify-center text-sm text-noc-text-secondary">No retained scans were created in this range.</div> : <svg viewBox="0 0 520 154" className="w-full h-[160px]" role="img" aria-label="Persisted scan count by time bucket">
            {[0, 0.5, 1].map((fraction) => { const y = 22 + fraction * 102; const value = Math.round(scanChart.max * (1 - fraction)); return <g key={fraction}><line x1="40" y1={y} x2="500" y2={y} stroke="var(--noc-border)" strokeWidth="1" strokeDasharray={fraction === 1 ? undefined : '3 4'} /><text x="34" y={y + 4} textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">{value}</text></g>; })}
            {scanChart.paths.map((path, index) => <path key={index} d={path} fill="none" stroke="hsl(var(--chart-2))" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />)}
            {scanChart.points.map((point) => <g key={point.start}><circle cx={point.x} cy={point.y} r={hoveredScan === point.index ? 5.5 : 3.5} fill="hsl(var(--chart-2))" stroke="hsl(var(--chart-2))" strokeWidth="2" onMouseEnter={() => setHoveredScan(point.index)} onMouseLeave={() => setHoveredScan(null)} /><circle cx={point.x} cy={point.y} r="12" fill="transparent" onMouseEnter={() => setHoveredScan(point.index)} onMouseLeave={() => setHoveredScan(null)} />{(point.index === 0 || point.index === Math.floor(scanBuckets.length / 2) || point.index === scanBuckets.length - 1) && <text x={point.x} y="144" textAnchor={point.index === 0 ? 'start' : point.index === scanBuckets.length - 1 ? 'end' : 'middle'} fill="var(--noc-text-muted)" className="font-mono text-[11px]">{point.label}</text>}{hoveredScan === point.index && <title>{point.label}: {point.value} scans</title>}</g>)}
          </svg>}
        </ChartCard>

        <ChartCard title="Configured Network Distribution" subtitle="Current inventory associations; a device may belong to multiple configured networks" actions={<button type="button" onClick={() => navigate('networks')} className="text-[12.5px] font-medium text-noc-accent hover:text-noc-accent-hover inline-flex items-center gap-1 whitespace-nowrap"><span>View Networks</span><ArrowRight className="w-3.5 h-3.5" strokeWidth={2} /></button>}>
          <div className="flex flex-col gap-3.5 pt-1">{data.networks.length === 0 ? <EmptyState icon={<Server className="w-6 h-6" />} title="No configured networks" description="Network distribution is unavailable until networks are configured in Network Management." /> : <>
            {data.networks.map((network) => { const maxCount = Math.max(1, ...data.networks.map((item) => item.device_count)); return <div key={network.network_id} className="flex items-center justify-between gap-3"><div className="w-36 min-w-0"><div className="font-mono text-[12px] text-noc-text truncate">{network.cidr}</div><div className="text-[11px] text-noc-text-muted truncate">{network.name}</div></div><div className="flex-1 h-2.5 rounded-full bg-noc-surface overflow-hidden"><div className="h-full rounded-full bg-noc-accent" style={{ width: `${network.device_count / maxCount * 100}%` }} /></div><span className="font-mono text-[12px] tabular-nums text-noc-text w-16 text-right">{network.device_count} devices</span></div>; })}
            <div className="pt-2 border-t border-noc-border-subtle text-[12px] text-noc-text-secondary">Unassigned inventory devices: <span className="font-mono text-noc-text">{data.unassignedDevices}</span></div>
          </>}</div>
        </ChartCard>
      </div>
      <p className="text-[11.5px] leading-relaxed text-noc-text-muted">Availability uses persisted monitoring support intervals; missing observations and probe errors remain unknown. Monitoring history reflects retained records (30 days by default). Device inventory and network associations are current snapshots, not historical time-series data.</p>
    </>}
  </div>;
}
