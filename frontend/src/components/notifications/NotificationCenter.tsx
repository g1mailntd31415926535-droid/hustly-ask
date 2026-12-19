"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { DEMO_USERS, HACK_HUSTLY_ID } from "@/lib/constants";
import { formatDateTimeVN, formatRelativeTimeVN } from "@/lib/date";
import {
  useConversations,
  useIssues,
  useMarkNotificationRead,
  useNotifications,
} from "@/hooks/use-api";
import { useAssistantStore } from "@/store/assistant-store";
import { useDemoStore } from "@/store/demo-store";
import { cn, getIssueStatusMeta } from "@/lib/utils";
import type { Conversation, Notification } from "@/types/api";

type CenterTab = "notifications" | "questions";
type NotifFilter = "all" | "unread" | "verified" | "pending";

export function NotificationCenter() {
  const router = useRouter();
  const demoUser = useDemoStore((s) => s.demoUser);
  const openAssistant = useAssistantStore((s) => s.openAssistant);

  const [activeTab, setActiveTab] = useState<CenterTab>("notifications");
  const [filter, setFilter] = useState<NotifFilter>("all");

  // Server has no demo session; render the skeleton on both sides until mounted (no hydration mismatch).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { data: notifications = [], isLoading: loadingNotifs } =
    useNotifications();
  const { data: conversations = [], isLoading: loadingConvs } =
    useConversations();
  const { data: issues = [] } = useIssues();
  const markRead = useMarkNotificationRead();

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const issueById = useMemo(() => {
    const map: Record<string, (typeof issues)[number]> = {};
    for (const i of issues) map[i.id] = i;
    return map;
  }, [issues]);

  const filteredNotifs = useMemo(() => {
    return notifications.filter((n) => {
      const issue = issueById[n.issue_id];
      // Only a resolved issue counts as verified — "Yêu cầu xác minh mới" or
      // "Đã gửi câu hỏi" notifications are NOT verifications.
      const isVerified =
        n.title.trim().startsWith("✓") &&
        (!issue || issue.status === "resolved");
      if (filter === "unread") return !n.is_read;
      if (filter === "verified") return isVerified;
      if (filter === "pending") return !isVerified;
      return true;
    });
  }, [notifications, filter, issueById]);

  const handleOpenNotification = (notif: Notification) => {
    if (!notif.is_read) {
      markRead.mutate(notif.id);
    }
    if (demoUser === "organizer") {
      router.push(`/organizer?issue=${encodeURIComponent(notif.issue_id)}`);
      return;
    }
    const issue = issueById[notif.issue_id];
    const targetCompId = issue?.competition_id || HACK_HUSTLY_ID;
    router.push(`/competitions/${targetCompId}`);
    openAssistant({
      competitionId: targetCompId,
      competitionName:
        targetCompId === HACK_HUSTLY_ID ? "HACK@HUSTLY" : "Cuộc thi",
      conversationId: notif.conversation_id || undefined,
    });
  };

  const handleOpenConversation = (conv: Conversation) => {
    const targetCompId = conv.competition_id || HACK_HUSTLY_ID;
    if (conv.competition_id) {
      router.push(`/competitions/${conv.competition_id}`);
    } else {
      router.push("/");
    }
    openAssistant({
      competitionId: conv.competition_id,
      competitionName:
        targetCompId === HACK_HUSTLY_ID && conv.competition_id
          ? "HACK@HUSTLY"
          : null,
      conversationId: conv.id,
    });
  };

  const handleMarkAllRead = () => {
    for (const n of notifications) {
      if (!n.is_read) {
        markRead.mutate(n.id);
      }
    }
  };

  const userProfile = DEMO_USERS[demoUser];

  return (
    <main className="mx-auto max-w-[1040px] px-4 pb-20 pt-7 md:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Notification Center
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Theo dõi câu trả lời đã được BTC xác minh, tiến trình xử lý và lịch
            sử câu hỏi của{" "}
            <span className="font-semibold text-white">
              {userProfile.label}
            </span>
            .
          </p>
        </div>

        {unreadCount > 0 && activeTab === "notifications" && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:bg-white/10 hover:text-white"
          >
            <CheckCheck className="h-4 w-4 text-emerald-400" />
            <span>Đánh dấu tất cả đã đọc ({unreadCount})</span>
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setActiveTab("notifications")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all",
              activeTab === "notifications"
                ? "bg-white text-[#14161a]"
                : "text-zinc-400 hover:text-white"
            )}
          >
            <Bell className="h-4 w-4" />
            <span>Thông báo</span>
            {unreadCount > 0 && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-bold",
                  activeTab === "notifications"
                    ? "bg-rose-500 text-white"
                    : "bg-rose-500/20 text-rose-300"
                )}
              >
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("questions")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all",
              activeTab === "questions"
                ? "bg-white text-[#14161a]"
                : "text-zinc-400 hover:text-white"
            )}
          >
            <MessageSquare className="h-4 w-4" />
            <span>Câu hỏi trước đây</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-bold",
                activeTab === "questions"
                  ? "bg-zinc-900/15 text-zinc-900"
                  : "bg-white/10 text-zinc-300"
              )}
            >
              {conversations.length}
            </span>
          </button>
        </div>

        {activeTab === "notifications" && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "Tất cả" },
                { id: "unread", label: "Chưa đọc" },
                { id: "verified", label: "Đã xác minh" },
                { id: "pending", label: "Đang chờ" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                  filter === opt.id
                    ? "bg-white text-[#14161a]"
                    : "bg-white/[0.05] text-zinc-400 hover:bg-white/10 hover:text-white"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TAB 1: NOTIFICATIONS */}
      {activeTab === "notifications" ? (
        !mounted || loadingNotifs ? (
          <div className="space-y-3">
            {[1, 2, 3].map((k) => (
              <div
                key={k}
                className="h-24 animate-pulse rounded-2xl border border-border bg-card"
              />
            ))}
          </div>
        ) : filteredNotifs.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-12 text-center">
            <Sparkles className="mx-auto mb-3 h-9 w-9 text-zinc-500" />
            <p className="text-base font-bold text-white">
              Không có thông báo nào
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Khi bạn gửi yêu cầu xác minh hoặc BTC công bố câu trả lời chính
              thức, cập nhật sẽ tự động hiển thị tại đây (làm mới mỗi 5 giây).
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredNotifs.map((n) => {
              const linkedIssue = issueById[n.issue_id];
              // A "✓" resolution notice whose issue is still resolved. A
              // submission receipt is never shown as a verification.
              const isVerified =
                n.title.trim().startsWith("✓") &&
                (!linkedIssue || linkedIssue.status === "resolved");
              const statusMeta = linkedIssue
                ? getIssueStatusMeta(linkedIssue.status)
                : null;

              return (
                <article
                  key={n.id}
                  onClick={() => handleOpenNotification(n)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleOpenNotification(n);
                    }
                  }}
                  className={cn(
                    "group cursor-pointer rounded-2xl border p-4 transition-all hover:border-white/25 hover:bg-[#1e212a]",
                    n.is_read
                      ? "border-border bg-card"
                      : "border-blue-400/40 bg-blue-950/20"
                  )}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={cn(
                        "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
                        isVerified
                          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-400"
                          : "border-amber-500/35 bg-amber-500/15 text-amber-400"
                      )}
                    >
                      {isVerified ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Clock className="h-4 w-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <h2 className="text-sm font-bold text-white group-hover:text-blue-300">
                            {n.title}
                          </h2>
                          {!n.is_read && (
                            <span className="h-2 w-2 rounded-full bg-blue-400" />
                          )}
                        </div>
                        {statusMeta && (
                          <span
                            className={cn(
                              "rounded-full border px-2.5 py-0.5 text-[10px] font-bold",
                              statusMeta.badgeClass
                            )}
                          >
                            {statusMeta.label}
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-300 sm:text-sm">
                        {n.body}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                        <span>
                          {formatRelativeTimeVN(n.created_at)} ·{" "}
                          {formatDateTimeVN(n.created_at)}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-blue-400 group-hover:text-blue-300">
                          <span>
                            {demoUser === "organizer"
                              ? "Mở trong AI Inbox"
                              : n.conversation_id
                              ? "Mở lại hội thoại liên quan"
                              : "Xem trên trang cuộc thi"}
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : /* TAB 2: PREVIOUS QUESTIONS / CONVERSATIONS */
      loadingConvs ? (
        <div className="space-y-3">
          {[1, 2].map((k) => (
            <div
              key={k}
              className="h-20 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : conversations.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center">
          <MessageSquare className="mx-auto mb-3 h-9 w-9 text-zinc-500" />
          <p className="text-base font-bold text-white">
            Chưa có câu hỏi nào từ {userProfile.label}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Mở trợ lý Hustly Ask ở góc phải bên dưới để đặt câu hỏi đầu tiên.
          </p>
          <button
            type="button"
            onClick={() =>
              openAssistant({
                competitionId: HACK_HUSTLY_ID,
                competitionName: "HACK@HUSTLY",
              })
            }
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#14161a]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Hỏi Hustly Ask ngay</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {conversations.map((conv) => (
            <button
              key={conv.id}
              type="button"
              onClick={() => handleOpenConversation(conv)}
              className="group flex w-full items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4 text-left transition-all hover:border-white/25 hover:bg-[#1e212a]"
            >
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex items-center gap-2">
                  <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-zinc-300">
                    {conv.competition_id === HACK_HUSTLY_ID
                      ? "HACK@HUSTLY"
                      : conv.competition_id
                      ? "Cuộc thi"
                      : "Tìm kiếm chung"}
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    {formatDateTimeVN(conv.updated_at)}
                  </span>
                </div>
                <p className="truncate text-sm font-bold text-white group-hover:text-blue-300">
                  {conv.title}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-zinc-200 group-hover:border-blue-400/50 group-hover:text-blue-300">
                <span>Mở hội thoại</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
