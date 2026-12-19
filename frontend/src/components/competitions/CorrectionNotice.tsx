"use client";

import React, { useState } from "react";
import { AlertTriangle, ChevronDown, ShieldCheck } from "lucide-react";
import type { CompetitionCorrection } from "@/types/api";
import { formatDateTimeVN } from "@/lib/date";
import { cn } from "@/lib/utils";

/**
 * Organizer-approved conclusion shown NEXT TO the original round description.
 * It never replaces the source text, never shows the participants' questions
 * or names, and turns amber ("Cần kiểm tra lại") when a newer source changed
 * something the conclusion relied on.
 */
export function CorrectionNotice({
  correction,
}: {
  correction: CompetitionCorrection;
}) {
  const [showHistory, setShowHistory] = useState(false);
  const needsRecheck = correction.status === "needs_recheck";
  const hasPrevious = correction.previous && correction.previous.length > 0;

  return (
    <div
      className={cn(
        "mt-3 rounded-xl border px-3 py-2.5 text-xs",
        needsRecheck
          ? "border-amber-500/35 bg-amber-500/[0.07]"
          : "border-emerald-500/30 bg-emerald-500/[0.07]"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          className={cn(
            "inline-flex items-center gap-1.5 font-bold",
            needsRecheck ? "text-amber-300" : "text-emerald-300"
          )}
        >
          {needsRecheck ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>
            {needsRecheck
              ? "Cần kiểm tra lại"
              : `${correction.organizer_label || "BTC (vai mô phỏng)"} đã chốt`}
            {correction.scope_label ? ` · ${correction.scope_label}` : ""}
          </span>
        </p>
        <span className="text-[11px] tabular-nums text-zinc-400">
          {formatDateTimeVN(correction.resolved_at)}
        </span>
      </div>

      <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-zinc-100">
        {correction.conclusion}
      </p>

      {needsRecheck && (
        <p className="mt-1 text-[11px] text-amber-200/90">
          Nguồn liên quan đã thay đổi sau khi BTC chốt. Kết luận này đang chờ
          BTC xem lại, chưa nên coi là đã xác minh.
        </p>
      )}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
        <span>
          Mô tả gốc phía trên được giữ nguyên.
          {correction.source_titles.length > 0
            ? ` Nguồn: ${correction.source_titles.join("; ")}.`
            : ""}
        </span>
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          aria-expanded={showHistory}
          className="inline-flex items-center gap-1 font-semibold text-zinc-300 hover:text-white"
        >
          <span>Xem lịch sử</span>
          <ChevronDown
            className={cn("h-3 w-3 transition-transform", showHistory && "rotate-180")}
          />
        </button>
      </div>

      {showHistory && (
        <ol className="mt-2 space-y-1.5 border-t border-white/10 pt-2 text-[11.5px]">
          <li className="text-zinc-300">
            <span className="tabular-nums text-zinc-500">
              {formatDateTimeVN(correction.resolved_at)}
            </span>{" "}
            · Hiện tại ({needsRecheck ? "cần kiểm tra lại" : "đang áp dụng"})
          </li>
          {hasPrevious ? (
            correction.previous.map((p, i) => (
              <li key={`${p.resolved_at}-${i}`} className="text-zinc-400">
                <span className="tabular-nums text-zinc-500">
                  {formatDateTimeVN(p.resolved_at)}
                </span>{" "}
                · <span className="line-through">{p.conclusion}</span>{" "}
                <span className="text-zinc-500">({p.status})</span>
              </li>
            ))
          ) : (
            <li className="text-zinc-500">
              Chưa có kết luận cũ nào cho phạm vi này.
            </li>
          )}
        </ol>
      )}
    </div>
  );
}

/** Match a correction to a round by name (case/diacritics-insensitive). */
export function correctionMatchesRound(
  correction: CompetitionCorrection,
  roundName: string
): boolean {
  if (!correction.round_name) return false;
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .trim();
  const a = norm(correction.round_name);
  const b = norm(roundName);
  return a === b || b.includes(a) || a.includes(b);
}
