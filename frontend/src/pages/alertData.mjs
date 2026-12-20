const PAGE_SIZE = 50;

export function alertDateBounds(date) {
  if (!date) return {};
  const [year, month, day] = date.split('-').map(Number);
  if (!year || !month || !day) return {};
  const start = new Date(year, month - 1, day);
  const next = new Date(year, month - 1, day + 1);
  if (Number.isNaN(start.getTime()) || Number.isNaN(next.getTime())) return {};
  const endMilliseconds = new Date(next.getTime() - 1).toISOString();
  const endTime = endMilliseconds.replace(/\.(\d{3})Z$/, '.$1999Z');
  return { start_time: start.toISOString(), end_time: endTime };
}

export function buildAlertQuery(tab, search, date, type, offset = 0) {
  const query = { limit: PAGE_SIZE, offset };
  const value = search.trim();
  if (value) query.search = value;
  if (tab === 'Critical' || tab === 'Warning' || tab === 'Info') query.severity = tab;
  if (tab === 'Active' || tab === 'Acknowledged' || tab === 'Resolved') query.status = tab;
  if (type) query.type = type;
  return { ...query, ...alertDateBounds(date) };
}

export function selectAlert(items, selectedId) {
  return items.find((item) => item.alert_id === selectedId) ?? items[0] ?? null;
}

export function mergeAlertPage(existing, incoming) {
  const byId = new Map(existing.map((item) => [item.alert_id, item]));
  for (const item of incoming) byId.set(item.alert_id, item);
  return [...byId.values()];
}

export function loadDashboardAlerts(api) {
  return Promise.all([
    api.alertSummary(),
    api.listAlerts({ status: 'Active', limit: 5, offset: 0 }),
    api.listAlerts({ status: 'Acknowledged', limit: 5, offset: 0 }),
  ]).then(([summary, open, acknowledged]) => ({
    summary,
    items: [...open.items, ...acknowledged.items]
      .sort((left, right) => Date.parse(right.triggered_at) - Date.parse(left.triggered_at))
      .slice(0, 5),
  }));
}

export function createAlertListController(api) {
  let sequence = 0;
  return {
    async list(query) {
      const current = ++sequence;
      try {
        const response = await api.listAlerts(query);
        return current === sequence ? { kind: 'success', response } : { kind: 'stale' };
      } catch (error) {
        return current === sequence
          ? { kind: 'error', message: error instanceof Error ? error.message : 'Alert data could not be loaded.' }
          : { kind: 'stale' };
      }
    },
    cancel() { sequence += 1; },
  };
}
