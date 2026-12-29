"""Timestamp clamping, aspect ratio math, and focus-tracking smoothing utilities."""

from dataclasses import dataclass
from typing import Literal, Sequence

AspectRatio = Literal["9:16", "1:1"]

TARGET_DIMENSIONS: dict[AspectRatio, tuple[int, int]] = {
    "9:16": (1080, 1920),
    "1:1": (1080, 1080),
}

RATIO_VALUES: dict[AspectRatio, float] = {
    "9:16": 9.0 / 16.0,
    "1:1": 1.0,
}


@dataclass(frozen=True)
class CropRect:
    x: int
    y: int
    width: int
    height: int

    def as_ffmpeg_crop(self) -> str:
        return f"crop={self.width}:{self.height}:{self.x}:{self.y}"


def clamp_timestamps(
    start_sec: float,
    end_sec: float,
    duration_sec: float,
    min_clip_sec: float = 3.0,
    max_clip_sec: float = 180.0,
) -> tuple[float, float]:
    """Clamp clip start/end timestamps to valid bounds within the source duration."""
    if duration_sec <= 0:
        raise ValueError("duration_sec must be greater than 0")

    start = max(0.0, min(start_sec, duration_sec))
    end = max(0.0, min(end_sec, duration_sec))

    if end < start:
        start, end = end, start

    # Enforce maximum clip duration
    if end - start > max_clip_sec:
        end = min(duration_sec, start + max_clip_sec)

    # Enforce minimum clip duration if source is long enough
    effective_min = min(min_clip_sec, duration_sec)
    if end - start < effective_min:
        if start + effective_min <= duration_sec:
            end = start + effective_min
        else:
            start = max(0.0, duration_sec - effective_min)
            end = duration_sec

    return round(start, 3), round(end, 3)


def _even(value: float) -> int:
    """Round to nearest even integer >= 2 for H.264/yuv420p compatibility."""
    rounded = int(round(value))
    if rounded % 2 != 0:
        rounded -= 1
    return max(2, rounded)


def compute_crop_rect(
    src_width: int,
    src_height: int,
    aspect_ratio: AspectRatio,
    center_x_norm: float = 0.5,
    center_y_norm: float = 0.5,
    zoom: float = 1.0,
) -> CropRect:
    """Compute a pixel-accurate, even-dimension crop rectangle clamped inside the source frame."""
    if src_width < 2 or src_height < 2:
        raise ValueError("Source dimensions must be at least 2x2")
    if aspect_ratio not in RATIO_VALUES:
        raise ValueError(f"Unsupported aspect ratio: {aspect_ratio}")

    zoom = max(1.0, min(zoom, 3.0))
    target_ratio = RATIO_VALUES[aspect_ratio]
    src_ratio = src_width / src_height

    if src_ratio > target_ratio:
        # Source is wider than target: crop width
        base_h = src_height
        base_w = base_h * target_ratio
    else:
        # Source is taller than target: crop height
        base_w = src_width
        base_h = base_w / target_ratio

    crop_w = _even(base_w / zoom)
    crop_h = _even(base_h / zoom)

    crop_w = min(crop_w, _even(src_width))
    crop_h = min(crop_h, _even(src_height))

    cx = max(0.0, min(center_x_norm, 1.0)) * src_width
    cy = max(0.0, min(center_y_norm, 1.0)) * src_height

    x = int(round(cx - crop_w / 2.0))
    y = int(round(cy - crop_h / 2.0))

    x = max(0, min(x, src_width - crop_w))
    y = max(0, min(y, src_height - crop_h))

    # Keep offsets even for clean chroma subsampling
    if x % 2 != 0:
        x = max(0, x - 1)
    if y % 2 != 0:
        y = max(0, y - 1)

    return CropRect(x=x, y=y, width=crop_w, height=crop_h)


def compute_split_stack_rects(
    src_width: int,
    src_height: int,
    speaker_x_norm: float = 0.25,
    screen_x_norm: float = 0.65,
) -> tuple[CropRect, CropRect]:
    """Compute top (speaker) and bottom (screen/gameplay) crop rects for 9:16 split_stack."""
    # Each panel outputs 1080x960 (ratio 9:8 = 1.125)
    panel_ratio = 1080.0 / 960.0
    if (src_width / src_height) > panel_ratio:
        panel_h = _even(src_height)
        panel_w = _even(panel_h * panel_ratio)
    else:
        panel_w = _even(src_width)
        panel_h = _even(panel_w / panel_ratio)

    def _panel(cx_norm: float) -> CropRect:
        cx = max(0.0, min(cx_norm, 1.0)) * src_width
        x = max(0, min(int(round(cx - panel_w / 2.0)), src_width - panel_w))
        y = max(0, (src_height - panel_h) // 2)
        return CropRect(x=x - (x % 2), y=y - (y % 2), width=panel_w, height=panel_h)

    return _panel(speaker_x_norm), _panel(screen_x_norm)


def apply_deadzone_smoothing(
    targets: Sequence[float],
    deadzone: float = 0.04,
    alpha: float = 0.2,
) -> list[float]:
    """Smooth normalized horizontal/vertical tracking centers with a dead-zone to prevent jitter."""
    if not targets:
        return []
    smoothed = [max(0.0, min(targets[0], 1.0))]
    for raw in targets[1:]:
        clamped = max(0.0, min(raw, 1.0))
        prev = smoothed[-1]
        if abs(clamped - prev) < deadzone:
            smoothed.append(prev)
        else:
            smoothed.append(round(prev + alpha * (clamped - prev), 4))
    return smoothed
