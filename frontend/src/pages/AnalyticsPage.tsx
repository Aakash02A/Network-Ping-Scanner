import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Gauge,
  History,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { SampleDataBadge } from '../components/StatusBadge';
import { ChartCard, MetricCard, PageHeader } from '../components/ui';
import { useNoc } from '../context/NocContext';

type AnalyticsRange = '24h' | '7d' | '30d' | 'custom';

interface RangeDataset {
  subtitle: string;
  discoveredDevices: number;
  avgLatency: string;
  availability: string;
  totalScans: number;
  latencyPoints: Array<{ label: string; value: number }>;
  responseBars: Array<{ label: string; successPct: number; failedPct: number }>;
  discoveryPoints: Array<{ label: string; value: number }>;
}

const RANGE_DATA: Record<AnalyticsRange, RangeDataset> = {
  '24h': {
    subtitle: '24h',
    discoveredDevices: 142,
    avgLatency: '12.6',
    availability: '99.4%',
    totalScans: 14,
    latencyPoints: [
      { label: '00:00', value: 11.2 },
      { label: '04:00', value: 10.4 },
      { label: '08:00', value: 13.8 },
      { label: '12:00', value: 15.1 },
      { label: '16:00', value: 14.2 },
      { label: '20:00', value: 12.1 },
      { label: 'Now', value: 11.8 },
    ],
    responseBars: [
      { label: '00:00', successPct: 98, failedPct: 0 },
      { label: '04:00', successPct: 99, failedPct: 0 },
      { label: '08:00', successPct: 95, failedPct: 3 },
      { label: '12:00', successPct: 96, failedPct: 2 },
      { label: '16:00', successPct: 91, failedPct: 7 },
      { label: '20:00', successPct: 98, failedPct: 0 },
      { label: 'Now', successPct: 99, failedPct: 0 },
    ],
    discoveryPoints: [
      { label: '00:00', value: 136 },
      { label: '04:00', value: 136 },
      { label: '08:00', value: 139 },
      { label: '12:00', value: 140 },
      { label: '16:00', value: 141 },
      { label: '20:00', value: 142 },
      { label: 'Now', value: 142 },
    ],
  },
  '7d': {
    subtitle: '7d',
    discoveredDevices: 142,
    avgLatency: '14.8',
    availability: '99.1%',
    totalScans: 48,
    latencyPoints: [
      { label: 'Dec 10', value: 10.2 },
      { label: 'Dec 11', value: 11.4 },
      { label: 'Dec 12', value: 9.0 },
      { label: 'Dec 13', value: 14.4 },
      { label: 'Dec 14', value: 16.8 },
      { label: 'Dec 15', value: 12.6 },
      { label: 'Dec 16', value: 13.8 },
    ],
    responseBars: [
      { label: 'Dec 10', successPct: 92, failedPct: 0 },
      { label: 'Dec 11', successPct: 94, failedPct: 0 },
      { label: 'Dec 12', successPct: 90, failedPct: 0 },
      { label: 'Dec 13', successPct: 82, failedPct: 10 },
      { label: 'Dec 14', successPct: 94, failedPct: 0 },
      { label: 'Dec 15', successPct: 92, failedPct: 0 },
      { label: 'Dec 16', successPct: 95, failedPct: 0 },
    ],
    discoveryPoints: [
      { label: 'Dec 10', value: 87 },
      { label: 'Dec 11', value: 93 },
      { label: 'Dec 12', value: 102 },
      { label: 'Dec 13', value: 111 },
      { label: 'Dec 14', value: 120 },
      { label: 'Dec 15', value: 129 },
      { label: 'Dec 16', value: 142 },
    ],
  },
  '30d': {
    subtitle: '30d',
    discoveredDevices: 142,
    avgLatency: '15.4',
    availability: '98.9%',
    totalScans: 196,
    latencyPoints: [
      { label: 'Nov 18', value: 16.2 },
      { label: 'Nov 23', value: 15.0 },
      { label: 'Nov 28', value: 17.4 },
      { label: 'Dec 03', value: 14.8 },
      { label: 'Dec 08', value: 13.9 },
      { label: 'Dec 12', value: 15.6 },
      { label: 'Dec 16', value: 14.1 },
    ],
    responseBars: [
      { label: 'Nov 18', successPct: 90, failedPct: 4 },
      { label: 'Nov 23', successPct: 94, failedPct: 2 },
      { label: 'Nov 28', successPct: 86, failedPct: 8 },
      { label: 'Dec 03', successPct: 93, failedPct: 2 },
      { label: 'Dec 08', successPct: 95, failedPct: 1 },
      { label: 'Dec 12', successPct: 91, failedPct: 5 },
      { label: 'Dec 16', successPct: 96, failedPct: 1 },
    ],
    discoveryPoints: [
      { label: 'Nov 18', value: 64 },
      { label: 'Nov 23', value: 78 },
      { label: 'Nov 28', value: 91 },
      { label: 'Dec 03', value: 104 },
      { label: 'Dec 08', value: 118 },
      { label: 'Dec 12', value: 130 },
      { label: 'Dec 16', value: 142 },
    ],
  },
  custom: {
    subtitle: 'Custom',
    discoveredDevices: 142,
    avgLatency: '13.9',
    availability: '99.2%',
    totalScans: 32,
    latencyPoints: [
      { label: 'Dec 12', value: 11.8 },
      { label: 'Dec 13', value: 14.9 },
      { label: 'Dec 14', value: 15.7 },
      { label: 'Dec 15', value: 13.1 },
      { label: 'Dec 16', value: 13.9 },
    ],
    responseBars: [
      { label: 'Dec 12', successPct: 95, failedPct: 0 },
      { label: 'Dec 13', successPct: 84, failedPct: 9 },
      { label: 'Dec 14', successPct: 94, failedPct: 2 },
      { label: 'Dec 15', successPct: 96, failedPct: 0 },
      { label: 'Dec 16', successPct: 97, failedPct: 0 },
    ],
    discoveryPoints: [
      { label: 'Dec 12', value: 108 },
      { label: 'Dec 13', value: 116 },
      { label: 'Dec 14', value: 126 },
      { label: 'Dec 15', value: 134 },
      { label: 'Dec 16', value: 142 },
    ],
  },
};

