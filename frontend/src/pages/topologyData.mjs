const DEVICE_PAGE_SIZE = 100;

const devicePageParams = (offset) => ({
  sort_by: 'first_seen',
  sort_order: 'asc',
  limit: DEVICE_PAGE_SIZE,
  offset,
});

/** Load configured networks and every inventory page so associations are not capped to the network preview. */
export async function loadTopologyData(api) {
  const [networkResponse, firstPage] = await Promise.all([
    api.listNetworks(),
    api.listDevices(devicePageParams(0)),
  ]);

  const networks = networkResponse.items;
  const devices = [...firstPage.items];
  let offset = firstPage.items.length;
  let total = firstPage.total;

  while (offset < total) {
    const page = await api.listDevices(devicePageParams(offset));
    if (page.items.length === 0) {
      throw new Error('The device inventory changed while topology data was loading. Retry to load a consistent result.');
    }
    devices.push(...page.items);
    offset += page.items.length;
    total = page.total;
  }

  const uniqueDevices = [...new Map(devices.map((device) => [device.device_id, device])).values()];
  return { networks, devices: uniqueDevices };
}

/** Network membership comes from the persisted device_networks association returned by the API. */
export function devicesForNetwork(devices, networkId) {
  if (!networkId) return [];
  return devices.filter((device) => device.network_ids.includes(networkId));
}
