"""Deterministic alert thresholds evaluated only from persisted monitor observations."""

from datetime import datetime

CONSECUTIVE_OBSERVATIONS = 3


def _timestamp(row: dict) -> datetime:
    return datetime.fromisoformat(row["observed_at"].replace("Z", "+00:00"))


def _continuous(rows: list[dict], max_gap_seconds: float) -> bool:
    return all(
        (_timestamp(rows[index]) - _timestamp(rows[index + 1])).total_seconds() <= max_gap_seconds
        for index in range(len(rows) - 1)
    )


def starts_streak(rows: list[dict], predicate, *, max_gap_seconds: float) -> bool:
    """Whether the newest three rows start a qualifying run, newest first."""
    if len(rows) < CONSECUTIVE_OBSERVATIONS:
        return False
    current = rows[:CONSECUTIVE_OBSERVATIONS]
    if not all(predicate(row) for row in current) or not _continuous(current, max_gap_seconds):
        return False
    if len(rows) == CONSECUTIVE_OBSERVATIONS:
        return True
    previous = rows[CONSECUTIVE_OBSERVATIONS]
    gap = (_timestamp(current[-1]) - _timestamp(previous)).total_seconds()
    return gap > max_gap_seconds or not predicate(previous)


def is_no_response(row: dict) -> bool:
    return row["outcome"] == "no_response"
