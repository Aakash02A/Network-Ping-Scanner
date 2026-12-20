import type { AlertEvent, AlertSummary, AvailabilitySummary, HealthResponse, MonitoringObservation, NetworkListResponse, ScanHistoryItem, DeviceListResponse } from '../api/client';

export interface DashboardTrendPoint { start: string; label: string; latencyMs: number | null; hosts: number | null }
export interface DashboardData {
  inventory: DeviceListResponse;
  networks: NetworkListResponse;
  scans: ScanHistoryItem[];
  activeSessionCount: number;
  alerts: { summary: AlertSummary | null; items: AlertEvent[]; error?: string };
  health: HealthResponse;
  availability: { percentage: number | null; coverage: number };
  trends: DashboardTrendPoint[];
}
export function summarizeAvailability(summaries: AvailabilitySummary[]): { percentage: number | null; coverage: number };
export function buildTrendSeries(observations: MonitoringObservation[], range: '2h' | '12h' | '24h', now?: Date): DashboardTrendPoint[];
export function loadDashboardData(api: typeof import('../api/client').scannerApi, range: '2h' | '12h' | '24h', now?: Date): Promise<DashboardData>;
