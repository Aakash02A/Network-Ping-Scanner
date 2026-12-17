import { useState } from 'react';
import { Moon, RefreshCw, RotateCcw, Save, Sun } from 'lucide-react';
import { BackendStatusIndicator, SampleDataBadge } from '../components/StatusBadge';
import { ConfirmationModal, PageHeader } from '../components/ui';
import { useNoc } from '../context/NocContext';

export function SettingsPage() {
  const {
    settings,
    updateSettings,
    theme,
    toggleTheme,
    backendStatus,
    cycleBackendStatus,
    resetAllData,
    showToast,
  } = useNoc();

  const [backendUrl, setBackendUrl] = useState(settings.backendUrl);
  const [defaultTimeoutMs, setDefaultTimeoutMs] = useState(settings.defaultTimeoutMs);
  const [defaultConcurrency, setDefaultConcurrency] = useState(settings.defaultConcurrency);
  const [ptrLookupDefault, setPtrLookupDefault] = useState(settings.ptrLookupDefault);
  const [pingIntervalSec, setPingIntervalSec] = useState(settings.pingIntervalSec);
  const [degradedThresholdMs, setDegradedThresholdMs] = useState(settings.degradedThresholdMs);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      backendUrl: backendUrl.trim() || 'http://127.0.0.1:8000',
      defaultTimeoutMs: Math.max(100, Number(defaultTimeoutMs) || 1000),
      defaultConcurrency: Math.max(1, Math.min(256, Number(defaultConcurrency) || 64)),
      ptrLookupDefault,
      pingIntervalSec: Math.max(5, Number(pingIntervalSec) || 15),
      degradedThresholdMs: Math.max(5, Number(degradedThresholdMs) || 35),
    });
    showToast({
      tone: 'success',
      title: 'Settings Saved',
      message: 'Scanner defaults and collector preferences persisted locally.',
    });
  };

  const handleResetConfirm = () => {
    resetAllData();
    setBackendUrl('http://127.0.0.1:8000');
    setDefaultTimeoutMs(1000);
    setDefaultConcurrency(64);
    setPtrLookupDefault(true);
    setPingIntervalSec(15);
    setDegradedThresholdMs(35);
    setConfirmResetOpen(false);
    showToast({
      tone: 'info',
      title: 'Sample Data Restored',
      message: 'All networks, scan history, alerts, and defaults were reset.',
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="System Settings"
        subtitle="Configure local FastAPI collector connectivity, probe concurrency defaults, and theme preferences"
        badge={<SampleDataBadge />}
      />

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Engine & Appearance */}
        <section className="noc-card p-5 sm:p-6 flex flex-col gap-5">
          <header className="pb-4 border-b border-noc-border-subtle flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">
                Local Engine Connection
              </h2>
              <p className="text-[12.5px] text-noc-text-secondary mt-0.5">
                FastAPI &amp; SQLite collector endpoint configuration
              </p>
            </div>
            <BackendStatusIndicator status={backendStatus} />
          </header>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-medium text-noc-text">Backend API Endpoint</span>
            <input
              type="url"
              value={backendUrl}
              onChange={(e) => setBackendUrl(e.target.value)}
              className="noc-input h-10 px-3.5 font-mono text-[13px]"
            />
            <span className="text-[12px] text-noc-text-muted">
              Local FastAPI service address used for ICMP sweep and monitoring APIs
            </span>
          </label>

          <div className="noc-surface p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium text-noc-text">Connection Preview</div>
              <div className="text-[12px] text-noc-text-secondary">
                Cycle collector status states across dashboard indicators
              </div>
            </div>
            <button
              type="button"
              onClick={cycleBackendStatus}
              className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-card hover:bg-noc-surface-hover text-[12.5px] font-medium text-noc-text inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.9} />
              <span>Cycle: {backendStatus}</span>
            </button>
          </div>

          <div className="noc-surface p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium text-noc-text">Console Appearance</div>
              <div className="text-[12px] text-noc-text-secondary">
                Switch between enterprise NOC dark mode and light mode
              </div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-card hover:bg-noc-surface-hover text-[12.5px] font-medium text-noc-text inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-noc-warning" strokeWidth={1.9} />
                  <span>Dark Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-noc-accent" strokeWidth={1.9} />
                  <span>Light Mode</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Probe & Threshold Defaults */}
        <section className="noc-card p-5 sm:p-6 flex flex-col gap-5">
          <header className="pb-4 border-b border-noc-border-subtle">
            <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">
              Probe &amp; Threshold Defaults
            </h2>
            <p className="text-[12.5px] text-noc-text-secondary mt-0.5">
              Default parameters applied to new subnet sweeps and continuous monitors
            </p>
          </header>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">Default Timeout (ms)</span>
              <input
                type="number"
                min={100}
                max={10000}
                value={defaultTimeoutMs}
                onChange={(e) => setDefaultTimeoutMs(Number(e.target.value))}
                className="noc-input h-10 px-3 font-mono text-[13px] tabular-nums"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">Default Concurrency</span>
              <input
                type="number"
                min={1}
                max={256}
                value={defaultConcurrency}
                onChange={(e) => setDefaultConcurrency(Number(e.target.value))}
                className="noc-input h-10 px-3 font-mono text-[13px] tabular-nums"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">Monitor Interval (s)</span>
              <input
                type="number"
                min={5}
                max={300}
                value={pingIntervalSec}
                onChange={(e) => setPingIntervalSec(Number(e.target.value))}
                className="noc-input h-10 px-3 font-mono text-[13px] tabular-nums"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">Degraded RTT Threshold (ms)</span>
              <input
                type="number"
                min={5}
                max={1000}
                value={degradedThresholdMs}
                onChange={(e) => setDegradedThresholdMs(Number(e.target.value))}
                className="noc-input h-10 px-3 font-mono text-[13px] tabular-nums"
              />
            </label>
          </div>

          <label className="noc-surface px-4 py-3 flex items-center gap-3 cursor-pointer hover:border-noc-accent/50 transition-colors">
            <input
              type="checkbox"
              checked={ptrLookupDefault}
              onChange={(e) => setPtrLookupDefault(e.target.checked)}
              className="rounded-[4px] accent-noc-accent"
            />
            <span className="text-[13px] text-noc-text">
              Enable reverse DNS (PTR) resolution by default on new sweeps
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-noc-border-subtle">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-noc-text text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.9} />
              <span>Reset Sample Data</span>
            </button>

            <button
              type="submit"
              className="h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Save className="w-4 h-4" strokeWidth={1.9} />
              <span>Save Settings</span>
            </button>
          </div>
        </section>
      </form>

      <ConfirmationModal
        open={confirmResetOpen}
        title="Restore Sample NOC Data?"
        description="This will reset all custom subnets, scan history additions, alert statuses, reports, and system settings back to initial defaults."
        confirmLabel="Restore Defaults"
        tone="danger"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={handleResetConfirm}
      />
    </div>
  );
}
