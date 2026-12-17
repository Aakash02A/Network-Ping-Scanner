import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Cpu,
  Database,
  Gauge,
  Network,
  Radar,
  RefreshCw,
  Server,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import {
  AlertSeverityBadge,
  BackendStatusIndicator,
  DeviceStatusBadge,
  SampleDataBadge,
  ScanStatusBadge,
} from '../components/StatusBadge';
import { ChartCard, DataTableContainer, MetricCard, PageHeader } from '../components/ui';
import { useNoc } from '../context/NocContext';

type TrendRange = '2h' | '12h' | '24h';
type TrendMetric = 'latency' | 'hosts';

const TREND_SERIES: Record<
  TrendRange,
  Array<{ label: string; latencyMs: number; hosts: number }>
> = {
  '2h': [
    { label: '14:20', latencyMs: 11.4, hosts: 132 },
    { label: '14:40', latencyMs: 12.1, hosts: 133 },
    { label: '15:00', latencyMs: 14.8, hosts: 134 },
    { label: '15:20', latencyMs: 13.5, hosts: 134 },
    { label: '15:40', latencyMs: 18.2, hosts: 131 },
    { label: '16:00', latencyMs: 12.9, hosts: 134 },
    { label: 'Now', latencyMs: 11.8, hosts: 134 },
  ],
  '12h': [
    { label: '06:00', latencyMs: 9.8, hosts: 126 },
    { label: '08:00', latencyMs: 11.2, hosts: 130 },
    { label: '10:00', latencyMs: 13.6, hosts: 134 },
    { label: '12:00', latencyMs: 16.4, hosts: 135 },
    { label: '14:00', latencyMs: 14.2, hosts: 134 },
    { label: '15:30', latencyMs: 15.1, hosts: 132 },
    { label: 'Now', latencyMs: 12.4, hosts: 134 },
  ],
  '24h': [
    { label: '00:00', latencyMs: 10.1, hosts: 128 },
    { label: '04:00', latencyMs: 9.6, hosts: 128 },
    { label: '08:00', latencyMs: 12.9, hosts: 131 },
    { label: '12:00', latencyMs: 15.8, hosts: 135 },
    { label: '16:00', latencyMs: 14.3, hosts: 134 },
    { label: '20:00', latencyMs: 12.2, hosts: 133 },
    { label: 'Now', latencyMs: 11.8, hosts: 134 },
  ],
};

