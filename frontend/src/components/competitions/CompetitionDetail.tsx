"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Link2,
  Megaphone,
  Pin,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { HACK_HUSTLY_ID, SUGGESTED_QUESTIONS_HACK } from "@/lib/constants";
import {
  formatDateTimeVN,
  formatDateVN,
  formatRelativeTimeVN,
  getCalendarPartsVN,
} from "@/lib/date";
import {
  cn,
  formatParticipantType,
  getCompetitionUiMeta,
  getStatusBadgeClass,
  normalizeCompetitionForDisplay,
} from "@/lib/utils";
import { useCompetition, useIssues } from "@/hooks/use-api";
import { useAssistantStore } from "@/store/assistant-store";
import { useToast } from "@/components/providers/ToastProvider";
import { CompetitionImage } from "./CompetitionImage";
import { NotificationPopover } from "@/components/notifications/NotificationPopover";
import { HustlyMark } from "@/components/layout/HustlyLogo";

type TabId = "overview" | "rounds" | "prizes" | "organizers" | "updates";

const AVATAR_CHIPS = [
  { label: "A", bg: "bg-pink-500 text-white" },
  { label: "T", bg: "bg-sky-500 text-white" },
  { label: "H", bg: "bg-emerald-500 text-white" },
  { label: "M", bg: "bg-amber-500 text-zinc-950" },
  { label: "K", bg: "bg-violet-500 text-white" },
];

