"""Audio polish module: FFmpeg loudnorm (-14 LUFS) and optional light noise reduction."""


def build_audio_polish_filter(
    loudnorm: bool = True,
    noise_reduction: bool = False,
    target_lufs: float = -14.0,
    true_peak: float = -1.5,
    lra: float = 11.0,
) -> str:
    """Build an FFmpeg audio filter string for broadcast-ready short-form audio."""
    filters: list[str] = []
    if noise_reduction:
        filters.append("afftdn=nf=-25")
    if loudnorm:
        filters.append(f"loudnorm=I={target_lufs}:TP={true_peak}:LRA={lra}")
    return ",".join(filters)
