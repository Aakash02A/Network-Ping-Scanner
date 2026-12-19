const PAGE_SIZE = 100;
const DEVICE_BATCH_SIZE = 8;
const PRESET_MS = { '24h': 24 * 60 * 60 * 1000, '7d': 7 * 24 * 60 * 60 * 1000, '30d': 30 * 24 * 60 * 60 * 1000 };

export function analyticsWindow(range, customRange, now = new Date()) {
  if (range === 'custom') {
    if (!customRange?.start_time || !customRange?.end_time) throw new Error('Apply a valid custom date range to load analytics.');
    const start = new Date(customRange.start_time);
    const end = new Date(customRange.end_time);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      throw new Error('Choose a valid custom range with the start before the end.');
    }
    if (end.getTime() - start.getTime() > 366 * 24 * 60 * 60 * 1000) {
      throw new Error('Availability ranges are limited to 366 days.');
    }
    return { start, end };
  }
  const duration = PRESET_MS[range];
  if (!duration) throw new Error(`Unsupported analytics range: ${range}`);
  return { start: new Date(now.getTime() - duration), end: new Date(now) };
}

export function timeBuckets(start, end, range) {
  const buckets = [];
  if (range === 'custom') {
    let cursor = start.getTime();
    while (cursor < end.getTime()) {
      const date = new Date(cursor);
      let next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
      if (next <= cursor) next = cursor + 24 * 60 * 60 * 1000;
      const bucketEnd = Math.min(next, end.getTime());
      buckets.push({ start: cursor, end: bucketEnd });
      cursor = bucketEnd;
    }
  } else {
    const count = range === '24h' ? 24 : range === '7d' ? 7 : 30;
    const width = (end.getTime() - start.getTime()) / count;
    for (let index = 0; index < count; index += 1) {
      buckets.push({ start: start.getTime() + index * width, end: index === count - 1 ? end.getTime() : start.getTime() + (index + 1) * width });
    }
  }
  return buckets.map((bucket, index) => ({
    ...bucket,
    index,
    label: new Date(bucket.start).toLocaleString([], range === '24h' ? { hour: '2-digit', minute: '2-digit' } : { month: 'short', day: 'numeric' }),
  }));
}

export function aggregateMonitoring(observations, buckets, start, end) {
  const grouped = buckets.map((bucket) => ({ ...bucket, responseCount: 0, noResponseCount: 0, errorCount: 0, latencies: [] }));
  let responseCount = 0;
  let noResponseCount = 0;
  let errorCount = 0;
  const latencies = [];
  for (const observation of observations) {
    const observed = Date.parse(observation.observed_at);
    if (!Number.isFinite(observed) || observed < start.getTime() || observed > end.getTime()) continue;
    let index = grouped.findIndex((bucket, bucketIndex) => observed >= bucket.start && (observed < bucket.end || (bucketIndex === grouped.length - 1 && observed === bucket.end)));
    if (index < 0) continue;
    const bucket = grouped[index];
    if (observation.outcome === 'response') {
      responseCount += 1;
      bucket.responseCount += 1;
      if (observation.response_time_ms !== null && Number.isFinite(observation.response_time_ms)) {
        latencies.push(observation.response_time_ms);
        bucket.latencies.push(observation.response_time_ms);
      }
    } else if (observation.outcome === 'no_response') {
      noResponseCount += 1;
      bucket.noResponseCount += 1;
    } else {
      errorCount += 1;
      bucket.errorCount += 1;
    }
  }
  return {
    responseCount,
    noResponseCount,
    errorCount,
    observationCount: responseCount + noResponseCount + errorCount,
    averageLatency: latencies.length ? latencies.reduce((sum, value) => sum + value, 0) / latencies.length : null,
    buckets: grouped.map(({ latencies: samples, ...bucket }) => ({
      ...bucket,
      latencyMs: samples.length ? samples.reduce((sum, value) => sum + value, 0) / samples.length : null,
      hasObservations: bucket.responseCount + bucket.noResponseCount + bucket.errorCount > 0,
    })),
  };
}

