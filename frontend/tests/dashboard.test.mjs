import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildTrendSeries, loadDashboardData, summarizeAvailability } from '../src/pages/dashboardData.mjs';

const now = new Date('2026-12-19T12:00:00.000Z');
const devices = [
  { device_id: 'd-1', ip_address: '172.3.9.254', observed_status: 'response', last_response_time_ms: 8, networks: [{ cidr: '172.3.9.0/24' }] },
  { device_id: 'd-2', ip_address: '172.3.9.10', observed_status: 'no_response', last_response_time_ms: 10, networks: [] },
];

function apiStub(overrides = {}) {
  const calls = { availability: [], observationRanges: [], alertQueries: [] };
  const api = {
    listDevices: async () => ({ items: devices, total: 2, limit: 100, offset: 0, counts: { total: 2, responding: 1, no_response: 1, probe_error: 0 } }),
    listNetworks: async () => ({ items: [{ network_id: 'n-1', name: 'Office', cidr: '172.3.9.0/24', device_count: 1, devices: [] }], total: 1 }),
    listScans: async () => ({ items: [{ scan_id: 'scan-real-1', target: '172.3.9.0/24', status: 'completed', total_targets: 254, responding_targets: 1, created_at: now.toISOString(), start_time: now.toISOString(), completion_time: now.toISOString() }], total: 1, limit: 5, offset: 0 }),
    monitoringStatus: async () => ({ sessions: [], active_sessions: [{ session_id: 'session-real', status: 'running' }], configured_targets: [], latest_observations: [] }),
    health: async () => ({ status: 'healthy', service: 'network-ping-scanner-backend' }),
    alertSummary: async () => ({ total: 3, active: 1, open: 1, acknowledged: 1, resolved: 1, critical: 1, warning: 1, info: 1 }),
    listAlerts: async (params) => {
      calls.alertQueries.push(params);
      const isOpen = params.status === 'Active';
      return { items: [{ alert_id: isOpen ? 'alert-real-open' : 'alert-real-ack', severity: isOpen ? 'Critical' : 'Warning', status: params.status, description: isOpen ? 'Persisted no response rule' : 'Persisted historical rule', device_name: 'API device', ip_address: isOpen ? '172.3.9.254' : '172.3.9.10', triggered_at: now.toISOString() }], total: 1, limit: 5, offset: 0, counts: { total: 3, active: 1, open: 1, acknowledged: 1, resolved: 1, critical: 1, warning: 1, info: 1 } };
    },
    deviceAvailability: async (id, period) => { calls.availability.push([id, period]); return { device_id: id, period, uptime_seconds: id === 'd-1' ? 80 : 20, confirmed_non_response_seconds: id === 'd-1' ? 20 : 80, unknown_seconds: 0, availability_percentage: id === 'd-1' ? 80 : 20, coverage_percentage: 100 }; },
    listMonitoringObservations: async (params) => {
      calls.observationRanges.push(params);
      return { items: [
        { observation_id: 1, ip_address: '172.3.9.254', outcome: 'response', response_time_ms: 8, observed_at: new Date(now.getTime() - 1000).toISOString() },
        { observation_id: 2, ip_address: '172.3.9.10', outcome: 'no_response', response_time_ms: null, observed_at: new Date(now.getTime() - 500).toISOString() },
      ], total: 2, limit: 100, offset: 0 };
    },
    ...overrides,
  };
  return { api, calls };
}

test('dashboard uses inventory, configured networks, monitoring, availability and persisted scan API responses', async () => {
  const { api, calls } = apiStub();
  const result = await loadDashboardData(api, '2h', now);

  assert.equal(result.inventory.total, 2);
  assert.equal(result.inventory.counts.responding, 1);
  assert.equal(result.inventory.counts.no_response, 1);
  assert.equal(result.networks.total, 1);
  assert.equal(result.activeSessionCount, 1);
  assert.deepEqual(result.alerts.items.map((alert) => alert.alert_id), ['alert-real-open', 'alert-real-ack']);
  assert.equal(result.alerts.summary.active, 1);
  assert.deepEqual(calls.alertQueries.map((query) => query.status), ['Active', 'Acknowledged']);
  assert.equal(result.scans[0].scan_id, 'scan-real-1');
  assert.equal(result.availability.percentage, 50);
  assert.deepEqual(calls.availability, [['d-1', '24h'], ['d-2', '24h']]);
  assert.equal(Date.parse(calls.observationRanges[0].start_time), now.getTime() - 2 * 60 * 60 * 1000);
  assert.equal(result.trends.length, 7);
  assert.equal(result.trends.some((point) => point.latencyMs === 8), true);
});

