import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloudOff, Download, Play, Radar, RotateCcw, Square } from 'lucide-react';
import { ApiRequestError, scannerApi, type BackendHostResult, type BackendScanStatus, type ScanStatusResponse } from '../api/client';
import { useNoc } from '../context/NocContext';
import { DataTableContainer, EmptyState, ErrorState, PageHeader, SearchInput } from '../components/ui';
import { downloadTextFile, toCsv } from '../utils/export';

type UiState = 'idle' | 'validating' | 'starting' | 'running' | 'completed' | 'partial' | 'cancelled' | 'failed' | 'invalid';
const terminalStatuses: BackendScanStatus[] = ['completed', 'partial', 'failed', 'cancelled'];
function toUiState(status: BackendScanStatus): UiState {
  if (status === 'queued' || status === 'running' || status === 'cancelling') return 'running';
  return status;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
}

export function NetworkScannerPage() {
  const { scannerTarget, setScannerTarget, settings, showToast, backendStatus, setBackendStatus } = useNoc();
  const [timeoutMs, setTimeoutMs] = useState(settings.defaultTimeoutMs);
  const [concurrency, setConcurrency] = useState(settings.defaultConcurrency);
  const [uiState, setUiState] = useState<UiState>('idle');
  const [scanId, setScanId] = useState<string | null>(null);
  const [scan, setScan] = useState<ScanStatusResponse | null>(null);
  const [results, setResults] = useState<BackendHostResult[]>([]);
  const [targetError, setTargetError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(true);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const requestLock = useRef(false);

  const checkHealth = useCallback(async () => {
    setCheckingHealth(true);
    try {
      await scannerApi.health();
      setBackendStatus('connected');
      setApiError(null);
    } catch (error) {
      setBackendStatus('disconnected');
      setApiError(error instanceof Error ? error.message : 'The scanner backend is unavailable.');
    } finally {
      setCheckingHealth(false);
    }
  }, [setBackendStatus]);

  useEffect(() => { void checkHealth(); }, [checkHealth]);

  useEffect(() => {
    if (!scanId || (scan && terminalStatuses.includes(scan.status))) return;
    let active = true;
    let timer: number | undefined;
    const poll = async () => {
      if (!active || requestLock.current) return;
      requestLock.current = true;
      try {
        const [nextScan, nextResults] = await Promise.all([
          scannerApi.getScan(scanId), scannerApi.getResults(scanId),
        ]);
        if (!active) return;
        setScan((previous) => ({ ...nextScan, start_time: nextScan.start_time ?? previous?.start_time ?? null }));
        setResults(nextResults.results);
        setBackendStatus('connected');
        setApiError(null);
        if (nextScan.status === 'queued' || nextScan.status === 'running' || nextScan.status === 'cancelling') {
          setUiState('running');
        } else {
          setUiState(toUiState(nextScan.status));
        }
      } catch (error) {
        if (active) {
          setBackendStatus('disconnected');
          setApiError(error instanceof Error ? error.message : 'Unable to refresh scan status.');
        }
      } finally {
        requestLock.current = false;
        if (active) timer = window.setTimeout(() => { void poll(); }, 1500);
      }
    };
    void poll();
    return () => { active = false; if (timer !== undefined) window.clearTimeout(timer); };
  }, [scanId, scan?.status, setBackendStatus]);

  const handleStartScan = async () => {
    setUiState('validating');
    const target = scannerTarget.trim();
    if (!target) {
      setUiState('invalid');
      setTargetError('Enter an IPv4 address, inclusive range, or CIDR subnet.');
      return;
    }
    setTargetError(null);
    setApiError(null);
    setUiState('starting');
    setScanId(null);
    setScan(null);
    setResults([]);
    try {
      const created = await scannerApi.createScan({ target, timeout: timeoutMs, concurrency });
      setScanId(created.scan_id);
      setUiState(toUiState(created.status));
      setScan({
        scan_id: created.scan_id, target, status: created.status, total_targets: created.total_targets,
        completed_targets: 0, responding_targets: 0, start_time: created.start_time, completion_time: null,
      });
      setBackendStatus('connected');
      showToast({ tone: 'info', title: 'Scan Started', message: `Backend accepted scan for ${target}.` });
    } catch (error) {
      setUiState(error instanceof ApiRequestError && error.code === 'invalid_target' ? 'invalid' : 'failed');
      setBackendStatus(error instanceof ApiRequestError && error.status ? 'connected' : 'disconnected');
      setApiError(error instanceof Error ? error.message : 'Unable to start scan.');
    }
  };

  const handleCancel = async () => {
    if (!scanId || !scan || terminalStatuses.includes(scan.status) || cancelling) return;
    setCancelling(true);
    setApiError(null);
    try {
      const cancelledScan = await scannerApi.cancelScan(scanId);
      const latestResults = await scannerApi.getResults(scanId);
      setScan(cancelledScan);
      setResults(latestResults.results);
      setUiState(toUiState(cancelledScan.status));
      setBackendStatus('connected');
      if (terminalStatuses.includes(cancelledScan.status)) {
        showToast({ tone: 'info', title: cancelledScan.status === 'cancelled' ? 'Scan Cancelled' : 'Scan Finished', message: `The backend confirmed the scan is ${cancelledScan.status}.` });
      }
    } catch (error) {
      setApiError(error instanceof Error ? error.message : 'Unable to cancel scan.');
    } finally {
      setCancelling(false);
    }
  };

  const visibleResults = useMemo(() => {
    const query = search.trim().toLowerCase();
    return results.filter((item) => !query || item.ip_address.includes(query) || item.outcome.includes(query) || (item.error ?? '').includes(query))
      .sort((a, b) => (sortAsc ? 1 : -1) * a.ip_address.localeCompare(b.ip_address, undefined, { numeric: true }));
  }, [results, search, sortAsc]);

  const total = scan?.total_targets ?? 0;
  const completed = scan?.completed_targets ?? 0;
  const responding = scan?.responding_targets ?? results.filter((item) => item.outcome === 'response').length;
  const noResponse = results.filter((item) => item.outcome === 'no_response').length;
  const probeErrors = results.filter((item) => item.outcome === 'error').length;
  const progress = total ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  const active = uiState === 'starting' || uiState === 'running';

  const statusLabel: Record<UiState, string> = {
    idle: 'Ready', validating: 'Validating target…', starting: 'Starting scan…', running: 'Scan running', completed: 'Scan completed',
    partial: 'Scan partially completed', cancelled: 'Scan cancelled', failed: 'Scan failed', invalid: 'Invalid target',
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="ICMP Network Discovery Scanner" subtitle="Scan a single IPv4 address, inclusive range, or CIDR using the local scanner backend" />

      {backendStatus !== 'connected' && (
        <div className="noc-card flex flex-wrap items-center justify-between gap-3 border border-noc-warning/40 p-4" role="status">
          <div><strong className="text-noc-text">Backend connection unavailable</strong><p className="text-[12.5px] text-noc-text-secondary mt-1">{apiError || 'Connect to the local FastAPI scanner service to start or update scans.'}</p></div>
          <button type="button" onClick={() => void checkHealth()} disabled={checkingHealth} className="h-9 px-4 rounded-[8px] bg-noc-accent text-primary-foreground text-[13px] disabled:opacity-50">{checkingHealth ? 'Checking…' : 'Retry connection'}</button>
        </div>
      )}

      <section className="noc-card p-5 sm:p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-noc-border-subtle">
          <div><h2 className="text-[16px] font-semibold text-noc-text">Scan Configuration</h2><p className="text-[12.5px] text-noc-text-secondary mt-0.5">Backend validates IPv4 targets and enforces scan bounds.</p></div>
          <span className="text-[12px] text-noc-text-muted">{statusLabel[uiState]}</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <label className="md:col-span-6 flex flex-col gap-1.5"><span className="text-[12.5px] font-medium text-noc-text">Target IPv4 address, range, or CIDR</span><input value={scannerTarget} onChange={(event) => { setScannerTarget(event.target.value); setTargetError(null); }} placeholder="192.168.1.0/24" className={`noc-input w-full h-10 px-3.5 font-mono text-[13px] ${targetError ? 'border-noc-critical' : ''}`} />{targetError ? <span className="text-[12px] text-noc-critical">{targetError}</span> : <span className="text-[12px] text-noc-text-muted">Example: 192.168.1.10, 192.168.1.1-192.168.1.20, or 192.168.1.0/24</span>}</label>
          <label className="md:col-span-3 flex flex-col gap-1.5"><span className="text-[12.5px] font-medium text-noc-text">Timeout (ms)</span><input type="number" value={timeoutMs} min={100} max={10000} onChange={(event) => setTimeoutMs(Number(event.target.value))} className="noc-input w-full h-10 px-3 font-mono text-[13px]" /><span className="text-[12px] text-noc-text-muted">Per-host wait (100–10000)</span></label>
          <label className="md:col-span-3 flex flex-col gap-1.5"><span className="text-[12.5px] font-medium text-noc-text">Concurrency</span><input type="number" value={concurrency} min={1} max={64} onChange={(event) => setConcurrency(Number(event.target.value))} className="noc-input w-full h-10 px-3 font-mono text-[13px]" /><span className="text-[12px] text-noc-text-muted">Parallel probes (1–64)</span></label>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-noc-border-subtle">
          <button type="button" onClick={() => void handleStartScan()} disabled={active || checkingHealth || !scannerTarget.trim() || !Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 10000 || !Number.isInteger(concurrency) || concurrency < 1 || concurrency > 64} className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-primary-foreground text-[13px] font-medium inline-flex items-center gap-2 disabled:opacity-40"><Play className="w-3.5 h-3.5 fill-current" />{uiState === 'starting' ? 'Starting…' : 'Start Scan'}</button>
          <button type="button" onClick={() => void handleCancel()} disabled={!scanId || !scan || terminalStatuses.includes(scan.status) || cancelling} className="h-9 px-3.5 rounded-[8px] border border-noc-critical/35 text-noc-critical text-[13px] font-medium inline-flex items-center gap-2 disabled:opacity-40"><Square className="w-3.5 h-3.5 fill-current" />{cancelling ? 'Cancelling…' : 'Cancel Scan'}</button>
          <button type="button" onClick={() => { setScannerTarget(''); setScanId(null); setScan(null); setResults([]); setUiState('idle'); setApiError(null); setTargetError(null); }} disabled={active} className="h-9 px-3 rounded-[8px] text-[12.5px] font-medium text-noc-text-secondary inline-flex items-center gap-1.5 disabled:opacity-40"><RotateCcw className="w-3.5 h-3.5" />Clear Configuration</button>
        </div>
      </section>

      {apiError && backendStatus === 'connected' && <div className="noc-card border border-noc-critical/35 p-4 text-[13px] text-noc-critical" role="alert">{apiError}</div>}
      {uiState === 'failed' && backendStatus !== 'connected' && <ErrorState icon={<CloudOff className="w-5 h-5" />} title="Scanner backend unavailable" description={apiError || 'Start the local FastAPI backend and retry the connection.'} action={<button type="button" onClick={() => void checkHealth()} className="h-9 px-4 rounded-[8px] bg-noc-critical text-white text-[13px]">Retry Connection</button>} />}

      {scan && (
        <section className="noc-card p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-[14px] font-semibold text-noc-text">{statusLabel[uiState]} — {scan.target}</h2><p className="text-[12px] text-noc-text-muted mt-1">Scan ID: {scan.scan_id}</p></div><span className="font-mono text-[13px] font-semibold text-noc-accent">{progress}%</span></div>
          <div className="w-full h-2 rounded-full bg-noc-surface overflow-hidden" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><div className={`h-full transition-all ${terminalStatuses.includes(scan.status) ? 'bg-noc-success' : 'bg-noc-accent'}`} style={{ width: `${progress}%` }} /></div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{[['Completed', `${completed} / ${total}`], ['Responding', responding], ['No ICMP response', noResponse], ['Probe errors', probeErrors]].map(([label, value]) => <div key={label} className="noc-surface px-3.5 py-2.5"><span className="text-[11.5px] text-noc-text-muted">{label}</span><div className="font-mono text-[15px] font-semibold text-noc-text">{value}</div></div>)}</div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-noc-text-muted"><span>Started: {formatDate(scan.start_time)}</span><span>Completed: {formatDate(scan.completion_time)}</span><span>Scan status: {scan.status}</span></div>
        </section>
      )}

      {!scanId || results.length === 0 ? (
        <div className="noc-card"><EmptyState icon={<Radar className="w-6 h-6 text-noc-accent" />} title={scanId ? 'Waiting for probe results' : 'No scan results yet'} description={scanId ? 'The backend results will appear here as probes complete.' : 'Start a scan to view real results returned by the local backend.'} /></div>
      ) : (
        <DataTableContainer title="Scan Results" subtitle={`ICMP outcomes returned by the scanner backend · ${visibleResults.length} results`} headerActions={<div className="flex items-center gap-2"><SearchInput value={search} onChange={setSearch} placeholder="Filter IP or outcome…" /><button type="button" onClick={() => setSortAsc((value) => !value)} className="h-9 px-3 rounded-[8px] border border-noc-border text-[12px]">IP order</button><button type="button" onClick={() => downloadTextFile(`scan-results-${Date.now()}.csv`, toCsv(['IP Address', 'Outcome', 'Response Time (ms)', 'Checked At', 'Error'], visibleResults.map((item) => [item.ip_address, item.outcome, item.response_time_ms ?? '', item.timestamp, item.error ?? ''])), 'text/csv;charset=utf-8')} className="h-9 px-3 rounded-[8px] border border-noc-border text-[12px] inline-flex items-center gap-1.5"><Download className="w-3.5 h-3.5" />Export CSV</button></div>}>
          <div className="overflow-x-auto"><table className="w-full text-left border-collapse"><thead><tr className="border-b border-noc-border bg-noc-surface/40">{['IP Address', 'Outcome', 'Response time', 'Checked at', 'Error'].map((heading) => <th key={heading} className="px-4 py-3 text-[11.5px] font-semibold uppercase text-noc-text-muted">{heading}</th>)}</tr></thead><tbody className="divide-y divide-noc-border-subtle">{visibleResults.map((item) => <tr key={item.ip_address} className="hover:bg-noc-surface/45"><td className="px-4 py-3 font-mono text-[12.5px] text-noc-text">{item.ip_address}</td><td className="px-4 py-3 text-[13px] text-noc-text">{item.outcome === 'response' ? 'Responding' : item.outcome === 'no_response' ? 'No ICMP response' : 'Probe error'}</td><td className="px-4 py-3 font-mono text-[12.5px] text-noc-text">{item.response_time_ms === null ? '—' : `${item.response_time_ms.toFixed(1)} ms`}</td><td className="px-4 py-3 text-[12px] text-noc-text-secondary">{formatDate(item.timestamp)}</td><td className="px-4 py-3 text-[12px] text-noc-text-secondary">{item.error ?? '—'}</td></tr>)}</tbody></table></div>
        </DataTableContainer>
      )}
    </div>
  );
}
