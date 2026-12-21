import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Edit3, Network, Play, Plus, Server, Trash2 } from 'lucide-react';
import { scannerApi, type InventoryNetwork } from '../api/client';
import { ConfirmationModal, DataTableContainer, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, SearchInput } from '../components/ui';
import { useNoc } from '../context/NocContext';

function hostCapacity(cidr: string): number {
  const prefix = Number(cidr.split('/')[1]);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return 0;
  const addresses = 2 ** (32 - prefix);
  return prefix <= 30 ? Math.max(0, addresses - 2) : addresses;
}

export function NetworksPage() {
  const { launchScanForTarget, showToast, networkSearchQuery, setNetworkSearchQuery, selectedNetworkId, setSelectedNetworkId } = useNoc();
  const [networks, setNetworks] = useState<InventoryNetwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [cidr, setCidr] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<InventoryNetwork | null>(null);

  useEffect(() => {
    if (!networkSearchQuery) return;
    setSearch(networkSearchQuery);
    setNetworkSearchQuery('');
  }, [networkSearchQuery, setNetworkSearchQuery]);

  useEffect(() => {
    let current = true;
    setLoading(true); setError('');
    scannerApi.listNetworks(search.trim() || undefined)
      .then((result) => { if (current) setNetworks(result.items); })
      .catch((cause) => { if (current) setError(cause instanceof Error ? cause.message : 'Unable to load networks.'); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [search, reload]);

  const filteredNetworks = networks;
  const totalDevices = useMemo(() => networks.reduce((sum, network) => sum + network.device_count, 0), [networks]);
  const capacity = useMemo(() => networks.reduce((sum, network) => sum + hostCapacity(network.cidr), 0), [networks]);
  const observedNetworks = networks.filter((network) => network.device_count > 0).length;

  const resetForm = () => { setEditingId(null); setName(''); setCidr(''); setDescription(''); setFormError(''); };
  const handleEdit = (network: InventoryNetwork) => {
    setSelectedNetworkId(network.network_id);
    setEditingId(network.network_id); setName(network.name); setCidr(network.cidr); setDescription(network.description ?? ''); setFormError('');
  };
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault(); setFormError('');
    if (!name.trim() || !cidr.trim()) { setFormError('Network name and IPv4 CIDR are required.'); return; }
    setSaving(true);
    try {
      const saved = editingId
        ? await scannerApi.updateNetwork(editingId, { name: name.trim(), cidr: cidr.trim(), description: description.trim() || null })
        : await scannerApi.createNetwork({ name: name.trim(), cidr: cidr.trim(), description: description.trim() || null });
      showToast({ tone: 'success', title: editingId ? 'Network Updated' : 'Network Added', message: `${saved.name} (${saved.cidr}) saved to backend inventory.` });
      resetForm(); setReload((value) => value + 1);
    } catch (cause) { setFormError(cause instanceof Error ? cause.message : 'Unable to save network.'); }
    finally { setSaving(false); }
  };

  return <div className="flex flex-col gap-6">
    <PageHeader title="Managed Networks" subtitle="Configure validated IPv4 CIDRs and review devices observed within them" />
    {error && <ErrorState title="Unable to Load Networks" description={error} action={<button type="button" onClick={() => setReload((value) => value + 1)} className="h-9 px-4 rounded bg-noc-critical text-white">Retry</button>} />}
    <section aria-label="Network summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricCard label="Saved Networks" value={networks.length} supporting="Backend-managed IPv4 profiles" icon={<Network className="w-4 h-4" />} tone="accent" />
      <MetricCard label="Network Associations" value={totalDevices} supporting="Devices may belong to overlapping CIDRs" icon={<Server className="w-4 h-4" />} tone="success" />
      <MetricCard label="Address Capacity" value={capacity} supporting="Usable addresses in configured CIDRs" icon={<Network className="w-4 h-4" />} tone="info" />
      <MetricCard label="Networks with Devices" value={observedNetworks} supporting="At least one supported association" icon={<AlertCircle className="w-4 h-4" />} tone="warning" />
    </section>
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <DataTableContainer className="xl:col-span-8" title="Configured Networks" subtitle={`${filteredNetworks.length} matching networks`} headerActions={<SearchInput value={search} onChange={setSearch} placeholder="Filter network or CIDR…" className="w-full sm:w-[230px]" />}>
        {loading ? <LoadingState rows={5} /> : error ? null : filteredNetworks.length === 0 ? <EmptyState icon={<Network className="w-5 h-5" />} title="No Networks Found" description={search ? 'No configured networks match this filter.' : 'Add a validated IPv4 CIDR profile to begin associating scan observations.'} /> :
          <table className="w-full text-left border-collapse"><thead><tr className="border-b border-noc-border bg-noc-surface/40">{['Network','CIDR','Devices','Actions'].map((label) => <th key={label} scope="col" className="px-3 py-3 text-[11px] font-semibold uppercase text-noc-text-muted">{label}</th>)}</tr></thead><tbody className="divide-y divide-noc-border-subtle">{filteredNetworks.map((network) => {
            const maxHosts = hostCapacity(network.cidr);
            const percentage = maxHosts ? Math.min(100, Math.round(network.device_count * 100 / maxHosts)) : 0;
            const selected = selectedNetworkId === network.network_id;
            return <tr key={network.network_id} aria-selected={selected} className={`hover:bg-noc-surface/45 ${selected ? 'bg-noc-accent/10' : ''}`}><td className="px-3 py-3"><div className="text-[13px] font-medium">{network.name}</div><div className="text-[11px] text-noc-text-muted">{network.description || 'No description'}</div></td><td className="px-3 py-3 font-mono text-[12px] text-noc-accent">{network.cidr}<div className="text-[10px] text-noc-text-muted">{maxHosts.toLocaleString()} usable addresses</div></td><td className="px-3 py-3"><div className="font-mono text-[12px]">{network.device_count} / {maxHosts} ({percentage}%)</div><div className="text-[10px] text-noc-text-secondary truncate max-w-[240px]">{network.devices.map((device) => device.name || device.ip_address).join(', ')}{network.device_count > network.devices.length ? `, +${network.device_count - network.devices.length} more` : ''}{network.device_count === 0 ? 'No observed devices yet' : ''}</div></td><td className="px-3 py-3 text-right"><div className="inline-flex items-center gap-1.5"><button type="button" onClick={() => launchScanForTarget(network.cidr)} className="h-7 px-2.5 rounded bg-noc-accent text-primary-foreground text-[11px] inline-flex items-center gap-1"><Play className="w-3 h-3" />Scan</button><button type="button" onClick={() => handleEdit(network)} aria-label={`Edit ${network.name}`} className="h-7 w-7 rounded border border-noc-border inline-flex items-center justify-center"><Edit3 className="w-3.5 h-3.5" /></button><button type="button" onClick={() => setPendingDelete(network)} aria-label={`Delete ${network.name}`} className="h-7 w-7 rounded border border-noc-border inline-flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button></div></td></tr>;
          })}</tbody></table>}
      </DataTableContainer>
      <section className="xl:col-span-4 noc-card p-5 sm:p-6 flex flex-col gap-4">
        <header className="pb-3 border-b border-noc-border-subtle"><h3 className="text-[16px] font-semibold">{editingId ? 'Edit Network Profile' : 'Add Network Profile'}</h3><p className="text-[12px] text-noc-text-secondary mt-1">Device association uses scan results and configured CIDR membership.</p></header>
        <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3.5">{formError && <div role="alert" className="px-3 py-2 rounded bg-[color:var(--noc-critical-soft)] border border-noc-critical/30 text-[12px] text-noc-critical">{formError}</div>}
          <label className="flex flex-col gap-1.5 text-[12px]">Network name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder="e.g. Office LAN" className="noc-input h-9 px-3 text-[13px]" /></label>
          <label className="flex flex-col gap-1.5 text-[12px]">IPv4 CIDR<input value={cidr} onChange={(event) => setCidr(event.target.value)} maxLength={43} placeholder="192.168.1.0/24" className="noc-input h-9 px-3 font-mono text-[12px]" /></label>
          <label className="flex flex-col gap-1.5 text-[12px]">Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} rows={3} className="noc-input p-2 text-[12px]" /></label>
          <div className="flex gap-2"><button type="submit" disabled={saving} className="flex-1 h-9 rounded bg-noc-accent text-primary-foreground inline-flex items-center justify-center gap-2 disabled:opacity-50"><Plus className="w-4 h-4" />{saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Network'}</button>{editingId && <button type="button" onClick={resetForm} className="h-9 px-3 rounded border border-noc-border">Cancel</button>}</div>
        </form>
      </section>
    </div>
    <ConfirmationModal open={pendingDelete !== null} title="Delete Network Profile" description={`Remove “${pendingDelete?.name ?? ''}” (${pendingDelete?.cidr ?? ''})? Device records and scan history will be preserved; only this network profile and its associations are removed.`} confirmLabel="Delete Network" tone="danger" onCancel={() => setPendingDelete(null)} onConfirm={() => {
      const network = pendingDelete; setPendingDelete(null); if (!network) return;
      void scannerApi.deleteNetwork(network.network_id).then(() => { showToast({ tone: 'warning', title: 'Network Removed', message: `${network.name} deleted.` }); if (editingId === network.network_id) resetForm(); setReload((value) => value + 1); }).catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to delete network.'));
    }} />
  </div>;
}
