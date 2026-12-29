"""11 visual caption presets from gg.jpg mapped to backend/fonts/ with caption_scale support."""

from pathlib import Path
from typing import Any, Literal, Sequence

FONTS_DIR = Path(__file__).resolve().parents[2] / "fonts"

CaptionPresetId = Literal[
    "brown_bold",
    "lazy_yellow",
    "quick_violet",
    "the_quick_accent",
    "brown_lower_heavy",
    "brown_fox_clean",
    "brown_lower_tight",
    "brown_fox_caps",
    "stacked_editorial",
    "podcast_pop_lower",
    "podcast_pop_wide",
]

CAPTION_PRESETS: dict[str, dict[str, Any]] = {
    "brown_bold": {
        "label": "BROWN Bold",
        "font": "Anton",
        "size": 30,
        "primary": "&H00FFFFFF",
        "highlight": "&H00F8BD38",
        "outline_color": "&H00000000",
        "outline": 6,
        "shadow": 3,
        "italic": 0,
        "uppercase": True,
    },
    "lazy_yellow": {
        "label": "LAZY Yellow",
        "font": "Anton",
        "size": 30,
        "primary": "&H0026E0FF",
        "highlight": "&H00FFFFFF",
        "outline_color": "&H00000000",
        "outline": 5,
        "shadow": 4,
        "italic": 0,
        "uppercase": True,
    },
    "quick_violet": {
        "label": "QUICK Violet",
        "font": "Anton",
        "size": 30,
        "primary": "&H00FFFFFF",
        "highlight": "&H00E879F9",
        "outline_color": "&H00D45598",
        "outline": 4,
        "shadow": 4,
        "italic": -1,
        "uppercase": True,
    },
    "the_quick_accent": {
        "label": "THE QUICK Red",
        "font": "Anton",
        "size": 28,
        "primary": "&H00FFFFFF",
        "highlight": "&H003838EF",
        "outline_color": "&H00000000",
        "outline": 5,
        "shadow": 2,
        "italic": 0,
        "uppercase": True,
    },
    "brown_lower_heavy": {
        "label": "brown Heavy",
        "font": "Inter",
        "size": 30,
        "primary": "&H00FFFFFF",
        "highlight": "&H00F8BD38",
        "outline_color": "&H00000000",
        "outline": 6,
        "shadow": 3,
        "italic": 0,
        "uppercase": False,
    },
    "brown_fox_clean": {
        "label": "BROWN FOX Clean",
        "font": "Inter",
        "size": 24,
        "primary": "&H00FFFFFF",
        "highlight": "&H00F8BD38",
        "outline_color": "&H00000000",
        "outline": 2,
        "shadow": 2,
        "italic": 0,
        "uppercase": True,
    },
    "brown_lower_tight": {
        "label": "brown Tight",
        "font": "Inter",
        "size": 28,
        "primary": "&H00FFFFFF",
        "highlight": "&H00F8BD38",
        "outline_color": "&H00000000",
        "outline": 4,
        "shadow": 2,
        "italic": 0,
        "uppercase": False,
    },
    "brown_fox_caps": {
        "label": "BROWN FOX Caps",
        "font": "Inter",
        "size": 23,
        "primary": "&H00F8FAFC",
        "highlight": "&H00F8BD38",
        "outline_color": "&H00000000",
        "outline": 2,
        "shadow": 3,
        "italic": 0,
        "uppercase": True,
    },
    "stacked_editorial": {
        "label": "Editorial Mix",
        "font": "Playfair Display",
        "size": 28,
        "primary": "&H00FFFFFF",
        "highlight": "&H0026E0FF",
        "outline_color": "&H00000000",
        "outline": 3,
        "shadow": 2,
        "italic": -1,
        "uppercase": False,
    },
    "podcast_pop_lower": {
        "label": "Pop Lower",
        "font": "Anton",
        "size": 30,
        "primary": "&H00FFFFFF",
        "highlight": "&H0038D9FF",
        "outline_color": "&H00000000",
        "outline": 7,
        "shadow": 3,
        "italic": 0,
        "uppercase": False,
    },
    "podcast_pop_wide": {
        "label": "Pop Wide",
        "font": "Inter",
        "size": 29,
        "primary": "&H00FFFFFF",
        "highlight": "&H0038D9FF",
        "outline_color": "&H00000000",
        "outline": 6,
        "shadow": 2,
        "italic": 0,
        "uppercase": False,
        "spacing": 2,
    },
}


def ffmpeg_ass_filter(ass_path: str) -> str:
    """Return an FFmpeg libass filter string with explicit fontsdir pointing to backend/fonts/."""
    escaped_ass = ass_path.replace("\\", "/").replace(":", "\\:")
    escaped_fonts = str(FONTS_DIR).replace("\\", "/").replace(":", "\\:")
    return f"ass='{escaped_ass}':fontsdir='{escaped_fonts}'"


def _fmt_ass(seconds: float) -> str:
    cs = max(0, int(round(seconds * 100)))
    return f"{cs // 360000}:{(cs % 360000) // 6000:02d}:{(cs % 6000) // 100:02d}.{cs % 100:02d}"


def build_ass_from_segments(
    segments: Sequence[dict[str, Any]],
    style_id: str = "brown_bold",
    placement: str = "bottom",
    width: int = 1080,
    height: int = 1920,
    caption_scale: float = 1.0,
) -> str:
    """Build deterministic ASS subtitles from user-edited caption segments & highlight flags."""
    cfg = CAPTION_PRESETS.get(style_id, CAPTION_PRESETS["brown_bold"])
    scale = max(0.5, min(2.0, float(caption_scale)))
    font_size = max(12, int(round(cfg["size"] * scale)))
    outline = max(1, int(round(cfg["outline"] * scale)))
    shadow = max(0, int(round(cfg["shadow"] * scale)))
    spacing = int(cfg.get("spacing", 0))

    align_map = {"top": (8, 120), "center": (5, 0), "bottom": (2, 160)}
    align, margin_v = align_map.get(placement, (2, 160))

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {width}
PlayResY: {height}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{cfg['font']},{font_size},{cfg['primary']},{cfg['highlight']},{cfg['outline_color']},&H00000000,-1,{cfg['italic']},0,0,100,100,{spacing},0,1,{outline},{shadow},{align},40,40,{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header]
    for seg in segments:
        start = float(seg.get("start", 0.0))
        end = max(start + 0.15, float(seg.get("end", start + 1.0)))
        words = seg.get("words") or []
        if words:
            rendered_words = []
            for w in words:
                token = str(w.get("word", "")).strip()
                if not token:
                    continue
                if cfg["uppercase"]:
                    token = token.upper()
                if w.get("highlight"):
                    token = f"{{\\c{cfg['highlight']}}}{token}{{\\c{cfg['primary']}}}"
                rendered_words.append(token)
            text = " ".join(rendered_words)
        else:
            raw = str(seg.get("text", "")).strip()
            text = raw.upper() if cfg["uppercase"] else raw
        if text:
            lines.append(f"Dialogue: 0,{_fmt_ass(start)},{_fmt_ass(end)},Default,,0,0,0,,{text}")

    return "\n".join(lines) + "\n"
