import { useMemo, useState } from 'react';
import {
  ArrowRight,
  GitBranch,
  Maximize2,
  Radar,
  Router,
  Server,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DeviceStatusBadge, SampleDataBadge } from '../components/StatusBadge';
import { PageHeader } from '../components/ui';
import { useNoc } from '../context/NocContext';

export function TopologyPage() {
  const { devices, networks, navigate, setSelectedDeviceIp, launchScanForTarget } = useNoc();
  const [selectedSubnet, setSelectedSubnet] = useState<string>('192.168.1.0/24');
  const [zoom, setZoom] = useState<number>(1);
  const [focusedIp, setFocusedIp] = useState<string>('192.168.1.1');

  const subnetDevices = useMemo(() => {
    const matched = devices.filter((d) => d.subnet === selectedSubnet);
    return matched.length > 0 ? matched : devices.slice(0, 6);
  }, [devices, selectedSubnet]);

  const activeNode =
    subnetDevices.find((d) => d.ip === focusedIp) ?? subnetDevices[0] ?? devices[0];

  const activeNetwork =
    networks.find((n) => n.cidr === selectedSubnet) ?? networks[0];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Logical Subnet Topology"
        subtitle="Inspect host-to-subnet relationships and jump directly to endpoint diagnostics"
        badge={<SampleDataBadge />}
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-[8px] bg-noc-card border border-noc-border">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.1).toFixed(2))))}
                aria-label="Zoom out topology"
                className="h-7 w-7 rounded-[6px] text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface inline-flex items-center justify-center transition-colors"
              >
                <ZoomOut className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
              <span className="px-2 font-mono text-[12px] tabular-nums text-noc-text">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.1).toFixed(2))))}
                aria-label="Zoom in topology"
                className="h-7 w-7 rounded-[6px] text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface inline-flex items-center justify-center transition-colors"
              >
                <ZoomIn className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                aria-label="Reset zoom"
                className="h-7 w-7 rounded-[6px] text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface inline-flex items-center justify-center transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => launchScanForTarget(selectedSubnet)}
              className="h-9 px-3.5 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Radar className="w-4 h-4" strokeWidth={1.9} />
              <span>Scan Subnet</span>
            </button>
          </div>
        }
      />

      {/* Subnet Selector Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {networks.map((net) => {
          const active = selectedSubnet === net.cidr;
          return (
            <button
              key={net.id}
              type="button"
              onClick={() => {
                setSelectedSubnet(net.cidr);
                const first = devices.find((d) => d.subnet === net.cidr);
                if (first) setFocusedIp(first.ip);
              }}
              className={`h-9 px-3.5 rounded-[8px] border text-[12.5px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[color:var(--noc-accent-soft)] border-noc-accent/45 text-noc-text'
                  : 'bg-noc-card border-noc-border text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5 text-noc-accent" strokeWidth={1.9} />
              <span>{net.name}</span>
              <span className="font-mono text-[11.5px] text-noc-text-muted">{net.cidr}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Interactive Canvas (8 cols) */}
        <section className="xl:col-span-8 noc-card overflow-hidden flex flex-col">
          <header className="px-5 py-3.5 border-b border-noc-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[14px] font-semibold text-noc-text">
                {activeNetwork?.name ?? selectedSubnet}
              </span>
              <span className="font-mono text-[12px] text-noc-text-muted">
                ({subnetDevices.length} mapped nodes)
              </span>
            </div>
            <div className="flex items-center gap-4 text-[11.5px] text-noc-text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-noc-success" />
                Responding
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-noc-warning" />
                Degraded
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-noc-critical" />
                No Response
              </span>
            </div>
          </header>

          <div
            className="w-full overflow-x-auto noc-scroll p-6 bg-noc-bg/60"
            style={{
              backgroundImage:
                'radial-gradient(var(--noc-border-subtle) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          >
            <div
              className="min-w-[660px] flex flex-col items-center gap-8 transition-transform origin-top"
              style={{ transform: `scale(${zoom})` }}
            >
              {/* Core Subnet Gateway Hub */}
              <div className="px-5 py-3.5 rounded-[12px] bg-noc-card border-2 border-noc-accent shadow-[0_0_24px_rgba(105,56,245,0.2)] flex items-center gap-3">
                <span className="w-9 h-9 rounded-[8px] bg-noc-accent text-white flex items-center justify-center">
                  <Router className="w-4 h-4" strokeWidth={2} />
                </span>
                <div>
                  <div className="text-[13.5px] font-semibold text-noc-text">
                    {activeNetwork?.name ?? 'Subnet Gateway'}
                  </div>
                  <div className="font-mono text-[12px] text-noc-accent">
                    {selectedSubnet} · {activeNetwork?.ipRange ?? ''}
                  </div>
                </div>
              </div>

              {/* Connector Lines SVG */}
              <svg
                viewBox="0 0 640 44"
                className="w-full max-w-[640px] h-[44px] -my-5"
                aria-hidden="true"
              >
                <line x1="320" y1="0" x2="320" y2="20" stroke="var(--noc-border)" strokeWidth="2" />
                <line x1="64" y1="20" x2="576" y2="20" stroke="var(--noc-border)" strokeWidth="2" />
                {[64, 192, 320, 448, 576].map((x) => (
                  <line key={x} x1={x} y1="20" x2={x} y2="44" stroke="var(--noc-border)" strokeWidth="2" />
                ))}
              </svg>

              {/* Discovered Host Nodes */}
              <div className="grid grid-cols-3 gap-4 w-full max-w-[660px]">
                {subnetDevices.map((dev) => {
                  const selected = activeNode?.ip === dev.ip;
                  const ringColor =
                    dev.status === 'responding'
                      ? 'border-noc-success/45'
                      : dev.status === 'degraded'
                        ? 'border-noc-warning/50'
                        : 'border-noc-critical/55';
                  const dotColor =
                    dev.status === 'responding'
                      ? 'bg-noc-success'
                      : dev.status === 'degraded'
                        ? 'bg-noc-warning'
                        : 'bg-noc-critical';

                  return (
                    <button
                      key={dev.ip}
                      type="button"
                      onClick={() => setFocusedIp(dev.ip)}
                      className={`text-left p-3.5 rounded-[10px] bg-noc-card border transition-all ${
                        selected
                          ? 'border-noc-accent ring-2 ring-noc-accent/30 bg-noc-surface/70'
                          : `${ringColor} hover:border-noc-accent/60`
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="inline-flex items-center gap-1.5">
                          <Server className="w-3.5 h-3.5 text-noc-text-secondary" strokeWidth={1.9} />
                          <span className="font-mono text-[12.5px] font-semibold tabular-nums text-noc-text">
                            {dev.ip}
                          </span>
                        </span>
                        <span className={`w-2 h-2 rounded-full ${dotColor}`} aria-hidden="true" />
                      </div>
                      <div className="text-[12.5px] text-noc-text-secondary truncate">
                        {dev.hostname}
                      </div>
                      <div className="mt-2 pt-2 border-t border-noc-border-subtle flex items-center justify-between text-[11px] font-mono tabular-nums text-noc-text-muted">
                        <span>{dev.latencyMs !== null ? `${dev.latencyMs.toFixed(1)} ms` : 'Timeout'}</span>
                        <span>{dev.lastSeen}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Selected Node Details (4 cols) */}
        {activeNode && (
          <aside className="xl:col-span-4 noc-card p-5 sm:p-6 flex flex-col gap-4">
            <header className="flex items-start justify-between gap-3 pb-3 border-b border-noc-border-subtle">
              <div className="min-w-0">
                <h3 className="font-mono text-[16px] font-semibold tabular-nums text-noc-text truncate">
                  {activeNode.ip}
                </h3>
                <p className="text-[13px] text-noc-text-secondary truncate mt-0.5">
                  {activeNode.hostname}
                </p>
              </div>
              <DeviceStatusBadge status={activeNode.status} />
            </header>

            <dl className="grid grid-cols-2 gap-2.5">
              <div className="noc-surface px-3 py-2">
                <dt className="text-[11px] text-noc-text-muted">Subnet</dt>
                <dd className="font-mono text-[12px] text-noc-text mt-0.5">{activeNode.subnet}</dd>
              </div>
              <div className="noc-surface px-3 py-2">
                <dt className="text-[11px] text-noc-text-muted">ICMP RTT</dt>
                <dd className="font-mono text-[12px] tabular-nums text-noc-text mt-0.5">
                  {activeNode.latencyMs !== null ? `${activeNode.latencyMs.toFixed(1)} ms` : 'Timeout'}
                </dd>
              </div>
              <div className="noc-surface px-3 py-2 col-span-2">
                <dt className="text-[11px] text-noc-text-muted">MAC Address</dt>
                <dd className="font-mono text-[12px] text-noc-text mt-0.5">{activeNode.mac}</dd>
              </div>
            </dl>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedDeviceIp(activeNode.ip);
                  navigate('devices');
                }}
                className="h-9 px-3.5 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Open in Device Inventory</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => launchScanForTarget(activeNode.ip)}
                className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-noc-text text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Radar className="w-4 h-4 text-noc-accent" strokeWidth={1.9} />
                <span>Re-Probe Host</span>
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
