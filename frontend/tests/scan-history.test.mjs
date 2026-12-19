import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { resolveVisibleScanId } from '../src/pages/scanHistorySelection.mjs';

const page = await readFile(new URL('../src/pages/ScanHistoryPage.tsx', import.meta.url), 'utf8');

test('selection stays on the same visible scan when filtering or sorting', () => {
  const scans = ['scan-a', 'scan-b', 'scan-c'];
  const filtered = scans.filter((id) => id !== 'scan-a');
  assert.equal(resolveVisibleScanId(filtered, 'scan-b'), 'scan-b');
  assert.equal(resolveVisibleScanId(filtered, 'scan-a'), 'scan-b');
  assert.equal(resolveVisibleScanId([...filtered].reverse(), 'scan-c'), 'scan-c');
});

test('empty history resolves to no selection', () => {
  assert.equal(resolveVisibleScanId([], 'stale-scan'), '');
});

test('history and details use backend APIs and reject results for another scan', () => {
  assert.match(page, /scannerApi\.listScans/);
  assert.match(page, /scannerApi\.getResults\(activeSelectedId\)/);
  assert.match(page, /response\.scan_id !== activeSelectedId/);
  assert.match(page, /resultsScanId === activeSelectedId/);
});

test('history API failure clears stale scans and exposes the error state', () => {
  assert.match(page, /catch \(cause\)[\s\S]*?setItems\(\[\]\); setTotal\(0\); setSelectedId\(''\)/);
  assert.match(page, /Unable to Load Scan History/);
  assert.match(page, /onClick=\{\(\) => void load\(\)\}/);
});

test('stale history requests cannot replace the newest response', () => {
  assert.match(page, /const loadSequence = useRef\(0\)/);
  assert.match(page, /sequence !== loadSequence\.current/);
});
