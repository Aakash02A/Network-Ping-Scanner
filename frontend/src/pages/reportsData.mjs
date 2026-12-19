const PAGE_SIZE = 100;
const DEVICE_BATCH_SIZE = 8;
const RANGE_MS = {
  'Last 24 Hours': 24 * 60 * 60 * 1000,
  'Last 7 Days': 7 * 24 * 60 * 60 * 1000,
  'Last 30 Days': 30 * 24 * 60 * 60 * 1000,
};

export function reportWindow(label, now = new Date()) {
  const duration = RANGE_MS[label];
  if (!duration) throw new Error('Choose a supported report date range.');
  return { start: new Date(now.getTime() - duration), end: new Date(now) };
}

export function exportReportCsv(report) {
  const escape = (value) => {
    const text = value === null || value === undefined ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const header = ['Report Name', 'Type', 'Network', 'Generated At (UTC)', 'Date Range', 'Start (UTC)', 'End (UTC)', 'Summary / Result', 'Target / Device'];
  const rows = [[report.name, report.type, report.network, report.generatedAt, report.dateRange, report.startTime, report.endTime,
    `Hosts ${report.hostsSummary}; avg RTT ${report.avgRtt}; availability ${report.availability}; coverage ${report.coverage}; responses ${report.successfulCount}; no response ${report.noResponseCount}; errors ${report.errorCount}; scans ${report.scanCount}`, 'Summary']];
  if (report.detailsIncluded) {
    for (const row of report.rows) rows.push([report.name, report.type, report.network, report.generatedAt, report.dateRange, report.startTime, report.endTime,
      `${row.result}${row.latency ? `; ${row.latency}` : ''}`, `${row.target} · ${row.label}`]);
  }
  return [header, ...rows].map((row) => row.map(escape).join(',')).join('\n');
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
  let total = 0;
  for (let offset = 0; ; ) {
    const page = await api.listMonitoringObservations({
      start_time: start.toISOString(), end_time: end.toISOString(), limit: PAGE_SIZE, offset,
    });
    total = page.total;
    items.push(...page.items);
    offset += page.items.length;
    if (offset >= total || page.items.length === 0) break;
  }
  return { items, total };
}

function within(value, start, end) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp >= start.getTime() && timestamp <= end.getTime();
}

function summarizeAvailability(summaries) {
  if (!summaries.length) return { percentage: null, coverage: 0, uptimeSeconds: 0, downtimeSeconds: 0 };
  const uptimeSeconds = summaries.reduce((sum, item) => sum + item.uptime_seconds, 0);
  const downtimeSeconds = summaries.reduce((sum, item) => sum + item.confirmed_non_response_seconds, 0);
  const knownSeconds = uptimeSeconds + downtimeSeconds;
  const coverage = summaries.reduce((sum, item) => sum + item.coverage_percentage, 0) / summaries.length;
  const complete = summaries.every((item) => item.coverage_percentage >= 100);
  return {
    percentage: complete && knownSeconds > 0 ? uptimeSeconds / knownSeconds * 100 : null,
    coverage,
    uptimeSeconds,
    downtimeSeconds,
  };
}

function scanBelongsToNetwork(scan, network, devices) {
  if (!network) return true;
  if (scan.target === network.cidr) return true;
  const ips = new Set(devices.map((device) => device.ip_address));
  return ips.has(scan.target);
}

