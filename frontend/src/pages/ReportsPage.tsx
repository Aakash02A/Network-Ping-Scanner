import { useMemo, useState } from 'react';
import { CheckCircle2, Code2, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { SampleDataBadge } from '../components/StatusBadge';
import { DataTableContainer, EmptyState, PageHeader } from '../components/ui';
import { useNoc } from '../context/NocContext';
import type { ReportRecord } from '../types/noc';
import { downloadTextFile, toCsv } from '../utils/export';

const REPORT_TYPES = [
  { label: 'Network Discovery Report', short: 'Discovery' },
  { label: 'Device Inventory Report', short: 'Inventory' },
  { label: 'Scan History Report', short: 'Scan History' },
  { label: 'Availability Report', short: 'Availability' },
] as const;

export function ReportsPage() {
  const { reports, addReport, networks, devices, showToast } = useNoc();

  const [reportType, setReportType] = useState<string>(REPORT_TYPES[0].label);
  const [targetNetwork, setTargetNetwork] = useState<string>('All Saved Networks');
  const [dateRange, setDateRange] = useState<string>('Last 7 Days');
  const [includeDetails, setIncludeDetails] = useState<boolean>(true);
  const [selectedReportId, setSelectedReportId] = useState<string>(reports[0]?.id ?? '');

  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedReportId) ?? reports[0],
    [reports, selectedReportId]
  );

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const typeMeta = REPORT_TYPES.find((t) => t.label === reportType) ?? REPORT_TYPES[0];
    const matchedNet = networks.find((n) => `${n.name} (${n.cidr})` === targetNetwork);
    const networkDisplay = matchedNet ? matchedNet.cidr : 'All Subnets';
    const reportNamePrefix = matchedNet ? matchedNet.name : 'All Networks';
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');

    const scopedDevices = matchedNet
      ? devices.filter((d) => d.subnet === matchedNet.cidr)
      : devices;
    const sampleSource = scopedDevices.length > 0 ? scopedDevices : devices.slice(0, 3);

    const respondingDevices = sampleSource.filter((d) => d.latencyMs !== null);
    const avgMs =
      respondingDevices.length > 0
        ? (
            respondingDevices.reduce((sum, d) => sum + (d.latencyMs ?? 0), 0) /
            respondingDevices.length
          ).toFixed(1)
        : '0.0';

    const availPct =
      sampleSource.length > 0
        ? `${((respondingDevices.length / sampleSource.length) * 100).toFixed(1)}%`
        : '100.0%';

    const created: ReportRecord = {
      id: `rep-${Date.now()}`,
      name: `${reportNamePrefix} ${typeMeta.short}`,
      type: typeMeta.short,
      network: networkDisplay,
      generatedAt: `Today ${hh}:${mm}`,
      status: 'Ready',
      hostsSummary: matchedNet
        ? `${matchedNet.discovered} / ${matchedNet.capacity}`
        : `${devices.filter((d) => d.status !== 'no-response').length} / ${devices.length}`,
      avgRtt: `${avgMs} ms`,
      availability: availPct,
      rows: includeDetails
        ? sampleSource.slice(0, 5).map((d) => ({
            ip: d.ip,
            hostname: d.hostname,
            avgLatency: d.latencyMs !== null ? `${d.latencyMs.toFixed(1)} ms` : 'Timeout',
            tone: d.status === 'degraded' || d.status === 'no-response' ? 'warning' : 'normal',
          }))
        : [],
    };

    addReport(created);
    setSelectedReportId(created.id);
    showToast({
      tone: 'success',
      title: 'Report Generated',
      message: `${created.name} is ready for CSV/JSON export.`,
    });
  };

  const handleExportCsv = () => {
    if (!selectedReport) return;
    const csv = toCsv(
      ['Report Name', 'Type', 'Network', 'Generated', 'IP Address', 'Hostname', 'Avg Latency'],
      selectedReport.rows.map((r) => [
        selectedReport.name,
        selectedReport.type,
        selectedReport.network,
        selectedReport.generatedAt,
        r.ip,
        r.hostname,
        r.avgLatency,
      ])
    );
    const slug = selectedReport.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadTextFile(`${slug}.csv`, csv, 'text/csv;charset=utf-8');
    showToast({
      tone: 'success',
      title: 'CSV Downloaded',
      message: `${slug}.csv saved.`,
    });
  };

  const handleExportJson = () => {
    if (!selectedReport) return;
    const slug = selectedReport.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadTextFile(
      `${slug}.json`,
      JSON.stringify(selectedReport, null, 2),
      'application/json;charset=utf-8'
    );
    showToast({
      tone: 'success',
      title: 'JSON Downloaded',
      message: `${slug}.json saved.`,
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Report Management"
        subtitle="Compile SQLite scan or availability records into structured CSV and JSON exports"
        badge={<SampleDataBadge />}
        actions={
          <span className="text-[12.5px] text-noc-text-secondary">
            Supported exports: CSV &amp; JSON
          </span>
        }
      />

      {/* Report Builder Form */}
      <section className="noc-card p-5 sm:p-6 flex flex-col gap-5">
        <header className="pb-4 border-b border-noc-border-subtle">
          <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">
            Generate New Report
          </h2>
          <p className="text-[12.5px] text-noc-text-secondary mt-0.5">
            Choose report template, target subnet scope, and retention window
          </p>
        </header>

        <form onSubmit={handleGenerate} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">Report Type</span>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="noc-input h-10 px-3 text-[13px]"
              >
                {REPORT_TYPES.map((t) => (
                  <option key={t.label} value={t.label}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="md:col-span-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">Target Network</span>
              <select
                value={targetNetwork}
                onChange={(e) => setTargetNetwork(e.target.value)}
                className="noc-input h-10 px-3 text-[13px]"
              >
                {networks.map((n) => (
                  <option key={n.id} value={`${n.name} (${n.cidr})`}>
                    {n.name} ({n.cidr})
                  </option>
                ))}
                <option value="All Saved Networks">All Saved Networks</option>
              </select>
            </label>
          </div>

          <div className="md:col-span-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">Date Range</span>
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="noc-input h-10 px-3 text-[13px]"
              >
                <option value="Last 24 Hours">Last 24 Hours</option>
                <option value="Last 7 Days">Last 7 Days</option>
                <option value="Last 30 Days">Last 30 Days</option>
              </select>
            </label>
          </div>

          <div className="md:col-span-2 flex flex-col gap-1.5">
            <span className="text-[12.5px] font-medium text-noc-text">Include Rows</span>
            <label className="h-10 px-3 rounded-[8px] border border-noc-border bg-noc-bg inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDetails}
                onChange={(e) => setIncludeDetails(e.target.checked)}
                className="rounded-[4px] accent-noc-accent"
              />
              <span className="text-[13px] text-noc-text whitespace-nowrap">Summary + Rows</span>
            </label>
          </div>

          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              className="w-full h-10 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" strokeWidth={1.9} />
              <span>Generate</span>
            </button>
          </div>
        </form>
      </section>

      {/* Master-Detail */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <DataTableContainer
          className="xl:col-span-7"
          title="Report History"
          subtitle={`${reports.length} generated reports`}
        >
          {reports.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-5 h-5" strokeWidth={1.85} />}
              title="No Reports Generated"
              description="Use the report builder above to compile your first CSV or JSON export."
            />
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-noc-border bg-noc-surface/40">
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Report Name
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Type
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Network
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Generated
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-noc-border-subtle">
                {reports.map((report) => {
                  const isSelected = selectedReport?.id === report.id;
                  return (
                    <tr
                      key={report.id}
                      aria-selected={isSelected}
                      onClick={() => setSelectedReportId(report.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[color:var(--noc-accent-soft)]' : 'hover:bg-noc-surface/50'
                      }`}
                    >
                      <td className="px-4 py-3 text-[13px] font-medium text-noc-text">
                        {report.name}
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-noc-text-secondary whitespace-nowrap">
                        {report.type}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text whitespace-nowrap">
                        {report.network}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text-secondary whitespace-nowrap">
                        {report.generatedAt}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[color:var(--noc-success-soft)] text-noc-success border border-noc-success/20 text-[11.5px] font-medium whitespace-nowrap">
                          <CheckCircle2 className="w-3 h-3" strokeWidth={2} />
                          <span>{report.status}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </DataTableContainer>

        {/* Report Preview Panel (5 cols) */}
        <section
          aria-label="Report preview"
          className="xl:col-span-5 noc-card p-5 sm:p-6 flex flex-col gap-5"
        >
          {selectedReport ? (
            <>
              <header className="flex items-start justify-between gap-3 pb-4 border-b border-noc-border-subtle">
                <div className="min-w-0">
                  <h3 className="text-[16px] font-semibold text-noc-text truncate">
                    {selectedReport.name} Report
                  </h3>
                  <span className="font-mono text-[12px] tabular-nums text-noc-text-secondary">
                    {selectedReport.network} · {selectedReport.generatedAt}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="h-8 px-2.5 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-[12px] font-medium text-noc-text inline-flex items-center gap-1 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={1.9} />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="h-8 px-2.5 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[12px] font-medium inline-flex items-center gap-1 transition-colors"
                  >
                    <Code2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                    <span>JSON</span>
                  </button>
                </div>
              </header>

              <div className="grid grid-cols-3 gap-3">
                <div className="noc-surface p-3 flex flex-col gap-0.5">
                  <span className="text-[11px] text-noc-text-muted">Hosts</span>
                  <span className="font-mono text-[15px] font-semibold tabular-nums text-noc-text">
                    {selectedReport.hostsSummary}
                  </span>
                </div>
                <div className="noc-surface p-3 flex flex-col gap-0.5">
                  <span className="text-[11px] text-noc-text-muted">Avg RTT</span>
                  <span className="font-mono text-[15px] font-semibold tabular-nums text-noc-text">
                    {selectedReport.avgRtt}
                  </span>
                </div>
                <div className="noc-surface p-3 flex flex-col gap-0.5">
                  <span className="text-[11px] text-noc-text-muted">Availability</span>
                  <span className="font-mono text-[15px] font-semibold tabular-nums text-noc-success">
                    {selectedReport.availability}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-noc-border-subtle rounded-[10px] border border-noc-border overflow-hidden">
                <div className="px-3.5 py-2.5 bg-noc-surface/60 flex items-center justify-between text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                  <span>IP · Hostname</span>
                  <span>Avg Latency</span>
                </div>
                {selectedReport.rows.length > 0 ? (
                  selectedReport.rows.map((row) => (
                    <div
                      key={`${row.ip}-${row.hostname}`}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="font-mono tabular-nums text-noc-text truncate">
                        {row.ip} · {row.hostname}
                      </span>
                      <span
                        className={`font-mono tabular-nums whitespace-nowrap ${
                          row.tone === 'warning' ? 'text-noc-warning' : 'text-noc-text'
                        }`}
                      >
                        {row.avgLatency}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="px-4 py-6 text-center text-[12.5px] text-noc-text-muted">
                    Summary-only report (no host rows included)
                  </div>
                )}
              </div>
            </>
          ) : (
            <EmptyState
              icon={<FileText className="w-5 h-5" strokeWidth={1.85} />}
              title="No Report Selected"
              description="Select or generate a report from the history list to preview its contents."
            />
          )}
        </section>
      </div>
    </div>
  );
}
