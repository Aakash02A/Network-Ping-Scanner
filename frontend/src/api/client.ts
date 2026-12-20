import { normalizeBackendUrl, resolveApiBaseUrl } from '../pages/settingsData.mjs';

export interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

export class ApiRequestError extends Error {
  constructor(message: string, public readonly status?: number, public readonly code?: string) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
let runtimeApiBaseUrl: string | null = null;

export function configureApiBaseUrl(value: string): boolean {
  const normalized = normalizeBackendUrl(value);
  if (!normalized) return false;
  runtimeApiBaseUrl = normalized;
  return true;
}

function currentApiBaseUrl(): string {
  return runtimeApiBaseUrl ?? resolveApiBaseUrl(API_BASE_URL);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = currentApiBaseUrl();
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api${path}`, {
      ...init,
      headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
    });
  } catch {
    throw new ApiRequestError(`Could not connect to the scanner backend at ${baseUrl}.`);
  }
  if (!response.ok) {
    let message = `Scanner API request failed (HTTP ${response.status}).`;
    let code: string | undefined;
    try {
      const body = (await response.json()) as ApiErrorBody;
      message = body.error?.message || message;
      code = body.error?.code;
    } catch {
      // Keep the HTTP status message for non-JSON responses.
    }
    throw new ApiRequestError(message, response.status, code);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export interface HealthResponse {
  status: 'healthy';
  service: string;
}

export type BackendScanStatus = 'queued' | 'running' | 'completed' | 'partial' | 'failed' | 'cancelling' | 'cancelled';

export interface ScanCreatedResponse {
  scan_id: string;
  status: BackendScanStatus;
  total_targets: number;
  start_time: string;
}

export interface ScanStatusResponse {
  scan_id: string;
  target: string;
  status: BackendScanStatus;
  total_targets: number;
  completed_targets: number;
  responding_targets: number;
  start_time: string | null;
  completion_time: string | null;
}

export interface BackendHostResult {
  ip_address: string;
  outcome: 'response' | 'no_response' | 'error';
  response_time_ms: number | null;
  timestamp: string;
  error: string | null;
}

export interface ScanResultsResponse {
  scan_id: string;
  status: BackendScanStatus;
  results: BackendHostResult[];
}

export interface ScanHistoryItem {
  scan_id: string; target: string; status: BackendScanStatus; total_targets: number;
  completed_targets: number; responding_targets: number; timeout_ms: number; concurrency: number;
  created_at: string; start_time: string | null; completion_time: string | null; error: string | null;
}

export interface ScanHistoryResponse {
  items: ScanHistoryItem[]; total: number; limit: number; offset: number;
}

export type DeviceObservedStatus = 'response' | 'no_response' | 'probe_error';
export interface InventoryNetworkRef { network_id: string; name: string; cidr: string }
export interface InventoryDevice {
  device_id: string; ip_address: string; name: string | null; description: string | null;
  hostname: string | null; mac_address: string | null; vendor: string | null;
  first_seen: string; last_seen: string; last_successful_response: string;
  last_response_time_ms: number | null;
  observed_status: DeviceObservedStatus; source_scan_id: string | null;
  created_at: string; updated_at: string; network_ids: string[]; networks: InventoryNetworkRef[];
}
export interface DeviceListResponse {
  items: InventoryDevice[]; total: number; limit: number; offset: number;
  counts: { total: number; responding: number; no_response: number; probe_error: number };
}
export interface DeviceObservation {
  observation_id: number; device_id: string; scan_id: string; result_id: number;
  outcome: 'response' | 'no_response' | 'error'; response_time_ms: number | null;
  observed_at: string; error_code: string | null;
}
export interface DeviceHistoryResponse { items: DeviceObservation[]; total: number; limit: number; offset: number }
export interface InventoryNetwork {
  network_id: string; name: string; cidr: string; description: string | null;
  created_at: string; updated_at: string; device_count: number;
  devices: Array<{ device_id: string; ip_address: string; name: string | null }>;
}
export interface NetworkListResponse { items: InventoryNetwork[]; total: number }
export interface MonitoringSession {
  session_id:string; name:string; status:'running'|'stopped'|'failed'; interval_seconds:number; timeout_ms:number; concurrency:number;
  started_at:string|null; stopped_at:string|null; created_at:string; updated_at:string; last_error:string|null;
}
export interface MonitoringTarget { target_id:string; session_id:string; device_id:string|null; ip_address:string; enabled:boolean; created_at:string }
export interface MonitoringObservation {
  observation_id:number; session_id:string; target_id:string|null; device_id:string|null; ip_address:string; cycle_id:string;
  outcome:'response'|'no_response'|'error'; response_time_ms:number|null; error_code:string|null; observed_at:string;
}
export interface MonitoringObservationList { items:MonitoringObservation[]; total:number; limit:number; offset:number }
export interface MonitoringStatusResponse {
  sessions: MonitoringSession[];
  active_sessions: MonitoringSession[];
  configured_targets: Array<MonitoringTarget & { last_successful_response: string | null }>;
  latest_observations: MonitoringObservation[];
}
export interface AvailabilitySummary {
  device_id: string; period: string; start_time: string; end_time: string;
  uptime_seconds: number; confirmed_non_response_seconds: number; unknown_seconds: number;
  availability_percentage: number | null; coverage_percentage: number;
}
export interface AvailabilityBucket {
  start_time: string; end_time: string; uptime_seconds: number;
  confirmed_non_response_seconds: number; unknown_seconds: number;
  availability_percentage: number | null; coverage_percentage: number;
}
export interface AvailabilityHistory extends AvailabilitySummary { bucket_seconds: number; items: AvailabilityBucket[] }
export type AlertSeverity = 'Critical' | 'Warning' | 'Info';
export type AlertStatus = 'Active' | 'Acknowledged' | 'Resolved';
export type AlertType = 'host_unreachable' | 'high_latency' | 'host_recovered' | 'latency_recovered';
export interface AlertEvent {
  alert_id: string; related_alert_id: string | null; trigger_observation_id: number | null; recovery_observation_id: number | null;
  session_id: string | null; target_id: string | null; device_id: string | null; ip_address: string;
  device_name: string; session_name: string; rule_code: AlertType;
  event_type: 'incident' | 'recovery'; severity: AlertSeverity; status: AlertStatus; description: string; trigger_rule: string;
  trigger_value_ms: number | null; triggered_at: string; acknowledged_at: string | null; resolved_at: string | null;
  resolution_reason: string | null; created_at: string;
}
export interface AlertSummary {
  total: number; active: number; open: number; acknowledged: number; resolved: number; critical: number; warning: number; info: number;
}
export interface AlertListResponse { items: AlertEvent[]; total: number; limit: number; offset: number; counts: AlertSummary }

function queryString(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== '') query.set(key, String(value)); });
  return query.size ? `?${query.toString()}` : '';
}

export const scannerApi = {
  health: () => request<HealthResponse>('/health'),
  createScan: (body: { target: string; timeout: number; concurrency: number }) =>
    request<ScanCreatedResponse>('/scans', { method: 'POST', body: JSON.stringify(body) }),
  getScan: (scanId: string) => request<ScanStatusResponse>(`/scans/${encodeURIComponent(scanId)}`),
  getResults: (scanId: string) => request<ScanResultsResponse>(`/scans/${encodeURIComponent(scanId)}/results`),
  listScans: (params: { search?: string; status?: string; limit?: number; offset?: number } = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => { if (value !== undefined) query.set(key, String(value)); });
    return request<ScanHistoryResponse>(`/scans${query.size ? `?${query.toString()}` : ''}`);
  },
  listDevices: (params: { search?: string; observed_status?: DeviceObservedStatus; sort_by?: 'first_seen' | 'last_seen'; sort_order?: 'asc' | 'desc'; limit?: number; offset?: number } = {}) =>
    request<DeviceListResponse>(`/devices${queryString(params)}`),
  getDevice: (deviceId: string) => request<InventoryDevice>(`/devices/${encodeURIComponent(deviceId)}`),
  getDeviceHistory: (deviceId: string, params: { limit?: number; offset?: number } = {}) =>
    request<DeviceHistoryResponse>(`/devices/${encodeURIComponent(deviceId)}/history${queryString(params)}`),
  updateDevice: (deviceId: string, body: { name?: string | null; description?: string | null }) =>
    request<InventoryDevice>(`/devices/${encodeURIComponent(deviceId)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteDevice: (deviceId: string) => request<void>(`/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' }),
  listNetworks: (search?: string) => request<NetworkListResponse>(`/networks${queryString({ search })}`),
  createNetwork: (body: { name: string; cidr: string; description?: string | null }) =>
    request<InventoryNetwork>('/networks', { method: 'POST', body: JSON.stringify(body) }),
  updateNetwork: (networkId: string, body: { name: string; cidr: string; description?: string | null }) =>
    request<InventoryNetwork>(`/networks/${encodeURIComponent(networkId)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteNetwork: (networkId: string) => request<void>(`/networks/${encodeURIComponent(networkId)}`, { method: 'DELETE' }),
  cancelScan: (scanId: string) => request<ScanStatusResponse>(`/scans/${encodeURIComponent(scanId)}/cancel`, { method: 'POST' }),
  listMonitoringSessions: () => request<{items:MonitoringSession[]}>('/monitoring/sessions'),
  createMonitoringSession: (body:{name:string;interval_seconds:number;timeout_ms:number;concurrency:number}) => request<MonitoringSession>('/monitoring/sessions',{method:'POST',body:JSON.stringify(body)}),
  startMonitoring: (id:string) => request<MonitoringSession>(`/monitoring/sessions/${encodeURIComponent(id)}/start`,{method:'POST'}),
  stopMonitoring: (id:string) => request<MonitoringSession>(`/monitoring/sessions/${encodeURIComponent(id)}/stop`,{method:'POST'}),
  deleteMonitoringSession: (id:string) => request<void>(`/monitoring/sessions/${encodeURIComponent(id)}`,{method:'DELETE'}),
  listMonitoringTargets: (id:string) => request<{items:MonitoringTarget[]}>(`/monitoring/sessions/${encodeURIComponent(id)}/targets`),
  addMonitoringTargets: (id:string,device_ids:string[]) => request<{items:MonitoringTarget[]}>(`/monitoring/sessions/${encodeURIComponent(id)}/targets`,{method:'POST',body:JSON.stringify({device_ids})}),
  setMonitoringTarget: (id:string,targetId:string,enabled:boolean) => request<{items:MonitoringTarget[]}>(`/monitoring/sessions/${encodeURIComponent(id)}/targets/${encodeURIComponent(targetId)}`,{method:'PATCH',body:JSON.stringify({enabled})}),
  deleteMonitoringTarget: (id:string,targetId:string) => request<void>(`/monitoring/sessions/${encodeURIComponent(id)}/targets/${encodeURIComponent(targetId)}`,{method:'DELETE'}),
  monitoringObservations: (id:string,limit=50) => request<MonitoringObservationList>(`/monitoring/sessions/${encodeURIComponent(id)}/observations?limit=${limit}`),
  listMonitoringObservations: (params: { start_time?: string; end_time?: string; limit?: number; offset?: number } = {}) =>
    request<MonitoringObservationList>(`/monitoring/observations${queryString(params)}`),
  monitoringStatus: () => request<MonitoringStatusResponse>('/monitoring/status'),
  deviceAvailability: (deviceId: string, period: '24h' | '7d' | '30d' | 'custom', range?: { start_time: string; end_time: string }) =>
    request<AvailabilitySummary>(`/monitoring/devices/${encodeURIComponent(deviceId)}/availability${queryString({ period, ...(period === 'custom' ? range : {}) })}`),
  deviceAvailabilityHistory: (deviceId: string, period: '24h' | '7d' | '30d' | 'custom', range?: { start_time: string; end_time: string }) =>
    request<AvailabilityHistory>(`/monitoring/devices/${encodeURIComponent(deviceId)}/availability/history${queryString({ period, ...(period === 'custom' ? range : {}) })}`),
  deviceMonitoringObservations: (deviceId: string, params: { start_time: string; end_time: string; limit?: number; offset?: number }) =>
    request<MonitoringObservationList>(`/monitoring/devices/${encodeURIComponent(deviceId)}/observations${queryString(params)}`),
  listAlerts: (params: { search?: string; severity?: AlertSeverity; status?: AlertStatus; type?: AlertType; session_id?: string; start_time?: string; end_time?: string; limit?: number; offset?: number } = {}) =>
    request<AlertListResponse>(`/alerts${queryString(params)}`),
  getAlert: (alertId: string) => request<AlertEvent>(`/alerts/${encodeURIComponent(alertId)}`),
  alertSummary: () => request<AlertSummary>('/alerts/summary'),
  acknowledgeAlert: (alertId: string) => request<AlertEvent>(`/alerts/${encodeURIComponent(alertId)}/acknowledge`, { method: 'POST' }),
  resolveAlert: (alertId: string) => request<AlertEvent>(`/alerts/${encodeURIComponent(alertId)}/resolve`, { method: 'POST' }),
};
