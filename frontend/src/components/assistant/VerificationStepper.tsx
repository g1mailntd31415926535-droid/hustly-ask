import React from "react";
import { Check, X } from "lucide-react";
import type { IssueStatus } from "@/types/api";
import { cn } from "@/lib/utils";

const STEPS = [
  { key: "detected", label: "Ghi nhận" },
  { key: "submitted", label: "Đã gửi" },
  { key: "under_review", label: "BTC đang xem" },
  { key: "verified", label: "Đã xác minh" },
] as const;

function getStepIndex(status: IssueStatus): number {
  switch (status) {
    case "pending":
      return 1;
    case "under_review":
      return 2;
    case "resolved":
      return 3;
    case "rejected":
      return 2;
    case "stale":
      return 2;
    default:
      return 1;
  }
}

export function VerificationStepper({
  status,
  compact = false,
}: {
  status: IssueStatus;
  compact?: boolean;
}) {
  const activeIdx = getStepIndex(status);
  const isRejected = status === "rejected";
  const isResolved = status === "resolved";

  return (
    <div
      aria-label="Tiến trình xác minh thông tin"
      className={cn(compact ? "py-1.5" : "py-2")}
    >
      <div className="flex items-start justify-between">
        {STEPS.map((step, idx) => {
          const completed = isResolved ? true : idx < activeIdx;
          const current = !isResolved && idx === activeIdx;
          const rejectedHere = isRejected && idx === activeIdx;

          return (
            <React.Fragment key={step.key}>
              <div className="flex flex-col items-center gap-1.5 text-center">
                <div
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold transition-colors",
                    completed &&
                      "border-emerald-400 bg-emerald-400 text-[#0e1014]",
                    current &&
                      !rejectedHere &&
                      "border-white bg-white text-[#0e1014]",
                    rejectedHere &&
                      "border-rose-400 bg-rose-500/20 text-rose-300",
                    !completed &&
                      !current &&
                      "border-white/15 bg-transparent text-zinc-500"
                  )}
                >
                  {completed ? (
                    <Check className="h-3 w-3 stroke-[2.75]" />
                  ) : rejectedHere ? (
                    <X className="h-3 w-3" />
                  ) : (
                    <span className="tabular-nums">{idx + 1}</span>
                  )}
                </div>
                <span
                  className={cn(
                    "leading-tight whitespace-nowrap",
                    compact ? "text-[10px]" : "text-[11px]",
                    completed
                      ? "font-medium text-emerald-300"
                      : current
                      ? rejectedHere
                        ? "font-semibold text-rose-300"
                        : "font-semibold text-white"
                      : "text-zinc-500"
                  )}
                >
                  {rejectedHere ? "Từ chối" : step.label}
                </span>
              </div>

              {idx < STEPS.length - 1 && (
                <div
                  className={cn(
                    "mx-1.5 mt-2.5 h-px flex-1 transition-colors",
                    isResolved || idx < activeIdx
                      ? "bg-emerald-400/70"
                      : "bg-white/12"
                  )}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
