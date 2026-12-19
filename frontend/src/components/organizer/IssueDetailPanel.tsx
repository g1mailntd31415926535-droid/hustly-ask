"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Eye,
  History,
  Loader2,
  MessageSquareQuote,
  PenLine,
  Send,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { DecisionOption, Issue } from "@/types/api";
import { formatDateTimeVN, formatRelativeTimeVN, formatSourceValueVN } from "@/lib/date";
import { cn, getIssueStatusMeta, getPriorityMeta, pickConflictPair } from "@/lib/utils";
import { ApiError } from "@/lib/api-client";
import { useMarkIssueUnderReview, useRejectIssue, useResolveIssue } from "@/hooks/use-api";
import { useToast } from "@/components/providers/ToastProvider";
import { EvidenceCard, describeSource } from "./EvidenceCard";
import { PublishConfirmModal } from "./PublishConfirmModal";

interface IssueDetailPanelProps {
  issue: Issue;
  competitionName: string;
}

const DRAFT_LIST_PREFIX = "Nháp để BTC";

function roundOf(scopeLabel?: string | null) {
  const m = scopeLabel?.match(/\(([^)]+)\)\s*$/);
  return m ? m[1] : null;
}

function Disclosure({
  icon,
  title,
  children,
  defaultOpen = false,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details open={defaultOpen} className="group rounded-xl border border-white/10 bg-[#14171f]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-zinc-200 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-blue-400/50">
        <span className="flex items-center gap-2">
          {icon}
          {title}
        </span>
        <ChevronDown className="h-4 w-4 text-zinc-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}

export function IssueDetailPanel({ issue, competitionName }: IssueDetailPanelProps) {
  const { pushToast } = useToast();
  const markUnderReview = useMarkIssueUnderReview();
  const resolveIssue = useResolveIssue();
  const rejectIssue = useRejectIssue();

  const options = useMemo(() => issue.decision_options ?? [], [issue.decision_options]);
  // Older issues (created before structured options) keep the previous behaviour.
  const legacy = options.length === 0;

  const [optionId, setOptionId] = useState<string | null>(null);
  const [draft, setDraft] = useState(legacy ? issue.suggested_answer || "" : "");
  const [dirty, setDirty] = useState(false);
  const [basisIds, setBasisIds] = useState<string[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const responseRef = useRef<HTMLElement>(null);

  // Reset only when another issue is selected: the 5 s poll never touches the draft.
  useEffect(() => {
    setOptionId(null);
    setDraft(legacy ? issue.suggested_answer || "" : "");
    setDirty(false);
    setBasisIds([]);
    setConfirmOpen(false);
    setShowReject(false);
    setRejectReason("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issue.id]);

  const statusMeta = getIssueStatusMeta(issue.status);
  const priorityMeta = getPriorityMeta(issue.priority);
  const isClosed = issue.status === "resolved" || issue.status === "rejected";
  const roundName = roundOf(issue.scope_label);

  const { sourceA, sourceB, additional } = useMemo(
    () => pickConflictPair(issue.sources),
    [issue.sources]
  );
  const sameValue =
    !!sourceA &&
    !!sourceB &&
    formatSourceValueVN(sourceA.value).toLowerCase() === formatSourceValueVN(sourceB.value).toLowerCase();

  const chosen: DecisionOption | undefined = options.find((o) => o.id === optionId);
  const basis = issue.sources.filter((s) => basisIds.includes(s.id));
  const closedBasis = issue.sources.filter((s) => (issue.decision_basis_ids ?? []).includes(s.id));

  const choose = (o: DecisionOption) => {
    setOptionId(o.id);
    setBasisIds(o.source_ids);
    if (o.draft) {
      setDraft(o.draft);
      setDirty(false);
    } else if (!dirty) {
      setDraft("");
    }
  };

  const stage = isClosed
    ? issue.status === "resolved"
      ? { label: "BTC đã xác nhận", cls: "bg-emerald-500/15 text-emerald-200" }
      : { label: "Đã từ chối", cls: "bg-rose-500/15 text-rose-200" }
    : optionId || (legacy && draft)
      ? { label: dirty ? "BTC đang soạn" : "Bản nháp từ phương án đã chọn", cls: "bg-blue-500/15 text-blue-200" }
      : { label: "Chờ BTC chọn phương án", cls: "bg-white/10 text-zinc-300" };

  const trimmed = draft.trim();
  const blockReason = !trimmed
    ? legacy
      ? "Nhập câu trả lời chính thức"
      : optionId
        ? "Nhập nội dung kết luận"
        : "Chọn một phương án trước"
    : trimmed.startsWith(DRAFT_LIST_PREFIX)
      ? "Bản nháp vẫn liệt kê các phương án: chọn một kết luận và sửa trước khi duyệt"
      : !legacy && !optionId
        ? "Chọn một phương án trước"
        : null;

  const handleMarkUnderReview = async () => {
    try {
      await markUnderReview.mutateAsync(issue.id);
      pushToast({ tone: "info", title: "Đã chuyển sang Đang xem xét", description: "Thí sinh theo dõi thấy trạng thái mới trong Hustly Ask." });
    } catch (err) {
      pushToast({ tone: "error", title: "Không thể cập nhật trạng thái", description: err instanceof ApiError ? err.message : "Vui lòng thử lại." });
    }
  };

  const handleConfirmPublish = async () => {
    try {
      await resolveIssue.mutateAsync({
        issueId: issue.id,
        body: { official_answer: trimmed, source_ids: basisIds, option_id: legacy ? null : optionId },
      });
      setConfirmOpen(false);
      pushToast({
        tone: "success",
        title: "Đã công bố kết luận",
        description: `Đã gửi tới ${issue.follower_count} người theo dõi trong lượt demo này và đồng bộ vào Hustly Ask.`,
      });
    } catch (err) {
      pushToast({ tone: "error", title: "Công bố thất bại", description: err instanceof ApiError ? err.message : "Vui lòng thử lại." });
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      pushToast({ tone: "error", title: "Thiếu lý do từ chối", description: "Nhập lý do để phản hồi thí sinh." });
      return;
    }
    try {
      await rejectIssue.mutateAsync({ issueId: issue.id, body: { reason: rejectReason.trim() } });
      setShowReject(false);
      setRejectReason("");
      pushToast({ tone: "info", title: "Đã từ chối yêu cầu", description: "Người theo dõi nhận lý do từ chối." });
    } catch (err) {
      pushToast({ tone: "error", title: "Không thể từ chối yêu cầu", description: err instanceof ApiError ? err.message : "Vui lòng thử lại." });
    }
  };

  const activity = issue.activity ?? [];

  return (
    <div className="rounded-2xl border border-border bg-card">
      <div className="space-y-5 p-5 sm:p-6">
        {/* Title, context, counts */}
        <header>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-zinc-400">
            <span className="font-semibold text-zinc-200">{competitionName}</span>
            {roundName && (
              <>
                <span aria-hidden="true">·</span>
                <span>Vòng {roundName}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span className={cn("h-2 w-2 rounded-full", priorityMeta.dotClass)} />
              {priorityMeta.label}
            </span>
            <span className={cn("ml-auto rounded-full border px-2.5 py-0.5 text-xs font-semibold", statusMeta.badgeClass)}>
              {statusMeta.label}
            </span>
          </div>
          <h2 className="mt-2 text-xl font-bold leading-snug text-white">{issue.title}</h2>
          <p className="mt-1.5 text-[13px] text-zinc-400">
            <span className="font-semibold text-zinc-100">{issue.unique_user_count} người phản ánh</span>
            {" · "}
            <span className="font-semibold text-zinc-100">{issue.follower_count} người theo dõi</span>
            {" · "}
            cập nhật {formatRelativeTimeVN(issue.updated_at)}
          </p>
        </header>

        {/* AI summary + what BTC must decide */}
        <section className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="rounded-xl border border-white/10 bg-[#14171f] p-4">
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              Tóm tắt của AI
            </p>
            <p className="text-[15px] leading-relaxed text-zinc-200">{issue.summary}</p>
          </div>
          <div className="rounded-xl border border-amber-400/30 bg-amber-400/[0.06] p-4">
            <p className="mb-1.5 text-xs font-semibold text-amber-300">BTC cần quyết định</p>
            <p className="text-[16px] font-semibold leading-snug text-white">
              {issue.decision_brief || "Chốt câu trả lời chính thức cho nhóm câu hỏi này."}
            </p>
            {issue.scope_label && (
              <p className="mt-2 text-xs text-zinc-400">Phạm vi áp dụng: {issue.scope_label}</p>
            )}
          </div>
        </section>

        {/* Evidence A / B */}
        <section aria-label="Bằng chứng nguồn">
          {issue.sources.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#14171f] p-4 text-sm text-zinc-400">
              Không có nguồn nào trong dữ liệu nói về nội dung này. BTC trả lời trực tiếp ở phần phản hồi.
            </div>
          ) : (
            <>
              <div className={cn("grid gap-3", sourceB && "md:grid-cols-2")}>
                {sourceA && <EvidenceCard src={sourceA} letter={sourceB ? "A" : undefined} tone="a" />}
                {sourceB && <EvidenceCard src={sourceB} letter="B" tone="b" />}
              </div>
              {!sourceB && (
                <p className="mt-2 text-xs text-zinc-500">Chỉ có một nguồn liên quan; không có nguồn đối chiếu.</p>
              )}
              {sameValue && (
                <p className="mt-2 text-xs text-zinc-500">Hai nguồn ghi cùng một giá trị.</p>
              )}
              {additional.length > 0 && (
                <div className="mt-3">
                  <Disclosure
                    icon={<Eye className="h-4 w-4 text-zinc-400" />}
                    title={`Nguồn bổ sung (${additional.length})`}
                  >
                    <div className="grid gap-3 md:grid-cols-2">
                      {additional.map((s) => (
                        <EvidenceCard key={s.id} src={s} />
                      ))}
                    </div>
                  </Disclosure>
                </div>
              )}
            </>
          )}
        </section>

        {/* Options → draft → preview */}
        <section ref={responseRef} id="issue-response" className="scroll-mt-32 rounded-xl border border-white/12 bg-[#13161e] p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-[15px] font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              {issue.status === "rejected" ? "Lý do từ chối" : isClosed ? "Kết luận của BTC" : "Phương án xử lý và phản hồi"}
            </h3>
            <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", stage.cls)}>{stage.label}</span>
          </div>

          {isClosed ? (
            <div className="space-y-3">
              <p className="whitespace-pre-line rounded-lg border border-white/10 bg-[#0f1117] p-3.5 text-[15px] leading-relaxed text-zinc-100">
                {issue.official_answer}
              </p>
              {issue.status === "resolved" && (
                <>
                  <p className="text-[13px] text-zinc-400">
                    Căn cứ BTC chọn:{" "}
                    {closedBasis.length
                      ? closedBasis.map((s) => { const d = describeSource(s); return `${d.name} · ${d.location}`; }).join("; ")
                      : "không đính kèm nguồn"}
                  </p>
                  <p className="flex items-center gap-1.5 text-[13px] text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    Công bố {issue.resolved_at ? formatDateTimeVN(issue.resolved_at) : ""} · đã gửi tới {issue.follower_count} người theo dõi và đồng bộ vào Hustly Ask.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {!legacy && (
                <fieldset>
                  <legend className="mb-2 flex items-center gap-2 text-[13px] text-zinc-400">
                    <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-xs font-medium text-indigo-200">AI đề xuất</span>
                    Các phương án dựng từ giá trị mà từng nguồn ghi.{optionId ? " BTC chọn một phương án, AI không tự duyệt." : " Chưa phương án nào được chọn."}
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {options.map((o) => {
                      const on = o.id === optionId;
                      return (
                        <label
                          key={o.id}
                          className={cn(
                            "flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 transition-colors focus-within:ring-2 focus-within:ring-blue-400/50",
                            on ? "border-emerald-400/60 bg-emerald-500/[0.08]" : "border-white/12 hover:border-white/25 hover:bg-white/[0.03]"
                          )}
                        >
                          <input
                            type="radio"
                            name={`option-${issue.id}`}
                            checked={on}
                            onChange={() => choose(o)}
                            className="mt-1 h-4 w-4 accent-emerald-500"
                          />
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 text-[14px] font-semibold text-white">
                              {o.id === "custom" && <PenLine className="h-3.5 w-3.5 text-zinc-400" />}
                              {o.id === "custom" ? o.label : formatSourceValueVN(o.label)}
                            </span>
                            {o.detail && <span className="mt-0.5 block text-xs text-zinc-400">{o.detail}</span>}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              {(legacy || optionId) && (
                <div>
                  <label htmlFor="official-answer-editor" className="mb-1.5 block text-[13px] font-medium text-zinc-300">
                    Nội dung thí sinh sẽ nhận
                  </label>
                  <textarea
                    id="official-answer-editor"
                    rows={4}
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Viết kết luận chính thức, đúng phạm vi câu hỏi…"
                    className="w-full rounded-lg border border-white/14 bg-[#0f1117] p-3 text-[15px] leading-relaxed text-white outline-none placeholder:text-zinc-500 focus:border-emerald-400/60"
                  />
                  <p className="mt-1 text-xs text-zinc-500">
                    {chosen?.draft && !dirty
                      ? "Bản nháp tạo từ phương án đã chọn. Sửa lại nếu cần trước khi xem trước."
                      : "Không chèn email, số điện thoại hay dữ liệu cá nhân. Cập nhật tự động không ghi đè nội dung đang soạn."}
                  </p>
                </div>
              )}

              {(legacy || optionId) && issue.sources.length > 0 && (
                <fieldset>
                  <legend className="mb-1.5 text-[13px] font-medium text-zinc-300">
                    Căn cứ BTC chọn cho quyết định
                    <span className="ml-1 font-normal text-zinc-500">(khác với các nguồn dùng để phát hiện mâu thuẫn)</span>
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {issue.sources.map((s) => {
                      const on = basisIds.includes(s.id);
                      const d = describeSource(s);
                      return (
                        <label
                          key={s.id}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[13px] transition-colors focus-within:ring-2 focus-within:ring-blue-400/50",
                            on ? "border-emerald-400/50 bg-emerald-500/[0.08] text-emerald-100" : "border-white/12 text-zinc-300 hover:border-white/25"
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() =>
                              setBasisIds((prev) => (on ? prev.filter((x) => x !== s.id) : [...prev, s.id]))
                            }
                            className="h-3.5 w-3.5 accent-emerald-500"
                          />
                          {d.name} · {d.location}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              {showReject && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-3.5">
                  <label htmlFor="reject-reason-input" className="text-[13px] font-semibold text-rose-200">
                    Lý do từ chối (gửi tới người theo dõi)
                  </label>
                  <textarea
                    id="reject-reason-input"
                    rows={2}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Ví dụ: câu hỏi không thuộc phạm vi cuộc thi…"
                    className="mt-2 w-full rounded-lg border border-rose-500/30 bg-black/30 p-2.5 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-rose-400"
                  />
                  <div className="mt-2 flex justify-end gap-2">
                    <button type="button" onClick={() => setShowReject(false)} className="rounded-lg border border-white/15 px-3 py-1.5 text-[13px] font-medium text-zinc-300 hover:bg-white/10">
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={rejectIssue.isPending}
                      onClick={() => void handleReject()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      {rejectIssue.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Xác nhận từ chối
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Secondary information */}
        <div className="space-y-2.5">
          <Disclosure
            icon={<MessageSquareQuote className="h-4 w-4 text-blue-300" />}
            title={`Câu hỏi gốc đã ẩn danh (${issue.related_questions.length})`}
          >
            <ol className="space-y-2">
              {issue.related_questions.map((q, i) => (
                <li key={`${i}-${q.slice(0, 12)}`} className="flex gap-2.5 rounded-lg bg-white/[0.03] px-3 py-2 text-sm leading-relaxed text-zinc-200">
                  <span className="shrink-0 text-xs font-semibold text-zinc-500">#{i + 1}</span>
                  <span>{q}</span>
                </li>
              ))}
            </ol>
          </Disclosure>
          <Disclosure icon={<History className="h-4 w-4 text-zinc-400" />} title="Lịch sử xử lý">
            {activity.length === 0 ? (
              <p className="text-sm text-zinc-400">Tạo lúc {formatDateTimeVN(issue.created_at)}.</p>
            ) : (
              <ol className="space-y-2 border-l border-white/12 pl-4">
                {activity.map((a, i) => (
                  <li key={i} className="relative text-sm">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-zinc-400 ring-2 ring-[#14171f]" />
                    <span className="text-zinc-100">{a.label}</span>
                    <span className="text-zinc-500"> · {a.actor} · {formatDateTimeVN(a.at)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Disclosure>
        </div>
      </div>

      {/* Always-reachable action bar */}
      {!isClosed && (
        <div className="sticky bottom-0 z-10 flex items-center gap-2 rounded-b-2xl border-t border-white/10 bg-[#171a21]/95 px-3 py-3 backdrop-blur sm:px-6">
          <p className="mr-auto hidden min-w-0 truncate text-[13px] text-zinc-400 sm:block">
            {chosen ? (
              <>
                Đã chọn: <span className="font-medium text-zinc-100">{chosen.id === "custom" ? chosen.label : formatSourceValueVN(chosen.label)}</span>
              </>
            ) : blockReason ? (
              blockReason
            ) : (
              "Sẵn sàng xem trước"
            )}
          </p>
          {issue.status === "pending" && (
            <button
              type="button"
              disabled={markUnderReview.isPending}
              onClick={() => void handleMarkUnderReview()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 px-3 py-2 text-[13px] font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-50"
            >
              {markUnderReview.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
              <span className="sm:hidden">Xem xét</span>
              <span className="hidden sm:inline">Đang xem xét</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowReject((v) => !v);
              responseRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-500/35 px-3 py-2 text-[13px] font-medium text-rose-200 hover:bg-rose-500/10"
          >
            <XCircle className="h-3.5 w-3.5" />
            Từ chối
          </button>
          <button
            type="button"
            disabled={!!blockReason}
            title={blockReason ?? undefined}
            onClick={() => setConfirmOpen(true)}
            className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-3 py-2 text-[13px] font-semibold text-zinc-950 sm:ml-0 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="sm:hidden">Xem trước</span>
            <span className="hidden sm:inline">Xem trước thông báo</span>
          </button>
          {!optionId && !legacy && (
            <button
              type="button"
              onClick={() => responseRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="hidden text-[13px] font-medium text-blue-300 hover:text-blue-200 lg:inline"
            >
              Đến phần phương án
            </button>
          )}
        </div>
      )}

      <PublishConfirmModal
        open={confirmOpen}
        issue={issue}
        officialAnswer={trimmed}
        selectedSources={basis}
        detectionSources={issue.sources}
        decisionLabel={chosen ? (chosen.id === "custom" ? "Phương án khác (BTC tự nhập)" : formatSourceValueVN(chosen.label)) : null}
        roundName={roundName}
        isPublishing={resolveIssue.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void handleConfirmPublish()}
      />
    </div>
  );
}
