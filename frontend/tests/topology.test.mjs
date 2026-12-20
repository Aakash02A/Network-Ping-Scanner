import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { devicesForNetwork, loadTopologyData } from '../src/pages/topologyData.mjs';

const networks = [
  { network_id: 'net-a', name: 'Office', cidr: '10.10.0.0/24', device_count: 2, devices: [] },
  { network_id: 'net-b', name: 'Lab', cidr: '10.20.0.0/24', device_count: 1, devices: [] },
  { network_id: 'net-empty', name: 'Empty', cidr: '10.30.0.0/24', device_count: 0, devices: [] },
];

const device = (id, networkIds) => ({
  device_id: id,
  ip_address: `10.0.0.${id}`,
  name: `Device ${id}`,
  network_ids: networkIds,
  networks: [],
});

test('loads configured networks and all paginated backend devices', async () => {
  const records = Array.from({ length: 101 }, (_, index) => device(index + 1, index === 0 ? ['net-a'] : ['net-b']));
  const calls = [];
  const api = {
    listNetworks: async () => ({ items: networks, total: networks.length }),
    listDevices: async (params) => {
      calls.push(params);
      return { items: records.slice(params.offset, params.offset + params.limit), total: records.length, limit: params.limit, offset: params.offset };
    },
  };

  const result = await loadTopologyData(api);

  assert.deepEqual(result.networks, networks);
  assert.equal(result.devices.length, 101);
  assert.deepEqual(calls, [
    { sort_by: 'first_seen', sort_order: 'asc', limit: 100, offset: 0 },
    { sort_by: 'first_seen', sort_order: 'asc', limit: 100, offset: 100 },
  ]);
});

test('network switching selects only devices with the matching persisted association', () => {
  const inventory = [
    device('1', ['net-a']),
    device('2', ['net-a', 'net-b']),
    device('3', ['net-b']),
    device('4', []),
  ];

  assert.deepEqual(devicesForNetwork(inventory, 'net-a').map((item) => item.device_id), ['1', '2']);
  assert.deepEqual(devicesForNetwork(inventory, 'net-b').map((item) => item.device_id), ['2', '3']);
  assert.deepEqual(devicesForNetwork(inventory, 'net-empty'), []);
  assert.deepEqual(devicesForNetwork(inventory, ''), []);
});

test('API errors reject instead of producing fallback networks or devices and a retry can load current data', async () => {
  let failed = true;
  const api = {
    listNetworks: async () => {
      if (failed) throw new Error('network API unavailable');
      return { items: networks, total: networks.length };
    },
    listDevices: async () => ({ items: [device('7', ['net-a'])], total: 1, limit: 100, offset: 0 }),
  };

  await assert.rejects(loadTopologyData(api), /network API unavailable/);
  failed = false;
  const retried = await loadTopologyData(api);
  assert.equal(retried.devices[0].device_id, '7');
  assert.equal(retried.networks[0].network_id, 'net-a');
});

test('Topology page uses backend state and renders loading, error, configured-network, and no-association states without prototypes', async () => {
  const page = await readFile(new URL('../src/pages/TopologyPage.tsx', import.meta.url), 'utf8');
  assert.match(page, /scannerApi\.listNetworks|loadTopologyData\(scannerApi\)/);
  assert.match(page, /devicesForNetwork\(data\?\.devices \?\? \[\], selectedNetwork\?\.network_id \?\? ''\)/);
  assert.match(page, /<LoadingState/);
  assert.match(page, /<ErrorState/);
  assert.match(page, /Retry/);
  assert.match(page, /No configured networks/);
  assert.match(page, /No associated devices/);
  assert.match(page, /aria-pressed=\{selected\}/);
  assert.match(page, /configured network associations/);
  assert.match(page, /const \{ navigate, setSelectedDeviceIp, launchScanForTarget \} = useNoc\(\)/);
  assert.doesNotMatch(page, /const \{[^}]*\bdevices\b[^}]*\bnetworks\b|INITIAL_DEVICES|INITIAL_NETWORKS|SampleDataBadge|Subnet Gateway|<line\b|192\.168\.1\./);
  assert.doesNotMatch(page, /matched\.length\s*>\s*0\s*\?\s*matched\s*:/);
});
