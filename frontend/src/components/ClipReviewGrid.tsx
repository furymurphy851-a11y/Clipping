"use client";

import { Download, Scissors, RefreshCw } from "lucide-react";
import type { Clip } from "@/types/clip";
import { API_BASE } from "@/lib/api";

interface Props {
  clips: Clip[];
  selectedId: string | null;
  onSelect: (clip: Clip) => void;
  onQuickReframe: (clip: Clip) => void;
  onBatchZip: () => void;
}

export function ClipReviewGrid({ clips, selectedId, onSelect, onQuickReframe, onBatchZip }: Props) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-200">
          Discovered Clips <span className="text-zinc-500">({clips.length})</span>
        </h2>
        {clips.length > 0 && (
          <button
            type="button"
            onClick={onBatchZip}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" /> Download Batch ZIP
          </button>
        )}
      </div>

      {clips.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
          Ingest a YouTube link or upload a video above to discover viral clips.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {clips.map((clip) => {
            const duration = Math.max(0, clip.end_sec - clip.start_sec).toFixed(1);
            const active = clip.id === selectedId;
            return (
              <div
                key={clip.id}
                onClick={() => onSelect(clip)}
                className={`cursor-pointer rounded-xl border p-3 transition ${
                  active
                    ? "border-indigo-500 bg-indigo-500/10"
                    : "border-zinc-800 bg-zinc-900/60 hover:border-zinc-700"
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                    Score {clip.hook_score}
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5">{clip.aspect_ratio}</span>
                    <span>{duration}s</span>
                  </div>
                </div>
                <h3 className="line-clamp-1 text-sm font-medium text-zinc-100">{clip.title}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-zinc-400">{clip.rationale}</p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickReframe(clip);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-700 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
                  >
                    <RefreshCw className="h-3 w-3" /> Re-frame
                  </button>
                  <div className="flex items-center gap-2 text-[11px]">
                    <a
                      href={`${API_BASE}/api/clips/${clip.id}/srt`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-zinc-400 hover:text-zinc-200"
                    >
                      .srt
                    </a>
                    {clip.export_path && (
                      <a
                        href={`${API_BASE}/api/exports/${clip.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300"
                      >
                        <Scissors className="h-3 w-3" /> MP4
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
