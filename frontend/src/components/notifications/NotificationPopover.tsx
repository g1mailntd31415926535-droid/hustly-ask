"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, CheckCircle2, Clock, ExternalLink, Sparkles } from "lucide-react";
import { useMarkNotificationRead, useNotifications } from "@/hooks/use-api";
import { useAssistantStore } from "@/store/assistant-store";
import { useDemoStore } from "@/store/demo-store";
import { HACK_HUSTLY_ID } from "@/lib/constants";
import { formatRelativeTimeVN } from "@/lib/date";
import type { Notification } from "@/types/api";
import { cn } from "@/lib/utils";

export function NotificationPopover() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const demoUser = useDemoStore((s) => s.demoUser);
  const openAssistant = useAssistantStore((s) => s.openAssistant);

  const { data: notifications = [] } = useNotifications();
  const markRead = useMarkNotificationRead();

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const handleSelect = (notif: Notification) => {
    if (!notif.is_read) {
      markRead.mutate(notif.id);
    }
    setOpen(false);
    if (demoUser === "organizer") {
      router.push(`/organizer?issue=${encodeURIComponent(notif.issue_id)}`);
      return;
    }
    router.push(`/competitions/${HACK_HUSTLY_ID}`);
    openAssistant({
      competitionId: HACK_HUSTLY_ID,
      competitionName: "HACK@HUSTLY",
      conversationId: notif.conversation_id || undefined,
    });
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Thông báo"
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-zinc-200 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-[#14161a]">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className="absolute right-0 mt-2 w-[360px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-white/15 bg-[#181b22] shadow-2xl z-50"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">Thông báo</span>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                    {unreadCount} mới
                  </span>
                )}
              </div>
              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                <span>Xem tất cả</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>

            <div className="max-h-[360px] divide-y divide-white/[0.06] overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                  <Sparkles className="mb-2 h-6 w-6 text-zinc-500" />
                  <p className="text-sm font-medium text-zinc-300">
                    Chưa có thông báo mới
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Khi BTC xác minh câu hỏi bạn theo dõi, thông báo sẽ xuất hiện tại đây.
                  </p>
                </div>
              ) : (
                notifications.slice(0, 6).map((n) => {
                  const isVerified = n.title.includes("✓") || n.title.includes("xác minh");
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleSelect(n)}
                      className={cn(
                        "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.05]",
                        !n.is_read && "bg-blue-500/[0.06]"
                      )}
                    >
                      <div
                        className={cn(
                          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border",
                          isVerified
                            ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                            : "border-amber-500/30 bg-amber-500/15 text-amber-400"
                        )}
                      >
                        {isVerified ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Clock className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={cn(
                              "line-clamp-1 text-xs font-semibold",
                              n.is_read ? "text-zinc-300" : "text-white"
                            )}
                          >
                            {n.title}
                          </p>
                          {!n.is_read && (
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-400" />
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
                          {n.body}
                        </p>
                        <p className="mt-1 text-[10px] text-zinc-500">
                          {formatRelativeTimeVN(n.created_at)}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
