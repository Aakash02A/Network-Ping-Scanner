import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const page = await readFile(new URL('../src/pages/LiveMonitorPage.tsx', import.meta.url), 'utf8');
const api = await readFile(new URL('../src/api/client.ts', import.meta.url), 'utf8');

test('Live Monitor binds session data to a current request and clears stale values on failure', () => {
  assert.match(page, /const refreshSequence=useRef\(0\)/);
  assert.match(page, /sequence!==refreshSequence\.current/);
  assert.match(page, /setTargets\(\[\]\);setObservations\(\[\]\);setLatestObservations\(\[\]\)/);
  assert.match(page, /setSessions\(\[\]\); setDevices\(\[\]\); setSessionId\(''\);/);
});

test('session changes clear prior observations and immediately fetch the selected session', () => {
  assert.match(page, /onChange=\{e=>\{const id=e\.target\.value;setSessionId\(id\);setTargets\(\[\]\);setObservations\(\[\]\);setLatestObservations\(\[\]\);setLoading\(true\);void refresh\(id\);\}\}/);
});

test('create refreshes the newly returned session and metrics use per-target backend status', () => {
  assert.match(page, /'session_id' in result\?String\(result\.session_id\)/);
  assert.match(page, /scannerApi\.monitoringStatus\(\)/);
  assert.match(page, /latestObservations\)if\(o\.target_id/);
  assert.match(api, /monitoringStatus: \(\) => request<MonitoringStatusResponse>\('\/monitoring\/status'\)/);
});

test('latest RTT and its timestamp come from the same successful observation', () => {
  assert.match(page, /const latestSuccessful=successfulObservations\[0\]/);
  assert.match(page, /fmt\(latestSuccessful\?\.observed_at\)/);
});
