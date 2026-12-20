import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  alertDateBounds,
  buildAlertQuery,
  createAlertListController,
  loadDashboardAlerts,
  mergeAlertPage,
  selectAlert,
} from '../src/pages/alertData.mjs';

function event(alert_id, status = 'Active', triggered_at = '2026-12-19T12:00:00Z') {
  return { alert_id, status, triggered_at, severity: 'Critical', description: `Backend event ${alert_id}`, ip_address: '172.3.9.254' };
}

test('alert queries use backend severity, status, type, search and local-calendar date bounds', () => {
  assert.deepEqual(buildAlertQuery('Critical', ' 172.3 ', '2026-12-16'), {
    limit: 50, offset: 0, search: '172.3', severity: 'Critical',
    start_time: new Date(2026, 11, 16).toISOString(),
    end_time: new Date(new Date(2026, 11, 17).getTime() - 1).toISOString().replace(/\.(\d{3})Z$/, '.$1999Z'),
  });
  assert.deepEqual(buildAlertQuery('Active', '', '', 'host_unreachable'), {
    limit: 50, offset: 0, status: 'Active', type: 'host_unreachable',
  });
  assert.deepEqual(buildAlertQuery('Warning', '', '', 'high_latency', 50), {
    limit: 50, offset: 50, severity: 'Warning', type: 'high_latency',
  });
  assert.deepEqual(buildAlertQuery('Acknowledged', '', ''), { limit: 50, offset: 0, status: 'Acknowledged' });
  assert.deepEqual(buildAlertQuery('Resolved', '', ''), { limit: 50, offset: 0, status: 'Resolved' });
  assert.deepEqual(alertDateBounds(''), {});
  assert.equal(Date.parse(alertDateBounds('2026-12-16').end_time) - Date.parse(alertDateBounds('2026-12-16').start_time), 86_399_999);
});

test('selection and pagination helpers stay within backend-filtered alert records', () => {
  const firstPage = [event('a'), event('b')];
  const nextPage = [event('c'), event('b', 'Resolved')];
  assert.equal(selectAlert(firstPage, 'b').alert_id, 'b');
  assert.equal(selectAlert(firstPage, 'seeded-id').alert_id, 'a');
  assert.equal(selectAlert([], 'seeded-id'), null);
  assert.deepEqual(mergeAlertPage(firstPage, nextPage).map((item) => item.alert_id), ['a', 'b', 'c']);
  assert.equal(mergeAlertPage(firstPage, nextPage)[1].status, 'Resolved');
});

test('dashboard alert summary uses persisted summary and newest open plus acknowledged API events', async () => {
  const calls = [];
  const summary = { total: 4, active: 1, open: 1, acknowledged: 1, resolved: 2, critical: 2, warning: 1, info: 1 };
  const api = {
    alertSummary: async () => summary,
    listAlerts: async (params) => {
      calls.push(params);
      return { items: params.status === 'Active' ? [event('older-active', 'Active', '2026-12-19T10:00:00Z')] : [event('newer-ack', 'Acknowledged', '2026-12-19T11:00:00Z')], total: 1, limit: 5, offset: 0, counts: summary };
    },
  };
  const result = await loadDashboardAlerts(api);
  assert.deepEqual(calls.map((call) => call.status), ['Active', 'Acknowledged']);
  assert.equal(result.summary.active + result.summary.acknowledged, 2);
  assert.deepEqual(result.items.map((item) => item.alert_id), ['newer-ack', 'older-active']);
});

test('alert list controller ignores stale responses and supports retry after API failure', async () => {
  let releaseFirst;
  let calls = 0;
  const controller = createAlertListController({
    listAlerts: async () => {
      calls += 1;
      if (calls === 1) return new Promise((resolve) => { releaseFirst = resolve; });
      if (calls === 3) throw new Error('temporary alert API failure');
      return { items: [event('fresh')], total: 1, limit: 50, offset: 0, counts: { total: 1 } };
    },
  });
  const stale = controller.list({ limit: 50, offset: 0 });
  const fresh = await controller.list({ limit: 50, offset: 0 });
  assert.equal(fresh.kind, 'success');
  releaseFirst({ items: [event('old')], total: 1, limit: 50, offset: 0, counts: { total: 1 } });
  assert.deepEqual(await stale, { kind: 'stale' });
  assert.deepEqual(await controller.list({ limit: 50, offset: 0 }), { kind: 'error', message: 'temporary alert API failure' });
  assert.equal((await controller.list({ limit: 50, offset: 0 })).kind, 'success');
});

test('Alerts page and shared client use persisted API data without sample fallbacks', async () => {
  const [page, context, fixtures, client, dashboard] = await Promise.all([
    readFile(new URL('../src/pages/AlertsPage.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/context/NocContext.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/data/mockData.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/api/client.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/DashboardPage.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(page, /createAlertListController\(scannerApi\)/);
  assert.match(page, /controller\.list\(query\)/);
  assert.match(page, /scannerApi\.acknowledgeAlert/);
  assert.match(page, /scannerApi\.resolveAlert/);
  assert.match(page, /await scannerApi\.acknowledgeAlert\(alert\.alert_id\)/);
  assert.match(page, /await scannerApi\.resolveAlert\(alert\.alert_id\)/);
  assert.match(page, /setRefreshVersion\(\(value\) => value \+ 1\)/);
  assert.match(page, /Acknowledged At/);
  assert.match(page, /Resolved At/);
  assert.match(page, /Loading persisted alerts/);
  assert.match(page, /Alert data unavailable/);
  assert.match(page, /No Matching Alert Events/);
  assert.match(page, /Filter alerts by type/);
  assert.match(page, /setAlertType\(''\)/);
  assert.match(page, /host_unreachable/);
  assert.match(page, /high_latency/);
  assert.match(page, /host_recovered/);
  assert.match(page, /latency_recovered/);
  assert.match(page, /selectAlert\(filteredAlerts, selectedId\)/);
  assert.doesNotMatch(page, /SampleDataBadge|INITIAL_ALERTS|useNoc\(\).*alerts/);
  assert.doesNotMatch(context, /INITIAL_ALERTS|acknowledgeAlert|resolveAlert/);
  assert.doesNotMatch(fixtures, /INITIAL_ALERTS|alt-412/);
  assert.match(client, /listAlerts:/);
  assert.match(client, /getAlert:/);
  assert.match(client, /type\?: AlertType/);
  assert.match(client, /alertSummary:/);
  assert.match(dashboard, /data\.alerts\.items/);
  assert.match(dashboard, /Alert data unavailable/);
  assert.match(dashboard, /data\.alerts\.summary\.active} active/);
  assert.match(dashboard, /data\.alerts\.summary\.acknowledged} acknowledged/);
  assert.doesNotMatch(dashboard, /summary\.active \+ data\.alerts\.summary\.acknowledged} active/);
});
