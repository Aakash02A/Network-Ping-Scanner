import type { NocSettings } from '../types/noc';

export const SETTINGS_STORAGE_KEY: string;
export function normalizeBackendUrl(value: unknown): string | null;
export function resolveApiBaseUrl(defaultUrl: string, storage?: Pick<Storage, 'getItem'>): string;
export function validateSettingsDraft(draft: NocSettings): { errors: Partial<Record<keyof NocSettings, string>>; settings: NocSettings | null };
export function monitoringSessionDefaults(settings: NocSettings): { interval_seconds: number; timeout_ms: number; concurrency: number };
