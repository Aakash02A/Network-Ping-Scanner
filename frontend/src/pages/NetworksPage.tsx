import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Edit3,
  Network,
  Play,
  Plus,
  Server,
  Trash2,
} from 'lucide-react';
import { SampleDataBadge } from '../components/StatusBadge';
import {
  ConfirmationModal,
  DataTableContainer,
  EmptyState,
  MetricCard,
  PageHeader,
  SearchInput,
} from '../components/ui';
import { useNoc } from '../context/NocContext';
import type { SavedNetwork } from '../types/noc';

export function NetworksPage() {
  const { networks, addOrUpdateNetwork, deleteNetwork, launchScanForTarget, showToast } = useNoc();

  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [networkAddress, setNetworkAddress] = useState('');
  const [cidr, setCidr] = useState('');
  const [ipRange, setIpRange] = useState('');
  const [capacity, setCapacity] = useState<number>(254);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SavedNetwork | null>(null);

  const filteredNetworks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return networks.filter(
      (n) =>
        !q ||
        n.name.toLowerCase().includes(q) ||
        n.cidr.toLowerCase().includes(q) ||
        n.networkAddress.toLowerCase().includes(q)
    );
  }, [networks, search]);

  const totalDiscovered = useMemo(
    () => networks.reduce((s, n) => s + n.discovered, 0),
    [networks]
  );
  const totalCapacity = useMemo(
    () => networks.reduce((s, n) => s + n.capacity, 0),
    [networks]
  );
  const staleCount = useMemo(
    () => networks.filter((n) => n.stale).length,
    [networks]
  );

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setNetworkAddress('');
    setCidr('');
    setIpRange('');
    setCapacity(254);
    setFormError(null);
  };

  const handleEdit = (net: SavedNetwork) => {
    setEditingId(net.id);
    setName(net.name);
    setNetworkAddress(net.networkAddress);
    setCidr(net.cidr);
    setIpRange(net.ipRange);
    setCapacity(net.capacity);
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !cidr.trim()) {
      setFormError('Subnet Name and CIDR Notation are required.');
      return;
    }
    const addr = networkAddress.trim() || cidr.split('/')[0];
    const range = ipRange.trim() || `${addr} range`;

    addOrUpdateNetwork({
      id: editingId ?? undefined,
      name: name.trim(),
      networkAddress: addr,
      cidr: cidr.trim(),
      ipRange: range,
      capacity: Math.max(1, Number(capacity) || 254),
    });

    showToast({
      tone: 'success',
      title: editingId ? 'Subnet Updated' : 'Subnet Added',
      message: `${name.trim()} (${cidr.trim()}) saved locally.`,
    });
    resetForm();
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Managed Subnets & VLANs"
        subtitle="Organize CIDR blocks, monitor IP capacity utilization, and launch targeted subnet sweeps"
        badge={<SampleDataBadge />}
      />

      {/* 4 Summary Cards */}
      <section aria-label="Subnet summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Saved Subnets"
          value={networks.length}
          supporting="Configured CIDR ranges"
          icon={<Network className="w-4 h-4" strokeWidth={1.9} />}
          tone="accent"
        />
        <MetricCard
          label="Discovered Hosts"
          value={totalDiscovered}
          supporting="Mapped across subnets"
          icon={<Server className="w-4 h-4" strokeWidth={1.9} />}
          tone="success"
        />
        <MetricCard
          label="Total Address Space"
          value={totalCapacity}
          supporting={`${totalCapacity > 0 ? Math.round((totalDiscovered / totalCapacity) * 100) : 0}% allocated`}
          icon={<Network className="w-4 h-4" strokeWidth={1.9} />}
          tone="info"
        />
        <MetricCard
          label="Stale Subnets"
          value={staleCount}
          supporting="Due for rescan"
          icon={<AlertCircle className="w-4 h-4" strokeWidth={1.9} />}
          tone={staleCount > 0 ? 'warning' : 'success'}
        />
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Subnets Table (8 cols) */}
        <DataTableContainer
          className="xl:col-span-8"
          title="Configured Subnets"
          subtitle={`${filteredNetworks.length} networks in local registry`}
          headerActions={
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Filter subnet or CIDR…"
              className="w-full sm:w-[230px]"
            />
          }
        >
          {filteredNetworks.length === 0 ? (
            <EmptyState
              icon={<Network className="w-5 h-5" strokeWidth={1.85} />}
              title="No Subnets Found"
              description="Add a subnet profile on the right or clear your filter."
            />
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-noc-border bg-noc-surface/40">
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Network Name
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    CIDR
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Utilization
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted">
                    Last Scan
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-noc-text-muted text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-noc-border-subtle">
                {filteredNetworks.map((net) => {
                  const pct = Math.min(100, Math.round((net.discovered / Math.max(1, net.capacity)) * 100));
                  return (
                    <tr key={net.id} className="hover:bg-noc-surface/45 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex flex-col">
                          <span className="text-[13px] font-medium text-noc-text">{net.name}</span>
                          <span className="font-mono text-[11.5px] text-noc-text-muted">
                            {net.ipRange}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[12.5px] tabular-nums text-noc-accent">
                        {net.cidr}
                      </td>
                      <td className="px-4 py-3 min-w-[150px]">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between text-[11.5px] font-mono tabular-nums">
                            <span className="text-noc-text">
                              {net.discovered} / {net.capacity}
                            </span>
                            <span className="text-noc-text-muted">{pct}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-noc-surface overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                net.stale ? 'bg-noc-warning' : 'bg-noc-accent'
                              }`}
                              style={{ width: `${Math.max(4, pct)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-[12px] font-mono ${
                            net.stale ? 'text-noc-warning' : 'text-noc-text-secondary'
                          }`}
                        >
                          {net.lastScan}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => launchScanForTarget(net.cidr)}
                            className="h-7 px-2.5 rounded-[6px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[11.5px] font-medium inline-flex items-center gap-1 transition-colors"
                          >
                            <Play className="w-3 h-3 fill-current" strokeWidth={2} />
                            <span>Scan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEdit(net)}
                            aria-label={`Edit ${net.name}`}
                            className="h-7 w-7 rounded-[6px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-noc-text-secondary hover:text-noc-text inline-flex items-center justify-center transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" strokeWidth={1.9} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(net)}
                            aria-label={`Delete ${net.name}`}
                            className="h-7 w-7 rounded-[6px] border border-noc-border bg-noc-surface hover:bg-[color:var(--noc-critical-soft)] text-noc-text-secondary hover:text-noc-critical inline-flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </DataTableContainer>

        {/* Add / Edit Subnet Form (4 cols) */}
        <section className="xl:col-span-4 noc-card p-5 sm:p-6 flex flex-col gap-4">
          <header className="pb-3 border-b border-noc-border-subtle">
            <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-noc-text">
              {editingId ? 'Edit Subnet Profile' : 'Add Subnet Profile'}
            </h3>
            <p className="text-[12px] text-noc-text-secondary mt-0.5">
              Define CIDR parameters for recurring ICMP discovery sweeps
            </p>
          </header>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            {formError && (
              <div className="px-3 py-2 rounded-[8px] bg-[color:var(--noc-critical-soft)] border border-noc-critical/30 text-[12px] text-noc-critical">
                {formError}
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">Subnet Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., DMZ Services VLAN"
                className="noc-input h-9 px-3 text-[13px]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[12.5px] font-medium text-noc-text">CIDR</span>
                <input
                  type="text"
                  value={cidr}
                  onChange={(e) => setCidr(e.target.value)}
                  placeholder="10.20.0.0/24"
                  className="noc-input h-9 px-3 font-mono text-[12.5px]"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12.5px] font-medium text-noc-text">Host Capacity</span>
                <input
                  type="number"
                  min={1}
                  max={65534}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value) || 254)}
                  className="noc-input h-9 px-3 font-mono text-[12.5px] tabular-nums"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">Network Address</span>
              <input
                type="text"
                value={networkAddress}
                onChange={(e) => setNetworkAddress(e.target.value)}
                placeholder="10.20.0.0"
                className="noc-input h-9 px-3 font-mono text-[12.5px]"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-noc-text">Usable IP Range</span>
              <input
                type="text"
                value={ipRange}
                onChange={(e) => setIpRange(e.target.value)}
                placeholder="10.20.0.1 – 10.20.0.254"
                className="noc-input h-9 px-3 font-mono text-[12.5px]"
              />
            </label>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="submit"
                className="flex-1 h-9 px-4 rounded-[8px] bg-noc-accent hover:bg-noc-accent-hover text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" strokeWidth={2} />
                <span>{editingId ? 'Save Changes' : 'Add Subnet'}</span>
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="h-9 px-3.5 rounded-[8px] border border-noc-border bg-noc-surface hover:bg-noc-surface-hover text-[13px] font-medium text-noc-text transition-colors"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>
      </div>

      <ConfirmationModal
        open={pendingDelete !== null}
        title="Delete Subnet Profile"
        description={`Remove "${pendingDelete?.name ?? ''}" (${pendingDelete?.cidr ?? ''}) from your saved networks list?`}
        confirmLabel="Delete Subnet"
        tone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            deleteNetwork(pendingDelete.id);
            showToast({
              tone: 'warning',
              title: 'Subnet Removed',
              message: `${pendingDelete.name} deleted from local registry.`,
            });
            if (editingId === pendingDelete.id) resetForm();
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
