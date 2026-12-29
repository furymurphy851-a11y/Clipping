"""Smart emphasis zoom ('punch-in') planner for energy spikes and jump cuts."""

from dataclasses import dataclass
from typing import Literal, Sequence

ZoomTriggerMode = Literal["auto", "keyword"]
ZoomStrength = Literal[1.08, 1.14, 1.20]


@dataclass(frozen=True)
class ZoomEvent:
    start_sec: float
    end_sec: float
    zoom: float
    reason: str


def plan_emphasis_zooms(
    duration_sec: float,
    cut_timestamps: Sequence[float] = (),
    energy_spike_timestamps: Sequence[float] = (),
    keyword_timestamps: Sequence[float] = (),
    strength: float = 1.14,
    mode: ZoomTriggerMode = "auto",
    event_duration_sec: float = 2.4,
    min_gap_sec: float = 3.0,
) -> list[ZoomEvent]:
    """Generate non-overlapping, smooth emphasis zoom events."""
    clamped_strength = max(1.05, min(strength, 1.25))
    candidates: list[tuple[float, str]] = []

    if mode == "auto":
        for t in cut_timestamps:
            candidates.append((t, "jump_cut"))
        for t in energy_spike_timestamps:
            candidates.append((t, "energy_spike"))
    else:
        for t in keyword_timestamps:
            candidates.append((t, "keyword_emphasis"))

    candidates.sort(key=lambda item: item[0])
    events: list[ZoomEvent] = []
    last_end = -min_gap_sec

    for t, reason in candidates:
        start = max(0.0, round(t, 3))
        if start < last_end + min_gap_sec:
            continue
        end = min(round(duration_sec, 3), round(start + event_duration_sec, 3))
        if end <= start:
            continue
        events.append(ZoomEvent(start_sec=start, end_sec=end, zoom=round(clamped_strength, 2), reason=reason))
        last_end = end

    return events
