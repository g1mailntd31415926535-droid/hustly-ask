"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Loader2, Send, ShieldCheck, Users, X } from "lucide-react";
import type { Issue, Source } from "@/types/api";

interface PublishConfirmModalProps {
  open: boolean;
  issue: Issue;
  officialAnswer: string;
  selectedSources: Source[];
  isPublishing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function PublishConfirmModal({
  open,
  issue,
  officialAnswer,
  selectedSources,
  isPublishing,
  onCancel,
  onConfirm,
}: PublishConfirmModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-modal-title"
          className="fixed inset-0 z-[80] flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isPublishing && onCancel()}
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-[#181b23] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="publish-modal-title"
                    className="text-base font-bold text-white"
                  >
                    Xác nhận công bố câu trả lời chính thức
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Câu trả lời sẽ đồng bộ cho AI và thông báo tới thí sinh
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isPublishing}
                onClick={onCancel}
                aria-label="Đóng hộp thoại"
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="space-y-4 px-5 py-4">
              {/* Exact required dynamic follower confirmation notice */}
              <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5">
                <Users className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
                <div className="text-sm font-semibold leading-relaxed text-amber-100">
                  Bạn sắp gửi câu trả lời chính thức tới{" "}
                  <span className="font-extrabold text-amber-300 underline decoration-amber-400/50 underline-offset-2">
                    {issue.follower_count} người
                  </span>{" "}
                  đang theo dõi vấn đề này. Mỗi người nhận đúng một thông báo.
                </div>
              </div>

              {issue.scope_label && (
                <p className="text-xs leading-relaxed text-zinc-400">
                  Dấu “Đã được BTC xác minh” chỉ áp dụng cho phạm vi{" "}
                  <strong className="text-zinc-200">{issue.scope_label}</strong>.
                  Câu hỏi về nội dung khác (ví dụ quyền sửa link, mức trừ điểm)
                  vẫn cần BTC trả lời riêng.
                </p>
              )}

              <div>
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Nội dung công bố chính thức
                </p>
                <div className="max-h-44 overflow-y-auto rounded-xl border border-white/10 bg-[#111319] p-3.5 text-sm leading-relaxed text-zinc-100 whitespace-pre-line">
                  {officialAnswer}
                </div>
              </div>

              {selectedSources.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Nguồn đính kèm ({selectedSources.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedSources.map((src) => (
                      <span
                        key={src.id}
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>{src.title}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-xs text-zinc-400">
                Sau khi công bố, câu hỏi sau này trong lượt demo này về đúng
                phạm vi trên sẽ nhận câu trả lời đã xác minh; kết luận cũng hiện
                cạnh vòng thi trên trang cuộc thi (không ghi đè mô tả gốc).
              </p>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2.5 border-t border-white/10 bg-[#14171f] px-5 py-3.5">
              <button
                type="button"
                disabled={isPublishing}
                onClick={onCancel}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                Xem lại
              </button>
              <button
                type="button"
                disabled={isPublishing}
                onClick={onConfirm}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {isPublishing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Đang công bố...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Xác nhận &amp; Công bố</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
