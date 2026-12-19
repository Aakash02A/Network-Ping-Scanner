import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { aggregateHistoryBuckets, periodRange } from '../src/pages/availabilityData.mjs';

const page = await readFile(new URL('../src/pages/AvailabilityPage.tsx', import.meta.url), 'utf8');
const api = await readFile(new URL('../src/api/client.ts', import.meta.url), 'utf8');

test('Availability page loads devices, backend summaries, history, and persisted observations', () => {
  assert.match(page, /scannerApi\.listDevices/);
  assert.match(page, /scannerApi\.deviceAvailability\(/);
  assert.match(page, /scannerApi\.deviceAvailabilityHistory\(/);
  assert.match(page, /scannerApi\.deviceMonitoringObservations\(/);
  assert.match(api, /\/monitoring\/devices\/\$\{encodeURIComponent\(deviceId\)\}\/availability/);
  assert.match(api, /\/monitoring\/devices\/\$\{encodeURIComponent\(deviceId\)\}\/observations/);
});

test('Availability page has no preview fixtures and does not hide sparse coverage or API failures', () => {
  assert.doesNotMatch(page, /INITIAL_AVAILABILITY_ROWS|RANGE_METRICS|AVAILABILITY_BARS|SampleDataBadge/);
  assert.match(page, /coverage_percentage >= 100/);
  assert.match(page, /Insufficient data/);
  assert.match(page, /successful observations only/i);
  assert.match(page, /setError\(err instanceof Error/);
  assert.match(page, /setRecords\(\[\]\)/);
  assert.doesNotMatch(page, /setRecords\(loaded\.filter/);
});

test('history buckets combine devices by bucket position when rolling start timestamps differ', () => {
  const point = (start_time, uptime_seconds, unknown_seconds = 0) => ({
    start_time, end_time: start_time, uptime_seconds, confirmed_non_response_seconds: 0,
    unknown_seconds, availability_percentage: uptime_seconds ? 100 : null, coverage_percentage: 100,
  });
  const buckets = aggregateHistoryBuckets([
    { history: { items: [point('2026-02-01T00:00:00Z', 60), point('2026-02-01T01:00:00Z', 0)] } },
    { history: { items: [point('2026-02-01T00:00:00.003Z', 30), point('2026-02-01T01:00:00.003Z', 0, 60)] } },
  ]);
  assert.equal(buckets.length, 2);
  assert.equal(buckets[0].uptime, 90);
  assert.equal(buckets[0].availability, 100);
  assert.equal(buckets[1].availability, null);
});

test('custom dates are converted from local calendar boundaries to UTC instants', () => {
  const range = periodRange('2026-02-01', '2026-02-02');
  assert.equal(range.start_time, new Date('2026-02-01T00:00:00').toISOString());
  assert.equal(range.end_time, new Date('2026-02-02T23:59:59.999').toISOString());
});

test('availability loads inventory devices in bounded batches and ignores superseded requests', () => {
  assert.match(page, /offset \+= 8/);
  assert.match(page, /requestSequence\.current/);
  assert.match(page, /sequence !== requestSequence\.current/);
});
