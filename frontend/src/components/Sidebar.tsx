"use client";

import { Home, FolderOpen, Layers, PanelLeftClose, PanelLeftOpen, Scissors, X } from "lucide-react";

export type NavTab = "home" | "library" | "queue";

interface SidebarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeJobsCount: number;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "library", label: "Library", icon: FolderOpen },
  { id: "queue", label: "Queue", icon: Layers },
];

export function Sidebar({
  activeTab,
  onTabChange,
  collapsed,
  onToggleCollapse,
  activeJobsCount,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (isMobileDrawer: boolean) => (
    <>
      {/* Logo & Collapse / Close Button */}
      <div className="flex h-14 items-center justify-between border-b border-[#1F2430] px-3">
        {(isMobileDrawer || !collapsed) && (
          <div className="flex items-center gap-2.5 pl-1">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#38BDF8] text-[#090A0D]">
              <Scissors className="h-4 w-4 stroke-[2.5]" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-[#F8FAFC]">
              ClipForge
            </span>
          </div>
        )}
        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            title="Close menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] transition hover:bg-[#1F2430] hover:text-[#F8FAFC]"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`flex h-8 w-8 items-center justify-center rounded-xl border border-[#1F2430] bg-[#090A0D] text-[#94A3B8] shadow-sm transition-all duration-150 hover:border-[#38BDF8]/60 hover:bg-[#38BDF8]/10 hover:text-[#38BDF8] active:scale-95 ${
              collapsed ? "mx-auto" : ""
            }`}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation: ONLY Home, Library, Queue */}
      <nav className="flex-1 space-y-1 p-2.5">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onTabChange(id);
                if (isMobileDrawer) onCloseMobile?.();
              }}
              title={!isMobileDrawer && collapsed ? label : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-[#38BDF8]/15 text-[#38BDF8]"
                  : "text-[#94A3B8] hover:bg-[#1F2430]/70 hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#38BDF8]" : ""}`} />
              {(isMobileDrawer || !collapsed) && (
                <span className="flex flex-1 items-center justify-between">
                  {label}
                  {id === "queue" && activeJobsCount > 0 && (
                    <span className="rounded-full bg-[#38BDF8]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#38BDF8]">
                      {activeJobsCount}
                    </span>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-[#1F2430] bg-[#111318] transition-all duration-200 md:flex ${
          collapsed ? "w-16" : "w-56"
        }`}
      >
        {navContent(false)}
      </aside>

      {/* Mobile Hamburger Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex w-60 max-w-[80vw] flex-col border-r border-[#1F2430] bg-[#111318] shadow-2xl">
            {navContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
