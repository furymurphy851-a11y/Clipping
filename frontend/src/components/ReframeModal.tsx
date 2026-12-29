"use client";

import { useState } from "react";
import { X, Shield, Download, FileText, Check } from "lucide-react";
import type { AspectRatio, Clip, FocusMode } from "@/types/clip";
import { API_BASE, applyClipCaptions, transcribeClip } from "@/lib/api";
import { CaptionStylePicker, type CaptionSettings } from "./CaptionStylePicker";
import { CaptionEditorPanel, type EditableSegment } from "./CaptionEditorPanel";
import { DeadAirControls, type DeadAirSettings } from "./DeadAirControls";
import { EmphasisZoomToggle, type EmphasisZoomSettings } from "./EmphasisZoomToggle";
import { AdvancedPolishDrawer, type AdvancedPolishSettings } from "./AdvancedPolishDrawer";

interface ReframeModalProps {
  clip: Clip;
  onClose: () => void;
  onSaveAndRender: (clipId: string, patch: Partial<Clip>) => Promise<void>;
}

export function ReframeModal({ clip, onClose, onSaveAndRender }: ReframeModalProps) {
  const [ratio, setRatio] = useState<AspectRatio>(clip.aspect_ratio);
  const [focusMode, setFocusMode] = useState<FocusMode>(clip.focus_mode);
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [showCropOverlay, setShowCropOverlay] = useState(true);
  const [cropX, setCropX] = useState(clip.crop_keyframes?.[0]?.x ?? 0.5);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resolution, setResolution] = useState<"480p" | "720p" | "1080p">("1080p");
  const [currentTime, setCurrentTime] = useState(0);
  const [previewCaptions, setPreviewCaptions] = useState(true);
  const [showWordEditor, setShowWordEditor] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [captionStatus, setCaptionStatus] = useState<string | null>(null);
  const [videoUrlOverride, setVideoUrlOverride] = useState<string | null>(null);
  const [segments, setSegments] = useState<EditableSegment[]>([]);

  // All optional post-processing modules start OFF by default
  const [captionCfg, setCaptionCfg] = useState<CaptionSettings>({
    enabled: false,
    preset: "brown_bold",
    placement: "bottom",
    scale: 1.0,
    hookTitle: false,
    exportSrt: false,
  });
  const [deadAirCfg, setDeadAirCfg] = useState<DeadAirSettings>({
    enabled: false,
    thresholdDb: -35,
    minPauseSec: 0.4,
    paddingSec: 0.1,
  });
  const [zoomCfg, setZoomCfg] = useState<EmphasisZoomSettings>({
    enabled: false,
    strength: 1.14,
    triggerMode: "auto",
  });
  const [polishCfg, setPolishCfg] = useState<AdvancedPolishSettings>({
    fillerWordCut: false,
    audioLoudnorm: false,
    noiseReduction: false,
    autoThumbnail: false,
  });

  const cropWidthPct = ratio === "9:16" ? 31.6 : ratio === "1:1" ? 56.25 : 100;

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = Math.max(0.18, Math.min(0.82, (e.clientX - rect.left) / rect.width));
    setCropX(Number(normX.toFixed(3)));
    if (focusMode !== "manual_override") setFocusMode("manual_override");
  }

  async function handleExport() {
    setSaving(true);
    setCaptionStatus(null);
    try {
      let targetUrl = videoUrlOverride || clip.video_url;
      const rendered = await applyClipCaptions(clip.id, {
        enabled: captionCfg.enabled,
        preset: captionCfg.preset,
        placement: captionCfg.placement,
        caption_scale: captionCfg.scale,
        resolution,
        aspect_ratio: ratio,
        trim_dead_air: deadAirCfg.enabled,
        dynamic_zoom: zoomCfg.enabled,
        hook_title: false,
        export_srt: captionCfg.exportSrt,
        segments,
      });
      if (rendered.video_url) {
        targetUrl = rendered.video_url;
        setVideoUrlOverride(rendered.video_url);
      }

      await onSaveAndRender(clip.id, {
        aspect_ratio: ratio,
        focus_mode: focusMode,
        captions_enabled: captionCfg.enabled,
        trim_silence: deadAirCfg.enabled,
        punch_zoom: zoomCfg.enabled,
        loudnorm_enabled: polishCfg.audioLoudnorm,
        crop_keyframes: [{ time_sec: 0, x: cropX, y: 0.5, zoom: zoomCfg.enabled ? zoomCfg.strength : 1.0 }],
      });

      // Immediately download the exact newly rendered MP4
      if (targetUrl) {
        const res = await fetch(`${API_BASE}${targetUrl}`);
        if (res.ok) {
          const blob = await res.blob();
          const blobUrl = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = blobUrl;
          a.download = `${clip.title.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 60) || clip.id}_${ratio.replace(":", "x")}_${resolution}.mp4`;
          a.click();
          URL.revokeObjectURL(blobUrl);
        }
      }
      onClose();
    } catch (err) {
      setCaptionStatus(err instanceof Error ? err.message : "Export failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#1F2430] bg-[#111318] shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#1F2430] bg-[#111318] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">{clip.title}</h2>
            <p className="text-xs text-[#94A3B8]">Drag the light-blue crop box · all polish options are optional</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#94A3B8] transition hover:bg-[#1F2430] hover:text-[#F8FAFC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-5 p-5 lg:grid-cols-5">
          {/* Left: Crop Canvas & Timeline Preview */}
          <div className="space-y-4 lg:col-span-3">
            <div
              onPointerMove={handlePointerMove}
              onPointerUp={() => setDragging(false)}
              onPointerLeave={() => setDragging(false)}
              className="relative aspect-video w-full select-none overflow-hidden rounded-xl border border-[#1F2430] bg-gradient-to-br from-slate-900 via-[#111318] to-[#090A0D]"
            >
              {clip.video_url || videoUrlOverride ? (
                <video
                  src={`${API_BASE}${videoUrlOverride || clip.video_url}`}
                  controls
                  playsInline
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-[#94A3B8]/50">
                  Source 16:9 Canvas · {ratio} · {focusMode.replace("_", " ")}
                </div>
              )}

              {showCropOverlay && (
                <div
                  onPointerDown={() => setDragging(true)}
                  style={{
                    width: `${cropWidthPct}%`,
                    left: `calc(${cropX * 100}% - ${cropWidthPct / 2}%)`,
                  }}
                  className="pointer-events-auto absolute inset-y-0 cursor-ew-resize border-2 border-[#38BDF8] bg-[#38BDF8]/10 transition-[width]"
                >
                {showSafeZone && (
                  <>
                    <div className="absolute inset-x-0 top-0 h-[12%] border-b border-dashed border-[#38BDF8]/50 bg-[#38BDF8]/5" />
                    <div className="absolute inset-x-0 bottom-0 h-[20%] border-t border-dashed border-[#38BDF8]/50 bg-[#38BDF8]/5" />
                    {ratio === "9:16" && (
                      <div className="absolute bottom-[20%] right-0 top-[12%] w-[16%] border-l border-dashed border-[#38BDF8]/50" />
                    )}
                  </>
                )}

                {captionCfg.enabled && previewCaptions && (() => {
                  const activeText = segments.find(
                    (s) => currentTime >= s.start && currentTime <= s.end
                  )?.text;
                  if (!activeText) return null;
                  return (
                    <div
                      className={`pointer-events-none absolute inset-x-2 text-center ${
                        captionCfg.placement === "top"
                          ? "top-[16%]"
                          : captionCfg.placement === "center"
                          ? "top-1/2 -translate-y-1/2"
                          : "bottom-[24%]"
                      }`}
                    >
                      <span
                        style={{ fontSize: `${Math.round(12 * (captionCfg.scale ?? 1.0))}px` }}
                        className="inline-block rounded-md bg-black/75 px-2.5 py-1 font-extrabold tracking-wide text-white shadow"
                      >
                        {activeText}
                      </span>
                    </div>
                  );
                })()}
                </div>
              )}
            </div>

            {/* Before / After Timeline Preview Strip */}
            <div className="rounded-xl border border-[#1F2430] bg-[#090A0D] p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                <span>Timeline Preview</span>
                <span>
                  {deadAirCfg.enabled ? "Dead-air cuts marked" : "Full clip"} ·{" "}
                  {zoomCfg.enabled ? `${zoomCfg.strength}x zooms active` : "No zoom cuts"}
                </span>
              </div>
              <div className="relative flex h-5 w-full overflow-hidden rounded-md bg-[#111318]">
                <div className="h-full w-[28%] bg-[#38BDF8]/25" />
                {deadAirCfg.enabled && <div className="h-full w-[6%] bg-red-500/40" title="Removed dead air" />}
                <div className="h-full w-[26%] bg-[#38BDF8]/25">
                  {zoomCfg.enabled && <div className="h-full w-[30%] bg-[#38BDF8]/70" title="Punch-in zoom" />}
                </div>
                {deadAirCfg.enabled && <div className="h-full w-[5%] bg-red-500/40" title="Removed dead air" />}
                <div className="h-full flex-1 bg-[#38BDF8]/25" />
              </div>
            </div>

            {/* Ratio & Safe Zone Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-full border border-[#1F2430] bg-[#090A0D] p-0.5">
                  {(["9:16", "1:1", "16:9"] as AspectRatio[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        if (ratio === r) {
                          setShowCropOverlay((v) => !v);
                        } else {
                          setRatio(r);
                          setShowCropOverlay(true);
                        }
                      }}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        ratio === r
                          ? "bg-[#38BDF8] text-[#090A0D]"
                          : "text-[#94A3B8] hover:text-[#F8FAFC]"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowSafeZone((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    showSafeZone
                      ? "border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#38BDF8]"
                      : "border-[#1F2430] bg-[#090A0D] text-[#94A3B8]"
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" /> Safe Zones
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-full border border-[#1F2430] bg-[#090A0D] p-0.5">
                  {(["480p", "720p", "1080p"] as const).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => setResolution(res)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        resolution === res
                          ? "bg-[#38BDF8] text-[#090A0D]"
                          : "text-[#94A3B8] hover:text-[#F8FAFC]"
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
                <a
                  href={`${API_BASE}/api/clips/${clip.id}/srt`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#1F2430] bg-[#090A0D] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#38BDF8]/50"
                >
                  <FileText className="h-3.5 w-3.5" /> .SRT
                </a>
                <button
                  type="button"
                  onClick={handleExport}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#38BDF8] px-4 py-1.5 text-xs font-semibold text-[#090A0D] hover:bg-[#7DD3FC] disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Saving...
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" /> Export MP4
                    </>
                  )}
                </button>
              </div>
            </div>
            {captionStatus && !captionCfg.enabled && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">
                {captionStatus}
              </p>
            )}
          </div>

          {/* Right: Optional Post-Processing Modules (all OFF by default) */}
          <div className="space-y-3 lg:col-span-2">
            <CaptionStylePicker value={captionCfg} onChange={setCaptionCfg} />
            {captionCfg.enabled && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewCaptions((v) => !v)}
                    className="flex-1 rounded-full border border-[#38BDF8]/50 bg-[#090A0D] px-3 py-1.5 text-[11px] font-medium text-[#38BDF8] transition hover:bg-[#38BDF8]/10"
                  >
                    {previewCaptions ? "Hide Preview" : "Preview Captions"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowWordEditor((v) => !v)}
                    className="flex-1 rounded-full border border-[#1F2430] bg-[#090A0D] px-3 py-1.5 text-[11px] font-medium text-[#F8FAFC] transition hover:border-[#38BDF8]/50"
                  >
                    {showWordEditor ? "Hide Words" : "Edit Words"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setSaving(true);
                      setCaptionStatus(null);
                      try {
                        let activeSegments = segments;
                        if (activeSegments.length === 0) {
                          setCaptionStatus("Transcribing speaker...");
                          const tr = await transcribeClip(clip.id);
                          activeSegments = tr.segments || [];
                          setSegments(activeSegments);
                        }
                        const res = await applyClipCaptions(clip.id, {
                          enabled: captionCfg.enabled,
                          preset: captionCfg.preset,
                          placement: captionCfg.placement,
                          caption_scale: captionCfg.scale,
                          resolution,
                          aspect_ratio: ratio,
                          trim_dead_air: deadAirCfg.enabled,
                          dynamic_zoom: zoomCfg.enabled,
                          hook_title: false,
                          export_srt: captionCfg.exportSrt,
                          segments: activeSegments,
                        });
                        if (res.video_url) setVideoUrlOverride(res.video_url);
                        setCaptionStatus(res.burned ? "Captions applied & burned" : "Captions saved");
                      } catch (err) {
                        setCaptionStatus(err instanceof Error ? err.message : "Failed to apply captions");
                      } finally {
                        setSaving(false);
                      }
                    }}
                    disabled={saving}
                    className="w-full rounded-full bg-[#38BDF8] px-3 py-1.5 text-xs font-semibold text-[#090A0D] transition hover:bg-[#7DD3FC] disabled:opacity-50"
                  >
                    {saving ? "Applying..." : "Apply Captions"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setSaving(true);
                      setCaptionStatus(null);
                      try {
                        const res = await applyClipCaptions(clip.id, {
                          enabled: false,
                          preset: captionCfg.preset,
                          placement: captionCfg.placement,
                          caption_scale: captionCfg.scale,
                          resolution,
                          aspect_ratio: ratio,
                          trim_dead_air: deadAirCfg.enabled,
                          dynamic_zoom: zoomCfg.enabled,
                          hook_title: false,
                          export_srt: false,
                          segments: [],
                        });
                        if (res.video_url) setVideoUrlOverride(res.video_url);
                        setPreviewCaptions(false);
                        setCaptionStatus("Captions removed (clean video restored)");
                      } catch (err) {
                        setCaptionStatus(err instanceof Error ? err.message : "Failed to remove captions");
                      } finally {
                        setSaving(false);
                      }
                    }}
                    disabled={saving}
                    className="w-full rounded-full border border-[#1F2430] bg-[#090A0D] px-3 py-1.5 text-xs font-medium text-[#94A3B8] transition hover:border-red-500/50 hover:text-red-300 disabled:opacity-50"
                  >
                    No Caption
                  </button>
                </div>
                {captionStatus && (
                  <p className="rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2.5 py-1 text-[11px] text-[#7DD3FC]">
                    {captionStatus}
                  </p>
                )}
                {showWordEditor && (
                  <CaptionEditorPanel
                    segments={segments}
                    onChange={setSegments}
                    transcribing={transcribing}
                    onTranscribe={async () => {
                      setTranscribing(true);
                      setCaptionStatus(null);
                      try {
                        const res = await transcribeClip(clip.id);
                        setSegments(res.segments || []);
                        setCaptionStatus(`Transcribed ${res.segments.length} segment(s).`);
                      } catch (err) {
                        setCaptionStatus(err instanceof Error ? err.message : "Transcription failed");
                      } finally {
                        setTranscribing(false);
                      }
                    }}
                  />
                )}
              </div>
            )}
            <DeadAirControls value={deadAirCfg} onChange={setDeadAirCfg} />
            <EmphasisZoomToggle value={zoomCfg} onChange={setZoomCfg} />
            <AdvancedPolishDrawer value={polishCfg} onChange={setPolishCfg} />
          </div>
        </div>
      </div>
    </div>
  );
}
