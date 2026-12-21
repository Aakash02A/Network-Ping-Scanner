import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, Bell, Check, CheckCheck, Info, RefreshCw } from 'lucide-react';
import { AlertSeverityBadge } from '../components/StatusBadge';
import { DataTableContainer, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, SearchInput } from '../components/ui';
import { scannerApi, type AlertEvent, type AlertSummary, type AlertType } from '../api/client';
import { useNoc } from '../context/NocContext';
import { buildAlertQuery, createAlertListController, mergeAlertPage, selectAlert, type AlertFilterTab } from './alertData.mjs';

function displayTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function AlertsPage() {
  const { showToast } = useNoc();
  const [activeTab, setActiveTab] = useState<AlertFilterTab>('All');
  const [search, setSearch] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [alertType, setAlertType] = useState<AlertType | ''>('');
  const [alerts, setAlerts] = useState<AlertEvent[]>([]);
  const [summary, setSummary] = useState<AlertSummary | null>(null);
  const [total, setTotal] = useState(0);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [actionId, setActionId] = useState<string>();
  const [refreshVersion, setRefreshVersion] = useState(0);
  const controller = useMemo(() => createAlertListController(scannerApi), []);
  const query = useMemo(() => buildAlertQuery(activeTab, search, filterDate, alertType || undefined), [activeTab, search, filterDate, alertType]);

  useEffect(() => {
    setLoading(true);
    setLoadingMore(false);
    setError(undefined);
    setActionError(undefined);
    setAlerts([]);
    setSummary(null);
    setTotal(0);
    setSelectedId('');
    const timer = window.setTimeout(() => {
      void controller.list(query).then((outcome) => {
        if (outcome.kind === 'stale') return;
        if (outcome.kind === 'error') {
          setAlerts([]);
          setSummary(null);
          setTotal(0);
          setSelectedId('');
          setError(outcome.message);
          setLoading(false);
          return;
        }
        const response = outcome.response;
        setAlerts(response.items);
        setSummary(response.counts);
        setTotal(response.total);
        setSelectedId(response.items[0]?.alert_id ?? '');
        setLoading(false);
      });
    }, search.trim() ? 180 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.cancel();
    };
  }, [controller, query, refreshVersion, search]);

  const filteredAlerts = alerts;
  const selectedAlert = selectAlert(filteredAlerts, selectedId);

  async function loadMore() {
    setLoadingMore(true);
    setError(undefined);
    const outcome = await controller.list({ ...query, offset: alerts.length });
    if (outcome.kind === 'stale') return;
    if (outcome.kind === 'success') {
      const response = outcome.response;
      setAlerts((current) => mergeAlertPage(current, response.items));
      setSummary(response.counts);
      setTotal(response.total);
    } else {
      setAlerts([]);
      setSummary(null);
      setTotal(0);
      setSelectedId('');
      setError(outcome.message);
    }
    setLoadingMore(false);
  }

  async function changeAlertStatus(alert: AlertEvent, action: 'acknowledge' | 'resolve') {
    setActionId(alert.alert_id);
    setActionError(undefined);
    try {
      if (action === 'acknowledge') await scannerApi.acknowledgeAlert(alert.alert_id);
      else await scannerApi.resolveAlert(alert.alert_id);
      showToast({
        tone: action === 'acknowledge' ? 'info' : 'success',
        title: action === 'acknowledge' ? 'Alert Acknowledged' : 'Alert Resolved',
        message: `${alert.device_name} (${alert.ip_address})`,
      });
      setRefreshVersion((value) => value + 1);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'The alert could not be updated.');
    } finally {
      setActionId(undefined);
    }
  }

  const noMatches = total === 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Alerts & Threshold Events"
        subtitle="Persisted monitoring incidents from repeated missed ICMP replies and recorded recoveries"
        actions={<button type="button" onClick={() => setRefreshVersion((value) => value + 1)} aria-label="Refresh alert data" className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-surface text-noc-text text-[13px] font-medium inline-flex items-center gap-2 hover:bg-noc-surface-hover"><RefreshCw className="w-4 h-4" /><span>Refresh</span></button>}
      />

      {error && <ErrorState title="Alert data unavailable" description={error} action={<button type="button" onClick={() => setRefreshVersion((value) => value + 1)} className="h-9 px-4 rounded-[8px] bg-noc-critical text-white text-[12.5px] font-medium">Retry</button>} />}
      {loading && <section className="noc-card"><LoadingState label="Loading persisted alerts…" /></section>}

      {!loading && !error && summary && <>
        {actionError && <ErrorState title="Alert action failed" description={actionError} action={<button type="button" onClick={() => { setActionError(undefined); setRefreshVersion((value) => value + 1); }} className="h-9 px-4 rounded-[8px] bg-noc-critical text-white text-[12.5px] font-medium">Refresh alerts</button>} />}

        <section aria-label="Alert summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard label="Total Events" value={summary.total} supporting={`${summary.active} active · ${summary.acknowledged} acknowledged`} icon={<Bell className="w-4 h-4" strokeWidth={1.9} />} tone="accent" />
          <MetricCard label="Critical" value={summary.critical} supporting="Repeated no-response events" icon={<AlertCircle className="w-4 h-4" strokeWidth={1.9} />} tone="critical" />
          <MetricCard label="Warning" value={summary.warning} supporting="Retained historical warnings" icon={<AlertTriangle className="w-4 h-4" strokeWidth={1.9} />} tone="warning" />
          <MetricCard label="Informational" value={summary.info} supporting="Recorded recovery events" icon={<Info className="w-4 h-4" strokeWidth={1.9} />} tone="info" />
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <DataTableContainer
            className="xl:col-span-8"
            title="Incident Queue"
            subtitle={`${total} matching events · ${alerts.length} loaded`}
            toolbar={<div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-[8px] bg-noc-bg border border-noc-border self-start">
                {([
                  { id: 'All', label: 'All Events' }, { id: 'Active', label: 'Active' }, { id: 'Critical', label: 'Critical' }, { id: 'Warning', label: 'Warning' },
                  { id: 'Info', label: 'Info' }, { id: 'Acknowledged', label: 'Acknowledged' }, { id: 'Resolved', label: 'Resolved' },
                ] as const).map((tab) => <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition-colors whitespace-nowrap ${activeTab === tab.id ? 'bg-noc-accent text-primary-foreground' : 'text-noc-text-secondary hover:text-noc-text'}`}>{tab.label}</button>)}
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <SearchInput value={search} onChange={setSearch} placeholder="Search alert description, device, or IP…" className="flex-1 min-w-[200px]" />
                <select value={alertType} onChange={(event) => setAlertType(event.target.value as AlertType | '')} aria-label="Filter alerts by type" className="noc-input h-9 px-3 text-[12.5px]">
                  <option value="">All Types</option>
                  <option value="host_unreachable">Device unreachable</option>
                  <option value="high_latency">High latency (historical)</option>
                  <option value="host_recovered">Device recovered</option>
                  <option value="latency_recovered">Latency recovered (historical)</option>
                </select>
                <input type="date" value={filterDate} onChange={(event) => setFilterDate(event.target.value)} aria-label="Filter alerts by local calendar date" className="noc-input h-9 px-3 font-mono text-[12.5px]" />
                {filterDate && <button type="button" onClick={() => setFilterDate('')} className="h-9 px-3 rounded-[8px] border border-noc-border bg-noc-surface text-[12px] text-noc-text-secondary hover:text-noc-text">Clear date</button>}
              </div>
            </div>}
          >
            {noMatches ? <EmptyState icon={<Bell className="w-5 h-5" strokeWidth={1.85} />} title="No Matching Alert Events" description="No persisted alert events match the selected type, severity, status, search, and date filters." action={<button type="button" onClick={() => { setActiveTab('All'); setSearch(''); setFilterDate(''); setAlertType(''); }} className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-primary-foreground text-[12.5px] font-medium">Clear filters</button>} /> : <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead><tr className="border-b border-noc-border bg-noc-surface/40"><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">Severity</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">Description</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">IP Address</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">Timestamp</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">Status</th><th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">Actions</th></tr></thead>
                  <tbody className="divide-y divide-noc-border-subtle">{filteredAlerts.map((alert) => {
                    const selected = selectedAlert?.alert_id === alert.alert_id;
                    return <tr key={alert.alert_id} onClick={() => setSelectedId(alert.alert_id)} aria-selected={selected} className={`cursor-pointer transition-colors ${selected ? 'bg-[color:var(--noc-accent-soft)]' : 'hover:bg-noc-surface/50'}`}>
                      <td className="px-4 py-3"><AlertSeverityBadge severity={alert.severity} /></td>
                      <td className="px-4 py-3"><div className="flex flex-col"><span className="text-[13px] font-medium text-noc-text">{alert.description}</span><span className="text-[11.5px] text-noc-text-muted">{alert.device_name} · {alert.session_name}</span></div></td>
                      <td className="px-4 py-3 font-mono text-[12.5px] tabular-nums text-noc-text">{alert.ip_address}</td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text-secondary text-right">{displayTime(alert.triggered_at)}</td>
                      <td className="px-4 py-3"><span className={`text-[12px] font-medium ${alert.status === 'Active' ? 'text-noc-critical' : alert.status === 'Acknowledged' ? 'text-noc-warning' : 'text-noc-success'}`}>{alert.status}</span></td>
                      <td className="px-4 py-3 text-right">{alert.status === 'Resolved' ? <span className="text-[12px] text-noc-text-muted">—</span> : <div className="inline-flex items-center gap-1.5">
                        {alert.status === 'Active' && <button type="button" disabled={actionId === alert.alert_id} onClick={(event) => { event.stopPropagation(); void changeAlertStatus(alert, 'acknowledge'); }} className="h-7 px-2.5 rounded-[6px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-[11.5px] font-medium text-noc-text disabled:opacity-50">Ack</button>}
                        <button type="button" disabled={actionId === alert.alert_id} onClick={(event) => { event.stopPropagation(); void changeAlertStatus(alert, 'resolve'); }} className="h-7 px-2.5 rounded-[6px] bg-noc-accent hover:bg-noc-accent-hover text-primary-foreground text-[11.5px] font-medium disabled:opacity-50">Resolve</button>
                      </div>}</td>
                    </tr>;
                  })}</tbody>
                </table>
              </div>
              {alerts.length < total && <div className="p-4 text-center border-t border-noc-border-subtle"><button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="h-9 px-4 rounded-[8px] border border-noc-border bg-noc-surface text-[12.5px] font-medium text-noc-text disabled:opacity-50">{loadingMore ? 'Loading…' : 'Load older alert events'}</button></div>}
            </>}
          </DataTableContainer>

          {selectedAlert && <aside aria-label="Selected alert details" className="xl:col-span-4 noc-card p-5 sm:p-6 flex flex-col gap-5">
            <header className="flex items-start justify-between gap-3 pb-4 border-b border-noc-border-subtle"><div className="flex flex-col gap-2 min-w-0"><AlertSeverityBadge severity={selectedAlert.severity} /><h3 className="text-[16px] font-semibold leading-[1.3] text-noc-text">{selectedAlert.description}</h3></div><span className="font-mono text-[11.5px] text-noc-text-muted shrink-0">{selectedAlert.rule_code}</span></header>
            <dl className="grid grid-cols-2 gap-3">
              <div className="noc-surface px-3 py-2"><dt className="text-[11px] text-noc-text-muted">Target Device</dt><dd className="text-[12.5px] font-medium text-noc-text mt-0.5 truncate">{selectedAlert.device_name}</dd></div>
              <div className="noc-surface px-3 py-2"><dt className="text-[11px] text-noc-text-muted">IP Address</dt><dd className="font-mono text-[12.5px] tabular-nums text-noc-text mt-0.5">{selectedAlert.ip_address}</dd></div>
              <div className="noc-surface px-3 py-2"><dt className="text-[11px] text-noc-text-muted">Triggered At</dt><dd className="font-mono text-[12px] tabular-nums text-noc-text mt-0.5">{displayTime(selectedAlert.triggered_at)}</dd></div>
              <div className="noc-surface px-3 py-2"><dt className="text-[11px] text-noc-text-muted">Monitoring Session</dt><dd className="text-[12px] text-noc-text mt-0.5 truncate">{selectedAlert.session_name}</dd></div>
              <div className="noc-surface px-3 py-2 col-span-2"><dt className="text-[11px] text-noc-text-muted">Trigger Rule</dt><dd className="text-[12px] text-noc-text mt-0.5">{selectedAlert.trigger_rule}</dd></div>
              <div className="noc-surface px-3 py-2 col-span-2"><dt className="text-[11px] text-noc-text-muted">Status</dt><dd className="text-[12px] text-noc-text mt-0.5">{selectedAlert.status}{selectedAlert.resolution_reason ? ` · ${selectedAlert.resolution_reason}` : ''}</dd></div>
              {selectedAlert.acknowledged_at && <div className="noc-surface px-3 py-2 col-span-2"><dt className="text-[11px] text-noc-text-muted">Acknowledged At</dt><dd className="font-mono text-[12px] tabular-nums text-noc-text mt-0.5">{displayTime(selectedAlert.acknowledged_at)}</dd></div>}
              {selectedAlert.resolved_at && <div className="noc-surface px-3 py-2 col-span-2"><dt className="text-[11px] text-noc-text-muted">Resolved At</dt><dd className="font-mono text-[12px] tabular-nums text-noc-text mt-0.5">{displayTime(selectedAlert.resolved_at)}</dd></div>}
            </dl>
            <div className="noc-surface p-3.5"><p className="text-[12.5px] leading-[1.5] text-noc-text-secondary">{selectedAlert.description} This event is based on persisted observations for this monitoring session and target; it is not a physical-link diagnosis.</p></div>
            {selectedAlert.status !== 'Resolved' && <div className="flex items-center gap-2.5 pt-2 border-t border-noc-border-subtle">
              <button type="button" disabled={selectedAlert.status !== 'Active' || actionId === selectedAlert.alert_id} onClick={() => void changeAlertStatus(selectedAlert, 'acknowledge')} className="flex-1 h-9 px-3 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-noc-text text-[13px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40"><Check className="w-3.5 h-3.5" strokeWidth={2} /><span>Acknowledge</span></button>
              <button type="button" disabled={actionId === selectedAlert.alert_id} onClick={() => void changeAlertStatus(selectedAlert, 'resolve')} className="flex-1 h-9 px-3 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-primary-foreground text-[13px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40"><CheckCheck className="w-3.5 h-3.5" strokeWidth={2} /><span>Resolve</span></button>
            </div>}
          </aside>}
        </div>
        <p className="text-[11.5px] text-noc-text-muted">Rules are evaluated per monitoring session and target. No-response indicates an ICMP reply was not received; it does not prove the device is offline. Alert threshold settings and external notifications are not implemented.</p>
      </>}
    </div>
  );
}
