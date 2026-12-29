"use client";

import { Minus, Plus, Sparkles, Check, Mic, Loader2 } from "lucide-react";

export interface EditableWord {
  word: string;
  start: number;
  end: number;
  highlight?: boolean;
}

export interface EditableSegment {
  id: string;
  start: number;
  end: number;
  text: string;
  words: EditableWord[];
}

interface CaptionEditorPanelProps {
  segments: EditableSegment[];
  onChange: (segments: EditableSegment[]) => void;
  onApplyAndRender?: () => void;
  onTranscribe?: () => void;
  transcribing?: boolean;
  saving?: boolean;
}

export function CaptionEditorPanel({
  segments,
  onChange,
  onApplyAndRender,
  onTranscribe,
  transcribing = false,
  saving = false,
}: CaptionEditorPanelProps) {
  function nudgeSegment(idx: number, delta: number) {
    const next = segments.map((seg, i) =>
      i === idx
        ? {
            ...seg,
            start: Math.max(0, Number((seg.start + delta).toFixed(2))),
            end: Math.max(0.2, Number((seg.end + delta).toFixed(2))),
          }
        : seg
    );
    onChange(next);
  }

  function updateWordText(segIdx: number, wordIdx: number, value: string) {
    const next = segments.map((seg, i) => {
      if (i !== segIdx) return seg;
      const words = seg.words.map((w, wi) => (wi === wordIdx ? { ...w, word: value } : w));
      return { ...seg, words, text: words.map((w) => w.word).join(" ") };
    });
    onChange(next);
  }

  function toggleHighlight(segIdx: number, wordIdx: number) {
    const next = segments.map((seg, i) => {
      if (i !== segIdx) return seg;
      const words = seg.words.map((w, wi) =>
        wi === wordIdx ? { ...w, highlight: !w.highlight } : w
      );
      return { ...seg, words };
    });
    onChange(next);
  }

  return (
    <div className="space-y-3 rounded-xl border border-[#1F2430] bg-[#090A0D] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#F8FAFC]">Caption Transcript Editor</p>
          <p className="text-[11px] text-[#94A3B8]">
            Edit words to fix typos · click sparkle to highlight emphasis
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const lastEnd = segments.length > 0 ? segments[segments.length - 1].end : 0;
              const start = Number(lastEnd.toFixed(2));
              const end = Number((start + 2.0).toFixed(2));
              onChange([
                ...segments,
                {
                  id: `seg-${Date.now()}`,
                  start,
                  end,
                  text: "New caption",
                  words: [
                    { word: "New", start, end: Number((start + 1.0).toFixed(2)) },
                    { word: "caption", start: Number((start + 1.0).toFixed(2)), end },
                  ],
                },
              ]);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[#1F2430] bg-[#111318] px-2.5 py-1 text-[11px] font-medium text-[#38BDF8] transition hover:border-[#38BDF8]/50"
          >
            <Plus className="h-3 w-3" /> Add Range
          </button>
          {onApplyAndRender && (
            <button
              type="button"
              onClick={onApplyAndRender}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#38BDF8] px-3.5 py-1.5 text-xs font-semibold text-[#090A0D] transition hover:bg-[#7DD3FC] disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Apply & Render Captions"}
            </button>
          )}
        </div>
      </div>

      {segments.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-5 text-center">
          <p className="text-xs text-[#94A3B8]">
            No transcript segments yet. Transcribe the speaker audio to edit captions.
          </p>
          {onTranscribe && (
            <button
              type="button"
              onClick={onTranscribe}
              disabled={transcribing}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#38BDF8] px-4 py-1.5 text-xs font-semibold text-[#090A0D] transition hover:bg-[#7DD3FC] disabled:opacity-50"
            >
              {transcribing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Transcribing...
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" />
                  Transcribe Speaker
                </>
              )}
            </button>
          )}
        </div>
      ) : (
        <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
          {segments.map((seg, segIdx) => (
            <div
              key={seg.id}
              className="rounded-lg border border-[#1F2430] bg-[#111318] p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between text-[10px] text-[#94A3B8]">
                <span className="font-mono">
                  {seg.start.toFixed(1)}s → {seg.end.toFixed(1)}s
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => nudgeSegment(segIdx, -0.1)}
                    className="rounded bg-[#090A0D] px-1.5 py-0.5 hover:text-[#F8FAFC]"
                    title="Nudge -0.1s"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeSegment(segIdx, 0.1)}
                    className="rounded bg-[#090A0D] px-1.5 py-0.5 hover:text-[#F8FAFC]"
                    title="Nudge +0.1s"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange(segments.filter((_, i) => i !== segIdx))}
                    className="rounded bg-[#090A0D] px-1.5 py-0.5 text-red-400/80 hover:text-red-300"
                    title="Delete range"
                  >
                    ×
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {seg.words.map((w, wordIdx) => (
                  <div
                    key={`${seg.id}-${wordIdx}`}
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 ${
                      w.highlight
                        ? "border-[#38BDF8] bg-[#38BDF8]/15"
                        : "border-[#1F2430] bg-[#090A0D]"
                    }`}
                  >
                    <input
                      type="text"
                      value={w.word}
                      onChange={(e) => updateWordText(segIdx, wordIdx, e.target.value)}
                      style={{ width: `${Math.max(3, w.word.length + 1)}ch` }}
                      className="bg-transparent text-xs text-[#F8FAFC] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => toggleHighlight(segIdx, wordIdx)}
                      title="Toggle emphasis highlight"
                      className={w.highlight ? "text-[#38BDF8]" : "text-[#94A3B8]/50 hover:text-[#38BDF8]"}
                    >
                      <Sparkles className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
