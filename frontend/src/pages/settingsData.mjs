export const SETTINGS_STORAGE_KEY = 'network_ping_scanner_noc_v1';

export function normalizeBackendUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.search || url.hash) return null;
    return url.href.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function resolveApiBaseUrl(defaultUrl, storage) {
  try {
    const persistence = storage ?? globalThis.localStorage;
    const saved = persistence?.getItem(SETTINGS_STORAGE_KEY);
    const configured = saved ? JSON.parse(saved)?.settings?.backendUrl : null;
    return normalizeBackendUrl(configured) ?? normalizeBackendUrl(defaultUrl) ?? 'http://127.0.0.1:8000';
  } catch {
    return normalizeBackendUrl(defaultUrl) ?? 'http://127.0.0.1:8000';
  }
}

export function validateSettingsDraft(draft) {
  const errors = {};
  const backendUrl = normalizeBackendUrl(draft.backendUrl);
  if (!backendUrl) errors.backendUrl = 'Enter a valid HTTP or HTTPS backend URL without credentials, query parameters, or a fragment.';

  const numeric = [
    ['defaultTimeoutMs', 100, 10_000, 'Timeout must be an integer from 100 to 10,000 ms.'],
    ['defaultConcurrency', 1, 64, 'Concurrency must be an integer from 1 to 64.'],
    ['pingIntervalSec', 5, 300, 'Monitor interval must be an integer from 5 to 300 seconds.'],
  ];
  for (const [key, min, max, message] of numeric) {
    if (!Number.isInteger(Number(draft[key])) || Number(draft[key]) < min || Number(draft[key]) > max) errors[key] = message;
  }
  return {
    errors,
    settings: Object.keys(errors).length ? null : {
      ...draft,
      backendUrl,
      defaultTimeoutMs: Number(draft.defaultTimeoutMs),
      defaultConcurrency: Number(draft.defaultConcurrency),
      pingIntervalSec: Number(draft.pingIntervalSec),
    },
  };
}

export function monitoringSessionDefaults(settings) {
  return {
    interval_seconds: settings.pingIntervalSec,
    timeout_ms: settings.defaultTimeoutMs,
    concurrency: settings.defaultConcurrency,
  };
}
