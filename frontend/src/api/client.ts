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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api${path}`, {
      ...init,
      headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
    });
  } catch {
    throw new ApiRequestError(`Could not connect to the scanner backend at ${API_BASE_URL}.`);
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
  cancelScan: (scanId: string) => request<ScanStatusResponse>(`/scans/${encodeURIComponent(scanId)}/cancel`, { method: 'POST' }),
};
