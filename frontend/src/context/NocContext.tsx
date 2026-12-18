import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  INITIAL_ALERTS,
  INITIAL_DEVICES,
  INITIAL_MONITORING_EVENTS,
  INITIAL_NETWORKS,
  INITIAL_REPORTS,
  INITIAL_SCAN_HISTORY,
} from '../data/mockData';
import type {
  AlertRecord,
  BackendStatus,
  DeviceRecord,
  MonitoringEvent,
  NocSettings,
  ReportRecord,
  RouteId,
  SavedNetwork,
  ScanRecord,
} from '../types/noc';

export type ToastTone = 'success' | 'info' | 'warning' | 'critical';

export interface NocToast {
  id: string;
  title: string;
  message?: string;
  tone: ToastTone;
}

interface NocContextValue {
  route: RouteId;
  navigate: (next: RouteId) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  toggleSidebar: () => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: React.Dispatch<React.SetStateAction<boolean>>;
  globalSearch: string;
  setGlobalSearch: (val: string) => void;
  backendStatus: BackendStatus;
  setBackendStatus: (status: BackendStatus) => void;
  cycleBackendStatus: () => void;

  devices: DeviceRecord[];
  selectedDeviceIp: string;
  setSelectedDeviceIp: (ip: string) => void;

  networks: SavedNetwork[];
  addOrUpdateNetwork: (network: Omit<SavedNetwork, 'id' | 'discovered' | 'lastScan'> & { id?: string }) => void;
  deleteNetwork: (id: string) => void;

  scannerTarget: string;
  setScannerTarget: (target: string) => void;
  launchScanForTarget: (target: string) => void;

  scanHistory: ScanRecord[];
  addScanRecord: (record: ScanRecord) => void;

  alerts: AlertRecord[];
  unreadAlertsCount: number;
  acknowledgeAlert: (id: string) => void;
  resolveAlert: (id: string) => void;

  monitoringEvents: MonitoringEvent[];
  addMonitoringEvent: (evt: MonitoringEvent) => void;

  reports: ReportRecord[];
  addReport: (report: ReportRecord) => void;

  settings: NocSettings;
  updateSettings: (next: NocSettings) => void;
  resetAllData: () => void;

  toasts: NocToast[];
  showToast: (toast: Omit<NocToast, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const NocContext = createContext<NocContextValue | null>(null);

const STORAGE_KEY = 'network_ping_scanner_noc_v1';

interface StoredState {
  theme?: 'dark' | 'light';
  sidebarCollapsed?: boolean;
  networks?: SavedNetwork[];
  scanHistory?: ScanRecord[];
  alerts?: AlertRecord[];
  reports?: ReportRecord[];
  settings?: NocSettings;
}

function loadStoredState(): StoredState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredState) : {};
  } catch {
    return {};
  }
}

