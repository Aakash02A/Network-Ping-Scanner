import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowUpDown, CheckCircle2, Edit3, Radar, Server, WifiOff } from 'lucide-react';
import { scannerApi, type DeviceObservedStatus, type DeviceObservation, type DeviceListResponse, type InventoryDevice } from '../api/client';
import { DataTableContainer, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, Pagination, SearchInput } from '../components/ui';
import { useNoc } from '../context/NocContext';

function ObservedBadge({ status }: { status: DeviceObservedStatus }) {
  const label = status === 'response' ? 'Responding' : status === 'no_response' ? 'No ICMP response' : 'Probe error';
  const classes = status === 'response'
    ? 'bg-[color:var(--noc-success-soft)] text-noc-success border-noc-success/20'
    : status === 'no_response'
      ? 'bg-[color:var(--noc-warning-soft)] text-noc-warning border-noc-warning/20'
      : 'bg-[color:var(--noc-critical-soft)] text-noc-critical border-noc-critical/20';
  return <span title={status === 'no_response' ? 'A missing ICMP reply does not prove the device is offline.' : undefined} className={`inline-flex px-2.5 py-1 rounded-[6px] border text-[11.5px] font-medium whitespace-nowrap ${classes}`}>{label}</span>;
}

function formatTime(value: string | null) {
  return value ? new Date(value).toLocaleString() : '—';
}

