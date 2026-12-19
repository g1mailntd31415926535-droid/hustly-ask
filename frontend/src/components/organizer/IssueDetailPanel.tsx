"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  History,
  Loader2,
  MessageSquareQuote,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";
import type { Issue } from "@/types/api";
import { formatDateTimeVN, formatSourceValueVN } from "@/lib/date";
import {
  cn,
  formatCategoryLabel,
  getIssueStatusMeta,
  getPriorityMeta,
  pickConflictPair,
} from "@/lib/utils";
import { ApiError } from "@/lib/api-client";
import {
  useMarkIssueUnderReview,
  useRejectIssue,
  useResolveIssue,
} from "@/hooks/use-api";
import { useToast } from "@/components/providers/ToastProvider";
import { VerificationStepper } from "@/components/assistant/VerificationStepper";
import { PublishConfirmModal } from "./PublishConfirmModal";

interface IssueDetailPanelProps {
  issue: Issue;
  competitionName: string;
}

export function IssueDetailPanel({
  issue,
  competitionName,
}: IssueDetailPanelProps) {
  const { pushToast } = useToast();
  const markUnderReview = useMarkIssueUnderReview();
  const resolveIssue = useResolveIssue();
  const rejectIssue = useRejectIssue();

  const [draftAnswer, setDraftAnswer] = useState(
    issue.suggested_answer || ""
  );
  // Once the organizer types, polling must never overwrite the draft.
  const [draftDirty, setDraftDirty] = useState(false);
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>(
    issue.sources.map((s) => s.id)
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [showQuestions, setShowQuestions] = useState(false);

  // Reset editor state ONLY when a different issue is selected. Poll refreshes
  // of the same issue (new array identities every 5 s) leave the draft alone.
  const sourceIdsKey = issue.sources.map((s) => s.id).join("|");
  useEffect(() => {
    setDraftAnswer(issue.suggested_answer || "");
    setDraftDirty(false);
    setSelectedSourceIds(sourceIdsKey ? sourceIdsKey.split("|") : []);
    setConfirmOpen(false);
    setShowRejectBox(false);
    setRejectReason("");
    setShowQuestions(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issue.id]);

  // A suggestion that arrives later fills the box only if nothing was typed.
  useEffect(() => {
    if (!draftDirty && issue.suggested_answer) {
      setDraftAnswer(issue.suggested_answer);
    }
  }, [issue.suggested_answer, draftDirty]);

  const statusMeta = getIssueStatusMeta(issue.status);
  const priorityMeta = getPriorityMeta(issue.priority);

  const {
    sourceA,
    sourceB,
    additional: extraSources,
  } = useMemo(() => pickConflictPair(issue.sources), [issue.sources]);

  const selectedSources = useMemo(
    () => issue.sources.filter((s) => selectedSourceIds.includes(s.id)),
    [issue.sources, selectedSourceIds]
  );

  const toggleSourceId = (id: string) => {
    setSelectedSourceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleMarkUnderReview = async () => {
    try {
      await markUnderReview.mutateAsync(issue.id);
      pushToast({
        tone: "info",
        title: "Đã chuyển sang Đang xem xét",
        description:
          "Trạng thái trên trợ lý AI của thí sinh đã được cập nhật tự động.",
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Không thể cập nhật trạng thái",
        description:
          err instanceof ApiError ? err.message : "Vui lòng thử lại.",
      });
    }
  };

  const handleConfirmPublish = async () => {
    try {
      await resolveIssue.mutateAsync({
        issueId: issue.id,
        body: {
          official_answer: draftAnswer.trim(),
          source_ids: selectedSourceIds,
        },
      });
      setConfirmOpen(false);
      pushToast({
        tone: "success",
        title: "Đã công bố câu trả lời chính thức",
        description: `Thông báo đã gửi tới ${issue.follower_count} thí sinh đang theo dõi và đồng bộ vào Hustly Ask AI.`,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Công bố thất bại",
        description:
          err instanceof ApiError ? err.message : "Vui lòng thử lại.",
      });
    }
  };

  const handleSubmitReject = async () => {
    if (!rejectReason.trim()) {
      pushToast({
        tone: "error",
        title: "Thiếu lý do từ chối",
        description: "Vui lòng nhập lý do rõ ràng để phản hồi thí sinh.",
      });
      return;
    }
    try {
      await rejectIssue.mutateAsync({
        issueId: issue.id,
        body: { reason: rejectReason.trim() },
      });
      setShowRejectBox(false);
      setRejectReason("");
      pushToast({
        tone: "info",
        title: "Đã từ chối yêu cầu xác minh",
        description: "Lý do từ chối đã được lưu lại trong lịch sử.",
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Không thể từ chối yêu cầu",
        description:
          err instanceof ApiError ? err.message : "Vui lòng thử lại.",
      });
    }
  };

  // Build chronological activity history from real API timestamps
  const activityLog = useMemo(() => {
    const entries: { time: string; title: string; detail: string; tone: string }[] = [
      {
        time: issue.created_at,
        title: "AI phát hiện & tạo yêu cầu xác minh",
        detail: `Gom nhóm câu hỏi thuộc danh mục ${issue.category} trên ${competitionName}.`,
        tone: "amber",
      },
    ];

    if (issue.message_count > 1 || issue.unique_user_count > 1) {
      entries.push({
        time: issue.updated_at,
        title: `Cập nhật gom nhóm: ${issue.unique_user_count} thí sinh duy nhất`,
        detail: `Tổng cộng ${issue.message_count} tin nhắn liên quan và ${issue.follower_count} người theo dõi tiến trình.`,
        tone: "blue",
      });
    }

    if (issue.status === "under_review") {
      entries.push({
        time: issue.updated_at,
        title: "BTC đánh dấu Đang xem xét",
        detail: "Ban Tổ Chức đang đối chiếu tài liệu nguồn trước khi công bố.",
        tone: "blue",
      });
    }

    if (issue.status === "resolved" && issue.resolved_at) {
      entries.push({
        time: issue.resolved_at,
        title: "BTC đã công bố câu trả lời chính thức",
        detail: `Thông báo xác minh đã phát tới ${issue.follower_count} thí sinh và cập nhật tri thức AI.`,
        tone: "emerald",
      });
    }

    if (issue.status === "rejected") {
      entries.push({
        time: issue.updated_at,
        title: "BTC đã từ chối yêu cầu xác minh",
        detail: issue.official_answer || "Yêu cầu không hợp lệ.",
        tone: "rose",
      });
    }

    return entries;
  }, [issue, competitionName]);

  const isClosed = issue.status === "resolved" || issue.status === "rejected";

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
      {/* Header */}
      <div className="border-b border-white/10 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-white/12 bg-white/[0.06] px-2.5 py-0.5 text-xs font-bold text-white">
            {competitionName}
          </span>
          <span className="rounded-md bg-white/[0.06] px-2.5 py-0.5 text-xs font-medium text-zinc-300">
            {formatCategoryLabel(issue.category)}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
              priorityMeta.badgeClass
            )}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", priorityMeta.dotClass)} />
            {priorityMeta.label}
          </span>
          <span
            className={cn(
              "ml-auto rounded-full border px-3 py-0.5 text-xs font-bold",
              statusMeta.badgeClass
            )}
          >
            {statusMeta.label}
          </span>
        </div>

        <h2 className="mt-3 text-lg font-extrabold leading-snug text-white sm:text-xl">
          {issue.title}
        </h2>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-white">
            <Users className="h-3.5 w-3.5 text-zinc-400" />
            {issue.unique_user_count} người hỏi
          </span>
          <span className="text-zinc-300">
            {issue.question_count ?? issue.message_count} câu đã chuyển
          </span>
          <span className="text-amber-300">
            {issue.follower_count} người theo dõi sẽ nhận thông báo
          </span>
          {issue.scope_label && (
            <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-zinc-300">
              Phạm vi: {issue.scope_label}
            </span>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-zinc-500" />
            Phát hiện: {formatDateTimeVN(issue.created_at)}
          </span>
          <span>Cập nhật gần nhất: {formatDateTimeVN(issue.updated_at)}</span>
        </div>

        <div className="mt-4">
          <VerificationStepper status={issue.status} />
        </div>
      </div>

      {/* 1. What the organizer has to decide */}
      <section className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-4">
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span>1. BTC cần quyết định</span>
        </div>
        <p className="text-sm leading-relaxed text-zinc-100">
          {issue.decision_brief || issue.summary}
        </p>
      </section>

      {/* 3, 4, 5. Source A vs Source B + Additional Sources */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-300">
            <FileText className="h-3.5 w-3.5 text-amber-400" />
            <span>2. Bằng chứng A/B ({issue.sources.length})</span>
          </div>
          <span className="text-[11px] text-zinc-500">
            Chọn nguồn để đính kèm khi công bố
          </span>
        </div>

        {issue.sources.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#14171f] p-4 text-xs text-zinc-400">
            Chưa có tài liệu nguồn cụ thể — đây là câu hỏi mới chưa có trong tài liệu.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {sourceA && (
                <label
                  className={cn(
                    "flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition-colors",
                    selectedSourceIds.includes(sourceA.id)
                      ? "border-amber-400/50 bg-amber-950/20"
                      : "border-white/10 bg-[#14171f] hover:border-white/20"
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-300">
                        Nguồn A
                      </span>
                      <input
                        type="checkbox"
                        checked={selectedSourceIds.includes(sourceA.id)}
                        onChange={() => toggleSourceId(sourceA.id)}
                        className="h-4 w-4 accent-emerald-500"
                      />
                    </div>
                    <p className="mt-2 text-sm font-bold text-white">
                      {sourceA.title}
                      {sourceA.page !== null ? ` (Trang ${sourceA.page})` : ""}
                    </p>
                    {sourceA.value && (
                      <div className="mt-2 inline-flex rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-extrabold text-amber-200">
                        {formatSourceValueVN(sourceA.value)}
                      </div>
                    )}
                    <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                      &ldquo;{sourceA.excerpt}&rdquo;
                    </p>
                  </div>
                  {sourceA.updated_at && (
                    <p className="mt-3 text-[10px] text-zinc-500">
                      Cập nhật: {formatDateTimeVN(sourceA.updated_at)}
                    </p>
                  )}
                </label>
              )}

              {sourceB && (
                <label
                  className={cn(
                    "flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition-colors",
                    selectedSourceIds.includes(sourceB.id)
                      ? "border-sky-400/50 bg-sky-950/20"
                      : "border-white/10 bg-[#14171f] hover:border-white/20"
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase text-sky-300">
                        Nguồn B
                      </span>
                      <input
                        type="checkbox"
                        checked={selectedSourceIds.includes(sourceB.id)}
                        onChange={() => toggleSourceId(sourceB.id)}
                        className="h-4 w-4 accent-emerald-500"
                      />
                    </div>
                    <p className="mt-2 text-sm font-bold text-white">
                      {sourceB.title}
                      {sourceB.page !== null ? ` (Trang ${sourceB.page})` : ""}
                    </p>
                    {sourceB.value && (
                      <div className="mt-2 inline-flex rounded-lg bg-sky-500/15 px-2.5 py-1 text-xs font-extrabold text-sky-200">
                        {formatSourceValueVN(sourceB.value)}
                      </div>
                    )}
                    <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                      &ldquo;{sourceB.excerpt}&rdquo;
                    </p>
                  </div>
                  {sourceB.updated_at && (
                    <p className="mt-3 text-[10px] text-zinc-500">
                      Cập nhật: {formatDateTimeVN(sourceB.updated_at)}
                    </p>
                  )}
                </label>
              )}
            </div>

            {/* Additional Relevant Sources */}
            {extraSources.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-zinc-400">
                  Nguồn bổ sung liên quan ({extraSources.length})
                </p>
                {extraSources.map((src) => (
                  <label
                    key={src.id}
                    className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-[#14171f] p-3 transition-colors hover:border-white/20"
                  >
                    <input
                      type="checkbox"
                      checked={selectedSourceIds.includes(src.id)}
                      onChange={() => toggleSourceId(src.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white">
                          {src.title}
                        </span>
                        {src.value && (
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-200">
                            {formatSourceValueVN(src.value)}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-zinc-400">
                        &ldquo;{src.excerpt}&rdquo;
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {/* 8. Editable Official Response + 9. Verification Actions */}
      <section className="rounded-xl border border-white/15 bg-[#13161e] p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <label
            htmlFor="official-answer-editor"
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>
              {issue.status === "resolved"
                ? "Câu trả lời chính thức đã công bố"
                : "3. Câu trả lời của BTC (sửa trước khi duyệt)"}
            </span>
          </label>
          {issue.status === "resolved" && issue.resolved_at && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Đã công bố · {formatDateTimeVN(issue.resolved_at)}
            </span>
          )}
        </div>

        <textarea
          id="official-answer-editor"
          rows={4}
          value={isClosed ? issue.official_answer || draftAnswer : draftAnswer}
          onChange={(e) => {
            setDraftAnswer(e.target.value);
            setDraftDirty(true);
          }}
          disabled={isClosed}
          placeholder="Nhập câu trả lời chính thức từ Ban Tổ Chức để gửi tới các thí sinh..."
          className="w-full rounded-xl border border-white/14 bg-[#0f1117] p-3 text-sm leading-relaxed text-white outline-none placeholder:text-zinc-500 focus:border-emerald-400/60 disabled:opacity-75"
        />
        {!isClosed && (
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
            <span>
              {issue.suggested_answer
                ? draftDirty
                  ? "Bạn đã sửa bản nháp — cập nhật tự động sẽ không ghi đè."
                  : "Đã điền sẵn gợi ý ngắn từ nguồn hợp lệ. Hãy đọc và sửa trước khi duyệt."
                : "Chưa có gợi ý từ nguồn — BTC tự soạn câu trả lời."}
            </span>
            {issue.suggested_answer && draftDirty && (
              <button
                type="button"
                onClick={() => {
                  setDraftAnswer(issue.suggested_answer || "");
                  setDraftDirty(false);
                }}
                className="font-semibold text-indigo-300 hover:text-indigo-200"
              >
                Khôi phục gợi ý
              </button>
            )}
          </div>
        )}
        {!isClosed && (
          <p className="mt-1 text-[11px] text-zinc-500">
            Chỉ trả lời đúng phạm vi
            {issue.scope_label ? ` “${issue.scope_label}”` : " của nhóm câu hỏi này"}
            . Không chèn email, số điện thoại hay dữ liệu cá nhân.
          </p>
        )}

        {!isClosed ? (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {issue.status === "pending" && (
                <button
                  type="button"
                  disabled={markUnderReview.isPending}
                  onClick={() => void handleMarkUnderReview()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-400/40 bg-blue-500/15 px-3.5 py-2 text-xs font-bold text-blue-200 transition-colors hover:bg-blue-500/25 disabled:opacity-50"
                >
                  {markUnderReview.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  <span>Đánh dấu đang xem xét</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowRejectBox((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>Từ chối yêu cầu</span>
              </button>
            </div>

            <button
              type="button"
              disabled={
                !draftAnswer.trim() ||
                draftAnswer.trim().startsWith("Nháp để BTC")
              }
              title={
                draftAnswer.trim().startsWith("Nháp để BTC")
                  ? "Chọn một kết luận và sửa bản nháp trước khi duyệt"
                  : undefined
              }
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                Xem trước &amp; duyệt ({issue.follower_count} người nhận)
              </span>
            </button>
          </div>
        ) : (
          <div className="mt-3 flex items-center gap-2 text-xs text-zinc-400">
            <Bell className="h-3.5 w-3.5 text-emerald-400" />
            <span>
              {issue.status === "resolved"
                ? `Đã gửi thông báo chính thức tới ${issue.follower_count} người theo dõi và đồng bộ vào Hustly Ask.`
                : "Yêu cầu này đã được đóng."}
            </span>
          </div>
        )}

        {/* Inline Reject Reason Panel */}
        {showRejectBox && !isClosed && (
          <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-950/20 p-3.5">
            <label
              htmlFor="reject-reason-input"
              className="text-xs font-bold text-rose-200"
            >
              Lý do từ chối yêu cầu xác minh
            </label>
            <textarea
              id="reject-reason-input"
              rows={2}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ví dụ: Câu hỏi trùng lặp hoặc không thuộc phạm vi cuộc thi..."
              className="mt-2 w-full rounded-lg border border-rose-500/30 bg-black/30 p-2.5 text-xs text-white outline-none placeholder:text-zinc-500 focus:border-rose-400"
            />
            <div className="mt-2.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRejectBox(false)}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/10"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={rejectIssue.isPending}
                onClick={() => void handleSubmitReject()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                {rejectIssue.isPending && (
                  <Loader2 className="h-3 w-3 animate-spin" />
                )}
                <span>Xác nhận từ chối</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 4. Original questions (expand on demand) */}
      <section className="rounded-xl border border-white/10 bg-[#14171f] p-4">
        <button
          type="button"
          onClick={() => setShowQuestions((v) => !v)}
          aria-expanded={showQuestions}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-300">
            <MessageSquareQuote className="h-3.5 w-3.5 text-blue-400" />
            <span>
              4. Nguyên văn câu hỏi đã ẩn danh ({issue.related_questions.length})
            </span>
          </span>
          <span className="text-[11px] font-semibold text-zinc-400">
            {showQuestions ? "Thu gọn" : "Xem nguyên văn"}
          </span>
        </button>
        {showQuestions && (
          <div className="mt-2.5 space-y-2">
            {issue.related_questions.map((q, idx) => (
              <div
                key={`${idx}-${q.slice(0, 16)}`}
                className="flex items-start gap-2.5 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-xs text-zinc-200"
              >
                <span className="mt-0.5 shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-zinc-300">
                  #{idx + 1}
                </span>
                <p className="leading-relaxed">&ldquo;{q}&rdquo;</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. AI summary (context, not the decision) */}
      <section className="rounded-xl border border-white/10 bg-[#14171f] p-4">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-300">
          <Sparkles className="h-3.5 w-3.5" />
          <span>5. Bối cảnh do AI tóm tắt</span>
        </div>
        <p className="text-sm leading-relaxed text-zinc-300">{issue.summary}</p>
      </section>

      {/* 10. Activity History */}
      <section className="rounded-xl border border-white/10 bg-[#14171f] p-4">
        <div className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-300">
          <History className="h-3.5 w-3.5 text-zinc-400" />
          <span>6. Lịch sử xử lý</span>
        </div>
        <ol className="space-y-3 border-l border-white/12 pl-4">
          {activityLog.map((ev, i) => (
            <li key={i} className="relative text-xs">
              <span
                className={cn(
                  "absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-[#14171f]",
                  ev.tone === "emerald" && "bg-emerald-400",
                  ev.tone === "amber" && "bg-amber-400",
                  ev.tone === "rose" && "bg-rose-400",
                  ev.tone === "blue" && "bg-blue-400"
                )}
              />
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-zinc-100">{ev.title}</p>
                <span className="text-[10px] text-zinc-500">
                  {formatDateTimeVN(ev.time)}
                </span>
              </div>
              <p className="mt-0.5 text-zinc-400">{ev.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Publish Confirmation Modal */}
      <PublishConfirmModal
        open={confirmOpen}
        issue={issue}
        officialAnswer={draftAnswer.trim()}
        selectedSources={selectedSources}
        isPublishing={resolveIssue.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void handleConfirmPublish()}
      />
    </div>
  );
}
