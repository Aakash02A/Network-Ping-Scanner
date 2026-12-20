import { loadDashboardAlerts } from './alertData.mjs';

const PAGE_SIZE = 100;
const DEVICE_BATCH_SIZE = 8;
const TREND_POINTS = 7;
const RANGE_MS = { '2h': 2 * 60 * 60 * 1000, '12h': 12 * 60 * 60 * 1000, '24h': 24 * 60 * 60 * 1000 };

async function listAllDevices(api) {
  const first = await api.listDevices({ limit: PAGE_SIZE, offset: 0, sort_by: 'last_seen', sort_order: 'desc' });
  const items = [...first.items];
  for (let offset = items.length; offset < first.total; offset += PAGE_SIZE) {
    const page = await api.listDevices({ limit: PAGE_SIZE, offset, sort_by: 'last_seen', sort_order: 'desc' });
    items.push(...page.items);
  }
  return { items, total: first.total, counts: first.counts };
}

async function listAllObservations(api, start, end) {
  const items = [];
  let offset = 0;
  while (true) {
    const page = await api.listMonitoringObservations({
      start_time: start.toISOString(), end_time: end.toISOString(), limit: PAGE_SIZE, offset,
    });
    items.push(...page.items);
    offset += page.items.length;
    if (offset >= page.total || page.items.length === 0) break;
  }
  return items;
}

export function summarizeAvailability(summaries) {
  if (summaries.length === 0) return { percentage: null, coverage: 0 };
  const uptime = summaries.reduce((total, item) => total + item.uptime_seconds, 0);
  const known = summaries.reduce((total, item) => total + item.uptime_seconds + item.confirmed_non_response_seconds, 0);
  const coverage = summaries.reduce((total, item) => total + item.coverage_percentage, 0) / summaries.length;
  const complete = summaries.every((item) => item.coverage_percentage >= 100);
  return { percentage: complete && known > 0 ? uptime / known * 100 : null, coverage };
}

export function buildTrendSeries(observations, range, now = new Date()) {
  const duration = RANGE_MS[range];
  const end = now.getTime();
  const start = end - duration;
  const span = duration / TREND_POINTS;
  const buckets = Array.from({ length: TREND_POINTS }, (_, index) => ({
    index,
    start: start + index * span,
    end: index === TREND_POINTS - 1 ? end : start + (index + 1) * span,
    observations: [],
  }));
  for (const observation of observations) {
    const timestamp = Date.parse(observation.observed_at);
    if (!Number.isFinite(timestamp) || timestamp < start || timestamp > end) continue;
    const index = Math.min(TREND_POINTS - 1, Math.floor((timestamp - start) / span));
    buckets[index].observations.push(observation);
  }
  return buckets.map((bucket) => {
    const successful = bucket.observations.filter((item) => item.outcome === 'response' && item.response_time_ms !== null);
    const hosts = new Set(bucket.observations.filter((item) => item.outcome === 'response').map((item) => item.ip_address));
    const hasObservations = bucket.observations.length > 0;
    return {
      start: new Date(bucket.start).toISOString(),
      label: new Date(bucket.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      latencyMs: successful.length ? successful.reduce((total, item) => total + item.response_time_ms, 0) / successful.length : null,
      hosts: hasObservations ? hosts.size : null,
    };
  });
}

export async function loadDashboardData(api, range, now = new Date()) {
  const duration = RANGE_MS[range];
  if (!duration) throw new Error(`Unsupported dashboard trend range: ${range}`);
  const end = now;
  const start = new Date(end.getTime() - duration);
  const [inventory, networks, scans, monitoring, health, alertResult] = await Promise.all([
    listAllDevices(api), api.listNetworks(), api.listScans({ limit: 5, offset: 0 }),
    api.monitoringStatus(), api.health(),
    loadDashboardAlerts(api).then((data) => ({ data })).catch((error) => ({
      error: error instanceof Error ? error.message : 'Alert data could not be loaded.',
    })),
  ]);

  const availabilitySummaries = [];
  for (let offset = 0; offset < inventory.items.length; offset += DEVICE_BATCH_SIZE) {
    const batch = inventory.items.slice(offset, offset + DEVICE_BATCH_SIZE);
    availabilitySummaries.push(...await Promise.all(batch.map((device) => api.deviceAvailability(device.device_id, '24h'))));
  }
  const observations = await listAllObservations(api, start, end);
  return {
    inventory,
    networks,
    scans: scans.items,
    activeSessionCount: monitoring.active_sessions.length,
    alerts: alertResult.data ?? { summary: null, items: [], error: alertResult.error },
    health,
    availability: summarizeAvailability(availabilitySummaries),
    trends: buildTrendSeries(observations, range, now),
  };
}
