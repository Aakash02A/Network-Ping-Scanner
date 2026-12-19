import type { AvailabilityBucket } from '../api/client';

export function localDateValue(date: Date): string;
export function periodRange(startDate: string, endDate: string): { start_time: string; end_time: string };
export function aggregateHistoryBuckets(records: Array<{ history: { items: AvailabilityBucket[] } }>): Array<{
  index: number; start: string; uptime: number; down: number; unknown: number; availability: number | null;
}>;
