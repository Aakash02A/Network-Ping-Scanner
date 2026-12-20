import type { InventoryDevice, InventoryNetwork, scannerApi } from '../api/client';

export interface TopologyData {
  networks: InventoryNetwork[];
  devices: InventoryDevice[];
}

export function loadTopologyData(api: typeof scannerApi): Promise<TopologyData>;
export function devicesForNetwork(devices: InventoryDevice[], networkId: string): InventoryDevice[];
