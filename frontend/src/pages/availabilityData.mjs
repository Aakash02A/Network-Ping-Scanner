export function localDateValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function periodRange(startDate, endDate) {
  return {
    start_time: new Date(`${startDate}T00:00:00`).toISOString(),
    end_time: new Date(`${endDate}T23:59:59.999`).toISOString(),
  };
}

/** Combine each device's ordered history by bucket position, not rolling timestamp text. */
export function aggregateHistoryBuckets(records) {
  const byIndex = new Map();
  for (const record of records) {
    record.history.items.forEach((point, index) => {
      const bucket = byIndex.get(index) ?? {
        index,
        start: point.start_time,
        uptime: 0,
        down: 0,
        unknown: 0,
        availability: null,
      };
      bucket.uptime += point.uptime_seconds;
      bucket.down += point.confirmed_non_response_seconds;
      bucket.unknown += point.unknown_seconds;
      const known = bucket.uptime + bucket.down;
      bucket.availability = known > 0 && bucket.unknown === 0 ? bucket.uptime / known * 100 : null;
      byIndex.set(index, bucket);
    });
  }
  return [...byIndex.values()].sort((a, b) => a.index - b.index);
}
