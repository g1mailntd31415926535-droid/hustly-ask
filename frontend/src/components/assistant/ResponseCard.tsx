"use client";

import React from "react";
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
  Clock,
  HelpCircle,
  Loader2,
  RefreshCw,
} from "lucide-react";
import type { ChatResponse } from "@/types/api";
import { formatDateTimeVN, formatSourceValueVN } from "@/lib/date";
import { cn, getIssueStatusMeta, pickConflictPair } from "@/lib/utils";
import { SourcesAccordion } from "./SourcesAccordion";
import { VerificationStepper } from "./VerificationStepper";

interface ResponseCardProps {
  response: ChatResponse;
  onRequestVerification: (messageId: string) => void;
  onFollowIssue: (issueId: string) => void;
  onSelectCompetition?: (id: string, name: string) => void;
  isFollowing?: boolean;
  isSubmittingIssue?: boolean;
  isFollowingIssue?: boolean;
}

export function ResponseCard({
  response,
  onRequestVerification,
  onFollowIssue,
  onSelectCompetition,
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

  // 1. VERIFIED — Official organizer decision + original conflicting evidence audit trail
  if (type === "verified") {
    const resolvedTime = issue?.resolved_at || issue?.updated_at;
    const rawOriginalSources =
      issue?.sources && issue.sources.length > 0
        ? issue.sources
        : sources.filter((s) => s.type !== "official_answer");
    const { sourceA, sourceB } = pickConflictPair(rawOriginalSources);
    const hasDistinctPair =
      sourceA &&
      sourceB &&
      formatSourceValueVN(sourceA.value) !== formatSourceValueVN(sourceB.value);

    const orderedDiffSources = (() => {
      if (!hasDistinctPair || !sourceA || !sourceB) return [];
      const lowerAns = answer.toLowerCase();
      const scoreSrc = (val: string | null) => {
        const formatted = formatSourceValueVN(val).toLowerCase();
        const tokens = formatted.split(/[\s—–,.-]+/).filter((t) => t.length >= 2);
        return tokens.filter((t) => lowerAns.includes(t)).length;
      };
      return scoreSrc(sourceB.value) > scoreSrc(sourceA.value)
        ? [sourceB, sourceA]
        : [sourceA, sourceB];
    })();

    const displaySources =
      sources.length > 0 ? sources : rawOriginalSources;

    return (
      <div className="space-y-3 rounded-xl border border-white/[0.1] border-t-2 border-t-emerald-400 bg-[#181b20] p-3.5 text-[13px] leading-[1.6] text-zinc-100">
        {/* Top verification bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>Đã được BTC xác minh</span>
          </div>
          {resolvedTime && (
            <span className="text-[10.5px] tabular-nums text-zinc-500">
              {formatDateTimeVN(resolvedTime)}
            </span>
          )}
        </div>

        {/* Organizer attribution */}
        <div className="flex items-center justify-between border-y border-white/[0.07] py-1.5 text-[11px] text-zinc-400">
          <span>
            Người xác minh:{" "}
            <strong className="font-semibold text-zinc-200">
              Ban Tổ Chức (Bản thử nghiệm)
            </strong>
          </span>
          {issue && (
            <span className="tabular-nums text-zinc-500">
              {issue.follower_count} người đã nhận
            </span>
          )}
        </div>

        {/* Official answer prose */}
        <div className="hustly-markdown text-[13px] text-white">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{answer}</ReactMarkdown>
        </div>

        {/* Clean editorial diff ledger showing previous conflicting sources beneath official decision */}
        {orderedDiffSources.length === 2 && (
          <div className="divide-y divide-white/[0.06] border-t border-white/[0.08] pt-2 text-[11.5px]">
            {orderedDiffSources.map((src, i) => (
              <div
                key={src.id}
                className="flex items-baseline justify-between gap-3 py-1.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <span
                    className={cn(
                      "text-[10.5px] font-medium",
                      i === 0 ? "text-emerald-400" : "text-zinc-500"
                    )}
                  >
                    {i === 0 ? "Nguồn đối chiếu chính" : "Nguồn mâu thuẫn trước đó"}
                  </span>
                  <p className="truncate text-[11px] text-zinc-400">
                    {src.title}
                  </p>
                </div>
                {src.value && (
                  <span
                    className={cn(
                      "shrink-0 font-semibold tabular-nums",
                      i === 0
                        ? "text-emerald-300"
                        : "text-zinc-500 line-through"
                    )}
                  >
                    {formatSourceValueVN(src.value)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Quiet left-rule recommendation */}
        {recommended_action && (
          <div className="border-l-2 border-emerald-400/60 pl-2.5 text-[12px] text-zinc-300">
            <span className="font-semibold text-zinc-100">Khuyến nghị: </span>
            {recommended_action}
          </div>
        )}

        <SourcesAccordion
          sources={displaySources}
          label={`Nguồn đối chiếu (${displaySources.length})`}
        />
      </div>
    );
  }

  // 2. CONFLICT — Architectural 2-column comparison ledger (guaranteed distinct values)
  if (type === "conflict") {
    const { sourceA, sourceB } = pickConflictPair(sources);
    const statusMeta = issue ? getIssueStatusMeta(issue.status) : null;

    return (
      <div className="space-y-3 rounded-xl border border-white/[0.1] border-t-2 border-t-amber-400 bg-[#181b20] p-3.5 text-[13px] leading-[1.6] text-zinc-100">
        {/* Status header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>Thông tin chưa thống nhất</span>
          </div>
          {statusMeta && (
            <span className="text-[11px] font-medium text-zinc-400">
              {statusMeta.label}
            </span>
          )}
        </div>

        {/* Divided 2-column Source A vs Source B ledger */}
        {sourceA && sourceB && (
          <div className="grid grid-cols-1 divide-y divide-white/[0.08] overflow-hidden rounded-lg border border-white/[0.08] bg-[#13151a] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="p-2.5">
              <p className="text-[10.5px] font-medium text-zinc-400">
                Nguồn A
                {sourceA.page !== null &&
                !sourceA.title.toLowerCase().includes(`tr. ${sourceA.page}`) &&
                !sourceA.title.toLowerCase().includes(`trang ${sourceA.page}`)
                  ? ` · Trang ${sourceA.page}`
                  : ""}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-300">
                {sourceA.title}
              </p>
              <p className="mt-2 text-[12.5px] font-bold tabular-nums text-amber-300">
                {formatSourceValueVN(sourceA.value) ||
                  sourceA.excerpt.slice(0, 60)}
              </p>
            </div>

            <div className="p-2.5">
              <p className="text-[10.5px] font-medium text-zinc-400">
                Nguồn B
                {sourceB.page !== null &&
                !sourceB.title.toLowerCase().includes(`tr. ${sourceB.page}`) &&
                !sourceB.title.toLowerCase().includes(`trang ${sourceB.page}`)
                  ? ` · Trang ${sourceB.page}`
                  : ""}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-300">
                {sourceB.title}
              </p>
              <p className="mt-2 text-[12.5px] font-bold tabular-nums text-white">
                {formatSourceValueVN(sourceB.value) ||
                  sourceB.excerpt.slice(0, 60)}
              </p>
            </div>
          </div>
        )}

        {/* Explanation */}
        <div className="hustly-markdown text-[12.5px] text-zinc-300">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{answer}</ReactMarkdown>
        </div>

        {/* Quiet left-rule temporary recommendation */}
        {recommended_action && (
          <div className="border-l-2 border-amber-400/70 pl-2.5 text-[12px] text-zinc-300">
            <span className="font-semibold text-zinc-100">
              Khuyến nghị tạm thời:{" "}
            </span>
            {recommended_action}
          </div>
        )}

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5">
          <span className="text-[11px] tabular-nums text-zinc-400">
            {issue
              ? `${issue.unique_user_count} người bị ảnh hưởng · ${issue.follower_count} đang theo dõi`
              : "Chưa gửi xác minh tới BTC"}
          </span>

          {issue ? (
            <button
              type="button"
              disabled={isFollowingIssue}
              onClick={() => onFollowIssue(issue.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#111318] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {isFollowingIssue ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Bell className="h-3 w-3" />
              )}
              <span>Theo dõi xác minh</span>
            </button>
          ) : competition_id ? (
            <button
              type="button"
              disabled={isSubmittingIssue}
              onClick={() => onRequestVerification(message_id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#111318] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {isSubmittingIssue && (
                <Loader2 className="h-3 w-3 animate-spin" />
              )}
              <span>Yêu cầu BTC xác minh</span>
            </button>
          ) : null}
        </div>

        <SourcesAccordion
          sources={sources}
          label={`Trích dẫn nguồn (${sources.length})`}
        />
      </div>
    );
  }

  // 3. PENDING_VERIFICATION — Progress tracker, live count & join/follow CTA
  if (type === "pending_verification") {
    const status = issue?.status || "pending";
    const statusMeta = getIssueStatusMeta(status);
    const alreadyFollowing =
      isFollowing || answer.toLowerCase().includes("bạn đang theo dõi");

    return (
      <div className="space-y-3 rounded-xl border border-white/[0.1] border-t-2 border-t-sky-400 bg-[#181b20] p-3.5 text-[13px] leading-[1.6] text-zinc-100">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-400">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>{statusMeta.label}</span>
          </div>
          {issue && (
            <span className="text-[11px] font-semibold tabular-nums text-zinc-300">
              {issue.unique_user_count} người quan tâm
            </span>
          )}
        </div>

        <div className="hustly-markdown text-[12.5px] whitespace-pre-line text-zinc-200">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{answer}</ReactMarkdown>
        </div>

        {/* Flat 4-step verification progress track */}
        <VerificationStepper status={status} compact />

        {recommended_action && (
          <div className="border-l-2 border-zinc-500 pl-2.5 text-[12px] text-zinc-400">
            <span className="font-semibold text-zinc-200">Lưu ý tạm thời: </span>
            {recommended_action}
          </div>
        )}

        {issue && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5">
            <span className="text-[11px] tabular-nums text-zinc-400">
              {issue.follower_count} người đang theo dõi tiến trình
            </span>

            {alreadyFollowing ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                  <Check className="h-3 w-3" />
                  <span>Đang theo dõi</span>
                </span>
                <button
                  type="button"
                  disabled={isSubmittingIssue}
                  onClick={() => onRequestVerification(message_id)}
                  title="Đính kèm cách diễn đạt mới này vào yêu cầu đang mở"
                  className="rounded-lg border border-white/12 px-2 py-1 text-[10.5px] font-medium text-zinc-400 transition-colors hover:border-white/25 hover:text-zinc-200 disabled:opacity-40"
                >
                  {isSubmittingIssue ? "Đang gửi..." : "Đính kèm câu hỏi"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isFollowingIssue}
                onClick={() => onFollowIssue(issue.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#111318] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isFollowingIssue ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Bell className="h-3 w-3" />
                )}
                <span>Tham gia &amp; Theo dõi</span>
              </button>
            )}
          </div>
        )}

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
            {isRejected
              ? "BTC đã từ chối yêu cầu xác minh"
              : "Chưa đủ thông tin để xác nhận"}
          </span>
        </div>

        <div className="hustly-markdown text-[12.5px] text-zinc-300">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{answer}</ReactMarkdown>
        </div>

        {!isRejected && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5">
            {competition_id ? (
              <>
                <span className="text-[11px] text-zinc-400">
                  Chuyển vào AI Inbox của BTC
                </span>
                <button
                  type="button"
                  disabled={isSubmittingIssue}
                  onClick={() => onRequestVerification(message_id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#111318] transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {isSubmittingIssue && (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  )}
                  <span>Gửi yêu cầu xác minh tới BTC</span>
                </button>
              </>
            ) : (
              <span className="text-[11px] text-zinc-400">
                Chọn một cuộc thi ở tiêu đề phía trên để hỏi chi tiết hoặc gửi
                BTC.
              </span>
            )}
          </div>
        )}

        <SourcesAccordion
          sources={sources}
          label={`Tài liệu đã kiểm tra (${sources.length})`}
        />
      </div>
    );
  }

  // 5. ANSWERED — Grounded prose + clickable competition discovery links if returned
  const competitionSources = sources.filter((s) => s.type === "competition");
  const regularSources = sources.filter((s) => s.type !== "competition");

  return (
    <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#181b20] p-3.5 text-[13px] leading-[1.65] text-zinc-100">
      <div className="hustly-markdown whitespace-pre-line text-[13px] text-zinc-100">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{answer}</ReactMarkdown>
      </div>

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
                    onClick={() =>
                      onSelectCompetition(compSrc.id, compSrc.title)
                    }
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

      {recommended_action && (
        <div className="border-l-2 border-white/20 pl-2.5 text-[12px] text-zinc-400">
          {recommended_action}
        </div>
      )}

      <SourcesAccordion sources={regularSources} />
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
    <div className="space-y-2.5 rounded-xl border border-white/[0.1] border-t-2 border-t-rose-400 bg-[#1c1719] p-3.5 text-[13px] text-zinc-100">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-400">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        <span>Không thể gửi câu hỏi</span>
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
