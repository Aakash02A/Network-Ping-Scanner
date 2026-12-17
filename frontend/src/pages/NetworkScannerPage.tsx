import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  CloudOff,
  Download,
  Pause,
  Play,
  Radar,
  RotateCcw,
  Square,
} from 'lucide-react';
import { DeviceStatusBadge, SampleDataBadge } from '../components/StatusBadge';
import {
  DataTableContainer,
  EmptyState,
  ErrorState,
  PageHeader,
  SearchInput,
} from '../components/ui';
import { useNoc } from '../context/NocContext';
import { INITIAL_SCAN_RESULTS } from '../data/mockData';
import type { ScanHostResult } from '../types/noc';
import { downloadTextFile, toCsv } from '../utils/export';

type ScannerState = 'scanning' | 'completed' | 'empty' | 'error';
type ScanMode = 'single' | 'range' | 'cidr';

export function NetworkScannerPage() {
  const { scannerTarget, setScannerTarget, settings, addScanRecord, showToast } = useNoc();

  const [scannerState, setScannerState] = useState<ScannerState>('scanning');
  const [scanMode, setScanMode] = useState<ScanMode>('cidr');
  const [timeoutMs, setTimeoutMs] = useState<number>(settings.defaultTimeoutMs);
  const [concurrency, setConcurrency] = useState<number>(settings.defaultConcurrency);
  const [ptrLookup, setPtrLookup] = useState<boolean>(settings.ptrLookupDefault);
  const [targetError, setTargetError] = useState<string | null>(null);

  const [resultsFilter, setResultsFilter] = useState('');
  const [sortAsc, setSortAsc] = useState(true);
  const [progressPct, setProgressPct] = useState(68);
  const [paused, setPaused] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(2.9);
  const [results, setResults] = useState<ScanHostResult[]>(INITIAL_SCAN_RESULTS);

  const timerRef = useRef<number | null>(null);

  const totalHosts = scanMode === 'single' ? 1 : scanMode === 'range' ? 100 : 254;
  const scannedCount =
    scannerState === 'completed'
      ? totalHosts
      : Math.max(1, Math.round((progressPct / 100) * totalHosts));
  const displayResponding =
    scanMode === 'single'
      ? 1
      : scannerState === 'completed'
        ? 48
        : Math.min(48, Math.round((progressPct / 100) * 48));
  const noResponseCount = Math.max(0, scannedCount - displayResponding);

  useEffect(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (scannerState === 'scanning' && !paused) {
      timerRef.current = window.setInterval(() => {
        setProgressPct((prev) => {
          if (prev >= 100) {
            setScannerState('completed');
            return 100;
          }
          return Math.min(100, prev + 8);
        });
        setElapsedSec((prev) => Number((prev + 0.3).toFixed(1)));
      }, 450);
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [scannerState, paused]);

  const handleModeChange = (mode: ScanMode) => {
    setScanMode(mode);
    setTargetError(null);
    if (mode === 'single') {
      setScannerTarget('192.168.1.10');
    } else if (mode === 'range') {
      setScannerTarget('192.168.1.1 - 192.168.1.100');
    } else {
      setScannerTarget('192.168.1.0/24');
    }
  };

  const handlePreviewState = (state: ScannerState) => {
    setPaused(false);
    setTargetError(null);
    setScannerState(state);
    if (state === 'scanning') {
      setProgressPct(68);
      setElapsedSec(2.9);
      setResults(INITIAL_SCAN_RESULTS);
    } else if (state === 'completed') {
      setProgressPct(100);
      setElapsedSec(4.2);
      setResults(INITIAL_SCAN_RESULTS);
    }
  };

  const handleStartScan = () => {
    const cleanTarget = scannerTarget.trim();
    if (!cleanTarget) {
      setTargetError('Please enter a valid IPv4 address, range, or CIDR subnet.');
      return;
    }
    setTargetError(null);
    setPaused(false);
    setProgressPct(12);
    setElapsedSec(0.4);
    setResults(INITIAL_SCAN_RESULTS);
    setScannerState('scanning');

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    addScanRecord({
      id: `SCN-${hh}${mm}`,
      fullId: `SCN-20261216-${hh}${mm}${ss}`,
      target: cleanTarget,
      type: scanMode === 'single' ? 'Single IP' : scanMode === 'range' ? 'IP Range' : 'CIDR',
      startTime: `${hh}:${mm}:${ss}`,
      completedTime: `${hh}:${mm}:${ss} (4.2s)`,
      duration: '4.2s',
      scannedCount: totalHosts,
      totalTargets: totalHosts,
      foundCount: scanMode === 'single' ? 1 : 48,
      status: 'Completed',
      configSummary: `${timeoutMs}ms · ${concurrency} conc${ptrLookup ? ' · PTR' : ''}`,
      errors: 'None',
      sampleHosts: INITIAL_SCAN_RESULTS.slice(0, 3).map((r) => ({
        ip: r.ip,
        hostname: r.hostname,
        latency: r.latencyMs !== null ? `${r.latencyMs} ms` : 'Timeout',
      })),
    });

    showToast({
      tone: 'info',
      title: 'ICMP Sweep Started',
      message: `Probing ${cleanTarget} (${totalHosts} targets).`,
    });
  };

  const filteredResults = useMemo(() => {
    const q = resultsFilter.trim().toLowerCase();
    const list = results.filter(
      (r) =>
        !q ||
        r.ip.toLowerCase().includes(q) ||
        r.hostname.toLowerCase().includes(q) ||
        r.mac.toLowerCase().includes(q)
    );
    return [...list].sort((a, b) => {
      const cmp = a.ip.localeCompare(b.ip, undefined, { numeric: true });
      return sortAsc ? cmp : -cmp;
    });
  }, [results, resultsFilter, sortAsc]);

  const handleExportCsv = () => {
    const csv = toCsv(
      ['IP Address', 'Hostname', 'Status', 'Latency (ms)', 'MAC Address', 'Last Seen'],
      filteredResults.map((r) => [
        r.ip,
        r.hostname,
        r.status,
        r.latencyMs ?? 'Timeout',
        r.mac,
        r.lastSeen,
      ])
    );
    downloadTextFile(`scan-results-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8');
    showToast({
      tone: 'success',
      title: 'CSV Export Ready',
      message: `Exported ${filteredResults.length} scanned host rows.`,
    });
  };

  const targetHint =
    scanMode === 'single'
      ? '1 target host address'
      : scanMode === 'range'
        ? '100 target host addresses'
        : '254 usable host addresses (192.168.1.1 – 192.168.1.254)';

  const targetLabel =
    scanMode === 'single'
      ? 'Target Single IP Address'
      : scanMode === 'range'
        ? 'Target IP Range'
        : 'Target CIDR Subnet';

  const currentPct = scannerState === 'completed' ? 100 : progressPct;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="ICMP Network Discovery Scanner"
        subtitle="Configure target CIDR subnets or ranges and inspect live asynchronous ping responses"
        badge={<SampleDataBadge />}
        actions={
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[8px] bg-noc-card border border-noc-border"
            role="group"
            aria-label="Preview scanner state"
          >
            {(
              [
                { id: 'scanning', label: 'Scanning' },
                { id: 'completed', label: 'Completed' },
                { id: 'empty', label: 'Empty' },
                { id: 'error', label: 'Error' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handlePreviewState(btn.id)}
                className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition-colors whitespace-nowrap ${
                  scannerState === btn.id
                    ? 'bg-noc-accent text-white'
                    : 'text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        }
      />

      {/* Scan Configuration Card */}
      <section className="noc-card p-5 sm:p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-noc-border-subtle">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">
              Scan Configuration
            </h2>
            <p className="text-[12.5px] text-noc-text-secondary mt-0.5">
              Select target mode and tune asyncio ICMP probe concurrency and timeout
            </p>
          </div>

          <div
            className="inline-flex p-1 rounded-[8px] bg-noc-bg border border-noc-border self-start"
            role="tablist"
            aria-label="Scan mode"
          >
            {(
              [
                { id: 'single', label: 'Single IP' },
                { id: 'range', label: 'IP Range' },
                { id: 'cidr', label: 'CIDR Subnet' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={scanMode === mode.id}
                onClick={() => handleModeChange(mode.id)}
                className={`px-3 py-1.5 rounded-[6px] text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                  scanMode === mode.id
                    ? 'bg-noc-accent text-white'
                    : 'text-noc-text-secondary hover:text-noc-text'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Inputs Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-6">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">{targetLabel}</span>
              <input
                type="text"
                value={scannerTarget}
                onChange={(e) => {
                  setScannerTarget(e.target.value);
                  if (targetError) setTargetError(null);
                }}
                placeholder="192.168.1.0/24"
                className={`noc-input w-full h-10 px-3.5 font-mono text-[13px] ${
                  targetError ? 'border-noc-critical' : ''
                }`}
              />
              {targetError ? (
                <span className="text-[12px] text-noc-critical">{targetError}</span>
              ) : (
                <span className="text-[12px] text-noc-text-muted">{targetHint}</span>
              )}
            </label>
          </div>

          <div className="md:col-span-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">Timeout (ms)</span>
              <input
                type="number"
                value={timeoutMs}
                onChange={(e) => setTimeoutMs(Number(e.target.value) || 1000)}
                min={100}
                max={10000}
                className="noc-input w-full h-10 px-3 font-mono text-[13px] tabular-nums"
              />
              <span className="text-[12px] text-noc-text-muted">Per-host wait</span>
            </label>
          </div>

          <div className="md:col-span-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">Concurrency</span>
              <input
                type="number"
                value={concurrency}
                onChange={(e) => setConcurrency(Number(e.target.value) || 64)}
                min={1}
                max={256}
                className="noc-input w-full h-10 px-3 font-mono text-[13px] tabular-nums"
              />
              <span className="text-[12px] text-noc-text-muted">Async tasks</span>
            </label>
          </div>

          <div className="md:col-span-2 flex flex-col gap-1.5">
            <span className="text-[12.5px] font-medium text-noc-text">Reverse DNS</span>
            <label className="h-10 px-3 rounded-[8px] border border-noc-border bg-noc-bg inline-flex items-center gap-2.5 cursor-pointer hover:border-noc-accent/50 transition-colors">
              <input
                type="checkbox"
                checked={ptrLookup}
                onChange={(e) => setPtrLookup(e.target.checked)}
                className="rounded-[4px] accent-noc-accent"
              />
              <span className="text-[13px] text-noc-text whitespace-nowrap">PTR Lookup</span>
            </label>
            <span className="text-[12px] text-noc-text-muted">Resolve names</span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-noc-border-subtle">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleStartScan}
              className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" strokeWidth={2} />
              <span>Start Scan</span>
            </button>

            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              disabled={scannerState !== 'scanning'}
              className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-noc-text text-[13px] font-medium inline-flex items-center gap-2 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5" strokeWidth={2} />
              <span>{paused ? 'Resume Scan' : 'Pause Scan'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPaused(false);
                setScannerState('empty');
              }}
              className="h-9 px-3.5 rounded-[8px] border border-noc-critical/35 bg-[color:var(--noc-critical-soft)] hover:bg-noc-critical/25 text-noc-critical text-[13px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current" strokeWidth={2} />
              <span>Cancel Scan</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setScannerTarget('');
              setTimeoutMs(1000);
              setConcurrency(64);
              setPtrLookup(true);
              setTargetError(null);
              setScannerState('empty');
            }}
            className="h-9 px-3 rounded-[8px] text-[12.5px] font-medium text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.9} />
            <span>Clear Configuration</span>
          </button>
        </div>
      </section>

      {/* Error State */}
      {scannerState === 'error' && (
        <ErrorState
          icon={<CloudOff className="w-5 h-5" strokeWidth={1.9} />}
          title="Local FastAPI Scanner Backend Disconnected"
          description={`Unable to reach ${settings.backendUrl}/api/scan. Start the local Python FastAPI service and retry.`}
          action={
            <button
              type="button"
              onClick={() => handlePreviewState('scanning')}
              className="h-9 px-4 rounded-[8px] bg-noc-critical text-white text-[13px] font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Retry Connection
            </button>
          }
        />
      )}

      {/* Telemetry Progress Panel */}
      {scannerState !== 'empty' && scannerState !== 'error' && (
        <section className="noc-card p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  scannerState === 'completed'
                    ? 'bg-noc-success'
                    : paused
                      ? 'bg-noc-warning'
                      : 'bg-noc-accent animate-pulse'
                }`}
                aria-hidden="true"
              />
              <span className="text-[14px] font-semibold text-noc-text truncate">
                {scannerState === 'completed'
                  ? `Scan Completed — ${scannerTarget || '192.168.1.0/24'}`
                  : paused
                    ? `Paused — ${scannerTarget || '192.168.1.0/24'}`
                    : `Scanning ${scannerTarget || '192.168.1.0/24'} (ICMP Echo Sweep)`}
              </span>
            </div>
            <span className="font-mono text-[13px] font-semibold tabular-nums text-noc-accent">
              {currentPct}%
            </span>
          </div>

          <div
            className="w-full h-2 rounded-full bg-noc-surface overflow-hidden"
            role="progressbar"
            aria-valuenow={currentPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`h-full transition-all duration-300 ${
                scannerState === 'completed' ? 'bg-noc-success' : 'bg-noc-accent'
              }`}
              style={{ width: `${currentPct}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
            <div className="noc-surface px-3.5 py-2.5 flex flex-col gap-0.5">
              <span className="text-[11.5px] text-noc-text-muted">Hosts Scanned</span>
              <span className="font-mono text-[15px] font-semibold tabular-nums text-noc-text">
                {scannedCount} / {totalHosts}
              </span>
            </div>
            <div className="noc-surface px-3.5 py-2.5 flex flex-col gap-0.5">
              <span className="text-[11.5px] text-noc-text-muted">Responding</span>
              <span className="font-mono text-[15px] font-semibold tabular-nums text-noc-success">
                {displayResponding}
              </span>
            </div>
            <div className="noc-surface px-3.5 py-2.5 flex flex-col gap-0.5">
              <span className="text-[11.5px] text-noc-text-muted">No Response</span>
              <span className="font-mono text-[15px] font-semibold tabular-nums text-noc-critical">
                {noResponseCount}
              </span>
            </div>
            <div className="noc-surface px-3.5 py-2.5 flex flex-col gap-0.5">
              <span className="text-[11.5px] text-noc-text-muted">Elapsed Time</span>
              <span className="font-mono text-[15px] font-semibold tabular-nums text-noc-text">
                {elapsedSec.toFixed(1)}s
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Results Section */}
      {scannerState === 'empty' ? (
        <div className="noc-card">
          <EmptyState
            icon={<Radar className="w-6 h-6 text-noc-accent" strokeWidth={1.85} />}
            title="No Scan Results Yet"
            description="Enter a single IP, IP range, or CIDR subnet above and select Start Scan to discover responding hosts on your local network."
            action={
              <button
                type="button"
                onClick={handleStartScan}
                className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center gap-2 transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" strokeWidth={2} />
                <span>Start Scan</span>
              </button>
            }
          />
        </div>
      ) : scannerState !== 'error' ? (
        <DataTableContainer
          title="Live Discovery Results"
          subtitle={`${filteredResults.length} host records matching current filter`}
          headerActions={
            <>
              <SearchInput
                value={resultsFilter}
                onChange={setResultsFilter}
                placeholder="Filter IP, hostname, MAC…"
                className="w-full sm:w-[240px]"
              />
              <button
                type="button"
                onClick={() => setSortAsc((prev) => !prev)}
                className="h-9 px-3 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-[12.5px] font-medium text-noc-text inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-noc-text-secondary" strokeWidth={1.9} />
                <span>IP {sortAsc ? 'Asc' : 'Desc'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-[12.5px] font-medium text-noc-text inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-noc-accent" strokeWidth={1.9} />
                <span>Export CSV</span>
              </button>
            </>
          }
        >
          {filteredResults.length === 0 ? (
            <EmptyState
              icon={<Radar className="w-5 h-5" strokeWidth={1.85} />}
              title="No matching hosts"
              description="Clear or refine your search filter to inspect discovered hosts."
            />
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-noc-border bg-noc-surface/40">
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    IP Address
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Hostname
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                    Latency
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    MAC Address
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                    Last Seen
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-noc-border-subtle">
                {filteredResults.map((host) => (
                  <tr key={host.ip} className="hover:bg-noc-surface/45 transition-colors">
                    <td className="px-4 py-3 font-mono text-[12.5px] font-medium tabular-nums text-noc-text">
                      {host.ip}
                    </td>
                    <td className="px-4 py-3 text-[13px] text-noc-text">
                      {host.hostname}
                    </td>
                    <td className="px-4 py-3">
                      <DeviceStatusBadge status={host.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-[12.5px] tabular-nums text-noc-text text-right">
                      {host.latencyMs !== null ? `${host.latencyMs.toFixed(1)} ms` : 'Timeout'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] text-noc-text-secondary">
                      {host.mac}
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text-secondary text-right">
                      {host.lastSeen}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </DataTableContainer>
      ) : null}
    </div>
  );
}
