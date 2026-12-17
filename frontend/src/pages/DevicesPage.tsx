import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Radar,
  Server,
  WifiOff,
} from 'lucide-react';
import { DeviceStatusBadge, SampleDataBadge } from '../components/StatusBadge';
import {
  DataTableContainer,
  EmptyState,
  LoadingState,
  MetricCard,
  PageHeader,
  Pagination,
  SearchInput,
} from '../components/ui';
import { useNoc } from '../context/NocContext';
import type { DeviceStatus } from '../types/noc';

type InventoryState = 'populated' | 'loading' | 'empty';

export function DevicesPage() {
  const { devices, selectedDeviceIp, setSelectedDeviceIp, launchScanForTarget } = useNoc();

  const [invState, setInvState] = useState<InventoryState>('populated');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DeviceStatus>('all');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const respondingCount = useMemo(
    () => devices.filter((d) => d.status === 'responding').length,
    [devices]
  );
  const degradedCount = useMemo(
    () => devices.filter((d) => d.status === 'degraded').length,
    [devices]
  );
  const noResponseCount = useMemo(
    () => devices.filter((d) => d.status === 'no-response').length,
    [devices]
  );

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = devices.filter((d) => {
      const matchesStatus = statusFilter === 'all' || d.status === statusFilter;
      const matchesQuery =
        !q ||
        d.ip.toLowerCase().includes(q) ||
        d.hostname.toLowerCase().includes(q) ||
        d.subnet.toLowerCase().includes(q) ||
        d.mac.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
    return [...list].sort((a, b) => {
      const cmp = a.ip.localeCompare(b.ip, undefined, { numeric: true });
      return sortAsc ? cmp : -cmp;
    });
  }, [devices, search, statusFilter, sortAsc]);

  const paginatedDevices = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredDevices.slice(start, start + pageSize);
  }, [filteredDevices, page]);

  const selectedDevice =
    devices.find((d) => d.ip === selectedDeviceIp) ?? filteredDevices[0] ?? devices[0];

  const sparklineCoords = useMemo(() => {
    if (!selectedDevice) return [];
    const pts = selectedDevice.latencyHistory;
    const maxVal = Math.max(20, ...pts);
    const minX = 8;
    const maxX = 272;
    const step = pts.length > 1 ? (maxX - minX) / (pts.length - 1) : 0;
    return pts.map((v, idx) => ({
      idx,
      value: v,
      x: Math.round(minX + idx * step),
      y: Math.round(54 - (v / maxVal) * 44),
    }));
  }, [selectedDevice]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Device Inventory"
        subtitle="Inspect discovered endpoints, ICMP reachability history, and per-host latency trends"
        badge={<SampleDataBadge />}
        actions={
          <div
            className="inline-flex items-center gap-1 p-1 rounded-[8px] bg-noc-card border border-noc-border"
            role="group"
            aria-label="Preview inventory state"
          >
            {(['populated', 'loading', 'empty'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setInvState(st)}
                className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium capitalize transition-colors ${
                  invState === st
                    ? 'bg-noc-accent text-white'
                    : 'text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        }
      />

      {/* 4 Summary KPIs */}
      <section aria-label="Device summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Tracked Endpoints"
          value={devices.length}
          supporting="Active fleet inventory"
          icon={<Server className="w-4 h-4" strokeWidth={1.9} />}
          tone="accent"
        />
        <MetricCard
          label="Responding"
          value={respondingCount}
          supporting="Nominal ICMP latency"
          icon={<CheckCircle2 className="w-4 h-4" strokeWidth={1.9} />}
          tone="success"
        />
        <MetricCard
          label="Degraded"
          value={degradedCount}
          supporting="Elevated RTT warning"
          icon={<AlertTriangle className="w-4 h-4" strokeWidth={1.9} />}
          tone="warning"
        />
        <MetricCard
          label="No Response"
          value={noResponseCount}
          supporting="ICMP echo timeout"
          icon={<WifiOff className="w-4 h-4" strokeWidth={1.9} />}
          tone="critical"
        />
      </section>

      {/* Master-Detail Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Inventory Table (8 cols) */}
        <DataTableContainer
          className="xl:col-span-8"
          title="Discovered Endpoints"
          subtitle={`${filteredDevices.length} matching devices`}
          toolbar={
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-[8px] bg-noc-bg border border-noc-border self-start">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'responding', label: 'Responding' },
                    { id: 'degraded', label: 'Degraded' },
                    { id: 'no-response', label: 'No Response' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(tab.id);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition-colors whitespace-nowrap ${
                      statusFilter === tab.id
                        ? 'bg-noc-accent text-white'
                        : 'text-noc-text-secondary hover:text-noc-text'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <SearchInput
                  value={search}
                  onChange={(val) => {
                    setSearch(val);
                    setPage(1);
                  }}
                  placeholder="Search IP, hostname, MAC…"
                  className="w-full sm:w-[230px]"
                />
                <button
                  type="button"
                  onClick={() => setSortAsc((p) => !p)}
                  className="h-9 px-3 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-[12px] font-medium text-noc-text inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-noc-text-secondary" strokeWidth={1.9} />
                  <span>IP</span>
                </button>
              </div>
            </div>
          }
          footer={
            invState === 'populated' && filteredDevices.length > 0 ? (
              <Pagination
                page={page}
                pageSize={pageSize}
                totalItems={filteredDevices.length}
                onPageChange={setPage}
              />
            ) : undefined
          }
        >
          {invState === 'loading' ? (
            <LoadingState rows={6} />
          ) : invState === 'empty' || filteredDevices.length === 0 ? (
            <EmptyState
              icon={<Server className="w-5 h-5" strokeWidth={1.85} />}
              title="No Devices Found"
              description="No discovered endpoints match the current search or status filter."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setInvState('populated');
                    setSearch('');
                    setStatusFilter('all');
                  }}
                  className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[12.5px] font-medium transition-colors"
                >
                  Reset Filters
                </button>
              }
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
                    Subnet
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                    Latency
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                    Last Seen
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-noc-border-subtle">
                {paginatedDevices.map((dev) => {
                  const selected = selectedDevice?.ip === dev.ip;
                  return (
                    <tr
                      key={dev.ip}
                      onClick={() => setSelectedDeviceIp(dev.ip)}
                      aria-selected={selected}
                      className={`cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[color:var(--noc-accent-soft)]'
                          : 'hover:bg-noc-surface/50'
                      }`}
                    >
                      <td className="px-4 py-3 font-mono text-[12.5px] font-medium tabular-nums text-noc-text">
                        {dev.ip}
                      </td>
                      <td className="px-4 py-3 text-[13px] text-noc-text">
                        {dev.hostname}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text-secondary">
                        {dev.subnet}
                      </td>
                      <td className="px-4 py-3">
                        <DeviceStatusBadge status={dev.status} />
                      </td>
                      <td className="px-4 py-3 font-mono text-[12.5px] tabular-nums text-noc-text text-right">
                        {dev.latencyMs !== null ? `${dev.latencyMs.toFixed(1)} ms` : 'Timeout'}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text-secondary text-right">
                        {dev.lastSeen}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </DataTableContainer>

        {/* Device Details Side Panel (4 cols) */}
        {selectedDevice && (
          <aside
            aria-label="Selected device inspector"
            className="xl:col-span-4 noc-card p-5 sm:p-6 flex flex-col gap-5"
          >
            <header className="flex items-start justify-between gap-3 pb-4 border-b border-noc-border-subtle">
              <div className="min-w-0">
                <h3 className="font-mono text-[17px] font-semibold tabular-nums text-noc-text truncate">
                  {selectedDevice.ip}
                </h3>
                <p className="text-[13px] text-noc-text-secondary truncate mt-0.5">
                  {selectedDevice.hostname}
                </p>
              </div>
              <DeviceStatusBadge status={selectedDevice.status} />
            </header>

            <dl className="grid grid-cols-2 gap-3">
              <div className="noc-surface px-3 py-2.5">
                <dt className="text-[11px] font-medium text-noc-text-muted">Subnet</dt>
                <dd className="font-mono text-[12.5px] tabular-nums text-noc-text mt-0.5">
                  {selectedDevice.subnet}
                </dd>
              </div>
              <div className="noc-surface px-3 py-2.5">
                <dt className="text-[11px] font-medium text-noc-text-muted">Current RTT</dt>
                <dd className="font-mono text-[12.5px] tabular-nums text-noc-text mt-0.5">
                  {selectedDevice.latencyMs !== null
                    ? `${selectedDevice.latencyMs.toFixed(1)} ms`
                    : 'Timeout'}
                </dd>
              </div>
              <div className="noc-surface px-3 py-2.5 col-span-2">
                <dt className="text-[11px] font-medium text-noc-text-muted">MAC Address</dt>
                <dd className="font-mono text-[12.5px] text-noc-text mt-0.5">
                  {selectedDevice.mac}
                </dd>
              </div>
            </dl>

            {/* 12-check health matrix */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-noc-text-secondary">
                  Recent 12-Probe Reachability
                </span>
                <span className="font-mono tabular-nums text-noc-text">
                  {selectedDevice.responseHistory.filter(Boolean).length}/12 OK
                </span>
              </div>
              <div className="grid grid-cols-12 gap-1.5" aria-label="12-probe response matrix">
                {selectedDevice.responseHistory.map((ok, idx) => (
                  <span
                    key={idx}
                    title={`Probe #${idx + 1}: ${ok ? 'Echo Reply' : 'Timeout'}`}
                    className={`h-6 rounded-[4px] ${
                      ok ? 'bg-noc-success' : 'bg-noc-critical'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Latency Trend Sparkline */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-[12px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-noc-text-secondary">
                  <Activity className="w-3.5 h-3.5 text-noc-accent" strokeWidth={2} />
                  <span>RTT History Sparkline</span>
                </span>
                <span className="font-mono text-[11px] text-noc-text-muted">Last 11 samples</span>
              </div>
              <div className="noc-surface p-2.5">
                <svg viewBox="0 0 280 64" className="w-full h-[64px]" role="img" aria-label="Device latency sparkline">
                  <line x1="8" y1="54" x2="272" y2="54" stroke="var(--noc-border)" strokeWidth="1" />
                  <polyline
                    fill="none"
                    stroke="#6938F5"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={sparklineCoords.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                  {sparklineCoords.map((p) => (
                    <circle key={p.idx} cx={p.x} cy={p.y} r="2.6" fill="#6938F5">
                      <title>{`${p.value.toFixed(1)} ms`}</title>
                    </circle>
                  ))}
                </svg>
              </div>
            </div>

            {/* Related Scans */}
            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-medium text-noc-text-secondary">
                Recent Scan Detections
              </span>
              <div className="divide-y divide-noc-border-subtle rounded-[8px] border border-noc-border overflow-hidden">
                {selectedDevice.relatedScans.map((rs) => (
                  <div
                    key={rs.id}
                    className="px-3 py-2 bg-noc-bg/60 flex items-center justify-between gap-2 text-[12px]"
                  >
                    <span className="font-mono text-noc-text truncate">{rs.id}</span>
                    <span className="font-mono tabular-nums text-noc-text-secondary shrink-0">
                      {rs.latency} · {rs.time}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => launchScanForTarget(selectedDevice.ip)}
              className="h-9 w-full rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Radar className="w-4 h-4" strokeWidth={1.9} />
              <span>Ping Host in Scanner</span>
            </button>
          </aside>
        )}
      </div>
    </div>
  );
}
