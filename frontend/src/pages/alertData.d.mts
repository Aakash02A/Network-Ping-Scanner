import type { AlertEvent, AlertListResponse, AlertSeverity, AlertStatus, AlertType, scannerApi } from '../api/client';

export type AlertFilterTab = 'All' | AlertSeverity | AlertStatus;
export interface AlertQuery {
  limit: number; offset: number; search?: string; severity?: AlertSeverity; status?: AlertStatus; type?: AlertType;
  start_time?: string; end_time?: string;
}
export function alertDateBounds(date: string): { start_time?: string; end_time?: string };
export function buildAlertQuery(tab: AlertFilterTab, search: string, date: string, type?: AlertType, offset?: number): AlertQuery;
export function selectAlert(items: AlertEvent[], selectedId: string): AlertEvent | null;
export function mergeAlertPage(existing: AlertEvent[], incoming: AlertEvent[]): AlertEvent[];
export function loadDashboardAlerts(api: typeof scannerApi): Promise<{ summary: import('../api/client').AlertSummary; items: AlertEvent[] }>;
export function createAlertListController(api: typeof scannerApi): {
  list(query: AlertQuery): Promise<{ kind: 'success'; response: AlertListResponse } | { kind: 'error'; message: string } | { kind: 'stale' }>;
  cancel(): void;
};
