"""Pure, testable FFmpeg filter-graph builder for 9:16 and 1:1 reframing + SRT export."""

from dataclasses import dataclass
from typing import Any, Optional

from .tracking import (
    AspectRatio,
    TARGET_DIMENSIONS,
    compute_crop_rect,
    compute_split_stack_rects,
)


@dataclass(frozen=True)
class RenderOptions:
    input_path: str
    output_path: str
    src_width: int
    src_height: int
    start_sec: float
    end_sec: float
    aspect_ratio: AspectRatio = "9:16"
    focus_mode: str = "auto_speaker"
    crop_keyframes: tuple[dict[str, Any], ...] = ()
    captions_enabled: bool = True
    word_highlight: bool = True
    srt_path: Optional[str] = None
    trim_silence: bool = False
    punch_zoom: bool = True
    loudnorm_enabled: bool = True


def _format_srt_time(seconds: float) -> str:
    ms_total = max(0, int(round(seconds * 1000)))
    hours = ms_total // 3_600_000
    minutes = (ms_total % 3_600_000) // 60_000
    secs = (ms_total % 60_000) // 1000
    ms = ms_total % 1000
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{ms:03d}"


def build_srt_from_words(
    words: list[dict[str, Any]],
    clip_start: float,
    clip_end: float,
    max_words_per_line: int = 5,
) -> str:
    """Build an SRT caption string offset relative to clip_start."""
    selected = [
        w for w in words
        if float(w.get("end", 0)) > clip_start and float(w.get("start", 0)) < clip_end
    ]
    if not selected:
        return ""

    blocks: list[str] = []
    idx = 1
    for i in range(0, len(selected), max_words_per_line):
        chunk = selected[i:i + max_words_per_line]
        start = max(0.0, float(chunk[0]["start"]) - clip_start)
        end = max(start + 0.15, float(chunk[-1]["end"]) - clip_start)
        text = " ".join(str(w.get("word", "")).strip() for w in chunk).strip()
        if not text:
            continue
        blocks.append(f"{idx}\n{_format_srt_time(start)} --> {_format_srt_time(end)}\n{text}\n")
        idx += 1
    return "\n".join(blocks)


def _escape_ffmpeg_path(path: str) -> str:
    return path.replace("\\", "/").replace(":", "\\:")


def build_ffmpeg_command(opts: RenderOptions) -> list[str]:
    """Construct the complete FFmpeg command list with filter_complex for 9:16 or 1:1 export."""
    out_w, out_h = TARGET_DIMENSIONS[opts.aspect_ratio]
    duration = max(0.1, round(opts.end_sec - opts.start_sec, 3))

    # Determine focus center from keyframes or defaults
    cx, cy, zoom = 0.5, 0.5, 1.0
    if opts.crop_keyframes:
        first_kf = opts.crop_keyframes[0]
        cx = float(first_kf.get("x", 0.5))
        cy = float(first_kf.get("y", 0.5))
        zoom = float(first_kf.get("zoom", 1.0))

    if opts.punch_zoom and zoom < 1.06:
        # Subtle punch-in framing boost
        zoom = 1.06

    filter_parts: list[str] = []
    video_label = "[v_framed]"

    if opts.aspect_ratio == "9:16" and opts.focus_mode == "split_stack":
        top_rect, bottom_rect = compute_split_stack_rects(opts.src_width, opts.src_height)
        filter_parts.append(
            f"[0:v]{top_rect.as_ffmpeg_crop()},scale={out_w}:{out_h // 2}:flags=lanczos[top]"
        )
        filter_parts.append(
            f"[0:v]{bottom_rect.as_ffmpeg_crop()},scale={out_w}:{out_h // 2}:flags=lanczos[bot]"
        )
        filter_parts.append(f"[top][bot]vstack=inputs=2{video_label}")
    else:
        rect = compute_crop_rect(
            opts.src_width,
            opts.src_height,
            opts.aspect_ratio,
            center_x_norm=cx,
            center_y_norm=cy,
            zoom=zoom,
        )
        filter_parts.append(
            f"[0:v]{rect.as_ffmpeg_crop()},scale={out_w}:{out_h}:flags=lanczos,setsar=1{video_label}"
        )

    current_v = video_label
    if opts.captions_enabled and opts.srt_path:
        escaped_srt = _escape_ffmpeg_path(opts.srt_path)
        force_style = (
            "FontName=Arial,FontSize=20,Bold=1,"
            "PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=2,Shadow=1,"
            "Alignment=2,MarginV=120"
        )
        if opts.word_highlight:
            force_style = force_style.replace("Outline=2", "Outline=3")
        filter_parts.append(
            f"{current_v}subtitles='{escaped_srt}':force_style='{force_style}'[v_out]"
        )
        current_v = "[v_out]"

    audio_filters: list[str] = []
    if opts.trim_silence:
        audio_filters.append(
            "silenceremove=stop_periods=-1:stop_duration=0.45:stop_threshold=-40dB"
        )
    if opts.loudnorm_enabled:
        audio_filters.append("loudnorm=I=-14:TP=-1.5:LRA=11")

    if audio_filters:
        filter_parts.append(f"[0:a]{','.join(audio_filters)}[a_out]")
        audio_map = "[a_out]"
    else:
        audio_map = "0:a?"

    cmd = [
        "ffmpeg",
        "-y",
        "-ss", str(round(opts.start_sec, 3)),
        "-t", str(duration),
        "-i", opts.input_path,
        "-filter_complex", ";".join(filter_parts),
        "-map", current_v,
        "-map", audio_map,
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "20",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-b:a", "192k",
        "-movflags", "+faststart",
        opts.output_path,
    ]
    return cmd
