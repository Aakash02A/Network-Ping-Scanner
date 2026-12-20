import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { API_BASE_URL } from '../api/client';
import {
  DEFAULT_SETTINGS,
  INITIAL_DEVICES,
  INITIAL_MONITORING_EVENTS,
  INITIAL_NETWORKS,
  INITIAL_SCAN_HISTORY,
} from '../data/mockData';
import type {
  BackendStatus,
  DeviceRecord,
  MonitoringEvent,
  NocSettings,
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
  deviceSearchQuery: string;
  setDeviceSearchQuery: (val: string) => void;
  networkSearchQuery: string;
  setNetworkSearchQuery: (val: string) => void;
  selectedNetworkId: string;
  setSelectedNetworkId: (id: string) => void;
  backendStatus: BackendStatus;
  setBackendStatus: (status: BackendStatus) => void;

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

  monitoringEvents: MonitoringEvent[];
  addMonitoringEvent: (evt: MonitoringEvent) => void;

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
  const [deviceSearchQuery, setDeviceSearchQuery] = useState('');
  const [networkSearchQuery, setNetworkSearchQuery] = useState('');
  const [selectedNetworkId, setSelectedNetworkId] = useState('');
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('disconnected');

  const [devices] = useState<DeviceRecord[]>(INITIAL_DEVICES);
  const [selectedDeviceIp, setSelectedDeviceIp] = useState<string>('192.168.1.14');

  const [networks, setNetworks] = useState<SavedNetwork[]>(initialStored.networks ?? INITIAL_NETWORKS);
  const [scannerTarget, setScannerTarget] = useState<string>('192.168.1.0/24');
  const [scanHistory, setScanHistory] = useState<ScanRecord[]>(
    initialStored.scanHistory ?? INITIAL_SCAN_HISTORY
  );
  const [monitoringEvents, setMonitoringEvents] = useState<MonitoringEvent[]>(INITIAL_MONITORING_EVENTS);
  const defaultSettings = useMemo(() => ({ ...DEFAULT_SETTINGS, backendUrl: API_BASE_URL }), []);
  const [settings, setSettings] = useState<NocSettings>(initialStored.settings ?? defaultSettings);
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
        settings,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [theme, sidebarCollapsed, networks, scanHistory, settings]);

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

  const addMonitoringEvent = (evt: MonitoringEvent) => {
    setMonitoringEvents((prev) => [evt, ...prev].slice(0, 12));
  };

  const updateSettings = (next: NocSettings) => {
    setSettings(next);
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const existing = raw ? JSON.parse(raw) as StoredState : {};
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...existing, settings: next }));
    } catch {
      // The regular persistence effect will retry after state changes.
    }
  };

  const resetAllData = () => {
    setNetworks(INITIAL_NETWORKS);
    setScanHistory(INITIAL_SCAN_HISTORY);
    setSettings(defaultSettings);
    setSelectedDeviceIp('192.168.1.14');
    setBackendStatus('disconnected');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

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
        deviceSearchQuery,
        setDeviceSearchQuery,
        networkSearchQuery,
        setNetworkSearchQuery,
        selectedNetworkId,
        setSelectedNetworkId,
        backendStatus,
        setBackendStatus,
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
        monitoringEvents,
        addMonitoringEvent,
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