export function aggregateScans(scans, buckets, start, end) {
  const inRange = scans.filter((scan) => {
    const created = Date.parse(scan.created_at);
    return Number.isFinite(created) && created >= start.getTime() && created <= end.getTime();
  });
  const counts = buckets.map(() => 0);
  for (const scan of inRange) {
    const created = Date.parse(scan.created_at);
    const index = buckets.findIndex((bucket, bucketIndex) => created >= bucket.start && (created < bucket.end || (bucketIndex === buckets.length - 1 && created === bucket.end)));
    if (index >= 0) counts[index] += 1;
  }
  return { scans: inRange, total: inRange.length, buckets: buckets.map((bucket, index) => ({ ...bucket, scanCount: counts[index] })) };
}

export function summarizeAvailability(summaries) {
  if (!summaries.length) return { percentage: null, coverage: 0 };
  const uptime = summaries.reduce((sum, item) => sum + item.uptime_seconds, 0);
  const known = summaries.reduce((sum, item) => sum + item.uptime_seconds + item.confirmed_non_response_seconds, 0);
  const coverage = summaries.reduce((sum, item) => sum + item.coverage_percentage, 0) / summaries.length;
  const complete = summaries.every((item) => item.coverage_percentage >= 100);
  return { percentage: complete && known > 0 ? uptime / known * 100 : null, coverage };
}

async function allDevices(api) {
  const first = await api.listDevices({ limit: PAGE_SIZE, offset: 0, sort_by: 'last_seen', sort_order: 'desc' });
  const items = [...first.items];
  for (let offset = items.length; offset < first.total; offset += PAGE_SIZE) {
    const page = await api.listDevices({ limit: PAGE_SIZE, offset, sort_by: 'last_seen', sort_order: 'desc' });
    items.push(...page.items);
  }
  return { items, total: first.total };
}

async function allScans(api) {
  const first = await api.listScans({ limit: PAGE_SIZE, offset: 0 });
  const items = [...first.items];
  for (let offset = items.length; offset < first.total; offset += PAGE_SIZE) {
    const page = await api.listScans({ limit: PAGE_SIZE, offset });
    items.push(...page.items);
  }
  return { items, total: first.total };
}

async function allObservations(api, start, end) {
  const items = [];
  let offset = 0;
  let total = 0;
  while (true) {
    const page = await api.listMonitoringObservations({ start_time: start.toISOString(), end_time: end.toISOString(), limit: PAGE_SIZE, offset });
    total = page.total;
    items.push(...page.items);
    offset += page.items.length;
    if (offset >= total || page.items.length === 0) break;
  }
  return { items, total };
}

export async function loadAnalyticsData(api, range, customRange, now = new Date()) {
  const { start, end } = analyticsWindow(range, customRange, now);
  const buckets = timeBuckets(start, end, range);
  const [inventory, networks, scanHistory, monitoring] = await Promise.all([
    allDevices(api), api.listNetworks(), allScans(api), allObservations(api, start, end),
  ]);
  const period = range === 'custom' ? 'custom' : range;
  const availabilitySummaries = [];
  for (let offset = 0; offset < inventory.items.length; offset += DEVICE_BATCH_SIZE) {
    const batch = inventory.items.slice(offset, offset + DEVICE_BATCH_SIZE);
    availabilitySummaries.push(...await Promise.all(batch.map((device) => api.deviceAvailability(device.device_id, period, period === 'custom' ? { start_time: start.toISOString(), end_time: end.toISOString() } : undefined))));
  }
  const monitoringSummary = aggregateMonitoring(monitoring.items, buckets, start, end);
  const scanSummary = aggregateScans(scanHistory.items, buckets, start, end);
  return {
    start,
    end,
    range,
    inventoryCount: inventory.total,
    devices: inventory.items,
    networks: networks.items,
    unassignedDevices: inventory.items.filter((device) => device.network_ids.length === 0).length,
    scanHistoryCount: scanHistory.total,
    scanLimit: 100,
    scans: scanSummary.scans,
    scanCount: scanSummary.total,
    scanBuckets: scanSummary.buckets,
    monitoring: monitoringSummary,
    availability: summarizeAvailability(availabilitySummaries),
  };
}
