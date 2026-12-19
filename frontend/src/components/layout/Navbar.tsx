"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Inbox, Menu, MessageSquare, Trophy, X } from "lucide-react";
import { DEMO_USERS, HACK_HUSTLY_ID } from "@/lib/constants";
import { useDemoStore } from "@/store/demo-store";
import { useAssistantStore } from "@/store/assistant-store";
import { useIssues } from "@/hooks/use-api";
import { HustlyLogo } from "./HustlyLogo";
import { NotificationPopover } from "@/components/notifications/NotificationPopover";
import { cn } from "@/lib/utils";

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const demoUser = useDemoStore((s) => s.demoUser);
  const openAssistant = useAssistantStore((s) => s.openAssistant);
  const { data: issues = [] } = useIssues();

  const pendingIssueCount = issues.filter(
    (i) => i.status === "pending" || i.status === "under_review"
  ).length;

  const userProfile = DEMO_USERS[demoUser];

  const navItems = [
    { href: "/", label: "Home", active: pathname === "/" },
    {
      href: `/competitions/${HACK_HUSTLY_ID}`,
      label: "HACK@HUSTLY",
      active:
        pathname.startsWith("/competitions/") || pathname.startsWith("/c/"),
    },
    {
      href: "/organizer",
      label: "Your Activities",
      badge: pendingIssueCount > 0 ? pendingIssueCount : undefined,
      active: pathname.startsWith("/organizer"),
    },
    {
      href: "/notifications",
      label: "Notifications",
      active: pathname.startsWith("/notifications"),
    },
  ];

  return (
    <header className="sticky top-[37px] z-40 border-b border-white/[0.08] bg-[#14161a]/88 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 md:px-6">
        {/* Left: Hustlyspace Logo */}
        <div className="flex shrink-0 items-center lg:flex-1">
          <Link href="/" aria-label="hustly.space home">
            <HustlyLogo />
          </Link>
        </div>

        {/* Center: Navigation Links matching 10_.png */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 text-sm lg:flex"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative inline-flex items-center gap-1.5 py-1 font-medium transition-colors",
                item.active
                  ? "font-semibold text-white after:absolute after:-bottom-[18px] after:left-0 after:h-0.5 after:w-full after:bg-white"
                  : "text-zinc-400 hover:text-white"
              )}
            >
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber-500/20 px-1.5 text-[10px] font-bold text-amber-300">
                  {item.badge}
                </span>
              )}
            </Link>
          ))}
        </nav>

        {/* Right: Gradient CTA + White CTA + Bell + Lang + Avatar */}
        <div className="flex items-center justify-end gap-2 sm:gap-2.5 lg:flex-1">
          <Link
            href="/organizer"
            className="hustly-gradient-pill hidden items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white transition-all sm:inline-flex"
          >
            {demoUser === "organizer" ? (
              <Inbox className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
            )}
            <span>AI Inbox</span>
            {pendingIssueCount > 0 && (
              <span className="ml-0.5 rounded-full bg-amber-500 px-1.5 py-0.2 text-[10px] font-bold text-zinc-950">
                {pendingIssueCount}
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={() => openAssistant()}
            className="hidden items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#14161a] transition-opacity hover:opacity-90 md:inline-flex"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Hustly Ask</span>
          </button>

          <NotificationPopover />

          <span
            title="Ngôn ngữ AI: Tiếng Việt"
            className="hidden h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-[11px] font-bold text-zinc-200 sm:inline-flex"
          >
            VI
          </span>

          <div
            title={`${userProfile.label} — ${userProfile.roleTitle}`}
            className={cn(
              "inline-flex h-9 w-9 items-center justify-center rounded-full border text-[11px] font-bold select-none",
              userProfile.badgeColor
            )}
          >
            {userProfile.avatarText}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Mở menu điều hướng"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-zinc-200 lg:hidden"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#14161a] px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-1">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium",
                  item.active
                    ? "bg-white/10 text-white"
                    : "text-zinc-400 hover:bg-white/5 hover:text-white"
                )}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-bold text-amber-300">
                    {item.badge}
                  </span>
                )}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                openAssistant();
              }}
              className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-bold text-[#14161a]"
            >
              <MessageSquare className="h-4 w-4" />
              <span>Mở Hustly Ask</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
