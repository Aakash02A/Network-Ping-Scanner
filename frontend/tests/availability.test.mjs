import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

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
});
