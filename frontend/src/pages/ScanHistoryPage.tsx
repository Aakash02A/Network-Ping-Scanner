import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Code2, Database, Download, History, Radar, Server } from 'lucide-react';
import { ScanStatusBadge } from '../components/StatusBadge';
import { DataTableContainer, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, SearchInput } from '../components/ui';
import { scannerApi, type BackendHostResult, type ScanHistoryItem } from '../api/client';
import { useNoc } from '../context/NocContext';
import type { ScanRecord, ScanStatus, ScanType } from '../types/noc';
import { downloadTextFile, toCsv } from '../utils/export';
import { resolveVisibleScanId } from './scanHistorySelection.mjs';

function asRecord(item: ScanHistoryItem): ScanRecord {
  const start = new Date(item.start_time ?? item.created_at);
  const end = item.completion_time ? new Date(item.completion_time) : null;
  const ms = start && end ? Math.max(0, end.getTime() - start.getTime()) : null;
  const status = ({ queued: 'Queued', running: 'Running', cancelling: 'Cancelling', completed: 'Completed', partial: 'Partial', failed: 'Failed', cancelled: 'Cancelled' } as const)[item.status] as ScanStatus;
  const type: ScanType = item.target.includes('/') ? 'CIDR' : item.target.includes('-') ? 'IP Range' : 'Single IP';
  return {
    id: item.scan_id.slice(0, 8), fullId: item.scan_id, target: item.target, type,
    startTime: start.toLocaleString(), completedTime: end?.toLocaleString() ?? 'In progress',
    duration: ms === null ? '—' : `${(ms / 1000).toFixed(2)}s`, scannedCount: item.completed_targets,
    totalTargets: item.total_targets, foundCount: item.responding_targets, status,
    configSummary: `Timeout ${item.timeout_ms} ms · Concurrency ${item.concurrency}`,
    errors: item.error ?? 'None', sampleHosts: [],
  };
}

