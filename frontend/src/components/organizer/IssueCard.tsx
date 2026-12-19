"use client";

import React from "react";
import { Clock, MessageSquare, Users } from "lucide-react";
import type { Issue } from "@/types/api";
import { formatRelativeTimeVN } from "@/lib/date";
import {
  cn,
  formatCategoryLabel,
  getIssueStatusMeta,
  getPriorityMeta,
} from "@/lib/utils";

interface IssueCardProps {
  issue: Issue;
  competitionName: string;
  selected: boolean;
  onSelect: () => void;
}

export function IssueCard({
  issue,
  competitionName,
  selected,
  onSelect,
}: IssueCardProps) {
  const statusMeta = getIssueStatusMeta(issue.status);
  const priorityMeta = getPriorityMeta(issue.priority);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "w-full rounded-2xl border p-4 text-left transition-all",
        selected
          ? "border-blue-400/60 bg-[#1d2230] shadow-lg ring-1 ring-blue-400/25"
          : "border-border bg-card hover:border-white/25 hover:bg-[#1e212a]"
      )}
    >
      {/* Top badges: Competition + Category + Priority + Status */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md border border-white/12 bg-white/[0.05] px-2 py-0.5 text-[10px] font-bold text-zinc-200">
            {competitionName}
          </span>
          <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-zinc-400">
            {formatCategoryLabel(issue.category)}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
              priorityMeta.badgeClass
            )}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", priorityMeta.dotClass)} />
            {priorityMeta.label}
          </span>
        </div>

        <span
          className={cn(
            "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold",
            statusMeta.badgeClass
          )}
        >
          {statusMeta.label}
        </span>
      </div>

      {/* Normalized Question Title */}
      <h3 className="line-clamp-2 text-sm font-bold leading-snug text-white">
        {issue.title}
      </h3>

      {/* Metrics Footer */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-2.5 text-[11px] text-zinc-400">
        <div className="flex items-center gap-3">
          <span
            className="inline-flex items-center gap-1 font-semibold text-zinc-200"
            title="Số người dùng duy nhất bị ảnh hưởng"
          >
            <Users className="h-3.5 w-3.5 text-amber-400" />
            <span>{issue.unique_user_count} người</span>
          </span>
          <span
            className="inline-flex items-center gap-1"
            title="Tổng số tin nhắn liên quan"
          >
            <MessageSquare className="h-3.5 w-3.5 text-blue-400" />
            <span>{issue.message_count} tin nhắn</span>
          </span>
        </div>

        <span
          className="inline-flex items-center gap-1 text-[10px] text-zinc-500"
          title={`Phát hiện: ${formatRelativeTimeVN(issue.created_at)}`}
        >
          <Clock className="h-3 w-3" />
          <span>{formatRelativeTimeVN(issue.updated_at)}</span>
        </span>
      </div>
    </button>
  );
}
