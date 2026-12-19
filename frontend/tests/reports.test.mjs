import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { exportReportCsv, generateReportData, reportWindow } from '../src/pages/reportsData.mjs';

const now = new Date('2026-12-19T12:00:00.000Z');
const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
const devices = [
  { device_id: 'd1', ip_address: '172.3.9.1', name: 'edge-one', hostname: 'edge-one.local', first_seen: '2026-12-15T10:00:00.000Z', last_seen: '2026-12-19T11:00:00.000Z', last_response_time_ms: 12, observed_status: 'response', network_ids: ['n1'] },
  { device_id: 'd2', ip_address: '172.3.9.2', name: null, hostname: null, first_seen: '2026-12-18T10:00:00.000Z', last_seen: '2026-12-19T11:00:00.000Z', last_response_time_ms: null, observed_status: 'no_response', network_ids: ['n2'] },
  { device_id: 'd3', ip_address: '172.3.9.3', name: null, hostname: null, first_seen: '2026-11-18T10:00:00.000Z', last_seen: '2026-12-19T11:00:00.000Z', last_response_time_ms: 44, observed_status: 'response', network_ids: [] },
];
const networks = [
  { network_id: 'n1', name: 'Office', cidr: '172.3.9.0/24', device_count: 1, devices: [] },
  { network_id: 'n2', name: 'Lab', cidr: '172.3.9.0/25', device_count: 1, devices: [] },
  { network_id: 'n-empty', name: 'Empty', cidr: '10.20.0.0/24', device_count: 0, devices: [] },
];
const scans = [
  { scan_id: 's-new', target: '172.3.9.0/24', status: 'completed', total_targets: 4, responding_targets: 2, created_at: '2026-12-18T12:00:00.000Z' },
  { scan_id: 's-other', target: '10.20.0.0/24', status: 'completed', total_targets: 4, responding_targets: 4, created_at: '2026-12-18T12:00:00.000Z' },
  { scan_id: 's-old', target: '172.3.9.0/24', status: 'completed', total_targets: 4, responding_targets: 3, created_at: '2026-12-01T12:00:00.000Z' },
];
const observations = [
  { observation_id: 1, device_id: 'd1', ip_address: '172.3.9.1', outcome: 'response', response_time_ms: 12, observed_at: '2026-12-18T12:00:00.000Z' },
  { observation_id: 2, device_id: 'd1', ip_address: '172.3.9.1', outcome: 'no_response', response_time_ms: null, observed_at: '2026-12-18T12:01:00.000Z' },
  { observation_id: 3, device_id: 'd1', ip_address: '172.3.9.1', outcome: 'error', response_time_ms: 999, observed_at: '2026-12-18T12:02:00.000Z' },
];

function stubApi(overrides = {}) {
  const calls = { devices: [], scans: [], observations: [], availability: [] };
  const api = {
    listDevices: async (params) => { calls.devices.push(params); return { items: devices, total: devices.length }; },
    listNetworks: async () => ({ items: networks, total: networks.length }),
    listScans: async (params) => { calls.scans.push(params); return { items: scans, total: scans.length }; },
    listMonitoringObservations: async (params) => { calls.observations.push(params); return { items: observations, total: observations.length }; },
    deviceAvailability: async (id, period, range) => {
      calls.availability.push({ id, period, range });
      return { device_id: id, period, start_time: range.start_time, end_time: range.end_time, uptime_seconds: id === 'd1' ? 80 : 0, confirmed_non_response_seconds: id === 'd1' ? 20 : 0, unknown_seconds: 0, availability_percentage: id === 'd1' ? 80 : null, coverage_percentage: id === 'd1' ? 100 : 0 };
    },
    ...overrides,
  };
  return { api, calls };
}

test('date range is an exact rolling window and API queries use those boundaries', async () => {
  const { api, calls } = stubApi();
  const range = reportWindow('Last 7 Days', now);
  assert.equal(range.start.toISOString(), start.toISOString());
  const report = await generateReportData(api, { type: 'Availability', networkId: '', dateRange: 'Last 7 Days', includeDetails: true }, now);
  assert.equal(Date.parse(calls.observations[0].start_time), start.getTime());
  assert.equal(Date.parse(calls.observations[0].end_time), now.getTime());
  assert.equal(calls.availability.length, devices.length);
  assert.ok(calls.availability.every((call) => call.period === 'custom' && call.range.start_time === report.startTime && call.range.end_time === report.endTime));
});

