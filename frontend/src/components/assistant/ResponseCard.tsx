"use client";

import React, { useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileCheck2,
  HelpCircle,
  History,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
} from "lucide-react";
import type {
  AnswerHistoryEntry,
  AnswerPart,
  ChatResponse,
  Issue,
  Source,
} from "@/types/api";
import { formatDateTimeVN, formatSourceValueVN } from "@/lib/date";
import { cn, getIssueStatusMeta, pickConflictPair } from "@/lib/utils";
import { SourcesAccordion } from "./SourcesAccordion";
import { VerificationStepper } from "./VerificationStepper";

interface ResponseCardProps {
  response: ChatResponse;
  /** Creates / joins the issue with THIS message's question (adds it to the group). */
  onRequestVerification: (messageId: string) => void;
  /** Subscribes to notifications only — the user's question is not added. */
  onFollowIssue: (issueId: string) => void;
  onSelectCompetition?: (id: string, name: string) => void;
  /** Sends a follow-up question (used for "Phần chưa có nguồn"). */
  onAskFollowUp?: (question: string) => void;
  /** false in the Organizer role: participant-only actions are hidden. */
  canAct?: boolean;
  isFollowing?: boolean;
  isSubmittingIssue?: boolean;
  isFollowingIssue?: boolean;
}

/* ------------------------------------------------------------------------ */
/* Small building blocks                                                     */
/* ------------------------------------------------------------------------ */

function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("hustly-markdown", className)}>
      {/* Keep single line breaks from the backend (bullet lists) as visible breaks. */}
      <ReactMarkdown remarkPlugins={[remarkGfm]}>
        {children.replace(/([^\n])\n(?!\n)/g, "$1  \n")}
      </ReactMarkdown>
    </div>
  );
}

function ScopeChip({ label }: { label?: string | null }) {
  if (!label) return null;
  return (
    <span className="inline-flex max-w-full items-center truncate rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10.5px] font-medium text-zinc-400">
      Về: {label}
    </span>
  );
}

/** Neutral basis label for non-verified answers. Never green, never a check. */
function BasisLabel({ response }: { response: ChatResponse }) {
  if ((response.parts?.length ?? 0) > 1) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400">
        <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
        <span>Nhiều ý · xem trạng thái từng ý bên dưới</span>
      </span>
    );
  }
  if (response.basis === "official_notice") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
        <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
        <span>Theo thông báo chính thức</span>
      </span>
    );
  }
  if (response.basis === "source" && response.sources.length > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400">
        <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
        <span>Theo nguồn đã dẫn</span>
      </span>
    );
  }
  return null;
}

function NextStep({
  text,
  tone = "neutral",
  label = "Nên làm ngay: ",
}: {
  text: string | null;
  tone?: "neutral" | "amber" | "emerald" | "sky";
  label?: string;
}) {
  if (!text) return null;
  return (
    <div
      className={cn(
        "border-l-2 pl-2.5 text-[12px] text-zinc-300",
        tone === "amber" && "border-amber-400/70",
        tone === "emerald" && "border-emerald-400/60",
        tone === "sky" && "border-sky-400/60",
        tone === "neutral" && "border-white/20"
      )}
    >
      <span className="font-semibold text-zinc-100">{label}</span>
      {text}
    </div>
  );
}

