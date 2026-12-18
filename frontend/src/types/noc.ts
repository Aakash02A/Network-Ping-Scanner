export type RouteId =
  | 'dashboard'
  | 'scanner'
  | 'devices'
  | 'networks'
  | 'topology'
  | 'live-monitor'
  | 'availability'
  | 'alerts'
  | 'scan-history'
  | 'analytics'
  | 'reports'
  | 'settings';

export type BackendStatus = 'connected' | 'connecting' | 'disconnected' | 'error';

export type DeviceStatus = 'responding' | 'degraded' | 'no-response';

export interface DeviceScanSample {
  id: string;
  latency: string;
  time: string;
}

export interface DeviceRecord {
  ip: string;
  hostname: string;
  mac: string;
  subnet: string;
  status: DeviceStatus;
  latencyMs: number | null;
  lastSeen: string;
  responseHistory: boolean[];
  latencyHistory: number[];
  relatedScans: DeviceScanSample[];
}

export interface SavedNetwork {
  id: string;
  name: string;
  networkAddress: string;
  cidr: string;
  ipRange: string;
  capacity: number;
  discovered: number;
  lastScan: string;
  stale?: boolean;
}

export type ScanType = 'CIDR' | 'IP Range' | 'Single IP';
export type ScanStatus = 'Queued' | 'Running' | 'Cancelling' | 'Completed' | 'Partial' | 'Failed' | 'Cancelled';

export interface ScanHostResult {
  ip: string;
  hostname: string;
  status: DeviceStatus;
  latencyMs: number | null;
  mac: string;
  lastSeen: string;
}

export interface ScanRecord {
  id: string;
  fullId: string;
  target: string;
  type: ScanType;
  startTime: string;
  completedTime: string;
  duration: string;
  scannedCount: number;
  totalTargets: number;
  foundCount: number;
  status: ScanStatus;
  configSummary: string;
  errors: string;
  sampleHosts: Array<{ ip: string; hostname: string; latency: string }>;
}

export type AlertSeverity = 'Critical' | 'Warning' | 'Info';
export type AlertStatus = 'Open' | 'Acknowledged' | 'Resolved';

export interface AlertRecord {
  id: string;
  code: string;
  severity: AlertSeverity;
  description: string;
  device: string;
  ip: string;
  timestamp: string;
  relativeTime: string;
  status: AlertStatus;
  triggerRule: string;
  note: string;
}

export interface MonitoringEvent {
  id: string;
  ip: string;
  metric: string;
  severity: 'danger' | 'warning' | 'success';
  time: string;
  message: string;
}

export interface AvailabilityDeviceRow {
  hostname: string;
  ip: string;
  successful: number;
  failed: number;
  availabilityPct: string;
  tone: 'success' | 'warning' | 'danger';
  lastChecked: string;
}

export interface ReportRecord {
  id: string;
  name: string;
  type: string;
  network: string;
  generatedAt: string;
  status: 'Ready';
  hostsSummary: string;
  avgRtt: string;
  availability: string;
  rows: Array<{ ip: string; hostname: string; avgLatency: string; tone: 'normal' | 'warning' }>;
}

export interface NocSettings {
  backendUrl: string;
  defaultTimeoutMs: number;
  defaultConcurrency: number;
  ptrLookupDefault: boolean;
  pingIntervalSec: number;
  degradedThresholdMs: number;
}
