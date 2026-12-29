"use client";

import { useMemo, useState } from "react";
import { Download, Frame, Play, Trash2, Archive } from "lucide-react";
import type { Clip } from "@/types/clip";
import { API_BASE, downloadBatchZip } from "@/lib/api";

export type DisplayClip = Clip & { thumbGradient?: string; tag?: string };
type SortMode = "score" | "chronological" | "duration";

function fmtRange(startSec: number, endSec: number): string {
  const fmt = (v: number) => {
    const s = Math.max(0, Math.floor(v));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  };
  return `${fmt(startSec)} - ${fmt(endSec)}`;
}

interface ClipGridProps {
  clips: DisplayClip[];
  title?: string;
  onEditFrame: (clip: DisplayClip) => void;
  onDeleteClip?: (clipId: string) => void;
  onClearAll?: () => void;
}

export function ClipGrid({
  clips,
  title = "All Moments",
  onEditFrame,
  onDeleteClip,
  onClearAll,
}: ClipGridProps) {
  const [sortBy, setSortBy] = useState<SortMode>("score");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<
    { type: "single"; clip: DisplayClip } | { type: "all" } | { type: "bulk" } | null
  >(null);

  const sortedClips = useMemo(() => {
    const copy = [...clips];
    if (sortBy === "score") copy.sort((a, b) => b.hook_score - a.hook_score);
    if (sortBy === "chronological") copy.sort((a, b) => a.start_sec - b.start_sec);
    if (sortBy === "duration") copy.sort((a, b) => (b.end_sec - b.start_sec) - (a.end_sec - a.start_sec));
    return copy;
  }, [clips, sortBy]);

  const allSelected = clips.length > 0 && selectedIds.size === clips.length;

  function toggleOne(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(clips.map((c) => c.id)));
  }

  return (
    <section className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            {title} <span className="ml-1 text-xs font-normal text-[#94A3B8]">({clips.length})</span>
          </h2>
          {clips.length > 0 && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#94A3B8]">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                className="accent-[#38BDF8]"
              />
              Select all
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {clips.length > 0 && (
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="rounded-full border border-[#1F2430] bg-[#111318] px-3 py-1 text-xs text-[#F8FAFC] outline-none focus:border-[#38BDF8]"
            >
              <option value="score">Sort by: Viral score</option>
              <option value="chronological">Sort by: Chronological</option>
              <option value="duration">Sort by: Duration</option>
            </select>
          )}

          {selectedIds.size > 0 && (
            <>
              <button
                type="button"
                onClick={() => downloadBatchZip(Array.from(selectedIds))}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#38BDF8]/15 px-3 py-1 text-xs font-medium text-[#38BDF8] transition hover:bg-[#38BDF8] hover:text-[#090A0D]"
              >
                <Archive className="h-3.5 w-3.5" />
                Export ZIP ({selectedIds.size})
              </button>
              {onDeleteClip && (
                <button
                  type="button"
                  onClick={() => setConfirmState({ type: "bulk" })}
                  className="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/10 px-3 py-1 text-xs font-medium text-red-300 transition hover:bg-red-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete ({selectedIds.size})
                </button>
              )}
            </>
          )}

          {clips.length > 0 && onClearAll && selectedIds.size === 0 && (
            <button
              type="button"
              onClick={() => setConfirmState({ type: "all" })}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#1F2430] bg-[#111318] px-3 py-1 text-xs font-medium text-[#94A3B8] transition hover:border-red-500/50 hover:text-red-300"
            >
              <Trash2 className="h-3 w-3" />
              Clear All
            </button>
          )}
        </div>
      </div>

      {sortedClips.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#1F2430] bg-[#111318]/50 p-10 text-center text-sm text-[#94A3B8]">
          No clips yet. Paste a YouTube link or upload a video above to get started.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
          {sortedClips.map((clip, idx) => {
            const isSelected = selectedIds.has(clip.id);
            const isPlaying = playingId === clip.id;
            const videoSrc = clip.video_url ? `${API_BASE}${clip.video_url}` : null;
            const thumbSrc = clip.thumbnail_url ? `${API_BASE}${clip.thumbnail_url}` : null;

            return (
              <div
                key={clip.id}
                className={`group flex flex-col overflow-hidden rounded-2xl border bg-[#111318] transition ${
                  isSelected
                    ? "border-[#38BDF8] ring-1 ring-[#38BDF8]/40"
                    : "border-[#1F2430] hover:border-[#38BDF8]/60"
                }`}
              >
                {/* Top Row: Checkbox + #N Title */}
                <div className="flex items-center gap-2 px-2.5 py-2">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleOne(clip.id)}
                    className="shrink-0 accent-[#38BDF8]"
                  />
                  <h3 className="truncate text-[11px] font-semibold text-[#F8FAFC]">
                    #{idx + 1} {clip.title}
                  </h3>
                </div>

                {/* Real Video / Thumbnail Frame */}
                <div className="relative aspect-video w-full overflow-hidden bg-[#090A0D]">
                  {isPlaying && videoSrc ? (
                    <video
                      src={videoSrc}
                      controls
                      autoPlay
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <>
                      {thumbSrc ? (
                        <img
                          src={thumbSrc}
                          alt={clip.title}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-sky-950/60 via-[#111318] to-[#090A0D] text-[10px] text-[#94A3B8]">
                          No preview
                        </div>
                      )}

                      {/* Timestamp Range Pill */}
                      <span className="absolute right-2 top-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-[#F8FAFC] backdrop-blur-sm">
                        {fmtRange(clip.start_sec, clip.end_sec)}
                      </span>

                      {/* Center Play Button */}
                      <button
                        type="button"
                        onClick={() => (videoSrc ? setPlayingId(clip.id) : onEditFrame(clip))}
                        className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-[#F8FAFC] ring-1 ring-white/25 backdrop-blur-sm transition hover:scale-110 hover:bg-[#38BDF8] hover:text-[#090A0D]"
                        title={videoSrc ? "Play clip" : "Open frame editor"}
                      >
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      </button>
                    </>
                  )}
                </div>

                {/* Score & Compact Action Bar */}
                <div className="flex items-center justify-between px-2.5 pt-2.5">
                  <div className="flex items-baseline gap-0.5">
                    <span className="text-base font-bold text-[#38BDF8]">{clip.hook_score}</span>
                    <span className="text-[10px] text-[#94A3B8]">/100</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditFrame(clip)}
                      className="rounded-lg border border-[#1F2430] bg-[#090A0D] p-1 text-[#94A3B8] transition hover:border-[#38BDF8]/60 hover:text-[#38BDF8]"
                      title="Edit Frame"
                    >
                      <Frame className="h-3.5 w-3.5" />
                    </button>
                    {videoSrc && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(videoSrc);
                          const blob = await res.blob();
                          const blobUrl = URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = blobUrl;
                          a.download = `${clip.title.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 60) || clip.id}.mp4`;
                          a.click();
                          URL.revokeObjectURL(blobUrl);
                        }}
                        className="rounded-lg border border-[#1F2430] bg-[#090A0D] p-1 text-[#94A3B8] transition hover:border-[#38BDF8]/60 hover:text-[#38BDF8]"
                        title="Download MP4"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {onDeleteClip && (
                      <button
                        type="button"
                        onClick={() => setConfirmState({ type: "single", clip })}
                        className="rounded-lg border border-[#1F2430] bg-[#090A0D] p-1 text-[#94A3B8] transition hover:border-red-500/50 hover:text-red-300"
                        title="Delete clip"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 2-Line Summary / Rationale */}
                <p className="line-clamp-2 px-2.5 pb-3 pt-1.5 text-[11px] leading-snug text-[#94A3B8]">
                  {clip.rationale || clip.opening_hook}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Centered Custom Confirmation Modal */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setConfirmState(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[#1F2430] bg-[#111318] p-5 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              {confirmState.type === "all"
                ? "Clear all clips?"
                : confirmState.type === "bulk"
                ? `Delete ${selectedIds.size} selected clips?`
                : "Delete this clip?"}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
              {confirmState.type === "all"
                ? `This will permanently delete all ${clips.length} clips and their exported files.`
                : confirmState.type === "bulk"
                ? "The selected clips and their exported files will be permanently removed."
                : `Delete "${confirmState.clip.title}"? This cannot be undone.`}
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="rounded-full border border-[#1F2430] bg-[#090A0D] px-4 py-1.5 text-xs font-medium text-[#94A3B8] transition hover:text-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmState.type === "all") {
                    onClearAll?.();
                    setSelectedIds(new Set());
                  } else if (confirmState.type === "bulk") {
                    selectedIds.forEach((id) => onDeleteClip?.(id));
                    setSelectedIds(new Set());
                  } else {
                    onDeleteClip?.(confirmState.clip.id);
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      next.delete(confirmState.clip.id);
                      return next;
                    });
                  }
                  setConfirmState(null);
                }}
                className="rounded-full bg-[#38BDF8] px-4 py-1.5 text-xs font-semibold text-[#090A0D] transition hover:bg-[#7DD3FC]"
              >
                {confirmState.type === "all" ? "Clear All" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
