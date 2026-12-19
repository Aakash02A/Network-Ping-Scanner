import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { aggregateMonitoring, aggregateScans, analyticsWindow, loadAnalyticsData, summarizeAvailability, timeBuckets } from '../src/pages/analyticsData.mjs';

const now = new Date('2026-12-19T12:00:00.000Z');
const start24 = new Date(now.getTime() - 24 * 60 * 60 * 1000);
const inventory = [
  { device_id: 'd1', ip_address: '172.3.9.1', network_ids: ['n1'], networks: [{ network_id: 'n1', name: 'Office', cidr: '172.3.9.0/24' }] },
  { device_id: 'd2', ip_address: '172.3.9.2', network_ids: [], networks: [] },
];
const scans = [
  { scan_id: 'scan-in-range', created_at: new Date(start24.getTime() + 60_000).toISOString(), target: '172.3.9.0/24', status: 'completed' },
  { scan_id: 'scan-old', created_at: new Date(start24.getTime() - 1000).toISOString(), target: '172.3.9.0/24', status: 'completed' },
];
const observations = [
  { observation_id: 1, ip_address: '172.3.9.1', outcome: 'response', response_time_ms: 10, observed_at: new Date(start24.getTime() + 60_000).toISOString() },
  { observation_id: 2, ip_address: '172.3.9.1', outcome: 'no_response', response_time_ms: null, observed_at: new Date(start24.getTime() + 2 * 60 * 60 * 1000).toISOString() },
  { observation_id: 3, ip_address: '172.3.9.2', outcome: 'error', response_time_ms: 900, observed_at: new Date(start24.getTime() + 3 * 60 * 60 * 1000).toISOString() },
  { observation_id: 4, ip_address: '172.3.9.1', outcome: 'response', response_time_ms: 999, observed_at: new Date(start24.getTime() - 10_000).toISOString() },
];

function apiStub(overrides = {}) {
  const calls = { scanPages: [], observationRanges: [], availability: [] };
  const api = {
    listDevices: async () => ({ items: inventory, total: inventory.length, limit: 100, offset: 0, counts: { total: 2, responding: 1, no_response: 1, probe_error: 0 } }),
    listNetworks: async () => ({ items: [{ network_id: 'n1', name: 'Office', cidr: '172.3.9.0/24', device_count: 1, devices: [] }], total: 1 }),
    listScans: async (params) => { calls.scanPages.push(params); return { items: scans, total: scans.length, limit: 100, offset: 0 }; },
    listMonitoringObservations: async (params) => { calls.observationRanges.push(params); return { items: observations.slice(0, 3), total: 3, limit: 100, offset: 0 }; },
    deviceAvailability: async (id, period, range) => { calls.availability.push({ id, period, range }); return { device_id: id, period, start_time: '', end_time: '', uptime_seconds: id === 'd1' ? 80 : 20, confirmed_non_response_seconds: id === 'd1' ? 20 : 80, unknown_seconds: 0, availability_percentage: id === 'd1' ? 80 : 20, coverage_percentage: 100 }; },
    ...overrides,
  };
  return { api, calls };
}

test('monitoring aggregation uses selected observations, successful-only latency, and separate error/no-response outcomes', () => {
  const buckets = timeBuckets(start24, now, '24h');
  const result = aggregateMonitoring(observations, buckets, start24, now);
  assert.equal(result.observationCount, 3);
  assert.equal(result.responseCount, 1);
  assert.equal(result.noResponseCount, 1);
  assert.equal(result.errorCount, 1);
  assert.equal(result.averageLatency, 10);
  assert.equal(result.buckets.some((bucket) => !bucket.hasObservations), true);
  assert.equal(result.buckets.filter((bucket) => bucket.hasObservations).length, 3);
});

test('scan aggregation groups persisted scan creation records and excludes records outside the time range', () => {
  const buckets = timeBuckets(start24, now, '24h');
  const result = aggregateScans(scans, buckets, start24, now);
  assert.equal(result.total, 1);
  assert.equal(result.scans[0].scan_id, 'scan-in-range');
  assert.equal(result.buckets.reduce((sum, bucket) => sum + bucket.scanCount, 0), 1);
});

