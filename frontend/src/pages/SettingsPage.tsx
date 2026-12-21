import { useCallback, useEffect, useState } from 'react';
import { Moon, RefreshCw, RotateCcw, Save, Sun } from 'lucide-react';
import { API_BASE_URL, configureApiBaseUrl, scannerApi } from '../api/client';
import { BackendStatusIndicator } from '../components/StatusBadge';
import { ConfirmationModal, ErrorState, PageHeader } from '../components/ui';
import { useNoc } from '../context/NocContext';
import { validateSettingsDraft } from './settingsData.mjs';

export function SettingsPage() {
  const { settings, updateSettings, theme, toggleTheme, backendStatus, setBackendStatus, resetAllData, showToast } = useNoc();
  const [backendUrl, setBackendUrl] = useState(settings.backendUrl);
  const [defaultTimeoutMs, setDefaultTimeoutMs] = useState(settings.defaultTimeoutMs);
  const [defaultConcurrency, setDefaultConcurrency] = useState(settings.defaultConcurrency);
  const [pingIntervalSec, setPingIntervalSec] = useState(settings.pingIntervalSec);
  const [ptrLookupDefault, setPtrLookupDefault] = useState(settings.ptrLookupDefault);
  const [degradedThresholdMs] = useState(settings.degradedThresholdMs);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [healthChecking, setHealthChecking] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [connectionError, setConnectionError] = useState('');

  const checkConnection = useCallback(async () => {
    setHealthChecking(true);
    setConnectionError('');
    try {
      await scannerApi.health();
      setBackendStatus('connected');
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The backend health check failed.';
      setBackendStatus('disconnected');
      setConnectionError(message);
      return false;
    } finally {
      setHealthChecking(false);
    }
  }, [setBackendStatus]);

  useEffect(() => { void checkConnection(); }, [checkConnection]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = validateSettingsDraft({
      ...settings,
      backendUrl,
      defaultTimeoutMs,
      defaultConcurrency,
      pingIntervalSec,
      ptrLookupDefault,
    });
    setFormErrors(result.errors);
    if (!result.settings) return;

    setSaving(true);
    setConnectionError('');
    configureApiBaseUrl(result.settings.backendUrl);
    updateSettings(result.settings);
    const connected = await checkConnection();
    if (connected) {
      showToast({ tone: 'success', title: 'Settings Saved', message: 'Local preferences were saved and the configured backend responded.' });
    } else {
      showToast({ tone: 'warning', title: 'Settings Saved; Backend Unavailable', message: 'The endpoint was saved, but its health check failed. Check the URL and retry.' });
    }
    setSaving(false);
  };

  const handleResetConfirm = () => {
    resetAllData();
    configureApiBaseUrl(API_BASE_URL);
    setBackendUrl(API_BASE_URL);
    setDefaultTimeoutMs(1000);
    setDefaultConcurrency(64);
    setPingIntervalSec(15);
    setPtrLookupDefault(true);
    setFormErrors({});
    setConfirmResetOpen(false);
    showToast({ tone: 'info', title: 'Local Defaults Restored', message: 'Frontend preferences and local sample state were restored. Backend records were not changed.' });
    void checkConnection();
  };

  const fieldError = (name: string) => formErrors[name] && <span className="text-[12px] text-noc-critical" role="alert">{formErrors[name]}</span>;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="System Settings" subtitle="Configure the local API endpoint, defaults for new probes and monitoring sessions, and appearance" />

      {connectionError && <ErrorState title="Backend health check failed" description={`${connectionError} The saved endpoint remains configured; retry after checking the address.`}
        action={<button type="button" onClick={() => void checkConnection()} disabled={healthChecking} className="h-9 px-3 rounded-[8px] border border-noc-border text-[12px] font-medium disabled:opacity-50">{healthChecking ? 'Checking…' : 'Retry'}</button>} />}

      <form onSubmit={(event) => void handleSave(event)} className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <section className="noc-card p-5 sm:p-6 flex flex-col gap-5">
          <header className="pb-4 border-b border-noc-border-subtle flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">Local Engine Connection</h2>
              <p className="text-[12.5px] text-noc-text-secondary mt-0.5">FastAPI endpoint used by shared scanner API requests</p></div>
            <BackendStatusIndicator status={backendStatus} />
          </header>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-medium text-noc-text">Backend API Endpoint</span>
            <div className="flex gap-2"><input type="url" value={backendUrl} onChange={(event) => setBackendUrl(event.target.value)} aria-invalid={Boolean(formErrors.backendUrl)} className="noc-input h-10 px-3.5 font-mono text-[13px] min-w-0 flex-1" />
              <button type="button" onClick={() => { setBackendUrl(API_BASE_URL); setFormErrors((current) => ({ ...current, backendUrl: '' })); }} className="h-10 px-3 rounded-[8px] border border-noc-border text-[12px] font-medium whitespace-nowrap">Use default</button></div>
            {fieldError('backendUrl')}
            <span className="text-[12px] text-noc-text-muted">Saved endpoint is used for API requests. Only HTTP and HTTPS URLs without credentials or query parameters are accepted.</span>
          </label>

          <div className="noc-surface p-4 flex flex-wrap items-center justify-between gap-3">
            <div><div className="text-[13px] font-medium text-noc-text">Backend Connection</div><div className="text-[12px] text-noc-text-secondary">Checks the backend health endpoint; this does not check SQLite integrity.</div></div>
            <button type="button" onClick={() => void checkConnection()} disabled={healthChecking} className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-card text-[12.5px] font-medium text-noc-text inline-flex items-center gap-1.5 disabled:opacity-50">
              <RefreshCw className="w-3.5 h-3.5" /><span>{healthChecking ? 'Checking…' : 'Test connection'}</span>
            </button>
          </div>

          <div className="noc-surface p-4 flex flex-wrap items-center justify-between gap-3">
            <div><div className="text-[13px] font-medium text-noc-text">Console Appearance</div><div className="text-[12px] text-noc-text-secondary">Theme preference persists in this browser.</div></div>
            <button type="button" onClick={toggleTheme} className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-card text-[12.5px] font-medium text-noc-text inline-flex items-center gap-2">
              {theme === 'dark' ? <><Sun className="w-4 h-4 text-noc-warning" /><span>Dark Mode</span></> : <><Moon className="w-4 h-4 text-noc-accent" /><span>Light Mode</span></>}
            </button>
          </div>
        </section>

        <section className="noc-card p-5 sm:p-6 flex flex-col gap-5">
          <header className="pb-4 border-b border-noc-border-subtle"><h2 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">Probe &amp; Threshold Defaults</h2>
            <p className="text-[12.5px] text-noc-text-secondary mt-0.5">Timeout and concurrency apply to new scans and new monitoring sessions. Interval applies to newly created sessions only.</p></header>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5"><span className="text-[12.5px] font-medium text-noc-text">Default Timeout (ms)</span>
              <input type="number" min={100} max={10000} step={1} value={defaultTimeoutMs} onChange={(event) => setDefaultTimeoutMs(Number(event.target.value))} aria-invalid={Boolean(formErrors.defaultTimeoutMs)} className="noc-input h-10 px-3 font-mono text-[13px] tabular-nums" />{fieldError('defaultTimeoutMs')}</label>
            <label className="flex flex-col gap-1.5"><span className="text-[12.5px] font-medium text-noc-text">Default Concurrency</span>
              <input type="number" min={1} max={64} step={1} value={defaultConcurrency} onChange={(event) => setDefaultConcurrency(Number(event.target.value))} aria-invalid={Boolean(formErrors.defaultConcurrency)} className="noc-input h-10 px-3 font-mono text-[13px] tabular-nums" />{fieldError('defaultConcurrency')}</label>
            <label className="flex flex-col gap-1.5"><span className="text-[12.5px] font-medium text-noc-text">Monitor Interval (s)</span>
              <input type="number" min={5} max={300} step={1} value={pingIntervalSec} onChange={(event) => setPingIntervalSec(Number(event.target.value))} aria-invalid={Boolean(formErrors.pingIntervalSec)} className="noc-input h-10 px-3 font-mono text-[13px] tabular-nums" />{fieldError('pingIntervalSec')}</label>
            <label className="flex flex-col gap-1.5"><span className="text-[12.5px] font-medium text-noc-text">Degraded RTT Threshold (ms) <span className="text-noc-text-muted">· Not implemented</span></span>
              <input type="number" value={degradedThresholdMs} disabled className="noc-input h-10 px-3 font-mono text-[13px] tabular-nums opacity-60" />
              <span className="text-[12px] text-noc-text-muted">No threshold-based device status or alert logic currently consumes this value.</span></label>
          </div>

          <label className="noc-surface px-4 py-3 flex items-center gap-3 opacity-70">
            <input type="checkbox" checked={ptrLookupDefault} disabled onChange={() => undefined} className="rounded-[4px] accent-noc-accent" />
            <span className="text-[13px] text-noc-text">Reverse DNS (PTR) lookup <span className="text-noc-text-muted">· Not implemented; this option does not change scan behavior.</span></span>
          </label>

          <div className="noc-surface p-4 text-[12px] leading-relaxed text-noc-text-secondary">
            Monitoring retention is configured by the backend at startup and is not editable here. Notifications and database integrity status are not exposed as Settings features; the connection check above verifies only the HTTP health endpoint.
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-noc-border-subtle">
            <button type="button" onClick={() => setConfirmResetOpen(true)} className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-surface text-noc-text text-[13px] font-medium inline-flex items-center gap-1.5"><RotateCcw className="w-3.5 h-3.5" /><span>Restore Local Defaults</span></button>
            <button type="submit" disabled={saving} className="h-9 px-4 rounded-[8px] bg-noc-accent text-primary-foreground text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50"><Save className="w-4 h-4" /><span>{saving ? 'Saving…' : 'Save Settings'}</span></button>
          </div>
        </section>
      </form>

      <ConfirmationModal open={confirmResetOpen} title="Restore Local Defaults?"
        description="This restores frontend sample networks, local alerts and scanner preferences. It does not delete backend scan history, monitoring sessions, observations, or SQLite data."
        confirmLabel="Restore Defaults" tone="danger" onCancel={() => setConfirmResetOpen(false)} onConfirm={handleResetConfirm} />
    </div>
  );
}
