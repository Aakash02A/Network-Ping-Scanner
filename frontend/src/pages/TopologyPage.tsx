import { useEffect, useMemo, useState } from 'react';
import { Maximize2, Network, Radar, Server, ZoomIn, ZoomOut } from 'lucide-react';
import { scannerApi, type DeviceObservedStatus, type InventoryDevice, type InventoryNetwork } from '../api/client';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../components/ui';
import { useNoc } from '../context/NocContext';
import { devicesForNetwork, loadTopologyData, type TopologyData } from './topologyData.mjs';

function ObservationBadge({ status }: { status: DeviceObservedStatus }) {
  const label = status === 'response' ? 'Responding' : status === 'no_response' ? 'No ICMP response' : 'Probe error';
  const classes = status === 'response'
    ? 'bg-[color:var(--noc-success-soft)] text-noc-success border-noc-success/20'
    : status === 'no_response'
      ? 'bg-[color:var(--noc-warning-soft)] text-noc-warning border-noc-warning/20'
      : 'bg-[color:var(--noc-critical-soft)] text-noc-critical border-noc-critical/20';
  return <span title={status === 'no_response' ? 'No ICMP reply was received; this does not prove the device is offline.' : 'Latest persisted inventory observation'} className={`inline-flex px-2.5 py-1 rounded-[6px] border text-[11.5px] font-medium whitespace-nowrap ${classes}`}>{label}</span>;
}

function formatTimestamp(value: string | null | undefined) {
  if (!value) return 'No successful response recorded';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 'Timestamp unavailable' : parsed.toLocaleString();
}

function deviceLabel(device: InventoryDevice) {
  return device.name || device.hostname || 'No name recorded';
}

