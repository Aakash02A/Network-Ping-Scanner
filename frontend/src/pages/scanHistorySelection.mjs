/** Keep the selected row constrained to the currently visible scan IDs. */
export function resolveVisibleScanId(visibleIds, selectedId) {
  return visibleIds.includes(selectedId) ? selectedId : visibleIds[0] ?? '';
}