test('scan and monitoring history loaders honor the existing 100-row pagination contract', async () => {
  const scanOffsets = [];
  const observationOffsets = [];
  const inRange = new Date(now.getTime() - 1000).toISOString();
  const api = {
    listDevices: async () => ({ items: [], total: 0, limit: 100, offset: 0, counts: { total: 0, responding: 0, no_response: 0, probe_error: 0 } }),
    listNetworks: async () => ({ items: [], total: 0 }),
    listScans: async ({ offset, limit }) => { scanOffsets.push(offset); const items = Array.from({ length: Math.min(100, 120 - offset) }, (_, index) => ({ scan_id: `scan-${offset + index}`, created_at: inRange })); return { items, total: 120, limit, offset }; },
    listMonitoringObservations: async ({ offset, limit }) => { observationOffsets.push(offset); const items = Array.from({ length: Math.min(100, 120 - offset) }, (_, index) => ({ observation_id: offset + index, ip_address: '172.3.9.1', outcome: 'response', response_time_ms: 1, observed_at: inRange })); return { items, total: 120, limit, offset }; },
    deviceAvailability: async () => { throw new Error('no devices means no availability requests'); },
  };
  const result = await loadAnalyticsData(api, '24h', undefined, now);
  assert.deepEqual(scanOffsets, [0, 100]);
  assert.deepEqual(observationOffsets, [0, 100]);
  assert.equal(result.scanCount, 120);
  assert.equal(result.monitoring.observationCount, 120);
});

test('availability matches the complete-coverage methodology and preserves insufficient periods', () => {
  const complete = summarizeAvailability([
    { uptime_seconds: 80, confirmed_non_response_seconds: 20, coverage_percentage: 100 },
    { uptime_seconds: 20, confirmed_non_response_seconds: 80, coverage_percentage: 100 },
  ]);
  assert.deepEqual(complete, { percentage: 50, coverage: 100 });
  assert.equal(summarizeAvailability([{ uptime_seconds: 20, confirmed_non_response_seconds: 0, coverage_percentage: 2 }]).percentage, null);
  assert.deepEqual(summarizeAvailability([]), { percentage: null, coverage: 0 });
});

test('preset and custom ranges change actual API time filters and availability queries', async () => {
  const { api, calls } = apiStub();
  const day = await loadAnalyticsData(api, '24h', undefined, now);
  const week = await loadAnalyticsData(api, '7d', undefined, now);
  const custom = { start_time: '2026-12-17T00:00:00.000Z', end_time: '2026-12-19T23:59:59.999Z' };
  await loadAnalyticsData(api, 'custom', custom, now);
  assert.equal(Date.parse(calls.observationRanges[0].start_time), now.getTime() - 24 * 60 * 60 * 1000);
  assert.equal(Date.parse(calls.observationRanges[1].start_time), now.getTime() - 7 * 24 * 60 * 60 * 1000);
  assert.deepEqual(calls.availability.at(-1).range, custom);
  assert.equal(calls.availability.at(-1).period, 'custom');
  assert.equal(day.monitoring.buckets.length, 24);
  assert.equal(week.monitoring.buckets.length, 7);
  assert.notEqual(calls.observationRanges[0].start_time, calls.observationRanges[1].start_time);
  assert.equal(analyticsWindow('custom', custom, now).start.toISOString(), custom.start_time);
});

test('empty backend history stays empty and API failures reject without sample values', async () => {
  const empty = apiStub({
    listDevices: async () => ({ items: [], total: 0, limit: 100, offset: 0, counts: { total: 0, responding: 0, no_response: 0, probe_error: 0 } }),
    listNetworks: async () => ({ items: [], total: 0 }),
    listScans: async () => ({ items: [], total: 0, limit: 100, offset: 0 }),
    listMonitoringObservations: async () => ({ items: [], total: 0, limit: 100, offset: 0 }),
  });
  const result = await loadAnalyticsData(empty.api, '24h', undefined, now);
  assert.equal(result.inventoryCount, 0);
  assert.equal(result.scanCount, 0);
  assert.equal(result.availability.percentage, null);
  assert.equal(result.monitoring.averageLatency, null);
  assert.equal(result.monitoring.observationCount, 0);

  const failure = apiStub({ listMonitoringObservations: async () => { throw new Error('monitoring API unavailable'); } });
  await assert.rejects(loadAnalyticsData(failure.api, '24h', undefined, now), /monitoring API unavailable/);
});

test('Analytics no longer imports demo fixtures and exposes refresh, retry, and superseded-request guards', async () => {
  const page = await readFile(new URL('../src/pages/AnalyticsPage.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /RANGE_DATA|SampleDataBadge|142|99\.4%|14\.8/);
  assert.match(page, /loadAnalyticsData\(scannerApi, range, appliedRange\)/);
  assert.match(page, /requestSequence/);
  assert.match(page, /Retry/);
  assert.match(page, /No monitoring observations in this range/);
});
