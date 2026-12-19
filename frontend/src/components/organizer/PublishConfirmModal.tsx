"use client";

import React, { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Loader2, Send, ShieldCheck, X } from "lucide-react";
import type { Issue, Source } from "@/types/api";
import { describeSource } from "./EvidenceCard";

interface PublishConfirmModalProps {
  open: boolean;
  issue: Issue;
  officialAnswer: string;
  /** Sources the organizer chose as the basis of the decision. */
  selectedSources: Source[];
  /** Sources used to detect the conflict (shown apart from the basis). */
  detectionSources?: Source[];
  decisionLabel?: string | null;
  roundName?: string | null;
  isPublishing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const label = (s: Source) => {
  const d = describeSource(s);
  return `${d.name} · ${d.location}`;
};

export function PublishConfirmModal({
  open,
  issue,
  officialAnswer,
  selectedSources,
  detectionSources = [],
  decisionLabel,
  roundName,
  isPublishing,
  onCancel,
  onConfirm,
}: PublishConfirmModalProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !isPublishing && onCancel();
    window.addEventListener("keydown", onKey);
    cancelRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open, isPublishing, onCancel]);

  const basisIds = new Set(selectedSources.map((s) => s.id));
  const detectionOnly = detectionSources.filter((s) => !basisIds.has(s.id));
  const n = issue.follower_count;

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-modal-title"
          className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isPublishing && onCancel()}
            className="fixed inset-0 bg-black/75"
          />
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 flex max-h-[calc(100dvh-24px)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#181b23] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div>
                  <h2 id="publish-modal-title" className="text-base font-semibold text-white">
                    Xem trước và phê duyệt
                  </h2>
                  <p className="text-[13px] text-zinc-400">Kiểm tra lần cuối trước khi công bố</p>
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

            <div className="space-y-4 overflow-y-auto px-5 py-4 text-sm">
              {/* What a participant will see */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-zinc-400">Thông báo thí sinh sẽ nhận</p>
                <div className="rounded-xl border border-white/10 bg-[#111319] p-3.5">
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-200">
                    <Bell className="h-3.5 w-3.5" />
                    BTC đã xác nhận • {issue.title}
                  </p>
                  <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-zinc-100">{officialAnswer}</p>
                </div>
              </div>

              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
                <dt className="text-zinc-400">Người nhận</dt>
                <dd className="font-semibold text-white">
                  {n} người theo dõi, mỗi người đúng một thông báo
                </dd>
                <dt className="text-zinc-400">Phạm vi</dt>
                <dd className="text-zinc-100">{issue.scope_label || "Nhóm câu hỏi này"}</dd>
                {decisionLabel && (
                  <>
                    <dt className="text-zinc-400">Phương án</dt>
                    <dd className="text-zinc-100">{decisionLabel}</dd>
                  </>
                )}
                <dt className="text-zinc-400">Căn cứ BTC chọn</dt>
                <dd className="text-zinc-100">
                  {selectedSources.length ? selectedSources.map(label).join("; ") : "Không đính kèm nguồn"}
                </dd>
                {detectionOnly.length > 0 && (
                  <>
                    <dt className="text-zinc-400">Chỉ dùng để phát hiện</dt>
                    <dd className="text-zinc-400">{detectionOnly.map(label).join("; ")}</dd>
                  </>
                )}
              </dl>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-zinc-400">Sau khi công bố</p>
                <ul className="list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-zinc-300">
                  <li>Yêu cầu chuyển sang “Đã xác minh” và được lưu vào lịch sử xử lý.</li>
                  <li>{n} người theo dõi nhận thông báo trong Hustly Ask (chỉ trong lượt demo này).</li>
                  <li>
                    Câu hỏi cùng phạm vi “{issue.scope_label || "này"}” nhận kết luận này kèm nhãn “Đã được BTC xác minh”. Câu hỏi khác phạm vi vẫn cần BTC trả lời riêng.
                  </li>
                  <li>
                    Trang cuộc thi hiện khối đính chính{roundName ? ` ở vòng ${roundName}` : ""}. Nội dung gốc trên Hustly và trong tài liệu không bị sửa.
                  </li>
                </ul>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-white/10 bg-[#14171f] px-5 py-3.5">
              <button
                ref={cancelRef}
                type="button"
                disabled={isPublishing}
                onClick={onCancel}
                className="rounded-lg border border-white/15 px-4 py-2 text-[13px] font-medium text-zinc-300 hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                Quay lại chỉnh sửa
              </button>
              <button
                type="button"
                disabled={isPublishing}
                onClick={onConfirm}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-zinc-950 hover:opacity-90 disabled:opacity-60"
              >
                {isPublishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                {isPublishing ? "Đang công bố…" : "Phê duyệt và công bố"}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
