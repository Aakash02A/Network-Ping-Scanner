import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  Info,
} from 'lucide-react';
import { AlertSeverityBadge, SampleDataBadge } from '../components/StatusBadge';
import {
  DataTableContainer,
  EmptyState,
  MetricCard,
  PageHeader,
  SearchInput,
} from '../components/ui';
import { useNoc } from '../context/NocContext';

type AlertFilterTab = 'All' | 'Critical' | 'Warning' | 'Info' | 'Acknowledged' | 'Resolved';

export function AlertsPage() {
  const { alerts, acknowledgeAlert, resolveAlert, showToast } = useNoc();
  const [activeTab, setActiveTab] = useState<AlertFilterTab>('All');
  const [search, setSearch] = useState('');
  const [filterDate, setFilterDate] = useState('2026-12-16');
  const [selectedId, setSelectedId] = useState<string>(alerts[0]?.id ?? '');

  const filteredAlerts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts.filter((a) => {
      const matchesTab =
        activeTab === 'All' ||
        (activeTab === 'Critical' && a.severity === 'Critical') ||
        (activeTab === 'Warning' && a.severity === 'Warning') ||
        (activeTab === 'Info' && a.severity === 'Info') ||
        (activeTab === 'Acknowledged' && a.status === 'Acknowledged') ||
        (activeTab === 'Resolved' && a.status === 'Resolved');
      const matchesQuery =
        !q ||
        a.description.toLowerCase().includes(q) ||
        a.device.toLowerCase().includes(q) ||
        a.ip.toLowerCase().includes(q);
      return matchesTab && matchesQuery;
    });
  }, [alerts, activeTab, search]);

  const selectedAlert =
    alerts.find((a) => a.id === selectedId) ?? filteredAlerts[0] ?? alerts[0];

  const openCount = alerts.filter((a) => a.status === 'Open').length;
  const criticalCount = alerts.filter((a) => a.severity === 'Critical').length;
  const warningCount = alerts.filter((a) => a.severity === 'Warning').length;
  const infoCount = alerts.filter((a) => a.severity === 'Info').length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Alerts & Threshold Events"
        subtitle="Triage host unreachability alerts, elevated latency warnings, and recovery notifications"
        badge={<SampleDataBadge />}
      />

      {/* 4 Summary Cards */}
      <section aria-label="Alert summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Alerts"
          value={alerts.length}
          supporting={`${openCount} open incidents`}
          icon={<Bell className="w-4 h-4" strokeWidth={1.9} />}
          tone="accent"
        />
        <MetricCard
          label="Critical"
          value={criticalCount}
          supporting="Host unreachable"
          icon={<AlertCircle className="w-4 h-4" strokeWidth={1.9} />}
          tone="critical"
        />
        <MetricCard
          label="Warning"
          value={warningCount}
          supporting="High RTT latency"
          icon={<AlertTriangle className="w-4 h-4" strokeWidth={1.9} />}
          tone="warning"
        />
        <MetricCard
          label="Informational"
          value={infoCount}
          supporting="Recovery & notices"
          icon={<Info className="w-4 h-4" strokeWidth={1.9} />}
          tone="info"
        />
      </section>

      {/* Master-Detail */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <DataTableContainer
          className="xl:col-span-8"
          title="Incident Queue"
          subtitle={`${filteredAlerts.length} matching alerts`}
          toolbar={
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-[8px] bg-noc-bg border border-noc-border self-start">
                {(
                  [
                    { id: 'All', label: 'All Alerts' },
                    { id: 'Critical', label: 'Critical' },
                    { id: 'Warning', label: 'Warning' },
                    { id: 'Info', label: 'Info' },
                    { id: 'Acknowledged', label: 'Acknowledged' },
                    { id: 'Resolved', label: 'Resolved' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition-colors whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-noc-accent text-white'
                        : 'text-noc-text-secondary hover:text-noc-text'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Search alert description, device, or IP…"
                  className="flex-1 min-w-[200px]"
                />
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  aria-label="Filter alerts by date"
                  className="noc-input h-9 px-3 font-mono text-[12.5px]"
                />
              </div>
            </div>
          }
        >
          {filteredAlerts.length === 0 ? (
            <EmptyState
              icon={<Bell className="w-5 h-5" strokeWidth={1.85} />}
              title="No Matching Alerts"
              description="Adjust your severity tab or search query to inspect alert records."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('All');
                    setSearch('');
                  }}
                  className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[12.5px] font-medium transition-colors"
                >
                  Show All Alerts
                </button>
              }
            />
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-noc-border bg-noc-surface/40">
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Severity
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Description
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    IP Address
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                    Timestamp
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-noc-border-subtle">
                {filteredAlerts.map((a) => {
                  const selected = selectedAlert?.id === a.id;
                  return (
                    <tr
                      key={a.id}
                      onClick={() => setSelectedId(a.id)}
                      aria-selected={selected}
                      className={`cursor-pointer transition-colors ${
                        selected ? 'bg-[color:var(--noc-accent-soft)]' : 'hover:bg-noc-surface/50'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <AlertSeverityBadge severity={a.severity} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col">
                          <span className="text-[13px] font-medium text-noc-text">{a.description}</span>
                          <span className="text-[11.5px] text-noc-text-muted">{a.device}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[12.5px] tabular-nums text-noc-text">
                        {a.ip}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text-secondary text-right">
                        {a.timestamp}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-[12px] font-medium ${
                            a.status === 'Open'
                              ? 'text-noc-critical'
                              : a.status === 'Acknowledged'
                                ? 'text-noc-warning'
                                : 'text-noc-success'
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {a.status === 'Resolved' ? (
                          <span className="text-[12px] text-noc-text-muted">—</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {a.status === 'Open' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  acknowledgeAlert(a.id);
                                  showToast({
                                    tone: 'info',
                                    title: `Alert Acknowledged`,
                                    message: `${a.device} (${a.ip})`,
                                  });
                                }}
                                className="h-7 px-2.5 rounded-[6px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-[11.5px] font-medium text-noc-text transition-colors"
                              >
                                Ack
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                resolveAlert(a.id);
                                showToast({
                                  tone: 'success',
                                  title: `Alert Resolved`,
                                  message: `${a.device} (${a.ip}) marked resolved.`,
                                });
                              }}
                              className="h-7 px-2.5 rounded-[6px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[11.5px] font-medium transition-colors"
                            >
                              Resolve
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </DataTableContainer>

        {/* Alert Inspector Panel (4 cols) */}
        {selectedAlert && (
          <aside
            aria-label="Selected alert details"
            className="xl:col-span-4 noc-card p-5 sm:p-6 flex flex-col gap-5"
          >
            <header className="flex items-start justify-between gap-3 pb-4 border-b border-noc-border-subtle">
              <div className="flex flex-col gap-2 min-w-0">
                <AlertSeverityBadge severity={selectedAlert.severity} />
                <h3 className="text-[16px] font-semibold leading-[1.3] text-noc-text">
                  {selectedAlert.description}
                </h3>
              </div>
              <span className="font-mono text-[11.5px] text-noc-text-muted shrink-0">
                {selectedAlert.code}
              </span>
            </header>

            <dl className="grid grid-cols-2 gap-3">
              <div className="noc-surface px-3 py-2">
                <dt className="text-[11px] text-noc-text-muted">Target Device</dt>
                <dd className="text-[12.5px] font-medium text-noc-text mt-0.5 truncate">
                  {selectedAlert.device}
                </dd>
              </div>
              <div className="noc-surface px-3 py-2">
                <dt className="text-[11px] text-noc-text-muted">IP Address</dt>
                <dd className="font-mono text-[12.5px] tabular-nums text-noc-text mt-0.5">
                  {selectedAlert.ip}
                </dd>
              </div>
              <div className="noc-surface px-3 py-2">
                <dt className="text-[11px] text-noc-text-muted">Triggered At</dt>
                <dd className="font-mono text-[12px] tabular-nums text-noc-text mt-0.5">
                  {selectedAlert.timestamp}
                </dd>
              </div>
              <div className="noc-surface px-3 py-2">
                <dt className="text-[11px] text-noc-text-muted">Trigger Rule</dt>
                <dd className="text-[12px] text-noc-text mt-0.5">
                  {selectedAlert.triggerRule}
                </dd>
              </div>
            </dl>

            <div className="noc-surface p-3.5">
              <p className="text-[12.5px] leading-[1.5] text-noc-text-secondary">
                {selectedAlert.note}
              </p>
            </div>

            <div className="flex items-center gap-2.5 pt-2 border-t border-noc-border-subtle">
              <button
                type="button"
                disabled={selectedAlert.status !== 'Open'}
                onClick={() => {
                  acknowledgeAlert(selectedAlert.id);
                  showToast({
                    tone: 'info',
                    title: 'Alert Acknowledged',
                    message: selectedAlert.description,
                  });
                }}
                className="flex-1 h-9 px-3 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-noc-text text-[13px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Acknowledge</span>
              </button>
              <button
                type="button"
                disabled={selectedAlert.status === 'Resolved'}
                onClick={() => {
                  resolveAlert(selectedAlert.id);
                  showToast({
                    tone: 'success',
                    title: 'Alert Resolved',
                    message: selectedAlert.description,
                  });
                }}
                className="flex-1 h-9 px-3 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Resolve</span>
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