/** "Bản trước ghi 23:59, đã đính chính" — expandable correction history. */
function HistoryDisclosure({ entries }: { entries?: AnswerHistoryEntry[] }) {
  const [open, setOpen] = useState(false);
  if (!entries || entries.length === 0) return null;
  return (
    <div className="rounded-lg border border-white/[0.08] bg-[#13151a]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11.5px] text-zinc-400 hover:text-zinc-100"
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <History className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{entries[0].note}</span>
        </span>
        <ChevronDown
          className={cn("h-3.5 w-3.5 shrink-0 transition-transform", open && "rotate-180")}
        />
      </button>
      {open && (
        <ul className="space-y-2 border-t border-white/[0.06] px-2.5 py-2 text-[11.5px]">
          {entries.map((h, i) => (
            <li key={`${h.label}-${i}`}>
              <p className="font-semibold text-zinc-200">{h.label}</p>
              <p className="mt-0.5 text-zinc-500">
                Bản trước:{" "}
                <span className="line-through">{h.previous_value}</span>{" "}
                <span className="text-zinc-600">({h.previous_source})</span>
              </p>
              <p className="text-zinc-300">
                Hiện tại: <strong className="text-white">{h.current_value}</strong>{" "}
                <span className="text-zinc-500">({h.current_source})</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function UnansweredParts({
  parts,
  onAsk,
  canAct,
}: {
  parts?: string[];
  onAsk?: (q: string) => void;
  canAct: boolean;
}) {
  if (!parts || parts.length === 0) return null;
  return (
    <div className="rounded-lg border border-zinc-500/30 bg-white/[0.02] p-2.5 text-[12px]">
      <p className="flex items-center gap-1.5 font-semibold text-zinc-200">
        <HelpCircle className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
        <span>Phần chưa có nguồn</span>
      </p>
      <p className="mt-0.5 text-[11px] text-zinc-500">
        Mình chưa trả lời các ý này để tránh đoán. Nhãn ở trên không áp dụng cho chúng.
      </p>
      <ul className="mt-1.5 space-y-1.5">
        {parts.map((p) => (
          <li key={p} className="flex items-start justify-between gap-2">
            <span className="leading-snug text-zinc-300">• {p}</span>
            {canAct && onAsk && (
              <button
                type="button"
                onClick={() => onAsk(p)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-[10.5px] font-semibold text-zinc-200 hover:border-white/30 hover:bg-white/[0.06]"
              >
                <MessageSquarePlus className="h-3 w-3" />
                <span>Hỏi riêng ý này</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

const PART_META: Record<string, { label: string; cls: string; check?: boolean }> = {
  verified: { label: "BTC đã xác minh ý này", cls: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10", check: true },
  answered: { label: "Có nguồn", cls: "text-zinc-300 border-white/15 bg-white/[0.04]" },
  conflict: { label: "Nguồn chưa khớp", cls: "text-amber-300 border-amber-500/30 bg-amber-500/10" },
  pending_verification: { label: "Đang chờ BTC", cls: "text-sky-300 border-sky-500/30 bg-sky-500/10" },
  insufficient_information: { label: "Chưa có nguồn", cls: "text-zinc-400 border-zinc-500/30 bg-white/[0.02]" },
};

/** Per-idea breakdown of a multi-part answer: each idea keeps its own status,
 *  sources and action. Only an idea the organizer approved gets the green check. */
function PartsBreakdown({
  parts,
  sources,
  onAsk,
  canAct,
}: {
  parts?: AnswerPart[];
  sources: Source[];
  onAsk?: (q: string) => void;
  canAct: boolean;
}) {
  if (!parts || parts.length < 2) return null;
  const byId = new Map(sources.map((s) => [s.id, s]));
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5 text-[12px]">
      <p className="font-semibold text-zinc-200">Trạng thái từng ý</p>
      <p className="mt-0.5 text-[11px] text-zinc-500">
        Câu hỏi có nhiều ý. Mỗi ý có căn cứ riêng, nhãn của ý này không áp dụng cho ý khác.
      </p>
      <ul className="mt-2 space-y-2">
        {parts.map((p, i) => {
          const official = p.type === "answered" && p.basis === "official_notice";
          const meta = official
            ? { label: "Theo thông báo chính thức", cls: "text-sky-300 border-sky-500/30 bg-sky-500/10" }
            : PART_META[p.type] ?? PART_META.answered;
          const refs = (p.source_ids ?? []).map((id) => byId.get(id)).filter(Boolean) as Source[];
          const open = p.type === "conflict" || p.type === "insufficient_information";
          return (
            <li key={(p.scope ?? "x") + i} className="rounded-md border border-white/[0.06] p-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-medium text-zinc-200">{p.scope_label}</span>
                <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold", meta.cls)}>
                  {"check" in meta && meta.check && <CheckCircle2 className="h-3 w-3" />}
                  {meta.label}
                </span>
              </div>
              {refs.length > 0 ? (
                <p className="mt-1 text-[10.5px] text-zinc-500">
                  Nguồn: {refs.map((r) => r.title).join(" · ")}
                </p>
              ) : (
                <p className="mt-1 text-[10.5px] text-zinc-500">Chưa có nguồn cho ý này.</p>
              )}
              {canAct && onAsk && open && (
                <button
                  type="button"
                  onClick={() => onAsk(p.question || p.scope_label)}
                  className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-[10.5px] font-semibold text-zinc-200 hover:border-white/30 hover:bg-white/[0.06]"
                >
                  <MessageSquarePlus className="h-3 w-3" />
                  <span>Hỏi riêng ý này để gửi BTC</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function sourcePageSuffix(src: Source): string {
  if (src.page === null) return "";
  const t = src.title.toLowerCase();
  if (t.includes(`tr. ${src.page}`) || t.includes(`trang ${src.page}`)) return "";
  return ` · tr. ${src.page}`;
}

/** Two short excerpts side by side, the differing value highlighted. */
function ConflictPair({ sources }: { sources: Source[] }) {
  const { sourceA, sourceB } = pickConflictPair(sources);
  if (!sourceA || !sourceB) return null;
  const items: Array<[string, Source]> = [
    ["A", sourceA],
    ["B", sourceB],
  ];
  return (
    <div className="grid grid-cols-1 divide-y divide-white/[0.08] overflow-hidden rounded-lg border border-white/[0.08] bg-[#13151a] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
      {items.map(([tag, src]) => (
        <div key={src.id} className="p-2">
          <p
            className="truncate text-[10.5px] font-medium text-zinc-400"
            title={src.title}
          >
            {tag} · {src.title}
            {sourcePageSuffix(src)}
          </p>
          <p
            className={cn(
              "mt-1 inline-block rounded px-1.5 py-0.5 text-[12px] font-bold leading-snug",
              tag === "A" ? "bg-amber-500/15 text-amber-200" : "bg-sky-500/15 text-sky-200"
            )}
          >
            {formatSourceValueVN(src.value) || "—"}
          </p>
          <p
            className="mt-1 line-clamp-1 text-[11px] leading-snug text-zinc-500"
            title={src.excerpt}
          >
            “{src.excerpt}”
          </p>
        </div>
      ))}
    </div>
  );
}

/** Status + counts + participant actions for an existing / missing issue. */
function IssueFooter({
  issue,
  messageId,
  competitionId,
  canAct,
  isFollowing,
  isSubmittingIssue,
  isFollowingIssue,
  onRequestVerification,
  onFollowIssue,
  requestLabel = "Gửi câu hỏi này tới BTC",
  alreadyInGroup = false,
}: {
  issue: Issue | null;
  messageId: string;
  competitionId: string | null;
  canAct: boolean;
  isFollowing: boolean;
  isSubmittingIssue: boolean;
  isFollowingIssue: boolean;
  onRequestVerification: (messageId: string) => void;
  onFollowIssue: (issueId: string) => void;
  requestLabel?: string;
  alreadyInGroup?: boolean;
}) {
  if (!issue) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5">
        <span className="text-[11px] text-zinc-400">Chưa có yêu cầu đang mở</span>
        {canAct && competitionId ? (
          <button
            type="button"
            disabled={isSubmittingIssue}
            onClick={() => onRequestVerification(messageId)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#111318] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {isSubmittingIssue && <Loader2 className="h-3 w-3 animate-spin" />}
            <span>{requestLabel}</span>
          </button>
        ) : canAct ? (
          <span className="text-[11px] text-zinc-500">
            Chọn một cuộc thi ở tiêu đề phía trên để gửi BTC.
          </span>
        ) : null}
      </div>
    );
  }

  // This footer only renders inside NON-verified cards: a resolved issue here
  // concerns a different scope, so it must not look like a green verification.
  const rawMeta = getIssueStatusMeta(issue.status);
  const meta =
    issue.status === "resolved"
      ? {
          label: "BTC đã trả lời phạm vi khác",
          badgeClass: "bg-zinc-500/15 text-zinc-300 border-zinc-500/35",
        }
      : rawMeta;
  const isOpenIssue = issue.status === "pending" || issue.status === "under_review";

  return (
    <div className="space-y-2 border-t border-white/[0.08] pt-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
              meta.badgeClass
            )}
          >
            {meta.label}
          </span>
          {issue.scope_label && (
            <span className="text-zinc-500">{issue.scope_label}</span>
          )}
        </span>
        <span className="tabular-nums text-zinc-400">
          {issue.unique_user_count} người đã hỏi · {issue.follower_count} theo dõi
        </span>
      </div>

      {canAct && isOpenIssue && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {isFollowing ? (
            <>
              {/* "Thêm câu hỏi" is hidden once this message is already in the group */}
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-200">
                <Check className="h-3 w-3" />
                <span>Bạn đang theo dõi</span>
              </span>
              {!alreadyInGroup && (
              <button
                type="button"
                disabled={isSubmittingIssue}
                onClick={() => onRequestVerification(messageId)}
                title="Gửi thêm cách diễn đạt này vào nhóm câu hỏi đang mở"
                className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-white/30 hover:text-white disabled:opacity-40"
              >
                {isSubmittingIssue ? "Đang gửi..." : "Thêm câu hỏi này vào nhóm"}
              </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isFollowingIssue}
                onClick={() => onFollowIssue(issue.id)}
                title="Chỉ nhận thông báo, câu hỏi của bạn không được gửi kèm"
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 hover:border-white/30 hover:text-white disabled:opacity-40"
              >
                {isFollowingIssue ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Bell className="h-3 w-3" />
                )}
                <span>Chỉ nhận thông báo</span>
              </button>
              <button
                type="button"
                disabled={isSubmittingIssue}
                onClick={() => onRequestVerification(messageId)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#111318] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isSubmittingIssue && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>Thêm câu hỏi của tôi vào nhóm &amp; theo dõi</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Main card                                                                 */
/* ------------------------------------------------------------------------ */

export function ResponseCard({
  response,
  onRequestVerification,
  onFollowIssue,
  onSelectCompetition,
  onAskFollowUp,
  canAct = true,
  isFollowing = false,
  isSubmittingIssue = false,
  isFollowingIssue = false,
}: ResponseCardProps) {
  const {
    type,
    answer,
    sources,
    recommended_action,
    issue,
    message_id,
    competition_id,
  } = response;

  const footerProps = {
    issue,
    messageId: message_id,
    competitionId: competition_id,
    canAct,
    // Official backend flags (computed per X-Demo-User); wording fallback only for old backends.
    isFollowing:
      isFollowing ||
      (issue?.viewer_is_following ??
        answer.toLowerCase().includes("bạn đang theo dõi")),
    alreadyInGroup:
      issue?.viewer_has_joined ??
      answer.toLowerCase().includes("đã nằm trong nhóm"),
    isSubmittingIssue,
    isFollowingIssue,
    onRequestVerification,
    onFollowIssue,
  };

  // 1. VERIFIED — the ONLY place a green check / "Đã được BTC xác minh" appears.
  if (type === "verified") {
    const resolvedTime = issue?.resolved_at || issue?.updated_at;
    const scopeLabel =
      response.verified_scope_label || issue?.scope_label || null;
    return (
      <div className="space-y-3 rounded-xl border border-white/[0.1] border-t-2 border-t-emerald-400 bg-[#181b20] p-3.5 text-[13px] leading-[1.6] text-zinc-100">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Đã được BTC xác minh</span>
            </div>
            {scopeLabel && (
              <p className="mt-0.5 text-[11px] text-emerald-200/80">
                Phạm vi đã duyệt: {scopeLabel}
              </p>
            )}
          </div>
          {resolvedTime && (
            <span className="shrink-0 text-[10.5px] tabular-nums text-zinc-500">
              {formatDateTimeVN(resolvedTime)}
            </span>
          )}
        </div>

        <Markdown className="rc-answer text-[13px] text-white">{answer}</Markdown>

        <div className="flex items-center justify-between border-t border-white/[0.07] pt-1.5 text-[11px] text-zinc-400">
          <span>
            Người duyệt:{" "}
            <strong className="font-semibold text-zinc-200">
              BTC (vai mô phỏng)
            </strong>
          </span>
          {issue && (
            <span className="tabular-nums text-zinc-500">
              {issue.follower_count} người theo dõi đã được báo
            </span>
          )}
        </div>

        <NextStep text={recommended_action} tone="emerald" />
        <HistoryDisclosure entries={response.history} />
        <PartsBreakdown
          parts={response.parts}
          sources={response.sources}
          onAsk={onAskFollowUp}
          canAct={canAct}
        />
        <UnansweredParts
          parts={(response.parts?.length ?? 0) > 1 ? [] : response.unanswered_parts}
          onAsk={onAskFollowUp}
          canAct={canAct}
        />
        <SourcesAccordion
          sources={sources.length > 0 ? sources : issue?.sources ?? []}
          label={`Căn cứ (${sources.length > 0 ? sources.length : issue?.sources.length ?? 0})`}
        />
      </div>
    );
  }

  // 2. CONFLICT — conclusion, A/B excerpts, status and action kept together.
  if (type === "conflict") {
    return (
      <div className="space-y-3 rounded-xl border border-white/[0.1] border-t-2 border-t-amber-400 bg-[#181b20] p-3.5 text-[13px] leading-[1.6] text-zinc-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>Thông tin chưa thống nhất</span>
          </div>
          <ScopeChip label={response.scope_label} />
        </div>

        <Markdown className="rc-answer text-[12.5px] text-zinc-200">{answer}</Markdown>

        <ConflictPair sources={sources} />

        <IssueFooter {...footerProps} requestLabel="Yêu cầu BTC xác minh" />

        <NextStep
          text={recommended_action}
          tone="amber"
          label="Trong lúc chờ BTC: "
        />

        <HistoryDisclosure entries={response.history} />
        <PartsBreakdown
          parts={response.parts}
          sources={response.sources}
          onAsk={onAskFollowUp}
          canAct={canAct}
        />
        <UnansweredParts
          parts={(response.parts?.length ?? 0) > 1 ? [] : response.unanswered_parts}
          onAsk={onAskFollowUp}
          canAct={canAct}
        />
        <SourcesAccordion sources={sources} label={`Căn cứ (${sources.length})`} />
      </div>
    );
  }

  // 3. PENDING_VERIFICATION — status, counts and explicit join choices.
  if (type === "pending_verification") {
    const status = issue?.status || "pending";
    const statusMeta = getIssueStatusMeta(status);
    return (
      <div className="space-y-3 rounded-xl border border-white/[0.1] border-t-2 border-t-sky-400 bg-[#181b20] p-3.5 text-[13px] leading-[1.6] text-zinc-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-400">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>Chờ BTC trả lời · {statusMeta.label}</span>
          </div>
          <ScopeChip label={response.scope_label || issue?.scope_label} />
        </div>

        <Markdown className="rc-answer whitespace-pre-line text-[12.5px] text-zinc-200">
          {answer}
        </Markdown>

        <IssueFooter {...footerProps} />

        {issue && (status === "pending" || status === "under_review") && (
          <VerificationStepper status={status} compact />
        )}

        <NextStep
          text={recommended_action}
          tone="sky"
          label="Trong lúc chờ: "
        />
        <HistoryDisclosure entries={response.history} />
        <PartsBreakdown
          parts={response.parts}
          sources={response.sources}
          onAsk={onAskFollowUp}
          canAct={canAct}
        />
        <UnansweredParts
          parts={(response.parts?.length ?? 0) > 1 ? [] : response.unanswered_parts}
          onAsk={onAskFollowUp}
          canAct={canAct}
        />
        <SourcesAccordion
          sources={sources}
          label={`Nguồn đang đối chiếu (${sources.length})`}
        />
      </div>
    );
  }

  // 4. INSUFFICIENT_INFORMATION (including rejected issue feedback)
  if (type === "insufficient_information") {
    const isRejected = issue?.status === "rejected";
    return (
      <div
        className={cn(
          "space-y-3 rounded-xl border border-white/[0.1] border-t-2 bg-[#181b20] p-3.5 text-[13px] leading-[1.6] text-zinc-100",
          isRejected ? "border-t-rose-400" : "border-t-zinc-400"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className={cn(
              "flex items-center gap-1.5 text-xs font-semibold",
              isRejected ? "text-rose-400" : "text-zinc-300"
            )}
          >
            {isRejected ? (
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <HelpCircle className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            )}
            <span>
              {isRejected ? "BTC đã từ chối yêu cầu này" : "Chưa đủ thông tin để trả lời chắc chắn"}
            </span>
          </div>
          <ScopeChip label={response.scope_label} />
        </div>

        <Markdown className="rc-answer text-[12.5px] text-zinc-300">{answer}</Markdown>

        <PartsBreakdown
          parts={response.parts}
          sources={response.sources}
          onAsk={onAskFollowUp}
          canAct={canAct}
        />

        <UnansweredParts
          parts={(response.parts?.length ?? 0) > 1 ? [] : response.unanswered_parts}
          onAsk={onAskFollowUp}
          canAct={canAct}
        />

        {!isRejected && <IssueFooter {...footerProps} />}

        <NextStep text={isRejected ? null : recommended_action} />

        <SourcesAccordion
          sources={sources}
          label={`Tài liệu đã kiểm tra (${sources.length})`}
        />
      </div>
    );
  }

  // 5. ANSWERED — direct answer → căn cứ → one next step.
  const competitionSources = sources.filter((s) => s.type === "competition");
  const regularSources = sources.filter((s) => s.type !== "competition");
  const hasHeader =
    response.basis === "official_notice" ||
    (response.basis === "source" && regularSources.length > 0) ||
    Boolean(response.scope_label);

  return (
    <div
      className={cn(
        "space-y-2.5 rounded-xl border border-white/[0.08] bg-[#181b20] p-3.5 text-[13px] leading-[1.65] text-zinc-100",
        response.basis === "official_notice" && "border-t-2 border-t-sky-400/70"
      )}
    >
      {hasHeader && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BasisLabel response={response} />
          <ScopeChip label={response.scope_label} />
        </div>
      )}

      <Markdown className="rc-answer whitespace-pre-line text-[13px] text-zinc-100">
        {answer}
      </Markdown>

      {competitionSources.length > 0 && (
        <div className="divide-y divide-white/[0.06] border-t border-white/[0.08] pt-1.5">
          {competitionSources.map((compSrc) => (
            <div
              key={compSrc.id}
              className="flex items-center justify-between gap-2 py-2 first:pt-1 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">
                  {compSrc.title}
                </p>
                <p className="truncate text-[10.5px] text-zinc-400">
                  {compSrc.excerpt}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {onSelectCompetition && (
                  <button
                    type="button"
                    onClick={() => onSelectCompetition(compSrc.id, compSrc.title)}
                    className="rounded-md border border-white/15 px-2 py-1 text-[10.5px] font-semibold text-zinc-200 transition-colors hover:border-white/30 hover:bg-white/[0.06]"
                  >
                    Hỏi tiếp
                  </button>
                )}
                <Link
                  href={`/competitions/${compSrc.id}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/10 text-zinc-400 transition-colors hover:border-white/25 hover:text-white"
                  title="Mở trang cuộc thi"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <NextStep text={recommended_action} />
      <HistoryDisclosure entries={response.history} />
      <PartsBreakdown
        parts={response.parts}
        sources={response.sources}
        onAsk={onAskFollowUp}
        canAct={canAct}
      />
      <UnansweredParts
        parts={(response.parts?.length ?? 0) > 1 ? [] : response.unanswered_parts}
        onAsk={onAskFollowUp}
        canAct={canAct}
      />

      <SourcesAccordion
        sources={regularSources}
        label={regularSources.length ? `Căn cứ (${regularSources.length})` : undefined}
      />
    </div>
  );
}

/**
 * 6. ERROR — Direct, non-apologetic recovery with preserved prompt & retry
 */
export function ErrorResponseCard({
  errorMessage,
  failedPrompt,
  onRetry,
  isRetrying = false,
}: {
  errorMessage: string;
  failedPrompt: string;
  onRetry: (prompt: string) => void;
  isRetrying?: boolean;
}) {
  return (
    <div
      role="alert"
      className="space-y-2.5 rounded-xl border border-white/[0.1] border-t-2 border-t-rose-400 bg-[#1c1719] p-3.5 text-[13px] text-zinc-100"
    >
      <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-400">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        <span>Chưa nhận được câu trả lời</span>
      </div>
      <p className="text-[12.5px] leading-relaxed text-zinc-300">
        {errorMessage}
      </p>
      <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5">
        <span className="truncate text-[11px] text-zinc-400">
          Đã giữ nội dung: “{failedPrompt}”
        </span>
        <button
          type="button"
          disabled={isRetrying}
          onClick={() => onRetry(failedPrompt)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#111318] transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <RefreshCw className={cn("h-3 w-3", isRetrying && "animate-spin")} />
          <span>Thử lại</span>
        </button>
      </div>
    </div>
  );
}
