"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Inbox,
  MessageSquare,
  Search,
  ShieldAlert,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { HACK_HUSTLY_ID } from "@/lib/constants";
import { useCompetitions, useIssues } from "@/hooks/use-api";
import { useDemoStore } from "@/store/demo-store";
import { CompetitionCard } from "@/components/competitions/CompetitionCard";
import { cn, normalizeCompetitionForDisplay } from "@/lib/utils";
import { IssueCard } from "./IssueCard";
import { IssueDetailPanel } from "./IssueDetailPanel";

type DashboardTab = "ai_inbox" | "hosted";

export function OrganizerDashboard() {
  const searchParams = useSearchParams();
  const initialIssueParam = searchParams.get("issue");

  const demoUser = useDemoStore((s) => s.demoUser);
  const setDemoUser = useDemoStore((s) => s.setDemoUser);

  const [tab, setTab] = useState<DashboardTab>("ai_inbox");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [priorityFilter, setPriorityFilter] = useState<string>("");
  const [competitionFilter, setCompetitionFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(
    initialIssueParam
  );

  // Fetch issues (polled every 5s via useIssues!)
  const {
    data: issues = [],
    isLoading,
    isError,
    refetch,
  } = useIssues({
    competition_id: competitionFilter,
    status: statusFilter,
  });

  // Also fetch unfiltered issues for accurate global KPI counts
  const { data: allIssues = [] } = useIssues();
  const { data: compsData } = useCompetitions({ q: "", page: 1, page_size: 250 });

  const compNameMap = useMemo(() => {
    const map: Record<string, string> = {
      [HACK_HUSTLY_ID]: "HACK@HUSTLY",
    };
    for (const c of compsData?.items ?? []) {
      map[c.id] = c.name;
    }
    return map;
  }, [compsData]);

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return issues.filter((issue) => {
      if (priorityFilter && issue.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        issue.title.toLowerCase().includes(q) ||
        issue.summary.toLowerCase().includes(q) ||
        issue.category.toLowerCase().includes(q) ||
        issue.related_questions.some((rq) => rq.toLowerCase().includes(q))
      );
    });
  }, [issues, priorityFilter, searchQuery]);

  // Keep a valid issue selected
  useEffect(() => {
    if (filteredIssues.length === 0) {
      setSelectedIssueId(null);
      return;
    }
    if (
      !selectedIssueId ||
      !filteredIssues.some((i) => i.id === selectedIssueId)
    ) {
      setSelectedIssueId(filteredIssues[0].id);
    }
  }, [filteredIssues, selectedIssueId]);

  const selectedIssue =
    filteredIssues.find((i) => i.id === selectedIssueId) || null;

  const stats = useMemo(() => {
    const pending = allIssues.filter(
      (i) => i.status === "pending" || i.status === "under_review"
    );
    const resolved = allIssues.filter((i) => i.status === "resolved");
    const affectedUsers = allIssues.reduce(
      (sum, i) => sum + i.unique_user_count,
      0
    );
    const totalMessages = allIssues.reduce(
      (sum, i) => sum + i.message_count,
      0
    );
    return {
      pendingCount: pending.length,
      resolvedCount: resolved.length,
      affectedUsers,
      totalMessages,
    };
  }, [allIssues]);

  const hostedCompetitions = useMemo(() => {
    const items = (compsData?.items ?? []).map(normalizeCompetitionForDisplay);
    return items.filter(
      (c) =>
        c.id === HACK_HUSTLY_ID ||
        c.host_name.toLowerCase().includes("hustly")
    );
  }, [compsData]);

  return (
    <main className="mx-auto max-w-[1440px] px-4 pb-20 pt-7 md:px-6">
      {/* Page Header matching 11_your_activities.png */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Organizer Dashboard
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Quản lý cuộc thi bạn tổ chức và xác minh các thắc mắc thí sinh qua{" "}
            <span className="font-semibold text-white">AI Inbox</span>.
          </p>
        </div>

        {/* Helpful reminder if currently viewing as Participant */}
        {demoUser !== "organizer" && (
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Vai trò thí sinh chỉ xem được các yêu cầu bạn đang theo dõi. Chuyển
              sang Organizer để quản lý toàn bộ AI Inbox của BTC.
            </span>
            <button
              type="button"
              onClick={() => setDemoUser("organizer")}
              className="rounded-lg bg-amber-400 px-2.5 py-1 font-bold text-zinc-950 hover:opacity-90"
            >
              Chuyển sang Organizer
            </button>
          </div>
        )}
      </div>

      {/* Segmented Main Tabs matching 11_your_activities.png */}
      <div className="mb-6 inline-flex items-center gap-1 rounded-xl border border-border bg-card p-1">
        <button
          type="button"
          onClick={() => setTab("ai_inbox")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all",
            tab === "ai_inbox"
              ? "bg-white text-[#14161a] shadow-sm"
              : "text-zinc-400 hover:text-white"
          )}
        >
          <Inbox className="h-4 w-4" />
          <span>AI Inbox</span>
          {stats.pendingCount > 0 && (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-bold",
                tab === "ai_inbox"
                  ? "bg-amber-500 text-zinc-950"
                  : "bg-amber-500/20 text-amber-300"
              )}
            >
              {stats.pendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab("hosted")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all",
            tab === "hosted"
              ? "bg-white text-[#14161a] shadow-sm"
              : "text-zinc-400 hover:text-white"
          )}
        >
          <Trophy className="h-4 w-4" />
          <span>Competitions You&apos;ve Hosted</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-bold",
              tab === "hosted"
                ? "bg-zinc-900/15 text-zinc-900"
                : "bg-white/10 text-zinc-300"
            )}
          >
            {hostedCompetitions.length}
          </span>
        </button>
      </div>

      {tab === "hosted" ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Trophy className="h-4 w-4 text-blue-400" />
              <span>Competitions You&apos;ve Hosted</span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-zinc-200">
                {hostedCompetitions.length}
              </span>
            </h2>
            <Link
              href={`/competitions/${HACK_HUSTLY_ID}`}
              className="text-xs font-semibold text-blue-400 hover:text-blue-300"
            >
              Mở trang công khai HACK@HUSTLY →
            </Link>
          </div>

          <div className="space-y-3">
            {hostedCompetitions.map((comp) => (
              <div key={comp.id} className="space-y-2">
                <CompetitionCard competition={comp} />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setCompetitionFilter(comp.id);
                      setTab("ai_inbox");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Xem AI Inbox của {comp.name}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-5">
          {/* KPI Metrics Strip */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Chờ BTC xác minh</span>
                <Clock className="h-4 w-4 text-amber-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-amber-300 tabular-nums">
                {stats.pendingCount}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Gồm pending &amp; đang xem xét
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Đã xác minh</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-emerald-300 tabular-nums">
                {stats.resolvedCount}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Đã đồng bộ vào Hustly Ask AI
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Thí sinh bị ảnh hưởng</span>
                <Users className="h-4 w-4 text-blue-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white tabular-nums">
                {stats.affectedUsers}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Đếm theo người dùng duy nhất
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Tin nhắn đã gom nhóm</span>
                <MessageSquare className="h-4 w-4 text-violet-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white tabular-nums">
                {stats.totalMessages}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Tự động cập nhật mỗi 5 giây
              </p>
            </div>
          </section>

          {/* Filter & Search Bar */}
          <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3.5 lg:flex-row lg:items-center lg:justify-between">
            {/* Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { value: "", label: "Tất cả" },
                { value: "pending", label: "Chờ xác minh" },
                { value: "under_review", label: "Đang xem xét" },
                { value: "resolved", label: "Đã xác minh" },
                { value: "rejected", label: "Đã từ chối" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                    statusFilter === opt.value
                      ? "bg-white text-[#14161a]"
                      : "bg-white/[0.05] text-zinc-400 hover:bg-white/10 hover:text-white"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Search + Priority + Competition */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm vấn đề, câu hỏi..."
                  aria-label="Tìm kiếm trong AI Inbox"
                  className="h-9 w-full rounded-xl border border-white/12 bg-[#12141a] pl-8 pr-3 text-xs text-white outline-none placeholder:text-zinc-500 focus:border-blue-400/60"
                />
              </div>

              <select
                aria-label="Lọc theo mức độ ưu tiên"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="h-9 rounded-xl border border-white/12 bg-[#12141a] px-3 text-xs font-medium text-zinc-200 outline-none focus:border-blue-400/60"
              >
                <option value="">Mọi mức ưu tiên</option>
                <option value="critical">Khẩn cấp</option>
                <option value="high">Ưu tiên cao</option>
                <option value="medium">Trung bình</option>
                <option value="low">Thấp</option>
              </select>

              <select
                aria-label="Lọc theo cuộc thi"
                value={competitionFilter}
                onChange={(e) => setCompetitionFilter(e.target.value)}
                className="h-9 rounded-xl border border-white/12 bg-[#12141a] px-3 text-xs font-medium text-zinc-200 outline-none focus:border-blue-400/60"
              >
                <option value="">Tất cả cuộc thi</option>
                <option value={HACK_HUSTLY_ID}>HACK@HUSTLY</option>
              </select>
            </div>
          </section>

          {/* Master-Detail AI Inbox Workspace */}
          {isError ? (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-8 text-center">
              <AlertTriangle className="mx-auto mb-2 h-8 w-8 text-rose-400" />
              <p className="text-sm font-bold text-rose-200">
                Không thể tải danh sách yêu cầu xác minh
              </p>
              <button
                type="button"
                onClick={() => refetch()}
                className="mt-3 rounded-xl bg-white px-4 py-1.5 text-xs font-bold text-[#14161a]"
              >
                Thử lại
              </button>
            </div>
          ) : isLoading ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
              <div className="space-y-3">
                {[1, 2, 3].map((k) => (
                  <div
                    key={k}
                    className="h-32 animate-pulse rounded-2xl border border-border bg-card"
                  />
                ))}
              </div>
              <div className="h-[540px] animate-pulse rounded-2xl border border-border bg-card" />
            </div>
          ) : allIssues.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
              <div className="flex items-center gap-2">
                <Inbox className="h-5 w-5 text-zinc-400" />
                <p className="text-base font-bold text-white">
                  Chưa có yêu cầu đang mở trong lượt demo này
                </p>
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                Thử nhanh trong 3 bước (chuyển vai ở thanh trên cùng):
              </p>
              <ol className="mt-4 grid gap-3 text-sm md:grid-cols-3">
                <li className="rounded-xl border border-white/10 bg-[#14171f] p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    1 · Participant B
                  </p>
                  <p className="mt-1 text-zinc-200">
                    Mở trang HACK@HUSTLY, hỏi “Em phải nộp những gì?” rồi bấm{" "}
                    <strong>Yêu cầu BTC xác minh</strong>.
                  </p>
                </li>
                <li className="rounded-xl border border-white/10 bg-[#14171f] p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    2 · Participant A
                  </p>
                  <p className="mt-1 text-zinc-200">
                    Hỏi cùng ý bằng cách khác, bấm{" "}
                    <strong>Thêm câu hỏi của tôi vào nhóm &amp; theo dõi</strong>.
                  </p>
                </li>
                <li className="rounded-xl border border-white/10 bg-[#14171f] p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    3 · Organizer
                  </p>
                  <p className="mt-1 text-zinc-200">
                    Quay lại đây: 1 việc, 2 người. Sửa câu trả lời gợi ý, xem
                    trước số người nhận rồi duyệt.
                  </p>
                </li>
              </ol>
              <Link
                href={`/competitions/${HACK_HUSTLY_ID}`}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#14161a] hover:opacity-90"
              >
                Mở trang HACK@HUSTLY
              </Link>
            </div>
          ) : filteredIssues.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-12 text-center">
              <Inbox className="mx-auto mb-3 h-10 w-10 text-zinc-500" />
              <p className="text-base font-bold text-white">
                Không có yêu cầu nào khớp bộ lọc
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Xóa bộ lọc hoặc từ khóa tìm kiếm để xem lại các yêu cầu.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[390px_minmax(0,1fr)]">
              {/* Left List of Aggregated Issues */}
              <div className="space-y-3 lg:sticky lg:top-[116px] lg:max-h-[calc(100dvh-140px)] lg:overflow-y-auto lg:pr-1">
                {filteredIssues.map((issue) => (
                  <IssueCard
                    key={issue.id}
                    issue={issue}
                    competitionName={
                      compNameMap[issue.competition_id] || "Competition"
                    }
                    selected={issue.id === selectedIssue?.id}
                    onSelect={() => setSelectedIssueId(issue.id)}
                  />
                ))}
              </div>

              {/* Right Detail Review Panel */}
              <div className="min-w-0">
                {selectedIssue && (
                  <IssueDetailPanel
                    issue={selectedIssue}
                    competitionName={
                      compNameMap[selectedIssue.competition_id] || "Competition"
                    }
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