export function DevicesPage() {
  const { selectedDeviceIp, setSelectedDeviceIp, deviceSearchQuery, setDeviceSearchQuery, launchScanForTarget, navigate } = useNoc();
  const [response, setResponse] = useState<DeviceListResponse | null>(null);
  const [items, setItems] = useState<InventoryDevice[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState(deviceSearchQuery);
  const [statusFilter, setStatusFilter] = useState<'all' | DeviceObservedStatus>('all');
  const [sortBy, setSortBy] = useState<'first_seen' | 'last_seen'>('last_seen');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 8;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<InventoryDevice | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [history, setHistory] = useState<DeviceObservation[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  const [detailReload, setDetailReload] = useState(0);

  useEffect(() => {
    if (!deviceSearchQuery) return;
    setSearch(deviceSearchQuery);
    setPage(1);
    setDeviceSearchQuery('');
  }, [deviceSearchQuery, setDeviceSearchQuery]);

  useEffect(() => {
    let current = true;
    setLoading(true); setError('');
    scannerApi.listDevices({ search: search.trim() || undefined, observed_status: statusFilter === 'all' ? undefined : statusFilter,
      sort_by: sortBy, sort_order: sortOrder, limit: pageSize, offset: (page - 1) * pageSize })
      .then((data) => {
        if (!current) return;
        setResponse(data); setItems(data.items); setTotal(data.total);
        const chosen = data.items.find((device) => device.ip_address === selectedDeviceIp) ?? data.items[0] ?? null;
        setSelectedDeviceIp(chosen?.ip_address ?? '');
        setSelectedDeviceId(chosen?.device_id ?? '');
        if (!chosen) setSelected(null);
      })
      .catch((cause) => { if (current) setError(cause instanceof Error ? cause.message : 'Unable to load devices.'); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [search, statusFilter, sortBy, sortOrder, page, reload, setSelectedDeviceIp]);

  useEffect(() => {
    if (!selectedDeviceId || !items.some((item) => item.device_id === selectedDeviceId)) return;
    let current = true;
    setSelected(null); setHistory([]); setHistoryError(''); setEditing(false);
    Promise.all([scannerApi.getDevice(selectedDeviceId), scannerApi.getDeviceHistory(selectedDeviceId, { limit: 12 })])
      .then(([device, observations]) => {
        if (!current) return;
        setSelected(device); setName(device.name ?? ''); setDescription(device.description ?? ''); setHistory(observations.items);
      })
      .catch((cause) => { if (current) setHistoryError(cause instanceof Error ? cause.message : 'Unable to load device details.'); });
    return () => { current = false; };
  }, [selectedDeviceId, items, detailReload]);

  const sparklineCoords = useMemo(() => {
    const points = history.filter((observation) => observation.response_time_ms !== null).reverse();
    if (points.length === 0) return [];
    const max = Math.max(20, ...points.map((point) => point.response_time_ms ?? 0));
    const step = points.length > 1 ? 264 / (points.length - 1) : 0;
    return points.map((point, index) => ({ x: 8 + index * step, y: 54 - ((point.response_time_ms ?? 0) / max) * 44, value: point.response_time_ms ?? 0 }));
  }, [history]);

  const saveMetadata = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const updated = await scannerApi.updateDevice(selected.device_id, { name: name.trim() || null, description: description.trim() || null });
      setSelected(updated); setItems((current) => current.map((item) => item.device_id === updated.device_id ? updated : item));
      setEditing(false);
    } catch (cause) { setHistoryError(cause instanceof Error ? cause.message : 'Unable to save device metadata.'); }
    finally { setSaving(false); }
  };

  const counts = response?.counts ?? { total: 0, responding: 0, no_response: 0, probe_error: 0 };

  return <div className="flex flex-col gap-6">
    <PageHeader title="Device Inventory" subtitle="Observed IPv4 endpoints, scan outcomes, and user-defined device notes" />
    <section aria-label="Device summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricCard label="Tracked Endpoints" value={counts.total} supporting="Observed in a successful scan" icon={<Server className="w-4 h-4" />} tone="accent" />
      <MetricCard label="Responding" value={counts.responding} supporting="Last observed ICMP response" icon={<CheckCircle2 className="w-4 h-4" />} tone="success" />
      <MetricCard label="No ICMP response" value={counts.no_response} supporting="Not proof of offline status" icon={<WifiOff className="w-4 h-4" />} tone="warning" />
      <MetricCard label="Probe errors" value={counts.probe_error} supporting="Last probe reported an error" icon={<Activity className="w-4 h-4" />} tone="critical" />
    </section>
    {error && <ErrorState title="Unable to Load Devices" description={error} action={<button type="button" onClick={() => setReload((value) => value + 1)} className="h-9 px-4 rounded bg-noc-critical text-white">Retry</button>} />}
    {historyError && !selected && <ErrorState title="Unable to Load Device Details" description={historyError} action={<button type="button" onClick={() => setDetailReload((value) => value + 1)} className="h-9 px-4 rounded bg-noc-critical text-white">Retry Details</button>} />}
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <DataTableContainer className="xl:col-span-8" title="Observed Endpoints" subtitle={`${total} matching devices`} toolbar={<div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-[8px] bg-noc-bg border border-noc-border self-start">
          {([{id:'all',label:'All'},{id:'response',label:'Responding'},{id:'no_response',label:'No ICMP response'},{id:'probe_error',label:'Probe error'}] as const).map((tab) => <button key={tab.id} type="button" onClick={() => { setStatusFilter(tab.id); setPage(1); }} className={`px-2.5 py-1 rounded-[6px] text-[12px] ${statusFilter === tab.id ? 'bg-noc-accent text-primary-foreground' : 'text-noc-text-secondary'}`}>{tab.label}</button>)}
        </div>
        <div className="flex items-center gap-2"><SearchInput value={search} onChange={(value) => { setSearch(value); setPage(1); }} placeholder="Search IP, name, or hostname…" className="flex-1" />
          <select aria-label="Sort devices by" value={sortBy} onChange={(event) => setSortBy(event.target.value as 'first_seen' | 'last_seen')} className="noc-input h-9 px-2 text-[12px]"><option value="last_seen">Last seen</option><option value="first_seen">First seen</option></select>
          <button type="button" onClick={() => setSortOrder((value) => value === 'asc' ? 'desc' : 'asc')} aria-label={`Sort ${sortOrder === 'asc' ? 'descending' : 'ascending'}`} className="h-9 px-3 rounded border border-noc-border"><ArrowUpDown className="w-4 h-4" /></button>
        </div>
      </div>} footer={total > pageSize ? <Pagination page={page} pageSize={pageSize} totalItems={total} onPageChange={setPage} /> : undefined}>
        {loading ? <LoadingState rows={6} /> : error ? null : items.length === 0 ? <EmptyState icon={<Server className="w-5 h-5" />} title="No Observed Devices" description="Devices are added after a successful ICMP response. No-response targets are not added as devices." action={<button type="button" onClick={() => navigate('scanner')} className="h-9 px-4 rounded bg-noc-accent text-primary-foreground">Go to Scanner</button>} /> :
          <table className="w-full text-left border-collapse"><thead><tr className="border-b border-noc-border bg-noc-surface/40">{['IP Address','Name / Hostname','Networks','Last observation','Last RTT','Last seen'].map((label) => <th key={label} scope="col" className="px-3 py-3 text-[11px] font-semibold uppercase text-noc-text-muted">{label}</th>)}</tr></thead><tbody className="divide-y divide-noc-border-subtle">{items.map((device) => <tr key={device.device_id} onClick={() => { setSelectedDeviceIp(device.ip_address); setSelectedDeviceId(device.device_id); }} aria-selected={selectedDeviceId === device.device_id} className="cursor-pointer hover:bg-noc-surface/50"><td className="px-3 py-3 font-mono text-[12px]">{device.ip_address}</td><td className="px-3 py-3 text-[12.5px]">{device.name ?? device.hostname ?? '—'}</td><td className="px-3 py-3 font-mono text-[11px]">{device.networks.map((network) => network.cidr).join(', ') || 'Unassigned'}</td><td className="px-3 py-3"><ObservedBadge status={device.observed_status} /></td><td className="px-3 py-3 font-mono text-[11px]">{device.last_response_time_ms === null ? '—' : `${device.last_response_time_ms} ms`}</td><td className="px-3 py-3 font-mono text-[11px]">{formatTime(device.last_seen)}</td></tr>)}</tbody></table>}
      </DataTableContainer>
      {selected && <aside aria-label="Selected device details" className="xl:col-span-4 noc-card p-5 sm:p-6 flex flex-col gap-4">
        <header className="flex items-start justify-between gap-3"><div><h3 className="font-mono text-[17px] font-semibold">{selected.ip_address}</h3><p className="text-[13px] text-noc-text-secondary">{selected.name ?? selected.hostname ?? 'No name recorded'}</p></div><ObservedBadge status={selected.observed_status} /></header>
        {historyError && <ErrorState title="Unable to Load Device Details" description={historyError} action={<button type="button" onClick={() => setDetailReload((value) => value + 1)} className="underline">Retry</button>} />}
        <dl className="grid grid-cols-2 gap-2"><div className="noc-surface p-2"><dt className="text-[11px] text-noc-text-muted">First observed</dt><dd className="text-[11px]">{formatTime(selected.first_seen)}</dd></div><div className="noc-surface p-2"><dt className="text-[11px] text-noc-text-muted">Last response</dt><dd className="text-[11px]">{formatTime(selected.last_successful_response)}</dd></div><div className="noc-surface p-2 col-span-2"><dt className="text-[11px] text-noc-text-muted">MAC / Vendor</dt><dd className="text-[12px]">{selected.mac_address ?? 'Not discovered'} / {selected.vendor ?? 'Not discovered'}</dd></div><div className="noc-surface p-2 col-span-2"><dt className="text-[11px] text-noc-text-muted">Networks</dt><dd className="font-mono text-[11px]">{selected.networks.map((network) => network.cidr).join(', ') || 'No configured network contains this address'}</dd></div></dl>
        <section><div className="flex justify-between text-[12px] mb-2"><span>Recent scan observations</span><span>{history.length} records</span></div>{sparklineCoords.length > 0 && <svg viewBox="0 0 280 64" className="w-full h-16 noc-surface mb-2" role="img" aria-label="Observed response latency history"><polyline fill="none" stroke="hsl(var(--chart-1))" strokeWidth="2" points={sparklineCoords.map((point) => `${point.x},${point.y}`).join(' ')} /></svg>}{history.length === 0 ? <p className="text-[12px] text-noc-text-muted">No scan observations available.</p> : <div className="max-h-44 overflow-auto divide-y border border-noc-border rounded">{history.map((observation) => <div key={observation.observation_id} className="px-2 py-2 flex justify-between gap-2 text-[11px]"><span>{observation.outcome === 'response' ? 'Responding' : observation.outcome === 'no_response' ? 'No ICMP response' : `Probe error${observation.error_code ? `: ${observation.error_code}` : ''}`}</span><span className="font-mono">{observation.response_time_ms === null ? '—' : `${observation.response_time_ms} ms`} · {formatTime(observation.observed_at)}</span></div>)}</div>}</section>
        {editing ? <div className="flex flex-col gap-2"><label className="text-[12px]">Device name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} className="noc-input h-9 px-3 w-full mt-1" placeholder="Optional name" /></label><label className="text-[12px]">Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} className="noc-input p-2 w-full mt-1" rows={3} /></label><div className="flex gap-2"><button disabled={saving} type="button" onClick={() => void saveMetadata()} className="flex-1 h-9 rounded bg-noc-accent text-primary-foreground disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button><button type="button" onClick={() => { setEditing(false); setName(selected.name ?? ''); setDescription(selected.description ?? ''); }} className="px-3 h-9 rounded border border-noc-border">Cancel</button></div></div> : <><p className="text-[12px] text-noc-text-secondary">{selected.description ?? 'No description added.'}</p><button type="button" onClick={() => setEditing(true)} className="h-9 rounded border border-noc-border inline-flex items-center justify-center gap-2"><Edit3 className="w-4 h-4" />Edit name or description</button></>}
        <button type="button" onClick={() => launchScanForTarget(selected.ip_address)} className="h-9 rounded bg-noc-accent text-primary-foreground inline-flex items-center justify-center gap-2"><Radar className="w-4 h-4" />Open in Scanner</button>
      </aside>}
    </div>
  </div>;
}