test('unknown or incomplete availability remains insufficient instead of becoming 100 percent', () => {
  assert.deepEqual(summarizeAvailability([]), { percentage: null, coverage: 0 });
  assert.equal(summarizeAvailability([{ uptime_seconds: 100, confirmed_non_response_seconds: 0, coverage_percentage: 1 }]).percentage, null);
  assert.equal(summarizeAvailability([
    { uptime_seconds: 80, confirmed_non_response_seconds: 20, coverage_percentage: 100 },
    { uptime_seconds: 20, confirmed_non_response_seconds: 80, coverage_percentage: 100 },
  ]).percentage, 50);
});

test('trend values use only observations in the selected range and successful RTT samples', () => {
  const series = buildTrendSeries([
    { ip_address: '172.3.9.1', outcome: 'response', response_time_ms: 10, observed_at: new Date(now.getTime() - 1000).toISOString() },
    { ip_address: '172.3.9.1', outcome: 'no_response', response_time_ms: null, observed_at: new Date(now.getTime() - 900).toISOString() },
    { ip_address: '172.3.9.1', outcome: 'response', response_time_ms: 999, observed_at: new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString() },
  ], '2h', now);
  const populated = series.filter((point) => point.latencyMs !== null);
  assert.deepEqual(populated.map((point) => point.latencyMs), [10]);
  assert.equal(populated[0].hosts, 1);
});

test('empty backend responses remain empty and API errors reject without sample fallback', async () => {
  const empty = apiStub({
    listDevices: async () => ({ items: [], total: 0, limit: 100, offset: 0, counts: { total: 0, responding: 0, no_response: 0, probe_error: 0 } }),
    listNetworks: async () => ({ items: [], total: 0 }),
    listScans: async () => ({ items: [], total: 0, limit: 5, offset: 0 }),
    monitoringStatus: async () => ({ sessions: [], active_sessions: [], configured_targets: [], latest_observations: [] }),
    alertSummary: async () => ({ total: 0, active: 0, open: 0, acknowledged: 0, resolved: 0, critical: 0, warning: 0, info: 0 }),
    listMonitoringObservations: async () => ({ items: [], total: 0, limit: 100, offset: 0 }),
    listAlerts: async () => ({ items: [], total: 0, limit: 5, offset: 0, counts: { total: 0, active: 0, open: 0, acknowledged: 0, resolved: 0, critical: 0, warning: 0, info: 0 } }),
  });
  const emptyResult = await loadDashboardData(empty.api, '24h', now);
  assert.equal(emptyResult.inventory.total, 0);
  assert.equal(emptyResult.networks.total, 0);
  assert.deepEqual(emptyResult.scans, []);
  assert.equal(emptyResult.availability.percentage, null);
  assert.ok(emptyResult.trends.every((point) => point.latencyMs === null && point.hosts === null));
  assert.equal(emptyResult.alerts.summary.total, 0);
  assert.deepEqual(emptyResult.alerts.items, []);

  const failing = apiStub({ listNetworks: async () => { throw new Error('network API unavailable'); } });
  await assert.rejects(loadDashboardData(failing.api, '24h', now), /network API unavailable/);

  const alertFailure = apiStub({ alertSummary: async () => { throw new Error('alert API unavailable'); } });
  const withAlertFailure = await loadDashboardData(alertFailure.api, '24h', now);
  assert.equal(withAlertFailure.alerts.error, 'alert API unavailable');
  assert.deepEqual(withAlertFailure.alerts.items, []);
});

test('operational Dashboard does not import preview fixtures or render a sample badge', async () => {
  const page = await readFile(new URL('../src/pages/DashboardPage.tsx', import.meta.url), 'utf8');
  const client = await readFile(new URL('../src/api/client.ts', import.meta.url), 'utf8');
  assert.match(page, /loadDashboardData\(scannerApi, trendRange\)/);
  assert.doesNotMatch(page, /mockData|SampleDataBadge|TREND_SERIES|142|0\.056/);
  assert.match(client, /listMonitoringObservations/);
  assert.match(page, /data\.alerts\.items/);
  assert.match(page, /Alert data unavailable/);
  assert.doesNotMatch(page, /Alert data is not connected to a backend API/);
});
