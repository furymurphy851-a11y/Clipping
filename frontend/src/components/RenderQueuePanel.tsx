"use client";

import { RotateCcw, XCircle } from "lucide-react";
import type { RenderJob } from "@/types/clip";

interface Props {
  jobs: RenderJob[];
  onCancel: (jobId: string) => void;
  onRetry: (jobId: string) => void;
}

const STATUS_STYLE: Record<string, string> = {
  queued: "text-zinc-300 bg-zinc-800",
  running: "text-indigo-300 bg-indigo-500/20",
  completed: "text-emerald-300 bg-emerald-500/20",
  failed: "text-red-300 bg-red-500/20",
  cancelled: "text-amber-300 bg-amber-500/20",
};

export function RenderQueuePanel({ jobs, onCancel, onRetry }: Props) {
  if (jobs.length === 0) return null;

  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-2">
      <h2 className="text-sm font-semibold text-zinc-200">Render Queue</h2>
      <div className="space-y-2">
        {jobs.map((job) => (
          <div
            key={job.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <span className={`rounded px-1.5 py-0.5 font-medium ${STATUS_STYLE[job.status] || ""}`}>
                  {job.status}
                </span>
                <span className="truncate font-mono text-zinc-400">{job.clip_id.slice(0, 8)}</span>
                <span className="text-zinc-500">attempt {job.attempts}/{job.max_attempts}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full transition-all ${
                    job.status === "failed" ? "bg-red-500" : "bg-indigo-500"
                  }`}
                  style={{ width: `${job.progress}%` }}
                />
              </div>
              {job.error_message && <p className="text-[11px] text-red-400">{job.error_message}</p>}
            </div>
            <div className="flex items-center gap-1.5">
              {(job.status === "queued" || job.status === "running") && (
                <button
                  type="button"
                  onClick={() => onCancel(job.id)}
                  className="inline-flex items-center gap-1 rounded border border-zinc-700 px-2 py-1 text-zinc-300 hover:bg-zinc-800"
                >
                  <XCircle className="h-3.5 w-3.5" /> Cancel
                </button>
              )}
              {(job.status === "failed" || job.status === "cancelled") && (
                <button
                  type="button"
                  onClick={() => onRetry(job.id)}
                  className="inline-flex items-center gap-1 rounded border border-zinc-700 px-2 py-1 text-zinc-300 hover:bg-zinc-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Retry
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
