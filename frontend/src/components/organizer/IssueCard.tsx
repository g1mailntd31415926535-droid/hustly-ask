"use client";

import React from "react";
import { Users } from "lucide-react";
import type { Issue } from "@/types/api";
import { formatRelativeTimeVN } from "@/lib/date";
import { cn, getIssueStatusMeta, getPriorityMeta } from "@/lib/utils";

interface IssueCardProps {
  issue: Issue;
  competitionName: string;
  selected: boolean;
  onSelect: () => void;
}

export function IssueCard({ issue, competitionName, selected, onSelect }: IssueCardProps) {
  const statusMeta = getIssueStatusMeta(issue.status);
  const priorityMeta = getPriorityMeta(issue.priority);
  const round = issue.scope_label?.match(/\(([^)]+)\)\s*$/)?.[1];

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "w-full rounded-xl border px-3.5 py-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60",
        selected
          ? "border-blue-400/50 bg-[#1c2130]"
          : "border-border bg-card hover:border-white/20 hover:bg-[#1c1f27]"
      )}
    >
      <div className="flex items-center gap-2 text-xs text-zinc-400">
        <span className={cn("h-2 w-2 shrink-0 rounded-full", priorityMeta.dotClass)} title={priorityMeta.label} />
        <span className="truncate">
          {competitionName}
          {round ? ` · ${round}` : ""}
        </span>
        <span className={cn("ml-auto shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium", statusMeta.badgeClass)}>
          {statusMeta.label}
        </span>
      </div>
      <h3 className="mt-1.5 line-clamp-2 text-[14px] font-semibold leading-snug text-white">{issue.title}</h3>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-zinc-400">
        <span className="inline-flex items-center gap-1">
          <Users className="h-3.5 w-3.5" />
          {issue.unique_user_count} người phản ánh
        </span>
        <span>{formatRelativeTimeVN(issue.updated_at)}</span>
      </div>
    </button>
  );
}
