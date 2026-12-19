"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BellRing,
  CalendarPlus,
  Inbox,
  X,
  Search,
  ShieldAlert,
  Sparkles,
  Trophy,
} from "lucide-react";
import { HACK_HUSTLY_ID } from "@/lib/constants";
import { useCompetitions, useIssues } from "@/hooks/use-api";
import { useDemoStore } from "@/store/demo-store";
import { CompetitionCard } from "@/components/competitions/CompetitionCard";
import { cn, normalizeCompetitionForDisplay } from "@/lib/utils";
import { IssueCard } from "./IssueCard";
import { IssueDetailPanel } from "./IssueDetailPanel";
import { HostEventForm } from "./HostEventForm";
import { useToast } from "@/components/providers/ToastProvider";
import type { Issue } from "@/types/api";

type DashboardTab = "ai_inbox" | "hosted";

export function OrganizerDashboard() {
  const searchParams = useSearchParams();
  const initialIssueParam = searchParams.get("issue");

  const demoUser = useDemoStore((s) => s.demoUser);
  const { pushToast } = useToast();
  // "Post a competition" in the navbar lands here with ?post=1.
  const postParam = searchParams.get("post") === "1";
  const [hostOpen, setHostOpen] = useState(
    postParam && demoUser === "organizer"
  );

  const [tab, setTab] = useState<DashboardTab>(
    postParam ? "hosted" : "ai_inbox"
  );
  useEffect(() => {
    if (postParam) {
      setTab("hosted");
      if (demoUser === "organizer") setHostOpen(true);
    }
  }, [postParam, demoUser]);
  // The server cannot see this browser's demo session: render the loading state
  // until mounted so the first client render matches the server HTML.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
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
  const { data: allIssues = [], isSuccess: allLoaded } = useIssues();

  // Pop up when a new request (or a new reporter on one) arrives while BTC is here.
  const seenRef = useRef<Map<string, number> | null>(null);
  const [alertIssue, setAlertIssue] = useState<{ issue: Issue; joined: boolean } | null>(null);
  useEffect(() => {
    if (!mounted || demoUser !== "organizer" || !allLoaded) return;
    const now = new Map(allIssues.map((i) => [i.id, i.unique_user_count] as [string, number]));
    const seen = seenRef.current;
    seenRef.current = now;
    if (!seen) return;
    const fresh = allIssues.find((i) => !seen.has(i.id));
    const joined = allIssues.find(
      (i) => seen.has(i.id) && (i.status === "pending" || i.status === "under_review") && i.unique_user_count > (seen.get(i.id) ?? 0)
    );
    if (fresh) setAlertIssue({ issue: fresh, joined: false });
    else if (joined) setAlertIssue({ issue: joined, joined: true });
  }, [allIssues, allLoaded, mounted, demoUser]);
  useEffect(() => {
    if (!alertIssue) return;
    const t = window.setTimeout(() => setAlertIssue(null), 12000);
    return () => window.clearTimeout(t);
  }, [alertIssue]);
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

  const counts = useMemo(() => {
    const c: Record<string, number> = { "": allIssues.length };
    for (const i of allIssues) c[i.status] = (c[i.status] || 0) + 1;
    return c;
  }, [allIssues]);

  const stats = useMemo(
    () => ({
      pendingCount: allIssues.filter(
        (i) => i.status === "pending" || i.status === "under_review"
      ).length,
    }),
    [allIssues]
  );

  const hostedCompetitions = useMemo(() => {
    const items = (compsData?.items ?? []).map(normalizeCompetitionForDisplay);
    return items.filter(
      (c) =>
        Boolean(c.added_at) ||
        c.id === HACK_HUSTLY_ID ||
        c.host_name.toLowerCase().includes("hustly")
    );
  }, [compsData]);

  return (
    <main className="mx-auto max-w-[1600px] px-4 pb-20 pt-5 md:px-6">
      {/* Page Header matching 11_your_activities.png */}
      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Organizer Dashboard
          </h1>
          <p className="mt-0.5 text-[13px] text-zinc-400">
            AI tổng hợp và tìm bằng chứng. BTC quyết định cuối cùng.
          </p>
        </div>

        {/* Segmented Main Tabs */}
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card p-1">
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

        {/* Helpful reminder if currently viewing as Participant */}
        {mounted && demoUser !== "organizer" && (
          <div className="ml-auto flex flex-wrap items-center gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Tài khoản thí sinh chỉ xem được các yêu cầu bạn đang theo dõi.
              Đăng nhập bằng tài khoản BTC để quản lý AI Inbox.
            </span>
          </div>
        )}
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
            <div className="flex items-center gap-3">
              <Link
                href={`/competitions/${HACK_HUSTLY_ID}`}
                className="hidden text-xs font-semibold text-blue-400 hover:text-blue-300 sm:inline"
              >
                Mở trang công khai HACK@HUSTLY →
              </Link>
              {demoUser === "organizer" && (
                <button
                  type="button"
                  onClick={() => setHostOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-[13px] font-semibold text-zinc-950 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
                >
                  <CalendarPlus className="h-4 w-4" />
                  Thêm sự kiện
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {hostedCompetitions.map((comp) => (
              <div key={comp.id} className="space-y-2">
                {comp.added_at && (
                  <p className="text-[12px] font-medium text-emerald-300">
                    Vừa thêm trong lượt demo này · Hustly Ask đã đọc được thông tin
                  </p>
                )}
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
        <div className="space-y-4">
          {/* Filter & Search Bar */}
          <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 lg:flex-row lg:items-center lg:justify-between">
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
                    "rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60",
                    statusFilter === opt.value
                      ? "bg-white text-[#14161a]"
                      : "bg-white/[0.05] text-zinc-400 hover:bg-white/10 hover:text-white"
                  )}
                >
                  {opt.label}
                  {counts[opt.value] > 0 && (
                    <span className="ml-1.5 tabular-nums opacity-70">{counts[opt.value]}</span>
                  )}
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
          ) : isLoading || !mounted ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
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
            <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 bg-card px-6 py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.05]">
                <Inbox className="h-6 w-6 text-zinc-400" />
              </span>
              <p className="mt-4 text-base font-semibold text-white">
                Chưa có yêu cầu nào cần BTC xử lý
              </p>
              <p className="mt-1.5 max-w-md text-[13px] leading-6 text-zinc-400">
                Khi thí sinh hỏi và Hustly Ask phát hiện thông tin mâu thuẫn hoặc chưa có nguồn,
                yêu cầu sẽ hiện ở đây kèm bằng chứng. Trang này tự cập nhật.
              </p>
              <span className="mt-4 inline-flex items-center gap-2 text-[12px] text-zinc-500">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                Đang chờ yêu cầu mới
              </span>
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
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
              {/* Left List of Aggregated Issues */}
              <div className="space-y-2 lg:sticky lg:top-[116px] lg:max-h-[calc(100dvh-140px)] lg:overflow-y-auto lg:pr-1">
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
      <HostEventForm
        open={hostOpen}
        onClose={() => setHostOpen(false)}
        onCreated={(c) => {
          setHostOpen(false);
          pushToast({
            tone: "success",
            title: `Đã thêm ${c.name}`,
            description: "Hustly Ask trả lời được về sự kiện này ngay trong lượt demo.",
          });
        }}
      />

      <AnimatePresence>
        {alertIssue && (
          <motion.div
            key={alertIssue.issue.id + String(alertIssue.joined)}
            initial={{ opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22 }}
            role="alert"
            className="fixed right-4 top-[116px] z-[60] w-[min(380px,calc(100vw-2rem))] rounded-2xl border border-amber-400/40 bg-[#1d1a12] p-4 shadow-2xl shadow-black/50"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
                <BellRing className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-amber-200">
                  {alertIssue.joined ? "Thêm người phản ánh" : "Yêu cầu xác minh mới"}
                </p>
                <p className="mt-0.5 text-[15px] font-semibold leading-snug text-white">
                  {alertIssue.issue.title}
                </p>
                <p className="mt-1 text-[13px] text-zinc-400">
                  {(compNameMap[alertIssue.issue.competition_id] ?? "Cuộc thi")} ·{" "}
                  {alertIssue.issue.unique_user_count} người phản ánh
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTab("ai_inbox");
                    setStatusFilter("");
                    setCompetitionFilter("");
                    setSearchQuery("");
                    setSelectedIssueId(alertIssue.issue.id);
                    setAlertIssue(null);
                  }}
                  className="mt-3 rounded-lg bg-amber-400 px-3 py-1.5 text-[13px] font-semibold text-zinc-950 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
                >
                  Xem ngay
                </button>
              </div>
              <button
                type="button"
                aria-label="Đóng thông báo"
                onClick={() => setAlertIssue(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
