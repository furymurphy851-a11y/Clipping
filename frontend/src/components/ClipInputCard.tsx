"use client";

import { useState } from "react";
import { ArrowRight, Link2, Loader2, Upload, X, Cookie } from "lucide-react";
import type { AspectRatio, FocusMode } from "@/types/clip";
import { uploadCookiesFile } from "@/lib/api";
import { RatioFocusToggles } from "./RatioFocusToggles";

interface ClipInputCardProps {
  aspectRatio: AspectRatio;
  onAspectRatioChange: (ratio: AspectRatio) => void;
  focusMode: FocusMode;
  onFocusModeChange: (mode: FocusMode) => void;
  onInspectYouTube: (url: string) => Promise<void>;
  onSelectLocalFile: (file: File) => void;
  loading: boolean;
  onCancel?: () => void;
  uploadPct: number | null;
  error: string | null;
  notice?: string | null;
}

export function ClipInputCard({
  aspectRatio,
  onAspectRatioChange,
  focusMode,
  onFocusModeChange,
  onInspectYouTube,
  onSelectLocalFile,
  loading,
  onCancel,
  uploadPct,
  error,
  notice,
}: ClipInputCardProps) {
  const [url, setUrl] = useState("");
  const [cookieStatus, setCookieStatus] = useState<string | null>(null);

  async function handleCookiesUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadCookiesFile(file);
      setCookieStatus(`cookies.txt saved (${res.line_count} lines). Paste the link again to retry.`);
    } catch (err) {
      setCookieStatus(err instanceof Error ? err.message : "Failed to upload cookies.txt");
    } finally {
      e.target.value = "";
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim() || loading) return;
    await onInspectYouTube(url.trim());
    setUrl("");
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    onSelectLocalFile(file);
    e.target.value = "";
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto w-full max-w-3xl rounded-2xl border border-[#1F2430] bg-[#111318] p-4 shadow-2xl shadow-black/40 transition focus-within:border-[#38BDF8]/60"
    >
      {/* YouTube URL Input Row */}
      <div className="flex items-center gap-3 px-2 py-2">
        <Link2 className="h-5 w-5 shrink-0 text-[#94A3B8]" />
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Paste a YouTube link to preview and configure clips..."
          disabled={loading}
          className="w-full bg-transparent text-sm text-[#F8FAFC] placeholder-[#94A3B8]/70 outline-none disabled:opacity-60"
        />
      </div>

      {/* Clean Single Inline Toolbar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#1F2430] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#1F2430] bg-[#090A0D] px-3.5 py-1.5 text-xs font-medium text-[#F8FAFC] transition hover:border-[#38BDF8]/60 hover:text-[#7DD3FC]">
            <Upload className="h-3.5 w-3.5" />
            <span>{uploadPct !== null ? `Uploading ${uploadPct}%` : "Upload Video"}</span>
            <input
              type="file"
              accept=".mp4,.mov,.mkv,.webm"
              className="hidden"
              onChange={handleFileChange}
              disabled={loading}
            />
          </label>

          <RatioFocusToggles
            aspectRatio={aspectRatio}
            onAspectRatioChange={onAspectRatioChange}
            focusMode={focusMode}
            onFocusModeChange={onFocusModeChange}
          />
        </div>

        {loading ? (
          <div className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-3 py-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {uploadPct !== null ? `Uploading ${uploadPct}%` : "Extracting..."}
            </span>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1 rounded-full bg-[#090A0D] px-2.5 py-0.5 text-[11px] font-medium text-[#F8FAFC] transition hover:bg-red-500/20 hover:text-red-300"
              >
                <X className="h-3 w-3" /> Cancel
              </button>
            )}
          </div>
        ) : (
          <button
            type="submit"
            disabled={!url.trim()}
            className="inline-flex items-center gap-2 rounded-full bg-[#38BDF8] px-5 py-2 text-xs font-semibold text-[#090A0D] shadow-lg shadow-[#38BDF8]/20 transition hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Configure &amp; Preview
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {uploadPct !== null && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#1F2430]">
          <div
            className="h-full rounded-full bg-[#38BDF8] transition-all duration-200"
            style={{ width: `${uploadPct}%` }}
          />
        </div>
      )}

      {notice && !error && (
        <p className="mt-3 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-2 text-xs text-[#7DD3FC]">
          {notice}
        </p>
      )}

      {error && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          <span>{error}</span>
          {(error.toLowerCase().includes("cookie") || error.toLowerCase().includes("bot check")) && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#38BDF8]/50 bg-[#090A0D] px-3 py-1 text-[11px] font-medium text-[#38BDF8] transition hover:bg-[#38BDF8]/10">
              <Cookie className="h-3 w-3" />
              Upload cookies.txt
              <input
                type="file"
                accept=".txt"
                className="hidden"
                onChange={handleCookiesUpload}
              />
            </label>
          )}
        </div>
      )}

      {cookieStatus && (
        <p className="mt-2 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-1.5 text-xs text-[#7DD3FC]">
          {cookieStatus}
        </p>
      )}
    </form>
  );
}
