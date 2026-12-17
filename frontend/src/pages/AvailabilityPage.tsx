import { useState } from 'react';
import {
  CheckCircle2,
  Gauge,
  Info,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { SampleDataBadge } from '../components/StatusBadge';
import { ChartCard, DataTableContainer, MetricCard, PageHeader } from '../components/ui';
import { useNoc } from '../context/NocContext';
import { INITIAL_AVAILABILITY_ROWS } from '../data/mockData';

type TimeRange = '24h' | '7d' | '30d' | 'custom';

const RANGE_METRICS: Record<
  TimeRange,
  { availability: string; ratio: string; ok: string; fail: string; failPct: string; avgLat: string; label: string }
> = {
  '24h': {
    availability: '98.7%',
    ratio: '11,370 / 11,520',
    ok: '11,370',
    fail: '150',
    failPct: '1.3%',
    avgLat: '13.2',
    label: '24h mean',
  },
  '7d': {
    availability: '99.1%',
    ratio: '79,914 / 80,640',
    ok: '79,914',
    fail: '726',
    failPct: '0.9%',
    avgLat: '14.8',
    label: '7d mean',
  },
  '30d': {
    availability: '99.3%',
    ratio: '343,180 / 345,600',
    ok: '343,180',
    fail: '2,420',
    failPct: '0.7%',
    avgLat: '14.1',
    label: '30d mean',
  },
  custom: {
    availability: '98.9%',
    ratio: '68,360 / 69,120',
    ok: '68,360',
    fail: '760',
    failPct: '1.1%',
    avgLat: '13.9',
    label: 'Custom mean',
  },
};

const AVAILABILITY_BARS = [
  { label: '00:00', pct: 99.2, state: 'ok' as const },
  { label: '02:00', pct: 98.9, state: 'ok' as const },
  { label: '04:00', pct: 99.6, state: 'ok' as const },
  { label: '06:00', pct: 0, state: 'missing' as const },
  { label: '08:00', pct: 99.1, state: 'ok' as const },
  { label: '10:00', pct: 95.4, state: 'warn' as const },
  { label: '12:00', pct: 99.3, state: 'ok' as const },
  { label: '14:00', pct: 99.7, state: 'ok' as const },
  { label: '16:00', pct: 99.0, state: 'ok' as const },
];

export function AvailabilityPage() {
  const { showToast } = useNoc();
  const [range, setRange] = useState<TimeRange>('24h');
  const [startDate, setStartDate] = useState('2026-12-09');
  const [endDate, setEndDate] = useState('2026-12-16');
  const [hoveredBar, setHoveredBar] = useState<number | null>(null);

  const metrics = RANGE_METRICS[range];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Availability & Uptime History"
        subtitle="SLA uptime percentages, check success ratios, and latency baselines from recorded SQLite logs"
        badge={<SampleDataBadge />}
        actions={
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[8px] bg-noc-card border border-noc-border"
            role="group"
            aria-label="Availability timeframe"
          >
            {(
              [
                { id: '24h', label: '24 Hours' },
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setRange(tf.id)}
                className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition-colors whitespace-nowrap ${
                  range === tf.id
                    ? 'bg-noc-accent text-white'
                    : 'text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>
        }
      />

      {range === 'custom' && (
        <section className="noc-card p-4 sm:p-5 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-noc-text-secondary">Start Date</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="noc-input h-9 px-3 font-mono text-[12.5px]"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-noc-text-secondary">End Date</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="noc-input h-9 px-3 font-mono text-[12.5px]"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() =>
              showToast({
                tone: 'info',
                title: 'Custom Window Applied',
                message: `Displaying recorded checks from ${startDate} to ${endDate}.`,
              })
            }
            className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium transition-colors whitespace-nowrap"
          >
            Apply Range
          </button>
        </section>
      )}

      {/* 4 Summary KPIs */}
      <section aria-label="Availability summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Overall Availability"
          value={metrics.availability}
          supporting={metrics.ratio}
          icon={<ShieldCheck className="w-4 h-4" strokeWidth={1.9} />}
          tone="success"
        />
        <MetricCard
          label="Successful Checks"
          value={metrics.ok}
          supporting="Recorded ICMP replies"
          icon={<CheckCircle2 className="w-4 h-4" strokeWidth={1.9} />}
          tone="success"
        />
        <MetricCard
          label="Failed Checks"
          value={metrics.fail}
          supporting={`${metrics.failPct} packet loss`}
          icon={<XCircle className="w-4 h-4" strokeWidth={1.9} />}
          tone="critical"
        />
        <MetricCard
          label="Average Latency"
          value={metrics.avgLat}
          unit="ms"
          supporting={metrics.label}
          icon={<Gauge className="w-4 h-4" strokeWidth={1.9} />}
          tone="info"
        />
      </section>

      {/* Data Integrity Notice */}
      <div className="rounded-[10px] bg-[color:var(--noc-info-soft)] border border-noc-info/25 px-4 py-3 flex items-start sm:items-center gap-3">
        <Info className="w-4 h-4 text-noc-info shrink-0 mt-0.5 sm:mt-0" strokeWidth={2} />
        <p className="text-[12.5px] leading-[1.5] text-noc-text-secondary">
          Availability is computed strictly from recorded SQLite monitoring checks (Successful / Total Recorded). Unmonitored intervals when the local collector was offline are marked as Missing Data and excluded from failure ratios.
        </p>
      </div>

      {/* 2 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Availability & Check Outcomes"
          subtitle="2-hour interval uptime % (dashed = collector offline)"
          actions={
            hoveredBar !== null && AVAILABILITY_BARS[hoveredBar] ? (
              <span className="px-2.5 py-1 rounded-[6px] bg-noc-surface border border-noc-border font-mono text-[11.5px] tabular-nums text-noc-text">
                {AVAILABILITY_BARS[hoveredBar].label}:{' '}
                {AVAILABILITY_BARS[hoveredBar].state === 'missing'
                  ? 'Missing Data'
                  : `${AVAILABILITY_BARS[hoveredBar].pct}%`}
              </span>
            ) : undefined
          }
        >
          <svg viewBox="0 0 520 164" className="w-full h-[168px]" role="img" aria-label="Availability check outcome bar chart">
            <line x1="40" y1="20" x2="500" y2="20" stroke="var(--noc-border)" strokeWidth="1" strokeDasharray="3 4" />
            <line x1="40" y1="75" x2="500" y2="75" stroke="var(--noc-border)" strokeWidth="1" strokeDasharray="3 4" />
            <line x1="40" y1="130" x2="500" y2="130" stroke="var(--noc-border)" strokeWidth="1" />
            <text x="34" y="24" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">100%</text>
            <text x="34" y="79" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">95%</text>
            <text x="34" y="134" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">90%</text>

            {AVAILABILITY_BARS.map((b, idx) => {
              const x = 54 + idx * 50;
              const h = b.state === 'missing' ? 86 : Math.max(16, Math.round(((b.pct - 88) / 12) * 108));
              const y = 130 - h;
              const fill =
                b.state === 'missing'
                  ? 'rgba(120, 129, 159, 0.25)'
                  : b.state === 'warn'
                    ? '#FFB020'
                    : '#00D68F';
              return (
                <g
                  key={b.label}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredBar(idx)}
                  onMouseLeave={() => setHoveredBar(null)}
                >
                  <rect
                    x={x}
                    y={y}
                    width="28"
                    height={h}
                    rx="4"
                    fill={fill}
                    stroke={b.state === 'missing' ? '#78819F' : undefined}
                    strokeDasharray={b.state === 'missing' ? '3 2' : undefined}
                    opacity={hoveredBar === null || hoveredBar === idx ? 1 : 0.6}
                  />
                  {(idx === 0 || idx === 3 || idx === 8) && (
                    <text
                      x={x + 14}
                      y="150"
                      textAnchor="middle"
                      fill="var(--noc-text-muted)"
                      className="font-mono text-[11px]"
                    >
                      {b.state === 'missing' ? 'Missing' : b.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </ChartCard>

        <ChartCard
          title="Latency Baseline Trend"
          subtitle="Mean round-trip latency (ms) across recorded monitoring intervals"
        >
          <svg viewBox="0 0 520 164" className="w-full h-[168px]" role="img" aria-label="Availability latency trend chart">
            <defs>
              <linearGradient id="availLatGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6938F5" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#6938F5" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            <line x1="40" y1="20" x2="500" y2="20" stroke="var(--noc-border)" strokeWidth="1" strokeDasharray="3 4" />
            <line x1="40" y1="75" x2="500" y2="75" stroke="var(--noc-border)" strokeWidth="1" strokeDasharray="3 4" />
            <line x1="40" y1="130" x2="500" y2="130" stroke="var(--noc-border)" strokeWidth="1" />
            <text x="34" y="24" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">40ms</text>
            <text x="34" y="79" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">20ms</text>
            <text x="34" y="134" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">0ms</text>
            <path
              d="M 52 104 L 100 102 L 148 98 L 196 106 L 244 88 L 292 68 L 340 92 L 388 96 L 436 100 L 492 94 L 492 130 L 52 130 Z"
              fill="url(#availLatGrad)"
            />
            <polyline
              fill="none"
              stroke="#6938F5"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points="52,104 100,102 148,98 196,106 244,88 292,68 340,92 388,96 436,100 492,94"
            />
            <text x="52" y="150" fill="var(--noc-text-muted)" className="font-mono text-[11px]">00:00</text>
            <text x="272" y="150" textAnchor="middle" fill="var(--noc-text-muted)" className="font-mono text-[11px]">08:00</text>
            <text x="492" y="150" textAnchor="end" fill="var(--noc-text-muted)" className="font-mono text-[11px]">16:00</text>
          </svg>
        </ChartCard>
      </div>

      {/* Availability Records Table */}
      <DataTableContainer
        title="Device Availability Records"
        subtitle="Calculated from recorded SQLite check logs"
      >
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-noc-border bg-noc-surface/40">
              <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                Device
              </th>
              <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                IP Address
              </th>
              <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                Successful
              </th>
              <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                Failed
              </th>
              <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                Availability
              </th>
              <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                Last Checked
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-noc-border-subtle">
            {INITIAL_AVAILABILITY_ROWS.map((row) => (
              <tr key={row.ip} className="hover:bg-noc-surface/50 transition-colors">
                <td className="px-4 py-3 text-[13px] font-medium text-noc-text">
                  {row.hostname}
                </td>
                <td className="px-4 py-3 font-mono text-[12.5px] tabular-nums text-noc-text">
                  {row.ip}
                </td>
                <td className="px-4 py-3 font-mono text-[12.5px] tabular-nums text-noc-text text-right">
                  {row.successful.toLocaleString()}
                </td>
                <td
                  className={`px-4 py-3 font-mono text-[12.5px] tabular-nums text-right ${
                    row.failed > 50 ? 'text-noc-critical' : 'text-noc-text-secondary'
                  }`}
                >
                  {row.failed.toLocaleString()}
                </td>
                <td
                  className={`px-4 py-3 font-mono text-[12.5px] font-semibold tabular-nums text-right ${
                    row.tone === 'warning' ? 'text-noc-warning' : 'text-noc-success'
                  }`}
                >
                  {row.availabilityPct}
                </td>
                <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-noc-text-secondary text-right">
                  {row.lastChecked}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableContainer>
    </div>
  );
}
