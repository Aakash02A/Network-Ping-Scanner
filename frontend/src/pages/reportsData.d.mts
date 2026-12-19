import type { InventoryDevice, InventoryNetwork, MonitoringObservation, AvailabilitySummary, ScanHistoryItem } from '../api/client';

export type ReportType = 'Discovery' | 'Inventory' | 'Scan History' | 'Availability';
export type ReportRange = 'Last 24 Hours' | 'Last 7 Days' | 'Last 30 Days';
export interface ReportRow { target: string; label: string; result: string; latency?: string; tone: 'normal' | 'warning'; timestamp: string }
export interface GeneratedReport {
  id: string; name: string; type: ReportType; network: string; networkId: string | null; dateRange: ReportRange;
  startTime: string; endTime: string; generatedAt: string; status: 'Ready'; hostsSummary: string; avgRtt: string;
  availability: string; coverage: string; uptimeSeconds: number | null; downtimeSeconds: number | null;
  successfulCount: number; noResponseCount: number; errorCount: number; scanCount: number; inventoryTotal: number;
  retainedScanTotal: number; rows: ReportRow[]; detailsIncluded: boolean; recordCount: number;
}
export function reportWindow(label: ReportRange, now?: Date): { start: Date; end: Date };
export function exportReportCsv(report: GeneratedReport): string;
export function generateReportData(api: {
  listDevices(params: { limit: number; offset: number; sort_by: 'last_seen'; sort_order: 'desc' }): Promise<{ items: InventoryDevice[]; total: number }>;
  listNetworks(): Promise<{ items: InventoryNetwork[]; total: number }>;
  listScans(params: { limit: number; offset: number }): Promise<{ items: ScanHistoryItem[]; total: number }>;
  listMonitoringObservations(params: { start_time: string; end_time: string; limit: number; offset: number }): Promise<{ items: MonitoringObservation[]; total: number }>;
  deviceAvailability(id: string, period: 'custom', range: { start_time: string; end_time: string }): Promise<AvailabilitySummary>;
}, options: { type: ReportType; networkId: string; dateRange: ReportRange; includeDetails: boolean }, now?: Date): Promise<GeneratedReport>;
