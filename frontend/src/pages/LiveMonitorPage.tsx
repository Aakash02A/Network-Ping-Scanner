import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  CloudOff,
  Gauge,
  Play,
  Square,
  WifiOff,
} from 'lucide-react';
import { DeviceStatusBadge, SampleDataBadge } from '../components/StatusBadge';
import {
  ChartCard,
  DataTableContainer,
  EmptyState,
  ErrorState,
  MetricCard,
  PageHeader,
} from '../components/ui';
import { useNoc } from '../context/NocContext';

type MonitorState = 'active' | 'stopped' | 'disconnected' | 'empty';

export function LiveMonitorPage() {
  const {
    devices,
    monitoringEvents,
    setBackendStatus,
    setSelectedDeviceIp,
    navigate,
    settings,
    showToast,
  } = useNoc();

  const [monitorState, setMonitorState] = useState<MonitorState>('active');
  const [targetGroup, setTargetGroup] = useState('Office Core VLAN (12 hosts)');
  const [intervalLabel, setIntervalLabel] = useState(`Every ${settings.pingIntervalSec}s`);
  const [lastTick, setLastTick] = useState('16:12:45');
  const [rttSeries, setRttSeries] = useState<number[]>([
    12.4, 14.1, 11.8, 15.6, 28.4, 17.2, 14.8, 13.1, 15.0, 13.8, 14.6,
  ]);
  const [hoveredPoint, setHoveredPoint] = useState<number | null>(null);

  const handleStateChange = (next: MonitorState) => {
    setMonitorState(next);
    if (next === 'active') {
      setBackendStatus('connected');
    } else if (next === 'disconnected') {
      setBackendStatus('disconnected');
    }
  };

  useEffect(() => {
    if (monitorState !== 'active') return;
    const id = window.setInterval(() => {
      const now = new Date();
      setLastTick(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
      );
      setRttSeries((prev) => {
        const nextVal = Math.max(
          8.2,
          Math.min(34.0, Number((prev[prev.length - 1] + (Math.random() - 0.5) * 4.5).toFixed(1)))
        );
        return [...prev.slice(1), nextVal];
      });
    }, 3500);
    return () => window.clearInterval(id);
  }, [monitorState]);

  const chartPoints = useMemo(() => {
    const minX = 44;
    const maxX = 620;
    const bottomY = 152;
    const topY = 18;
    const maxMs = 45;
    const step = rttSeries.length > 1 ? (maxX - minX) / (rttSeries.length - 1) : 0;
    return rttSeries.map((ms, idx) => ({
      idx,
      ms,
      x: Math.round(minX + idx * step),
      y: Math.round(bottomY - (Math.min(maxMs, ms) / maxMs) * (bottomY - topY)),
    }));
  }, [rttSeries]);

  const linePath = chartPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
  const areaPath =
    chartPoints.length > 0
      ? `${linePath} L ${chartPoints[chartPoints.length - 1].x} 152 L ${chartPoints[0].x} 152 Z`
      : '';

  const monitoredDevices = devices.slice(0, 4);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Continuous Live Monitor"
        subtitle="Real-time scheduled ICMP health polling, live RTT waveform, and threshold event feed"
        badge={<SampleDataBadge />}
        actions={
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[8px] bg-noc-card border border-noc-border"
            role="group"
            aria-label="Preview monitor state"
          >
            {(
              [
                { id: 'active', label: 'Active' },
                { id: 'stopped', label: 'Stopped' },
                { id: 'disconnected', label: 'Disconnected' },
                { id: 'empty', label: 'Empty' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleStateChange(btn.id)}
                className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition-colors whitespace-nowrap ${
                  monitorState === btn.id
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

      {monitorState === 'disconnected' && (
        <ErrorState
          icon={<CloudOff className="w-5 h-5" strokeWidth={1.9} />}
          title="Local FastAPI Backend Disconnected — Monitoring Paused"
          description={`Continuous ICMP checks require the local Python backend running on ${settings.backendUrl}. No checks are recorded while offline.`}
          action={
            <button
              type="button"
              onClick={() => {
                handleStateChange('active');
                showToast({
                  tone: 'success',
                  title: 'Collector Reconnected',
                  message: 'Resumed continuous live monitoring.',
                });
              }}
              className="h-9 px-4 rounded-[8px] bg-noc-critical text-white text-[13px] font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Reconnect
            </button>
          }
        />
      )}

      {/* Controls Bar */}
      <section className="noc-card p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4 flex-1">
          <label className="flex flex-col gap-1.5 min-w-[220px] flex-1 sm:flex-none">
            <span className="text-[12.5px] font-medium text-noc-text">Monitored Target Group</span>
            <select
              value={targetGroup}
              onChange={(e) => setTargetGroup(e.target.value)}
              className="noc-input h-9 px-3 text-[13px]"
            >
              <option>Office Core VLAN (12 hosts)</option>
              <option>Server Lab (8 hosts)</option>
              <option>Critical Gateways (4 hosts)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 min-w-[140px]">
            <span className="text-[12.5px] font-medium text-noc-text">Ping Interval</span>
            <select
              value={intervalLabel}
              onChange={(e) => setIntervalLabel(e.target.value)}
              className="noc-input h-9 px-3 font-mono text-[13px]"
            >
              <option>Every 5s</option>
              <option>Every 15s</option>
              <option>Every 30s</option>
              <option>Every 60s</option>
            </select>
          </label>

          <div className="h-9 px-3 rounded-[8px] bg-noc-surface border border-noc-border inline-flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                monitorState === 'active'
                  ? 'bg-noc-success animate-pulse'
                  : monitorState === 'stopped'
                    ? 'bg-noc-warning'
                    : 'bg-noc-critical'
              }`}
              aria-hidden="true"
            />
            <span className="text-[12.5px] font-medium text-noc-text whitespace-nowrap">
              {monitorState === 'active'
                ? `Active (${intervalLabel.replace('Every ', '')} loop)`
                : monitorState === 'stopped'
                  ? 'Monitoring Stopped'
                  : monitorState === 'disconnected'
                    ? 'Paused (Offline)'
                    : 'No Targets'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              handleStateChange('active');
              showToast({
                tone: 'success',
                title: 'Live Monitor Active',
                message: `Polling ${targetGroup} ${intervalLabel.toLowerCase()}.`,
              });
            }}
            className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" strokeWidth={2} />
            <span>Start Monitoring</span>
          </button>
          <button
            type="button"
            onClick={() => {
              handleStateChange('stopped');
              showToast({
                tone: 'warning',
                title: 'Live Monitor Stopped',
                message: 'ICMP polling loop paused.',
              });
            }}
            className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-noc-text text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Square className="w-3.5 h-3.5 fill-current" strokeWidth={2} />
            <span>Stop Monitoring</span>
          </button>
        </div>
      </section>

      {/* 4 Summary Cards */}
      <section aria-label="Live monitoring summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Monitored Devices"
          value={monitorState === 'empty' ? '0' : '12'}
          supporting={`${intervalLabel.replace('Every ', '')} polling cycle`}
          icon={<Activity className="w-4 h-4" strokeWidth={1.9} />}
          tone="accent"
        />
        <MetricCard
          label="Responding Devices"
          value={monitorState === 'empty' ? '0' : '10'}
          supporting={monitorState === 'empty' ? '0% healthy' : '83.3% healthy'}
          icon={<CheckCircle2 className="w-4 h-4" strokeWidth={1.9} />}
          tone="success"
        />
        <MetricCard
          label="No-Response Devices"
          value={monitorState === 'empty' ? '0' : '2'}
          supporting="ICMP echo timeout"
          icon={<WifiOff className="w-4 h-4" strokeWidth={1.9} />}
          tone="critical"
        />
        <MetricCard
          label="Average Latency"
          value={monitorState === 'empty' ? '—' : rttSeries[rttSeries.length - 1].toFixed(1)}
          unit={monitorState === 'empty' ? undefined : 'ms'}
          supporting={`Last cycle · ${lastTick}`}
          icon={<Gauge className="w-4 h-4" strokeWidth={1.9} />}
          tone="info"
        />
      </section>

      {monitorState === 'empty' ? (
        <div className="noc-card">
          <EmptyState
            icon={<Activity className="w-6 h-6 text-noc-accent" strokeWidth={1.85} />}
            title="No Monitored Devices Selected"
            description="Select a saved network or individual devices from your inventory to begin continuous ICMP latency and reachability checks."
            action={
              <button
                type="button"
                onClick={() => navigate('devices')}
                className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Select Devices</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left 8 Columns */}
          <div className="xl:col-span-8 flex flex-col gap-5">
            <ChartCard
              title="Live Latency & Response Activity"
              subtitle="Rolling ICMP echo RTT across monitored targets"
              actions={
                <span className="px-2.5 py-1 rounded-[6px] bg-noc-surface border border-noc-border font-mono text-[11.5px] tabular-nums text-noc-text-secondary">
                  Last tick: {lastTick}
                </span>
              }
            >
              <div className="relative w-full">
                <svg viewBox="0 0 640 176" className="w-full h-[180px]" role="img" aria-label="Live latency trend chart">
                  <defs>
                    <linearGradient id="liveRttGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4299F5" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#4299F5" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>
                  {[
                    { y: 18, label: '45ms' },
                    { y: 63, label: '30ms' },
                    { y: 108, label: '15ms' },
                    { y: 152, label: '0ms' },
                  ].map((g) => (
                    <g key={g.label}>
                      <line
                        x1="44"
                        y1={g.y}
                        x2="620"
                        y2={g.y}
                        stroke="var(--noc-border)"
                        strokeWidth="1"
                        strokeDasharray={g.label === '0ms' ? undefined : '3 4'}
                      />
                      <text
                        x="36"
                        y={g.y + 4}
                        textAnchor="end"
                        fill="var(--noc-text-muted)"
                        className="font-mono text-[11px]"
                      >
                        {g.label}
                      </text>
                    </g>
                  ))}

                  <path d={areaPath} fill="url(#liveRttGrad)" />
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#4299F5"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />

                  {chartPoints.map((pt) => {
                    const active = hoveredPoint === pt.idx;
                    return (
                      <g key={pt.idx}>
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={active ? 5.5 : 3.2}
                          fill={active ? '#4299F5' : 'var(--noc-card)'}
                          stroke="#4299F5"
                          strokeWidth="2"
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredPoint(pt.idx)}
                          onMouseLeave={() => setHoveredPoint(null)}
                        />
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r="12"
                          fill="transparent"
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredPoint(pt.idx)}
                          onMouseLeave={() => setHoveredPoint(null)}
                        />
                      </g>
                    );
                  })}

                  <text x="44" y="169" fill="var(--noc-text-muted)" className="font-mono text-[11px]">
                    T-10
                  </text>
                  <text x="332" y="169" textAnchor="middle" fill="var(--noc-text-muted)" className="font-mono text-[11px]">
                    T-5
                  </text>
                  <text x="620" y="169" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">
                    {lastTick}
                  </text>
                </svg>

                {hoveredPoint !== null && chartPoints[hoveredPoint] && (
                  <div className="absolute top-2 right-2 px-3 py-1.5 rounded-[8px] bg-noc-surface border border-noc-border shadow-[var(--noc-shadow-elevated)] font-mono text-[12px] tabular-nums text-noc-text pointer-events-none">
                    Sample #{hoveredPoint + 1}: {chartPoints[hoveredPoint].ms.toFixed(1)} ms
                  </div>
                )}
              </div>
            </ChartCard>

            <DataTableContainer
              title="Monitored Devices"
              subtitle="12 active targets in current loop"
            >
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
                      Latest RTT
                    </th>
                    <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                      Last Checked
                    </th>
                    <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-noc-border-subtle">
                  {monitoredDevices.map((d) => (
                    <tr key={d.ip} className="hover:bg-noc-surface/50 transition-colors">
                      <td className="px-4 py-3 font-mono text-[12.5px] font-medium tabular-nums text-noc-text">
                        {d.ip}
                      </td>
                      <td className="px-4 py-3 text-[13px] text-noc-text">{d.hostname}</td>
                      <td className="px-4 py-3">
                        <DeviceStatusBadge status={d.status} />
                      </td>
                      <td
                        className={`px-4 py-3 font-mono text-[12.5px] tabular-nums text-right ${
                          d.status === 'degraded'
                            ? 'text-noc-warning'
                            : d.status === 'no-response'
                              ? 'text-noc-critical'
                              : 'text-noc-text'
                        }`}
                      >
                        {d.latencyMs !== null ? `${d.latencyMs} ms` : 'Timeout'}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text-secondary text-right">
                        {lastTick}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDeviceIp(d.ip);
                            navigate('devices');
                          }}
                          className="text-[12.5px] font-medium text-noc-accent hover:text-noc-accent-hover transition-colors"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DataTableContainer>
          </div>

          {/* Right 4 Columns: Live Event Stream */}
          <section className="xl:col-span-4 noc-card overflow-hidden flex flex-col">
            <header className="px-5 py-4 border-b border-noc-border flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">
                  Monitoring Event Stream
                </h3>
                <p className="text-[12px] text-noc-text-secondary">Threshold transitions &amp; pings</p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-[color:var(--noc-success-soft)] text-noc-success text-[11px] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-noc-success animate-pulse" />
                Live
              </span>
            </header>

            <div className="divide-y divide-noc-border-subtle">
              {monitoringEvents.map((evt) => (
                <div key={evt.id} className="px-5 py-3.5 flex flex-col gap-1.5 hover:bg-noc-surface/40 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[12px] font-medium tabular-nums ${
                        evt.severity === 'danger'
                          ? 'text-noc-critical'
                          : evt.severity === 'warning'
                            ? 'text-noc-warning'
                            : 'text-noc-success'
                      }`}
                    >
                      {evt.ip} · {evt.metric}
                    </span>
                    <span className="font-mono text-[11.5px] tabular-nums text-noc-text-muted">
                      {evt.time}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-noc-text-secondary leading-[1.45]">
                    {evt.message}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
