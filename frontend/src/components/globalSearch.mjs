export const GLOBAL_SEARCH_DEVICE_PAGE_SIZE = 100;
export const GLOBAL_SEARCH_DEVICE_RESULT_LIMIT = 4;
export const GLOBAL_SEARCH_NETWORK_RESULT_LIMIT = 3;

export function createGlobalSearchController(api) {
  let currentRequest = 0;

  return {
    cancel() {
      currentRequest += 1;
    },

    async search(value) {
      const query = value.trim();
      const requestId = ++currentRequest;
      if (!query) return { kind: 'empty' };

      try {
        const [deviceResponse, networkResponse] = await Promise.all([
          api.listDevices({
            search: query,
            sort_by: 'last_seen',
            sort_order: 'desc',
            limit: GLOBAL_SEARCH_DEVICE_PAGE_SIZE,
            offset: 0,
          }),
          api.listNetworks(query),
        ]);

        if (requestId !== currentRequest) return { kind: 'stale' };
        return {
          kind: 'success',
          devices: deviceResponse.items.slice(0, GLOBAL_SEARCH_DEVICE_RESULT_LIMIT),
          deviceTotal: deviceResponse.total,
          networks: networkResponse.items.slice(0, GLOBAL_SEARCH_NETWORK_RESULT_LIMIT),
          networkTotal: networkResponse.total,
        };
      } catch (cause) {
        if (requestId !== currentRequest) return { kind: 'stale' };
        return {
          kind: 'error',
          message: cause instanceof Error ? cause.message : 'Unable to search backend inventory.',
        };
      }
    },
  };
}