export function DashboardPage() {
  const {
    devices,
    networks,
    scanHistory,
    alerts,
    acknowledgeAlert,
    backendStatus,
    cycleBackendStatus,
    settings,
    navigate,
    setSelectedDeviceIp,
    showToast,
  } = useNoc();

  const [trendRange, setTrendRange] = useState<TrendRange>('24h');
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('latency');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalDiscovered = useMemo(() => {
    const sum = networks.reduce((acc, n) => acc + n.discovered, 0);
    return sum > 0 ? sum : 142;
  }, [networks]);

  const noResponseSampleRatio = useMemo(() => {
    const noResp = devices.filter((d) => d.status === 'no-response').length;
    return devices.length > 0 ? noResp / devices.length : 0.056;
  }, [devices]);

  const noResponseCount =
    totalDiscovered === 142 ? 8 : Math.round(totalDiscovered * noResponseSampleRatio);
  const respondingCount = Math.max(0, totalDiscovered - noResponseCount);
  const availabilityPct =
    totalDiscovered > 0 ? ((respondingCount / totalDiscovered) * 100).toFixed(1) : '100.0';

  const avgLatency = useMemo(() => {
    const valid = devices.filter((d) => d.latencyMs !== null);
    if (valid.length === 0) return '0.0';
    const mean = valid.reduce((sum, d) => sum + (d.latencyMs ?? 0), 0) / valid.length;
    return mean.toFixed(1);
  }, [devices]);

  const series = TREND_SERIES[trendRange];

  const chartGeometry = useMemo(() => {
    const values = series.map((pt) => (trendMetric === 'latency' ? pt.latencyMs : pt.hosts));
    const minVal = trendMetric === 'latency' ? 0 : Math.max(100, Math.min(...values) - 8);
    const maxVal =
      trendMetric === 'latency'
        ? Math.max(24, Math.ceil(Math.max(...values) / 5) * 5)
        : Math.max(...values) + 4;
    const span = Math.max(1, maxVal - minVal);

    const startX = 48;
    const endX = 620;
    const topY = 18;
    const bottomY = 166;
    const plotHeight = bottomY - topY;
    const step = series.length > 1 ? (endX - startX) / (series.length - 1) : 0;

    const points = series.map((pt, idx) => {
      const val = trendMetric === 'latency' ? pt.latencyMs : pt.hosts;
      const x = Math.round(startX + idx * step);
      const y = Math.round(bottomY - ((val - minVal) / span) * plotHeight);
      return { ...pt, value: val, x, y };
    });

    const linePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    const areaPath =
      points.length > 0
        ? `${linePath} L ${points[points.length - 1].x} ${bottomY} L ${points[0].x} ${bottomY} Z`
        : '';

    const avg = (values.reduce((s, v) => s + v, 0) / values.length).toFixed(
      trendMetric === 'latency' ? 1 : 0
    );
    const min = Math.min(...values).toFixed(trendMetric === 'latency' ? 1 : 0);
    const peak = Math.max(...values).toFixed(trendMetric === 'latency' ? 1 : 0);

    return { points, linePath, areaPath, minVal, maxVal, bottomY, topY, avg, min, peak };
  }, [series, trendMetric]);

  const activeAlerts = useMemo(
    () => alerts.filter((a) => a.status !== 'Resolved').slice(0, 4),
    [alerts]
  );

  const recentScans = useMemo(() => scanHistory.slice(0, 5), [scanHistory]);
  const keyDevices = useMemo(() => devices.slice(0, 5), [devices]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Operations Overview"
        subtitle="Fleet-wide ICMP reachability, round-trip latency telemetry, and recent discovery activity"
        badge={<SampleDataBadge />}
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('live-monitor')}
              className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-surface text-noc-text text-[13px] font-medium inline-flex items-center gap-2 hover:bg-noc-surface-hover transition-colors"
            >
              <Activity className="w-4 h-4 text-noc-success" strokeWidth={1.9} />
              <span>Live Monitor</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('scanner')}
              className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center gap-2 transition-colors"
            >
              <Radar className="w-4 h-4" strokeWidth={1.9} />
              <span>New Subnet Scan</span>
            </button>
          </>
        }
      />

      {/* 5 Enterprise KPI Cards */}
      <section
        aria-label="Key network metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4"
      >
        <MetricCard
          label="Total Discovered"
          value={totalDiscovered}
          supporting={`Across ${networks.length} saved subnets`}
          icon={<Server className="w-4 h-4" strokeWidth={1.9} />}
          tone="accent"
          onClick={() => navigate('devices')}
        />
        <MetricCard
          label="Responding Devices"
          value={respondingCount}
          supporting="Active ICMP echo reply"
          icon={<CheckCircle2 className="w-4 h-4" strokeWidth={1.9} />}
          tone="success"
          trend={{ label: 'Healthy', positive: true }}
          onClick={() => navigate('devices')}
        />
        <MetricCard
          label="No Ping Response"
          value={noResponseCount}
          supporting="Unreachable hosts"
          icon={<WifiOff className="w-4 h-4" strokeWidth={1.9} />}
          tone="critical"
          trend={{ label: `${activeAlerts.length} alerts`, positive: false }}
          onClick={() => navigate('alerts')}
        />
        <MetricCard
          label="Average Latency"
          value={avgLatency}
          unit="ms"
          supporting="Mean RTT across responders"
          icon={<Gauge className="w-4 h-4" strokeWidth={1.9} />}
          tone="info"
          onClick={() => navigate('analytics')}
        />
        <MetricCard
          label="Network Availability"
          value={`${availabilityPct}%`}
          supporting="Fleet online SLA ratio"
          icon={<ShieldCheck className="w-4 h-4" strokeWidth={1.9} />}
          tone="success"
          onClick={() => navigate('availability')}
        />
      </section>

      {/* Main Telemetry Row: Interactive Trend Chart (8 cols) + Collector Status (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <ChartCard
          className="xl:col-span-8"
          title="Network Activity & Latency Trends"
          subtitle={
            trendMetric === 'latency'
              ? 'Fleet mean ICMP round-trip time (ms) over selected window'
              : 'Responding host count tracked across continuous polls'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {/* Metric Mode */}
              <div
                className="inline-flex p-0.5 rounded-[8px] bg-noc-bg border border-noc-border"
                role="group"
                aria-label="Chart metric"
              >
                <button
                  type="button"
                  onClick={() => {
                    setTrendMetric('latency');
                    setHoveredIdx(null);
                  }}
                  className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition-colors ${
                    trendMetric === 'latency'
                      ? 'bg-noc-accent text-white'
                      : 'text-noc-text-secondary hover:text-noc-text'
                  }`}
                >
                  Latency (ms)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTrendMetric('hosts');
                    setHoveredIdx(null);
                  }}
                  className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition-colors ${
                    trendMetric === 'hosts'
                      ? 'bg-noc-accent text-white'
                      : 'text-noc-text-secondary hover:text-noc-text'
                  }`}
                >
                  Active Hosts
                </button>
              </div>

              {/* Range */}
              <div
                className="inline-flex p-0.5 rounded-[8px] bg-noc-bg border border-noc-border"
                role="group"
                aria-label="Time window"
              >
                {(['2h', '12h', '24h'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setTrendRange(r);
                      setHoveredIdx(null);
                    }}
                    className={`px-2.5 py-1 rounded-[6px] text-[12px] font-mono font-medium transition-colors ${
                      trendRange === r
                        ? 'bg-noc-surface text-noc-text border border-noc-border'
                        : 'text-noc-text-muted hover:text-noc-text border border-transparent'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          }
          footer={
            <>
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <span>
                  Min:{' '}
                  <strong className="text-noc-text">
                    {chartGeometry.min}
                    {trendMetric === 'latency' ? ' ms' : ' hosts'}
                  </strong>
                </span>
                <span>
                  Avg:{' '}
                  <strong className="text-noc-text">
                    {chartGeometry.avg}
                    {trendMetric === 'latency' ? ' ms' : ' hosts'}
                  </strong>
                </span>
                <span>
                  Peak:{' '}
                  <strong className="text-noc-text">
                    {chartGeometry.peak}
                    {trendMetric === 'latency' ? ' ms' : ' hosts'}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('analytics')}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-noc-accent hover:text-noc-accent-hover transition-colors"
              >
                <span>Open Full Analytics</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
            </>
          }
        >
          <div className="relative w-full">
            <svg
              viewBox="0 0 640 198"
              className="w-full h-[200px] overflow-visible"
              role="img"
              aria-label="Network latency and activity trend chart"
            >
              <defs>
                <linearGradient id="nocTrendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={trendMetric === 'latency' ? '#6938F5' : '#00D68F'}
                    stopOpacity="0.28"
                  />
                  <stop
                    offset="100%"
                    stopColor={trendMetric === 'latency' ? '#6938F5' : '#00D68F'}
                    stopOpacity="0.01"
                  />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines */}
              {[0, 0.5, 1].map((t) => {
                const y = Math.round(
                  chartGeometry.topY + t * (chartGeometry.bottomY - chartGeometry.topY)
                );
                const labelVal = Math.round(
                  chartGeometry.maxVal - t * (chartGeometry.maxVal - chartGeometry.minVal)
                );
                return (
                  <g key={t}>
                    <line
                      x1="48"
                      y1={y}
                      x2="620"
                      y2={y}
                      stroke="var(--noc-border)"
                      strokeWidth="1"
                      strokeDasharray={t === 1 ? undefined : '3 4'}
                    />
                    <text
                      x="40"
                      y={y + 4}
                      textAnchor="end"
                      fill="var(--noc-text-muted)"
                      className="font-mono text-[11px]"
                    >
                      {labelVal}
                      {trendMetric === 'latency' ? 'ms' : ''}
                    </text>
                  </g>
                );
              })}

              {/* Area + Line */}
              <path d={chartGeometry.areaPath} fill="url(#nocTrendGrad)" />
              <path
                d={chartGeometry.linePath}
                fill="none"
                stroke={trendMetric === 'latency' ? '#6938F5' : '#00D68F'}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Hover Crosshair & Nodes */}
              {chartGeometry.points.map((pt, idx) => {
                const active = hoveredIdx === idx;
                const strokeColor = trendMetric === 'latency' ? '#6938F5' : '#00D68F';
                return (
                  <g key={pt.label}>
                    {active && (
                      <line
                        x1={pt.x}
                        y1={chartGeometry.topY}
                        x2={pt.x}
                        y2={chartGeometry.bottomY}
                        stroke="var(--noc-border)"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={active ? 5.5 : 3.5}
                      fill={active ? strokeColor : 'var(--noc-card)'}
                      stroke={strokeColor}
                      strokeWidth="2.2"
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="14"
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                    <text
                      x={pt.x}
                      y="186"
                      textAnchor={
                        idx === 0 ? 'start' : idx === chartGeometry.points.length - 1 ? 'end' : 'middle'
                      }
                      fill={active ? 'var(--noc-text)' : 'var(--noc-text-muted)'}
                      className="font-mono text-[11px]"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Floating Hover Readout */}
            {hoveredIdx !== null && chartGeometry.points[hoveredIdx] && (
              <div className="absolute top-2 right-2 px-3 py-1.5 rounded-[8px] bg-noc-surface border border-noc-border shadow-[var(--noc-shadow-elevated)] flex items-center gap-2 pointer-events-none">
                <span className="text-[11.5px] font-mono text-noc-text-secondary">
                  {chartGeometry.points[hoveredIdx].label}
                </span>
                <span className="text-[12.5px] font-mono font-semibold tabular-nums text-noc-text">
                  {trendMetric === 'latency'
                    ? `${chartGeometry.points[hoveredIdx].value.toFixed(1)} ms`
                    : `${chartGeometry.points[hoveredIdx].value} hosts`}
                </span>
              </div>
            )}
          </div>
        </ChartCard>

        {/* Backend Collector Status Card */}
        <section className="xl:col-span-4 noc-card p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-4">
            <header className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">
                  Collector Engine Status
                </h3>
                <p className="text-[12px] text-noc-text-secondary mt-0.5">
                  Local ICMP probe &amp; SQLite store
                </p>
              </div>
              <BackendStatusIndicator status={backendStatus} />
            </header>

            <dl className="grid grid-cols-1 gap-2.5">
              <div className="noc-surface px-3.5 py-2.5 flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-[12.5px] text-noc-text-secondary">
                  <Network className="w-4 h-4 text-noc-accent" strokeWidth={1.85} />
                  <span>API Endpoint</span>
                </dt>
                <dd className="font-mono text-[12px] tabular-nums text-noc-text truncate">
                  {settings.backendUrl.replace(/^https?:\/\//, '')}
                </dd>
              </div>

              <div className="noc-surface px-3.5 py-2.5 flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-[12.5px] text-noc-text-secondary">
                  <Cpu className="w-4 h-4 text-noc-info" strokeWidth={1.85} />
                  <span>Probe Pool</span>
                </dt>
                <dd className="font-mono text-[12px] tabular-nums text-noc-text">
                  {settings.defaultConcurrency} threads · {settings.defaultTimeoutMs} ms
                </dd>
              </div>

              <div className="noc-surface px-3.5 py-2.5 flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-[12.5px] text-noc-text-secondary">
                  <Database className="w-4 h-4 text-noc-success" strokeWidth={1.85} />
                  <span>Storage Store</span>
                </dt>
                <dd className="font-mono text-[12px] text-noc-success">
                  SQLite WAL · Healthy
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-noc-border-subtle">
            <button
              type="button"
              onClick={() => {
                cycleBackendStatus();
                showToast({
                  tone: 'info',
                  title: 'Collector state cycled',
                  message: 'Updated engine connection indicator preview.',
                });
              }}
              className="flex-1 h-9 px-3 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-[12.5px] font-medium text-noc-text inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.9} />
              <span>Test State</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="h-9 px-3.5 rounded-[8px] bg-noc-accent/15 border border-noc-accent/30 hover:bg-noc-accent/25 text-[12.5px] font-medium text-noc-text transition-colors whitespace-nowrap"
            >
              Configure
            </button>
          </div>
        </section>
      </div>

      {/* Second Row: Alerts Overview (5 cols) + Recent Scan Activity (7 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Alerts Overview */}
        <section className="xl:col-span-5 noc-card overflow-hidden flex flex-col">
          <header className="px-5 py-4 border-b border-noc-border flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BellRing className="w-4 h-4 text-noc-critical" strokeWidth={1.9} />
              <div>
                <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">
                  Active Alerts
                </h3>
                <p className="text-[12px] text-noc-text-secondary">
                  {activeAlerts.length} open or acknowledged incidents
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('alerts')}
              className="text-[12.5px] font-medium text-noc-accent hover:text-noc-accent-hover inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          </header>

          <div className="divide-y divide-noc-border-subtle">
            {activeAlerts.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-noc-text-secondary">
                All threshold alerts are resolved.
              </div>
            ) : (
              activeAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="px-5 py-3.5 flex flex-col gap-2 hover:bg-noc-surface/45 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <AlertSeverityBadge severity={alert.severity} />
                    <span className="font-mono text-[11.5px] tabular-nums text-noc-text-muted">
                      {alert.relativeTime}
                    </span>
                  </div>
                  <p className="text-[13px] font-medium text-noc-text leading-[1.4]">
                    {alert.description}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[12px] tabular-nums text-noc-text-secondary">
                      {alert.device} ({alert.ip})
                    </span>
                    {alert.status === 'Open' ? (
                      <button
                        type="button"
                        onClick={() => {
                          acknowledgeAlert(alert.id);
                          showToast({
                            tone: 'info',
                            title: `Acknowledged ${alert.ip}`,
                            message: alert.description,
                          });
                        }}
                        className="px-2.5 py-1 rounded-[6px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-[11.5px] font-medium text-noc-text transition-colors"
                      >
                        Acknowledge
                      </button>
                    ) : (
                      <span className="text-[11.5px] font-medium text-noc-warning">
                        Acknowledged
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recent Scan Activity */}
        <DataTableContainer
          className="xl:col-span-7"
          title="Recent Scan Activity"
          subtitle="Latest subnet sweeps executed by the local scanner"
          headerActions={
            <button
              type="button"
              onClick={() => navigate('scan-history')}
              className="text-[12.5px] font-medium text-noc-accent hover:text-noc-accent-hover inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Full Archive</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          }
        >
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-noc-border bg-noc-surface/40">
                <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                  Scan ID
                </th>
                <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                  Target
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
              {recentScans.map((scan) => (
                <tr
                  key={scan.fullId}
                  onClick={() => navigate('scan-history')}
                  className="cursor-pointer hover:bg-noc-surface/50 transition-colors"
                >
                  <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text">
                    {scan.id}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12.5px] tabular-nums text-noc-text">
                    {scan.target}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text-secondary text-right">
                    {scan.duration}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text text-right">
                    {scan.foundCount}/{scan.scannedCount}
                  </td>
                  <td className="px-4 py-3">
                    <ScanStatusBadge status={scan.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTableContainer>
      </div>

      {/* Key Tracked Hosts Snapshot */}
      <DataTableContainer
        title="Monitored Infrastructure Hosts"
        subtitle="Quick health view across core gateways, servers, and access points"
        headerActions={
          <button
            type="button"
            onClick={() => navigate('devices')}
            className="text-[12.5px] font-medium text-noc-accent hover:text-noc-accent-hover inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>Open Device Inventory</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        }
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
            {keyDevices.map((dev) => (
              <tr
                key={dev.ip}
                onClick={() => {
                  setSelectedDeviceIp(dev.ip);
                  navigate('devices');
                }}
                className="cursor-pointer hover:bg-noc-surface/50 transition-colors"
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
            ))}
          </tbody>
        </table>
      </DataTableContainer>
    </div>
  );
}
