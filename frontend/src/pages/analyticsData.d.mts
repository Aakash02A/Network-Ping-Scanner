import type { AvailabilitySummary, InventoryDevice, InventoryNetwork, MonitoringObservation, ScanHistoryItem } from '../api/client';

export type AnalyticsRange = '24h' | '7d' | '30d' | 'custom';
export interface AnalyticsRangeInput { start_time: string; end_time: string }
export interface AnalyticsBucket { start: number; end: number; index: number; label: string }
export interface MonitoringBucket extends AnalyticsBucket { responseCount: number; noResponseCount: number; errorCount: number; latencyMs: number | null; hasObservations: boolean }
export interface ScanBucket extends AnalyticsBucket { scanCount: number }
export interface AnalyticsData {
  start: Date; end: Date; range: AnalyticsRange; inventoryCount: number; devices: InventoryDevice[];
  networks: InventoryNetwork[]; unassignedDevices: number; scanHistoryCount: number; scanLimit: number;
  scans: ScanHistoryItem[]; scanCount: number; scanBuckets: ScanBucket[];
  monitoring: { responseCount: number; noResponseCount: number; errorCount: number; observationCount: number; averageLatency: number | null; buckets: MonitoringBucket[] };
  availability: { percentage: number | null; coverage: number };
}
export function analyticsWindow(range: AnalyticsRange, customRange?: AnalyticsRangeInput, now?: Date): { start: Date; end: Date };
export function timeBuckets(start: Date, end: Date, range: AnalyticsRange): AnalyticsBucket[];
export function aggregateMonitoring(observations: MonitoringObservation[], buckets: AnalyticsBucket[], start: Date, end: Date): AnalyticsData['monitoring'];
export function aggregateScans(scans: ScanHistoryItem[], buckets: AnalyticsBucket[], start: Date, end: Date): { scans: ScanHistoryItem[]; total: number; buckets: ScanBucket[] };
export function summarizeAvailability(summaries: AvailabilitySummary[]): AnalyticsData['availability'];
export function loadAnalyticsData(api: typeof import('../api/client').scannerApi, range: AnalyticsRange, customRange?: AnalyticsRangeInput, now?: Date): Promise<AnalyticsData>;
