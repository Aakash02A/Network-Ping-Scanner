import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Database,
  Download,
  History,
  Radar,
  Server,
} from 'lucide-react';
import { SampleDataBadge, ScanStatusBadge } from '../components/StatusBadge';
import {
  DataTableContainer,
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  PageHeader,
  SearchInput,
} from '../components/ui';
import { useNoc } from '../context/NocContext';
import type { ScanStatus, ScanType } from '../types/noc';
import { downloadTextFile, toCsv } from '../utils/export';

type HistoryState = 'populated' | 'loading' | 'empty' | 'error';

export function ScanHistoryPage() {
  const { scanHistory, navigate, settings, launchScanForTarget, showToast } = useNoc();
  const [histState, setHistState] = useState<HistoryState>('populated');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ScanStatus>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | ScanType>('All');
  const [filterDate, setFilterDate] = useState('2026-12-16');
  const [selectedFullId, setSelectedFullId] = useState<string>(scanHistory[0]?.fullId ?? '');

  const filteredScans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scanHistory.filter((s) => {
      const matchesStatus = statusFilter === 'All' || s.status === statusFilter;
      const matchesType = typeFilter === 'All' || s.type === typeFilter;
      const matchesQuery =
        !q ||
        s.id.toLowerCase().includes(q) ||
        s.fullId.toLowerCase().includes(q) ||
        s.target.toLowerCase().includes(q);
      return matchesStatus && matchesType && matchesQuery;
    });
  }, [scanHistory, search, statusFilter, typeFilter]);

  const selectedScan =
    scanHistory.find((s) => s.fullId === selectedFullId) ??
    filteredScans[0] ??
    scanHistory[0];

  const extraScans = Math.max(0, scanHistory.length - 5);
  const totalScansDisplay = 48 + extraScans;
  const completedDisplay = 43 + extraScans;
  const completedPct = ((completedDisplay / totalScansDisplay) * 100).toFixed(1);

  const handleExportCsv = () => {
    if (!selectedScan) return;
    const csv = toCsv(
      ['Scan ID', 'Target', 'Type', 'Status', 'Duration', 'Found Hosts', 'Host IP', 'Hostname', 'Latency'],
      selectedScan.sampleHosts.length > 0
        ? selectedScan.sampleHosts.map((h) => [
            selectedScan.fullId,
            selectedScan.target,
            selectedScan.type,
            selectedScan.status,
            selectedScan.duration,
            selectedScan.foundCount,
            h.ip,
            h.hostname,
            h.latency,
          ])
        : [[selectedScan.fullId, selectedScan.target, selectedScan.type, selectedScan.status, selectedScan.duration, 0, '', '', '']]
    );
    downloadTextFile(`${selectedScan.fullId}.csv`, csv, 'text/csv;charset=utf-8');
    showToast({
      tone: 'success',
      title: 'CSV Exported',
      message: `${selectedScan.fullId}.csv downloaded.`,
    });
  };

  const handleExportJson = () => {
    if (!selectedScan) return;
    downloadTextFile(
      `${selectedScan.fullId}.json`,
      JSON.stringify(selectedScan, null, 2),
      'application/json'
    );
    showToast({
      tone: 'success',
      title: 'JSON Exported',
      message: `${selectedScan.fullId}.json downloaded.`,
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Scan History Archive"
        subtitle="Audit historical ICMP subnet sweeps, execution metadata, and discovered host snapshots"
        badge={<SampleDataBadge />}
        actions={
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[8px] bg-noc-card border border-noc-border"
            role="group"
            aria-label="Preview scan history state"
          >
            {(['populated', 'loading', 'empty', 'error'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setHistState(s)}
                className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium capitalize transition-colors ${
                  histState === s
                    ? 'bg-noc-accent text-white'
                    : 'text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        }
      />

      {/* 4 Summary Cards */}
      <section aria-label="Scan history summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Scans"
          value={totalScansDisplay}
          supporting="Last 30 days"
          icon={<History className="w-4 h-4" strokeWidth={1.9} />}
          tone="accent"
        />
        <MetricCard
          label="Completed Scans"
          value={completedDisplay}
          supporting={`${completedPct}% completion rate`}
          icon={<CheckCircle2 className="w-4 h-4" strokeWidth={1.9} />}
          tone="success"
        />
        <MetricCard
          label="Failed Scans"
          value="2"
          supporting="3 cancelled manually"
          icon={<AlertCircle className="w-4 h-4" strokeWidth={1.9} />}
          tone="critical"
        />
        <MetricCard
          label="Unique Hosts Found"
          value="142"
          supporting="Across recorded sweeps"
          icon={<Server className="w-4 h-4" strokeWidth={1.9} />}
          tone="info"
        />
      </section>

      {histState === 'error' && (
        <ErrorState
          icon={<Database className="w-5 h-5" strokeWidth={1.9} />}
          title="Unable to Query SQLite Scan History"
          description={`Local FastAPI backend (${settings.backendUrl}) returned HTTP 503 while reading scan_records. Verify local backend health and retry.`}
          action={
            <button
              type="button"
              onClick={() => setHistState('populated')}
              className="h-9 px-4 rounded-[8px] bg-noc-critical text-white text-[13px] font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Retry Query
            </button>
          }
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <DataTableContainer
          className="xl:col-span-8"
          title="Archived Sweeps"
          subtitle={`${filteredScans.length} matching records`}
          toolbar={
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search IP, network, or Scan ID…"
                className="flex-1 min-w-[200px]"
              />
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'All' | ScanStatus)}
                className="noc-input h-9 px-3 text-[12.5px]"
              >
                <option value="All">Status: All</option>
                <option value="Completed">Completed</option>
                <option value="Partial">Partial</option>
                <option value="Failed">Failed</option>
              </select>
              <select
                aria-label="Filter by scan type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'All' | ScanType)}
                className="noc-input h-9 px-3 text-[12.5px]"
              >
                <option value="All">Type: All</option>
                <option value="CIDR">CIDR Subnet</option>
                <option value="IP Range">IP Range</option>
                <option value="Single IP">Single IP</option>
              </select>
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                aria-label="Filter by date"
                className="noc-input h-9 px-3 font-mono text-[12px]"
              />
            </div>
          }
        >
          {histState === 'loading' ? (
            <LoadingState rows={5} />
          ) : histState === 'empty' || filteredScans.length === 0 ? (
            <EmptyState
              icon={<History className="w-5 h-5" strokeWidth={1.85} />}
              title="No Scan Records Found"
              description="Completed scans from Network Scanner are archived here automatically."
              action={
                <button
                  type="button"
                  onClick={() => navigate('scanner')}
                  className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium transition-colors"
                >
                  Run a Scan
                </button>
              }
            />
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-noc-border bg-noc-surface/40">
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Scan ID
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Target
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Type
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                    Duration
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                    Found
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-noc-border-subtle">
                {filteredScans.map((scan) => {
                  const selected = selectedScan?.fullId === scan.fullId;
                  return (
                    <tr
                      key={scan.fullId}
                      onClick={() => setSelectedFullId(scan.fullId)}
                      aria-selected={selected}
                      className={`cursor-pointer transition-colors ${
                        selected ? 'bg-[color:var(--noc-accent-soft)]' : 'hover:bg-noc-surface/50'
                      }`}
                    >
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text">
                        {scan.id}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12.5px] tabular-nums text-noc-text">
                        {scan.target}
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-noc-text-secondary">
                        {scan.type}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text text-right">
                        {scan.duration}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text text-right">
                        {scan.foundCount}/{scan.scannedCount}
                      </td>
                      <td className="px-4 py-3">
                        <ScanStatusBadge status={scan.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </DataTableContainer>

        {/* Scan Inspector Panel (4 cols) */}
        {selectedScan && (
          <aside
            aria-label="Selected scan details"
            className="xl:col-span-4 noc-card p-5 sm:p-6 flex flex-col gap-5"
          >
            <header className="flex items-start justify-between gap-3 pb-4 border-b border-noc-border-subtle">
              <div className="min-w-0">
                <h3 className="font-mono text-[14px] font-semibold tabular-nums text-noc-text truncate">
                  {selectedScan.fullId}
                </h3>
                <p className="font-mono text-[12.5px] text-noc-accent mt-0.5 truncate">
                  {selectedScan.target} ({selectedScan.type})
                </p>
              </div>
              <ScanStatusBadge status={selectedScan.status} />
            </header>

            <dl className="grid grid-cols-2 gap-2.5">
              <div className="noc-surface px-3 py-2">
                <dt className="text-[11px] text-noc-text-muted">Start Time</dt>
                <dd className="font-mono text-[12px] tabular-nums text-noc-text mt-0.5">
                  {selectedScan.startTime}
                </dd>
              </div>
              <div className="noc-surface px-3 py-2">
                <dt className="text-[11px] text-noc-text-muted">Completed</dt>
                <dd className="font-mono text-[12px] tabular-nums text-noc-text mt-0.5">
                  {selectedScan.completedTime}
                </dd>
              </div>
              <div className="noc-surface px-3 py-2">
                <dt className="text-[11px] text-noc-text-muted">Hosts Processed</dt>
                <dd className="font-mono text-[12px] tabular-nums text-noc-text mt-0.5">
                  {selectedScan.scannedCount} total
                </dd>
              </div>
              <div className="noc-surface px-3 py-2">
                <dt className="text-[11px] text-noc-text-muted">Results</dt>
                <dd className="font-mono text-[12px] tabular-nums text-noc-text mt-0.5">
                  {selectedScan.foundCount} OK / {Math.max(0, selectedScan.scannedCount - selectedScan.foundCount)} None
                </dd>
              </div>
              <div className="noc-surface px-3 py-2 col-span-2">
                <dt className="text-[11px] text-noc-text-muted">Configuration</dt>
                <dd className="font-mono text-[12px] text-noc-text mt-0.5">
                  {selectedScan.configSummary}
                </dd>
              </div>
              <div className="noc-surface px-3 py-2 col-span-2">
                <dt className="text-[11px] text-noc-text-muted">Errors</dt>
                <dd className="text-[12.5px] text-noc-text-secondary mt-0.5">
                  {selectedScan.errors}
                </dd>
              </div>
            </dl>

            <div className="flex flex-col gap-2">
              <h4 className="text-[12px] font-medium text-noc-text-secondary">
                Sample Discovered Hosts
              </h4>
              {selectedScan.sampleHosts.length === 0 ? (
                <p className="text-[12.5px] text-noc-text-muted">
                  No hosts responded during this scan.
                </p>
              ) : (
                <div className="divide-y divide-noc-border-subtle rounded-[8px] border border-noc-border overflow-hidden">
                  {selectedScan.sampleHosts.map((h) => (
                    <div
                      key={h.ip}
                      className="px-3 py-2 bg-noc-bg/60 flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="font-mono tabular-nums text-noc-text truncate">
                        {h.ip} · {h.hostname}
                      </span>
                      <span className="font-mono tabular-nums text-noc-success shrink-0">
                        {h.latency}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 pt-2 border-t border-noc-border-subtle">
              <button
                type="button"
                onClick={() => launchScanForTarget(selectedScan.target)}
                className="h-9 px-3 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Radar className="w-4 h-4" strokeWidth={1.9} />
                <span>Re-Run Target in Scanner</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="flex-1 h-9 px-3 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-noc-text text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" strokeWidth={1.9} />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="flex-1 h-9 px-3 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-noc-text text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Code2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                  <span>JSON</span>
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
