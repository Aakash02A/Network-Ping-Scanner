import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { monitoringSessionDefaults, normalizeBackendUrl, resolveApiBaseUrl, SETTINGS_STORAGE_KEY, validateSettingsDraft } from '../src/pages/settingsData.mjs';

const defaults = {
  backendUrl: 'http://127.0.0.1:8000',
  defaultTimeoutMs: 1000,
  defaultConcurrency: 32,
  ptrLookupDefault: true,
  pingIntervalSec: 30,
  degradedThresholdMs: 35,
};

test('backend URLs normalize safely and reject unsupported or credential-bearing URLs', () => {
  assert.equal(normalizeBackendUrl(' https://scanner.example:8443/ '), 'https://scanner.example:8443');
  assert.equal(normalizeBackendUrl('http://scanner.example/api?x=1'), null);
  assert.equal(normalizeBackendUrl('ftp://scanner.example'), null);
  assert.equal(normalizeBackendUrl('http://user:pass@scanner.example'), null);
  assert.equal(normalizeBackendUrl(''), null);
});

test('shared API base resolves the saved browser setting and safely falls back to the build default', () => {
  const storage = { getItem: (key) => key === SETTINGS_STORAGE_KEY ? JSON.stringify({ settings: { backendUrl: 'http://10.0.0.9:8000/' } }) : null };
  assert.equal(resolveApiBaseUrl('http://127.0.0.1:8000', storage), 'http://10.0.0.9:8000');
  assert.equal(resolveApiBaseUrl('http://127.0.0.1:8000', { getItem: () => '{bad json' }), 'http://127.0.0.1:8000');
});

test('settings validation rejects invalid numbers without silently coercing them', () => {
  const accepted = validateSettingsDraft({ ...defaults, defaultTimeoutMs: 10000, defaultConcurrency: 64, pingIntervalSec: 300 });
  assert.deepEqual(accepted.errors, {});
  assert.equal(accepted.settings.defaultTimeoutMs, 10000);
  for (const patch of [
    { defaultTimeoutMs: 99 }, { defaultTimeoutMs: 10001 }, { defaultTimeoutMs: 1.5 },
    { defaultConcurrency: 0 }, { defaultConcurrency: 65 }, { pingIntervalSec: 4 }, { pingIntervalSec: 301 },
  ]) {
    const result = validateSettingsDraft({ ...defaults, ...patch });
    assert.equal(result.settings, null);
    assert.ok(Object.keys(result.errors).length > 0);
  }
  assert.equal(validateSettingsDraft({ ...defaults, backendUrl: 'file:///tmp/x' }).settings, null);
});

test('monitoring settings feed only newly created sessions', () => {
  assert.deepEqual(monitoringSessionDefaults({ ...defaults, pingIntervalSec: 45, defaultTimeoutMs: 2500, defaultConcurrency: 12 }), {
    interval_seconds: 45, timeout_ms: 2500, concurrency: 12,
  });
});

test('Settings and API client use real connection checks and identify unsupported controls', async () => {
  const [page, client, context, monitor, scanner] = await Promise.all([
    readFile(new URL('../src/pages/SettingsPage.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/api/client.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/context/NocContext.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/LiveMonitorPage.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/NetworkScannerPage.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(client, /currentApiBaseUrl\(\)/);
  assert.match(client, /fetch\(`\$\{baseUrl\}\/api\$\{path\}`/);
  assert.match(page, /scannerApi\.health\(\)/);
  assert.match(page, /Not implemented/);
  assert.match(page, /Monitoring retention is configured by the backend/);
  assert.match(context, /localStorage\.setItem\(STORAGE_KEY, JSON\.stringify\(\{ \.\.\.existing, settings: next \}\)\)/);
  assert.match(context, /document\.documentElement\.classList\.toggle\('dark', theme === 'dark'\)/);
  assert.match(monitor, /monitoringSessionDefaults/);
  assert.match(monitor, /pingIntervalSec:interval/);
  assert.match(scanner, /timeout: timeoutMs, concurrency/);
});