export function TopologyPage() {
  const { navigate, setSelectedDeviceIp, launchScanForTarget } = useNoc();
  const [data, setData] = useState<TopologyData | null>(null);
  const [selectedNetworkId, setSelectedNetworkId] = useState('');
  const [focusedDeviceId, setFocusedDeviceId] = useState('');
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    setData(null);

    void loadTopologyData(scannerApi)
      .then((result) => {
        if (!current) return;
        setData(result);
        setSelectedNetworkId((selected) => result.networks.some((network) => network.network_id === selected)
          ? selected
          : result.networks[0]?.network_id ?? '');
        setFocusedDeviceId('');
      })
      .catch((cause: unknown) => {
        if (!current) return;
        setData(null);
        setError(cause instanceof Error ? cause.message : 'Unable to load configured networks and device associations.');
      })
      .finally(() => {
        if (current) setLoading(false);
      });

    return () => { current = false; };
  }, [reload]);

  const selectedNetwork: InventoryNetwork | null = data?.networks.find((network) => network.network_id === selectedNetworkId)
    ?? data?.networks[0]
    ?? null;
  const associatedDevices = useMemo(
    () => devicesForNetwork(data?.devices ?? [], selectedNetwork?.network_id ?? ''),
    [data, selectedNetwork?.network_id],
  );
  const focusedDevice = associatedDevices.find((device) => device.device_id === focusedDeviceId)
    ?? associatedDevices[0]
    ?? null;

  const statusCounts = associatedDevices.reduce((counts, device) => {
    counts[device.observed_status] += 1;
    return counts;
  }, { response: 0, no_response: 0, probe_error: 0 });

  return <div className="flex flex-col gap-6">
    <PageHeader
      title="Logical Network Topology"
      subtitle="Configured network profiles and their persisted device associations; this does not discover physical links or equipment."
      actions={selectedNetwork ? <div className="flex items-center gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-[8px] bg-noc-card border border-noc-border">
          <button type="button" onClick={() => setZoom((value) => Math.max(0.8, Number((value - 0.1).toFixed(2))))} aria-label="Zoom out topology" className="h-7 w-7 rounded-[6px] text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface inline-flex items-center justify-center"><ZoomOut className="w-3.5 h-3.5" aria-hidden="true" /></button>
          <span className="px-2 font-mono text-[12px] tabular-nums text-noc-text">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((value) => Math.min(1.25, Number((value + 0.1).toFixed(2))))} aria-label="Zoom in topology" className="h-7 w-7 rounded-[6px] text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface inline-flex items-center justify-center"><ZoomIn className="w-3.5 h-3.5" aria-hidden="true" /></button>
          <button type="button" onClick={() => setZoom(1)} aria-label="Reset zoom" className="h-7 w-7 rounded-[6px] text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface inline-flex items-center justify-center"><Maximize2 className="w-3.5 h-3.5" aria-hidden="true" /></button>
        </div>
        <button type="button" onClick={() => launchScanForTarget(selectedNetwork.cidr)} className="h-9 px-3.5 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-primary-foreground text-[13px] font-medium inline-flex items-center gap-2 whitespace-nowrap"><Radar className="w-4 h-4" aria-hidden="true" /><span>Scan Network</span></button>
      </div> : undefined}
    />

    {loading ? <LoadingState rows={5} label="Loading configured networks and device associations" />
      : error ? <ErrorState title="Unable to Load Logical Topology" description={error} action={<button type="button" onClick={() => setReload((value) => value + 1)} className="h-9 px-4 rounded bg-noc-critical text-white">Retry</button>} />
        : !data || data.networks.length === 0 ? <EmptyState icon={<Network className="w-5 h-5" />} title="No configured networks" description="Create a configured IPv4 network profile to view its persisted device associations." action={<button type="button" onClick={() => navigate('networks')} className="h-9 px-4 rounded bg-noc-accent text-primary-foreground">Open Networks</button>} />
          : <>
            <div className="flex flex-wrap items-center gap-2" aria-label="Configured networks">
              {data.networks.map((network) => {
                const selected = selectedNetwork?.network_id === network.network_id;
                const count = devicesForNetwork(data.devices, network.network_id).length;
                return <button key={network.network_id} type="button" aria-pressed={selected} onClick={() => { setSelectedNetworkId(network.network_id); setFocusedDeviceId(''); }} className={`h-9 px-3.5 rounded-[8px] border text-[12.5px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${selected ? 'bg-[color:var(--noc-accent-soft)] border-noc-accent/45 text-noc-text' : 'bg-noc-card border-noc-border text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface'}`}>
                  <Network className="w-3.5 h-3.5 text-noc-accent" aria-hidden="true" />
                  <span>{network.name}</span>
                  <span className="font-mono text-[11.5px] text-noc-text-muted">{network.cidr}</span>
                  <span className="font-mono text-[11px] text-noc-text-muted">{count}</span>
                </button>;
              })}
            </div>

            {selectedNetwork && <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <section className="xl:col-span-8 noc-card overflow-hidden flex flex-col" aria-label="Associated devices">
                <header className="px-5 py-3.5 border-b border-noc-border flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-[14px] font-semibold text-noc-text">{selectedNetwork.name}</h2>
                    <p className="font-mono text-[12px] text-noc-text-muted">{selectedNetwork.cidr} · {associatedDevices.length} devices from configured network associations</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-noc-text-secondary" aria-label="Latest observation counts">
                    <span>Responding {statusCounts.response}</span>
                    <span>No ICMP response {statusCounts.no_response}</span>
                    <span>Probe errors {statusCounts.probe_error}</span>
                  </div>
                </header>

                <div className="w-full overflow-auto noc-scroll p-5 sm:p-6 bg-noc-bg/60" style={{ backgroundImage: 'radial-gradient(var(--noc-border-subtle) 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
                  {associatedDevices.length === 0
                    ? <EmptyState icon={<Server className="w-5 h-5" />} title="No associated devices" description="The backend has no persisted device-network associations for this configured network. Unrelated inventory devices are not shown." />
                    : <div className="min-w-[600px] origin-top-left transition-transform" style={{ transform: `scale(${zoom})` }}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5" aria-label={`${selectedNetwork.name} associated devices`}>
                        {associatedDevices.map((device) => {
                          const selected = focusedDevice?.device_id === device.device_id;
                          return <button key={device.device_id} type="button" aria-pressed={selected} onClick={() => setFocusedDeviceId(device.device_id)} className={`text-left p-3.5 rounded-[10px] bg-noc-card border transition-colors ${selected ? 'border-noc-accent ring-2 ring-noc-accent/30 bg-noc-surface/70' : 'border-noc-border hover:border-noc-accent/60'}`}>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span className="block font-mono text-[12.5px] font-semibold tabular-nums text-noc-text">{device.ip_address}</span>
                                <span className="block text-[12.5px] text-noc-text-secondary truncate">{deviceLabel(device)}</span>
                              </div>
                              <Server className="w-3.5 h-3.5 text-noc-text-secondary shrink-0" aria-hidden="true" />
                            </div>
                            <div className="mt-3 pt-2.5 border-t border-noc-border-subtle flex flex-wrap items-center justify-between gap-2">
                              <ObservationBadge status={device.observed_status} />
                              <span className="font-mono text-[11px] tabular-nums text-noc-text-muted">{device.last_response_time_ms === null ? 'No successful RTT' : `${device.last_response_time_ms.toFixed(1)} ms`}</span>
                            </div>
                            <span className="block mt-2 text-[10.5px] text-noc-text-muted">Last successful response: {formatTimestamp(device.last_seen)}</span>
                          </button>;
                        })}
                      </div>
                    </div>}
                </div>
              </section>

              {focusedDevice && <aside className="xl:col-span-4 noc-card p-5 sm:p-6 flex flex-col gap-4" aria-label="Selected associated device details">
                <header className="flex items-start justify-between gap-3 pb-3 border-b border-noc-border-subtle">
                  <div className="min-w-0">
                    <h2 className="font-mono text-[16px] font-semibold tabular-nums text-noc-text truncate">{focusedDevice.ip_address}</h2>
                    <p className="text-[13px] text-noc-text-secondary truncate mt-0.5">{deviceLabel(focusedDevice)}</p>
                  </div>
                  <ObservationBadge status={focusedDevice.observed_status} />
                </header>
                <dl className="grid grid-cols-2 gap-2.5">
                  <div className="noc-surface px-3 py-2"><dt className="text-[11px] text-noc-text-muted">Configured network</dt><dd className="font-mono text-[11px] text-noc-text mt-0.5">{selectedNetwork.cidr}</dd></div>
                  <div className="noc-surface px-3 py-2"><dt className="text-[11px] text-noc-text-muted">Last successful RTT</dt><dd className="font-mono text-[12px] tabular-nums text-noc-text mt-0.5">{focusedDevice.last_response_time_ms === null ? 'Not recorded' : `${focusedDevice.last_response_time_ms.toFixed(1)} ms`}</dd></div>
                  <div className="noc-surface px-3 py-2 col-span-2"><dt className="text-[11px] text-noc-text-muted">Last successful response</dt><dd className="text-[11px] text-noc-text mt-0.5">{formatTimestamp(focusedDevice.last_seen)}</dd></div>
                </dl>
                <p className="text-[12px] leading-[1.5] text-noc-text-secondary">This device is listed because its inventory record has a persisted association with {selectedNetwork.name}. The view does not imply a physical path or gateway relationship.</p>
                <button type="button" onClick={() => { setSelectedDeviceIp(focusedDevice.ip_address); navigate('devices'); }} className="h-9 px-3.5 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-primary-foreground text-[13px] font-medium inline-flex items-center justify-center gap-2">Open in Device Inventory</button>
                <button type="button" onClick={() => launchScanForTarget(focusedDevice.ip_address)} className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-noc-text text-[13px] font-medium inline-flex items-center justify-center gap-2"><Radar className="w-4 h-4 text-noc-accent" aria-hidden="true" />Re-Probe Host</button>
              </aside>}
            </div>}
          </>}
  </div>;
}
