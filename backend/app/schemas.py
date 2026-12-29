from typing import Literal, Optional
from pydantic import BaseModel, Field

AspectRatio = Literal["9:16", "1:1", "16:9"]
FocusMode = Literal["auto_speaker", "screen_focus", "split_stack", "manual_override"]
JobStatus = Literal["queued", "running", "completed", "failed", "cancelled"]
JobType = Literal["ingest", "transcribe", "discover", "render"]


class CropKeyframe(BaseModel):
    time_sec: float = Field(ge=0.0)
    # Normalized center coordinates [0, 1] and optional zoom factor
    x: float = Field(default=0.5, ge=0.0, le=1.0)
    y: float = Field(default=0.5, ge=0.0, le=1.0)
    zoom: float = Field(default=1.0, ge=1.0, le=3.0)


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=500)


class ProjectOut(BaseModel):
    id: str
    name: str
    description: str
    created_at: str
    updated_at: str


class SourceInspectRequest(BaseModel):
    url: str


class YouTubeIngestRequest(BaseModel):
    project_id: str
    url: str
    accept_tos: bool = False
    source_start: Optional[str] = None
    source_end: Optional[str] = None
    target_duration: Literal[10, 15, 30, 60] = 30
    num_clips: int = Field(default=3, ge=1, le=20)


class ChunkUploadInit(BaseModel):
    project_id: str
    filename: str
    total_size: int = Field(gt=0)
    total_chunks: int = Field(gt=0)


class ClipUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=160)
    opening_hook: Optional[str] = Field(default=None, max_length=240)
    start_sec: Optional[float] = Field(default=None, ge=0.0)
    end_sec: Optional[float] = Field(default=None, gt=0.0)
    aspect_ratio: Optional[AspectRatio] = None
    focus_mode: Optional[FocusMode] = None
    crop_keyframes: Optional[list[CropKeyframe]] = None
    captions_enabled: Optional[bool] = None
    word_highlight: Optional[bool] = None
    trim_silence: Optional[bool] = None
    punch_zoom: Optional[bool] = None
    loudnorm_enabled: Optional[bool] = None


class BatchExportRequest(BaseModel):
    clip_ids: list[str] = Field(min_length=1)


class RenderJobOut(BaseModel):
    id: str
    clip_id: str
    job_type: JobType
    status: JobStatus
    progress: float
    attempts: int
    max_attempts: int
    error_message: Optional[str] = None
    output_path: Optional[str] = None
    ffmpeg_cmd: Optional[str] = None
    created_at: str
    updated_at: str
