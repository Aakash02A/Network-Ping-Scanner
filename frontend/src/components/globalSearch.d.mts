import type { InventoryDevice, InventoryNetwork } from '../api/client';

export const GLOBAL_SEARCH_DEVICE_PAGE_SIZE: number;
export const GLOBAL_SEARCH_DEVICE_RESULT_LIMIT: number;
export const GLOBAL_SEARCH_NETWORK_RESULT_LIMIT: number;

export type GlobalSearchOutcome =
  | { kind: 'empty' }
  | { kind: 'stale' }
  | {
      kind: 'success';
      devices: InventoryDevice[];
      deviceTotal: number;
      networks: InventoryNetwork[];
      networkTotal: number;
    }
  | { kind: 'error'; message: string };

export function createGlobalSearchController(api: {
  listDevices: (params: {
    search: string;
    sort_by: 'last_seen';
    sort_order: 'desc';
    limit: number;
    offset: number;
  }) => Promise<{ items: InventoryDevice[]; total: number }>;
  listNetworks: (search?: string) => Promise<{ items: InventoryNetwork[]; total: number }>;
}): {
  cancel: () => void;
  search: (value: string) => Promise<GlobalSearchOutcome>;
};
