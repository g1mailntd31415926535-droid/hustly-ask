"use client";

import React from "react";
import Link from "next/link";
import { Calendar, Globe, Info, Users } from "lucide-react";
import type { Competition } from "@/types/api";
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
        "group relative rounded-[20px] border border-white/[0.08] bg-[#1a1c22]/90 p-3.5 transition-all duration-200 hover:border-white/20 hover:bg-[#1e2129] sm:p-5"
      )}
    >
      <div className="flex gap-3.5 sm:gap-5">
        {/* Square Thumbnail */}
        <Link
          href={`/competitions/${competition.id}`}
          className="relative h-[92px] w-[92px] shrink-0 overflow-hidden rounded-xl bg-muted ring-1 ring-white/10 sm:h-[132px] sm:w-[132px]"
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
                <h3 className="line-clamp-1 text-[16px] font-bold leading-snug text-white transition-colors group-hover:text-blue-400 sm:text-[21px]">
                  {competition.name}
                </h3>
              </Link>
              <span
                className={cn(
                  "shrink-0 rounded-full border px-2.5 py-1 text-[11.5px] font-bold leading-tight",
                  getStatusBadgeClass(competition.status)
                )}
              >
                {competition.status}
              </span>
            </div>

            {/* Row 2: Host */}
            <p className="mt-1 truncate text-xs text-zinc-400 sm:text-[14.5px]">
              {competition.host_name}
            </p>

            {/* Row 3: Deadline badge + Location + Date range + Participants */}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-400 sm:text-[14px]">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold sm:text-[13.5px]",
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
                <Globe className="h-4 w-4 shrink-0 text-zinc-400" />
                <span className="truncate max-w-[140px]">
                  {competition.location || "Online / Global"}
                </span>
              </span>

              <span className="inline-flex items-center gap-1 text-zinc-400">
                <Calendar className="h-4 w-4 shrink-0 text-zinc-400" />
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
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(
              <button
                type="button"
                onClick={() =>
                  openAssistant({
                    competitionId: competition.id,
                    competitionName: competition.name,
                  })
                }
                title="Hỏi Hustly Ask về cuộc thi này"
                className="hustly-gradient-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-semibold text-white"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
                <span>hustly ask</span>
                <Info className="h-3.5 w-3.5 text-zinc-400" />
              </button>
            )}

            {visibleTags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-white/[0.08] bg-[#26282e] px-3 py-1 text-[12.5px] font-semibold text-zinc-100"
              >
                {tag}
              </span>
            ))}

            {extraCount > 0 && (
              <span className="rounded-full border border-white/[0.08] bg-[#26282e] px-2.5 py-1 text-[12.5px] font-semibold text-zinc-300">
                +{extraCount}
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