export function CompetitionDetail({
  competitionId,
}: {
  competitionId: string;
}) {
  const { data: rawComp, isLoading, isError, refetch } =
    useCompetition(competitionId);
  const comp = rawComp ? normalizeCompetitionForDisplay(rawComp) : undefined;
  const { data: compIssues = [] } = useIssues({
    competition_id: competitionId,
  });

  const setContextCompetition = useAssistantStore(
    (s) => s.setContextCompetition
  );
  const openAssistant = useAssistantStore((s) => s.openAssistant);
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [copied, setCopied] = useState(false);
  const [showShareCard, setShowShareCard] = useState(true);
  const [followingPool, setFollowingPool] = useState(false);

  // Bind Floating AI Assistant default context to this competition
  useEffect(() => {
    if (comp) {
      setContextCompetition(comp.id, comp.name);
    }
  }, [comp, setContextCompetition]);

  const scrollToSection = (tab: TabId) => {
    setActiveTab(tab);
    const el = document.getElementById(`section-${tab}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleCopyLink = async () => {
    const shareUrl =
      typeof window !== "undefined" ? window.location.href : "";
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      pushToast({
        tone: "success",
        title: "Đã sao chép liên kết cuộc thi",
        description: "Bạn có thể chia sẻ đường dẫn này tới đồng đội.",
      });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      pushToast({
        tone: "info",
        title: "Liên kết cuộc thi",
        description: shareUrl,
      });
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-[#0d0d0d] px-4 py-12">
        <div className="mx-auto max-w-[1160px] animate-pulse space-y-6">
          <div className="h-6 w-40 rounded bg-white/10" />
          <div className="flex gap-6">
            <div className="h-36 w-36 rounded-2xl bg-white/10" />
            <div className="flex-1 space-y-3 pt-4">
              <div className="h-6 w-24 rounded-full bg-white/10" />
              <div className="h-10 w-80 rounded bg-white/10" />
              <div className="h-5 w-40 rounded bg-white/10" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_355px]">
            <div className="h-72 rounded-2xl bg-white/10" />
            <div className="h-96 rounded-2xl bg-white/10" />
          </div>
        </div>
      </div>
    );
  }

  if (isError || !comp) {
    return (
      <div className="flex min-h-[75dvh] flex-col items-center justify-center bg-[#0d0d0d] px-4 text-center">
        <AlertTriangle className="mb-3 h-10 w-10 text-amber-400" />
        <h1 className="text-xl font-bold text-white">
          Không tìm thấy thông tin cuộc thi
        </h1>
        <p className="mt-2 max-w-md text-sm text-zinc-400">
          Cuộc thi có thể không tồn tại hoặc máy chủ đang tạm gián đoạn.
        </p>
        <div className="mt-5 flex gap-3">
          <Link
            href="/"
            className="rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"
          >
            ← Về trang chủ
          </Link>
          <button
            type="button"
            onClick={() => refetch()}
            className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#0d0d0d]"
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const isHack = comp.id === HACK_HUSTLY_ID;
  const meta = getCompetitionUiMeta(comp);
  const accentHex = isHack || meta.accent_color === "red" ? "#ef4444" : "#3b82f6";
  const btnBg = isHack ? "#FFA69D" : "#93c5fd";
  const shareBg = isHack ? "#372422" : "#172336";
  const shareBorder = isHack ? "#782F2E" : "#2b4670";
  const shareBtn = isHack ? "#FF9188" : "#60a5fa";
  const topBarGradient = isHack
    ? "linear-gradient(to right, #E94343, #762C2C)"
    : "linear-gradient(to right, #3b82f6, #1e3a8a)";

  const isApplicationsClosed =
    comp.status === "Ongoing" ||
    comp.status === "Completed" ||
    (comp.registration_deadline
      ? new Date(comp.registration_deadline).getTime() < Date.now()
      : false);

  const paragraphs = comp.description
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const resolvedIssues = compIssues.filter((i) => i.status === "resolved");
  const pendingIssues = compIssues.filter(
    (i) => i.status === "pending" || i.status === "under_review"
  );

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "rounds", label: "Rounds" },
    { id: "prizes", label: "Prizes" },
    { id: "organizers", label: "Organizers" },
    { id: "updates", label: "Updates", count: comp.updates.length },
  ];

  const starterPrompts = isHack
    ? SUGGESTED_QUESTIONS_HACK.slice(0, 3)
    : [
        `Hạn đăng ký của ${comp.name} là khi nào?`,
        `Quy mô đội thi của ${comp.name} là bao nhiêu người?`,
        `${comp.name} có những vòng thi và giải thưởng nào?`,
      ];

  return (
    <div
      className="relative min-h-dvh bg-[#0d0d0d] text-white"
      style={{ "--ev-accent": accentHex } as React.CSSProperties}
    >
      {/* Atmospheric cover backdrop + gradient scrim matching 14_c_6Egf9ne6yu.png */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        {(comp.cover_url || comp.logo_url) && (
          <img
            src={comp.cover_url || comp.logo_url || ""}
            alt=""
            aria-hidden="true"
            className="h-[520px] w-full scale-110 object-cover opacity-25 blur-2xl"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, rgba(13,13,13,0.72) 0%, rgba(13,13,13,0.88) 42%, rgba(13,13,13,0.96) 72%, #0d0d0d 100%)",
          }}
        />
      </div>

      {/* Concentric Animated Ripple Background matching Hustlyspace */}
      <div className="event-ripple-root" aria-hidden="true">
        <div className="event-ripple-ring" style={{ animationDelay: "0s" }} />
        <div
          className="event-ripple-ring"
          style={{ animationDelay: "-2.75s" }}
        />
        <div
          className="event-ripple-ring"
          style={{ animationDelay: "-5.5s" }}
        />
        <div
          className="event-ripple-ring"
          style={{ animationDelay: "-8.25s" }}
        />
      </div>

      {/* Main Content */}
      <div className="relative z-10 mx-auto max-w-[1160px] px-4 pb-24 pt-6 sm:px-6 lg:px-8">
        {/* Top bar matching 14_c_6Egf9ne6yu.png */}
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to hustly.space</span>
          </Link>

          <div className="flex items-center gap-2">
            <NotificationPopover />
            <Link
              href="/organizer"
              className="hidden items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-white/40 hover:bg-white/10 sm:inline-flex"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
              <span>AI Inbox</span>
            </Link>
            <button
              type="button"
              onClick={handleCopyLink}
              title="Copy competition link"
              aria-label="Copy competition link"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/[0.05] text-zinc-200 transition-colors hover:border-white/50 hover:bg-white/10 hover:text-white"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
            </button>
            {comp.registration_url && (
              <a
                href={comp.registration_url}
                target="_blank"
                rel="noopener noreferrer"
                title="Official Website"
                aria-label="Official Website"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/[0.05] text-zinc-200 transition-colors hover:border-white/50 hover:bg-white/10 hover:text-white"
              >
                <Globe className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>

        {/* Hero Row */}
        <div className="mb-6 flex flex-col gap-5 sm:flex-row sm:items-center lg:gap-7">
          <div
            className="h-[124px] w-[124px] shrink-0 overflow-hidden rounded-[22px] p-[3px] shadow-2xl sm:h-[146px] sm:w-[146px]"
            style={{
              background: isHack
                ? "linear-gradient(145deg, rgba(239,68,68,0.45), rgba(30,27,36,0.9))"
                : "linear-gradient(145deg, rgba(96,165,250,0.45), rgba(24,28,38,0.9))",
            }}
          >
            <div className="h-full w-full overflow-hidden rounded-[19px] bg-[#12141a]">
              <CompetitionImage
                id={comp.id}
                name={comp.name}
                src={comp.logo_url || comp.cover_url}
                type={comp.type}
              />
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-bold",
                  getStatusBadgeClass(comp.status)
                )}
              >
                {comp.status}
              </span>
              {pendingIssues.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    openAssistant({
                      competitionId: comp.id,
                      competitionName: comp.name,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/25"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>
                    {pendingIssues.length} vấn đề đang chờ BTC xác minh
                  </span>
                </button>
              )}
            </div>

            <h1 className="break-words text-2xl font-extrabold leading-[1.1] tracking-[-0.032em] text-white sm:text-4xl lg:text-[2.625rem]">
              {comp.name}
            </h1>
            <p className="mt-2 text-sm font-medium text-zinc-400 sm:text-base">
              {comp.host_name}
            </p>
          </div>
        </div>

        {/* 2-Column Content Grid */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_355px]">
          {/* Left Column: Tabs + All Sections */}
          <div className="min-w-0">
            {/* Underline Tabs matching 14_c_6Egf9ne6yu.png */}
            <nav
              aria-label="Competition sections"
              className="mb-5 flex gap-5 overflow-x-auto border-b border-white/15 no-scrollbar sm:gap-7"
            >
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => scrollToSection(tab.id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 border-b-2 pb-3.5 text-sm transition-colors sm:text-[15px]",
                      isActive
                        ? "border-white font-bold text-white"
                        : "border-transparent font-semibold text-zinc-400 hover:text-zinc-200"
                    )}
                  >
                    <span>{tab.label}</span>
                    {tab.count !== undefined && tab.count > 0 && (
                      <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#ef4444] px-1 text-[11px] font-bold leading-none text-white">
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Official Verified Updates Banner (live synced from Organizer resolutions!) */}
            {resolvedIssues.length > 0 && (
              <div className="mb-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.08] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                        Đính chính chính thức từ BTC ({resolvedIssues.length})
                      </p>
                      <p className="mt-1 text-sm font-semibold text-white">
                        {resolvedIssues[0].title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                        {resolvedIssues[0].official_answer}
                      </p>
                      {resolvedIssues[0].resolved_at && (
                        <p className="mt-1.5 text-[11px] text-emerald-300/80">
                          Đã xác minh lúc{" "}
                          {formatDateTimeVN(resolvedIssues[0].resolved_at)}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openAssistant({
                        competitionId: comp.id,
                        competitionName: comp.name,
                      })
                    }
                    className="shrink-0 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    Hỏi thêm AI
                  </button>
                </div>
              </div>
            )}

            {/* SECTION: OVERVIEW */}
            <section id="section-overview" className="scroll-mt-28 pb-7">
              <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-white">
                <span
                  aria-hidden="true"
                  className="h-[9px] w-[9px] shrink-0 rounded-[2px]"
                  style={{ backgroundColor: accentHex }}
                />
                <span>About the competition</span>
              </h2>
              <div className="mt-3.5 rounded-2xl border border-[#3a3a3a] bg-[#1b1b1b] p-5 sm:p-6">
                <div className="space-y-3.5 text-sm font-medium leading-[1.8] text-[#bdbdbd] sm:text-[15px]">
                  {paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>
                {comp.categories.length > 0 && (
                  <div className="mt-5 flex flex-wrap gap-2 border-t border-white/10 pt-4">
                    {comp.categories.map((cat) => (
                      <span
                        key={cat}
                        className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-xs font-medium text-zinc-300"
                      >
                        {cat}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* SECTION: ROUNDS & TIMELINE */}
            <section id="section-rounds" className="scroll-mt-28 pb-7">
              <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-white">
                <span
                  aria-hidden="true"
                  className="h-[9px] w-[9px] shrink-0 rounded-[2px]"
                  style={{ backgroundColor: accentHex }}
                />
                <span>Rounds &amp; timeline</span>
              </h2>

              <div className="mt-3.5 space-y-3">
                {comp.rounds.length === 0 ? (
                  <div className="rounded-2xl border border-[#3a3a3a] bg-[#1b1b1b] p-5 text-sm text-zinc-400">
                    Lịch trình chi tiết các vòng thi sẽ được BTC cập nhật sớm.
                  </div>
                ) : (
                  comp.rounds.map((round) => {
                    const cal = getCalendarPartsVN(round.start_date);
                    const isBuildPhase =
                      isHack &&
                      round.name.toLowerCase().includes("build phase");
                    return (
                      <div
                        key={round.id}
                        className="rounded-2xl border border-[#3a3a3a] bg-[#1b1b1b] p-4 sm:p-5"
                      >
                        <div className="flex items-start gap-4">
                          {/* Exact calendar tile from 14_c_6Egf9ne6yu.png */}
                          <div className="w-[54px] shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#121215] text-center shadow-sm">
                            <div
                              className="py-0.5 text-[10px] font-extrabold tracking-wider text-white"
                              style={{
                                backgroundColor: isHack ? "#e07a7a" : "#3b82f6",
                              }}
                            >
                              {cal.month}
                            </div>
                            <div className="pt-1 text-xl font-extrabold leading-none text-white">
                              {cal.day}
                            </div>
                            <div className="pb-1.5 pt-0.5 text-[10px] font-medium text-zinc-400">
                              {cal.year}
                            </div>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="text-base font-bold text-white">
                                {round.name}
                              </h3>
                              {round.submission_deadline && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300">
                                  <Clock className="h-3 w-3 text-amber-400" />
                                  <span>
                                    Hạn:{" "}
                                    {formatDateTimeVN(
                                      round.submission_deadline
                                    )}
                                  </span>
                                </span>
                              )}
                            </div>

                            {round.description && (
                              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#bdbdbd]">
                                {round.description}
                              </p>
                            )}

                            {/* Contextual AI check shortcut on Build Phase */}
                            {isBuildPhase && (
                              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2">
                                <span className="text-xs text-amber-200/90">
                                  Thắc mắc về hạn nộp 21:00 vs Booklet 23:59 hoặc hồ sơ cần nộp?
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openAssistant({
                                      competitionId: comp.id,
                                      competitionName: comp.name,
                                      prompt: "Hạn nộp bài là khi nào?",
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-zinc-950 transition-opacity hover:opacity-90"
                                >
                                  <Sparkles className="h-3 w-3" />
                                  <span>Kiểm tra với Hustly Ask</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* SECTION: PRIZES */}
            <section id="section-prizes" className="scroll-mt-28 pb-7">
              <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-white">
                <span
                  aria-hidden="true"
                  className="h-[9px] w-[9px] shrink-0 rounded-[2px]"
                  style={{ backgroundColor: accentHex }}
                />
                <span>Prizes</span>
              </h2>
              <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {comp.prizes.length === 0 ? (
                  <div className="col-span-full rounded-2xl border border-[#3a3a3a] bg-[#1b1b1b] p-5 text-sm text-zinc-400">
                    Thông tin cơ cấu giải thưởng đang được cập nhật.
                  </div>
                ) : (
                  comp.prizes.map((prize, idx) => (
                    <div
                      key={`${prize.name}-${idx}`}
                      className="rounded-2xl border border-[#3a3a3a] bg-[#1b1b1b] p-5"
                    >
                      <div className="flex items-center gap-2">
                        <Award
                          className={cn(
                            "h-4 w-4 shrink-0",
                            idx === 0
                              ? "text-amber-400"
                              : idx === 1
                              ? "text-zinc-300"
                              : idx === 2
                              ? "text-orange-400"
                              : "text-blue-400"
                          )}
                        />
                        <h3 className="text-sm font-bold text-white">
                          {prize.name}
                        </h3>
                      </div>
                      <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#bdbdbd] sm:text-sm">
                        {prize.description}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* SECTION: ORGANIZERS (sanitized role-based public identities only) */}
            <section id="section-organizers" className="scroll-mt-28 pb-7">
              <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-white">
                <span
                  aria-hidden="true"
                  className="h-[9px] w-[9px] shrink-0 rounded-[2px]"
                  style={{ backgroundColor: accentHex }}
                />
                <span>Organizers</span>
              </h2>
              <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex items-center gap-3.5 rounded-2xl border border-[#3a3a3a] bg-[#1b1b1b] p-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-sm font-extrabold text-white">
                    HS
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white">
                      {comp.host_name}
                    </p>
                    <p className="text-xs text-zinc-400">
                      Official Host · Competition Organizer
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3.5 rounded-2xl border border-[#3a3a3a] bg-[#1b1b1b] p-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/15 text-xs font-extrabold text-amber-300">
                    BTC
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white">
                      Ban Tổ Chức {comp.name}
                    </p>
                    <p className="text-xs text-zinc-400">
                      Hỗ trợ &amp; Xác minh qua Hustly Ask AI Inbox
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION: UPDATES */}
            <section id="section-updates" className="scroll-mt-28">
              <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-white">
                <span
                  aria-hidden="true"
                  className="h-[9px] w-[9px] shrink-0 rounded-[2px]"
                  style={{ backgroundColor: accentHex }}
                />
                <span>Updates</span>
                {comp.updates.length > 0 && (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold text-zinc-300">
                    {comp.updates.length}
                  </span>
                )}
              </h2>

              <div className="mt-3.5 space-y-3">
                {comp.updates.length === 0 ? (
                  <div className="rounded-2xl border border-[#3a3a3a] bg-[#1b1b1b] p-5 text-sm text-zinc-400">
                    Chưa có thông báo cập nhật nào cho cuộc thi này.
                  </div>
                ) : (
                  comp.updates.map((upd, idx) => (
                    <article
                      key={upd.id}
                      className="rounded-2xl border border-[#3a3a3a] bg-[#1b1b1b] p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Megaphone className="h-4 w-4 shrink-0 text-amber-400" />
                          <h3 className="text-sm font-bold text-white sm:text-base">
                            {upd.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                          {idx === 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-zinc-200">
                              <Pin className="h-2.5 w-2.5" />
                              Pinned
                            </span>
                          )}
                          <span title={formatDateTimeVN(upd.created_at)}>
                            {formatRelativeTimeVN(upd.created_at)} ·{" "}
                            {formatDateVN(upd.created_at)}
                          </span>
                        </div>
                      </div>
                      <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-[#bdbdbd]">
                        {upd.body}
                      </p>
                    </article>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Right Sticky Sidebar matching 14_c_6Egf9ne6yu.png */}
          <aside className="space-y-4 lg:sticky lg:top-[116px] lg:-mt-12">
            {/* Main Applications Card */}
            <div className="relative overflow-hidden rounded-[18px] border border-[#525252] bg-[#1b1b1b] p-6 shadow-[0_0_12px_rgba(255,255,255,0.06),0_8px_24px_rgba(0,0,0,0.45)]">
              {/* Signature 5px top gradient bar */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[5px]"
                style={{ background: topBarGradient }}
              />

              <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Applications
              </p>
              <p className="mt-1 text-2xl font-bold tracking-tight text-white">
                {isApplicationsClosed
                  ? "Applications closed"
                  : "Applications open"}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                {isApplicationsClosed
                  ? "Missed it? Follow the rounds live in the pool and get notified when the next season opens."
                  : "Registration is currently open. Review rules or ask Hustly Ask before submitting your team."}
              </p>

              {/* Participant Strip (stylized vector avatars — zero PII) */}
              <div className="mt-3.5 flex items-center gap-2.5">
                <div className="flex -space-x-1.5">
                  {AVATAR_CHIPS.map((chip) => (
                    <span
                      key={chip.label}
                      className={cn(
                        "inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ring-2 ring-[#1b1b1b]",
                        chip.bg
                      )}
                    >
                      {chip.label}
                    </span>
                  ))}
                </div>
                <span className="text-xs font-bold text-white">
                  {comp.participant_count} participants
                </span>
              </div>

              {/* Primary + Secondary CTAs */}
              <div className="mt-5 flex flex-col gap-2.5">
                {isApplicationsClosed ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setFollowingPool((v) => !v);
                        pushToast({
                          tone: "success",
                          title: followingPool
                            ? "Đã bỏ theo dõi cuộc thi"
                            : "Đang theo dõi cuộc thi",
                          description: followingPool
                            ? "Bạn đã hủy nhận thông báo cập nhật từ pool."
                            : `Bạn sẽ nhận thông báo khi ${comp.name} có cập nhật vòng thi mới.`,
                        });
                      }}
                      className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-opacity hover:opacity-90 sm:text-base"
                      style={{ backgroundColor: btnBg, color: "#0b0b0d" }}
                    >
                      <span>
                        {followingPool
                          ? "Following in the pool ✓"
                          : "Follow in the pool →"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled
                      className="inline-flex h-12 w-full cursor-not-allowed items-center justify-center rounded-xl border border-white/25 bg-transparent px-4 text-sm font-bold text-[#bdbdbd] sm:text-base"
                    >
                      Register closed
                    </button>
                  </>
                ) : (
                  <>
                    {comp.registration_url ? (
                      <a
                        href={comp.registration_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-opacity hover:opacity-90 sm:text-base"
                        style={{ backgroundColor: btnBg, color: "#0b0b0d" }}
                      >
                        <span>Apply now</span>
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          pushToast({
                            tone: "info",
                            title: "Chế độ Prototype",
                            description:
                              "Đăng ký thật bị vô hiệu hóa trong bản prototype này.",
                          })
                        }
                        className="inline-flex h-12 w-full items-center justify-center rounded-xl px-4 text-sm font-bold transition-opacity hover:opacity-90 sm:text-base"
                        style={{ backgroundColor: btnBg, color: "#0b0b0d" }}
                      >
                        Register now →
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        openAssistant({
                          competitionId: comp.id,
                          competitionName: comp.name,
                        })
                      }
                      className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-transparent px-4 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                    >
                      <Sparkles className="h-4 w-4 text-blue-400" />
                      <span>Ask Hustly Ask AI</span>
                    </button>
                  </>
                )}
              </div>

              <div className="my-5 h-[1.5px] w-full bg-white/15" />

              {/* Metadata Key-Value Specs matching 14_c_6Egf9ne6yu.png */}
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#a8a8a8]">Applicants</dt>
                  <dd className="font-semibold text-white">
                    {comp.participant_count}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#a8a8a8]">Team size</dt>
                  <dd className="font-semibold text-white">
                    {comp.min_team_size && comp.max_team_size
                      ? `${comp.min_team_size} – ${comp.max_team_size}`
                      : "Flexible"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#a8a8a8]">Location</dt>
                  <dd className="font-semibold text-white">
                    {comp.location || "Online / Global"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-[#a8a8a8]">Open to</dt>
                  <dd className="text-right font-semibold text-white">
                    {meta.open_to.length > 0
                      ? meta.open_to.map(formatParticipantType).join(" · ")
                      : "Students & Professionals"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#a8a8a8]">Type</dt>
                  <dd className="font-semibold text-white">{comp.type}</dd>
                </div>
                {comp.registration_deadline && (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-[#a8a8a8]">Reg. deadline</dt>
                    <dd className="font-semibold text-white">
                      {formatDateVN(comp.registration_deadline)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Share Card matching exact #372422 / #782F2E styling from 14_c_6Egf9ne6yu.png */}
            {showShareCard && (
              <div
                className="rounded-[18px] border p-4"
                style={{
                  backgroundColor: shareBg,
                  borderColor: shareBorder,
                }}
              >
                <div className="flex items-start gap-2.5">
                  <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-zinc-300" />
                  <p className="flex-1 text-xs leading-relaxed text-zinc-200">
                    Copy the link and share it with your friends to help more
                    people find this competition.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowShareCard(false)}
                    aria-label="Đóng thẻ chia sẻ"
                    className="rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="mt-3 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition-opacity hover:opacity-90"
                  style={{ backgroundColor: shareBtn, color: "#0b0b0d" }}
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <span>Copy link</span>
                  )}
                </button>
              </div>
            )}

            {/* Native Contextual Hustly Ask Launch Card */}
            <div className="rounded-[18px] border border-white/[0.12] bg-[#16181e] p-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#1e2128] text-white">
                  <HustlyMark className="h-3.5 w-4 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">
                    Hustly Ask · {comp.name}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Đối chiếu nguồn và xác minh cùng BTC
                  </p>
                </div>
              </div>
              <div className="mt-3 divide-y divide-white/[0.07] border-t border-white/[0.07]">
                {starterPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() =>
                      openAssistant({
                        competitionId: comp.id,
                        competitionName: comp.name,
                        prompt: q,
                      })
                    }
                    className="flex w-full items-center justify-between gap-2 py-2 text-left text-xs text-zinc-300 transition-colors hover:text-white last:pb-0"
                  >
                    <span className="line-clamp-1">{q}</span>
                    <span className="shrink-0 text-zinc-500">↗</span>
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
