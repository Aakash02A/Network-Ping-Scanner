import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Code2, Download, FileSpreadsheet, FileText, RefreshCw } from 'lucide-react';
import { scannerApi, type InventoryNetwork } from '../api/client';
import { DataTableContainer, EmptyState, ErrorState, LoadingState, PageHeader } from '../components/ui';
import { useNoc } from '../context/NocContext';
import { downloadTextFile } from '../utils/export';
import { exportReportCsv, generateReportData, type GeneratedReport, type ReportRange, type ReportType } from './reportsData.mjs';

const REPORT_TYPES: Array<{ label: string; type: ReportType }> = [
  { label: 'Network Discovery Report', type: 'Discovery' },
  { label: 'Device Inventory Report', type: 'Inventory' },
  { label: 'Scan History Report', type: 'Scan History' },
  { label: 'Availability Report', type: 'Availability' },
];
const RANGE_OPTIONS: ReportRange[] = ['Last 24 Hours', 'Last 7 Days', 'Last 30 Days'];

export function ReportsPage() {
  const { showToast } = useNoc();
  const [reportType, setReportType] = useState<ReportType>('Discovery');
  const [networkId, setNetworkId] = useState('');
  const [dateRange, setDateRange] = useState<ReportRange>('Last 7 Days');
  const [includeDetails, setIncludeDetails] = useState(true);
  const [networks, setNetworks] = useState<InventoryNetwork[]>([]);
  const [networkLoading, setNetworkLoading] = useState(true);
  const [networkError, setNetworkError] = useState<string>();
  const [reports, setReports] = useState<GeneratedReport[]>([]);
  const [selectedReportId, setSelectedReportId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const requestSequence = useRef(0);

  const loadNetworks = useCallback(async () => {
    setNetworkLoading(true);
    setNetworkError(undefined);
    try {
      const result = await scannerApi.listNetworks();
      setNetworks(result.items);
    } catch (err) {
      setNetworks([]);
      setNetworkError(err instanceof Error ? err.message : 'Configured networks could not be loaded.');
    } finally {
      setNetworkLoading(false);
    }
  }, []);

  useEffect(() => { void loadNetworks(); }, [loadNetworks]);
  useEffect(() => () => { requestSequence.current += 1; }, []);

  const selectedReport = useMemo(
    () => reports.find((report) => report.id === selectedReportId),
    [reports, selectedReportId],
  );

  const generate = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError(undefined);
    setReports([]);
    setSelectedReportId('');
    try {
      const created = await generateReportData(scannerApi, { type: reportType, networkId, dateRange, includeDetails });
      if (sequence !== requestSequence.current) return;
      setReports((current) => [created, ...current]);
      setSelectedReportId(created.id);
      showToast({ tone: 'success', title: 'Report Generated', message: `${created.name} is ready for CSV/JSON export.` });
    } catch (err) {
      if (sequence !== requestSequence.current) return;
      setReports([]);
      setError(err instanceof Error ? err.message : 'Report data could not be loaded.');
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  };

  const handleExportCsv = () => {
    if (!selectedReport) return;
    const slug = selectedReport.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadTextFile(`${slug}.csv`, exportReportCsv(selectedReport), 'text/csv;charset=utf-8');
    showToast({ tone: 'success', title: 'CSV Downloaded', message: `${slug}.csv saved.` });
  };

  const handleExportJson = () => {
    if (!selectedReport) return;
    const slug = selectedReport.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadTextFile(`${slug}.json`, JSON.stringify(selectedReport, null, 2), 'application/json;charset=utf-8');
    showToast({ tone: 'success', title: 'JSON Downloaded', message: `${slug}.json saved.` });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Report Management" subtitle="Compile persisted inventory, scan and availability records into traceable CSV and JSON exports"
        actions={<span className="text-[12.5px] text-noc-text-secondary">Supported exports: CSV &amp; JSON</span>} />

      <section className="noc-card p-5 sm:p-6 flex flex-col gap-5">
        <header className="pb-4 border-b border-noc-border-subtle">
          <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">Generate New Report</h2>
          <p className="text-[12.5px] text-noc-text-secondary mt-0.5">Choose report template, configured network scope, and time window</p>
        </header>
        {networkError && <ErrorState title="Network list unavailable" description={networkError}
          action={<button type="button" onClick={() => void loadNetworks()} className="h-9 px-3 rounded-[8px] border border-noc-border text-[12px] font-medium">Retry</button>} />}
        <form onSubmit={(event) => void generate(event)} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-3"><label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-medium text-noc-text">Report Type</span>
            <select value={reportType} onChange={(event) => setReportType(event.target.value as ReportType)} className="noc-input h-10 px-3 text-[13px]">
              {REPORT_TYPES.map((item) => <option key={item.type} value={item.type}>{item.label}</option>)}
            </select>
          </label></div>
          <div className="md:col-span-3"><label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-medium text-noc-text">Target Network</span>
            <select value={networkId} onChange={(event) => setNetworkId(event.target.value)} disabled={networkLoading || Boolean(networkError)} className="noc-input h-10 px-3 text-[13px]">
              <option value="">All Devices</option>
              {networks.map((network) => <option key={network.network_id} value={network.network_id}>{network.name} ({network.cidr})</option>)}
            </select>
          </label></div>
          <div className="md:col-span-2"><label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-medium text-noc-text">Date Range</span>
            <select value={dateRange} onChange={(event) => setDateRange(event.target.value as ReportRange)} className="noc-input h-10 px-3 text-[13px]">
              {RANGE_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label></div>
          <div className="md:col-span-2 flex flex-col gap-1.5"><span className="text-[12.5px] font-medium text-noc-text">Include Rows</span>
            <label className="h-10 px-3 rounded-[8px] border border-noc-border bg-noc-bg inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={includeDetails} onChange={(event) => setIncludeDetails(event.target.checked)} className="rounded-[4px] accent-noc-accent" />
              <span className="text-[13px] text-noc-text whitespace-nowrap">Summary + Rows</span>
            </label>
          </div>
          <div className="md:col-span-2 flex justify-end"><button type="submit" disabled={loading || networkLoading || Boolean(networkError)}
            className="w-full h-10 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-primary-foreground text-[13px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50">
            <FileSpreadsheet className="w-4 h-4" strokeWidth={1.9} /><span>{loading ? 'Generating…' : 'Generate'}</span>
          </button></div>
        </form>
      </section>

      {error && <ErrorState title="Report generation failed" description={error}
        action={<button type="button" onClick={() => void generate()} disabled={loading} className="h-9 px-3 rounded-[8px] border border-noc-border text-[12px] font-medium disabled:opacity-50">Retry</button>} />}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <DataTableContainer className="xl:col-span-7" title="Report History" subtitle={`${reports.length} report generated this session`}>
          {loading ? <LoadingState rows={3} label="Loading report data…" /> : reports.length === 0 ? <EmptyState
            icon={<FileText className="w-5 h-5" strokeWidth={1.85} />}
            title={error ? 'No Report Available' : 'No Report Generated'}
            description={error ? 'The API request failed. Retry to load current backend data.' : 'Use the report builder above to generate a report from current backend records.'} /> : (
            <table className="w-full text-left border-collapse"><thead><tr className="border-b border-noc-border bg-noc-surface/40">
              {['Report Name', 'Type', 'Network', 'Generated (UTC)', 'Status'].map((heading) => <th key={heading} scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">{heading}</th>)}
            </tr></thead><tbody className="divide-y divide-noc-border-subtle">
              {reports.map((report) => <tr key={report.id} aria-selected={selectedReport?.id === report.id} onClick={() => setSelectedReportId(report.id)} className={`cursor-pointer transition-colors ${selectedReport?.id === report.id ? 'bg-[color:var(--noc-accent-soft)]' : 'hover:bg-noc-surface/50'}`}>
                <td className="px-4 py-3 text-[13px] font-medium text-noc-text">{report.name}</td><td className="px-4 py-3 text-[12.5px] text-noc-text-secondary">{report.type}</td>
                <td className="px-4 py-3 font-mono text-[12px] text-noc-text">{report.network}</td><td className="px-4 py-3 font-mono text-[12px] text-noc-text-secondary">{report.generatedAt}</td>
                <td className="px-4 py-3"><span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[color:var(--noc-success-soft)] text-noc-success border border-noc-success/20 text-[11.5px] font-medium"><CheckCircle2 className="w-3 h-3" /><span>{report.status}</span></span></td>
              </tr>)}
            </tbody></table>
          )}
        </DataTableContainer>

        <section aria-label="Report preview" className="xl:col-span-5 noc-card p-5 sm:p-6 flex flex-col gap-5">
          {selectedReport ? <>
            <header className="flex items-start justify-between gap-3 pb-4 border-b border-noc-border-subtle"><div className="min-w-0">
              <h3 className="text-[16px] font-semibold text-noc-text truncate">{selectedReport.name} Report</h3>
              <span className="font-mono text-[12px] text-noc-text-secondary">{selectedReport.network} · {selectedReport.generatedAt}</span>
            </div><div className="flex items-center gap-1.5 shrink-0">
              <button type="button" onClick={handleExportCsv} className="h-8 px-2.5 rounded-[8px] border border-noc-border bg-noc-surface text-[12px] font-medium text-noc-text inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /><span>CSV</span></button>
              <button type="button" onClick={handleExportJson} className="h-8 px-2.5 rounded-[8px] bg-noc-accent text-primary-foreground text-[12px] font-medium inline-flex items-center gap-1"><Code2 className="w-3.5 h-3.5" /><span>JSON</span></button>
            </div></header>
            <div className="text-[11.5px] text-noc-text-secondary">Window: {new Date(selectedReport.startTime).toLocaleString()} – {new Date(selectedReport.endTime).toLocaleString()} · {selectedReport.dateRange}</div>
            <div className="grid grid-cols-3 gap-3">
              {[['Hosts / Scans', selectedReport.hostsSummary], [selectedReport.type === 'Inventory' ? 'Average Latest RTT' : 'Avg RTT', selectedReport.avgRtt], ['Availability', selectedReport.availability]].map(([label, value]) => <div key={label} className="noc-surface p-3 flex flex-col gap-0.5"><span className="text-[11px] text-noc-text-muted">{label}</span><span className="font-mono text-[14px] font-semibold text-noc-text">{value}</span></div>)}
            </div>
            {selectedReport.type === 'Availability' && <div className="text-[12px] text-noc-text-secondary">Coverage {selectedReport.coverage} · {selectedReport.successfulCount} responses · {selectedReport.noResponseCount} no response · {selectedReport.errorCount} probe errors</div>}
            <div className="divide-y divide-noc-border-subtle rounded-[10px] border border-noc-border overflow-hidden">
              <div className="px-3.5 py-2.5 bg-noc-surface/60 flex items-center justify-between text-[11.5px] font-semibold uppercase text-noc-text-muted"><span>Target · Device / Scan</span><span>Result</span></div>
              {selectedReport.rows.length ? selectedReport.rows.map((row, index) => <div key={`${row.target}-${row.timestamp}-${index}`} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]">
                <span className="min-w-0"><span className="font-mono text-noc-text">{row.target}</span><span className="text-noc-text-muted"> · {row.label}</span></span>
                <span className={`font-mono whitespace-nowrap ${row.tone === 'warning' ? 'text-noc-warning' : 'text-noc-text'}`}>{row.result}{row.latency ? ` · ${row.latency}` : ''}</span>
              </div>) : <div className="px-4 py-6 text-center text-[12.5px] text-noc-text-muted">{selectedReport.recordCount === 0 ? 'No records matched this network and date range.' : 'Summary-only report (no detail rows included).'}</div>}
            </div>
            <div className="text-[11px] text-noc-text-muted">Generated at {selectedReport.generatedAt} · Scan history retained: {selectedReport.retainedScanTotal}/100</div>
          </> : <EmptyState icon={<RefreshCw className="w-5 h-5" />} title="No Report Selected" description="Generate a report from backend records to preview and export it." />}
        </section>
      </div>
    </div>
  );
}
