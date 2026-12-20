import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createGlobalSearchController } from '../src/components/globalSearch.mjs';

const device = (index) => ({
  device_id: `device-${index}`,
  ip_address: `172.3.9.${index}`,
  name: `edge-${index}`,
  hostname: null,
  network_ids: [],
});

const network = (index) => ({
  network_id: `network-${index}`,
  name: `Office ${index}`,
  cidr: `172.3.${index}.0/24`,
});

function stubApi(overrides = {}) {
  const calls = { devices: [], networks: [] };
  const api = {
    listDevices: async (params) => {
      calls.devices.push(params);
      return { items: Array.from({ length: 5 }, (_, index) => device(index + 1)), total: 5, limit: 100, offset: 0 };
    },
    listNetworks: async (search) => {
      calls.networks.push(search);
      return { items: Array.from({ length: 4 }, (_, index) => network(index + 1)), total: 4 };
    },
    ...overrides,
  };
  return { api, calls };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

test('search queries actual device and network APIs and reports capped result counts', async () => {
  const { api, calls } = stubApi({
    listDevices: async (params) => {
      calls.devices.push(params);
      return { items: Array.from({ length: 100 }, (_, index) => device(index + 1)), total: 250, limit: 100, offset: 0 };
    },
  });
  const controller = createGlobalSearchController(api);
  const result = await controller.search(' edge ');

  assert.equal(result.kind, 'success');
  assert.deepEqual(calls.devices, [{ search: 'edge', sort_by: 'last_seen', sort_order: 'desc', limit: 100, offset: 0 }]);
  assert.deepEqual(calls.networks, ['edge']);
  assert.deepEqual(result.devices.map((item) => item.device_id), ['device-1', 'device-2', 'device-3', 'device-4']);
  assert.equal(result.deviceTotal, 250);
  assert.deepEqual(result.networks.map((item) => item.network_id), ['network-1', 'network-2', 'network-3']);
  assert.equal(result.networkTotal, 4);
});

test('empty query avoids API calls and empty API responses remain no results', async () => {
  const { api, calls } = stubApi({
    listDevices: async (params) => { calls.devices.push(params); return { items: [], total: 0, limit: 100, offset: 0 }; },
    listNetworks: async (search) => { calls.networks.push(search); return { items: [], total: 0 }; },
  });
  const controller = createGlobalSearchController(api);
  assert.deepEqual(await controller.search('   '), { kind: 'empty' });
  assert.deepEqual(calls, { devices: [], networks: [] });
  const result = await controller.search('missing');
  assert.equal(result.kind, 'success');
  assert.deepEqual(result.devices, []);
  assert.equal(result.deviceTotal, 0);
  assert.deepEqual(result.networks, []);
  assert.equal(result.networkTotal, 0);
});

test('API failure is explicit and a subsequent retry can return live results', async () => {
  let shouldFail = true;
  const { api } = stubApi({
    listDevices: async () => {
      if (shouldFail) throw new Error('inventory unavailable');
      return { items: [device(8)], total: 1, limit: 100, offset: 0 };
    },
  });
  const controller = createGlobalSearchController(api);
  assert.deepEqual(await controller.search('edge-8'), { kind: 'error', message: 'inventory unavailable' });
  shouldFail = false;
  const retried = await controller.search('edge-8');
  assert.equal(retried.kind, 'success');
  assert.equal(retried.devices[0].device_id, 'device-8');
});

test('newer queries supersede unresolved responses from older queries', async () => {
  const oldDevices = deferred();
  const oldNetworks = deferred();
  const newDevices = deferred();
  const newNetworks = deferred();
  const api = {
    listDevices: ({ search }) => search === 'old' ? oldDevices.promise : newDevices.promise,
    listNetworks: (search) => search === 'old' ? oldNetworks.promise : newNetworks.promise,
  };
  const controller = createGlobalSearchController(api);
  const oldRequest = controller.search('old');
  const newRequest = controller.search('new');
  newDevices.resolve({ items: [device(2)], total: 1, limit: 100, offset: 0 });
  newNetworks.resolve({ items: [network(2)], total: 1 });
  assert.equal((await newRequest).kind, 'success');
  oldDevices.resolve({ items: [device(1)], total: 1, limit: 100, offset: 0 });
  oldNetworks.resolve({ items: [network(1)], total: 1 });
  assert.deepEqual(await oldRequest, { kind: 'stale' });
});

test('Layout exposes loading, empty, no-results, retry, and paginated view-all states without context fixtures', async () => {
  const [layout, context, devicesPage, networksPage] = await Promise.all([
    readFile(new URL('../src/components/Layout.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/context/NocContext.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/DevicesPage.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/NetworksPage.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(layout, /scannerApi/);
  assert.match(layout, /createGlobalSearchController/);
  assert.doesNotMatch(layout, /devices\.filter|networks\.filter/);
  assert.match(layout, /Searching backend inventory/);
  assert.match(layout, /No matching devices or configured networks found/);
  assert.match(layout, /Search is unavailable/);
  assert.match(layout, /onClick=\{\(\) => setSearchAttempt/);
  assert.match(layout, /View all \{quickResults\.deviceTotal\} device matches/);
  assert.match(layout, /View all \{quickResults\.networkTotal\} network matches/);
  assert.match(layout, /maxLength=\{120\}/);
  assert.match(layout, /controller\.cancel\(\)/);
  assert.match(layout, /document\.activeElement !== searchInputRef\.current/);
  assert.match(context, /deviceSearchQuery/);
  assert.match(context, /networkSearchQuery/);
  assert.match(devicesPage, /setDeviceSearchQuery\(''\)/);
  assert.match(devicesPage, /setSelectedDeviceId\(chosen\?\.device_id/);
  assert.match(devicesPage, /limit: pageSize, offset: \(page - 1\) \* pageSize/);
  assert.match(networksPage, /setNetworkSearchQuery\(''\)/);
  assert.match(networksPage, /setSelectedNetworkId\(network\.network_id\)/);
  assert.match(networksPage, /aria-selected=\{selected\}/);
});

test('selecting a result routes by its actual IP or network ID', async () => {
  const layout = await readFile(new URL('../src/components/Layout.tsx', import.meta.url), 'utf8');
  assert.match(layout, /setSelectedDeviceIp\(d\.ip_address\)/);
  assert.match(layout, /setDeviceSearchQuery\(d\.ip_address\)/);
  assert.match(layout, /setSelectedNetworkId\(n\.network_id\)/);
  assert.match(layout, /setNetworkSearchQuery\(n\.name\)/);
  assert.match(layout, /navigate\('devices'\)/);
  assert.match(layout, /navigate\('networks'\)/);
});