const RANGE_OPTIONS: Array<{ id: AnalyticsRange; label: string }> = [
  { id: '24h', label: '24 Hours' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'custom', label: 'Custom' },
];

export function AnalyticsPage() {
  const { networks, scanHistory, navigate } = useNoc();
  const [range, setRange] = useState<AnalyticsRange>('7d');
  const [customStart, setCustomStart] = useState('2026-12-12');
  const [customEnd, setCustomEnd] = useState('2026-12-16');
  const [hoveredLatencyIdx, setHoveredLatencyIdx] = useState<number | null>(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);
  const [hoveredDiscoveryIdx, setHoveredDiscoveryIdx] = useState<number | null>(null);

  const activeData = RANGE_DATA[range];

  const totalDiscoveredFromNetworks = useMemo(
    () => networks.reduce((sum, net) => sum + net.discovered, 0),
    [networks]
  );

  const effectiveDeviceCount =
    totalDiscoveredFromNetworks > 0 ? totalDiscoveredFromNetworks : activeData.discoveredDevices;

  const extraUserScans = Math.max(0, scanHistory.length - 5);
  const effectiveTotalScans = activeData.totalScans + extraUserScans;

  const latencyPolylinePoints = useMemo(() => {
    const pts = activeData.latencyPoints;
    const minX = 48;
    const maxX = 496;
    const step = pts.length > 1 ? (maxX - minX) / (pts.length - 1) : 0;
    return pts.map((p, idx) => {
      const x = Math.round(minX + idx * step);
      const clamped = Math.max(0, Math.min(30, p.value));
      const y = Math.round(124 - (clamped / 30) * 102);
      return { ...p, x, y };
    });
  }, [activeData.latencyPoints]);

  const discoveryPolylinePoints = useMemo(() => {
    const pts = activeData.discoveryPoints;
    const minX = 48;
    const maxX = 496;
    const step = pts.length > 1 ? (maxX - minX) / (pts.length - 1) : 0;
    return pts.map((p, idx) => {
      const x = Math.round(minX + idx * step);
      const clamped = Math.max(0, Math.min(150, p.value));
      const y = Math.round(124 - (clamped / 150) * 102);
      return { ...p, x, y };
    });
  }, [activeData.discoveryPoints]);

  const distributionRows = useMemo(() => {
    const denom = Math.max(1, totalDiscoveredFromNetworks);
    return networks.map((net, idx) => {
      const pct = Math.max(3, Math.round((net.discovered / denom) * 100));
      const barTone =
        idx < 2 ? 'bg-noc-accent' : idx === 2 ? 'bg-noc-success' : 'bg-noc-warning';
      return { ...net, pct, barTone };
    });
  }, [networks, totalDiscoveredFromNetworks]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Network Analytics"
        subtitle="Longitudinal ICMP round-trip performance, response reliability, and subnet expansion trends"
        badge={<SampleDataBadge />}
        actions={
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[8px] bg-noc-card border border-noc-border"
            role="group"
            aria-label="Time range filter"
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setRange(opt.id);
                  setHoveredLatencyIdx(null);
                  setHoveredBarIdx(null);
                  setHoveredDiscoveryIdx(null);
                }}
                className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium whitespace-nowrap transition-colors ${
                  range === opt.id
                    ? 'bg-noc-accent text-white'
                    : 'text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      />

      {range === 'custom' && (
        <section className="noc-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <span className="text-[13px] font-medium text-noc-text">Custom Analytics Window</span>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2">
              <span className="text-[12px] text-noc-text-secondary">From</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="noc-input h-9 px-3 font-mono text-[12px]"
              />
            </label>
            <label className="inline-flex items-center gap-2">
              <span className="text-[12px] text-noc-text-secondary">To</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="noc-input h-9 px-3 font-mono text-[12px]"
              />
            </label>
          </div>
        </section>
      )}

      {/* 4 Summary KPIs */}
      <section aria-label="Analytics summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Discovered Devices"
          value={effectiveDeviceCount}
          supporting="Active scan inventory"
          icon={<Server className="w-4 h-4" strokeWidth={1.9} />}
          tone="accent"
        />
        <MetricCard
          label="Average Latency"
          value={activeData.avgLatency}
          unit="ms"
          supporting="Mean recorded RTT"
          icon={<Gauge className="w-4 h-4" strokeWidth={1.9} />}
          tone="info"
        />
        <MetricCard
          label="Network Availability"
          value={activeData.availability}
          supporting="Monitor checks SLA"
          icon={<ShieldCheck className="w-4 h-4" strokeWidth={1.9} />}
          tone="success"
        />
        <MetricCard
          label="Total Scans"
          value={effectiveTotalScans}
          supporting="Manual & scheduled"
          icon={<History className="w-4 h-4" strokeWidth={1.9} />}
          tone="accent"
        />
      </section>

      {/* Section 1 */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-noc-border-subtle">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-noc-text">
          Continuous Monitoring Statistics
        </h2>
        <span className="text-[12px] text-noc-text-muted">Source: Live Monitor SQLite logs</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title={`Average Latency Over Time (${activeData.subtitle})`}
          subtitle="Daily mean ICMP RTT across monitored hosts"
          actions={
            hoveredLatencyIdx !== null && latencyPolylinePoints[hoveredLatencyIdx] ? (
              <span className="px-2.5 py-1 rounded-[6px] bg-noc-surface border border-noc-border font-mono text-[11.5px] tabular-nums text-noc-text">
                {latencyPolylinePoints[hoveredLatencyIdx].label}:{' '}
                {latencyPolylinePoints[hoveredLatencyIdx].value.toFixed(1)} ms
              </span>
            ) : undefined
          }
        >
          <svg viewBox="0 0 520 154" className="w-full h-[160px]" role="img" aria-label={`Average latency over ${activeData.subtitle}`}>
            <defs>
              <linearGradient id="anaLatGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4299F5" stopOpacity="0.26" />
                <stop offset="100%" stopColor="#4299F5" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            <line x1="40" y1="22" x2="500" y2="22" stroke="var(--noc-border)" strokeWidth="1" strokeDasharray="3 4" />
            <line x1="40" y1="73" x2="500" y2="73" stroke="var(--noc-border)" strokeWidth="1" strokeDasharray="3 4" />
            <line x1="40" y1="124" x2="500" y2="124" stroke="var(--noc-border)" strokeWidth="1" />
            <text x="34" y="26" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">30ms</text>
            <text x="34" y="77" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">15ms</text>
            <text x="34" y="128" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">0ms</text>

            <path
              d={`${latencyPolylinePoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')} L ${latencyPolylinePoints[latencyPolylinePoints.length - 1].x} 124 L ${latencyPolylinePoints[0].x} 124 Z`}
              fill="url(#anaLatGrad)"
            />
            <polyline
              fill="none"
              stroke="#4299F5"
              strokeWidth="2.4"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={latencyPolylinePoints.map((p) => `${p.x},${p.y}`).join(' ')}
            />
            {latencyPolylinePoints.map((p, idx) => (
              <g key={p.label}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={hoveredLatencyIdx === idx ? 5.5 : 3.5}
                  fill={hoveredLatencyIdx === idx ? '#4299F5' : 'var(--noc-card)'}
                  stroke="#4299F5"
                  strokeWidth="2"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredLatencyIdx(idx)}
                  onMouseLeave={() => setHoveredLatencyIdx(null)}
                />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="12"
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredLatencyIdx(idx)}
                  onMouseLeave={() => setHoveredLatencyIdx(null)}
                />
              </g>
            ))}
            <text x={latencyPolylinePoints[0].x} y="144" fill="var(--noc-text-muted)" className="font-mono text-[11px]">
              {latencyPolylinePoints[0].label}
            </text>
            <text
              x={latencyPolylinePoints[Math.floor(latencyPolylinePoints.length / 2)].x}
              y="144"
              textAnchor="middle"
              fill="var(--noc-text-muted)"
              className="font-mono text-[11px]"
            >
              {latencyPolylinePoints[Math.floor(latencyPolylinePoints.length / 2)].label}
            </text>
            <text
              x={latencyPolylinePoints[latencyPolylinePoints.length - 1].x}
              y="144"
              textAnchor="end"
              fill="var(--noc-text-muted)"
              className="font-mono text-[11px]"
            >
              {latencyPolylinePoints[latencyPolylinePoints.length - 1].label}
            </text>
          </svg>
        </ChartCard>

        <ChartCard
          title="Successful vs. Failed Responses"
          subtitle="Daily ICMP check outcome distribution"
          actions={
            <div className="flex items-center gap-3 text-[12px] text-noc-text-secondary">
              {hoveredBarIdx !== null && activeData.responseBars[hoveredBarIdx] && (
                <span className="px-2 py-0.5 rounded-[6px] bg-noc-surface border border-noc-border font-mono text-[11px] tabular-nums text-noc-text">
                  {activeData.responseBars[hoveredBarIdx].label}: {activeData.responseBars[hoveredBarIdx].successPct}% OK /{' '}
                  {activeData.responseBars[hoveredBarIdx].failedPct}% Fail
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-[2px] bg-noc-success" aria-hidden="true" />
                Pass
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-[2px] bg-noc-critical" aria-hidden="true" />
                Fail
              </span>
            </div>
          }
        >
          <svg viewBox="0 0 520 154" className="w-full h-[160px]" role="img" aria-label="Successful vs failed ICMP responses">
            <line x1="40" y1="22" x2="500" y2="22" stroke="var(--noc-border)" strokeWidth="1" strokeDasharray="3 4" />
            <line x1="40" y1="124" x2="500" y2="124" stroke="var(--noc-border)" strokeWidth="1" />
            {activeData.responseBars.map((bar, idx) => {
              const step = activeData.responseBars.length > 1 ? 384 / (activeData.responseBars.length - 1) : 0;
              const x = Math.round(52 + idx * step);
              const successH = Math.round(bar.successPct);
              const failedH = Math.round(bar.failedPct);
              const successY = 124 - successH;
              const failedY = successY - failedH;
              const showLabel =
                idx === 0 ||
                idx === Math.floor(activeData.responseBars.length / 2) ||
                idx === activeData.responseBars.length - 1;
              return (
                <g
                  key={bar.label}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredBarIdx(idx)}
                  onMouseLeave={() => setHoveredBarIdx(null)}
                >
                  <rect x={x} y={successY} width="26" height={successH} fill="#00D68F" rx="3" />
                  {failedH > 0 && (
                    <rect x={x} y={failedY} width="26" height={failedH} fill="#FF453A" rx="3" />
                  )}
                  {showLabel && (
                    <text x={x + 13} y="144" textAnchor="middle" fill="var(--noc-text-muted)" className="font-mono text-[11px]">
                      {bar.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </ChartCard>
      </div>

      {/* Section 2 */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-noc-border-subtle">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-noc-text">
          Scan History &amp; Discovery Statistics
        </h2>
        <span className="text-[12px] text-noc-text-muted">Source: Subnet scan records</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Device Discovery & Scan Activity"
          subtitle="Cumulative discovered hosts across scheduled sweeps"
          actions={
            hoveredDiscoveryIdx !== null && discoveryPolylinePoints[hoveredDiscoveryIdx] ? (
              <span className="px-2.5 py-1 rounded-[6px] bg-noc-surface border border-noc-border font-mono text-[11.5px] tabular-nums text-noc-text">
                {discoveryPolylinePoints[hoveredDiscoveryIdx].label}:{' '}
                {discoveryPolylinePoints[hoveredDiscoveryIdx].value} hosts
              </span>
            ) : undefined
          }
        >
          <svg viewBox="0 0 520 154" className="w-full h-[160px]" role="img" aria-label="Device discovery trend">
            <defs>
              <linearGradient id="anaDiscGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#00D68F" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#00D68F" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            <line x1="40" y1="22" x2="500" y2="22" stroke="var(--noc-border)" strokeWidth="1" strokeDasharray="3 4" />
            <line x1="40" y1="124" x2="500" y2="124" stroke="var(--noc-border)" strokeWidth="1" />
            <text x="34" y="26" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">150</text>
            <text x="34" y="128" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">0</text>

            <path
              d={`${discoveryPolylinePoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')} L ${discoveryPolylinePoints[discoveryPolylinePoints.length - 1].x} 124 L ${discoveryPolylinePoints[0].x} 124 Z`}
              fill="url(#anaDiscGrad)"
            />
            <polyline
              fill="none"
              stroke="#00D68F"
              strokeWidth="2.4"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={discoveryPolylinePoints.map((p) => `${p.x},${p.y}`).join(' ')}
            />
            {discoveryPolylinePoints.map((p, idx) => (
              <g key={p.label}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={hoveredDiscoveryIdx === idx ? 5.5 : 3.5}
                  fill={hoveredDiscoveryIdx === idx ? '#00D68F' : 'var(--noc-card)'}
                  stroke="#00D68F"
                  strokeWidth="2"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredDiscoveryIdx(idx)}
                  onMouseLeave={() => setHoveredDiscoveryIdx(null)}
                />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="12"
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredDiscoveryIdx(idx)}
                  onMouseLeave={() => setHoveredDiscoveryIdx(null)}
                />
              </g>
            ))}
            <text x={discoveryPolylinePoints[0].x} y="144" fill="var(--noc-text-muted)" className="font-mono text-[11px]">
              {discoveryPolylinePoints[0].label}
            </text>
            <text
              x={discoveryPolylinePoints[Math.floor(discoveryPolylinePoints.length / 2)].x}
              y="144"
              textAnchor="middle"
              fill="var(--noc-text-muted)"
              className="font-mono text-[11px]"
            >
              {discoveryPolylinePoints[Math.floor(discoveryPolylinePoints.length / 2)].label}
            </text>
            <text
              x={discoveryPolylinePoints[discoveryPolylinePoints.length - 1].x}
              y="144"
              textAnchor="end"
              fill="var(--noc-text-muted)"
              className="font-mono text-[11px]"
            >
              {discoveryPolylinePoints[discoveryPolylinePoints.length - 1].label}
            </text>
          </svg>
        </ChartCard>

        <ChartCard
          title="Subnet Discovery Distribution"
          subtitle="Discovered host share per managed CIDR range"
          actions={
            <button
              type="button"
              onClick={() => navigate('networks')}
              className="text-[12.5px] font-medium text-noc-accent hover:text-noc-accent-hover inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>View Subnets</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          }
        >
          <div className="flex flex-col gap-3.5 pt-1">
            {distributionRows.map((net) => (
              <div key={net.id} className="flex items-center justify-between gap-3">
                <div className="w-36 min-w-0">
                  <div className="font-mono text-[12px] text-noc-text truncate">{net.cidr}</div>
                  <div className="text-[11px] text-noc-text-muted truncate">{net.name}</div>
                </div>
                <div className="flex-1 h-2.5 rounded-full bg-noc-surface overflow-hidden">
                  <div className={`h-full rounded-full ${net.barTone}`} style={{ width: `${net.pct}%` }} />
                </div>
                <span className="font-mono text-[12px] tabular-nums text-noc-text w-12 text-right">
                  {net.discovered}
                </span>
              </div>
            ))}
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