export async function generateReportData(api, { type, networkId, dateRange, includeDetails }, now = new Date()) {
  const { start, end } = reportWindow(dateRange, now);
  const [inventory, networkResponse, scanHistory] = await Promise.all([
    allDevices(api), api.listNetworks(), allScans(api),
  ]);
  const network = networkId ? networkResponse.items.find((item) => item.network_id === networkId) : null;
  if (networkId && !network) throw new Error('The selected network is no longer available. Refresh and try again.');

  const associatedDevices = network
    ? inventory.items.filter((device) => device.network_ids.includes(network.network_id))
    : inventory.items;
  const selectedDevices = type === 'Inventory' || type === 'Discovery'
    ? associatedDevices.filter((device) => within(device.first_seen, start, end))
    : associatedDevices;
  const inRangeScans = scanHistory.items.filter((scan) => within(scan.created_at, start, end)
    && scanBelongsToNetwork(scan, network, associatedDevices));

  const observations = type === 'Availability' ? await allObservations(api, start, end) : { items: [], total: 0 };
  const deviceIds = new Set(associatedDevices.map((device) => device.device_id));
  const selectedObservations = observations.items.filter((item) => item.device_id && deviceIds.has(item.device_id));
  const successful = selectedObservations.filter((item) => item.outcome === 'response');
  const failed = selectedObservations.filter((item) => item.outcome === 'no_response');
  const errors = selectedObservations.filter((item) => item.outcome === 'error');
  const latencies = successful.map((item) => item.response_time_ms).filter((value) => Number.isFinite(value));
  const latestLatencies = selectedDevices.map((device) => device.last_response_time_ms).filter((value) => Number.isFinite(value));
  const averageLatency = latencies.length ? latencies.reduce((sum, value) => sum + value, 0) / latencies.length
    : type === 'Inventory' && latestLatencies.length ? latestLatencies.reduce((sum, value) => sum + value, 0) / latestLatencies.length : null;

  const availabilitySummaries = [];
  if (type === 'Availability') {
    for (let offset = 0; offset < associatedDevices.length; offset += DEVICE_BATCH_SIZE) {
      const batch = associatedDevices.slice(offset, offset + DEVICE_BATCH_SIZE);
      availabilitySummaries.push(...await Promise.all(batch.map((device) => api.deviceAvailability(
        device.device_id, 'custom', { start_time: start.toISOString(), end_time: end.toISOString() },
      ))));
    }
  }
  const availability = summarizeAvailability(availabilitySummaries);

  let rows;
  if (type === 'Scan History') {
    rows = inRangeScans.map((scan) => ({
      target: scan.target,
      label: scan.scan_id,
      result: `${scan.status} · ${scan.responding_targets}/${scan.total_targets} responding`,
      tone: scan.status === 'failed' ? 'warning' : 'normal',
      timestamp: scan.created_at,
    }));
  } else if (type === 'Availability') {
    const summaryById = new Map(availabilitySummaries.map((summary) => [summary.device_id, summary]));
    rows = associatedDevices.map((device) => {
      const deviceObservations = selectedObservations.filter((item) => item.device_id === device.device_id);
      const deviceSuccessful = deviceObservations.filter((item) => item.outcome === 'response');
      const deviceLatencies = deviceSuccessful.map((item) => item.response_time_ms).filter((value) => Number.isFinite(value));
      const summary = summaryById.get(device.device_id);
      return {
        target: device.ip_address,
        label: device.name || device.hostname || device.ip_address,
        result: summary?.availability_percentage === null || !summary || summary.coverage_percentage < 100
          ? 'Insufficient data'
          : `${summary.availability_percentage.toFixed(2)}% availability · ${summary.coverage_percentage.toFixed(2)}% coverage`,
        latency: deviceLatencies.length ? `${(deviceLatencies.reduce((sum, value) => sum + value, 0) / deviceLatencies.length).toFixed(2)} ms` : 'No successful probes',
        tone: summary?.availability_percentage !== null && summary?.availability_percentage !== undefined && summary.availability_percentage < 95 ? 'warning' : 'normal',
        timestamp: device.last_seen,
      };
    });
  } else {
    rows = selectedDevices.map((device) => ({
      target: device.ip_address,
      label: device.name || device.hostname || device.ip_address,
      result: device.observed_status,
      latency: device.last_response_time_ms === null ? 'No successful response' : `${device.last_response_time_ms.toFixed(2)} ms latest response`,
      tone: device.observed_status === 'no_response' ? 'warning' : 'normal',
      timestamp: device.last_seen,
    }));
  }

  const reportRows = includeDetails ? rows : [];
  const generatedAt = now.toISOString();
  return {
    id: `report-${generatedAt}-${Math.random().toString(36).slice(2, 8)}`,
    name: `${network?.name ?? 'All Networks'} ${type}`,
    type,
    network: network ? `${network.name} (${network.cidr})` : 'All configured networks',
    networkId: network?.network_id ?? null,
    dateRange,
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    generatedAt,
    status: 'Ready',
    hostsSummary: String(type === 'Scan History' ? inRangeScans.length : type === 'Discovery' ? selectedDevices.length : selectedDevices.length),
    avgRtt: averageLatency === null ? type === 'Discovery' || type === 'Scan History' ? 'Not included' : 'No successful probes'
      : `${averageLatency.toFixed(2)} ms${type === 'Inventory' ? ' latest' : ''}`,
    availability: type !== 'Availability' ? 'Not included' : availability.percentage === null ? 'Insufficient data' : `${availability.percentage.toFixed(2)}%`,
    coverage: type === 'Availability' ? `${availability.coverage.toFixed(2)}%` : 'Not included',
    uptimeSeconds: type === 'Availability' ? availability.uptimeSeconds : null,
    downtimeSeconds: type === 'Availability' ? availability.downtimeSeconds : null,
    successfulCount: successful.length,
    noResponseCount: failed.length,
    errorCount: errors.length,
    scanCount: inRangeScans.length,
    inventoryTotal: inventory.total,
    retainedScanTotal: scanHistory.total,
    rows: reportRows,
    detailsIncluded: includeDetails,
    recordCount: rows.length,
  };
}
