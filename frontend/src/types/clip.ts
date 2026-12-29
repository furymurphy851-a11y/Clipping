export type AspectRatio = "9:16" | "1:1" | "16:9";
export type FocusMode = "auto_speaker" | "screen_focus" | "split_stack" | "manual_override";
export type JobStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

export interface CropKeyframe {
  time_sec: number;
  x: number;
  y: number;
  zoom: number;
}

export interface Clip {
  id: string;
  project_id: string;
  source_video_id: string;
  title: string;
  opening_hook: string;
  rationale: string;
  hook_score: number;
  start_sec: number;
  end_sec: number;
  aspect_ratio: AspectRatio;
  focus_mode: FocusMode;
  crop_keyframes: CropKeyframe[];
  captions_enabled: boolean;
  word_highlight: boolean;
  trim_silence: boolean;
  punch_zoom: boolean;
  loudnorm_enabled: boolean;
  export_path?: string | null;
  srt_path?: string | null;
  video_url?: string | null;
  thumbnail_url?: string | null;
}

export interface RenderJob {
  id: string;
  clip_id: string;
  job_type: string;
  status: JobStatus;
  progress: number;
  attempts: number;
  max_attempts: number;
  error_message?: string | null;
  output_path?: string | null;
  created_at: string;
  updated_at: string;
}