export function ScanHistoryPage() {
  const { navigate, launchScanForTarget, showToast } = useNoc();
  const [items, setItems] = useState<ScanHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | string>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | ScanType>('All');
  const [filterDate, setFilterDate] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [results, setResults] = useState<BackendHostResult[]>([]);
  const [resultsScanId, setResultsScanId] = useState('');
  const [resultsRequestScanId, setResultsRequestScanId] = useState('');
  const [resultsLoading, setResultsLoading] = useState(false);
  const [resultsError, setResultsError] = useState('');
  const [resultsReload, setResultsReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const loadSequence = useRef(0);

  const load = async () => {
    const sequence = ++loadSequence.current;
    setLoading(true); setError('');
    try {
      const response = await scannerApi.listScans({ search: search.trim() || undefined, status: statusFilter === 'All' ? undefined : statusFilter.toLowerCase(), limit: 100, offset: 0 });
      if (sequence !== loadSequence.current) return;
      setItems(response.items); setTotal(response.total);
      setSelectedId((current) => resolveVisibleScanId(response.items.map((item) => item.scan_id), current));
    } catch (cause) {
      if (sequence !== loadSequence.current) return;
      setItems([]); setTotal(0); setSelectedId('');
      setError(cause instanceof Error ? cause.message : 'Unable to load scan history.');
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [search, statusFilter]);
  const records = useMemo(() => items.map(asRecord).filter((record) => {
    const typeMatches = typeFilter === 'All' || record.type === typeFilter;
    const source = items.find((item) => item.scan_id === record.fullId);
    const dateMatches = !filterDate || (source?.start_time ?? source?.created_at ?? '').slice(0, 10) === filterDate;
    return typeMatches && dateMatches;
  }), [items, typeFilter, filterDate]);
  const activeSelectedId = resolveVisibleScanId(records.map((record) => record.fullId), selectedId);
  const selected = records.find((record) => record.fullId === activeSelectedId);

  useEffect(() => {
    if (!activeSelectedId) { setResults([]); setResultsScanId(''); setResultsRequestScanId(''); setResultsError(''); setResultsLoading(false); return; }
    let current = true;
    setResults([]); setResultsScanId(''); setResultsRequestScanId(activeSelectedId); setResultsLoading(true); setResultsError('');
    scannerApi.getResults(activeSelectedId).then((response) => {
      if (!current) return;
      if (response.scan_id !== activeSelectedId) throw new Error('The backend returned results for a different scan.');
      setResults(response.results); setResultsScanId(activeSelectedId);
    })
      .catch((cause) => { if (current) { setResults([]); setResultsError(cause instanceof Error ? cause.message : 'Unable to load scan results.'); } })
      .finally(() => { if (current) setResultsLoading(false); });
    return () => { current = false; };
  }, [activeSelectedId, resultsReload]);

  const displayedResults = resultsScanId === activeSelectedId ? results : [];
  const displayedResultsError = resultsRequestScanId === activeSelectedId ? resultsError : '';
  const displayedResultsLoading = resultsRequestScanId === activeSelectedId && resultsLoading;

  const completed = items.filter((item) => item.status === 'completed').length;
  const failed = items.filter((item) => item.status === 'failed' || item.status === 'partial').length;
  const uniqueResponders = new Set(displayedResults.filter((result) => result.outcome === 'response').map((result) => result.ip_address)).size;
  const selectedRecord = selected ? { ...selected, sampleHosts: displayedResults.map((result) => ({ ip: result.ip_address, hostname: result.outcome === 'response' ? 'ICMP response' : result.outcome === 'error' ? `Probe error${result.error ? `: ${result.error}` : ''}` : 'No ICMP response', latency: result.response_time_ms === null ? '—' : `${result.response_time_ms} ms` })) } : undefined;

  const exportCsv = () => {
    if (!selectedRecord) return;
    const rows = displayedResults.length ? displayedResults.map((r) => [selectedRecord.fullId, selectedRecord.target, selectedRecord.status, r.ip_address, r.outcome, r.response_time_ms ?? '', r.error ?? '']) : [[selectedRecord.fullId, selectedRecord.target, selectedRecord.status, '', '', '', '']];
    downloadTextFile(`${selectedRecord.fullId}.csv`, toCsv(['Scan ID', 'Target', 'Status', 'IP', 'Outcome', 'Response time ms', 'Error'], rows), 'text/csv;charset=utf-8');
    showToast({ tone: 'success', title: 'CSV Exported', message: `${selectedRecord.fullId}.csv downloaded.` });
  };
  const exportJson = () => {
    if (!selectedRecord) return;
    downloadTextFile(`${selectedRecord.fullId}.json`, JSON.stringify({ ...selectedRecord, results: displayedResults }, null, 2), 'application/json');
    showToast({ tone: 'success', title: 'JSON Exported', message: `${selectedRecord.fullId}.json downloaded.` });
  };

  return <div className="flex flex-col gap-6">
    <PageHeader title="Scan History Archive" subtitle="Recorded scans and persisted ICMP probe results" />
    <section aria-label="Scan history summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricCard label="Total Scans" value={total} supporting="Stored scan records" icon={<History className="w-4 h-4" />} tone="accent" />
      <MetricCard label="Completed Scans" value={completed} supporting="Current result set" icon={<CheckCircle2 className="w-4 h-4" />} tone="success" />
      <MetricCard label="Failed or Partial" value={failed} supporting="Current result set" icon={<AlertCircle className="w-4 h-4" />} tone="critical" />
      <MetricCard label="Responding Hosts" value={uniqueResponders} supporting="Selected scan" icon={<Server className="w-4 h-4" />} tone="info" />
    </section>
    {error && <ErrorState icon={<Database className="w-5 h-5" />} title="Unable to Load Scan History" description={error} action={<button type="button" onClick={() => void load()} className="h-9 px-4 rounded-[8px] bg-noc-critical text-white">Retry</button>} />}
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <DataTableContainer className="xl:col-span-8" title="Archived Sweeps" subtitle={`${records.length} matching records`} toolbar={<div className="flex flex-wrap items-center gap-2.5">
        <SearchInput value={search} onChange={setSearch} placeholder="Search target or scan ID…" className="flex-1 min-w-[200px]" />
        <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="noc-input h-9 px-3 text-[12.5px]">
          <option value="All">Status: All</option><option value="Completed">Completed</option><option value="Partial">Partial</option><option value="Failed">Failed</option><option value="Cancelled">Cancelled</option><option value="Running">Running</option><option value="Queued">Queued</option>
        </select>
        <select aria-label="Filter by scan type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as 'All' | ScanType)} className="noc-input h-9 px-3 text-[12.5px]">
          <option value="All">Type: All</option><option value="CIDR">CIDR Subnet</option><option value="IP Range">IP Range</option><option value="Single IP">Single IP</option>
        </select>
        <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} aria-label="Filter by date" className="noc-input h-9 px-3 font-mono text-[12px]" />
      </div>}>
        {loading ? <LoadingState rows={5} /> : records.length === 0 ? <EmptyState icon={<History className="w-5 h-5" />} title="No Scan Records Found" description="Run a scan to create the first persisted history record." action={<button type="button" onClick={() => navigate('scanner')} className="h-9 px-4 rounded-[8px] bg-noc-accent text-primary-foreground">Run a Scan</button>} /> : <table className="w-full text-left border-collapse"><thead><tr className="border-b border-noc-border bg-noc-surface/40">{['Scan ID', 'Target', 'Type', 'Duration', 'Found', 'Status'].map((heading) => <th key={heading} scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase text-noc-text-muted">{heading}</th>)}</tr></thead><tbody className="divide-y divide-noc-border-subtle">{records.map((scan) => <tr key={scan.fullId} onClick={() => setSelectedId(scan.fullId)} aria-selected={selected?.fullId === scan.fullId} className="cursor-pointer hover:bg-noc-surface/50"><td className="px-4 py-3 font-mono text-[12px]">{scan.id}</td><td className="px-4 py-3 font-mono text-[12.5px]">{scan.target}</td><td className="px-4 py-3 text-[12.5px]">{scan.type}</td><td className="px-4 py-3 font-mono text-[12px]">{scan.duration}</td><td className="px-4 py-3 font-mono text-[12px]">{scan.foundCount}/{scan.totalTargets}</td><td className="px-4 py-3"><ScanStatusBadge status={scan.status} /></td></tr>)}</tbody></table>}
      </DataTableContainer>
      {selectedRecord && <aside aria-label="Selected scan details" className="xl:col-span-4 noc-card p-5 flex flex-col gap-4">
        <header className="flex items-start justify-between gap-3"><div><h3 className="font-mono text-sm">{selectedRecord.fullId}</h3><p className="font-mono text-[12px] text-noc-accent">{selectedRecord.target} ({selectedRecord.type})</p></div><ScanStatusBadge status={selectedRecord.status} /></header>
        <dl className="grid grid-cols-2 gap-2.5"><div className="noc-surface px-3 py-2"><dt className="text-[11px]">Started</dt><dd className="font-mono text-[12px]">{selectedRecord.startTime}</dd></div><div className="noc-surface px-3 py-2"><dt className="text-[11px]">Finished</dt><dd className="font-mono text-[12px]">{selectedRecord.completedTime}</dd></div><div className="noc-surface px-3 py-2"><dt className="text-[11px]">Processed</dt><dd className="font-mono text-[12px]">{selectedRecord.scannedCount}/{selectedRecord.totalTargets}</dd></div><div className="noc-surface px-3 py-2"><dt className="text-[11px]">Responding</dt><dd className="font-mono text-[12px]">{selectedRecord.foundCount}</dd></div><div className="noc-surface px-3 py-2 col-span-2"><dt className="text-[11px]">Configuration</dt><dd className="font-mono text-[12px]">{selectedRecord.configSummary}</dd></div><div className="noc-surface px-3 py-2 col-span-2"><dt className="text-[11px]">Error</dt><dd className="text-[12px]">{selectedRecord.errors}</dd></div></dl>
        <div><h4 className="text-[12px] font-medium mb-2">Persisted Probe Results</h4>{displayedResultsLoading ? <p className="text-[12px] text-noc-text-muted">Loading probe results…</p> : displayedResultsError ? <div className="text-[12px] text-noc-critical">{displayedResultsError} <button type="button" onClick={() => setResultsReload((value) => value + 1)} className="underline">Retry</button></div> : displayedResults.length === 0 ? <p className="text-[12px] text-noc-text-muted">No probe results recorded.</p> : <div className="max-h-60 overflow-auto divide-y rounded border border-noc-border">{selectedRecord.sampleHosts.map((host) => <div key={host.ip} className="px-3 py-2 flex justify-between gap-2 text-[12px]"><span className="font-mono truncate">{host.ip} · {host.hostname}</span><span className="font-mono shrink-0">{host.latency}</span></div>)}</div>}</div>
        <button type="button" onClick={() => launchScanForTarget(selectedRecord.target)} className="h-9 rounded bg-noc-accent text-primary-foreground inline-flex items-center justify-center gap-2"><Radar className="w-4 h-4" />Re-Run Target in Scanner</button>
        <div className="flex gap-2"><button type="button" disabled={displayedResultsLoading || Boolean(displayedResultsError)} onClick={exportCsv} className="flex-1 h-9 rounded border border-noc-border inline-flex items-center justify-center gap-2 disabled:opacity-50"><Download className="w-4 h-4" />CSV</button><button type="button" disabled={displayedResultsLoading || Boolean(displayedResultsError)} onClick={exportJson} className="flex-1 h-9 rounded border border-noc-border inline-flex items-center justify-center gap-2 disabled:opacity-50"><Code2 className="w-4 h-4" />JSON</button></div>
      </aside>}
    </div>
  </div>;
}
