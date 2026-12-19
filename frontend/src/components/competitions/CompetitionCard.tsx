"use client";

import React from "react";
import Link from "next/link";
import { Calendar, Globe, Sparkles, Users } from "lucide-react";
import type { Competition } from "@/types/api";
import { HACK_HUSTLY_ID } from "@/lib/constants";
import { formatDateRangeVN, getDeadlineBadge } from "@/lib/date";
import {
  cn,
  formatTeamSize,
  getStatusBadgeClass,
} from "@/lib/utils";
import { useAssistantStore } from "@/store/assistant-store";
import { CompetitionImage } from "./CompetitionImage";

interface CompetitionCardProps {
  competition: Competition;
}

export function CompetitionCard({ competition }: CompetitionCardProps) {
  const openAssistant = useAssistantStore((s) => s.openAssistant);
  const isHackHustly = competition.id === HACK_HUSTLY_ID;
  const deadline = getDeadlineBadge(
    competition.registration_deadline,
    competition.status
  );
  const teamLabel = formatTeamSize(
    competition.min_team_size,
    competition.max_team_size
  );

  const visibleTags: string[] = [competition.type];
  for (const cat of competition.categories) {
    if (visibleTags.length < 3 && !visibleTags.includes(cat)) {
      visibleTags.push(cat);
    }
  }
  if (teamLabel && visibleTags.length < 4) {
    visibleTags.push(teamLabel);
  }
  const extraCount = Math.max(
    0,
    competition.categories.length + (teamLabel ? 2 : 1) - visibleTags.length
  );

  return (
    <article
      className={cn(
        "group relative rounded-2xl border bg-card p-3.5 transition-all duration-200 hover:border-white/25 hover:bg-[#1e2129] hover:shadow-lg sm:p-4",
        isHackHustly
          ? "border-amber-500/35 ring-1 ring-amber-500/15"
          : "border-border"
      )}
    >
      <div className="flex gap-3.5 sm:gap-4">
        {/* Square Thumbnail */}
        <Link
          href={`/competitions/${competition.id}`}
          className="relative h-[92px] w-[92px] shrink-0 overflow-hidden rounded-xl bg-muted ring-1 ring-white/10 sm:h-[124px] sm:w-[124px]"
        >
          <CompetitionImage
            id={competition.id}
            name={competition.name}
            src={competition.logo_url || competition.cover_url}
            type={competition.type}
          />
        </Link>

        {/* Right Info Stack */}
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
          <div>
            {/* Row 1: Title + Status Pill */}
            <div className="flex items-start justify-between gap-2.5">
              <Link
                href={`/competitions/${competition.id}`}
                className="min-w-0 flex-1"
              >
                <h3 className="line-clamp-1 text-[15px] font-bold leading-snug text-white transition-colors group-hover:text-blue-400 sm:text-[17px]">
                  {competition.name}
                </h3>
              </Link>
              <span
                className={cn(
                  "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold leading-tight",
                  getStatusBadgeClass(competition.status)
                )}
              >
                {competition.status}
              </span>
            </div>

            {/* Row 2: Host */}
            <p className="mt-0.5 truncate text-xs text-zinc-400 sm:text-[13px]">
              {competition.host_name}
            </p>

            {/* Row 3: Deadline badge + Location + Date range + Participants */}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-zinc-400">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  deadline.tone === "green" &&
                    "bg-emerald-500/15 text-emerald-300",
                  deadline.tone === "amber" &&
                    "bg-amber-500/15 text-amber-300",
                  deadline.tone === "red" && "bg-rose-500/15 text-rose-300",
                  deadline.tone === "muted" && "bg-white/[0.06] text-zinc-400"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    deadline.tone === "green" && "bg-emerald-400",
                    deadline.tone === "amber" && "bg-amber-400",
                    deadline.tone === "red" && "bg-rose-400",
                    deadline.tone === "muted" && "bg-zinc-500"
                  )}
                />
                {deadline.label}
              </span>

              <span className="inline-flex items-center gap-1 text-zinc-400">
                <Globe className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <span className="truncate max-w-[140px]">
                  {competition.location || "Online / Global"}
                </span>
              </span>

              <span className="inline-flex items-center gap-1 text-zinc-400">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <span>
                  {formatDateRangeVN(
                    competition.start_date,
                    competition.end_date
                  )}
                </span>
              </span>

              {competition.participant_count > 0 && (
                <span className="inline-flex items-center gap-1 text-zinc-300 font-medium">
                  <Users className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <span>{competition.participant_count}</span>
                </span>
              )}
            </div>
          </div>

          {/* Row 4: Tags + Hustly Ask pill */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {isHackHustly && (
              <button
                type="button"
                onClick={() =>
                  openAssistant({
                    competitionId: competition.id,
                    competitionName: competition.name,
                  })
                }
                className="inline-flex items-center gap-1 rounded-full border border-violet-400/50 bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-violet-200 transition-colors hover:bg-violet-500/25"
              >
                <Sparkles className="h-3 w-3 text-violet-300" />
                <span>hustly ask AI</span>
              </button>
            )}

            {visibleTags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-white/12 bg-white/[0.03] px-2.5 py-0.5 text-[11px] font-medium text-zinc-300"
              >
                {tag}
              </span>
            ))}

            {extraCount > 0 && (
              <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] font-medium text-zinc-400">
                +{extraCount}
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
