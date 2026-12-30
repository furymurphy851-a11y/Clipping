import type { Clip, RenderJob } from "@/types/clip";

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";
const CHUNK_SIZE = 5 * 1024 * 1024; // 5 MB

export async function listClips(): Promise<Clip[]> {
  const res = await fetch(`${API_BASE}/api/clips`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to load clips");
  return res.json();
}

export async function listJobs(): Promise<RenderJob[]> {
  const res = await fetch(`${API_BASE}/api/jobs`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to load jobs");
  return res.json();
}

export interface SourceMetadata {
  url?: string;
  youtube_id?: string | null;
  title: string;
  duration_sec: number;
  thumbnail_url?: string | null;
  local_file?: File;
  local_preview_url?: string;
}

export async function inspectYouTubeSource(url: string): Promise<SourceMetadata> {
  const res = await fetch(`${API_BASE}/api/source/inspect`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Could not inspect YouTube link." }));
    throw new Error(err.detail || "Could not inspect YouTube link.");
  }
  return res.json();
}

export interface YouTubeIngestOptions {
  source_start?: string;
  source_end?: string;
  target_duration?: 10 | 15 | 30 | 60;
  num_clips?: number;
}

export async function ingestYouTube(
  projectId: string,
  url: string,
  acceptTos: boolean,
  options: YouTubeIngestOptions = {}
) {
  const res = await fetch(`${API_BASE}/api/ingest/youtube`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      project_id: projectId,
      url,
      accept_tos: acceptTos,
      source_start: options.source_start || null,
      source_end: options.source_end || null,
      target_duration: options.target_duration ?? 30,
      num_clips: options.num_clips ?? 3,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "YouTube ingestion failed" }));
    throw new Error(err.detail || "YouTube ingestion failed");
  }
  return res.json();
}

export async function uploadVideoChunked(
  projectId: string,
  file: File,
  onProgress: (pct: number) => void,
  options: { target_duration?: 10 | 15 | 30 | 60; num_clips?: number } = {}
) {
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
  const initRes = await fetch(`${API_BASE}/api/ingest/upload/init`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      project_id: projectId,
      filename: file.name,
      total_size: file.size,
      total_chunks: totalChunks,
    }),
  });
  if (!initRes.ok) {
    const err = await initRes.json().catch(() => ({ detail: "Upload init failed" }));
    throw new Error(err.detail || "Upload init failed");
  }
  const { upload_id } = await initRes.json();

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(file.size, start + CHUNK_SIZE);
    const form = new FormData();
    form.append("upload_id", upload_id);
    form.append("chunk_index", String(i));
    form.append("file", file.slice(start, end), `chunk_${i}`);
    const chunkRes = await fetch(`${API_BASE}/api/ingest/upload/chunk`, { method: "POST", body: form });
    if (!chunkRes.ok) throw new Error(`Chunk ${i + 1}/${totalChunks} upload failed`);
    onProgress(Math.round(((i + 1) / totalChunks) * 90));
  }

  const completeForm = new FormData();
  completeForm.append("project_id", projectId);
  completeForm.append("upload_id", upload_id);
  completeForm.append("filename", file.name);
  completeForm.append("total_chunks", String(totalChunks));
  completeForm.append("target_duration", String(options.target_duration ?? 30));
  completeForm.append("num_clips", String(options.num_clips ?? 3));
  const doneRes = await fetch(`${API_BASE}/api/ingest/upload/complete`, {
    method: "POST",
    body: completeForm,
  });
  if (!doneRes.ok) {
    const err = await doneRes.json().catch(() => ({ detail: "Failed to finalize upload" }));
    throw new Error(err.detail || "Failed to finalize upload");
  }
  onProgress(100);
  return doneRes.json();
}

export async function updateClip(clipId: string, patch: Partial<Clip>): Promise<Clip> {
  const res = await fetch(`${API_BASE}/api/clips/${clipId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error("Failed to update clip");
  return res.json();
}

export async function enqueueRender(clipId: string): Promise<RenderJob> {
  const res = await fetch(`${API_BASE}/api/clips/${clipId}/render`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to enqueue render job");
  return res.json();
}

export async function cancelJob(jobId: string): Promise<RenderJob> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}/cancel`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to cancel job");
  return res.json();
}

export async function retryJob(jobId: string): Promise<RenderJob> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}/retry`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to retry job");
  return res.json();
}

export async function transcribeClip(
  clipId: string
): Promise<{
  clip_id: string;
  segments: { id: string; start: number; end: number; text: string; words: { word: string; start: number; end: number; highlight?: boolean }[] }[];
}> {
  const res = await fetch(`${API_BASE}/api/clips/${clipId}/transcribe`, { method: "POST" });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to transcribe clip audio." }));
    throw new Error(err.detail || "Failed to transcribe clip audio.");
  }
  return res.json();
}

export async function applyClipCaptions(
  clipId: string,
  payload: {
    enabled: boolean;
    preset: string;
    placement: string;
    caption_scale?: number;
    resolution?: "480p" | "720p" | "1080p";
    aspect_ratio?: "9:16" | "1:1" | "16:9";
    trim_dead_air?: boolean;
    dynamic_zoom?: boolean;
    hook_title: boolean;
    hook?: { enabled: boolean; text: string; x: number; y: number };
    export_srt: boolean;
    segments: { id: string; start: number; end: number; text: string; words: { word: string; start: number; end: number; highlight?: boolean }[] }[];
  }
): Promise<{ burned: boolean; video_url?: string | null }> {
  const res = await fetch(`${API_BASE}/api/clips/${clipId}/captions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to apply captions" }));
    throw new Error(err.detail || "Failed to apply captions");
  }
  return res.json();
}

export async function deleteClip(clipId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/clips/${clipId}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete clip");
}

export async function uploadCookiesFile(file: File): Promise<{ saved: boolean; line_count: number }> {
  const form = new FormData();
  form.append("file", file, "cookies.txt");
  const res = await fetch(`${API_BASE}/api/settings/cookies`, { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to upload cookies.txt" }));
    throw new Error(err.detail || "Failed to upload cookies.txt");
  }
  return res.json();
}

export async function clearAllClips(): Promise<void> {
  const res = await fetch(`${API_BASE}/api/clips`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to clear clips");
}

export async function downloadBatchZip(clipIds: string[]) {
  const res = await fetch(`${API_BASE}/api/exports/batch-zip`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clip_ids: clipIds }),
  });
  if (!res.ok) throw new Error("Batch ZIP export failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "clipforge_exports.zip";
  a.click();
  URL.revokeObjectURL(url);
}
