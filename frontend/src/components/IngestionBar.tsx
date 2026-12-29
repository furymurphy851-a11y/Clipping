"use client";

import { useState } from "react";
import { Link2, Upload, Loader2 } from "lucide-react";
import { ingestYouTube, uploadVideoChunked } from "@/lib/api";

interface Props {
  projectId: string;
  onIngested: () => void;
}

export function IngestionBar({ projectId, onIngested }: Props) {
  const [url, setUrl] = useState("");
  const [acceptTos, setAcceptTos] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleYouTubeSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!url.trim()) return;
    setLoading(true);
    try {
      await ingestYouTube(projectId, url.trim(), acceptTos);
      setUrl("");
      onIngested();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to ingest YouTube URL");
    } finally {
      setLoading(false);
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadPct(0);
    setLoading(true);
    try {
      await uploadVideoChunked(projectId, file, setUploadPct);
      onIngested();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setLoading(false);
      setUploadPct(null);
      e.target.value = "";
    }
  }

  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
      <div className="grid gap-4 md:grid-cols-2">
        {/* Source 1: YouTube Link */}
        <form onSubmit={handleYouTubeSubmit} className="space-y-2">
          <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">
            <Link2 className="h-3.5 w-3.5 text-indigo-400" />
            YouTube Link
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
              disabled={loading}
            />
            <button
              type="submit"
              disabled={loading || !url.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {loading && uploadPct === null ? <Loader2 className="h-4 w-4 animate-spin" /> : "Extract"}
            </button>
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-400">
            <input
              type="checkbox"
              checked={acceptTos}
              onChange={(e) => setAcceptTos(e.target.checked)}
              className="rounded border-zinc-600 bg-zinc-900"
            />
            I confirm I have rights to download and clip this video (ToS notice).
          </label>
        </form>

        {/* Source 2: Direct Chunked Upload */}
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">
            <Upload className="h-3.5 w-3.5 text-emerald-400" />
            Direct File Upload (.mp4, .mov, .mkv, .webm)
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-700 bg-zinc-950 px-4 py-2 text-sm text-zinc-300 hover:border-emerald-500">
            <Upload className="h-4 w-4" />
            <span>{uploadPct !== null ? `Uploading... ${uploadPct}%` : "Choose local video file"}</span>
            <input
              type="file"
              accept=".mp4,.mov,.mkv,.webm"
              className="hidden"
              onChange={handleFileChange}
              disabled={loading}
            />
          </label>
          {uploadPct !== null && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${uploadPct}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      )}
    </section>
  );
}