export function NocProvider({ children }: { children: React.ReactNode }) {
  const initialStored = useMemo(() => loadStoredState(), []);

  const [route, setRoute] = useState<RouteId>('dashboard');
  const [theme, setTheme] = useState<'dark' | 'light'>(initialStored.theme ?? 'dark');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    initialStored.sidebarCollapsed ?? false
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('disconnected');

  const [devices] = useState<DeviceRecord[]>(INITIAL_DEVICES);
  const [selectedDeviceIp, setSelectedDeviceIp] = useState<string>('192.168.1.14');

  const [networks, setNetworks] = useState<SavedNetwork[]>(initialStored.networks ?? INITIAL_NETWORKS);
  const [scannerTarget, setScannerTarget] = useState<string>('192.168.1.0/24');
  const [scanHistory, setScanHistory] = useState<ScanRecord[]>(
    initialStored.scanHistory ?? INITIAL_SCAN_HISTORY
  );
  const [alerts, setAlerts] = useState<AlertRecord[]>(initialStored.alerts ?? INITIAL_ALERTS);
  const [monitoringEvents, setMonitoringEvents] = useState<MonitoringEvent[]>(INITIAL_MONITORING_EVENTS);
  const [reports, setReports] = useState<ReportRecord[]>(initialStored.reports ?? INITIAL_REPORTS);
  const [settings, setSettings] = useState<NocSettings>(initialStored.settings ?? DEFAULT_SETTINGS);
  const [toasts, setToasts] = useState<NocToast[]>([]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    try {
      const payload: StoredState = {
        theme,
        sidebarCollapsed,
        networks,
        scanHistory,
        alerts,
        reports,
        settings,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [theme, sidebarCollapsed, networks, scanHistory, alerts, reports, settings]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((toast: Omit<NocToast, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const navigate = (next: RouteId) => {
    setRoute(next);
    setMobileNavOpen(false);
    const mainEl = document.getElementById('noc-main-scroll');
    if (mainEl) {
      mainEl.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  const cycleBackendStatus = () => {
    const order: BackendStatus[] = ['connected', 'connecting', 'disconnected', 'error'];
    setBackendStatus((prev) => order[(order.indexOf(prev) + 1) % order.length]);
  };

  const addOrUpdateNetwork = (
    network: Omit<SavedNetwork, 'id' | 'discovered' | 'lastScan'> & { id?: string }
  ) => {
    setNetworks((prev) => {
      if (network.id) {
        return prev.map((item) =>
          item.id === network.id
            ? {
                ...item,
                name: network.name,
                networkAddress: network.networkAddress,
                cidr: network.cidr,
                ipRange: network.ipRange,
                capacity: network.capacity,
              }
            : item
        );
      }
      const created: SavedNetwork = {
        id: `net-${Date.now()}`,
        name: network.name,
        networkAddress: network.networkAddress,
        cidr: network.cidr,
        ipRange: network.ipRange,
        capacity: network.capacity,
        discovered: 0,
        lastScan: 'Never scanned',
        stale: true,
      };
      return [created, ...prev];
    });
  };

  const deleteNetwork = (id: string) => {
    setNetworks((prev) => prev.filter((item) => item.id !== id));
  };

  const launchScanForTarget = (target: string) => {
    setScannerTarget(target);
    navigate('scanner');
  };

  const addScanRecord = (record: ScanRecord) => {
    setScanHistory((prev) => [record, ...prev]);
  };

  const acknowledgeAlert = (id: string) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === id && a.status === 'Open' ? { ...a, status: 'Acknowledged' } : a))
    );
  };

  const resolveAlert = (id: string) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, status: 'Resolved' } : a)));
  };

  const addMonitoringEvent = (evt: MonitoringEvent) => {
    setMonitoringEvents((prev) => [evt, ...prev].slice(0, 12));
  };

  const addReport = (report: ReportRecord) => {
    setReports((prev) => [report, ...prev]);
  };

  const updateSettings = (next: NocSettings) => {
    setSettings(next);
  };

  const resetAllData = () => {
    setNetworks(INITIAL_NETWORKS);
    setScanHistory(INITIAL_SCAN_HISTORY);
    setAlerts(INITIAL_ALERTS);
    setReports(INITIAL_REPORTS);
    setSettings(DEFAULT_SETTINGS);
    setSelectedDeviceIp('192.168.1.14');
    setBackendStatus('connected');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const unreadAlertsCount = useMemo(
    () => alerts.filter((a) => a.status !== 'Resolved').length,
    [alerts]
  );

  return (
    <NocContext.Provider
      value={{
        route,
        navigate,
        theme,
        toggleTheme,
        sidebarCollapsed,
        setSidebarCollapsed,
        toggleSidebar,
        mobileNavOpen,
        setMobileNavOpen,
        globalSearch,
        setGlobalSearch,
        backendStatus,
        setBackendStatus,
        cycleBackendStatus,
        devices,
        selectedDeviceIp,
        setSelectedDeviceIp,
        networks,
        addOrUpdateNetwork,
        deleteNetwork,
        scannerTarget,
        setScannerTarget,
        launchScanForTarget,
        scanHistory,
        addScanRecord,
        alerts,
        unreadAlertsCount,
        acknowledgeAlert,
        resolveAlert,
        monitoringEvents,
        addMonitoringEvent,
        reports,
        addReport,
        settings,
        updateSettings,
        resetAllData,
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </NocContext.Provider>
  );
}

export function useNoc() {
  const ctx = useContext(NocContext);
  if (!ctx) {
    throw new Error('useNoc must be used within NocProvider');
  }
  return ctx;
}
