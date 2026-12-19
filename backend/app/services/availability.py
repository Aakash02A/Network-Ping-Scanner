"""Availability math over persisted monitoring observations only."""
from datetime import datetime, timedelta, timezone
import heapq


def parse_time(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def calculate(observations, start: datetime, end: datetime):
    # An observation supports at most its session interval. Its support ends sooner
    # when that same target/session is observed again. No-response is the only
    # outcome counted as confirmed non-response; errors and uncovered time are unknown.
    ordered = sorted(observations, key=lambda o: (o["session_id"], o["target_id"] or "", parse_time(o["observed_at"])))
    next_at = {}
    for current, following in zip(ordered, ordered[1:]):
        if (current["session_id"], current["target_id"]) == (following["session_id"], following["target_id"]):
            next_at[id(current)] = parse_time(following["observed_at"])
    segments = []
    for row in ordered:
        observed = parse_time(row["observed_at"])
        left = max(start, observed)
        right = min(end, observed + timedelta(seconds=row["interval_seconds"]))
        if id(row) in next_at:
            right = min(right, next_at[id(row)])
        if right > left:
            segments.append((left, right, row["outcome"], observed))

    # Merge overlapping sessions by selecting the most recently observed supported
    # outcome at each instant; this prevents counting any time twice.
    events = {}
    for index, segment in enumerate(segments):
        events.setdefault(segment[0], [[], []])[1].append(index)
        events.setdefault(segment[1], [[], []])[0].append(index)
    points = sorted({start, end, *events})
    active = set()
    latest = []
    uptime = downtime = 0.0
    for left, right in zip(points, points[1:]):
        ending, beginning = events.get(left, ([], []))
        for index in ending:
            active.discard(index)
        for index in beginning:
            active.add(index)
            heapq.heappush(latest, (-segments[index][3].timestamp(), index))
        while latest and latest[0][1] not in active:
            heapq.heappop(latest)
        if right <= left:
            continue
        if not latest:
            continue
        chosen = segments[latest[0][1]]
        seconds = (right - left).total_seconds()
        if chosen[2] == "response":
            uptime += seconds
        elif chosen[2] == "no_response":
            downtime += seconds
    span = (end - start).total_seconds()
    known = uptime + downtime
    return {
        "uptime_seconds": round(uptime, 3),
        "confirmed_non_response_seconds": round(downtime, 3),
        "unknown_seconds": round(max(0.0, span - known), 3),
        "availability_percentage": round(uptime / known * 100, 3) if known else None,
        "coverage_percentage": round(known / span * 100, 3) if span else 0.0,
    }