test('network filter uses inventory associations and an empty network remains empty', async () => {
  const { api } = stubApi();
  const selected = await generateReportData(api, { type: 'Inventory', networkId: 'n1', dateRange: 'Last 7 Days', includeDetails: true }, now);
  assert.deepEqual(selected.rows.map((row) => row.target), ['172.3.9.1']);
  const empty = await generateReportData(api, { type: 'Inventory', networkId: 'n-empty', dateRange: 'Last 7 Days', includeDetails: true }, now);
  assert.equal(empty.rows.length, 0);
  assert.equal(empty.hostsSummary, '0');
  assert.equal(empty.recordCount, 0);
});

test('date filtering excludes old inventory and scan records and does not borrow another network scans', async () => {
  const { api } = stubApi();
  const inventory = await generateReportData(api, { type: 'Inventory', networkId: '', dateRange: 'Last 7 Days', includeDetails: true }, now);
  assert.equal(inventory.rows.some((row) => row.target === '172.3.9.3'), false);
  const history = await generateReportData(api, { type: 'Scan History', networkId: 'n1', dateRange: 'Last 7 Days', includeDetails: true }, now);
  assert.deepEqual(history.rows.map((row) => row.label), ['s-new']);
  assert.deepEqual(history.rows.map((row) => row.target), ['172.3.9.0/24']);
});

test('availability uses actual observations, successful-only latency and backend coverage methodology', async () => {
  const { api } = stubApi();
  const report = await generateReportData(api, { type: 'Availability', networkId: 'n1', dateRange: 'Last 7 Days', includeDetails: true }, now);
  assert.equal(report.successfulCount, 1);
  assert.equal(report.noResponseCount, 1);
  assert.equal(report.errorCount, 1);
  assert.equal(report.avgRtt, '12.00 ms');
  assert.equal(report.availability, '80.00%');
  assert.match(report.rows[0].result, /80\.00% availability/);
  const noCoverage = await generateReportData(api, { type: 'Availability', networkId: 'n2', dateRange: 'Last 7 Days', includeDetails: true }, now);
  assert.equal(noCoverage.availability, 'Insufficient data');
  assert.equal(noCoverage.rows[0].result, 'Insufficient data');
});

test('per-device known-time percentages are withheld when monitoring coverage is partial', async () => {
  const { api } = stubApi({
    deviceAvailability: async (id) => ({ device_id: id, period: 'custom', start_time: '', end_time: '', uptime_seconds: 1, confirmed_non_response_seconds: 0, unknown_seconds: 86399, availability_percentage: 100, coverage_percentage: 0.01 }),
  });
  const report = await generateReportData(api, { type: 'Availability', networkId: 'n1', dateRange: 'Last 24 Hours', includeDetails: true }, now);
  assert.equal(report.availability, 'Insufficient data');
  assert.equal(report.rows[0].result, 'Insufficient data');
});

test('API failures reject report generation instead of creating fallback records', async () => {
  const { api } = stubApi({ listDevices: async () => { throw new Error('inventory unavailable'); } });
  await assert.rejects(generateReportData(api, { type: 'Inventory', networkId: '', dateRange: 'Last 7 Days', includeDetails: true }, now), /inventory unavailable/);
});

test('CSV export carries the same generated parameters, summary and visible rows; empty reports stay empty', async () => {
  const { api } = stubApi();
  const report = await generateReportData(api, { type: 'Inventory', networkId: 'n1', dateRange: 'Last 7 Days', includeDetails: true }, now);
  const csv = exportReportCsv(report);
  assert.match(csv, /Office \(172\.3\.9\.0\/24\)/);
  assert.match(csv, /2026-12-12T12:00:00\.000Z/);
  assert.match(csv, /edge-one/);
  assert.match(JSON.stringify(report), /edge-one/);
  const empty = await generateReportData(api, { type: 'Inventory', networkId: 'n-empty', dateRange: 'Last 7 Days', includeDetails: true }, now);
  const emptyCsv = exportReportCsv(empty);
  assert.match(emptyCsv, /Summary/);
  assert.doesNotMatch(emptyCsv, /172\.3\.9\.[123]/);
});

test('Reports page uses backend responses and has explicit loading, error, retry, and empty states', async () => {
  const page = await readFile(new URL('../src/pages/ReportsPage.tsx', import.meta.url), 'utf8');
  const fixtures = await readFile(new URL('../src/data/mockData.ts', import.meta.url), 'utf8');
  const context = await readFile(new URL('../src/context/NocContext.tsx', import.meta.url), 'utf8');
  assert.match(page, /generateReportData\(scannerApi/);
  assert.match(page, /ErrorState/);
  assert.match(page, /LoadingState/);
  assert.match(page, /No Report Generated/);
  assert.doesNotMatch(page, /SampleDataBadge|INITIAL_REPORTS|INITIAL_DEVICES/);
  assert.doesNotMatch(fixtures, /INITIAL_REPORTS|98\.7%|Office Core Discovery/);
  assert.doesNotMatch(context, /INITIAL_REPORTS|addReport|ReportRecord/);
});
