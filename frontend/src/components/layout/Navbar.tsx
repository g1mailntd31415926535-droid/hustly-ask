"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FolderPlus, Menu, MessageSquare, Trophy, User, X } from "lucide-react";
import { DEMO_USERS } from "@/lib/constants";
import { useDemoStore } from "@/store/demo-store";
import { useAssistantStore } from "@/store/assistant-store";
import { useIssues } from "@/hooks/use-api";
import { useToast } from "@/components/providers/ToastProvider";
import { HustlyLogo } from "./HustlyLogo";
import { NotificationPopover } from "@/components/notifications/NotificationPopover";
import { cn } from "@/lib/utils";

/** hustly.space top bar: Home · Projects · Your Activities, then
 * Post a competition, Create Project, bell, language and avatar. */
export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const demoUser = useDemoStore((s) => s.demoUser);
  const account = useDemoStore((s) => s.account);
  const openAssistant = useAssistantStore((s) => s.openAssistant);
  const { pushToast } = useToast();
  const { data: issues = [] } = useIssues();

  // Transparent over the page wash at the top, solid once the page scrolls.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const pendingIssueCount = issues.filter(
    (i) => i.status === "pending" || i.status === "under_review"
  ).length;
  const userProfile = DEMO_USERS[demoUser];
  const isOrganizer = demoUser === "organizer";

  const outOfScope = (feature: string) =>
    pushToast({
      tone: "info",
      title: `${feature} là tính năng của hustly.space`,
      description:
        "Bản demo Hustly Ask chỉ dựng phần hỏi đáp, xác minh và AI Inbox.",
    });

  const postCompetition = () => {
    if (isOrganizer) {
      router.push("/organizer?post=1");
    } else {
      pushToast({
        tone: "info",
        title: "Đăng cuộc thi dành cho Ban tổ chức",
        description: "Đăng nhập bằng tài khoản BTC để thêm sự kiện mới.",
      });
    }
  };

  const navItems: {
    label: string;
    href?: string;
    onClick?: () => void;
    active?: boolean;
    badge?: number;
  }[] = [
    {
      href: "/",
      label: "Home",
      active: pathname === "/" || pathname.startsWith("/competitions/"),
    },
    { label: "Projects", onClick: () => outOfScope("Projects") },
    {
      href: "/organizer",
      label: "Your Activities",
      badge: isOrganizer && pendingIssueCount > 0 ? pendingIssueCount : undefined,
      active: pathname.startsWith("/organizer"),
    },
  ];

  const itemClass = (active?: boolean) =>
    cn(
      "relative inline-flex items-center gap-1.5 py-1 text-[15px] transition-colors",
      active
        ? "font-semibold text-white after:absolute after:-bottom-[21px] after:left-[-10px] after:right-[-10px] after:h-[2px] after:rounded-full after:bg-white"
        : "font-medium text-zinc-400 hover:text-white"
    );

  return (
    <header
      className={cn(
        "sticky top-[37px] z-40 transition-colors duration-200",
        scrolled || mobileOpen
          ? "border-b border-white/[0.06] bg-[#121420]/90 backdrop-blur-md"
          : "border-b border-transparent bg-transparent"
      )}
    >
      <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-3 px-4 md:px-6">
        <div className="flex shrink-0 items-center lg:flex-1">
          <Link href="/" aria-label="hustly.space home">
            <HustlyLogo />
          </Link>
        </div>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-8 px-6 lg:flex"
        >
          {navItems.map((item) =>
            item.href ? (
              <Link
                key={item.label}
                href={item.href}
                className={itemClass(item.active)}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-zinc-950">
                    {item.badge}
                  </span>
                )}
              </Link>
            ) : (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={itemClass(false)}
              >
                {item.label}
              </button>
            )
          )}
        </nav>

        <div className="flex items-center justify-end gap-2.5 lg:flex-1">
          <button
            type="button"
            onClick={postCompetition}
            className="hustly-gradient-pill hidden h-9 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[14px] font-semibold text-white transition-all sm:inline-flex"
          >
            <Trophy className="h-4 w-4" />
            <span>Post a competition</span>
          </button>

          <button
            type="button"
            onClick={() => outOfScope("Create Project")}
            className="hidden h-9 items-center gap-2 whitespace-nowrap rounded-full bg-white px-4 text-[14px] font-semibold text-[#14161a] transition-opacity hover:opacity-90 md:inline-flex"
          >
            <FolderPlus className="h-4 w-4" />
            <span>Create Project</span>
          </button>

          <NotificationPopover />

          <span
            title="Ngôn ngữ giao diện"
            className="hidden h-9 w-9 items-center justify-center rounded-full bg-[#1d2027] text-[12px] font-bold text-zinc-100 sm:inline-flex"
          >
            EN
          </span>

          <div
            title={
              account
                ? `${account.display_name} · ${account.email}`
                : `${userProfile.label} — ${userProfile.roleTitle}`
            }
            className="inline-flex h-9 w-9 select-none items-end justify-center overflow-hidden rounded-full bg-zinc-300"
          >
            <User className="h-7 w-7 translate-y-1 fill-white text-white" />
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Mở menu điều hướng"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-zinc-200 lg:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#14161a] px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-1">
            {navItems.map((item) =>
              item.href ? (
                <Link
                  key={item.label}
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
              ) : (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    item.onClick?.();
                  }}
                  className="flex items-center rounded-xl px-3 py-2.5 text-left text-sm font-medium text-zinc-400 hover:bg-white/5 hover:text-white"
                >
                  {item.label}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                postCompetition();
              }}
              className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-zinc-400 hover:bg-white/5 hover:text-white"
            >
              <Trophy className="h-4 w-4" />
              Post a competition
            </button>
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
