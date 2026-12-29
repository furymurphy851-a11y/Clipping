"use client";

import { useCallback, useEffect, useState } from "react";
import { LogOut, Menu, RotateCcw, XCircle } from "lucide-react";
import type { AspectRatio, Clip, FocusMode, RenderJob } from "@/types/clip";
import {
  cancelJob,
  clearAllClips,
  deleteClip,
  enqueueRender,
  ingestYouTube,
  inspectYouTubeSource,
  listClips,
  listJobs,
  retryJob,
  updateClip,
  uploadVideoChunked,
  type SourceMetadata,
} from "@/lib/api";
import { fetchMe, logoutAccount, type AuthUser } from "@/lib/auth";
import { AuthScreen } from "@/components/AuthScreen";
import { Sidebar, type NavTab } from "@/components/Sidebar";
import { ClipInputCard } from "@/components/ClipInputCard";
import { PresetCards } from "@/components/PresetCards";
import { ClipGrid, type DisplayClip } from "@/components/ClipGrid";
import { ReframeModal } from "@/components/ReframeModal";
import { ClipSetupModal, type ClipSetupDraft } from "@/components/ClipSetupModal";

const DEFAULT_PROJECT_ID = "default-local-project";

const VIEW_TITLES: Record<NavTab, string> = {
  home: "Home",
  library: "Library",
  queue: "Queue",
};

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  useEffect(() => {
    fetchMe()
      .then((u) => setUser(u))
      .finally(() => setAuthChecked(true));
  }, []);

  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("9:16");
  const [focusMode, setFocusMode] = useState<FocusMode>("auto_speaker");

  const [clips, setClips] = useState<DisplayClip[]>([]);
  const [jobs, setJobs] = useState<RenderJob[]>([]);
  const [backendOnline, setBackendOnline] = useState(false);

  const [loading, setLoading] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingClip, setEditingClip] = useState<DisplayClip | null>(null);
  const [setupSource, setSetupSource] = useState<SourceMetadata | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [c, j] = await Promise.all([listClips(), listJobs()]);
      setBackendOnline(true);
      setClips(c);
      setJobs(j);
    } catch {
      setBackendOnline(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 4000);
    return () => clearInterval(timer);
  }, [refresh]);

  const activeJobsCount = jobs.filter((j) => j.status === "running" || j.status === "queued").length;

  async function handleInspectYouTube(url: string) {
    setError(null);
    setLoading(true);
    try {
      const meta = await inspectYouTubeSource(url);
      setSetupSource(meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not inspect YouTube link.");
    } finally {
      setLoading(false);
    }
  }

  function handleSelectLocalFile(file: File) {
    setError(null);
    const previewUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.src = previewUrl;
    video.onloadedmetadata = () => {
      setSetupSource({
        title: file.name,
        duration_sec: video.duration || 60,
        local_file: file,
        local_preview_url: previewUrl,
      });
    };
    video.onerror = () => {
      setSetupSource({
        title: file.name,
        duration_sec: 60,
        local_file: file,
        local_preview_url: previewUrl,
      });
    };
  }

  async function handleConfirmExtract(draft: ClipSetupDraft) {
    if (!setupSource) return;
    setError(null);
    setLoading(true);
    try {
      if (setupSource.local_file) {
        setUploadPct(0);
        await uploadVideoChunked(DEFAULT_PROJECT_ID, setupSource.local_file, setUploadPct, {
          target_duration: draft.targetDuration,
          num_clips: draft.numClips,
        });
      } else if (setupSource.url) {
        await ingestYouTube(DEFAULT_PROJECT_ID, setupSource.url, true, {
          source_start: String(draft.rangeStartSec),
          source_end: String(draft.rangeEndSec),
          target_duration: draft.targetDuration,
          num_clips: draft.numClips,
        });
      }
      setSetupSource(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction failed.");
      setSetupSource(null);
    } finally {
      setLoading(false);
      setUploadPct(null);
    }
  }

  function handleCancelExtraction() {
    setLoading(false);
    setUploadPct(null);
    setSetupSource(null);
    setNotice("Extraction cancelled.");
    setTimeout(() => setNotice(null), 4000);
  }

  async function handleDeleteClip(clipId: string) {
    setClips((prev) => prev.filter((c) => c.id !== clipId));
    try {
      await deleteClip(clipId);
    } catch {
      await refresh();
    }
  }

  async function handleClearAllClips() {
    setClips([]);
    try {
      await clearAllClips();
    } catch {
      await refresh();
    }
  }

  async function handleSaveAndRender(clipId: string, patch: Partial<Clip>) {
    setClips((prev) => prev.map((c) => (c.id === clipId ? { ...c, ...patch } : c)));
    if (backendOnline && !clipId.startsWith("mock-")) {
      await updateClip(clipId, patch);
      await enqueueRender(clipId);
      await refresh();
    } else {
      // Demo queue feedback when backend is offline or editing mock data
      setJobs((prev) => [
        {
          id: `job-${Date.now()}`,
          clip_id: clipId,
          job_type: "render",
          status: "queued",
          progress: 0,
          attempts: 0,
          max_attempts: 3,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      setActiveTab("queue");
    }
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090A0D] text-xs text-[#94A3B8]">
        Loading ClipForge...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={(u) => setUser(u)} />;
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090A0D] text-xs text-[#94A3B8]">
        Loading ClipForge...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={(u) => setUser(u)} />;
  }

  return (
    <div className="relative flex min-h-screen bg-[#090A0D] text-[#F8FAFC]">
      <div className="ambient-bg" aria-hidden="true" />
      <div className="relative z-10 flex min-h-screen w-full">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        activeJobsCount={activeJobsCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Minimal Top Header Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#1F2430] bg-[#090A0D]/90 px-4 backdrop-blur md:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1F2430] bg-[#111318] text-[#F8FAFC] md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-sm font-semibold text-[#F8FAFC]">{VIEW_TITLES[activeTab]}</h1>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-full border border-[#1F2430] bg-[#111318] px-2.5 py-1 text-xs text-[#F8FAFC] sm:flex">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#38BDF8] text-[10px] font-bold uppercase text-[#090A0D]">
                {user.username[0]}
              </span>
              <span>@{user.username}</span>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-[#1F2430] bg-[#111318] px-3 py-1 text-xs text-[#94A3B8]">
              <span
                className={`h-2 w-2 rounded-full ${
                  activeJobsCount > 0
                    ? "animate-pulse bg-[#38BDF8]"
                    : backendOnline
                    ? "bg-emerald-400"
                    : "bg-[#38BDF8]/70"
                }`}
              />
              <span>
                {activeJobsCount > 0
                  ? `${activeJobsCount} job${activeJobsCount > 1 ? "s" : ""} running`
                  : backendOnline
                  ? "Backend Ready"
                  : "Demo Mode"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowLogoutConfirm(true)}
              title="Log out"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#1F2430] bg-[#111318] text-[#94A3B8] transition hover:border-red-500/50 hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
          {activeTab === "home" && (
            <div className="space-y-10">
              {/* Hero Centerpiece */}
              <div className="space-y-6 pt-4 text-center">
                <h2 className="text-3xl font-bold tracking-tight text-[#F8FAFC] sm:text-4xl">
                  Turn long videos into viral clips.
                </h2>

                <ClipInputCard
                  aspectRatio={aspectRatio}
                  onAspectRatioChange={setAspectRatio}
                  focusMode={focusMode}
                  onFocusModeChange={setFocusMode}
                  onInspectYouTube={handleInspectYouTube}
                  onSelectLocalFile={handleSelectLocalFile}
                  loading={loading}
                  onCancel={handleCancelExtraction}
                  uploadPct={uploadPct}
                  error={error}
                  notice={notice}
                />

                <PresetCards
                  activeRatio={aspectRatio}
                  activeFocus={focusMode}
                  onSelectPreset={(r, f) => {
                    setAspectRatio(r);
                    setFocusMode(f);
                  }}
                />
              </div>

              {/* Recent Clips Grid */}
              <ClipGrid
                clips={clips}
                title="Recent Clips"
                onEditFrame={setEditingClip}
                onDeleteClip={handleDeleteClip}
                onClearAll={handleClearAllClips}
              />
            </div>
          )}

          {activeTab === "library" && (
            <ClipGrid
              clips={clips}
              title="Saved & Exported Clips"
              onEditFrame={setEditingClip}
              onDeleteClip={handleDeleteClip}
              onClearAll={handleClearAllClips}
            />
          )}

          {activeTab === "queue" && (
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-[#F8FAFC]">Active & Recent Jobs</h2>
              <div className="space-y-3">
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#1F2430] bg-[#111318] p-4"
                  >
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-center gap-2.5 text-xs">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold ${
                            job.status === "completed"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : job.status === "running"
                              ? "bg-[#38BDF8]/15 text-[#38BDF8]"
                              : job.status === "failed"
                              ? "bg-red-500/15 text-red-300"
                              : "bg-[#1F2430] text-[#94A3B8]"
                          }`}
                        >
                          {job.status}
                        </span>
                        <span className="truncate font-mono text-[#94A3B8]">{job.clip_id}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1F2430]">
                        <div
                          className="h-full rounded-full bg-[#38BDF8] transition-all"
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {(job.status === "queued" || job.status === "running") && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (backendOnline) {
                              await cancelJob(job.id);
                              await refresh();
                            } else {
                              setJobs((prev) =>
                                prev.map((x) => (x.id === job.id ? { ...x, status: "cancelled" } : x))
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[#1F2430] bg-[#090A0D] px-3 py-1 text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Cancel
                        </button>
                      )}
                      {(job.status === "failed" || job.status === "cancelled") && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (backendOnline) {
                              await retryJob(job.id);
                              await refresh();
                            } else {
                              setJobs((prev) =>
                                prev.map((x) => (x.id === job.id ? { ...x, status: "queued", progress: 0 } : x))
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[#1F2430] bg-[#090A0D] px-3 py-1 text-xs text-[#38BDF8] hover:border-[#38BDF8]/60"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Retry
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>

      {setupSource && (
        <ClipSetupModal
          source={setupSource}
          initialAspectRatio={aspectRatio}
          initialFocusMode={focusMode}
          submitting={loading}
          onCancel={() => {
            if (setupSource.local_preview_url) {
              URL.revokeObjectURL(setupSource.local_preview_url);
            }
            setSetupSource(null);
          }}
          onConfirmExtract={handleConfirmExtract}
        />
      )}

      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowLogoutConfirm(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[#1F2430] bg-[#111318] p-5 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Log out of ClipForge?</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
              Your clips stay safely saved to @{user.username}. You can sign back in anytime.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="rounded-full border border-[#1F2430] bg-[#090A0D] px-4 py-1.5 text-xs font-medium text-[#94A3B8] transition hover:text-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await logoutAccount();
                  setShowLogoutConfirm(false);
                  setClips([]);
                  setJobs([]);
                  setEditingClip(null);
                  setUser(null);
                }}
                className="rounded-full bg-red-500/90 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>
      )}

      {editingClip && (
        <ReframeModal
          clip={editingClip}
          onClose={() => setEditingClip(null)}
          onSaveAndRender={handleSaveAndRender}
        />
      )}
      </div>
    </div>
  );
}
